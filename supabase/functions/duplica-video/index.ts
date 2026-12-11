// «Duplica questo video»: guarda il video originale con Gemini e lo smonta
// nei mattoncini di Kallaway (una volta sola per video: l'analisi resta
// salvata e serve a tutti), poi scrive il copione per il brand dell'utente.
//
//   {azione:'analizza', videoId | inserzioneId}
//   {azione:'copione',  videoId | inserzioneId, brandId, tipo:'esatta'|'vicina'}
//
// Il video si legge con i permessi dell'utente (RLS): chi non vede un
// video nell'app non può nemmeno farselo duplicare.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { adminClient, assertBrandOwnership, requireAuth, requireWithinRateLimit } from "../_shared/auth.ts";
import { controllaAccesso } from "../_shared/accesso.ts";
import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { callGeminiWithRetry } from "../_shared/gemini.ts";
import { MESSAGGIO_TEMPO_SCADUTO, TempoScaduto, eTempoScaduto, scadenzaDa, tempoPerChiamata } from "../_shared/durata.ts";
import { resolveProfession, type ProfessionBrandLike } from "../_shared/brand/profession.ts";
import { bloccoChiPubblica, delMovimento, profiloDelTema } from "../_shared/brand/specialisti.ts";
import { REGOLA_CLAIM, regolaCoseDelBrand } from "../_shared/brand/metodoCopy.ts";
import {
  regolaSemaforo, gialliDaCorreggere, regolaAltraProfessione, regolaData, regolaFattiStudio, regolaTono, regolaUltimiContenuti, semaforo,
  type ContenutoPrecedente, type OpzioniSemaforo, type RigaSemaforo,
} from "../_shared/brand/semaforo.ts";
import { leggiArchivioDiConfronto } from "../_shared/leggiArchivio.ts";
import { testoDelKit } from "../_shared/brand/ideeSicure.ts";
import {
  SISTEMA_ANALISI,
  copioneConCautela,
  messaggioPerLePersone,
  messaggioServizio,
  videoAdatto,
  SISTEMA_COPIONE,
  leggiAnalisi,
  leggiCopione,
  leggiInserzione,
  paroleVietateIn,
  promptAnalisi,
  promptCopione,
  conVociInPiu,
  testoDelCopione,
  testoPerSemaforo,
  urlInserzione,
  parlatoDelCopione,
  vociDelCopione,
  vociFormaDelCopione,
  vociParlatoDelCopione,
  type AnalisiVideo,
  type BrandPerCopione,
  type Copione,
  type TipoCopia,
} from "../_shared/brand/virali.ts";

type Admin = ReturnType<typeof adminClient>;
type Grezzo = Record<string, unknown>;

const MODELLO = "gemini-2.5-flash";
const APIFY = "https://api.apify.com/v2";
// Gemini accetta fino a 20 MB per richiesta: il video in base64 pesa un terzo in più.
const MB_MASSIMI = 14;

type Origine = {
  tabella: "virali_video" | "virali_inserzioni";
  id: string;
  piattaforma: "instagram" | "tiktok" | "inserzione";
  handle: string;
  paese: string;
  views: number | null;
  url: string;
  didascalia: string;
  trascrizione: string | null;
  video_url: string | null;
  analisi: AnalisiVideo | null;
  ad_id?: string;
};

serve(async (req) => {
  const pre = handlePreflight(req);
  if (pre) return pre;
  // Durata massima (revisione v4, riga 1): sotto i 150 s del gateway.
  const scadenza = scadenzaDa();

  try {
    const auth = await requireAuth(req);
    if (!auth.ok) return jsonResponse(req, { error: auth.error }, auth.status);
    const admin = adminClient();
    const accesso = await controllaAccesso(admin, auth.userId);
    if (!accesso.ok) return jsonResponse(req, { error: accesso.error, motivo: accesso.motivo }, accesso.status);
    const rl = await requireWithinRateLimit(admin, auth.userId, "duplica-video", 10, 60);
    if (!rl.ok) return jsonResponse(req, { error: rl.error }, 429);

    const body = await req.json().catch(() => ({}));
    const azione = String(body?.azione || "");
    const gemini = Deno.env.get("GEMINI_API_KEY");
    if (!gemini) return jsonResponse(req, { error: "Questa funzione non è ancora attiva: scrivici per attivarla." }, 500);

    const origine = await caricaOrigine(auth.authHeader, body);
    if (!origine) return jsonResponse(req, { error: "Video non trovato" }, 404);

    const analisi = origine.analisi || (await analizza(admin, gemini, origine, scadenza));
    // Note revisione v4: un video di ballo dava «Perché funziona» e nessun
    // copione, senza un messaggio. Se non si può rifare, lo si dice subito.
    const adatto = videoAdatto(analisi);

    if (azione === "analizza") return jsonResponse(req, { ok: true, analisi, adatto });

    if (azione === "copione") {
      if (!adatto.adatto) return jsonResponse(req, { ok: false, nonAdatto: true, motivo: adatto.motivo, analisi });
      const brandId = String(body?.brandId || "");
      const tipo: TipoCopia = body?.tipo === "vicina" ? "vicina" : "esatta";
      // Argomento scelto dall'utente: la struttura dell'originale si applica
      // a questo tema (prima lo sceglieva da solo il modello).
      const argomento = typeof body?.argomento === "string" ? body.argomento.trim().slice(0, 200) : "";
      const own = await assertBrandOwnership(admin, auth.userId, brandId);
      if (!own.ok) return jsonResponse(req, { error: own.error }, own.status);
      const { data: brand } = await admin.from("brands").select("*").eq("id", brandId).maybeSingle();
      if (!brand) return jsonResponse(req, { error: "Brand non trovato" }, 404);

      // Rev8 (note v6): «Già detto» del copione guarda tutto l'archivio del
      // brand (post, storie, reel, copioni), come gli altri moduli.
      const ultimi = await leggiArchivioDiConfronto(admin, { userId: auth.userId, brandId, primo: "copione" });
      const copione = await scriviCopione(gemini, analisi, tipo, brand as BrandPerCopione & Grezzo, origine, argomento, scadenza, ultimi);
      const { data: salvato, error } = await admin.from("virali_copioni").insert({
        user_id: auth.userId,
        brand_id: brandId,
        video_id: origine.tabella === "virali_video" ? origine.id : null,
        inserzione_id: origine.tabella === "virali_inserzioni" ? origine.id : null,
        tipo,
        copione,
      }).select("id, creato_il").single();
      if (error) console.error("Copione non salvato:", error.message);
      return jsonResponse(req, { ok: true, analisi, copione, copioneId: salvato?.id || null });
    }

    return jsonResponse(req, { error: "azione sconosciuta" }, 400);
  } catch (e) {
    if (eTempoScaduto(e)) {
      console.warn("duplica-video: tempo massimo superato");
      return jsonResponse(req, { error: MESSAGGIO_TEMPO_SCADUTO, tempoScaduto: true });
    }
    const msg = e instanceof Error ? e.message : "Errore sconosciuto";
    console.error("duplica-video:", msg);
    // Revisione v6: niente nomi tecnici a vista («Gemini non ha scritto il
    // copione (503)»): una frase italiana con cosa fare.
    return jsonResponse(req, { error: messaggioPerLePersone(msg) }, 500);
  }
});

/** Legge il video o l'inserzione con i permessi dell'utente. */
async function caricaOrigine(authHeader: string, body: Grezzo): Promise<Origine | null> {
  const utente = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  if (body?.videoId) {
    const { data } = await utente.from("virali_video").select("*").eq("id", String(body.videoId)).maybeSingle();
    if (!data) return null;
    const v = data as Grezzo;
    return {
      tabella: "virali_video",
      id: String(v.id),
      piattaforma: v.piattaforma as "instagram" | "tiktok",
      handle: String(v.handle),
      paese: String(v.paese),
      views: (v.views as number | null) ?? null,
      url: String(v.url),
      didascalia: String(v.didascalia || ""),
      trascrizione: (v.trascrizione as string | null) ?? null,
      video_url: (v.video_url as string | null) ?? null,
      analisi: (v.analisi as AnalisiVideo | null) ?? null,
    };
  }
  if (body?.inserzioneId) {
    const { data } = await utente.from("virali_inserzioni").select("*").eq("id", String(body.inserzioneId)).maybeSingle();
    if (!data) return null;
    const a = data as Grezzo;
    return {
      tabella: "virali_inserzioni",
      id: String(a.id),
      piattaforma: "inserzione",
      handle: String(a.pagina),
      paese: String(a.paese),
      views: null,
      url: urlInserzione(String(a.ad_id)),
      didascalia: [a.titolo, a.testo].filter(Boolean).join("\n"),
      trascrizione: null,
      video_url: (a.video_url as string | null) ?? null,
      analisi: (a.analisi as AnalisiVideo | null) ?? null,
      ad_id: String(a.ad_id),
    };
  }
  return null;
}

// ── Analisi del video ───────────────────────────────────────────────────

async function analizza(admin: Admin, gemini: string, o: Origine, scadenza?: number): Promise<AnalisiVideo> {
  let video = o.video_url ? await scarica(o.video_url) : null;
  if (!video) {
    // I link delle piattaforme scadono in pochi giorni: se ne chiede uno nuovo ad Apify.
    const nuovo = await linkFresco(o, scadenza);
    if (nuovo) {
      await admin.from(o.tabella).update({ video_url: nuovo }).eq("id", o.id);
      video = await scarica(nuovo);
    }
  }
  if (!video) throw new Error("Non riesco a scaricare il video originale: aprilo sulla piattaforma e riprova più tardi.");

  const res = await callGeminiWithRetry({
    apiKey: gemini,
    model: MODELLO,
    scadenza,
    body: {
      system_instruction: { parts: [{ text: SISTEMA_ANALISI }] },
      contents: [{
        role: "user",
        parts: [
          { text: promptAnalisi({ piattaforma: o.piattaforma, handle: o.handle, didascalia: o.didascalia, trascrizione: o.trascrizione }) },
          { inline_data: { mime_type: video.mime, data: video.base64 } },
        ],
      }],
      generationConfig: { temperature: 0.3, responseMimeType: "application/json" },
    },
  });
  if (res.tempo) throw new TempoScaduto();
  if (!res.ok) {
    console.error("duplica-video: analisi del video non riuscita", res.status);
    throw new Error(messaggioServizio(res.status, "Il servizio che guarda il video"));
  }
  const analisi = leggiAnalisi(testoGemini(res.data));
  await admin.from(o.tabella).update({ analisi, analisi_il: new Date().toISOString() }).eq("id", o.id);
  return analisi;
}

function testoGemini(data: unknown): string {
  const parts = (data as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> })?.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || "").join("");
}

async function scarica(url: string): Promise<{ base64: string; mime: string } | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) return null;
    const lunghezza = Number(res.headers.get("content-length") || 0);
    if (lunghezza > MB_MASSIMI * 1_000_000) throw new Error(`Video troppo pesante da guardare (${Math.round(lunghezza / 1_000_000)} MB)`);
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength < 10_000) return null;
    if (buf.byteLength > MB_MASSIMI * 1_000_000) throw new Error(`Video troppo pesante da guardare (${Math.round(buf.byteLength / 1_000_000)} MB)`);
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    const tipo = res.headers.get("content-type") || "";
    return { base64: btoa(bin), mime: tipo.startsWith("video/") ? tipo.split(";")[0] : "video/mp4" };
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("Video troppo pesante")) throw e;
    return null;
  }
}

async function apifySync(attore: string, input: Grezzo, scadenza?: number): Promise<Grezzo[]> {
  const token = Deno.env.get("APIFY_API_TOKEN");
  if (!token) return [];
  // Apify può tenere la chiamata aperta 120 s: mai oltre il tempo che resta,
  // lasciando 40 s a Gemini per guardare il video.
  const ms = tempoPerChiamata(scadenza === undefined ? undefined : scadenza - 40_000, 120_000);
  if (ms === null) return [];
  try {
    const res = await fetch(`${APIFY}/acts/${attore}/run-sync-get-dataset-items?token=${token}&timeout=${Math.max(10, Math.floor(ms / 1000) - 5)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(ms),
    });
    if (!res.ok) return [];
    const items = await res.json();
    return Array.isArray(items) ? items : [];
  } catch (e) {
    console.warn("Apify non ha risposto in tempo:", e instanceof Error ? e.message : String(e));
    return [];
  }
}

async function linkFresco(o: Origine, scadenza?: number): Promise<string | null> {
  if (o.piattaforma === "instagram") {
    const [p] = await apifySync("apify~instagram-scraper", { directUrls: [o.url], resultsType: "posts", resultsLimit: 1, addParentData: false }, scadenza);
    return typeof p?.videoUrl === "string" ? p.videoUrl : null;
  }
  if (o.piattaforma === "tiktok") {
    const [p] = await apifySync("clockworks~tiktok-scraper", { postURLs: [o.url], resultsPerPage: 1, shouldDownloadVideos: true, shouldDownloadCovers: false }, scadenza);
    const media = Array.isArray(p?.mediaUrls) ? (p.mediaUrls as unknown[]).find((u) => typeof u === "string") as string | undefined : undefined;
    if (!media) return null;
    // I file scaricati da Apify stanno nel suo archivio: si leggono col token.
    const token = Deno.env.get("APIFY_API_TOKEN");
    return media.includes("api.apify.com") && token && !media.includes("token=")
      ? `${media}${media.includes("?") ? "&" : "?"}token=${token}`
      : media;
  }
  if (o.ad_id) {
    const [a] = await apifySync("apify~facebook-ads-scraper", { startUrls: [{ url: urlInserzione(o.ad_id) }], resultsLimit: 1 }, scadenza);
    return a ? leggiInserzione(a, new Date())?.video_url || null : null;
  }
  return null;
}

// ── Copione ─────────────────────────────────────────────────────────────

async function scriviCopione(gemini: string, analisi: AnalisiVideo, tipo: TipoCopia, brand: BrandPerCopione & Grezzo, o: Origine, argomento = "", scadenza?: number, ultimi: ContenutoPrecedente[] = []) {
  const prof = resolveProfession(brand as ProfessionBrandLike);
  const sanitario = prof.id !== "altro";
  const g = brand as Grezzo;
  // fatti_studio sta in una migrazione non ancora applicata: si legge se c'è.
  const fattiStudio = typeof g.fatti_studio === "string" ? g.fatti_studio : "";
  const fonti = testoDelKit(g);
  // Rev8 (note v6): il copione segue le regole dei post: cose da non dire,
  // tema di un'altra professione (coi servizi del Kit), ultimi contenuti.
  // Revisione 15 (09/12/2026): chi pubblica, coi suoi esempi; per un centro
  // lo specialista che parla sull'argomento.
  const io = String((g as { persona_scrittura?: unknown }).persona_scrittura ?? "") === "io";
  const pt = profiloDelTema(prof, { tema: argomento, servizi: g.servizi });
  const movimento = delMovimento(prof, { tema: argomento, servizi: g.servizi });
  const regole = [
    bloccoChiPubblica(prof, { tema: argomento, servizi: g.servizi, io }),
    // Gli esempi del metodo parlano di spalla e respiri: a chi fa un altro
    // mestiere si dà la forma con parole sue.
    movimento ? "" : `=== ESEMPI PER QUESTA PROFESSIONE ===\nGli esempi delle regole qui sopra (la spalla, i respiri) mostrano solo la FORMA. Per chi pubblica, il richiamo del target suona così: «${pt.esempi.domanda}»; il consiglio pratico così: «${pt.esempi.azione}».`,
    sanitario ? REGOLA_CLAIM : "",
    sanitario ? regolaSemaforo(pt.chi) : "",
    sanitario && argomento ? regolaAltraProfessione(argomento, fonti, g.servizi, pt.chi) : "",
    regolaCoseDelBrand(brand.parole_da_evitare || []),
    regolaFattiStudio(fattiStudio),
    regolaTono(brand.tono_voce, undefined, pt.esempi),
    regolaUltimiContenuti(ultimi),
    regolaData(),
  ].filter(Boolean).join("\n\n");
  const prompt = promptCopione({
    analisi,
    tipo,
    brand,
    bloccoProfessione: regole,
    origine: { piattaforma: o.piattaforma === "inserzione" ? "inserzione Meta" : o.piattaforma, handle: o.handle, paese: o.paese, views: o.views },
    argomento,
    luogo: pt.chi.luogo,
  });
  const chiedi = async (testo: string) => {
    const res = await callGeminiWithRetry({
      apiKey: gemini,
      model: MODELLO,
      scadenza,
      body: {
        system_instruction: { parts: [{ text: SISTEMA_COPIONE }] },
        contents: [{ role: "user", parts: [{ text: testo }] }],
        generationConfig: { temperature: 0.7, responseMimeType: "application/json" },
      },
    });
    if (res.tempo) throw new TempoScaduto();
    if (!res.ok) {
      console.error("duplica-video: copione non scritto", res.status);
      throw new Error(messaggioServizio(res.status));
    }
    return leggiCopione(testoGemini(res.data), tipo);
  };

  // Il copione passa dallo stesso filtro dei reel (note revisione v5,
  // 02/12/2026: il riquadro «Da rivedere prima di registrare» non compariva e
  // «Il primo passo, quindi, per eliminare quei sintomi di vertigini» passava):
  // semaforo comune + voci del copione (esercizio rimasto da un'altra parte del
  // corpo, «segui e starai meglio», materiale che il Kit non ha) + parole
  // vietate. Se c'è qualcosa, UNA riscrittura con l'elenco delle frasi; si
  // tiene solo se ha meno problemi della prima.
  const opz: OpzioniSemaforo = {
    sanitario,
    coseDaNonDire: brand.parole_da_evitare || [],
    fonti,
    oggi: new Date(),
    fattiStudio,
    ultimi,
    ...(argomento ? { richiesta: argomento } : {}),
    // Revisione 15: i messaggi parlano del luogo e della disciplina di chi pubblica.
    chi: pt.chi,
  };
  // Il tema dell'originale: topic e seed (revisione v6: «mal di schiena»
  // da solo non diceva la zona, il seed sì).
  const temaOriginale = [analisi.topic, analisi.seed].map((x) => String(x || "").trim()).filter(Boolean).join(" · ");
  const conTema = (c: Copione): Copione => ({
    ...c,
    ...(argomento ? { argomento } : {}),
    ...(temaOriginale ? { tema_originale: temaOriginale } : {}),
  });
  // Ogni gesto chiesto al paziente vuole la frase di cautela, prima
  // dell'invito finale (revisione v6: la stessa regola dei reel,
  // azionePerIlPaziente; prima valeva solo per autotest ed esercizi a chi ha
  // vertigini, formicolii, dolore che scende).
  // Revisione v7 (08/12/2026): chi guarda sempre al «tu», lo studio nella
  // persona del Kit («voglio che inizi» col Kit al plurale), forme sbagliate
  // corrette, il telefono a schermo e non a voce. Prima della cautela, così
  // la durata conta tutto.
  const persona = typeof g.persona_scrittura === "string" ? g.persona_scrittura : null;
  const conFraseDiCautela = (grezzo: Copione): Copione => {
    const c = parlatoDelCopione(grezzo, { persona, kit: fonti });
    return copioneConCautela(c, sanitario);
  };
  // Rev8: una sola CTA (riga «Durata e forma») e «Già detto» col formato.
  const righeDi = (c: Copione): RigaSemaforo[] => conVociInPiu(semaforo(testoPerSemaforo(c), {
    ...opz,
    nuovo: { titolo: c.argomento || c.titolo, gancio: c.hook_parlato || c.frasi[0] || null, cta: c.cta || null, formato: "copione" },
    forma: [...vociFormaDelCopione(c), ...vociParlatoDelCopione(c, { persona })],
  }), vociDelCopione(c, { kit: fonti, sanitario }));
  const vietateDi = (c: Copione) => paroleVietateIn(testoDelCopione(c), brand.parole_da_evitare || []);
  // Revisione 16: la riga «Tema da medico» resta gialla con qualunque parola,
  // quindi non fa riscrivere il copione e non entra nell'elenco delle correzioni.
  const problemiDi = (c: Copione) => gialliDaCorreggere(righeDi(c)) + vietateDi(c).length;

  let copione = conFraseDiCautela(conTema(await chiedi(prompt)));
  if (problemiDi(copione) > 0) {
    const elenco = [
      ...vietateDi(copione).map((p) => `- La parola «${p}» non si usa mai: toglila.`),
      ...righeDi(copione).filter((r) => r.id !== "tema_medico").flatMap((r) => r.voci).map((v) => `- ${v.frase ? `«${v.frase}»: ` : ""}${v.perche}${v.proposta ? ` → ${v.proposta}` : ""}`),
    ].slice(0, 14).join("\n");
    try {
      const secondo = conFraseDiCautela(conTema(await chiedi(`${prompt}\n\nHai già scritto questo copione:\n${JSON.stringify(copione)}\n\nRiscrivilo uguale (stessa struttura, stessa lunghezza) correggendo SOLO questi punti:\n${elenco}`)));
      if (problemiDi(secondo) < problemiDi(copione)) copione = secondo;
    } catch (e) {
      console.error("duplica-video: riscrittura del copione non riuscita:", e instanceof Error ? e.message : e);
    }
  }
  // Quello che resta lo mostra il semaforo sotto il copione, con «Riscrivi
  // con un clic». da_rivedere resta per i copioni letti da altre parti.
  const avvisi = righeDi(copione).flatMap((r) => r.voci).map((v) => `${v.frase ? `«${v.frase}»: ` : ""}${v.perche}${v.proposta ? ` → ${v.proposta}` : ""}`);
  return avvisi.length ? { ...copione, da_rivedere: avvisi } : copione;
}
