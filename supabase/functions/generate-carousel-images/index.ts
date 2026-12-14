import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { adminClient, assertBrandOwnership, requireAuth, requireWithinRateLimit } from "../_shared/auth.ts";
import { controllaAccesso, controllaCrediti, creditiPerImmagine } from "../_shared/accesso.ts";
import { corsHeaders, handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { safeFetch } from "../_shared/ssrf.ts";
import { callGeminiWithRetry } from "../_shared/gemini.ts";
import { scadenzaDa } from "../_shared/durata.ts";
import { PROMPT_ETICHETTE, assegnaFoto, daGuardare, leggiEtichette, tagDaEtichette } from "../_shared/brand/fotoBrand.ts";
import { assegnaFotoStorie } from "../_shared/brand/fotoStorie.ts";
import { resolveProfession, getProfession, DEFAULT_PROFESSION_ID, type ProfessionBrandLike, type ProfessionProfile, type ResolvedProfession } from "../_shared/brand/profession.ts";
import { profiloPerImmagini } from "../_shared/brand/specialisti.ts";
import { messaggioBrand, messaggioLimite, messaggioLogin } from "../_shared/messaggiAccesso.ts";
import { logGeneration } from "../_shared/historyLogger.ts";
import { COST_NB2_IMAGE_1K } from "../_shared/brand/costs.ts";
import {
  AI_MODEL_SETS,
  buildAiPrompt,
  generateAiImage,
  saveAiBytes,
  type AiErrorLog,
} from "./aiImages.ts";

interface ImageResult {
  index: number;
  /**
   * Short-lived signed URL for in-app rendering. Do NOT persist this in DB.
   * For DB persistence, save `bucket` + `path` and mint signed URLs on demand
   * (e.g. inside meta-publish/process-scheduled-posts).
   */
  url: string | null;
  /** Storage path inside `bucket` — persist this, not `url`. */
  path: string | null;
  /** Storage bucket for `path` — `carousel-images` or null (e.g. brand_pool URL). */
  bucket: string | null;
  sourceId: number | null;     // Pixabay numeric ID — used for cross-slide dedup
  alternatives: string[];      // raw Pixabay URLs (for UI preview only)
  alternativeIds: number[];    // Pixabay IDs of alternatives (for dedup)
  queryUsed: string;
  error: string | null;
}

// Generalist fallback — kept short and broad so Freepik always returns
// SOMETHING in the wellness/health space. Avoid restrictive geo terms
// (european/italian) or business terms (professional/clinic) that limit
// matches without improving relevance.
const FALLBACK_QUERY = 'health wellness people';

// Topic vocabulary — used to BOOST relevance (positive score per match).
const TOPIC_KEYWORDS = [
  'medical','medicine','health','healthcare','doctor','physician','nurse','clinic','hospital','patient',
  'physiotherapy','physio','physical therapy','rehabilitation','rehab','therapy','massage','chiropractic',
  'osteopathy','osteopath','wellness','wellbeing','fitness','exercise','workout','training','sport','sports',
  'yoga','stretching','pilates','meditation','breathing','mindfulness','relaxation',
  'body','anatomy','muscle','muscles','spine','back','neck','shoulder','knee','joint','posture','postural',
  'pain','injury','treatment','recovery','prevention','session','consultation','assessment',
  'human','person','people','adult','elderly','senior','woman','man',
  'office','desk','workplace','ergonomic','sitting','standing','walking','running',
  // Italian variants (Freepik returns Italian metadata when locale=it)
  'medico','medicina','salute','dottore','infermiere','clinica','ospedale','paziente',
  'fisioterapia','riabilitazione','massaggio','benessere','allenamento','esercizio',
  'postura','schiena','collo','spalla','ginocchio','muscolo','dolore','trattamento',
  'corpo','anatomia','persona','adulto','anziano','donna','uomo','sport','yoga'
];

// HARD-REJECT vocabulary — only the unmistakably off-topic categories.
// Pruned aggressive Italian terms (`città`, `architettura`, `edificio`,
// `montagna`, `spiaggia`) that appear in legitimate medical descriptions
// (e.g. "studio fisioterapia in città di Milano" was being rejected).
const HARD_REJECT = [
  // Wildlife (specific, no overlap with medical contexts)
  'wolf','wolves','tiger','lion','fox','bear','deer','elephant','giraffe','zebra',
  'wildlife','wild animal',
  'lupo','lupi','tigre','leone','volpe','fauna selvatica',
  // Pure landscape / nature scenery (no people)
  'cityscape','skyline','skyscraper','urban landscape',
  'mountain range','dense forest','desert dune','jungle scenery',
  'galaxy','planet','astronomy','outer space',
  'paesaggio naturale','catena montuosa'
];

/**
 * Filtri stock per richiesta: la professione del brand allarga la whitelist
 * (un nutrizionista vuole cibo, un personal trainer vuole la palestra) e
 * riammette le voci della blacklist che per lei sono il soggetto giusto.
 * Vive nella richiesta, mai a livello di modulo: gli isolate Deno vengono
 * riusati tra utenti diversi.
 */
type StockFilters = {
  whitelist: string[];
  blacklist: string[];
  topicKeywords: string[];
  fallbackQuery: string;
};

function buildStockFilters(profile: ProfessionProfile): StockFilters {
  const extra = profile.imageWhitelist.map((t) => t.toLowerCase());
  const unblock = new Set(profile.imageUnblacklist.map((t) => t.toLowerCase()));
  return {
    whitelist: Array.from(new Set([...MEDICAL_WHITELIST, ...extra])),
    blacklist: BLACKLIST.filter((t) => !unblock.has(t)),
    topicKeywords: Array.from(new Set([...TOPIC_KEYWORDS, ...extra])),
    fallbackQuery: profile.stockFallbackQuery,
  };
}

serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  // Le immagini AI hanno 100 s dall'arrivo della richiesta: oltre, le slide
  // rimaste cadono sullo stock e la risposta parte ben prima dei 150 s del
  // gateway (tenuta sotto sforzo, revisione v4 riga 1).
  const scadenzaAi = scadenzaDa(Date.now(), 100_000);

  try {
    // ── Require JWT — anonymous calls were used to enumerate other users' brand pools
    const auth = await requireAuth(req);
    if (!auth.ok) { console.warn("accesso:", auth.error); return jsonResponse(req, { error: messaggioLogin(auth.status) }, auth.status); }
    const verifiedUserId = auth.userId;
    {
      const accesso = await controllaAccesso(adminClient(), verifiedUserId);
      if (!accesso.ok) return jsonResponse(req, { error: accesso.error, motivo: accesso.motivo }, accesso.status);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return jsonResponse(req, { error: "Richiesta non valida: ricarica la pagina e riprova." }, 400);
    }
    // Note: client-supplied `userId` is IGNORED. We always use verifiedUserId.
    const { slides, carouselId, singleIndex, brandId, debug, excludeIds: clientExcludeIds } = body as Record<string, any>;
    // Piano delle foto (storie): le parole di TUTTE le storie con foto della
    // generazione, nell'ordine in cui si vedono, e il posto di questa. Ogni
    // storia chiede la sua foto con una chiamata a parte: senza il piano ogni
    // chiamata sceglieva da sola e la stessa foto finiva su 7 storie su 10.
    const pianoGrezzo = (body as Record<string, unknown>).pianoFoto;
    const pianoIndiceGrezzo = (body as Record<string, unknown>).pianoIndice;
    const pianoFoto: string[] | null = Array.isArray(pianoGrezzo)
      && pianoGrezzo.length > 0 && pianoGrezzo.length <= 40
      && Number.isInteger(pianoIndiceGrezzo)
      && (pianoIndiceGrezzo as number) >= 0 && (pianoIndiceGrezzo as number) < pianoGrezzo.length
      ? pianoGrezzo.map((q) => String(q ?? "").slice(0, 120))
      : null;
    const pianoIndice = pianoFoto ? (pianoIndiceGrezzo as number) : -1;
    // Client passes excludeIds as array of numbers (used by regenerate flow)
    const excludeSet = new Set<number>(
      Array.isArray(clientExcludeIds)
        ? clientExcludeIds.map((n: any) => Number(n)).filter((n: number) => Number.isFinite(n))
        : []
    );

    // ── ETICHETTA: guarda le foto del brand non ancora viste (cosa mostrano,
    // se hanno testo sopra, se c'è un volto) e salva le etichette nei tag.
    // La chiama il sito dopo un caricamento e prima di cercare le foto.
    if ((body as Record<string, unknown>).action === "etichetta") {
      if (!brandId) return jsonResponse(req, { error: "Manca il brand: scegline uno e riprova." }, 400);
      const admin = adminClient();
      const own = await assertBrandOwnership(admin, verifiedUserId, String(brandId));
      if (!own.ok) return jsonResponse(req, { error: messaggioBrand(own.status) }, own.status);
      const rl = await requireWithinRateLimit(admin, verifiedUserId, "etichetta-foto", 10, 60);
      if (!rl.ok) return jsonResponse(req, { error: messaggioLimite("immagini") }, rl.status);
      const esito = await etichettaFotoDelBrand(admin, String(brandId));
      return jsonResponse(req, esito);
    }

    const PIXABAY_API_KEY = Deno.env.get("PIXABAY_API_KEY");
    if (!PIXABAY_API_KEY) {
      return jsonResponse(req, { error: "La ricerca delle foto non è configurata: avvisa l'assistenza." }, 500);
    }

    // DEBUG MODE: return raw Pixabay response without filtering. Admin-only.
    if (debug && body.testQuery) {
      const adminList = (Deno.env.get("ADMIN_EMAILS") || "").split(",").map(s => s.trim()).filter(Boolean);
      const supabaseAdmin = adminClient();
      const { data: { user: fullUser } } = await supabaseAdmin.auth.admin.getUserById(verifiedUserId);
      if (!fullUser?.email || !adminList.includes(fullUser.email)) {
        return jsonResponse(req, { error: "Questa funzione è riservata all'assistenza." }, 403);
      }
      const params = new URLSearchParams({
        key: PIXABAY_API_KEY,
        q: String(body.testQuery).slice(0, 100),
        image_type: 'photo',
        safesearch: 'true',
        per_page: '5',
        lang: body.testLocale || 'en',
      });
      const r = await fetch(`https://pixabay.com/api/?${params}`, { signal: AbortSignal.timeout(10_000) });
      const status = r.status;
      const text = await r.text();
      let parsed: any = null;
      try { parsed = JSON.parse(text); } catch { /* ignore */ }
      return jsonResponse(req, {
        debug: true,
        status,
        rawTextSample: text.slice(0, 2000),
        total: parsed?.total ?? null,
        totalHits: parsed?.totalHits ?? null,
        hitsCount: Array.isArray(parsed?.hits) ? parsed.hits.length : null,
        firstHit: parsed?.hits?.[0] || null,
      });
    }

    if (!slides || !Array.isArray(slides) || slides.length === 0) {
      return jsonResponse(req, { error: "Mancano le slide: ricarica la pagina e riprova." }, 400);
    }
    if (slides.length > 20) {
      return jsonResponse(req, { error: "Troppe slide: al massimo 20." }, 400);
    }

    const supabaseAdmin = adminClient();

    // Rate limit: max 40 batches per minute (a batch can be 1-20 slides)
    const rl = await requireWithinRateLimit(supabaseAdmin, verifiedUserId, "generate-carousel-images", 40, 60);
    if (!rl.ok) return jsonResponse(req, { error: messaggioLimite("immagini") }, rl.status);

    // ── Validate brand ownership BEFORE loading the pool (IDOR protection)
    if (brandId) {
      const own = await assertBrandOwnership(supabaseAdmin, verifiedUserId, String(brandId));
      if (!own.ok) return jsonResponse(req, { error: messaggioBrand(own.status) }, own.status);
    }

    // Sanitize carouselId for path (prevents path traversal)
    const safeCarouselId = (typeof carouselId === "string" || typeof carouselId === "number")
      ? String(carouselId).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || `c_${Date.now()}`
      : `c_${Date.now()}`;
    // First segment must be the verified user id so the storage folder-owner
    // policy matches (see migration 20260607130000_storage_policies_tighten).
    const storagePath = `${verifiedUserId}/${safeCarouselId}`;

    // ── BRAND POOL: pre-load brand-uploaded photos for this brand
    // If pool exists, we'll prefer those over Freepik for each slide.
    // Le righe nuove hanno solo storage_path (url è legacy/vuoto): la signed
    // URL si firma qui, altrimenti il pool sembrerebbe sempre vuoto.
    let brandPool: Array<{ url: string; tags: string[]; caption: string | null }> = [];
    if (brandId) {
      try {
        const { data, error } = await supabaseAdmin
          .from("brand_photos")
          .select("url, storage_path, tags, caption")
          .eq("brand_id", brandId)
          // Ordine fisso: ogni chiamata del piano deve vedere le foto nello
          // stesso ordine, o la spartizione cambia da una storia all'altra.
          .order("created_at", { ascending: true })
          .order("id", { ascending: true });
        if (!error && Array.isArray(data)) {
          brandPool = (await Promise.all(data.map(async (r: any) => {
            let url: string = r.url || "";
            if (!url && r.storage_path) {
              const { data: signed } = await supabaseAdmin.storage
                .from("user-photos")
                .createSignedUrl(r.storage_path, 60 * 60);
              url = signed?.signedUrl || "";
            }
            return {
              url,
              tags: Array.isArray(r.tags) ? r.tags : [],
              caption: r.caption || null,
            };
          }))).filter((p) => p.url);
        }
      } catch (e) {
        console.warn("brand pool load failed:", e);
      }
    }

    // ── AI IMAGES: cascata modelli da brands.image_model, stile del prompt
    // da brands.slide_style. Le immagini generate hanno la precedenza sullo
    // stock Pixabay, che resta come fallback.
    const GEMINI_IMG_KEY = Deno.env.get("GEMINI_API_KEY") || "";
    const OPENAI_IMG_KEY = Deno.env.get("OPENAI_API_KEY") || "";
    const aiAspect = typeof (body as any).aspectRatio === "string" ? (body as any).aspectRatio : "4:5";
    let aiModels: string[] = AI_MODEL_SETS["nano-2"];
    // Il motore che paga le immagini (listino crediti): finisce nello storico.
    let motoreScelto = "nano-2";
    let aiStyle = "foto";
    // Opzione del brand kit: «usa prima le mie foto, sempre». Senza flag le
    // foto caricate entrano solo quando combaciano con le keyword della slide.
    let fotoMieSempre = false;
    // Professione del brand: scena delle immagini AI e filtri dello stock.
    // Il testo delle slide fa da topic quando il brand non la dichiara.
    const slidesTopic = (Array.isArray(slides) ? (slides as Array<Record<string, unknown>>) : [])
      .map((s) => [s?.titolo, s?.hook, s?.title, s?.theme].filter((v) => typeof v === "string").join(" "))
      .join(" ")
      .slice(0, 2000);
    let prof: ResolvedProfession = resolveProfession(null, slidesTopic);
    // Revisione 15 (09/12/2026): i servizi del Kit dicono quale specialista
    // del centro parla nel carosello, e quindi in che stanza si scatta.
    let serviziKit: unknown = [];
    if (brandId) {
      try {
        const { data: prefs } = await supabaseAdmin
          .from("brands")
          .select("*")
          .eq("id", brandId)
          .maybeSingle();
        const modelKey = String((prefs as any)?.image_model || "nano-2");
        if (AI_MODEL_SETS[modelKey]) {
          aiModels = AI_MODEL_SETS[modelKey];
          motoreScelto = modelKey;
        }
        aiStyle = String((prefs as any)?.slide_style || "foto");
        fotoMieSempre = (prefs as any)?.foto_mie_sempre === true;
        if (prefs) {
          prof = resolveProfession(prefs as unknown as ProfessionBrandLike, slidesTopic);
          serviziKit = (prefs as any)?.servizi;
        }
        console.log("Generatore immagini scelto: " + modelKey + " (stile " + aiStyle + ", professione " + prof.id + "/" + prof.source + ")");
      } catch (e) {
        console.warn("image_model non letto:", e);
      }
    }
    // Il profilo per le immagini: della professione, dello specialista del
    // tema in un centro, neutro se la professione non si sa.
    const profiloImmagini = profiloPerImmagini(prof, { tema: slidesTopic, servizi: serviziKit });
    const stockFilters = buildStockFilters(profiloImmagini);
    const aiEnabled = (body as any).useAi !== false
      && aiModels.length > 0
      && (Boolean(GEMINI_IMG_KEY) || Boolean(OPENAI_IMG_KEY));

    const contentSlides = slides
      .map((s: any, i: number) => ({ slide: s, originalIndex: i }))
      .filter(({ slide }: any) => slide.tipo === "content" || slide.tipo === "cover");

    const slidesToProcess = typeof singleIndex === "number"
      ? [{ slide: slides[singleIndex], originalIndex: singleIndex }]
      : contentSlides;

    // SEQUENTIAL processing so each slide adds its picked Pixabay ID
    // (+ alternatives) to a cumulative exclude set — guarantees NO duplicate
    // image across slides in the same carousel batch.
    // We use IDs (numeric) NOT URLs because Pixabay rotates URLs per request.
    const runUsedIds = new Set<number>(excludeSet);
    const results: ImageResult[] = [];

    // Testo, parole chiave e parte del corpo di una slide: servono sia alla
    // scelta della foto del brand sia alla ricerca stock.
    const contestoSlide = (slide: any) => {
      const keywords: string[] = slide.keywords_stock || [];
      const slideText = [
        slide.titolo, slide.testo, slide.hook, slide.sottotitolo,
        ...keywords,
      ].filter(Boolean).join(" ");
      return { keywords, slideText, slideContext: extractContextWords(slideText) };
    };

    // 1) Foto del brand, scelte PRIMA di generare. Fino al 09/11/2026 si
    // generava un'immagine AI per ogni slide e solo dopo si guardava il pool:
    // con «usa prima le mie foto» accesa l'immagine veniva buttata ogni volta
    // (101 in un pomeriggio, 20-120 secondi e circa 0,04 $ l'una).
    // Le foto si spartiscono fra tutte le slide insieme (assegnaFoto: prima
    // tutte, poi la meno usata, mai su due slide vicine), anche quando se ne
    // rifà una sola: con il piano delle storie, altrimenti con le slide del
    // carosello.
    const brandPick = new Map<number, string>();
    if (brandPool.length > 0) {
      const paroleDi = (slide: any) => {
        const { keywords, slideContext } = contestoSlide(slide || {});
        return [...keywords, ...slideContext];
      };
      if (pianoFoto && slidesToProcess.length === 1) {
        // Storie: la foto si sceglie sul testo di ogni storia (tag e parti del
        // corpo), la generica quando nessuna c'entra (note revisione v4).
        const piano = assegnaFotoStorie(brandPool, pianoFoto.map((q) => q || ""), fotoMieSempre);
        const foto = piano[pianoIndice];
        if (foto) brandPick.set(slidesToProcess[0].originalIndex, foto);
      } else {
        const tutte = contentSlides.some((c: any) => c.originalIndex === slidesToProcess[0]?.originalIndex)
          ? contentSlides
          : slidesToProcess;
        const piano = assegnaFoto(brandPool, tutte.map(({ slide }: any) => paroleDi(slide)), fotoMieSempre);
        tutte.forEach(({ originalIndex }: any, k: number) => {
          const foto = piano[k];
          if (foto && slidesToProcess.some((d: any) => d.originalIndex === originalIndex)) {
            brandPick.set(originalIndex, foto);
          }
        });
      }
    }
    const daGenerare = slidesToProcess.filter(({ originalIndex }: any) => !brandPick.has(originalIndex));

    // Generazione AI in parallelo prima del loop, solo per le slide rimaste
    // senza foto del brand: una slide fallita cade sullo stock senza bloccare
    // le altre.
    const aiMap = new Map<number, { bucket: string; path: string }>();
    // Crediti: le immagini fatte dal modello si pagano (nano-2 1, nano-pro 3,
    // gpt-2 5). Se non bastano ci si ferma prima di spendere.
    if (aiEnabled && daGenerare.length > 0) {
      const costo = daGenerare.length * creditiPerImmagine(motoreScelto);
      const crediti = await controllaCrediti(supabaseAdmin, verifiedUserId, costo);
      if (!crediti.ok) return jsonResponse(req, { error: crediti.error, motivo: crediti.motivo }, crediti.status);
    }
    if (aiEnabled && daGenerare.length > 0) {
      const aiErrors: AiErrorLog = [];
      console.log(
        "AI decisione: modelli=" + aiModels.join(",") +
        " | gemini=" + (GEMINI_IMG_KEY ? "presente" : "MANCANTE") +
        " | openai=" + (OPENAI_IMG_KEY ? "presente" : "assente") +
        " | brandId=" + String(brandId) + " | slides=" + daGenerare.length + " (foto del brand: " + brandPick.size + ")",
      );
      await Promise.allSettled(daGenerare.map(async ({ slide, originalIndex }: any) => {
        try {
          const prompt = buildAiPrompt(slide, slide?.tipo === "cover", aiStyle, profiloImmagini);
          const generated = await generateAiImage(prompt, GEMINI_IMG_KEY, aiAspect, aiModels, OPENAI_IMG_KEY, aiErrors, scadenzaAi);
          if (!generated) {
            console.log("AI: nessuna immagine per slide " + originalIndex);
            return;
          }
          const saved = await saveAiBytes(generated.bytes, generated.contentType, supabaseAdmin, storagePath, originalIndex);
          if (saved) aiMap.set(originalIndex, saved);
          else console.log("AI: salvataggio su storage fallito per slide " + originalIndex);
        } catch (e) {
          console.log("AI eccezione slide " + originalIndex + ": " + String(e));
        }
      }));
      console.log("Immagini AI generate: " + aiMap.size + " su " + daGenerare.length);
      console.log("AI dettaglio tentativi: " + aiErrors.slice(-8).join("  ///  "));
    }

    // Foto generate per le storie: entrano nello storico (e da lì nel registro
    // dei crediti, revisione v7 del 03/12/2026). Fino a oggi le storie non
    // lasciavano nessuna riga: le foto del brand e quelle di repertorio sono
    // gratis e non si registrano.
    if ((body as Record<string, unknown>).origine === "storie" && aiMap.size > 0) {
      const parole = slidesToProcess
        .flatMap(({ slide }: any) => (Array.isArray(slide?.keywords_stock) ? slide.keywords_stock : []))
        .map((k: unknown) => String(k ?? ""))
        .join(" ")
        .slice(0, 120);
      await logGeneration({
        userId: verifiedUserId,
        brandId: brandId ? String(brandId) : null,
        type: "story",
        topic: parole || null,
        title: aiMap.size === 1 ? "Foto generata per una storia" : "Foto generate per le storie (" + aiMap.size + ")",
        metadata: {
          phase: "foto-storie",
          immagini: aiMap.size,
          image_model: motoreScelto,
          estimated_cost_usd: aiMap.size * COST_NB2_IMAGE_1K,
        },
      });
    }

    for (const { slide, originalIndex } of slidesToProcess) {
      const { keywords, slideText, slideContext } = contestoSlide(slide);
      const bodyPart = detectBodyPart(slideText);
      const isCover = slide.tipo === "cover";

      // 1) Foto del brand (scelta sopra, prima della generazione)
      {
        const brandPhoto = brandPick.get(originalIndex);
        if (brandPhoto) {
          results.push({
            index: originalIndex,
            url: brandPhoto,
            // brand_pool images currently live as URLs (legacy). Once brand_photos
            // is migrated to {bucket, path}, we'll mint a signed URL here too.
            path: null,
            bucket: null,
            sourceId: null,
            alternatives: brandPool.filter(p => p.url !== brandPhoto).slice(0, 3).map(p => p.url),
            alternativeIds: [],
            queryUsed: `brand_pool:${keywords.join(' ')}`,
            error: null,
          });
          continue;
        }
      }

      // 1b) Immagine AI generata per questa slide (precede lo stock)
      const aiReady = aiMap.get(originalIndex);
      if (aiReady) {
        const { data: signed } = await supabaseAdmin.storage
          .from(aiReady.bucket)
          .createSignedUrl(aiReady.path, 60 * 60);
        results.push({
          index: originalIndex,
          url: signed?.signedUrl || null,
          path: aiReady.path,
          bucket: aiReady.bucket,
          sourceId: null,
          alternatives: [],
          alternativeIds: [],
          queryUsed: "ai_gemini",
          error: null,
        });
        continue;
      }

      // 2) Pixabay search with body-part hard filter + cumulative dedup BY ID
      const hasKeywords = keywords.length > 0;
      const searchQuery = hasKeywords ? keywords.join(' ') : stockFilters.fallbackQuery;
      let result: ImageResult;
      try {
        result = await searchPixabayStock(
          searchQuery, PIXABAY_API_KEY, supabaseAdmin, storagePath,
          originalIndex, slideContext, bodyPart?.required ?? null,
          runUsedIds,   // ← cumulative IDs from previous slides
          isCover,
          bodyPart?.italianPhrase ?? null,
          stockFilters,
        );
      } catch (e) {
        console.error(`Slide ${originalIndex} search exception:`, e);
        result = { index: originalIndex, url: null, path: null, bucket: null, sourceId: null, alternatives: [], alternativeIds: [], queryUsed: searchQuery, error: "exception" };
      }
      results.push(result);
      // Add picked Pixabay ID + alternative IDs to cumulative exclude set.
      if (result.sourceId) runUsedIds.add(result.sourceId);
      for (const altId of result.alternativeIds || []) runUsedIds.add(altId);
      console.log(`Slide ${originalIndex} done. Cumulative runUsedIds size: ${runUsedIds.size}`);
    }

    for (const r of results) {
      try {
        await supabaseAdmin.from("carousel_image_logs").insert({
          user_id: verifiedUserId,
          carousel_id: safeCarouselId,
          slide_index: r.index,
          prompt_used: r.queryUsed,
          // For new rows we persist the storage path; image_url is left null
          // since signed URLs are minted on demand. Legacy rows may still
          // have full URLs.
          image_url: null,
          storage_bucket: r.bucket,
          storage_path: r.path,
          error: r.error,
          provider: r.queryUsed.startsWith("brand_pool") ? "brand_pool" : "pixabay_stock",
        } as any);
      } catch { /* non-blocking */ }
    }

    const successCount = results.filter(r => r.url).length;
    const fromPool = results.filter(r => r.queryUsed.startsWith("brand_pool")).length;
    console.log(`Image fetch complete: ${successCount}/${slidesToProcess.length} (${fromPool} from brand pool, ${successCount - fromPool} from Pixabay)`);

    return jsonResponse(req, { images: results });
  } catch (e) {
    console.error("generate-carousel-images error:", e);
    return jsonResponse(req, { error: "Qualcosa non ha funzionato con le immagini. Riprova tra poco." }, 500);
  }
});

/**
 * Pick a brand photo for the given slide keywords.
 * Prefers photos whose tags/caption overlap with keywords.
 * - `sempre` = false (default): la foto entra SOLO se rilevante (almeno una
 *   keyword in tag/didascalia), altrimenti si passa ad AI/stock.
 * - `sempre` = true («usa prima le mie foto, sempre»): se nessuna è rilevante
 *   se ne prende comunque una, riusando il pool quando è esaurito.
 */
// ── Etichette delle foto del brand ──────────────────────────────────────
const FOTO_PER_GIRO = 8;
const FOTO_MAX_BYTE = 4 * 1024 * 1024;

function tipoImmagine(b: Uint8Array): string | null {
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return "image/webp";
  return null;
}

/** Guarda fino a 8 foto non ancora viste e ne salva le etichette. Una foto che fallisce resta da guardare. */
async function etichettaFotoDelBrand(
  supabase: ReturnType<typeof adminClient>,
  brandId: string,
): Promise<{ etichettate: number; rimaste: number }> {
  const chiave = Deno.env.get("GEMINI_API_KEY");
  const { data } = await supabase
    .from("brand_photos")
    .select("id, url, storage_path, tags, caption")
    .eq("brand_id", brandId)
    .limit(60);
  const righe = ((data || []) as Array<{ id: string; url: string | null; storage_path: string | null; tags: string[] | null; caption: string | null }>)
    .filter((r) => daGuardare(r.tags));
  if (!chiave || righe.length === 0) return { etichettate: 0, rimaste: righe.length };

  const una = async (r: typeof righe[number]): Promise<boolean> => {
    try {
      let indirizzo = r.url || "";
      if (r.storage_path) {
        // Ridotta: al modello basta, e costa meno.
        const { data: firmata } = await supabase.storage.from("user-photos")
          .createSignedUrl(r.storage_path, 120, { transform: { width: 768, quality: 70 } });
        indirizzo = firmata?.signedUrl || indirizzo;
      }
      if (!/^https:\/\//.test(indirizzo)) return false;
      const risposta = await safeFetch(indirizzo, { maxBytes: FOTO_MAX_BYTE, timeoutMs: 8000 });
      if (!risposta.ok) return false;
      const byte = risposta.bytes;
      const tipo = tipoImmagine(byte);
      if (!tipo || byte.length === 0 || byte.length > FOTO_MAX_BYTE) return false;
      let bin = "";
      for (let i = 0; i < byte.length; i += 0x8000) bin += String.fromCharCode(...byte.subarray(i, i + 0x8000));
      const res = await callGeminiWithRetry({
        apiKey: chiave,
        model: "gemini-2.5-flash",
        maxRetries: 2,
        tempoMassimoMs: 30_000,
        body: {
          contents: [{ role: "user", parts: [{ inline_data: { mime_type: tipo, data: btoa(bin) } }, { text: PROMPT_ETICHETTE }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json" },
        },
      });
      const e = res.ok ? leggiEtichette(String(res.data?.candidates?.[0]?.content?.parts?.[0]?.text || "")) : null;
      if (!e) return false;
      const { error } = await supabase.from("brand_photos")
        .update({ tags: tagDaEtichette(e, r.tags || []), caption: r.caption || e.descrizione || null })
        .eq("id", r.id);
      return !error;
    } catch (err) {
      console.warn("etichetta foto fallita:", (err as Error).message);
      return false;
    }
  };

  const esiti = await Promise.all(righe.slice(0, FOTO_PER_GIRO).map(una));
  const fatte = esiti.filter(Boolean).length;
  console.log("Foto del brand etichettate: " + fatte + " su " + Math.min(righe.length, FOTO_PER_GIRO));
  return { etichettate: fatte, rimaste: righe.length - fatte };
}

/**
 * Pixabay returns image URLs in:
 *   - largeImageURL: ~1280px, high quality (preferred)
 *   - webformatURL: ~640px, lower quality
 *   - previewURL:   thumbnail (avoid)
 * largeImageURL is temporary (24h cache) but we re-host via downloadAndSave.
 */
function pickImageUrl(item: any): string | null {
  return item?.largeImageURL || item?.webformatURL || item?.previewURL || null;
}

/** Build a lowercase haystack from text-bearing fields Pixabay returns.
 *  Pixabay puts everything in `tags` as a comma-separated string. */
function itemHaystack(item: any): string {
  const parts: string[] = [];
  if (item?.tags) parts.push(String(item.tags));
  if (item?.user) parts.push(String(item.user));
  if (item?.type) parts.push(String(item.type));
  return parts.join(' ').toLowerCase();
}

/** Hard-reject if metadata clearly indicates off-topic content. */
function isHardReject(item: any): boolean {
  const hay = itemHaystack(item);
  if (!hay) return false; // no metadata → assume safe (don't filter blindly)
  for (const k of HARD_REJECT) if (hay.includes(k)) return true;
  return false;
}

/**
 * MEDICAL WHITELIST — every Pixabay image MUST have at least one of these
 * tags. Without this, queries returned eagles, tattoos, gym models, landscapes.
 * Broad enough to cover physiotherapy/wellness/anatomy, narrow enough to
 * reject obvious off-topic noise.
 */
const MEDICAL_WHITELIST = [
  'physiotherapy', 'physical therapy', 'physiotherapist',
  'osteopathy', 'osteopath', 'chiropractic',
  'rehabilitation', 'rehab',
  'doctor', 'physician', 'medical', 'clinic', 'hospital',
  'nurse', 'healthcare', 'health care',
  'patient', 'treatment', 'therapy',
  'spine', 'back', 'neck', 'shoulder', 'knee', 'muscle',
  'anatomy', 'skeleton', 'x-ray', 'xray',
  'massage', 'manual therapy',
  'exercise', 'stretching', 'posture',
  'pain', 'injury', 'recovery',
  // Italian variants
  'fisioterapia', 'fisioterapista',
  'osteopatia', 'riabilitazione',
  'medico', 'clinica', 'terapia', 'dolore',
];

function isMedicalImage(item: any, whitelist: string[] = MEDICAL_WHITELIST): boolean {
  const hay = itemHaystack(item);
  if (!hay) return false;
  return whitelist.some(t => hay.includes(t));
}

/**
 * HARD BLACKLIST — always reject. Catches noise that managed to match a
 * medical tag incidentally (tattoo with "back" tag, bird with "wing back",
 * etc.) or pure unrelated categories.
 */
const BLACKLIST = [
  // Animals & wildlife
  'bird','eagle','hawk','falcon','owl','parrot','pigeon','crow','raven',
  'animal','wildlife','pet','dog','cat','horse','reptile','snake','fish',
  // Nature / landscape
  'nature','landscape','mountain','beach','forest','sky','sunset','sunrise',
  // Body art
  'tattoo','piercing',
  // Fitness influencer / extreme
  'bodybuilder','muscular','fitness model','gym selfie','crossfit',
  // Other off-topic
  'food','cooking','recipe','restaurant',
  'travel','tourism','vacation',
  'architecture','building',
  'car','vehicle','transport',
  'technology','computer screen','smartphone screen',
  'business meeting','office generic',
  'wedding','party','birthday',
];

/** Filtri storici (fisioterapia): usati quando nessuna professione e nota. */
const DEFAULT_STOCK_FILTERS: StockFilters = buildStockFilters(getProfession(DEFAULT_PROFESSION_ID));

function isBlacklisted(item: any, blacklist: string[] = BLACKLIST): boolean {
  const hay = itemHaystack(item);
  if (!hay) return false;
  return blacklist.some(t => hay.includes(t));
}

/** Topic boost score: +1 per topic keyword found. 0 if no metadata. */
function topicScore(item: any, topicKeywords: string[] = TOPIC_KEYWORDS): number {
  const hay = itemHaystack(item);
  if (!hay) return 0;
  let s = 0;
  for (const k of topicKeywords) if (hay.includes(k)) s += 1;
  return s;
}

/**
 * Body-part / anatomy targets. Each entry maps an Italian/English concept to
 * the SET of synonyms that MUST appear in the Pixabay tags for the image to
 * be considered topical. If a slide is detected as targeting a specific body
 * part, images that don't contain ANY of these synonyms are HARD-REJECTED.
 *
 * This prevents the classic stock-photo trap: query "back pain physiotherapy"
 * returns photos of elbows/knees/cervical because they all contain
 * "physiotherapy" — and Pixabay does partial keyword matching.
 */
const BODY_PART_TARGETS: { triggers: string[]; required: string[] }[] = [
  // SCHIENA / SPINA / LOMBARE
  { triggers: ["schiena","lombare","lombalgia","colonna vertebrale","dorsale","mal di schiena","back","spine","lumbar","lower back","dorsal"],
    required: ["back","spine","lumbar","spinal","schiena","lombare","colonna"] },
  // CERVICALE / COLLO
  { triggers: ["cervicale","collo","neck","cervical","tech neck","torcicollo"],
    required: ["neck","cervical","collo","cervicale"] },
  // SPALLA
  { triggers: ["spalla","spalle","shoulder","shoulders","cuffia rotatori"],
    required: ["shoulder","spalla","spalle"] },
  // GINOCCHIO
  { triggers: ["ginocchio","ginocchia","knee","knees","menisco","crociato"],
    required: ["knee","knees","ginocchio","menisco"] },
  // ANCA
  { triggers: ["anca","fianco","hip","hips"],
    required: ["hip","hips","anca","fianco"] },
  // CAVIGLIA / PIEDE
  { triggers: ["caviglia","piede","ankle","foot","feet","distorsione"],
    required: ["ankle","foot","feet","piede","caviglia"] },
  // GOMITO / POLSO
  { triggers: ["gomito","epicondilite","elbow","tennis elbow"],
    required: ["elbow","gomito"] },
  { triggers: ["polso","mano","carpale","wrist","hand","carpal tunnel","tunnel carpale"],
    required: ["wrist","hand","polso","mano","carpal"] },
  // POSTURA / ERGONOMIA (più ampio)
  { triggers: ["postura","posturale","ergonomia","posture","ergonomic","ergonomy"],
    required: ["posture","postural","sitting","ergonomic","postura","seduto"] },
  // GRAVIDANZA
  { triggers: ["gravidanza","pregnancy","pregnant","incinta"],
    required: ["pregnancy","pregnant","gravidanza","incinta","maternity"] },
  // SPORT / RUNNING
  { triggers: ["running","corsa","podista","runner","podismo"],
    required: ["running","runner","jogging","corsa","podista"] },
];

/** Italian phrase used for lang=it Pixabay queries.
 *  Italian search returns much better "raggi x" anatomical illustrations
 *  for medical content than the English equivalent. */
const ITALIAN_BODY_PHRASES: Record<string, string> = {
  "mal di schiena": "mal di schiena",
  "schiena": "mal di schiena",
  "lombare": "mal di schiena lombare",
  "lombalgia": "lombalgia",
  "colonna vertebrale": "colonna vertebrale",
  "dorsale": "dorsale schiena",
  "cervicale": "cervicale dolore",
  "collo": "cervicale dolore",
  "torcicollo": "cervicale dolore",
  "spalla": "spalla dolore",
  "spalle": "spalla dolore",
  "ginocchio": "ginocchio dolore",
  "ginocchia": "ginocchio dolore",
  "menisco": "ginocchio menisco",
  "anca": "anca dolore",
  "fianco": "anca dolore",
  "caviglia": "caviglia dolore",
  "piede": "piede dolore",
  "gomito": "gomito dolore",
  "epicondilite": "gomito epicondilite",
  "polso": "polso dolore",
  "carpale": "tunnel carpale",
  "postura": "postura corretta",
  "posturale": "postura corretta",
  "gravidanza": "gravidanza",
  "incinta": "gravidanza",
  "corsa": "corsa",
};

/** Detect which body part the slide is talking about. Returns null if no clear target. */
function detectBodyPart(text: string): { required: string[]; trigger: string; italianPhrase: string | null } | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  for (const target of BODY_PART_TARGETS) {
    for (const trigger of target.triggers) {
      if (lower.includes(trigger)) {
        // Pick the FIRST italian phrase present in text (priority match)
        let italianPhrase: string | null = null;
        for (const [it, phrase] of Object.entries(ITALIAN_BODY_PHRASES)) {
          if (lower.includes(it)) { italianPhrase = phrase; break; }
        }
        if (!italianPhrase) italianPhrase = ITALIAN_BODY_PHRASES[trigger] || null;
        return { required: target.required, trigger, italianPhrase };
      }
    }
  }
  return null;
}

/** Extract meaningful Italian + English noun-like tokens from slide text.
 *  Used to re-rank Pixabay results by relevance to the actual slide content. */
const STOPWORDS_IT_EN = new Set([
  "il","lo","la","i","gli","le","un","uno","una","del","dello","della","dei","degli","delle",
  "di","a","da","in","con","su","per","tra","fra","al","allo","alla","ai","agli","alle",
  "e","o","ma","se","che","è","sei","sono","ho","hai","ha","abbiamo","avete","hanno",
  "non","più","meno","molto","poco","come","cosa","quando","quanto","perché","dove",
  "questo","questa","quello","quella","mio","tuo","suo","nostro","vostro","loro",
  "the","a","an","of","to","in","for","on","with","at","by","from","is","are","was","were",
  "be","been","being","have","has","had","do","does","did","will","would","could","should",
  "and","or","but","not","no","yes","this","that","these","those","you","your","i","my",
  "we","our","they","their","it","its","here","there","when","what","why","how","who",
]);

function extractContextWords(text: string): string[] {
  if (!text) return [];
  const lower = text.toLowerCase()
    .replace(/[^\p{L}\s]/gu, " ")  // strip punctuation, keep letters
    .split(/\s+/)
    .filter(w => w.length >= 4 && !STOPWORDS_IT_EN.has(w));
  // Dedupe + cap at 8 most informative words
  return [...new Set(lower)].slice(0, 8);
}

/** Bonus score per match between Pixabay item tags and the slide's
 *  context words. Each match = +2 (heavier than the generic topic score). */
/**
 * Pixabay tags are comma-separated, ordered by relevance (first = most relevant).
 * This returns the first N tags as a lowercase array, used to detect
 * what the image is PRIMARILY about (vs just incidentally tagged).
 */
function topTags(item: any, n = 4): string[] {
  if (typeof item?.tags !== "string") return [];
  return item.tags.toLowerCase().split(",").map((t: string) => t.trim()).slice(0, n);
}

/**
 * Position-aware match: required body part appears in TOP tags = +20 bonus.
 * Forces images that are PRIMARILY about that body part to surface.
 */
function topMatchBonus(item: any, requiredBodyPart: string[] | null): number {
  if (!requiredBodyPart || requiredBodyPart.length === 0) return 0;
  const top = topTags(item, 4);
  for (const req of requiredBodyPart) {
    if (top.some(t => t.includes(req))) return 20;
  }
  return 0;
}

/**
 * Cross-pollution penalty: if a DIFFERENT body part is prominent (top 3 tags)
 * and the target is NOT prominent, penalize heavily. This kills images of
 * spine/back when the slide is about shoulder, even if "shoulder" appears
 * as a secondary tag.
 */
function crossPollutionPenalty(item: any, requiredBodyPart: string[] | null): number {
  if (!requiredBodyPart || requiredBodyPart.length === 0) return 0;
  const top = topTags(item, 3);
  const targetInTop = requiredBodyPart.some(req => top.some(t => t.includes(req)));
  if (targetInTop) return 0; // target IS prominent → no penalty
  // Target is NOT in top tags. Check if another body part is.
  const OTHER_BODY_WORDS = [
    "spine","lumbar","back","schiena","colonna","lombare",
    "neck","cervical","collo","cervicale",
    "shoulder","spalla","spalle",
    "knee","ginocchio","menisco",
    "hip","anca","fianco",
    "ankle","foot","piede","caviglia",
    "elbow","gomito",
    "wrist","hand","polso","mano",
  ];
  // Remove the target's own synonyms from OTHER_BODY_WORDS for this check
  const reqSet = new Set(requiredBodyPart);
  const otherBodyHits = top.filter(t =>
    OTHER_BODY_WORDS.some(w => t.includes(w) && !reqSet.has(w))
  );
  return otherBodyHits.length > 0 ? -25 : 0;
}

function slideMatchScore(item: any, contextWords: string[]): number {
  if (contextWords.length === 0) return 0;
  const hay = itemHaystack(item);
  if (!hay) return 0;
  let s = 0;
  for (const w of contextWords) if (hay.includes(w)) s += 2;
  return s;
}

interface ScoredItem {
  id: number;        // Pixabay numeric id — STABLE across calls (URLs are not!)
  url: string;       // largeImageURL — changes every call but we still need a URL to fetch
  tags: string[];    // lowercase Pixabay tags (used for primary↔alt coherence check)
  score: number;
}

// Module-level flag: set to true on first 429 so subsequent calls skip the API
let pixabayRateLimited = false;
let pixabayRateLimitMessage = '';

/**
 * Tag patterns that mark high-impact medical visuals.
 * Split in two tiers because user explicitly wants X-RAY style (red highlighted
 * pain area, like a clinical illustration) over generic 3D renders.
 */
const XRAY_TAGS = [           // Most-wanted: +10 each
  "x-ray","xray","x ray",
  "highlighted","pain spot","red","glow","glowing",
  "anatomy","anatomical","anatomy model","human body","medical illustration",
  "skeleton","skeletal","muscular system","nervous system",
  "infrared","thermography","thermal",
];
const RENDER_TAGS = [          // Acceptable but less wow: +3 each
  "3d","3d render","3d model","render","rendering","illustration","digital",
];

/**
 * @param coverBoost when true (e.g. slide.tipo === "cover"), multiply the
 *                   anatomy score by 2 — covers are where x-ray visuals
 *                   have the most impact.
 */
function anatomyVisualScore(item: any, coverBoost = false): number {
  const hay = itemHaystack(item);
  if (!hay) return 0;
  let s = 0;
  for (const k of XRAY_TAGS) if (hay.includes(k)) s += 10;
  for (const k of RENDER_TAGS) if (hay.includes(k)) s += 3;
  return coverBoost ? s * 2 : s;
}

/** Merge two scored lists, dedupe by Pixabay ID, boost anatomy-style results. */
function mergeScored(primary: ScoredItem[], anatomy: ScoredItem[]): ScoredItem[] {
  const map = new Map<number, ScoredItem>();
  for (const s of primary) map.set(s.id, s);
  for (const s of anatomy) {
    const existing = map.get(s.id);
    if (existing) {
      existing.score = Math.max(existing.score, s.score) + 4;
    } else {
      map.set(s.id, { id: s.id, url: s.url, tags: s.tags, score: s.score + 4 });
    }
  }
  return Array.from(map.values());
}

async function pixabaySearch(
  apiKey: string,
  query: string,
  page: number,
  perPage: number,
  contextWords: string[] = [],
  requiredBodyPart: string[] | null = null,
  excludeIds: Set<number> = new Set(),
  coverBoost: boolean = false,
  lang: "en" | "it" = "en",
  filters: StockFilters = DEFAULT_STOCK_FILTERS,
): Promise<ScoredItem[]> {
  if (pixabayRateLimited) {
    console.warn(`Pixabay rate-limited, skipping query "${query}"`);
    return [];
  }
  // Pixabay max per_page is 200, min is 3. Default 20.
  const cappedPerPage = Math.max(3, Math.min(200, perPage));
  const params = new URLSearchParams({
    key: apiKey,
    q: query,
    image_type: 'photo',
    safesearch: 'true',
    per_page: String(cappedPerPage),
    page: String(page),
    lang,
    orientation: 'all',
  });

  // 10 s al massimo: lo stock e il ripiego quando l'AI non ce la fa, non deve
  // a sua volta tenere aperta la richiesta.
  let response: Response;
  try {
    response = await fetch(`https://pixabay.com/api/?${params}`, {
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    console.warn(`Pixabay non ha risposto per "${query}":`, (e as Error)?.name || e);
    return [];
  }

  if (!response.ok) {
    console.warn(`Pixabay HTTP ${response.status} for "${query}"`);
    if (response.status === 429) {
      try {
        const errBody = await response.text();
        pixabayRateLimitMessage = errBody.slice(0, 200);
        console.error(`Pixabay RATE LIMIT hit: ${pixabayRateLimitMessage}`);
      } catch { /* ignore */ }
      pixabayRateLimited = true;
    }
    return [];
  }

  let data: any = null;
  try {
    data = await response.json();
  } catch (e) {
    console.error(`Pixabay JSON parse failed for "${query}":`, e);
    return [];
  }
  const results = data?.hits || [];

  if (results.length > 0) {
    const first = results[0];
    console.log(`Pixabay sample item for "${query}":`,
      JSON.stringify({
        id: first.id,
        tags: first.tags,
        type: first.type,
        size: `${first.imageWidth}x${first.imageHeight}`,
      })
    );
  }

  const scored: ScoredItem[] = [];
  let rejected = 0;
  let rejectedByBodyPart = 0;
  let rejectedByExclude = 0;
  let rejectedByBlacklist = 0;
  let rejectedByWhitelist = 0;
  for (const item of results) {
    const id = Number(item?.id);
    const url = pickImageUrl(item);
    if (!id || !url) continue;

    // 1) HARD BLACKLIST — always reject (eagles, tattoos, food, etc.)
    if (isBlacklisted(item, filters.blacklist)) { rejectedByBlacklist++; continue; }

    // 2) WHITELIST — must have at least one medical/health tag (even when body
    //    part is detected, e.g. a "back tattoo" image has "back" tag but no
    //    medical context — we want it out)
    if (!isMedicalImage(item, filters.whitelist)) { rejectedByWhitelist++; continue; }

    // 3) DEDUP by Pixabay ID (URLs rotate per request)
    if (excludeIds.has(id)) { rejectedByExclude++; continue; }

    // 4) Legacy hard-reject (kept as belt-and-suspenders with blacklist)
    if (isHardReject(item)) { rejected++; continue; }

    // 5) BODY-PART filter (only when target is detected)
    if (requiredBodyPart && requiredBodyPart.length > 0) {
      const hay = itemHaystack(item);
      const matches = requiredBodyPart.some(req => hay.includes(req));
      if (!matches) { rejectedByBodyPart++; continue; }
    }

    // 6) SCORING
    const score =
      topicScore(item, filters.topicKeywords) +
      slideMatchScore(item, contextWords) +
      anatomyVisualScore(item, coverBoost) +
      topMatchBonus(item, requiredBodyPart) +
      crossPollutionPenalty(item, requiredBodyPart);
    if (score < -10) { rejectedByBodyPart++; continue; }
    const tags = typeof item?.tags === "string"
      ? item.tags.toLowerCase().split(",").map((t: string) => t.trim()).filter(Boolean)
      : [];
    scored.push({ id, url, tags, score });
  }
  console.log(`Pixabay "${query}" (lang=${lang}): ${results.length} raw → ${scored.length} kept | rej: ${rejectedByBlacklist} bl, ${rejectedByWhitelist} wl, ${rejected} hard, ${rejectedByBodyPart} body, ${rejectedByExclude} dup (total: ${data?.totalHits ?? '?'})`);
  return scored;
}

async function searchPixabayStock(
  query: string,
  apiKey: string,
  supabaseAdmin: ReturnType<typeof createClient>,
  storagePath: string,
  index: number,
  contextWords: string[] = [],
  requiredBodyPart: string[] | null = null,
  excludeIds: Set<number> = new Set(),
  isCover: boolean = false,
  italianPhrase: string | null = null,
  filters: StockFilters = DEFAULT_STOCK_FILTERS,
): Promise<ImageResult> {
  try {
    console.log(`Slide ${index}: searching Pixabay for "${query}" (ctx: ${contextWords.length}, body: ${requiredBodyPart?.[0] ?? '-'}, italian: "${italianPhrase ?? '-'}", exclude: ${excludeIds.size}, cover: ${isCover})`);

    // PARALLEL SEARCH x4: when a body part is detected, fetch the main query
    // PLUS dedicated x-ray/anatomy variants in EN, PLUS an Italian variant
    // ("mal di schiena raggi x") with lang=it — Italian medical illustrations
    // tend to be the high-quality anatomical x-ray style the user prefers.
    const bodyTerm = requiredBodyPart && requiredBodyPart.length > 0 ? requiredBodyPart[0] : null;
    const settledSearches = await Promise.allSettled([
      pixabaySearch(apiKey, query, 1, 50, contextWords, requiredBodyPart, excludeIds, isCover, "en", filters),
      bodyTerm
        ? pixabaySearch(apiKey, `${bodyTerm} pain x-ray`, 1, 24, contextWords, requiredBodyPart, excludeIds, isCover, "en", filters)
        : Promise.resolve([] as ScoredItem[]),
      bodyTerm
        ? pixabaySearch(apiKey, `${bodyTerm} anatomy human body`, 1, 24, contextWords, requiredBodyPart, excludeIds, isCover, "en", filters)
        : Promise.resolve([] as ScoredItem[]),
      italianPhrase
        ? pixabaySearch(apiKey, `${italianPhrase} raggi x`, 1, 24, contextWords, requiredBodyPart, excludeIds, isCover, "it", filters)
        : Promise.resolve([] as ScoredItem[]),
    ]);
    const primaryResults = settledSearches[0].status === "fulfilled" ? settledSearches[0].value : [];
    const xrayResults    = settledSearches[1].status === "fulfilled" ? settledSearches[1].value : [];
    const anatomyResults = settledSearches[2].status === "fulfilled" ? settledSearches[2].value : [];
    const italianResults = settledSearches[3].status === "fulfilled" ? settledSearches[3].value : [];
    settledSearches.forEach((r, i) => {
      if (r.status === "rejected") console.error(`Slide ${index}: search[${i}] rejected:`, r.reason);
    });
    // Merge all four lists. Italian results get the boost twice (appears in
    // both italian and merged), naturally surfacing on top.
    let scored = mergeScored(
      mergeScored(primaryResults, italianResults),
      mergeScored(xrayResults, anatomyResults),
    );
    let queryUsed = query;

    // 2) If empty, dedupe / strip restrictive words and retry
    if (scored.length === 0) {
      const stripped = query
        .toLowerCase()
        .split(/\s+/)
        .filter((w, i, a) => w && a.indexOf(w) === i)
        .filter(w => !['european','professional','clinic'].includes(w))
        .join(' ');
      if (stripped && stripped !== query.toLowerCase()) {
        console.log(`Slide ${index}: empty for "${query}", retry simplified "${stripped}"`);
        scored = await pixabaySearch(apiKey, stripped, 1, 50, contextWords, requiredBodyPart, excludeIds, isCover, "en", filters);
        queryUsed = `${query} → ${stripped}`;
      }
    }

    // 3) If still empty AND body part is required, try a query made of
    //    just the body part synonyms (broader but topical)
    if (scored.length === 0 && requiredBodyPart && requiredBodyPart.length > 0) {
      const bodyQuery = requiredBodyPart.slice(0, 2).join(' ');
      console.log(`Slide ${index}: body-part-only query "${bodyQuery}"`);
      scored = await pixabaySearch(apiKey, bodyQuery, 1, 50, contextWords, requiredBodyPart, excludeIds, isCover, "en", filters);
      queryUsed = `${query} → ${bodyQuery}`;
    }

    // 4) Try page 2 of original query (more diverse results, helps regenerate flow)
    if (scored.length === 0) {
      console.log(`Slide ${index}: trying page 2 of "${query}"`);
      scored = await pixabaySearch(apiKey, query, 2, 50, contextWords, requiredBodyPart, excludeIds, isCover, "en", filters);
      queryUsed = `${query} → page 2`;
    }

    // 5) Last resort: only first 2 words of original
    if (scored.length === 0) {
      const firstTwo = query.split(/\s+/).filter(Boolean).slice(0, 2).join(' ');
      if (firstTwo && firstTwo !== query) {
        console.log(`Slide ${index}: still empty, retry first 2 words "${firstTwo}"`);
        scored = await pixabaySearch(apiKey, firstTwo, 1, 50, contextWords, requiredBodyPart, excludeIds, isCover, "en", filters);
        queryUsed = `${query} → ${firstTwo}`;
      }
    }

    // 6) Generic wellness fallback (no body-part filter, otherwise we get nothing)
    if (scored.length === 0) {
      console.log(`Slide ${index}: pure fallback (dropping body-part filter)`);
      scored = await pixabaySearch(apiKey, FALLBACK_QUERY, 1, 24, contextWords, null, excludeIds, isCover, "en", filters);
      queryUsed = `${query} → ${FALLBACK_QUERY} (no body filter)`;
    }

    // 7) LAST RESORT: la query di ripiego della professione (es. "nutritionist
    //    healthy food consultation"), senza filtro sulla parte del corpo.
    //    Garantisce di restituire SEMPRE qualcosa di coerente col mestiere
    //    invece di null, per le slide molto specifiche dove ogni altra
    //    strada ha dato 0 risultati.
    if (scored.length === 0) {
      console.log(`Slide ${index}: ULTIMATE fallback (${filters.fallbackQuery})`);
      scored = await pixabaySearch(apiKey, filters.fallbackQuery, 1, 24, contextWords, null, excludeIds, isCover, "en", filters);
      queryUsed = `${query} → ${filters.fallbackQuery} (last resort)`;
    }

    if (scored.length === 0) {
      return {
        index,
        url: null,
        path: null,
        bucket: null,
        sourceId: null,
        alternatives: [],
        alternativeIds: [],
        queryUsed,
        error: pixabayRateLimited ? "pixabay_rate_limit" : "no_results_after_all_fallbacks",
      };
    }

    // Sort by topic score desc → topical hits float to top, neutrals follow
    const sorted = [...scored].sort((a, b) => b.score - a.score);
    // Pick primary, then build COHERENT alternatives.
    // An alt is "coherent" if it shares at least 1 meaningful tag with primary
    // (e.g. both about "back/spine"). Without this check, the popup may show
    // alts that pass filters but are tematically unrelated (e.g. primary is
    // a spine x-ray, alt is a yoga photo).
    const primary = sorted[0];
    const primaryTagSet = new Set(primary.tags.filter(t => t.length >= 4));
    const coherentAlts: ScoredItem[] = [];
    const looseAlts: ScoredItem[] = [];
    for (const cand of sorted.slice(1, 30)) {
      const overlap = cand.tags.filter(t => primaryTagSet.has(t)).length;
      if (overlap >= 1) coherentAlts.push(cand);
      else looseAlts.push(cand);
    }
    // Prefer coherent alts; fill the rest with loose alts if needed
    const altItems = [...coherentAlts, ...looseAlts].slice(0, 8);
    console.log(`Slide ${index}: picked top (id=${primary.id}, score=${primary.score}) from ${scored.length} candidates | alts: ${coherentAlts.length} coherent + ${looseAlts.length} loose → exposing ${altItems.length}`);
    const saved = await downloadAndSave(primary.url, supabaseAdmin, storagePath, index);

    return {
      index,
      url: saved?.url || primary.url,
      path: saved?.path || null,
      bucket: saved?.path ? "carousel-images" : null,
      sourceId: primary.id,                    // ← Pixabay ID for cross-slide dedup
      alternatives: altItems.map(s => s.url),  // for UI swap
      alternativeIds: altItems.map(s => s.id), // for dedup
      queryUsed,
      error: null,
    };
  } catch (err) {
    console.error(`Exception searching stock for slide ${index}:`, err);
    return { index, url: null, path: null, bucket: null, sourceId: null, alternatives: [], alternativeIds: [], queryUsed: query, error: "exception" };
  }
}

async function downloadAndSave(
  imageUrl: string,
  supabaseAdmin: ReturnType<typeof createClient>,
  storagePath: string,
  index: number
): Promise<{ url: string; path: string } | null> {
  try {
    // SSRF guard: only Pixabay / Supabase / trusted CDNs allowed
    const fetched = await safeFetch(imageUrl, { maxBytes: 10 * 1024 * 1024, timeoutMs: 15_000 });
    if (!fetched.ok) {
      console.warn(`Slide ${index}: rejected URL (${fetched.error})`);
      return null;
    }
    const imageBytes = fetched.bytes;
    const contentType = fetched.contentType;
    const ext = contentType.includes('png') ? 'png' : 'jpg';
    const fileName = `${storagePath}/slide_${index + 1}.${ext}`;

    const { error } = await supabaseAdmin.storage
      .from("carousel-images")
      .upload(fileName, imageBytes, { contentType, upsert: true });

    if (error) {
      console.error(`Upload error slide ${index}:`, error);
      return null;
    }

    // Return a short-lived signed URL + the path. The path is what should
    // be persisted by the caller; `url` is only good for immediate render.
    const { data: signed, error: signErr } = await supabaseAdmin.storage
      .from("carousel-images")
      .createSignedUrl(fileName, 60 * 60);
    if (signErr) {
      console.error(`Slide ${index}: signed URL error`, signErr.message);
      return null;
    }
    console.log(`Slide ${index}: saved to path ${fileName} (signed URL minted)`);
    return { url: signed.signedUrl, path: fileName };
  } catch (err) {
    console.error(`Download/save error slide ${index}:`, err);
    return null;
  }
}
