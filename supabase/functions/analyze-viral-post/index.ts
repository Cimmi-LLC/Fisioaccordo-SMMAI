import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { adminClient, requireAuth, requireWithinRateLimit } from "../_shared/auth.ts";
import { VOCI_DEL_PUNTEGGIO, criteriPerIlPrompt, livelloDa, puntiDellaVoce, voceDelPunteggio } from "../_shared/brand/criteriPunteggio.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Note revisione v5 (02/12/2026): errori in italiano con cosa fare dopo (il
// file finto dava «Gemini API error» in inglese), etichette italiane, punteggio
// spiegato voce per voce con «cosa migliorare», e video oltre i 14 MB passati
// a Gemini con il caricamento dei file invece che dentro la richiesta.

/** Risposta di errore leggibile: `error` è già la frase per il terapista. */
function errore(stato: number, messaggio: string, cosaFare = ""): Response {
  return new Response(JSON.stringify({ error: messaggio, cosa_fare: cosaFare }), {
    status: stato, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/**
 * Le voci del punteggio, con i criteri fissi (revisione v7: _shared/brand/
 * criteriPunteggio.ts, le stesse di src/lib/analisiPost.ts).
 */
const VOCI = VOCI_DEL_PUNTEGGIO;

/** Oltre questa misura il video non va dentro la richiesta (base64 +33%) ma col caricamento dei file. */
const INLINE_MAX_BYTES = 14 * 1024 * 1024;
const GEMINI = "https://generativelanguage.googleapis.com";

/** Carica il video su Gemini (caricamento a riprese) e aspetta che sia pronto. */
async function caricaSuGemini(buf: Uint8Array, mime: string, chiave: string): Promise<{ uri: string; nome: string }> {
  const avvio = await fetch(`${GEMINI}/upload/v1beta/files?key=${chiave}`, {
    method: "POST",
    headers: {
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(buf.length),
      "X-Goog-Upload-Header-Content-Type": mime,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: "analisi-post" } }),
  });
  const urlCarica = avvio.headers.get("x-goog-upload-url");
  if (!avvio.ok || !urlCarica) throw new Error(`upload-start ${avvio.status}`);
  const fine = await fetch(urlCarica, {
    method: "POST",
    headers: {
      "Content-Length": String(buf.length),
      "X-Goog-Upload-Offset": "0",
      "X-Goog-Upload-Command": "upload, finalize",
    },
    body: buf,
  });
  if (!fine.ok) throw new Error(`upload ${fine.status}`);
  const info = await fine.json();
  const nome = info?.file?.name as string;
  let stato = info?.file?.state as string;
  const uri = info?.file?.uri as string;
  for (let i = 0; i < 40 && stato === "PROCESSING"; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const g = await fetch(`${GEMINI}/v1beta/${nome}?key=${chiave}`);
    if (!g.ok) break;
    stato = (await g.json())?.state;
  }
  if (stato !== "ACTIVE") throw new Error(`file-state ${stato}`);
  return { uri, nome };
}

/**
 * Il punteggio è la somma delle voci. Revisione v7: i punti di ogni voce
 * vengono dal livello scelto (A-D, criteri fissi); il numero del modello vale
 * solo se il livello manca.
 */
function conPunteggioDaVoci(p: Record<string, unknown>): Record<string, unknown> {
  const voci = Array.isArray(p.punteggio_voci) ? p.punteggio_voci as Record<string, unknown>[] : [];
  const pulite = VOCI.map((d) => {
    const v = voci.find((x) => voceDelPunteggio(x?.chiave)?.chiave === d.chiave || voceDelPunteggio(x?.voce)?.chiave === d.chiave);
    if (!v) return null;
    const punti = puntiDellaVoce(d, v as { livello?: unknown; punti?: unknown });
    if (punti === null) return null;
    return { chiave: d.chiave, voce: d.voce, max: d.max, livello: livelloDa(v.livello), punti, motivo: String(v.motivo ?? "").trim() };
  }).filter(Boolean) as Array<{ punti: number }>;
  if (pulite.length === VOCI.length) {
    return { ...p, punteggio_voci: pulite, score: pulite.reduce((s, v) => s + v.punti, 0) };
  }
  return p;
}

/**
 * Try to extract OG tags from a URL (works for LinkedIn, blogs, Facebook, etc.)
 * Does NOT work for Instagram/TikTok which require auth.
 */
async function fetchOgContent(url: string): Promise<string> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "facebookexternalhit/1.1",
        "Accept": "text/html",
      },
      redirect: "follow",
    });
    if (!response.ok) return "";

    const html = await response.text();
    const extracted: string[] = [];

    for (const tag of ["og:title", "og:description", "twitter:description"]) {
      const match = html.match(new RegExp(`<meta[^>]*(?:property|name)=["']${tag}["'][^>]*content=["']([^"']*?)["']`, "i"))
        || html.match(new RegExp(`<meta[^>]*content=["']([^"']*?)["'][^>]*(?:property|name)=["']${tag}["']`, "i"));
      if (match?.[1] && match[1].length > 10) {
        extracted.push(match[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\\n/g, "\n"));
      }
    }

    // JSON-LD
    const jsonLdMatches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
    for (const m of jsonLdMatches) {
      try {
        const items = [].concat(JSON.parse(m[1]));
        for (const item of items) {
          if (item.caption) extracted.push("Caption: " + item.caption);
          if (item.articleBody) extracted.push(item.articleBody);
          if (item.description && item.description.length > 20) extracted.push(item.description);
        }
      } catch { /* skip */ }
    }

    return [...new Set(extracted.filter(e => e.trim().length > 10))].join("\n\n");
  } catch {
    return "";
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const auth = await requireAuth(req);
    if (auth.ok) {
      const supabaseAdmin = adminClient();
      const rl = await requireWithinRateLimit(supabaseAdmin, auth.userId, "analyze-viral-post", 10, 60);
      if (!rl.ok) {
        // Il messaggio di requireWithinRateLimit nomina la funzione: qui una frase per le persone.
        return new Response(JSON.stringify({ error: "Hai fatto molte analisi di fila.", cosa_fare: "Aspetta un minuto e riprova." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": String(rl.retryAfter ?? 60) },
        });
      }
    }

    const { url, text, video_path, video_mime_type, platform, postType } = await req.json();
    if (!url && !text && !video_path) {
      return errore(400, "Non è arrivato nessun video da analizzare.", "Scegli il file del reel e premi di nuovo «Analizza video».");
    }

    // Download video from Storage (if provided)
    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) {
      console.error("analyze-viral-post: GEMINI_API_KEY mancante");
      return errore(500, "L'analisi dei post non è attiva in questo momento.", "Scrivici: la sistemiamo noi.");
    }

    let video_base64: string | null = null;
    let fileGemini: { uri: string; nome: string } | null = null;
    const mimeVideo = String(video_mime_type || "video/mp4").split(";")[0].trim() || "video/mp4";
    if (video_path) {
      if (!auth.ok) {
        return errore(401, "La sessione è scaduta.", "Esci e rientra, poi carica di nuovo il video.");
      }
      // Ownership: the path must start with the user's id (the policy enforces this too, but double-check)
      if (!video_path.startsWith(`${auth.userId}/`)) {
        return errore(403, "Questo video non risulta caricato da te.", "Caricalo di nuovo e riprova.");
      }
      const admin = adminClient();
      const { data: file, error: dlErr } = await admin.storage.from("viral-uploads").download(video_path);
      if (dlErr || !file) {
        console.error("analyze-viral-post download:", dlErr?.message);
        return errore(500, "Il video caricato non si trova più.", "Caricalo di nuovo e premi «Analizza video».");
      }
      const buf = new Uint8Array(await file.arrayBuffer());
      // Best-effort cleanup so storage doesn't accumulate
      admin.storage.from("viral-uploads").remove([video_path]).catch(() => { /* ignore */ });
      if (buf.length < 1024) {
        return errore(422, "Questo file è troppo piccolo per essere un video.", "Esporta di nuovo il reel in MP4 dal telefono e riprova.");
      }
      if (buf.length > INLINE_MAX_BYTES) {
        try {
          fileGemini = await caricaSuGemini(buf, mimeVideo, GEMINI_API_KEY);
        } catch (e) {
          console.error("analyze-viral-post caricamento file:", e instanceof Error ? e.message : e);
          return errore(422, "Non riesco a leggere questo video: il file potrebbe essere rovinato o in un formato che non conosco.", "Esportalo di nuovo in MP4 dal telefono e riprova.");
        }
      } else {
        // Convert to base64 chunked (avoid String.fromCharCode call stack overflow)
        let bin = "";
        const chunk = 0x8000;
        for (let i = 0; i < buf.length; i += chunk) {
          bin += String.fromCharCode(...buf.subarray(i, i + chunk));
        }
        video_base64 = btoa(bin);
      }
    }

    // Try to fetch content from URL (only works for open platforms)
    let fetchedContent = "";
    const isClosedPlatform = url && (url.includes("instagram.com") || url.includes("tiktok.com"));

    if (url && !isClosedPlatform) {
      fetchedContent = await fetchOgContent(url);
    }

    // If only URL provided (no text, no video) and we couldn't fetch content, ask for text/video
    if (!text && !fetchedContent && !video_base64 && !fileGemini) {
      return new Response(JSON.stringify({
        error: "Instagram e TikTok non si lasciano leggere in automatico.",
        cosa_fare: "Carica il file del video del reel.",
        requires_text: true
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Build context
    let postContext = "";
    if (text) postContext = `TESTO/CAPTION DEL POST:\n${text}`;
    if (fetchedContent) postContext += `${postContext ? "\n\n" : ""}CONTENUTO DALLA PAGINA:\n${fetchedContent}`;
    if (url) postContext += `\n\nURL: ${url}`;

    const hasVideo = !!video_base64 || !!fileGemini;
    const promptHeader = hasVideo
      ? `Analizza questo ${postType || 'post'} video da ${platform || 'social media'}. Hai accesso al video completo (inquadrature, transizioni, audio, eventuale voce fuori campo) e ai metadati testuali.`
      : `Analizza questo ${postType || 'post'} da ${platform || 'social media'} e trova cosa lo fa funzionare.`;

    const videoFields = hasVideo
      ? `,\n  "visual_analysis": "analisi delle inquadrature, composizione, colori, transizioni, testi a schermo, ritmo dei tagli",\n  "audio_analysis": "analisi dell'audio: musica o voce fuori campo, energia, sincronia con le immagini"`
      : '';
    const vociPrompt = VOCI.map((v) => `    {"chiave": "${v.chiave}", "voce": "${v.voce}", "livello": "A|B|C|D", "motivo": "perché questo livello e, se non è A, cosa manca per il livello sopra, citando il reel"}`).join(",\n");

    const prompt = `${promptHeader}

${postContext}

ISTRUZIONI:
- Analizza ESCLUSIVAMENTE il contenuto fornito.
- NON inventare o assumere contenuti non presenti.
- Cita elementi concreti (frasi, frame, parole chiave) dal materiale reale.
${hasVideo ? '- Considera immagini, audio e didascalia come un unico sistema.' : '- Analizza testo, gancio, struttura del racconto e chiusura.'}
- Scrivi TUTTO in italiano semplice. Niente parole inglesi del gergo social: non scrivere hook, takeaway, trigger, voiceover, visual stopper, call to action, storytelling, engagement, b-roll, on-screen; scrivi gancio, lezione, leva, voce fuori campo, immagine che ferma lo scorrimento, invito all'azione, racconto, coinvolgimento, immagini di copertura, a schermo. «CTA» e «hashtag» vanno bene.
- Il punteggio lo conta il sistema dai livelli di "punteggio_voci" (lascia "score" a 0). Per ogni voce sotto il livello A, il motivo dice cosa manca.

${criteriPerIlPrompt()}

- "cosa_migliorare": 2 o 3 cose concrete e diverse da cambiare in QUESTO reel, ognuna con il punto preciso (secondo, frase o inquadratura) e come rifarla.

Rispondi SOLO con un JSON valido:
{
  "argomento": "di cosa parla il ${hasVideo ? 'reel' : 'post'}, in una frase breve (es. «tre esercizi per il collo rigido al mattino»)",
  "patterns": {
    "hook_type": "tipo di gancio usato (domanda, numero, provocazione, storia, elenco${hasVideo ? ', immagine che ferma lo scorrimento' : ''})",
    "structure": ["i passaggi del racconto del ${hasVideo ? 'video' : 'post'}, uno per voce, ognuno che comincia con un nome breve seguito da due punti"],
    "cta_style": "come chiude e cosa chiede di fare",
    "emotional_triggers": ["leve emotive usate, in italiano"],
    "formatting": ["come è scritto (emoji, spazi, lunghezza delle frasi)"],
    "hashtag_strategy": "come usa gli hashtag"
  },
  "analysis": "analisi in 3-5 frasi del perché questo ${hasVideo ? 'reel' : 'post'} funziona, con citazioni dal contenuto reale",
  "punteggio_voci": [
${vociPrompt}
  ],
  "score": 0,
  "cosa_migliorare": ["2-3 cose concrete da cambiare in questo ${hasVideo ? 'reel' : 'post'}"],
  "takeaways": ["3-5 lezioni concrete da portare nei propri ${hasVideo ? 'reel' : 'post'}"]${videoFields}
}`;

    // Build Gemini parts: text + optional inline video
    const userParts: Array<Record<string, unknown>> = [{ text: prompt }];
    if (fileGemini) {
      userParts.push({ file_data: { mime_type: mimeVideo, file_uri: fileGemini.uri } });
    } else if (video_base64) {
      userParts.push({
        inline_data: {
          mime_type: mimeVideo,
          data: video_base64,
        },
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: "Sei un esperto italiano di contenuti social. Analizzi reel e post e spieghi cosa li fa guardare, cosa togliere e cosa migliorare. Basa l'analisi SOLO sul contenuto reale fornito (testo, video, audio). Scrivi in italiano, senza gergo inglese. Rispondi SOLO con JSON valido." }] },
          contents: [{ role: "user", parts: userParts }],
          generationConfig: {
            // Revisione v7 (08/12/2026): lo stesso video aveva preso 9 il 3/12 e
            // 6 l'8/12. Temperatura bassa e livelli fissi per voce.
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    // Il file caricato su Gemini non serve più: si cancella comunque vada.
    if (fileGemini) {
      fetch(`${GEMINI}/v1beta/${fileGemini.nome}?key=${GEMINI_API_KEY}`, { method: "DELETE" }).catch(() => { /* ignore */ });
    }

    if (!response.ok) {
      const dettaglio = await response.text().catch(() => "");
      console.error("analyze-viral-post Gemini:", response.status, dettaglio.slice(0, 500));
      if (response.status === 429) return errore(429, "Troppe analisi in questo momento.", "Aspetta un minuto e riprova.");
      if (response.status === 400 && hasVideo) {
        return errore(422, "Non riesco a leggere questo video: il file potrebbe essere rovinato o in un formato che non conosco.", "Esportalo di nuovo in MP4 dal telefono e riprova.");
      }
      return errore(502, "L'analisi non è riuscita per un problema del servizio che legge i video.", "Riprova tra un minuto.");
    }

    const data = await response.json();
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    let parsed;
    try {
      parsed = JSON.parse(raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim());
    } catch {
      console.error("analyze-viral-post risposta non JSON:", raw.slice(0, 300));
      return errore(502, "La risposta dell'analisi è arrivata incompleta.", "Riprova: di solito la seconda volta va.");
    }
    if (!parsed || typeof parsed !== "object") {
      return errore(502, "La risposta dell'analisi è arrivata incompleta.", "Riprova: di solito la seconda volta va.");
    }

    return new Response(JSON.stringify(conPunteggioDaVoci(parsed)), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("analyze-viral-post error:", e);
    return errore(500, "L'analisi non è riuscita.", "Riprova tra un minuto; se succede ancora con lo stesso file, esportalo di nuovo in MP4 dal telefono.");
  }
});
