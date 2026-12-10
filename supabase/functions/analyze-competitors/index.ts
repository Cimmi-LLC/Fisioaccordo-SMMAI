import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { scrapeInstagramPosts, scrapeInstagramProfile } from "./apify.ts";
import { computeMetrics, InsufficientDataError } from "./metrics.ts";
import { buildLegacyContext, LEGACY_SYSTEM_PROMPT, buildLegacyUserPrompt, filterMostUsedAgainstObserved, pulisciSuggeriti, type AnalysisOwner } from "./prompt.ts";
import { callGemini } from "./llm.ts";
import { MESSAGGIO_TEMPO_SCADUTO, eTempoScaduto, scadenzaDa } from "../_shared/durata.ts";
import { adminClient, requireAuth, requireWithinRateLimit } from "../_shared/auth.ts";
import { chiPubblica, resolveProfession } from "../_shared/brand/profession.ts";
import { competitorFuoriNicchia, frequenzaDaDate, hashtagConCittaDelKit, numeriDaiPost, pulisciAnalisiCompetitor, togliNonDeducibili } from "../_shared/brand/analisiCompetitor.ts";
import { REGOLA_CLAIM, regolaCoseDelBrand } from "../_shared/brand/metodoCopy.ts";
import { regolaData, regolaSemaforo } from "../_shared/brand/semaforo.ts";
import { REGOLA_IDEE } from "../_shared/brand/ideeSicure.ts";
import { messaggioPerLePersone } from "../_shared/brand/virali.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  // Durata massima (revisione v4, riga 1): sotto i 150 s del gateway.
  const scadenza = scadenzaDa();

  try {
    // Rate limit: competitor analysis is very expensive (multiple Apify runs),
    // 5/min per user
    const auth = await requireAuth(req);
    if (auth.ok) {
      const supabaseAdmin = adminClient();
      const rl = await requireWithinRateLimit(supabaseAdmin, auth.userId, "analyze-competitors", 5, 60);
      if (!rl.ok) {
        return new Response(JSON.stringify({ error: rl.error }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": String(rl.retryAfter ?? 60) },
        });
      }
    }

    const { username, platform, manualInfo, brandId } = await req.json();

    // Chi chiede l'analisi: il brand attivo (nome e professione). Senza
    // brand l'analisi resta generica sul settore salute.
    let owner: AnalysisOwner | null = null;
    // Il Brand Kit intero: servizi (per dire se il competitor parla d'altro) e cose da non dire.
    let kit: Record<string, unknown> | null = null;
    if (auth.ok && brandId) {
      try {
        const supabaseAdmin = adminClient();
        const { data: brand } = await supabaseAdmin
          .from("brands")
          .select("*")
          .eq("id", String(brandId))
          .eq("user_id", auth.userId)
          .maybeSingle();
        if (brand) {
          owner = { nome: (brand as { nome_business?: string }).nome_business || "il brand", prof: resolveProfession(brand), citta: String((brand as { citta?: string }).citta || "").trim() };
          kit = brand as Record<string, unknown>;
        }
      } catch (e) {
        console.warn("Brand non caricato per l'analisi competitor:", e);
      }
    }

    if (!username && !manualInfo) {
      return new Response(JSON.stringify({ error: "Inserisci un username o informazioni sul competitor" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) {
      return new Response(JSON.stringify({ error: "Questa funzione non è ancora attiva: scrivici per attivarla." }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const APIFY_API_TOKEN = Deno.env.get("APIFY_API_TOKEN");

    // 1. Scrape posts + profile in parallel
    const isInstagram = platform === "instagram" || !platform;
    const postsInArrivo = username && APIFY_API_TOKEN && isInstagram
      ? scrapeInstagramPosts(username, APIFY_API_TOKEN)
      : Promise.resolve(null);
    const profileInArrivo = username && APIFY_API_TOKEN && isInstagram
      ? scrapeInstagramProfile(username, APIFY_API_TOKEN)
      : Promise.resolve(null);
    // Note revisione v5 (02/12/2026): con un profilo inesistente si
    // aspettavano i post (fino a 60 secondi) e intanto a schermo restava
    // l'analisi di prima. Se Apify dice già che il profilo non c'è o è
    // privato, e nella libreria non ci sono suoi video, lo si dice subito.
    // Revisione v6: anche quando la lettura del profilo torna vuota in pochi
    // secondi (vuoto), che è il modo più comune in cui un profilo inesistente
    // risponde.
    const profiloLetto = await profileInArrivo;
    if (!manualInfo && username && (profiloLetto?.inesistente || profiloLetto?.privato || profiloLetto?.vuoto)) {
      const handle = String(username).trim().toLowerCase().replace(/^@/, "").split(/[/?#\s]/)[0];
      const { count } = await adminClient().from("virali_video").select("id", { count: "exact", head: true }).eq("handle", handle);
      if (!count) {
        return new Response(JSON.stringify({ error: messaggioProfiloNonTrovato(handle) }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }
    let [scrapedData, profile] = await Promise.all([postsInArrivo, Promise.resolve(profiloLetto)]);

    // 1b. Se lo scraping non ha portato post, i contenuti possono già essere
    // nella libreria «Video virali» (stesse tabelle del team): si analizzano
    // quelli, che hanno views, didascalie e trascrizioni vere.
    let fonteDati: "instagram" | "virali" | null = scrapedData && scrapedData.posts.length > 0 ? "instagram" : null;
    // Frequenza di pubblicazione: si calcola dalle date vere, non la stima il
    // modello (il 18/11 scriveva «non deducibile dai dati forniti»).
    let frequenza: string | null = fonteDati === "instagram" ? frequenzaDaDate(scrapedData!.posts.map((p) => p.timestamp), "post") : null;
    if (!fonteDati && username) {
      try {
        const handle = String(username).trim().toLowerCase().replace(/^@/, "").split(/[/?#\s]/)[0];
        const { data: rows } = await adminClient()
          .from("virali_video")
          .select("didascalia, views, likes, commenti, condivisioni, trascrizione, piattaforma, pubblicato_il, url")
          .eq("handle", handle)
          .order("views", { ascending: false, nullsFirst: false })
          .limit(12);
        const virali = (rows || []) as Array<Record<string, unknown>>;
        if (virali.length > 0) {
          const posts = virali.map((v) => ({
            caption: [
              v.views ? `[${Number(v.views).toLocaleString("it-IT")} visualizzazioni] ` : "",
              String(v.didascalia || ""),
              v.trascrizione ? `\nTrascrizione: ${String(v.trascrizione).slice(0, 800)}` : "",
            ].join(""),
            likes: Number(v.likes || 0),
            comments: Number(v.commenti || 0),
            views: v.views === null || v.views === undefined ? null : Number(v.views),
            type: String(v.piattaforma || "video"),
            timestamp: String(v.pubblicato_il || ""),
            hashtags: [] as string[],
            url: String(v.url || ""),
          }));
          const totalLikes = posts.reduce((s, p) => s + p.likes, 0);
          const totalComments = posts.reduce((s, p) => s + p.comments, 0);
          scrapedData = {
            username: handle,
            postsCount: posts.length,
            posts,
            totalLikes,
            totalComments,
            avgLikes: Math.round(totalLikes / posts.length),
            avgComments: Math.round(totalComments / posts.length),
          };
          fonteDati = "virali";
          console.log(`analyze-competitors: uso ${posts.length} video dalla libreria virali per @${handle}`);
          // I 12 video sopra sono i più visti, non gli ultimi: per la
          // frequenza servono le date degli ultimi video in libreria, di una
          // piattaforma sola (lo stesso video può stare su Instagram e TikTok).
          const { data: recenti } = await adminClient()
            .from("virali_video")
            .select("piattaforma, pubblicato_il")
            .eq("handle", handle)
            .not("pubblicato_il", "is", null)
            .order("pubblicato_il", { ascending: false })
            .limit(60);
          const perPiattaforma = new Map<string, string[]>();
          for (const r of (recenti || []) as Array<{ piattaforma: string; pubblicato_il: string }>) {
            perPiattaforma.set(r.piattaforma, [...(perPiattaforma.get(r.piattaforma) || []), r.pubblicato_il]);
          }
          const date = [...perPiattaforma.values()].sort((a, b) => b.length - a.length)[0] || [];
          frequenza = frequenzaDaDate(date.slice(0, 30), "video");
        }
      } catch (e) {
        console.warn("lettura libreria virali fallita:", e);
      }
    }

    // 1c-bis. Note revisione v4: un profilo inesistente o privato dava un
    // messaggio generico. Se il profilo non c'è (o è privato) lo si dice.
    if (!fonteDati && !manualInfo && username && APIFY_API_TOKEN && isInstagram && (!profile || profile.privato)) {
      const handle = String(username).trim().replace(/^@/, "").split(/[/?#\s]/)[0];
      return new Response(JSON.stringify({
        error: messaggioProfiloNonTrovato(handle),
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 1c. Niente dati, niente analisi: prima qui partiva comunque un'analisi
    // «dalla conoscenza generale» con punteggi inventati e campi
    // «non determinabile» (revisione 03/11). Meglio dirlo chiaro.
    if (!fonteDati && !manualInfo) {
      return new Response(JSON.stringify({
        error: `Non sono riuscito a leggere i contenuti di @${username}: senza i post veri non faccio l'analisi. ` +
          `Riprova tra qualche minuto, controlla che il profilo sia pubblico e scritto giusto, ` +
          `oppure aggiungilo agli «Account seguiti» in Video virali: al prossimo giro di raccolta l'analisi userà quei dati.`,
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Compute extended metrics (deterministic, no LLM)
    let extendedMetrics = null;
    const warnings: string[] = [];
    if (fonteDati === "virali") {
      warnings.push("Analisi basata sui video già raccolti nella libreria Video virali (con visualizzazioni e trascrizioni), non su uno scraping fresco del profilo.");
    }
    if (scrapedData) {
      try {
        extendedMetrics = computeMetrics(scrapedData, profile);
      } catch (err) {
        if (err instanceof InsufficientDataError) {
          warnings.push(`Ho letto solo ${err.postsFound} post: prendi l'analisi come indicativa.`);
          // Don't fail — let LLM generate something based on what we have
        } else {
          console.error("Metrics computation error:", err);
        }
      }
    }

    // 3. Build legacy prompt context (v1 schema preserved)
    const competitorContext = buildLegacyContext(scrapedData, manualInfo, username, platform, owner?.prof.profile.settore);
    const sanitario = owner ? owner.prof.id !== "altro" : true;
    // Le cose che il brand non dice valgono anche nei consigli (note v5:
    // «Tre segnali posturali quotidiani» con «postura» vietata nel Kit).
    const coseDaNonDire = Array.isArray(kit?.parole_da_evitare) ? kit?.parole_da_evitare : [];
    const regole = [sanitario ? REGOLA_CLAIM : "", sanitario ? regolaSemaforo(owner ? chiPubblica(owner.prof) : null) : "", sanitario ? REGOLA_IDEE : "", regolaCoseDelBrand(coseDaNonDire), regolaData()].filter(Boolean).join("\n\n");
    const userPrompt = buildLegacyUserPrompt(competitorContext, owner, regole);

    // 4. Call Gemini
    let parsed;
    try {
      parsed = await callGemini(GEMINI_API_KEY, LEGACY_SYSTEM_PROMPT, userPrompt, 0.7, scadenza);
    } catch (e) {
      console.error("analyze-competitors: scrittura non riuscita:", e);
      return new Response(JSON.stringify({ error: eTempoScaduto(e) ? MESSAGGIO_TEMPO_SCADUTO : messaggioPerLePersone(e) }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 5a. Strip hallucinated hashtags from "most_used" — keep only those actually observed
    filterMostUsedAgainstObserved(parsed, scrapedData);
    pulisciSuggeriti(parsed);

    // 5a-bis. Frequenza dalle date vere; senza date la riga non c'è. Poi via
    // ogni campo in cui il modello dice che il dato manca: davanti al
    // cliente niente «non deducibile» o «non determinabile».
    if (parsed?.content_strategy && typeof parsed.content_strategy === "object") {
      if (frequenza) parsed.content_strategy.posting_frequency = frequenza;
      else delete parsed.content_strategy.posting_frequency;
    }
    parsed = togliNonDeducibili(parsed);
    // Niente punteggio; punti di forza e deboli solo su quello che si è letto;
    // idee e opportunità che un sanitario non pubblica, via.
    parsed = pulisciAnalisiCompetitor(parsed, { sanitario, coseDaNonDire });
    // Revisione 16 (note v9): la città degli hashtag suggeriti è quella del Kit, non del profilo analizzato.
    if (parsed?.hashtag_analysis && Array.isArray(parsed.hashtag_analysis.suggested)) {
      parsed.hashtag_analysis.suggested = hashtagConCittaDelKit(parsed.hashtag_analysis.suggested, kit?.citta);
    }
    if (parsed.tolte) console.log(`analyze-competitors: tolte ${parsed.tolte} voci`);

    // Note revisione v5: un profilo di corsa e lifestyle analizzato senza
    // avviso. Se il competitor parla d'altro rispetto al mestiere o ai
    // servizi del Kit, lo si dice in cima.
    const fuoriNicchia = competitorFuoriNicchia({
      handle: String(username || scrapedData?.username || ""),
      nome: profile?.fullName,
      bio: profile?.biography,
      didascalie: (scrapedData?.posts || []).map((p) => String(p.caption || "")),
      temi: Array.isArray(parsed?.content_strategy?.main_topics) ? parsed.content_strategy.main_topics.map((t: unknown) => String(t ?? "")) : [],
    }, kit as Parameters<typeof competitorFuoriNicchia>[1], owner?.prof.id || "");
    if (fuoriNicchia) {
      parsed.fuori_nicchia = fuoriNicchia;
      warnings.unshift(fuoriNicchia);
    }

    // 5b. Attach v1 scraped_metrics (compat) + new extended metrics (additive)
    if (scrapedData) {
      parsed.numeri = numeriDaiPost(scrapedData.posts, frequenza);
      parsed.scraped_metrics = {
        posts_analyzed: scrapedData.postsCount,
        avg_likes: scrapedData.avgLikes,
        avg_comments: scrapedData.avgComments,
      };
    }

    // Additive new fields — UI v1 ignores them, UI v2 will use them
    parsed.schema_version = 1.5;
    parsed.data_source = fonteDati || "manual";
    if (extendedMetrics) {
      parsed.scraped = extendedMetrics;
    }
    if (warnings.length > 0) {
      parsed.warnings = warnings;
    }

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("analyze-competitors error:", e);
    return new Response(JSON.stringify({ error: eTempoScaduto(e) ? MESSAGGIO_TEMPO_SCADUTO : messaggioPerLePersone(e) }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

/** Note revisione v5: «profilo non trovato o privato», detto uguale ovunque. */
function messaggioProfiloNonTrovato(handle: string): string {
  return `@${handle}: profilo non trovato o privato. Controlla che il nome sia scritto giusto: i profili privati non si possono leggere.`;
}
