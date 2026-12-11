// Riscrive UNA frase segnata dal semaforo (o dal Brand Kit) con un clic.
//
// Revisione v4 (27/11/2026), «Proposta: il semaforo prima di pubblicare»:
// «spiega perché e propone la riscrittura con un clic». Revisione v5
// (02/12/2026), Brand Kit: «la proposta taglia la frase e non la ricuce» →
// «far riscrivere la frase intera invece di togliere le parole, e rileggere la
// proposta prima di mostrarla». Qui il modello riscrive la frase intera, poi la
// frase nuova ripassa dal semaforo: se ha ancora lo stesso problema si riprova
// una volta, altrimenti si dice che non è riuscita.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { callGeminiWithRetry } from "../_shared/gemini.ts";
import { adminClient, assertBrandOwnership, requireAuth, requireWithinRateLimit } from "../_shared/auth.ts";
import { controllaAccesso } from "../_shared/accesso.ts";
import { REGOLA_CLAIM, regolaCoseDelBrand } from "../_shared/brand/metodoCopy.ts";
import { regolaSemaforo, semaforo, gialliDaCorreggere, type OpzioniSemaforo } from "../_shared/brand/semaforo.ts";
import { chiPubblica, resolveProfession, type ProfessionBrandLike } from "../_shared/brand/profession.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const risposta = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const MODELLO = "gemini-2.5-flash";
const DURATA_MASSIMA_MS = 25_000;

function pulisci(s: unknown): string {
  return String(s ?? "").replace(/^[\s"«»“”']+|[\s"«»“”']+$/g, "").replace(/\s+/g, " ").trim();
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const auth = await requireAuth(req);
    if (!auth.ok) return risposta({ error: auth.error }, auth.status);
    const accesso = await controllaAccesso(adminClient(), auth.userId);
    if (!accesso.ok) return risposta({ error: accesso.error, motivo: accesso.motivo }, accesso.status);

    const body = await req.json().catch(() => ({}));
    const frase = pulisci(body?.frase).slice(0, 600);
    const perche = pulisci(body?.perche).slice(0, 400);
    const proposta = pulisci(body?.proposta).slice(0, 400);
    const contesto = String(body?.contesto ?? "").slice(0, 1500);
    const brandId = typeof body?.brandId === "string" ? body.brandId : "";
    if (frase.length < 3) return risposta({ error: "Manca la frase da riscrivere." }, 400);

    // Lo stesso cast delle altre funzioni: i tipi di SupabaseClient di esm.sh non combaciano fra loro.
    // deno-lint-ignore no-explicit-any
    const admin = adminClient() as any;
    const limite = await requireWithinRateLimit(admin, auth.userId, "riscrivi-frase", 30, 60);
    if (!limite.ok) return risposta({ error: "Hai chiesto molte riscritture in un minuto: aspetta qualche secondo e riprova." }, 429);

    let brand: Record<string, unknown> | null = null;
    if (brandId) {
      const own = await assertBrandOwnership(admin, auth.userId, brandId);
      if (!own.ok) return risposta({ error: "Brand non trovato." }, own.status);
      const { data } = await admin.from("brands").select("*").eq("id", brandId).maybeSingle();
      brand = (data as Record<string, unknown>) || null;
    }
    const sanitario = String(brand?.professione ?? "") !== "altro";
    const persona = String(brand?.persona_scrittura ?? "noi") === "io" ? "io" : "noi";
    const coseDaNonDire = Array.isArray(brand?.parole_da_evitare) ? brand?.parole_da_evitare : [];

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) return risposta({ error: "Il servizio di scrittura non è configurato: avvisa l'assistenza." }, 500);

    // Revisione 15 (09/12/2026): chi pubblica, per il luogo e la disciplina
    // nelle regole e nel controllo della frase riscritta.
    const prof = brand ? resolveProfession(brand as ProfessionBrandLike) : null;
    const chi = prof ? chiPubblica(prof) : null;
    const unLuogo = prof?.profile.luogo === "centro" ? "un centro" : prof?.profile.luogo === "palestra" ? "una palestra" : "uno studio";
    const opz: OpzioniSemaforo = { sanitario, coseDaNonDire, ...(chi ? { chi } : {}) };
    const prima = gialliDaCorreggere(semaforo(frase, opz));

    const prompt = `Riscrivi questa frase di un contenuto social di ${unLuogo}${sanitario ? (unLuogo === "una palestra" ? "" : " sanitario") : ""}.

FRASE: «${frase}»
PROBLEMA: ${perche || "va resa adatta alla pubblicazione"}
${proposta ? `COME CORREGGERLA: ${proposta}` : ""}
${contesto ? `TESTO INTORNO (solo per capire il senso, non riscriverlo):\n${contesto}` : ""}

Regole:
- Riscrivi la frase INTERA, in italiano naturale e corretto, con lo stesso senso e la stessa lunghezza circa. Non tagliare parole lasciando la frase zoppa.
- Togli solo il problema indicato. Se il problema è un esito o una promessa, di' cosa si fa, per chi e come.
- Scrivi in prima persona ${persona === "io" ? "singolare («io», «mi», «scrivimi»)" : "plurale («noi», «ci», «scrivici»)"}.
- Niente virgolette, niente emoji, niente punti esclamativi in più.
${sanitario ? `\n${REGOLA_CLAIM}\n\n${regolaSemaforo(chi)}` : ""}
${regolaCoseDelBrand(coseDaNonDire)}

Rispondi SOLO con JSON: {"frase": "..."}`;

    let migliore = "";
    let gialliMigliore = Number.POSITIVE_INFINITY;
    for (let giro = 0; giro < 2; giro++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), DURATA_MASSIMA_MS);
      let testo = "";
      try {
        const r = await Promise.race([
          callGeminiWithRetry({
            apiKey: GEMINI_API_KEY,
            model: MODELLO,
            maxRetries: 2,
            body: {
              contents: [{ parts: [{ text: prompt + (giro > 0 ? `\n\nLa prima riscrittura («${migliore}») aveva ancora un problema: correggilo.` : "") }] }],
              generationConfig: { temperature: 0.4, responseMimeType: "application/json" },
            },
          }),
          new Promise<never>((_, no) => ctrl.signal.addEventListener("abort", () => no(new Error("tempo"))))
        ]);
        if (!r.ok) continue;
        const raw = r.data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "";
        try { testo = pulisci(JSON.parse(raw)?.frase); } catch { testo = pulisci(raw); }
      } catch {
        // tempo scaduto o rete: si prova il giro dopo
      } finally {
        clearTimeout(timer);
      }
      if (!testo) continue;
      const gialli = gialliDaCorreggere(semaforo(testo, opz));
      if (gialli < gialliMigliore) { migliore = testo; gialliMigliore = gialli; }
      if (gialli === 0) break;
    }

    if (!migliore) return risposta({ error: "Non sono riuscito a riscrivere la frase adesso. Riprova tra poco o correggila a mano." }, 200);
    const risolta = gialliMigliore === 0 || gialliMigliore < prima;
    return risposta({
      frase: migliore,
      risolta,
      avviso: risolta ? null : "La frase riscritta ha ancora qualcosa da rivedere: controllala prima di usarla.",
    });
  } catch (e) {
    console.error("riscrivi-frase", e);
    return risposta({ error: "Qualcosa non ha funzionato nella riscrittura. Riprova tra poco." }, 200);
  }
});
