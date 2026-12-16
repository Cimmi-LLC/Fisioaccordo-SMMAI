import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logGeneration } from "../_shared/historyLogger.ts";
import { requireWithinRateLimit } from "../_shared/auth.ts";
import { controllaAccesso } from "../_shared/accesso.ts";
import { callGeminiWithRetry, type GeminiCallResult } from "../_shared/gemini.ts";
import { MESSAGGIO_TEMPO_SCADUTO, scadenzaDa } from "../_shared/durata.ts";
import { resolveProfession, professionKeywordExamples, delLuogo, nelMioLuogo, ilCliente, soloDalBrand } from "../_shared/brand/profession.ts";
import { bloccoChiPubblica, delMovimento, figurePerRiscrivere, profiloDelTema, profiloPerImmagini } from "../_shared/brand/specialisti.ts";
import {
  pubblicoDelBrand, formatoPerId, bloccoFormato, elencoFormati, regoleMetodo, SCHEMA_BRIEF,
  controlliMeccanici, promptGiudice, leggiGiudizio, regolaCoseDelBrand, senzaClaim,
  type ContestoMetodo, type Giudizio,
} from "../_shared/brand/metodoCopy.ts";
import {
  avvisiSemaforo, promozioniSanitarie, consigliAssoluti, autotestSenzaCautela, causeEscluse, controChiVisita, anniSbagliati, hashtagSicuri, alSingolare,
  giaDetto, regolaUltimiContenuti, regolaSemaforo, figureDentro, regolaData, regolaFattiStudio, regolaTono, type ContenutoPrecedente,
  farmaciSenzaMedico, formuleDaVenditore, esempioToCopiato, fattiNonNelKit, giorniSbagliati, regolaAltraProfessione,
  linguaggioCheAllarma, storieConEsito, datiNelTesto, fattiSulloStudio,
  regolaCampoDelloStudio, professionistaDiFuori, serviziInCattivaLuce,
} from "../_shared/brand/semaforo.ts";
import { delloStudio, frasiAlloStudio, regolaServiziDelloStudio } from "../_shared/brand/serviziDelloStudio.ts";
import {
  eAvvisoDiServizio, regolaAvvisoServizio, parolaChiaveSicura, ctaDecisa, unaSolaCta, pluraleConIo, ctaPerPersona,
  regolaAffermazioni, slideDaCopy, copertinaTroppoLunga, COPERTINA_MAX_CARATTERI,
  regolaFarmaciDi, testoDaArchiviare, suOgniTesto, rifinisci, correzioniPersona, avvisoHashtagTolti, avvisoHashtagFuoriTema, hashtagDellaZonaGiusta, minacceDaPrenotazione,
  parolaCoerente,
} from "../_shared/brand/postCaroselli.ts";
import { testoDelKit } from "../_shared/brand/ideeSicure.ts";
import { femminileATu, parlaDiDonne, regolaGenereDiChiAscolta } from "../_shared/brand/parlato.ts";
import { messaggioLimite } from "../_shared/messaggiAccesso.ts";
import { leggiArchivioDiConfronto } from "../_shared/leggiArchivio.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Il corso chiede un modello forte per scrivere: pro per la stesura, flash
// se pro non risponde. Il giudice è flash, che basta per votare.
// gemini-2.5-pro non c'è più per questa chiave (404 «no longer available to
// new users», collaudo del 07/11/2026).
const MODELLI_STESURA = ["gemini-3.1-pro-preview", "gemini-2.5-flash"];
const MODELLO_GIUDICE = "gemini-2.5-flash";
// Oltre questo tempo la riscrittura passa a flash, per stare nel limite
// della funzione.
const RISCRITTURA_PRO_ENTRO_MS = 55_000;

function testoRisposta(r: GeminiCallResult): string {
  return r.data?.candidates?.[0]?.content?.parts?.map((p: { text?: string; thought?: boolean }) => p.thought ? "" : (p.text || "")).join("") || "";
}

function leggiJson(raw: string): any | null {
  try {
    return JSON.parse(String(raw || "").replace(/```json\n?/g, "").replace(/```\n?/g, "").trim());
  } catch {
    return null;
  }
}

const CAMPI_TESTO = ["hook", "sottotitolo", "titolo", "testo", "testo_cta", "bottone_cta"] as const;

/** Tutto il testo delle slide e della caption, per i controlli. */
function testoDi(c: any): string {
  return [
    ...(Array.isArray(c?.slides) ? c.slides : []).flatMap((s: any) => CAMPI_TESTO.map((k) => s?.[k]).filter((x) => typeof x === "string")),
    typeof c?.caption_instagram === "string" ? c.caption_instagram : "",
  ].join("\n");
}

/** Il copy nella forma salvata in produced_carousels (come caroselloDaRisposta nel sito). */
function copiaCarosello(raw: any, titoloRiserva: string, daRivedere: string[], correzioni: string[] = []) {
  const slides = Array.isArray(raw?.slides) ? raw.slides : [];
  return {
    titolo_carosello: raw?.titolo_carosello || titoloRiserva,
    hook_principale: raw?.hook_principale || "",
    slides: slides.map((s: any, i: number) => ({
      numero: s?.numero || i + 1,
      tipo: s?.tipo || (i === 0 ? "cover" : i === slides.length - 1 ? "cta" : "content"),
      hook: s?.hook || "",
      sottotitolo: s?.sottotitolo || "",
      titolo: s?.titolo || "",
      testo: s?.testo || "",
      testo_cta: s?.testo_cta || "",
      bottone_cta: s?.bottone_cta || "",
      keywords_stock: Array.isArray(s?.keywords_stock) ? s.keywords_stock : [],
    })),
    cta_finale: raw?.cta_finale || "",
    caption_instagram: raw?.caption_instagram || "",
    hashtag_suggeriti: Array.isArray(raw?.hashtag_suggeriti) ? raw.hashtag_suggeriti : [],
    da_rivedere: daRivedere,
    // Le correzioni fatte dal server dopo la stesura, dette a chi pubblica.
    correzioni,
  };
}

/**
 * Lancia sul server la produzione delle slide appena il testo è pronto (note
 * revisione v4: con 4 post le slide si disegnavano dal browser una variante
 * alla volta e, uscendo dalla pagina, due varianti su quattro restavano senza
 * slide). generate-carousel-slides crea la riga in produced_carousels,
 * risponde subito (202) e disegna in background: la pagina legge lo stato
 * dalla riga. null se non è partita: il sito offre «Genera le slide».
 */
async function avviaProduzione(authHeader: string, brand: any, copia: ReturnType<typeof copiaCarosello>, variante = 0): Promise<string | null> {
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anon || !brand?.id) return null;
  const palette = brand?.genome?.palette || {};
  try {
    const r = await fetch(`${url}/functions/v1/generate-carousel-slides`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: authHeader, apikey: anon },
      body: JSON.stringify({
        action: "generate",
        brandId: brand.id,
        slides: slideDaCopy(copia.slides),
        colors: {
          bg_color: palette.bg_a || "#f7f5f0",
          title_color: palette.text_on_light || "#1a1a1a",
          body_color: palette.text_on_light || "#1a1a1a",
        },
        copy: copia,
        title: copia.titolo_carosello,
        // La posizione fra i post chiesti insieme: due post dello stesso giro
        // non prendono la stessa foto di copertina (revisione v5).
        variante,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const j = await r.json().catch(() => null) as { carouselId?: string; error?: string } | null;
    if (!r.ok || !j?.carouselId) {
      console.warn("produzione slide non partita:", r.status, j?.error);
      return null;
    }
    return j.carouselId;
  } catch (e) {
    console.warn("produzione slide non partita:", (e as Error).message);
    return null;
  }
}

/**
 * Salva il post nei contenuti (Archivio e «I tuoi contenuti salvati") dal
 * server, appena è scritto (revisione v5: i post finiti a pagina chiusa, anche
 * quelli partiti dai Trend, non comparivano da nessuna parte perché li salvava
 * solo la pagina, dopo che tutte le varianti erano tornate). Il carosello
 * prodotto si lega con `images: [{ carousel_id }]`, così l'Archivio lo apre.
 * La pagina non salva di nuovo le varianti che hanno `contentId`.
 */
async function salvaNeiContenuti(db: any, riga: Record<string, unknown>): Promise<string | null> {
  try {
    const { data, error } = await db.from("generated_contents").insert(riga).select("id").single();
    if (error) {
      console.warn("contenuto non salvato:", error.message);
      return null;
    }
    return data?.id ?? null;
  } catch (e) {
    console.warn("contenuto non salvato:", (e as Error).message);
    return null;
  }
}

function corpoRichiesta(system: string, user: string, model: string, temperature: number) {
  return {
    system_instruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: user }] }],
    generationConfig: {
      temperature,
      responseMimeType: "application/json",
      ...(model.startsWith("gemini-3") ? { thinkingConfig: { thinkingLevel: "low" } } : {}),
    },
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const inizio = Date.now();
  // Durata massima (revisione v4, riga 1): oltre, si risponde in italiano
  // invece di farsi chiudere dal gateway a 150 s.
  const scadenza = scadenzaDa(inizio);
  try {
    const {
      topic, numSlides, postType, brandId,
      avatar: avatarInput = "B2C",
      formato: formatoRichiesto,
      angolo,
      // Il tema scritto dallo studio: con più post il topic di ogni variante è
      // l'idea di expand-topic, qui resta quello che ha chiesto.
      temaRichiesto,
      // Solo la pagina Post lo manda: il server salva il post nei contenuti.
      // Gli altri chiamanti (rigenera una slide, servizi di copy) no.
      archivia,
      // La posizione del post fra quelli chiesti insieme (0, 1, 2, 3).
      variante,
    } = await req.json();

    if (!topic || typeof topic !== "string" || topic.trim().length < 2) {
      return new Response(JSON.stringify({ error: "Scrivi l'argomento del post (almeno due lettere)." }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) {
      return new Response(JSON.stringify({ error: "Il servizio di scrittura non è configurato: avvisa l'assistenza." }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const slidesCount = Math.min(Math.max(parseInt(numSlides) || 5, 2), 10);

    // ── Load brand kit from Supabase ──
    let brandData: any = null;
    let resolvedUserId: string | null = null;
    let ultimi: ContenutoPrecedente[] = [];
    // deno-lint-ignore no-explicit-any
    let db: any = null;
    const authHeader = req.headers.get("authorization");
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

    if (authHeader && supabaseUrl && supabaseKey) {
      try {
        const supabase = createClient(supabaseUrl, supabaseKey);
        const token = authHeader.replace("Bearer ", "");
        const { data: { user } } = await supabase.auth.getUser(token);

        if (user) {
          resolvedUserId = user.id;
          db = supabase;

          const accesso = await controllaAccesso(supabase, user.id);
          if (!accesso.ok) {
            return new Response(JSON.stringify({ error: accesso.error, motivo: accesso.motivo }), {
              status: accesso.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }

          // Rate limit: max 20 content generations per minute per user
          const rl = await requireWithinRateLimit(supabase, user.id, "generate-content", 20, 60);
          if (!rl.ok) {
            return new Response(JSON.stringify({ error: messaggioLimite("post") }), {
              status: 429,
              headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": String(rl.retryAfter ?? 60) },
            });
          }

          // Load brand: REQUIRE explicit brandId (must belong to user). The
          // previous "fallback to first brand" silently leaked content across
          // brands when the client forgot to pass brandId — never again.
          let brandQuery = supabase.from("brands").select("*").eq("user_id", user.id);
          if (brandId) {
            brandQuery = brandQuery.eq("id", brandId);
          } else {
            console.warn("generate-content called WITHOUT brandId — falling back to first brand for backwards compat");
          }
          const { data: brand } = await brandQuery.limit(1).maybeSingle();
          if (brand) {
            brandData = brand;
            // Rev8 (note v6): tutto l'archivio del brand, post, storie, reel e
            // copioni dei Video virali; i post vengono prima.
            ultimi = await leggiArchivioDiConfronto(supabase, { userId: user.id, brandId: brand.id, primo: "post" });
          }
        }
      } catch (err) {
        console.error("Error loading brand:", err);
      }
    }

    const tema = typeof temaRichiesto === "string" && temaRichiesto.trim() ? temaRichiesto.trim() : topic.trim();
    const personaIo = brandData?.persona_scrittura === "io";
    const persona: "io" | "noi" = personaIo ? "io" : "noi";
    // Avviso di servizio (chiusura, ferie, orari, come prenotare): non è un
    // post da far girare (note revisione v4: «Lo studio resta chiuso dal 24
    // dicembre al 6 gennaio» diventava «Non farti trovare impreparato»).
    const avviso = eAvvisoDiServizio(tema) || eAvvisoDiServizio(topic);
    const oggi = new Date();

    // Professione di chi pubblica: scelta nel brand kit, altrimenti rilevata
    // dal brand e dal topic. Decide lessico, esempi e immagini del prompt.
    const prof = resolveProfession(brandData, topic);
    const P = prof.profile;
    const brandName = brandData?.nome_business || (P.luogo === "centro" ? "Centro" : P.luogo === "palestra" ? "Palestra" : "Studio");
    // Revisione 15 (09/12/2026): esempi, campo e disciplina di chi pubblica;
    // per un centro sono quelli dello specialista che parla su questo tema.
    const serviziKit = Array.isArray(brandData?.servizi) ? brandData.servizi : [];
    const pt = profiloDelTema(prof, { tema, servizi: serviziKit });
    // Chi pubblica, per il semaforo e le finestre, lo decide solo il Brand Kit.
    const chi = profiloDelTema(soloDalBrand(prof), { tema, servizi: serviziKit }).chi;
    const E = pt.esempi;
    const movimento = delMovimento(prof, { tema, servizi: serviziKit });
    const ilLuogo = P.luogo === "palestra" ? "la palestra" : P.luogo === "centro" ? "il centro" : "lo studio";
    const delTuoLuogo = P.luogo === "palestra" ? "della tua palestra" : `del tuo ${P.luogo}`;

    // A chi si parla: B2B scelto nel kit, oppure un target fatto solo di
    // professionisti (avatar_type resta B2C di default anche per GestioMed).
    const pubblico = pubblicoDelBrand(brandData, avatarInput);
    const target = String(brandData?.target_pazienti || "").trim();
    const metodo: ContestoMetodo = {
      pubblico,
      lettori: pubblico === "B2B" ? (target || "i titolari degli studi") : P.clientePlurale,
      sanitario: prof.id !== "altro",
      unaCausa: chi.unaCausa,
      luogo: P.luogo,
      ovvieta: movimento ? null : E.azioneVaga,
    };
    const chiLegge = pubblico === "B2B" ? "il titolare che legge" : ilCliente(P);
    // GestioMed o un'agenzia parlano agli studi ma uno studio non ce l'hanno:
    // prima scrivevano «nel nostro studio abbiamo risolto…».
    const fornitore = pubblico === "B2B" && prof.id === "altro";

    let brandContext = "";
    const cta: string[] = [];
    const paroleEvitare: string[] = [];
    if (brandData) {
      const brand = brandData;
      const luogo = P.luogo;
      const persona = brand.persona_scrittura === "io" ? `prima persona singolare (io / il mio ${luogo})` : `prima persona plurale (noi / ${nelMioLuogo(P, true)})`;
      // Vantaggi e CTA arrivano dall'analisi del sito e ne portano le
      // promesse («risoluzione duratura», «risolvi definitivamente»): per un
      // profilo sanitario quelle voci non entrano nel prompt come «prove» o
      // «azioni approvate» (revisione del reparto social, 09/11/2026).
      const ctaDelKit = (brand.cta_suggerite || []).filter(Boolean);
      const vantaggiDelKit = (brand.vantaggi_competitivi || []).filter(Boolean);
      // Con persona «io» le CTA del Kit (scritte al plurale) passano al singolare.
      cta.push(...ctaPerPersona(metodo.sanitario ? senzaClaim(ctaDelKit).tenute : ctaDelKit, personaIo ? "io" : "noi"));
      paroleEvitare.push(...(brand.parole_da_evitare || []).filter(Boolean));
      const vantaggi: string[] = metodo.sanitario ? senzaClaim(vantaggiDelKit).tenute : vantaggiDelKit;
      const temi = (brand.temi_chiave || []).filter(Boolean);
      const servizi = (brand.servizi || []).filter(Boolean);
      // Campi del metodo (migrazione 20261103150000): se mancano in
      // produzione restano array/stringhe vuote e i blocchi non escono.
      const frasiPazienti = (Array.isArray(brand.frasi_pazienti) ? brand.frasi_pazienti : []).filter(Boolean);
      const convinzione = typeof brand.convinzione_da_ribaltare === "string" ? brand.convinzione_da_ribaltare.trim() : "";
      const profiloDetestato = typeof brand.profilo_detestato === "string" ? brand.profilo_detestato.trim() : "";

      brandContext = `
=== BRAND: ${brandName} ===
${brand.descrizione ? `Descrizione: ${brand.descrizione}` : ""}
${brand.mission ? `Mission: ${brand.mission}` : ""}
${brand.identita_core ? `Identità: ${brand.identita_core}` : ""}

=== TARGET (il lettore di OGNI slide) ===
${target || "pubblico generale"}

=== VOCE OBBLIGATORIA ===
${regolaTono(brand.tono_voce, undefined, E)}
Persona: ${fornitore ? (brand.persona_scrittura === "io" ? "prima persona singolare" : "prima persona plurale") : persona}
${fornitore
  ? `→ Chi pubblica NON è uno studio: è ${brandName}, che lavora per gli studi. Usa '${persona.includes("singolare") ? "io" : "noi"}' come ${brandName}. MAI 'nel nostro studio', 'i nostri pazienti', 'abbiamo risolto in studio': lo studio e i pazienti sono di chi legge.`
  : persona.includes("singolare") ? `→ Usa 'io', 'il mio ${luogo}', verbi alla prima persona singolare («uso», «ti spiego», «chiamami»). MAI 'noi', 'il nostro team', «utilizziamo», «chiamaci».` : `→ Usa 'noi', '${nelMioLuogo(P, true)}'. MAI 'io'.`}
${regolaGenereDiChiAscolta(brand.target_pazienti, E.senzaGenere)}

=== SERVIZI DEL BRAND (riferisciti SOLO a questi; funzioni o risultati non scritti qui non esistono) ===
${servizi.length > 0 ? servizi.join(" · ") : "(non indicati: non nominare servizi)"}

${vantaggi.length > 0 ? `=== VANTAGGI E PROVE DEL BRAND (le uniche prove che puoi citare) ===
${vantaggi.map((v: string, i: number) => `${i + 1}. ${v}`).join("\n")}
` : ""}
${cta.length > 0 ? `=== AZIONI APPROVATE DAL BRAND ===
${cta.map((c: string) => `• ${c}`).join("\n")}
→ Mai promettere guide o materiali che il brand non ha.
` : ""}
${temi.length > 0 ? `=== TEMI CHIAVE del brand: ${temi.join(", ")}
` : ""}
${regolaCoseDelBrand(paroleEvitare) ? regolaCoseDelBrand(paroleEvitare) + "\n→ Output rifiutato se compaiono.\n" : ""}
${frasiPazienti.length > 0 ? `=== LE PAROLE DEI CLIENTI (frasi testuali, come le dicono loro) ===
${frasiPazienti.map((f: string) => `«${f}»`).join("\n")}
→ Copertina, slide e caption usano QUESTE parole e questo registro, non il linguaggio da sito. La convinzione comune (A) si scrive come la direbbe uno di loro.
` : ""}
${convinzione ? `=== LA CONVINZIONE DA RIBALTARE, scelta dal brand ===
«${convinzione}»
→ Se il topic lo permette, è questa la convinzione comune (A) da ribaltare.
` : ""}
${profiloDetestato ? `=== COME NON SUONARE MAI ===
Il brand NON vuole somigliare a: ${profiloDetestato}.
` : ""}
=== VIETATO RIPETERE IL SITO ===
Descrizione e mission vengono dal sito: servono per CAPIRE chi parla, MAI da riscrivere.
❌ Vietate le frasi da sito vetrina: "percorsi personalizzati", "approccio su misura", "strumenti avanzati", "al centro del nostro lavoro", "valutazione mirata basata su evidenze".
→ Si parla di situazioni concrete ${delLuogo(P)} e della vita di ${chiLegge}, con le sue parole.`;
    }

    // Tema di un'altra professione confermato dalla pagina (revisione v5: «La
    // dieta giusta per dimagrire dopo le feste»): si resta sul proprio campo.
    const kitTesto = `${prof.label}\n${testoDelKit(brandData)}`;
    const regolaTemaAltrui = metodo.sanitario ? regolaAltraProfessione(tema, kitTesto, brandData?.servizi, chi) : "";
    // Farmaci e presidi (revisione v5, bloccante): frase fissa, niente confronto.
    const regolaFarmaciTema = regolaFarmaciDi(chi.disciplina, tema, topic, angolo);
    // Revisione v7 (08/12/2026): il nutrizionista fra i servizi del Kit è
    // «il nutrizionista del nostro studio», mai «affidati a un nutrizionista»;
    // un servizio del Kit non è mai l'errore da ribaltare («L'errore di
    // rilassare la schiena bloccata» in uno studio con la massoterapia).
    // Chi scrive per sé non rimanda a sé stesso (il nutrizionista, lo
    // psicologo…): lo salta il semaforo, che conosce chi pubblica (revisione 15:
    // prima erano due professioni scritte qui a mano).
    const conAltriNelloStudio = !!brandData && !fornitore;
    const regolaStudio = conAltriNelloStudio ? regolaCampoDelloStudio(tema, kitTesto, serviziKit, chi) : "";
    const regolaServizi = brandData && !fornitore ? regolaServiziDelloStudio(serviziKit, { luogo: P.luogo, movimento }) : "";
    // Le figure che il Kit ha dentro (nel centro tutti gli specialisti).
    const figureDelKit = conAltriNelloStudio ? figureDentro(kitTesto, serviziKit, chi) : [];
    // Scene e parole per le foto: per un centro sono quelle dello specialista del tema.
    const PI = profiloPerImmagini(prof, { tema, servizi: serviziKit });
    const suffissoStudio = delloStudio(P.luogo, personaIo);

    const isSinglePost = postType === "post-singolo" || postType === "reel";
    // L'avviso non segue un format del metodo: ha il suo schema.
    const formato = avviso ? null : formatoPerId(formatoRichiesto);
    const nSlide = isSinglePost ? 1 : slidesCount;

    // Una sola CTA, decisa qui e uguale con 1 o 4 post (note revisione v4:
    // «Commenta SPALLA» su un carosello sul collo, preso dall'esempio del
    // prompt; con 1 post la CTA del Kit, con 4 la parola chiave).
    // Per il fisioterapista (scelto o letto dal Kit) la parola della CTA e le
    // frasi restano quelle di sempre (revisione della PR #54).
    const fisioDiSempre = chi.professione === "fisioterapista" && chi.indicata !== false;
    const parola = parolaChiaveSicura([tema, topic], paroleEvitare, !fisioDiSempre);
    let ctaFinale = ctaDecisa({ parola, persona, avviso, ctaKit: cta });
    const regolaCta = `=== CTA (già decisa: usala così) ===
- Pulsante della slide finale: «${ctaFinale.bottone}».
- Chiusura della caption: «${ctaFinale.frase}»
- È l'UNICO invito del contenuto: nella slide finale e nella caption non aggiungere altri inviti (chiama, prenota, scrivi, link in bio, salva, segui).${avviso ? "" : `\n- La frase prima del pulsante lega la CTA al valore appena dato, senza ripeterla.`}`;

    const sceltaFormato = avviso
      ? regolaAvvisoServizio(oggi)
      : formato
      ? bloccoFormato(formato, nSlide)
      : `=== FORMAT: SCEGLILO TU PER PRIMO ===
Scegli il format che porta il topic al contrasto più forte, e segui le sue parti in ordine (slide 1 = copertina, ultima = CTA):
${elencoFormati()}`;

    const systemPrompt = `Sei il copywriter di "${brandName}"${prof.source === "default" ? "" : ` (${prof.label})`}. Scrivi caroselli Instagram che si salvano e portano contatti, con il metodo della Short Form Academy di Kallaway.
${brandContext}

${bloccoChiPubblica(prof, { tema, servizi: serviziKit, io: personaIo })}

${regoleMetodo(metodo)}
${metodo.sanitario ? `\n${regolaSemaforo(chi)}\n` : ""}${metodo.sanitario && pubblico === "B2C" ? `\n${regolaAffermazioni(movimento)}\n` : ""}
=== DATA ===
${regolaData(oggi)}

${brandData ? regolaFattiStudio(brandData.fatti_studio) : ""}

${regolaUltimiContenuti(ultimi)}
${regolaTemaAltrui ? `\n${regolaTemaAltrui}\n` : ""}${metodo.sanitario && regolaFarmaciTema ? `\n${regolaFarmaciTema}\n` : ""}${regolaStudio ? `\n${regolaStudio}\n` : ""}${regolaServizi ? `\n${regolaServizi}\n` : ""}
${sceltaFormato}

${regolaCta}

=== REGOLE keywords_stock ===
Per ogni slide: qual è il messaggio emotivo → quale scena fotografabile lo mostra, ambientata dove lavora chi pubblica (${PI.imageScene}) → 3 keywords inglesi CONCRETE per Pixabay.
- Una scena, non un concetto. Sempre in inglese. ${PI.imageSubject} deve essere riconoscibile.
- Vietate le parole generiche: "health", "wellness", "people", "man", "woman", "person", "lifestyle". Vietate le keywords di un altro mestiere.
Esempi corretti:
${professionKeywordExamples({ ...prof, profile: PI })}

Rispondi SOLO con JSON valido.`;

    const angoloRichiesto = (avviso ? "" : typeof angolo === "string" && angolo.trim() ? `\nAngolo già scelto (la contrarian take da sviluppare): «${angolo.trim()}»` : "")
      + (tema !== topic.trim() ? `\nRichiesta originale ${delLuogo(P)}: «${tema}»` : "");

    const userPrompt = isSinglePost
      ? `Scrivi un post singolo Instagram su: "${topic.trim()}"${angoloRichiesto}

Prima compila il brief, poi scrivi. Il post è UNA slide: ${avviso ? `il titolo dice l'avviso, il sottotitolo le date o cosa cambia, il testo come prenotare o contattare ${ilLuogo}` : "il titolo è l'hook, il testo dà la contrarian take con la prova e il payoff"}; la caption porta il resto del corpo e la CTA.

Rispondi con questo JSON esatto:
{
  ${SCHEMA_BRIEF},
  "titolo_carosello": "Titolo del post",
  "hook_principale": "L'hook, uguale al titolo della slide",
  "slides": [
    {
      "numero": 1,
      "tipo": "content",
      "titolo": "L'hook, massimo 9 parole e ${COPERTINA_MAX_CARATTERI} caratteri",
      "sottotitolo": "Una riga sola che completa il titolo nella grafica, massimo 10 parole",
      "testo": "Massimo 4 frasi brevi, una per riga con \\n, massimo 40 parole",
      "keywords_stock": ["keyword1 in inglese", "keyword2", "keyword3"]
    }
  ],
  "cta_finale": "${ctaFinale.bottone}",
  "caption_instagram": "Hook\\n\\nParagrafo 1.\\n\\nParagrafo 2.\\n\\n${ctaFinale.frase}",
  "hashtag_suggeriti": ["5 hashtag pertinenti"]
}`
      : `Scrivi un carosello Instagram su: "${topic.trim()}"${angoloRichiesto}
Numero slide: ${slidesCount}

Prima compila il brief (format, convinzione comune, contrarian take, fatti, esempio, domanda dell'hook, 3 copertine alternative), poi scegli la copertina migliore e scrivi le slide seguendo le parti del format.

Rispondi con questo JSON esatto:
{
  ${SCHEMA_BRIEF},
  "titolo_carosello": "Titolo del carosello",
  "hook_principale": "L'hook della copertina",
  "slides": [
    {
      "numero": 1,
      "tipo": "cover",
      "hook": "Copertina: massimo 9 parole e ${COPERTINA_MAX_CARATTERI} caratteri, dice il lettore o la sua situazione e apre la domanda",
      "sottotitolo": "Massimo 12 parole: promette cosa trova scorrendo",
      "keywords_stock": ["keyword coerente col tema", "keyword2", "keyword3"]
    },
    {
      "numero": 2,
      "tipo": "content",
      "titolo": "Massimo 8 parole: la verità non ovvia di questa slide",
      "testo": "Da 2 a 4 frasi brevi, una per riga con \\n, massimo 40 parole",
      "keywords_stock": ["keyword1 in inglese", "keyword2", "keyword3"]
    },
    {
      "numero": ${slidesCount},
      "tipo": "cta",
      "titolo": "Massimo 6 parole",
      "testo_cta": "Una frase che lega la CTA al valore appena dato, senza altri inviti",
      "bottone_cta": "${ctaFinale.bottone}"
    }
  ],
  "cta_finale": "${ctaFinale.bottone}",
  "caption_instagram": "Hook\\n\\nParagrafo 1 breve.\\n\\nParagrafo 2 breve.\\n\\n${ctaFinale.frase}",
  "hashtag_suggeriti": ["5 hashtag pertinenti"]
}

Regole di forma: la slide 1 è "cover", l'ultima è "cta", quelle in mezzo sono "content" con keywords_stock diverse per ogni slide. Niente hashtag dentro caption_instagram (l'app li aggiunge in coda). Paragrafi della caption separati da \\n\\n.`;

    // ── 1. Stesura ──
    let parsed: any = null;
    let modelloUsato = "";
    let ultimoErrore: GeminiCallResult | null = null;
    for (const model of MODELLI_STESURA) {
      const res = await callGeminiWithRetry({ apiKey: GEMINI_API_KEY, model, scadenza, body: corpoRichiesta(systemPrompt, userPrompt, model, 0.8) });
      if (!res.ok) { ultimoErrore = res; if (res.tempo) break; continue; }
      const j = leggiJson(testoRisposta(res));
      if (j && Array.isArray(j.slides) && j.slides.length > 0) { parsed = j; modelloUsato = model; break; }
    }

    if (!parsed) {
      const status = ultimoErrore?.status;
      const userMsg = ultimoErrore?.tempo
        ? MESSAGGIO_TEMPO_SCADUTO
        : status === 503
        ? "Il servizio di scrittura è molto carico in questo momento. Riprova tra 30 secondi."
        : status === 429
        ? "Abbiamo fatto troppe richieste di scrittura in poco tempo. Riprova tra qualche minuto."
        : status
        ? "Il servizio di scrittura non ha risposto. Riprova tra poco."
        : "Il testo non è uscito in un formato leggibile. Riprova.";
      return new Response(JSON.stringify({ error: userMsg }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── 2. Controlli: meccanici, semaforo e giudice ──
    // I numeri ammessi sono quelli scritti dal brand o dall'utente, non gli
    // id o i colori del record.
    const b = brandData || {};
    const fattiStudio = typeof b.fatti_studio === "string" ? b.fatti_studio : "";
    const fonti = [topic, tema, angolo, b.descrizione, b.mission, b.identita_core, b.target_pazienti, b.convinzione_da_ribaltare, fattiStudio,
      ...[b.vantaggi_competitivi, b.servizi, b.cta_suggerite, b.frasi_pazienti, b.temi_chiave].flatMap((v) => Array.isArray(v) ? v : [])]
      .filter((x) => typeof x === "string").join("\n");
    // Rev8 (note v6): parcheggio, indirizzo e frasi «in studio…» si
    // confrontano solo col Kit, non con la richiesta (un parcheggio inventato
    // passava perché la richiesta lo nominava).
    const fontiKit = [b.descrizione, b.mission, b.identita_core, b.target_pazienti, b.convinzione_da_ribaltare, fattiStudio,
      ...[b.vantaggi_competitivi, b.servizi, b.cta_suggerite, b.frasi_pazienti, b.temi_chiave].flatMap((v) => Array.isArray(v) ? v : [])]
      .filter((x) => typeof x === "string").join("\n");
    const richiestaIntera = [...new Set([tema, topic, angolo].filter((x) => typeof x === "string" && x.trim()))].join("\n");
    // Al giudice vanno gli stessi dati del prompt: senza le promesse del sito.
    const pulite = (v: unknown) => metodo.sanitario ? senzaClaim(v).tenute : v;
    const datiBrand = brandData ? [
      ["Servizi", b.servizi], ["Vantaggi e prove", pulite(b.vantaggi_competitivi)], ["Azioni approvate", pulite(b.cta_suggerite)],
      ["Fatti dello studio", fattiStudio ? [fattiStudio] : []],
    ].map(([k, v]) => `${k}: ${(Array.isArray(v) ? v : []).filter(Boolean).join("; ") || "(nessuno)"}`).join("\n") : "";
    const daVotare = (c: any) => ({ brief: c.brief, slides: c.slides, caption_instagram: c.caption_instagram });
    // Revisione v7: anche la tesi e la richiesta, così il giro di correzione
    // cambia angolo quando il carosello ripete quello di qualche giorno prima.
    const nuovoDi = (c: any) => ({
      titolo: c?.titolo_carosello || null,
      gancio: c?.slides?.[0]?.hook || c?.slides?.[0]?.titolo || null,
      tesi: typeof c?.brief?.contrarian_take === "string" ? c.brief.contrarian_take : null,
      tema: topic || null,
      formato: "post" as const,
    });

    /**
     * Problemi da far correggere al modello, oltre ai controlli meccanici:
     * consigli assoluti su presidi e farmaci, autotest senza cautela,
     * promozioni, anni sbagliati, persona sbagliata, apertura già usata,
     * copertina troppo lunga (note revisione v4).
     */
    const altriProblemi = (c: any): string[] => {
      const t = testoDi(c);
      const out: string[] = [];
      if (metodo.sanitario) {
        // Rev8: anche il linguaggio che allarma e la storia di un paziente
        // raccontata col risultato.
        for (const v of [...consigliAssoluti(t), ...autotestSenzaCautela(t), ...causeEscluse(t, chi), ...controChiVisita(t), ...promozioniSanitarie(t), ...farmaciSenzaMedico(t, chi), ...formuleDaVenditore(t), ...linguaggioCheAllarma(t), ...storieConEsito(t), ...minacceDaPrenotazione(t)]) {
          out.push(`${v.perche} Frase: «${v.frase}».${v.proposta ? ` ${v.proposta}` : ""}`);
        }
      }
      // Fatti: anni e giorni della settimana sbagliati, date e numeri che né
      // il Kit né la richiesta danno (revisione v5: «martedì 7 gennaio», data
      // di riapertura inventata, «45 minuti» della prima visita usati per ogni
      // appuntamento). Tono: l'esempio del Kit copiato parola per parola.
      // Rev8: parcheggio, indirizzo e frasi «in studio…» col solo Kit.
      for (const v of [...anniSbagliati(t, oggi), ...giorniSbagliati(t, oggi), ...fattiNonNelKit(t, fonti), ...datiNelTesto(t, fontiKit), ...fattiSulloStudio(t, fontiKit, chi, `${topic || ""} ${tema || ""}`), ...esempioToCopiato(t, chi)]) {
        out.push(`${v.perche} Frase: «${v.frase}». ${v.proposta || ""}`.trim());
      }
      if (personaIo && !fornitore) {
        for (const f of pluraleConIo(t).slice(0, 4)) out.push(`persona sbagliata: chi pubblica parla in prima persona singolare, qui c'è il plurale («${f}»). Riscrivi con io, mio, verbi al singolare.`);
      }
      // Prova dal vivo del 09/12/2026: «Mentre sei seduta» con un target misto.
      if (brandData && !parlaDiDonne(target) && !parlaDiDonne(`${topic} ${tema}`)) {
        for (const f of femminileATu(t).slice(0, 4)) out.push(`genere sbagliato: il target non è solo di donne, ma qui chi legge è al femminile («${f}»). Riscrivi la frase senza genere («${E.senzaGenere[0]}») o al maschile.`);
      }
      // Revisione v7: professionista dello studio mandato fuori, servizio del
      // Kit chiamato errore.
      if (brandData && !fornitore) {
        for (const v of [...(conAltriNelloStudio ? professionistaDiFuori(t, kitTesto, serviziKit, chi) : []), ...serviziInCattivaLuce(t, kitTesto, serviziKit, chi)]) {
          out.push(`${v.perche} Frase: «${v.frase}».${v.proposta ? ` ${v.proposta}` : ""}`);
        }
      }
      for (const v of giaDetto(nuovoDi(c), ultimi)) out.push(`già detto: ${v.perche} ${v.proposta || "Cambia il tipo di apertura."}`);
      const copertina = c?.slides?.[0]?.hook || c?.slides?.[0]?.titolo;
      if (copertinaTroppoLunga(copertina)) out.push(`copertina troppo lunga («${copertina}»): massimo ${COPERTINA_MAX_CARATTERI} caratteri, se no il testo copre la foto.`);
      return out;
    };

    let meccanici = controlliMeccanici(parsed, fonti, paroleEvitare, metodo.sanitario);
    let giudizio: Giudizio | null = null;
    const giudica = async (c: any) => {
      const r = await callGeminiWithRetry({
        apiKey: GEMINI_API_KEY,
        model: MODELLO_GIUDICE,
        maxRetries: 2,
        scadenza,
        body: { contents: [{ role: "user", parts: [{ text: promptGiudice(daVotare(c), metodo, topic, datiBrand) }] }], generationConfig: { temperature: 0.2, responseMimeType: "application/json" } },
      });
      return r.ok ? leggiGiudizio(testoRisposta(r)) : null;
    };
    // L'avviso di servizio non è un contenuto del metodo: niente giudice.
    giudizio = avviso ? null : await giudica(parsed);

    // ── 3. Una riscrittura se qualcosa non va ──
    let riscritto = false;
    const problemi = [...meccanici, ...altriProblemi(parsed), ...(giudizio && !giudizio.promosso ? giudizio.problemi : [])];
    if (problemi.length > 0) {
      const modelli = Date.now() - inizio < RISCRITTURA_PRO_ENTRO_MS ? MODELLI_STESURA : MODELLI_STESURA.slice(1);
      const richiesta = `${userPrompt}

=== LA TUA PRIMA VERSIONE ===
${JSON.stringify(parsed)}

=== COSA NON VA (correggi tutto, tieni quello che funziona) ===
${problemi.map((p) => `- ${p}`).join("\n")}

Riscrivi il JSON completo, stessa struttura.`;
      for (const model of modelli) {
        // Se il tempo finisce si tiene la prima versione, già controllata.
        const res = await callGeminiWithRetry({ apiKey: GEMINI_API_KEY, model, maxRetries: 2, scadenza, body: corpoRichiesta(systemPrompt, richiesta, model, 0.7) });
        if (res.tempo) break;
        const j = res.ok ? leggiJson(testoRisposta(res)) : null;
        if (j && Array.isArray(j.slides) && j.slides.length > 0) {
          parsed = j;
          riscritto = true;
          meccanici = controlliMeccanici(parsed, fonti, paroleEvitare, metodo.sanitario);
          break;
        }
      }
    }

    // Forma delle slide: copertina, contenuti, chiusura, numeri in fila.
    if (!isSinglePost && Array.isArray(parsed.slides)) {
      const tot = parsed.slides.length;
      parsed.slides = parsed.slides.map((s: any, i: number) => ({
        ...s,
        numero: i + 1,
        tipo: i === 0 ? "cover" : i === tot - 1 ? "cta" : "content",
      }));
    }

    // Persona «io»: quello che resta al plurale nelle forme fisse
    // («Chiamaci», «il nostro studio») si porta al singolare qui.
    // Ogni correzione fatta qui si dice a chi pubblica (revisione v5: «quando
    // corregge lo dice sempre»).
    const correzioni: string[] = [];
    if (personaIo && !fornitore) {
      const prima = parsed;
      parsed = suOgniTesto(parsed, alSingolare);
      correzioni.push(...correzioniPersona(prima, parsed));
    }
    // Revisione v7: la parola della CTA si ricontrolla sul contenuto finito
    // («Commenta DIETA» su post che parlavano di carico).
    if (!avviso) {
      const parolaFinale = parolaCoerente(parola, parsed, paroleEvitare, !fisioDiSempre);
      if (parolaFinale !== parola) {
        ctaFinale = ctaDecisa({ parola: parolaFinale, persona, avviso, ctaKit: cta });
        correzioni.push(`CTA cambiata da «Commenta ${parola}» a «${ctaFinale.bottone}»: il contenuto finito parla d'altro.`);
      }
    }
    // Una sola CTA, la stessa nella slide finale e nella caption.
    parsed = unaSolaCta(parsed, ctaFinale, !avviso);

    // Revisione v5: quello che non deve uscire mai si sistema qui, dopo la
    // riscrittura, invece di sperare che il modello lo abbia corretto:
    // formule da venditore, copertina senza promesse né confronti (scritta
    // dal tema se il brief non ne ha una pulita), giorno della settimana e
    // date sull'immagine (avviso), frase del medico (farmaci e presidi).
    const rifinito = rifinisci(parsed, { sanitario: metodo.sanitario, avviso, tema, oggi, disciplina: chi.disciplina });
    parsed = rifinito.copia;
    correzioni.push(...rifinito.correzioni.filter((x) => !correzioni.includes(x)));

    // Revisione v7: quello che dopo la riscrittura manda ancora fuori il
    // professionista dello studio si porta dentro qui («Affidati a un
    // nutrizionista» → «Affidati al nutrizionista del nostro studio»).
    if (conAltriNelloStudio) {
      const fuori = professionistaDiFuori(testoDi(parsed), kitTesto, serviziKit, chi).map((v) => v.frase);
      const figure = figurePerRiscrivere(figureDelKit.map((x) => x.id));
      if (fuori.length > 0) {
        const fatti: Array<{ da: string; a: string }> = [];
        parsed = suOgniTesto(parsed, (t: string) => {
          const r = frasiAlloStudio(t, fuori, suffissoStudio, figure || undefined);
          fatti.push(...r.cambi);
          return r.testo;
        });
        for (const x of fatti) {
          const frase = `Ho corretto «${x.da}» in «${x.a}»: il professionista è fra i servizi ${delTuoLuogo}.`;
          if (!correzioni.includes(frase)) correzioni.push(frase);
        }
      }
    }

    // Hashtag dallo stesso filtro dei testi: «postura» fra le cose da non dire
    // rientrava come #postura (note revisione v4).
    const hashtag = hashtagSicuri(parsed.hashtag_suggeriti, { coseDaNonDire: paroleEvitare, sanitario: metodo.sanitario });
    // Revisione 16 (note v9): «#dolorecervicale sotto un post sul mal di
    // schiena». Via gli hashtag di una zona del corpo di cui il post non parla.
    const diZona = hashtagDellaZonaGiusta(hashtag.tenuti, `${topic} ${testoDi(parsed)}`);
    parsed.hashtag_suggeriti = diZona.tenuti;
    const hashtagVia = [...hashtag.tolti, ...diZona.tolti];
    if (typeof parsed.caption_instagram === "string" && hashtagVia.length > 0) {
      const via = new Set(hashtagVia.map((h) => h.replace(/^#+/, "").toLocaleLowerCase("it")));
      parsed.caption_instagram = parsed.caption_instagram.replace(/#([\p{L}\p{N}_]+)/gu, (m: string, h: string) => via.has(h.toLocaleLowerCase("it")) ? "" : m).replace(/[ \t]{2,}/g, " ");
    }

    // Semaforo: quello che resta dopo la riscrittura lo vede chi pubblica,
    // con le parole esatte e come dirlo.
    const testoFinale = testoDi(parsed);
    const avvisi = avvisiSemaforo(testoFinale, {
      sanitario: metodo.sanitario,
      coseDaNonDire: paroleEvitare,
      fonti: fontiKit,
      oggi,
      ultimi,
      nuovo: nuovoDi(parsed),
      // La richiesta: le sue date e i suoi numeri non sono «inventati»; coi
      // Fatti dello studio dice quali dati chiesti mancano (revisione v5).
      // Rev8: sta a parte dalle fonti, così i fatti si leggono sul testo finito.
      richiesta: richiestaIntera,
      fattiStudio,
      // Revisione 15: i messaggi parlano del luogo e della disciplina di chi pubblica.
      chi,
    });
    // Minacce per far prenotare: regola del modulo Post, il nucleo del
    // semaforo non la conosce (la pagina la mostra nella stessa riga).
    if (metodo.sanitario) {
      for (const v of minacceDaPrenotazione(testoFinale)) avvisi.push(`Promesse e promozioni: ${v.perche} «${v.frase}»${v.proposta ? ` → ${v.proposta}` : ""}`);
    }
    if (personaIo && !fornitore) {
      for (const f of pluraleConIo(testoFinale).slice(0, 3)) avvisi.push(`Persona: hai scelto «io» ma qui c'è il plurale «${f}» → riscrivila al singolare.`);
    }
    if (brandData && !parlaDiDonne(target) && !parlaDiDonne(`${topic} ${tema}`)) {
      for (const f of femminileATu(testoFinale).slice(0, 3)) avvisi.push(`Persona: chi legge è al femminile («${f}»), ma il target non è solo di donne → riscrivila senza genere o al maschile.`);
    }
    const notaHashtag = avvisoHashtagTolti(hashtag.tolti);
    if (notaHashtag) avvisi.push(notaHashtag);
    const notaZona = avvisoHashtagFuoriTema(diZona.tolti);
    if (notaZona) avvisi.push(notaZona);
    // Tema chiesto come offerta: il testo è la versione informativa, ma chi
    // pubblica lo deve sapere.
    if (metodo.sanitario && promozioniSanitarie(tema).length > 0) {
      avvisi.unshift("Questo è un messaggio promozionale: per un sanitario va verificato. Il testo è la versione informativa (cosa succede in visita, per chi è, come prenotare).");
    }

    const qualita = {
      modello: modelloUsato,
      avviso_di_servizio: avviso,
      cta: ctaFinale.bottone,
      riscritto,
      correzioni,
      voti: giudizio?.voti ?? null,
      problemi_prima_versione: problemi,
      problemi_rimasti: meccanici,
      secondi: Math.round((Date.now() - inizio) / 1000),
    };

    if (resolvedUserId) {
      const firstSlide = parsed.slides?.[0] || {};
      const isCarousel = (parsed.slides?.length || 0) > 1;
      await logGeneration({
        userId: resolvedUserId,
        brandId: brandData?.id || null,
        type: isCarousel ? "carousel" : "post",
        topic,
        title: parsed.titolo_carosello || firstSlide.titolo || topic.substring(0, 80),
        preview: {
          first_title: firstSlide.hook || firstSlide.titolo || firstSlide.title || "",
          first_text: (firstSlide.sottotitolo || firstSlide.testo || firstSlide.body || "").substring(0, 160),
          caption_preview: (parsed.caption_instagram || "").substring(0, 200),
          hashtags: parsed.hashtag_suggeriti || [],
          slides_count: parsed.slides?.length || 0,
          // Chiusura usata: serve al controllo «già detto» dei prossimi contenuti.
          cta: ctaFinale.bottone,
        },
        metadata: {
          postType: postType || "carosello",
          numSlides: slidesCount,
          professione: prof.id,
          professione_source: prof.source,
          pubblico,
          formato: parsed.brief?.formato || formato?.id || null,
          brief: parsed.brief || null,
          qualita,
        },
        status: "success",
      });
    }

    // Slide subito in produzione sul server, per ogni variante: continuano
    // anche se chi le ha chieste chiude la pagina.
    const copia = copiaCarosello(parsed, topic.trim().slice(0, 80), avvisi, correzioni);
    const carouselId = resolvedUserId && brandData && authHeader
      ? await avviaProduzione(authHeader, brandData, copia, Math.max(0, Math.floor(Number(variante) || 0)))
      : null;

    // Il post nei contenuti salvati e in Archivio, anche a pagina chiusa.
    const opzSalva = archivia && typeof archivia === "object" ? archivia as Record<string, unknown> : {};
    const contentId = archivia && db && resolvedUserId && brandData
      ? await salvaNeiContenuti(db, {
        user_id: resolvedUserId,
        brand_id: brandData.id,
        title: String(copia.titolo_carosello).slice(0, 200),
        content_text: testoDaArchiviare(copia),
        topic: tema.slice(0, 500),
        audience: typeof opzSalva.audience === "string" ? opzSalva.audience : "",
        platform: typeof opzSalva.platform === "string" && opzSalva.platform ? opzSalva.platform : "instagram",
        post_type: isSinglePost ? "post-singolo" : "carosello",
        tone: typeof opzSalva.tone === "string" ? opzSalva.tone : "",
        length: typeof opzSalva.length === "string" ? opzSalva.length : "",
        images: carouselId ? [{ carousel_id: carouselId }] : [],
      })
      : null;

    return new Response(JSON.stringify({
      ...parsed,
      qualita,
      da_rivedere: avvisi,
      // Le correzioni fatte dal server, una frase breve ciascuna.
      correzioni,
      content: parsed.caption_instagram || "",
      carouselId,
      contentId,
      // Per il «già detto» del semaforo nella pagina.
      ultimi,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-content error:", e);
    return new Response(
      JSON.stringify({ error: "Qualcosa non ha funzionato nella scrittura del post. Riprova tra poco." }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
