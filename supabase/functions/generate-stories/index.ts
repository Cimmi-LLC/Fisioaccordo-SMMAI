import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { adminClient, requireAuth, requireWithinRateLimit } from "../_shared/auth.ts";
import { controllaAccesso } from "../_shared/accesso.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Chiamata a Gemini con una scadenza vera (note revisione v4 del reparto
// social, 27/11/2026): a 18 e a 30 storie la funzione restava appesa per
// minuti (tre tentativi senza limite di tempo) e dopo tre generazioni fallite
// la piattaforma è rimasta bianca per 25 minuti. Qui ogni tentativo si chiude
// alla scadenza e non se ne parte uno nuovo se il tempo è quasi finito.
const MODELLO = "gemini-2.5-flash";
const RITENTABILI = new Set([429, 500, 502, 503, 504]);

type EsitoGemini = { ok: boolean; status: number; data?: any; tempo?: boolean };

async function chiamaGemini(apiKey: string, body: unknown, scadenzaMs: number): Promise<EsitoGemini> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODELLO}:generateContent?key=${apiKey}`;
  const fine = Date.now() + scadenzaMs;
  let ultimo = 0;
  for (let tentativo = 1; tentativo <= 3; tentativo++) {
    const resto = fine - Date.now();
    if (resto < 5000) return { ok: false, status: 504, tempo: true };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), resto);
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (r.ok) return { ok: true, status: r.status, data: await r.json() };
      ultimo = r.status;
      const dettaglio = await r.text().catch(() => "");
      console.warn(`Gemini ${r.status} tentativo ${tentativo}:`, dettaglio.slice(0, 200));
      if (!RITENTABILI.has(r.status) || tentativo === 3) return { ok: false, status: r.status };
    } catch (e) {
      if (ctrl.signal.aborted) return { ok: false, status: 504, tempo: true };
      console.warn(`Gemini errore di rete tentativo ${tentativo}:`, e instanceof Error ? e.message : String(e));
      if (tentativo === 3) return { ok: false, status: 0 };
    } finally {
      clearTimeout(timer);
    }
    const pausa = Math.min(1000 * Math.pow(2, tentativo - 1), Math.max(0, fine - Date.now() - 5000));
    await new Promise((r) => setTimeout(r, pausa));
  }
  return { ok: false, status: ultimo };
}

// Messaggi che arrivano a chi usa le Storie (storie, recensioni, colori): in
// italiano, con cosa fare, mai il nome del modello o della funzione (revisione
// v6 del reparto social, 03/12/2026: «Gemini è temporaneamente sovraccarico…»
// si leggeva a vista).
// Il dettaglio tecnico resta nei log della funzione.
const MESSAGGI = {
  carico: "Il servizio di scrittura è molto carico in questo momento. Riprova tra 30 secondi.",
  quota: "Il servizio di scrittura ha ricevuto troppe richieste. Riprova tra qualche minuto.",
  tempo: (s: number) => `Il servizio di scrittura non ha risposto entro ${s} secondi. Riprova fra un minuto.`,
  errore: "Il servizio di scrittura ha avuto un problema. Riprova fra un minuto; se succede ancora, scrivici.",
  troppe: "Hai fatto molte richieste di fila. Aspetta un minuto e riprova.",
  vuota: "La richiesta è arrivata vuota. Ricarica la pagina e riprova.",
  spenta: "La scrittura dei testi non è attiva in questo momento. Scrivici: la riattiviamo noi.",
};

// Convert Claude-style messages to Gemini format
function convertMessages(messages: any[]) {
  const contents: any[] = [];
  for (const msg of messages) {
    const parts: any[] = [];
    if (typeof msg.content === "string") {
      parts.push({ text: msg.content });
    } else if (Array.isArray(msg.content)) {
      for (const block of msg.content) {
        if (block.type === "text") {
          parts.push({ text: block.text });
        } else if (block.type === "document" && block.source?.type === "base64") {
          // Gemini accepts inline_data for PDFs
          parts.push({
            inline_data: {
              mime_type: block.source.media_type || "application/pdf",
              data: block.source.data,
            },
          });
        }
      }
    }
    if (parts.length > 0) {
      contents.push({
        role: msg.role === "assistant" ? "model" : "user",
        parts,
      });
    }
  }
  return contents;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Auth + rate limit (50 calls/min per user, generous for batch story flows)
    const auth = await requireAuth(req);
    if (auth.ok) {
      const supabaseAdmin = adminClient();
      const accesso = await controllaAccesso(supabaseAdmin, auth.userId);
      if (!accesso.ok) {
        return new Response(JSON.stringify({ error: accesso.error, motivo: accesso.motivo }), {
          status: accesso.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const rl = await requireWithinRateLimit(supabaseAdmin, auth.userId, "generate-stories", 50, 60);
      if (!rl.ok) {
        // Il messaggio comune nomina la funzione («su generate-stories»): qui uno per le persone.
        return new Response(JSON.stringify({ error: MESSAGGI.troppe }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": String(rl.retryAfter ?? 60) },
        });
      }
    }
    // Note: if !auth.ok we still allow (preserves dev/test paths). In production
    // edge gateway with verify_jwt=true would reject anonymous calls upstream.

    const { messages, max_tokens, temperature, json, pensiero, tempo_massimo_s } = await req.json();

    if (!messages || !Array.isArray(messages)) {
      return new Response(JSON.stringify({ error: MESSAGGI.vuota }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) {
      console.error("generate-stories: GEMINI_API_KEY non configurata");
      return new Response(JSON.stringify({ error: MESSAGGI.spenta }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const contents = convertMessages(messages);

    const generationConfig: Record<string, unknown> = {
      // Allow caller to override temperature (use ~0.1 for structured
      // extraction tasks like parsing reviews from PDF/CSV).
      temperature: typeof temperature === "number" ? temperature : 0.85,
      maxOutputTokens: max_tokens || 5000,
    };
    // Storie a blocchi: risposta in JSON puro e un tetto al «ragionamento»
    // del modello, che su gemini-2.5 consuma gli stessi token della risposta
    // (a 30 storie la risposta arrivava tagliata a metà).
    if (json === true) generationConfig.responseMimeType = "application/json";
    if (typeof pensiero === "number" && pensiero >= 0) {
      generationConfig.thinkingConfig = { thinkingBudget: Math.min(8192, Math.round(pensiero)) };
    }
    const scadenzaS = typeof tempo_massimo_s === "number" ? Math.min(140, Math.max(15, tempo_massimo_s)) : 140;

    const geminiResult = await chiamaGemini(GEMINI_API_KEY, { contents, generationConfig }, scadenzaS * 1000);

    if (!geminiResult.ok) {
      console.warn(`generate-stories: il modello non ha risposto (stato ${geminiResult.status}${geminiResult.tempo ? ", tempo scaduto" : ""})`);
      const userMsg = geminiResult.tempo
        ? MESSAGGI.tempo(scadenzaS)
        : geminiResult.status === 503
        ? MESSAGGI.carico
        : geminiResult.status === 429
        ? MESSAGGI.quota
        : MESSAGGI.errore;
      return new Response(JSON.stringify({ error: userMsg }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = geminiResult.data;
    const candidato = data?.candidates?.[0];
    // Tutte le parti di testo (non i «pensieri»): prima si leggeva solo la prima.
    const text = (candidato?.content?.parts || [])
      .filter((p: any) => typeof p?.text === "string" && !p.thought)
      .map((p: any) => p.text)
      .join("");
    // Risposta tagliata perché troppo lunga: chi chiama tiene le storie complete.
    const troncata = candidato?.finishReason === "MAX_TOKENS";

    // Return in Claude-compatible format so existing client code works
    return new Response(JSON.stringify({
      content: [{ type: "text", text }],
      troncata,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-stories error:", e);
    return new Response(
      JSON.stringify({ error: MESSAGGI.errore }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
