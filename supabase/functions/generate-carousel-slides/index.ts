// Pipeline di PRODUZIONE caroselli (sostituisce SlideTemplate DOM + Pixabay).
//
// Per ogni slide del copy: reference image = template_variants del ruolo,
// prompt = prompt_skeleton con i placeholder risolti, NB2 genera la slide
// finale nel formato del template (1:1 o 4:5). Una slide fallita non
// uccide il job.
//
// Persistenza e progresso: ogni run crea una riga in produced_carousels;
// le slide vengono aggiornate nel jsonb man mano che escono e il client
// segue via Realtime (+ polling di sicurezza).
//
// Actions:
//   generate      → crea la riga, risponde 202, produce in background
//   regenerate    → una singola slide di una riga esistente (sincrona)
//   riprendi      → rilancia in background le slide che mancano a una riga
//                   (tasto «Crea le slide» sui caroselli senza slide)
//   disegna_slide → interna: disegna UNA slide di un template a layout
//
// Dal 01/12/2026 «generate» lo chiama anche generate-content, appena il
// testo di ogni variante è pronto: le slide si fanno sul server anche se la
// pagina viene chiusa (note revisione v4).
//
// Template a layout (genome.layout, dal 06/11/2026): niente NB2, le slide le
// disegna il server con Satori + Resvg (testo esatto), una per chiamata per
// stare nel limite di CPU delle edge function.
//
// Dal 24/12/2026 la copertina esce sempre con un'immagine: la foto dello
// studio che c'entra col tema, altrimenti una foto realistica fatta dal
// modello delle immagini (vedi immagineDiCopertina). Il testo resta
// impaginato dal server; il modello non disegna più nessuna slide intera,
// nemmeno per il brand del pilota.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { adminClient, requireAuth, assertBrandOwnership, requireWithinRateLimit } from "../_shared/auth.ts";
import { controllaAccesso, controllaCrediti, creditiPerImmagine } from "../_shared/accesso.ts";
import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { callGeminiWithRetry } from "../_shared/gemini.ts";
import { MESSAGGIO_TEMPO_SCADUTO, scadenzaDa, tempoPerChiamata } from "../_shared/durata.ts";
import { logGeneration } from "../_shared/historyLogger.ts";
import { sanitize } from "../_shared/brand/genesisPrompt.ts";
import type { SlideRole } from "../_shared/brand/archetypes.ts";
import { COST_NB2_IMAGE_1K } from "../_shared/brand/costs.ts";
import { resolveProfession, type ProfessionBrandLike } from "../_shared/brand/profession.ts";
import { evidenziaAuto, immagineGarantita, isLayoutId, produceConNb2, vuoleFoto, type Immagine, type LayoutId } from "../_shared/brand/layouts.ts";
import { FILE_FOTO_COPERTINA, FORMATO_FOTO_COPERTINA, motoreFotoCopertina, promptFotoCopertina } from "../_shared/brand/fotoCopertina.ts";
import { layoutDelleSlide } from "../_shared/brand/layoutScelto.ts";
import { messaggioBrand, messaggioLimite, messaggioLogin } from "../_shared/messaggiAccesso.ts";
import { applicaSlide, chiudiProduzione, contaFatte, scriviSlides, statoFinale, type IoRiga, type RigaSlides } from "../_shared/brand/carouselSlides.ts";
import {
  DISEGNI_IN_PARALLELO, caricaFoto, chiamaDisegno, coloriDelBrand, dimensioniFoto, disegnaLayout, fotoDelBrand, immagineDaByte, logoDelBrand, logoSuScuro,
} from "../_shared/layoutRender.ts";
import { chiaveFoto, fotoAbbastanzaGrande, fotoCopertinaEChiusura, fotoPerTema, paroleDelTema, postoFoto } from "../_shared/brand/postCaroselli.ts";
import { fuocoDaTag } from "../_shared/brand/fotoBrand.ts";

const IMAGE_MODEL = "gemini-3.1-flash-image";
const IMAGE_MODEL_FALLBACK = "nano-banana-pro-preview";

// Cascate modelli per brands.image_model (listino crediti in ImageModelCard).
// gpt-2 e stock ripiegano su nano-2: la produzione con reference image e
// supportata solo dai modelli Gemini (dichiarato nella card impostazioni).
const MODEL_CASCADES: Record<string, string[]> = {
  "nano-2": [IMAGE_MODEL, IMAGE_MODEL_FALLBACK],
  "nano-pro": ["gemini-3-pro-image", IMAGE_MODEL_FALLBACK, IMAGE_MODEL],
  "gpt-2": [IMAGE_MODEL, IMAGE_MODEL_FALLBACK],
  "stock": [IMAGE_MODEL, IMAGE_MODEL_FALLBACK],
};
// 6 in parallelo: un carosello tipico (5-6 slide) parte in un'unica ondata,
// eventuali 429 li assorbe callGeminiWithRetry.
const CONCURRENCY = 6;
const OUTPUT_BUCKET = "carousel-images";

type SlideInput = {
  index: number;
  role: SlideRole;
  title: string;
  body?: string;
  /** Pulsante della slide di chiusura: il bottone_cta del copy. */
  button?: string;
  number?: string;
  illustration?: string;
};

type SlideRecord = SlideInput & {
  path: string | null;
  error: string | null;
  status: "pending" | "done" | "failed";
  /** La foto usata, per la riga Foto del semaforo nella pagina (revisione v5). */
  foto?: { chiave: string; tags: string[]; larghezza: number | null; altezza: number | null } | null;
  /** Solo copertina: le foto di copertina degli ultimi due caroselli del brand. */
  foto_recenti?: string[];
  /** Slide disegnata dal server coi layout: il logo c'è già, la pagina non lo rimette sopra. */
  disegno?: "layout";
  /** Solo copertina: com'è andata l'immagine fatta dal modello (vedi immagineDiCopertina). */
  foto_ai?: FotoAi | null;
};

/**
 * L'immagine di copertina fatta dal modello: «nuova» (generata adesso, si
 * paga), «riusata» (già fatta per questo carosello, non si paga di nuovo),
 * «senza_crediti» e «non_arrivata» (la copertina esce senza immagine e la
 * pagina dice perché).
 */
type FotoAi = "nuova" | "riusata" | "senza_crediti" | "non_arrivata";

/**
 * Le foto di copertina degli ultimi due caroselli del brand prodotti prima di
 * questo (revisione v5: la stessa foto in copertina su tre caroselli su tre).
 * Copertina e chiusura, disegnate in due chiamate, leggono la stessa lista.
 */
async function copertineRecenti(supabase: ReturnType<typeof adminClient>, brandId: string, rowId: string, creato: string | null): Promise<string[]> {
  try {
    let q = supabase.from("produced_carousels").select("slides").eq("brand_id", brandId).neq("id", rowId);
    if (creato) q = q.lt("created_at", creato);
    const { data } = await q.order("created_at", { ascending: false }).limit(2);
    return ((data || []) as Array<{ slides: SlideRecord[] | null }>)
      .map((r) => (Array.isArray(r.slides) ? r.slides.find((x) => x?.index === 0)?.foto?.chiave : null) || "")
      .filter(Boolean);
  } catch (e) {
    console.warn("copertine recenti non lette:", (e as Error).message);
    return [];
  }
}

type VariantRow = {
  slide_role: SlideRole;
  storage_bucket: string;
  storage_path: string;
  prompt_skeleton: string;
  genome: { archetype?: string; format?: string; layout?: string; layout_etichetta?: string } | null;
};

type PaletteColors = { bg_color: string; title_color: string; body_color: string };

function resolveSkeleton(skeleton: string, slide: SlideInput, colors: PaletteColors, kicker: string): string {
  let prompt = skeleton
    .replaceAll("{{kicker}}", kicker)
    .replaceAll("{{title}}", slide.title || "")
    .replaceAll("{{body}}", slide.body || "")
    .replaceAll("{{number}}", slide.number || String(slide.index + 1).padStart(2, "0"))
    .replaceAll("{{illustration}}", slide.illustration || slide.title || "")
    .replaceAll("{{bg_color}}", colors.bg_color)
    .replaceAll("{{title_color}}", colors.title_color)
    .replaceAll("{{body_color}}", colors.body_color);

  // Alcuni archetipi hanno un piccolo label accanto al numero: nei template
  // generati prima del fix il segnaposto era la parola letterale "Label".
  // Istruzione globale: mai copiarla, sostituirla con una parola vera.
  if (slide.role === "content") {
    prompt +=
      "\nIf the layout includes a short label next to the index number, write there ONE real Italian word " +
      "that categorizes this slide content (for example Postura, Metodo, Consiglio). " +
      "Never write placeholder words such as Label, Testo or Categoria." +
      "\nAny image or illustration on this slide must be a CUTOUT: subject isolated along its own silhouette " +
      "directly on the flat background, like a sticker. Never place images inside rectangles: " +
      "no straight photo edges, no frames, no photo boxes.";
  }

  return sanitize(prompt);
}

// ── Colori del brand kit ───────────────────────────────────────────────
// Regola della revisione 03/11: se il colore primario è nel kit, le slide
// usano quello. I default FisioAccordo (presenti su ogni brand appena creato)
// non contano come scelta del cliente.
const DEFAULT_KIT_COLORS = new Set(["#554697", "#e6007e", "#1a1a2e"]);

function coloreSceltoDalKit(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  return /^#[0-9a-f]{6}$/.test(s) && !DEFAULT_KIT_COLORS.has(s) ? s : null;
}

// ── Controllo del testo renderizzato ───────────────────────────────────
// Le slide sono PNG disegnate dal modello: a volte il titolo esce doppio,
// sovrapposto o troncato («PERCHÉ LA SPALLA PERCHÉ LA…», «ANCHE IDA DA
// FERMA»). Dopo la generazione si trascrive il testo dell'immagine e si
// confronta col titolo atteso; in caso di problema si ritenta una volta.
const VERIFY_MODEL = "gemini-2.5-flash";

function normalizzaTesto(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** null = testo a posto; altrimenti il problema trovato (per log e retry). */
async function problemaTestoRenderizzato(
  apiKey: string,
  bytes: Uint8Array,
  titoloAtteso: string,
  scadenza?: number,
): Promise<string | null> {
  const atteso = normalizzaTesto(titoloAtteso);
  if (!atteso || atteso.length < 4) return null;
  try {
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    const res = await callGeminiWithRetry({
      apiKey,
      model: VERIFY_MODEL,
      // Lettura del testo: 30 s bastano; se il tempo finisce la slide passa.
      tempoMassimoMs: 30_000,
      scadenza,
      body: {
        contents: [{
          role: "user",
          parts: [
            { inline_data: { mime_type: "image/png", data: btoa(bin) } },
            { text: "Trascrivi TUTTO il testo leggibile in questa immagine, nell'ordine in cui appare, compresi i pezzi ripetuti. Rispondi solo con JSON: {\"testo\": \"tutto il testo, separato da spazi\"}" },
          ],
        }],
        generationConfig: { temperature: 0, responseMimeType: "application/json" },
      },
    });
    const raw = res?.data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const parsed = JSON.parse(raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim());
    const visto = normalizzaTesto(String(parsed?.testo || ""));
    if (!visto) return null; // trascrizione vuota: non giudico, meglio nessun falso positivo

    // Titolo duplicato: la stringa intera compare più di una volta.
    const occorrenze = visto.split(atteso).length - 1;
    if (occorrenze > 1) return "il titolo è uscito doppio";

    // Titolo mancante o troncato: meno di metà delle parole significative.
    const parole = atteso.split(" ").filter((w) => w.length >= 3);
    if (parole.length === 0) return null;
    const presenti = parole.filter((w) => visto.includes(w)).length;
    if (presenti / parole.length < 0.5) return "il titolo è mancante o troncato";
    return null;
  } catch (e) {
    // Il controllo non deve mai bloccare la produzione: in dubbio, passa.
    console.warn("verifica testo saltata:", (e as Error).message);
    return null;
  }
}

async function downloadAsBase64(
  supabase: ReturnType<typeof adminClient>,
  bucket: string,
  path: string,
): Promise<string | null> {
  const { data, error } = await supabase.storage.from(bucket).download(path);
  if (error || !data) return null;
  const buf = new Uint8Array(await data.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) {
    bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

async function generateSlide(
  apiKey: string,
  referenceB64: string,
  prompt: string,
  aspectRatio: string,
  models: string[],
  scadenza?: number,
): Promise<Uint8Array | null> {
  for (const model of models) {
    try {
      const result = await callGeminiWithRetry({
        apiKey,
        model,
        // Ogni tentativo al massimo 120 s (di serie) e mai oltre la scadenza
        // della richiesta, se c'è (tenuta sotto sforzo, revisione v4 riga 1).
        scadenza,
        body: {
          contents: [{
            role: "user",
            parts: [
              { inline_data: { mime_type: "image/png", data: referenceB64 } },
              { text: prompt },
            ],
          }],
          generationConfig: {
            responseModalities: ["IMAGE"],
            imageConfig: { aspectRatio, imageSize: "1K" },
          },
        },
      });
      const parts = result?.data?.candidates?.[0]?.content?.parts as Array<Record<string, unknown>> | undefined;
      const inline = parts?.find((p) => p.inlineData) as { inlineData?: { data?: string } } | undefined;
      const b64 = inline?.inlineData?.data;
      if (b64) return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      // Tempo finito: niente altri modelli, chi chiama risponde subito.
      if (result?.tempo) return null;
    } catch (e) {
      console.warn(`Slide gen con ${model} fallita:`, (e as Error).message);
    }
  }
  return null;
}

async function runPool<T>(jobs: Array<() => Promise<T>>, limit: number): Promise<T[]> {
  const results: T[] = [];
  let idx = 0;
  async function worker() {
    while (idx < jobs.length) {
      const my = idx++;
      results[my] = await jobs[my]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, worker));
  return results;
}

/**
 * Accesso alla riga per `scriviSlides`: la scrittura passa solo se la riga ha
 * ancora la versione letta (confronto su updated_at). Fino al 09/11/2026 si
 * leggeva e riscriveva senza confronto: con 6 slide insieme l'ultima
 * cancellava le altre (riga «ready 5/5» con 4 pending).
 */
function ioRiga(supabase: ReturnType<typeof adminClient>, rowId: string): IoRiga<SlideRecord> {
  return {
    leggi: async () => {
      const { data } = await supabase
        .from("produced_carousels")
        .select("slides, updated_at, status")
        .eq("id", rowId)
        .maybeSingle();
      return data as RigaSlides<SlideRecord> | null;
    },
    scrivi: async (campi, seVersione) => {
      let q = supabase.from("produced_carousels").update(campi).eq("id", rowId);
      if (seVersione) q = q.eq("updated_at", seVersione);
      const { data, error } = await q.select("id");
      if (error) console.warn("scrittura slide non riuscita:", error.message);
      return !error && Array.isArray(data) && data.length > 0;
    },
    adesso: () => Date.now(),
    pausa: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
}

/** Aggiorna una slide nella riga. A produzione già chiusa ricalcola anche lo stato (dopo un «Riprova»). */
async function patchSlide(
  supabase: ReturnType<typeof adminClient>,
  rowId: string,
  slide: SlideRecord,
): Promise<void> {
  await scriviSlides(ioRiga(supabase, rowId), (riga) => {
    const slides = applicaSlide(riga.slides || [], slide);
    const chiusa = riga.status && riga.status !== "producing";
    return { slides, ok_count: contaFatte(slides), ...(chiusa ? { status: statoFinale(slides) } : {}) };
  });
}

/** Una foto senza testo dal modello delle immagini; null se non la dà in tempo. */
async function generaFoto(apiKey: string, prompt: string, models: string[], scadenza: number): Promise<Uint8Array | null> {
  for (const model of models) {
    try {
      const result = await callGeminiWithRetry({
        apiKey,
        model,
        maxRetries: 2,
        tempoMassimoMs: 45_000,
        scadenza,
        body: {
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ["IMAGE"],
            imageConfig: { aspectRatio: FORMATO_FOTO_COPERTINA, imageSize: "1K" },
          },
        },
      });
      const parts = result?.data?.candidates?.[0]?.content?.parts as Array<Record<string, unknown>> | undefined;
      const inline = parts?.find((p) => p.inlineData) as { inlineData?: { data?: string } } | undefined;
      const b64 = inline?.inlineData?.data;
      if (b64) return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      if (result?.tempo) return null;
      console.warn(`Foto di copertina: ${model} non ha dato l'immagine (HTTP ${result?.status})`);
    } catch (e) {
      console.warn(`Foto di copertina con ${model} fallita:`, (e as Error).message);
    }
  }
  return null;
}

/**
 * L'immagine di copertina quando lo studio non ha una foto sua in tema
 * (Attilio, 24/12/2026: le copertine di solo testo «fanno schifo», quelle con
 * un'immagine realistica fatta bene «fanno la differenza»). Quasi nessuno
 * studio ha caricato foto sue: le copertine uscivano quasi tutte di solo testo.
 *
 * - Se per questo carosello l'immagine c'è già (slide rifatta, «Crea le
 *   slide», rigenera) si riusa: non si paga due volte.
 * - Costa come ogni immagine fatta dal modello (listino in ImageModelCard): si
 *   controlla il saldo prima, e si scrive nello storico subito dopo, da dove
 *   il registro dei crediti la conta.
 * - Se i crediti non bastano o il modello non risponde, la copertina esce
 *   senza immagine e il record della slide dice perché.
 */
async function immagineDiCopertina(
  supabase: ReturnType<typeof adminClient>,
  o: { userId: string; brandId: string; rowId: string; brand: Record<string, unknown>; slide: SlideInput },
): Promise<{ foto: Immagine | null; stato: FotoAi }> {
  const cartella = `${o.userId}/${o.rowId}`;
  try {
    const { data: elenco } = await supabase.storage.from(OUTPUT_BUCKET).list(cartella, { search: FILE_FOTO_COPERTINA, limit: 10 });
    const gia = (elenco || []).find((f) => f.name.startsWith(FILE_FOTO_COPERTINA + "."));
    if (gia) {
      const foto = await caricaFoto(supabase, { bucket: OUTPUT_BUCKET, path: `${cartella}/${gia.name}` });
      if (foto) return { foto, stato: "riusata" };
    }

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) return { foto: null, stato: "non_arrivata" };
    const motore = motoreFotoCopertina(o.brand.image_model);
    const crediti = await controllaCrediti(supabase, o.userId, creditiPerImmagine(motore));
    if (!crediti.ok) return { foto: null, stato: "senza_crediti" };

    const { data: riga } = await supabase.from("produced_carousels").select("title, copy").eq("id", o.rowId).maybeSingle();
    const r = riga as { title?: string; copy?: unknown } | null;
    const copia = (r?.copy || {}) as { titolo_carosello?: string; slides?: Array<Record<string, unknown>> };
    const copertina = Array.isArray(copia.slides) ? copia.slides[0] || {} : {};
    const prompt = promptFotoCopertina({
      titolo: o.slide.title || String(copertina.hook || copertina.titolo || "") || copia.titolo_carosello || r?.title || "",
      sottotitolo: o.slide.body || String(copertina.sottotitolo || ""),
      parole: copertina.keywords_stock,
      professione: resolveProfession(o.brand as unknown as ProfessionBrandLike).profile.id,
      coloreLuce: coloreSceltoDalKit(o.brand.colore_primario),
    });
    // Mai oltre 75 s: la slide deve uscire comunque, al limite senza immagine.
    const bytes = await generaFoto(apiKey, prompt, MODEL_CASCADES[motore], scadenzaDa(Date.now(), 75_000));
    const generata = bytes ? immagineDaByte(bytes) : null;
    if (!bytes || !generata) return { foto: null, stato: "non_arrivata" };

    const est = bytes[0] === 0x89 ? "png" : "jpg";
    const path = `${cartella}/${FILE_FOTO_COPERTINA}.${est}`;
    const { error: upErr } = await supabase.storage.from(OUTPUT_BUCKET)
      .upload(path, bytes, { contentType: est === "png" ? "image/png" : "image/jpeg", upsert: true });
    if (upErr) console.warn("foto di copertina non salvata:", upErr.message);
    // immagini e image_model li legge il registro dei crediti; niente
    // `layout: true`, che vuol dire «slide disegnata, gratis».
    await logGeneration({
      userId: o.userId, brandId: o.brandId, type: "carousel", status: "success",
      title: "Immagine di copertina",
      metadata: { phase: "produce-slides", carouselId: o.rowId, foto_copertina: true, immagini: 1, image_model: motore, estimated_cost_usd: COST_NB2_IMAGE_1K },
    });
    // Dallo storage arriva ridotta a 1080 px (meno lavoro per chi disegna).
    const ridotta = upErr ? null : await caricaFoto(supabase, { bucket: OUTPUT_BUCKET, path });
    return { foto: ridotta || generata, stato: "nuova" };
  } catch (e) {
    console.warn("immagine di copertina non riuscita:", (e as Error).message);
    return { foto: null, stato: "non_arrivata" };
  }
}

/** Disegna e carica UNA slide di un template a layout, poi la scrive nella riga. */
async function disegnaSlideLayout(
  supabase: ReturnType<typeof adminClient>,
  userId: string,
  brandId: string,
  rowId: string,
  slide: SlideInput,
  totale: number,
): Promise<SlideRecord> {
  const fallita = (error: string): SlideRecord => ({ ...slide, path: null, error, status: "failed" });
  try {
    const { data: variant } = await supabase
      .from("template_variants")
      .select("genome, prompt_skeleton")
      .eq("brand_id", brandId)
      .eq("slide_role", slide.role)
      .maybeSingle();
    const v = variant as Pick<VariantRow, "genome" | "prompt_skeleton"> | null;

    const { data: brand } = await supabase.from("brands").select("*").eq("id", brandId).single();
    const b = (brand || {}) as Record<string, unknown>;
    const tutte = await fotoDelBrand(supabase, brandId, b);

    // Layout scelto in Impostazioni (genome.layout_scelto, revisione v6),
    // altrimenti quello del template approvato. Senza template (brand nuovo,
    // wizard saltato, proposte mai scelte) o con un template del tipo
    // vecchio, disegnato dal modello: il layout di base, nei colori del kit.
    const layout: LayoutId = layoutDelleSlide({ genoma: b.genome, variante: v?.genome?.layout, haFoto: tutte.length > 0 });

    // Foto: una vera dello studio che c'entra col tema del carosello (le
    // etichette della foto contro titolo e copertina); se nessuna c'entra, la
    // slide va senza foto. Copertina e chiusura mai con la stessa foto, e mai
    // una foto piccola ingrandita (note revisione v4, 27/11/2026: carosello su
    // vertigini e collo con la foto 420×280 del trattamento alla gamba, uguale
    // in apertura e chiusura). Con «usa prima le mie foto, sempre» accesa e
    // l'avatar caricato, la copertina usa il volto del professionista.
    let foto = null;
    let fotoVolto = false;
    // Punto focale della foto del brand (revisione v7, volto tagliato anche
    // in copertina): quello scelto a mano in Galleria, altrimenti quello
    // calcolato al caricamento. Senza, il ritaglio resta al centro. Il
    // riconoscitore di volti delle storie gira nel browser: qui non c'è.
    let fotoFuoco: { x: number; y: number } | null = null;
    let fotoUsata: SlideRecord["foto"] = null;
    let recenti: string[] = [];
    const aTuttaPagina = layout === "foto_editoriale";
    if (vuoleFoto(layout, slide.role) !== "no") {
      const avatar = slide.role === "cover" && b.foto_mie_sempre === true && typeof b.avatar_url === "string" && b.avatar_url
        ? { url: b.avatar_url as string }
        : null;
      if (avatar) {
        foto = await caricaFoto(supabase, avatar);
        if (foto && !fotoAbbastanzaGrande(foto, aTuttaPagina)) foto = null;
        fotoVolto = !!foto;
      }
      if (!foto) {
        const { data: riga } = await supabase.from("produced_carousels").select("title, copy, created_at").eq("id", rowId).maybeSingle();
        const copia = ((riga as { copy?: unknown } | null)?.copy || {}) as { titolo_carosello?: string; slides?: Array<Record<string, unknown>>; variante?: unknown };
        const copertina = Array.isArray(copia.slides) ? copia.slides[0] || {} : {};
        const kw = Array.isArray(copertina.keywords_stock) ? (copertina.keywords_stock as unknown[]).map(String).join(" ") : "";
        const parole = paroleDelTema(
          copia.titolo_carosello || (riga as { title?: string } | null)?.title,
          String(copertina.hook || copertina.titolo || ""), String(copertina.sottotitolo || ""), kw,
          slide.role === "cover" ? slide.title : "",
        );
        const inTema = fotoPerTema(tutte, parole);
        // Copertina: mai la foto di copertina degli ultimi due caroselli; con
        // una sola foto in tema, senza foto. Chiusura: un'altra foto in tema,
        // mai quella della copertina (revisione v5).
        let rif: (typeof inTema)[number] | null;
        if (slide.role === "cover" || slide.role === "cta") {
          recenti = await copertineRecenti(supabase, brandId, rowId, (riga as { created_at?: string } | null)?.created_at ?? null);
          // I post chiesti insieme partono insieme: nessuno vede la copertina
          // dell'altro fra le recenti, quindi ognuno prende la foto libera al
          // posto della sua variante (revisione v5: stessa foto su due post).
          const scelta = fotoCopertinaEChiusura(inTema, recenti, Number(copia.variante) || 0);
          rif = slide.role === "cover" ? scelta.copertina : scelta.chiusura;
        } else {
          rif = inTema[postoFoto(slide.role)] ?? null;
        }
        const dim = rif ? await dimensioniFoto(supabase, rif) : null;
        if (rif && fotoAbbastanzaGrande(dim, aTuttaPagina)) {
          foto = await caricaFoto(supabase, rif);
          const salvato = foto ? fuocoDaTag(rif.tags) : null;
          fotoFuoco = salvato ? { x: salvato.x, y: salvato.y } : null;
          const chiave = chiaveFoto(rif);
          if (foto && chiave) fotoUsata = { chiave, tags: rif.tags, larghezza: dim?.w ?? null, altezza: dim?.h ?? null };
        } else if (rif) {
          console.log("foto scartata: troppo piccola per", layout, slide.role);
        }
      }
    }
    // Nessuna foto dello studio per la copertina: la fa il modello.
    let fotoAi: FotoAi | null = null;
    if (!foto && immagineGarantita(slide.role)) {
      const generata = await immagineDiCopertina(supabase, { userId, brandId, rowId, brand: b, slide });
      foto = generata.foto;
      fotoAi = generata.stato;
      fotoVolto = false;
      fotoFuoco = null;
    }
    const logo = await logoDelBrand(supabase, brandId, b.logo_url);
    const etichetta = v?.genome?.layout_etichetta || resolveProfession(b as unknown as ProfessionBrandLike).kicker;

    const bytes = await disegnaLayout({
      layout,
      role: slide.role,
      colori: coloriDelBrand(b, (b.genome as { palette?: { accent?: string } } | null)?.palette?.accent),
      nome: String(b.nome_business || "Studio"),
      logo,
      // Solo il layout B mette il logo sul fondo scuro senza pillola.
      logoSuScuro: layout === "foto_editoriale" ? await logoSuScuro(logo) : false,
      foto: foto?.src ?? null,
      fotoVolto,
      fotoDim: foto ? { w: foto.w, h: foto.h } : undefined,
      fotoFuoco,
      etichetta,
      titolo: evidenziaAuto(slide.title || ""),
      testo: slide.body || "",
      azione: slide.role === "cta" ? slide.button || "" : "",
      numero: slide.number,
      indice: slide.index,
      totale,
    });
    const path = `${userId}/${rowId}/slide_${slide.index + 1}_${Date.now()}.png`;
    const { error: upErr } = await supabase.storage
      .from(OUTPUT_BUCKET)
      .upload(path, bytes, { contentType: "image/png", upsert: true });
    if (upErr) { console.warn("slide non salvata:", upErr.message); return fallita("La slide non si è salvata: riprova."); }
    return { ...slide, path, error: null, status: "done", disegno: "layout", foto: fotoUsata, ...(slide.role === "cover" ? { foto_recenti: recenti, foto_ai: fotoAi } : {}) };
  } catch (e) {
    console.error("disegno slide fallito:", e);
    return fallita("Il disegno della slide non è riuscito: riprova.");
  }
}

serve(async (req) => {
  const pre = handlePreflight(req);
  if (pre) return pre;
  // Scadenza della rigenerazione sincrona di una slide, sotto i 150 s del
  // gateway; le produzioni in background hanno solo il tetto per chiamata.
  const scadenzaRichiesta = scadenzaDa();

  try {
    const auth = await requireAuth(req);
    if (!auth.ok) { console.warn("accesso:", auth.error); return jsonResponse(req, { error: messaggioLogin(auth.status) }, auth.status); }
    const userId = auth.userId;

    const supabase = adminClient();
    const accesso = await controllaAccesso(supabase, userId);
    if (!accesso.ok) return jsonResponse(req, { error: accesso.error, motivo: accesso.motivo }, accesso.status);
    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return jsonResponse(req, { error: "Richiesta non valida: ricarica la pagina e riprova." }, 400);

    const action = String(body.action || "generate");
    const brandId = String(body.brandId || "");
    const slides = Array.isArray(body.slides) ? (body.slides as SlideInput[]) : [];
    // I colori servono solo ai template NB2: senza, quelli di base.
    const c0 = (body.colors ?? null) as Partial<PaletteColors> | null;
    const colors: PaletteColors = {
      bg_color: c0?.bg_color || "#f7f5f0",
      title_color: c0?.title_color || "#1a1a1a",
      body_color: c0?.body_color || "#1a1a1a",
    };

    if (!brandId) return jsonResponse(req, { error: "Manca il brand: scegline uno e riprova." }, 400);

    // ─── DISEGNA_SLIDE: chiamata dal lavoro in background, una slide ───
    // Niente AI: fuori dal rate limit.
    if (action === "disegna_slide") {
      const own = await assertBrandOwnership(supabase, userId, brandId);
      if (!own.ok) return jsonResponse(req, { error: messaggioBrand(own.status) }, own.status);
      const rowId = String(body.carouselId || "");
      const slide = body.slide as SlideInput | undefined;
      const { data: row } = await supabase
        .from("produced_carousels")
        .select("id, user_id, total")
        .eq("id", rowId)
        .maybeSingle();
      const r0 = row as { user_id: string; total: number } | null;
      if (!r0 || r0.user_id !== userId || !slide) return jsonResponse(req, { error: "Carosello non trovato: ricarica la pagina." }, 404);
      const result = await disegnaSlideLayout(supabase, userId, brandId, rowId, slide, r0.total || 1);
      await patchSlide(supabase, rowId, result);
      return result.path ? jsonResponse(req, { path: result.path }) : jsonResponse(req, { error: result.error }, 500);
    }

    if (action !== "riprendi" && (slides.length === 0 || slides.length > 12)) {
      return jsonResponse(req, { error: "Un carosello ha da 1 a 12 slide." }, 400);
    }

    const own = await assertBrandOwnership(supabase, userId, brandId);
    if (!own.ok) return jsonResponse(req, { error: messaggioBrand(own.status) }, own.status);

    const rl = await requireWithinRateLimit(supabase, userId, "generate-carousel-slides", 20, 60);
    if (!rl.ok) return jsonResponse(req, { error: messaggioLimite("caroselli") }, rl.status);

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) return jsonResponse(req, { error: "Il servizio delle immagini non è configurato: avvisa l'assistenza." }, 500);

    // Template approvati del brand. Fino al 07/11/2026 senza i 3 ruoli la
    // produzione si fermava qui (409 template_not_locked) e chi non aveva
    // logo né template non vedeva mai una slide: ora si disegna col layout
    // di base (vedi disegnaSlideLayout), il template resta un di più.
    const { data: variants, error: varErr } = await supabase
      .from("template_variants")
      .select("slide_role, storage_bucket, storage_path, prompt_skeleton, genome")
      .eq("brand_id", brandId);
    if (varErr) { console.warn("template non letto:", varErr.message); return jsonResponse(req, { error: "Non riesco a leggere il template: riprova tra poco." }, 500); }
    const byRole = new Map<SlideRole, VariantRow>();
    for (const v of (variants || []) as VariantRow[]) byRole.set(v.slide_role, v);
    const templateCompleto = byRole.has("cover") && byRole.has("content") && byRole.has("cta");

    // Modello scelto dallo studio (brands.image_model, card impostazioni) e
    // professione del brand: il suo kicker (es. NUTRIZIONE) sostituisce
    // {{kicker}} nello skeleton della cover.
    const { data: brandPrefs } = await supabase
      .from("brands")
      .select("*")
      .eq("id", brandId)
      .maybeSingle();

    // Le slide le disegna il server (4:5, testo esatto) per tutti: template a
    // layout, nessun template, e anche i template del tipo vecchio (NB2,
    // approvati prima del 06/11/2026), dove il modello sbagliava le parole.
    // Dal 24/12/2026 anche per il brand del pilota (vedi produceConNb2).
    const templateVecchio = templateCompleto && !isLayoutId(byRole.get("content")!.genome?.layout);
    const aLayout = !produceConNb2(
      templateCompleto,
      templateCompleto ? byRole.get("content")!.genome?.layout : null,
      (brandPrefs as { genome?: unknown } | null)?.genome,
    );

    // Formato dal genoma congelato del template (default 1:1 per i vecchi NB2).
    const format = aLayout || byRole.get("content")!.genome?.format === "4:5" ? "4:5" : "1:1";
    const modelKey = String((brandPrefs as { image_model?: string } | null)?.image_model || "nano-2");
    const models = MODEL_CASCADES[modelKey] || MODEL_CASCADES["nano-2"];
    const kicker = resolveProfession(brandPrefs as unknown as ProfessionBrandLike | null).kicker;
    // Il colore del kit comanda sul template: un centro blu non pubblica viola.
    const brandPrimary = coloreSceltoDalKit((brandPrefs as Record<string, unknown> | null)?.colore_primario);
    const brandSecondary = coloreSceltoDalKit((brandPrefs as Record<string, unknown> | null)?.colore_secondario);
    const comeProduce = !templateCompleto ? "layout di base (nessun template)"
      : !aLayout ? "template NB2 " + models.join(" -> ")
      : templateVecchio ? "layout di base (template vecchio non usato)" : "template a layout";
    console.log("Produzione:", comeProduce, "| kicker:", kicker, "| colore kit:", brandPrimary || "(default)");

    // Scarica le 3 reference una volta sola (solo per i template NB2).
    const refCache = new Map<SlideRole, string>();
    for (const role of (aLayout ? [] : ["cover", "content", "cta"]) as SlideRole[]) {
      const v = byRole.get(role)!;
      const b64 = await downloadAsBase64(supabase, v.storage_bucket, v.storage_path);
      if (!b64) return jsonResponse(req, { error: "Il modello grafico di una slide non si apre: rifai il template in Brand Kit e riprova." }, 500);
      refCache.set(role, b64);
    }

    const produceOne = async (
      rowId: string,
      slide: SlideInput,
      scadenza?: number,
    ): Promise<SlideRecord> => {
      const variant = byRole.get(slide.role)!;
      let prompt = resolveSkeleton(variant.prompt_skeleton, slide, colors, kicker);
      // Colori del brand sopra quelli cotti nel template master.
      if (brandPrimary) {
        prompt += "\nBRAND COLOR RULE: the brand primary color is " + brandPrimary +
          (brandSecondary ? " and the secondary is " + brandSecondary : "") +
          ". Every accent and decorative element (shapes, lines, highlighted words, index badge, buttons, underlines) " +
          "must use the brand primary color, NOT the accent color of the reference image. " +
          "Keep the background and text colors specified above.";
      }
      // Niente pallini di posizione finti: disegnati a caso confondono e basta.
      prompt += "\nRender every piece of text exactly once: never duplicate, overlap or truncate the headline. " +
        "If the reference image contains carousel position dots or page indicator dots, REMOVE them completely.";

      let bytes: Uint8Array | null = null;
      let problema: string | null = null;
      for (let tentativo = 0; tentativo < 2; tentativo++) {
        const promptTentativo = tentativo === 0 || !problema
          ? prompt
          : prompt + "\nPREVIOUS ATTEMPT FAILED: " + problema +
            ". Render the headline exactly once, complete, with no overlapping text.";
        bytes = await generateSlide(GEMINI_API_KEY, refCache.get(slide.role)!, promptTentativo, format, models, scadenza);
        if (!bytes) continue;
        problema = await problemaTestoRenderizzato(GEMINI_API_KEY, bytes, slide.title || "", scadenza);
        if (!problema) break;
        console.warn(`Slide ${slide.index}: ${problema} (tentativo ${tentativo + 1})`);
      }
      if (!bytes) {
        const scaduto = scadenza !== undefined && tempoPerChiamata(scadenza) === null;
        return { ...slide, path: null, error: scaduto ? MESSAGGIO_TEMPO_SCADUTO : "L'immagine non è arrivata: riprova.", status: "failed" };
      }
      if (problema) {
        // Due tentativi col testo rotto: meglio un errore chiaro col Riprova
        // che pubblicare un titolo doppio o troncato.
        return { ...slide, path: null, error: problema + ": riprova o accorcia il titolo", status: "failed" };
      }
      const path = `${userId}/${rowId}/slide_${slide.index + 1}_${Date.now()}.png`;
      const { error: upErr } = await supabase.storage
        .from(OUTPUT_BUCKET)
        .upload(path, bytes, { contentType: "image/png", upsert: true });
      if (upErr) { console.warn("slide non salvata:", upErr.message); return { ...slide, path: null, error: "La slide non si è salvata: riprova.", status: "failed" }; }
      return { ...slide, path, error: null, status: "done" };
    };

    // ─── REGENERATE: una slide di una riga esistente, sincrona ───
    if (action === "regenerate") {
      const rowId = String(body.carouselId || "");
      if (!rowId) return jsonResponse(req, { error: "Manca il carosello: ricarica la pagina e riprova." }, 400);
      const { data: row } = await supabase
        .from("produced_carousels")
        .select("id, user_id, total")
        .eq("id", rowId)
        .maybeSingle();
      if (!row || (row as { user_id: string }).user_id !== userId) {
        return jsonResponse(req, { error: "Carosello non trovato: ricarica la pagina." }, 404);
      }
      const totaleRiga = (row as { total?: number }).total || slides[0].index + 1;

      const result = aLayout
        ? await disegnaSlideLayout(supabase, userId, brandId, rowId, slides[0], totaleRiga)
        : await produceOne(rowId, slides[0], scadenzaRichiesta);
      await patchSlide(supabase, rowId, result);
      await logGeneration({
        userId, brandId, type: "carousel",
        status: result.path ? "success" : "failed",
        title: "Rigenerazione slide " + (slides[0].index + 1),
        // immagini e image_model: li legge il registro dei crediti (revisione v7).
        metadata: { phase: "regenerate-slide", carouselId: rowId, layout: aLayout, template: !templateCompleto ? "base" : templateVecchio && aLayout ? "vecchio_non_usato" : "scelto", immagini: result.path && !aLayout ? 1 : 0, image_model: modelKey, estimated_cost_usd: result.path && !aLayout ? COST_NB2_IMAGE_1K : 0 },
      });
      // Tempo scaduto: 200 con la frase in italiano, che il sito mostra così
      // com'è (con un 5xx il sito vedrebbe solo «non-2xx»).
      if (!result.path) {
        return jsonResponse(req, { error: result.error || "La slide non è riuscita: riprova." }, result.error === MESSAGGIO_TEMPO_SCADUTO ? 200 : 502);
      }
      return jsonResponse(req, { bucket: OUTPUT_BUCKET, path: result.path, index: result.index, disegno: result.disegno ?? null, foto_ai: result.foto_ai ?? null });
    }

    /**
     * Produce in background le slide `daFare` della riga e la chiude. Serve a
     * «generate» (tutte le slide) e a «riprendi» (solo quelle che mancano).
     */
    const produciInBackground = async (rowId: string, daFare: SlideInput[], iniziali: SlideRecord[]) => {
      try {
        const results = await runPool(
          daFare.map((s) => async () => {
            if (aLayout) {
              // Una chiamata per slide: la slide la scrive nella riga lei stessa.
              const r = await chiamaDisegno("generate-carousel-slides", auth.authHeader, {
                action: "disegna_slide", brandId, carouselId: rowId, slide: s,
              });
              if (r.ok) return { ...s, path: "", error: null, status: "done" } as SlideRecord;
              const fallita: SlideRecord = { ...s, path: null, error: "Il disegno della slide non è riuscito: riprova.", status: "failed" };
              await patchSlide(supabase, rowId, fallita);
              return fallita;
            }
            const r = await produceOne(rowId, s);
            await patchSlide(supabase, rowId, r);
            return r;
          }),
          aLayout ? DISEGNI_IN_PARALLELO : CONCURRENCY,
        );
        // Chiusura sulla riga vera: si rimettono le slide che chi ha prodotto
        // ha in mano e nella riga mancano, e nessuna resta «pending».
        const chiuse = await scriviSlides(ioRiga(supabase, rowId), (riga) => {
          const fine = chiudiProduzione(riga.slides || iniziali, results);
          return { slides: fine.slides, ok_count: fine.okCount, status: fine.status };
        });
        if (!chiuse) throw new Error("riga del carosello non aggiornata a fine produzione");
        const okCount = contaFatte(chiuse);
        const finalStatus = statoFinale(chiuse);

        await logGeneration({
          userId, brandId, type: "carousel",
          status: finalStatus === "ready" ? "success" : finalStatus === "partial" ? "partial" : "failed",
          title: "Produzione carosello (" + okCount + "/" + chiuse.length + " slide)",
          metadata: { phase: daFare.length < chiuse.length ? "resume-slides" : "produce-slides", carouselId: rowId, format, layout: aLayout, template: !templateCompleto ? "base" : templateVecchio && aLayout ? "vecchio_non_usato" : "scelto", immagini: aLayout ? 0 : okCount, image_model: modelKey, estimated_cost_usd: aLayout ? 0 : okCount * COST_NB2_IMAGE_1K },
        });
      } catch (e) {
        console.error("Produzione background fallita:", e);
        await supabase
          .from("produced_carousels")
          .update({ status: "failed", error: "La preparazione delle slide si è fermata: usa «Crea le slide» per riprendere.", updated_at: new Date().toISOString() })
          .eq("id", rowId);
      }
    };

    // ─── RIPRENDI: le slide che mancano a una riga, in background ───
    // Tasto «Crea le slide» sui caroselli rimasti senza slide (pagina chiusa
    // a metà, produzione fermata): prima il testo restava salvato e il
    // lavoro grafico era perso senza un modo per rifarlo.
    if (action === "riprendi") {
      const rowId = String(body.carouselId || "");
      const { data: row } = await supabase
        .from("produced_carousels")
        .select("id, user_id, brand_id, status, slides, updated_at")
        .eq("id", rowId)
        .maybeSingle();
      const r0 = row as { user_id: string; brand_id: string; status: string; slides: SlideRecord[] | null; updated_at: string } | null;
      if (!r0 || r0.user_id !== userId || r0.brand_id !== brandId) return jsonResponse(req, { error: "Carosello non trovato: ricarica la pagina." }, 404);
      // Produzione viva (una slide arrivata da poco): non si lancia un doppione.
      const ferma = Date.now() - (Date.parse(r0.updated_at) || 0) > 3 * 60 * 1000;
      if (r0.status === "producing" && !ferma) return jsonResponse(req, { carouselId: rowId, giaInCorso: true }, 202);
      const tutteLeSlide = Array.isArray(r0.slides) ? r0.slides : [];
      const daFare: SlideInput[] = tutteLeSlide
        .filter((x) => !(x.status === "done" && x.path))
        .map(({ path: _p, error: _e, status: _s, ...resto }) => resto as SlideInput);
      if (daFare.length === 0) return jsonResponse(req, { carouselId: rowId, pronte: true });
      const indici = new Set(daFare.map((x) => x.index));
      const riaperte = await scriviSlides(ioRiga(supabase, rowId), (riga) => {
        const lista = (riga.slides || []).map((x) => indici.has(x.index) ? { ...x, path: null, error: null, status: "pending" as const } : x);
        return { slides: lista, status: "producing", ok_count: contaFatte(lista), error: null };
      });
      if (!riaperte) return jsonResponse(req, { error: "Non riesco a riaprire il carosello: riprova tra poco." }, 500);
      // @ts-ignore EdgeRuntime disponibile nell'ambiente Supabase
      EdgeRuntime.waitUntil(produciInBackground(rowId, daFare, riaperte));
      return jsonResponse(req, { carouselId: rowId, bucket: OUTPUT_BUCKET, format, total: tutteLeSlide.length, daFare: daFare.length }, 202);
    }

    // ─── GENERATE: riga persistente + 202 + produzione in background ───
    const copy = (body.copy ?? null) as Record<string, unknown> | null;
    const title = String(body.title || copy?.titolo_carosello || "Carosello");
    // La posizione fra i post chiesti insieme (0-3), salvata nel copy: la
    // legge la scelta della foto di copertina, anche alla ripresa.
    const variante = Math.min(9, Math.max(0, Math.floor(Number(body.variante ?? copy?.variante) || 0)));

    const initialSlides: SlideRecord[] = slides.map((s) => ({
      ...s, path: null, error: null, status: "pending",
    }));

    const { data: inserted, error: insErr } = await supabase
      .from("produced_carousels")
      .insert({
        user_id: userId,
        brand_id: brandId,
        title,
        copy: { ...(copy ?? {}), variante },
        slides: initialSlides,
        storage_bucket: OUTPUT_BUCKET,
        format,
        status: "producing",
        total: slides.length,
      })
      .select("id")
      .single();
    if (insErr || !inserted) {
      console.warn("carosello non creato:", insErr?.message);
      return jsonResponse(req, { error: "Non riesco a preparare il carosello: riprova tra poco." }, 500);
    }
    const rowId = (inserted as { id: string }).id;

    const job = () => produciInBackground(rowId, slides, initialSlides);

    // @ts-ignore EdgeRuntime disponibile nell'ambiente Supabase
    EdgeRuntime.waitUntil(job());

    return jsonResponse(req, {
      carouselId: rowId,
      bucket: OUTPUT_BUCKET,
      format,
      total: slides.length,
    }, 202);
  } catch (e) {
    console.error("generate-carousel-slides error:", e);
    return jsonResponse(req, { error: "Qualcosa non ha funzionato nella preparazione delle slide. Riprova tra poco." }, 500);
  }
});
