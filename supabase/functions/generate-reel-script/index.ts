import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logGeneration } from "../_shared/historyLogger.ts";
import { requireWithinRateLimit } from "../_shared/auth.ts";
import { controllaAccesso } from "../_shared/accesso.ts";
import { leggiArchivioPerReel } from "../_shared/leggiArchivio.ts";
import { callGeminiWithRetry } from "../_shared/gemini.ts";
import { MESSAGGIO_TEMPO_SCADUTO, msRestanti, scadenzaDa } from "../_shared/durata.ts";
import { HASHTAG_PROFESSIONE, delLuogo, nelMioLuogo, resolveProfession, soloDalBrand, type ResolvedProfession } from "../_shared/brand/profession.ts";
import { bloccoChiPubblica, delMovimento, figurePerRiscrivere, profiloDelTema, type ProfiloDelTema } from "../_shared/brand/specialisti.ts";
import { REGOLA_CLAIM, regolaCoseDelBrand } from "../_shared/brand/metodoCopy.ts";
import {
  FRASE_CAUTELA, alSingolare, avvisiSemaforo, datiChiestiNonNelKit, esteticaPropria, figureDentro, regolaAltraProfessione, regolaData, regolaFattiStudio, regolaSemaforo,
  regolaTono, regolaUltimiContenuti, temaDaConfermare, temaFuoriRegole, type ContenutoPrecedente,
  professionistaDiFuori, regolaCampoDelloStudio,
  avvisoRichiestaSoloDati, chiFaLaDiagnosi, diagnosiDaSoli, istruzioneDatiMancanti, nominaChiValuta, richiestaSoloDatiMancanti, senzaDiagnosiDaSoli,
} from "../_shared/brand/semaforo.ts";
import { delloStudio, frasiAlloStudio, regolaServiziDelloStudio } from "../_shared/brand/serviziDelloStudio.ts";
import {
  PAROLE_AL_SECONDO, SECONDI_GANCIO_MAX, avvisiDellaRichiesta, avvisoAltraProfessione, azionePerIlPaziente,
  captionCautelaSoloSeServe, captionConRimandoMedico, cautelaSoloSeServe, citazioniNelParlato, contaParole, contraddizioniCon,
  ctaSulCampoAltrui, doppioneDi, eSezione, elencoNicchia, erroreDettoSubito, frasiInsicure, gancioPerVariante, gestoDellAzione, hashtagDiNicchia, kitHashtagDelCentro,
  etichettaDellAzione, refusiDelTesto, senzaRefusi, temaDiVisitaOEsame,
  istruzioneRichiesta, numeroNonMantenuto, parlatoDelloScript, parolaDellaCta, parolePerDurata, paroleSezioni, pezziDelloScript, rimandoMedicoNelloScript, sistemaAngoli,
  tempiDaParole, temaChiedeFattiStudio, tipiGancio, vociPersona, type AngoloReel, type PezziScript,
  scriptConChiValuta, scriptSenzaDatiInventati,
  azioneDiceCosaFare, frasiGiaDette, RACCONTA_LA_STESSA_COSA, schermiCoerenti, schermiPieni, scriptConCosaFare, scriptSenzaNumeroPromesso, senzaDigiunoDiGiorni, soloAncheNelTitolo,
} from "../_shared/brand/copioneReel.ts";
import { angoliSenzaRipetizioni } from "../_shared/brand/lottoReel.ts";
import { chiusuraPer, scriptConChiusuraNuova } from "../_shared/brand/chiusuraReel.ts";
import { AVVISO_TELEFONO, arrivareSenzaFemminile, femminileATu, letturaGemini, parlaDiDonne, primaPersonaSingolare, regolaGenereDiChiAscolta, telefoniDetti, telefonoDalKit, vociAlVoi } from "../_shared/brand/parlato.ts";
import { pluraleConIo } from "../_shared/brand/postCaroselli.ts";
import { comeEraRotta, leggiJsonDelModello, oggettoConElenco, scriptUsabile } from "../_shared/brand/jsonModello.ts";
import { angoliNuovi, giaRaccontato, paragoneCorto, paragoniDi, paragoniGiaUsati, paragoniUsati, regolaReelGiaFatti, type ReelInArchivio } from "../_shared/brand/ripetizioniReel.ts";
import {
  PAROLE_DA_AGGIUNGERE_MAX, REGOLA_PAZIENTE, REGOLA_VERO, pazienteComeOperatore, richiestaRevisore, ritocchiLetti, schermiDelPaziente, scriptRitoccato, type DaCambiare,
} from "../_shared/brand/ritocchiReel.ts";

// Frase mostrata in testa ai risultati quando il Kit non ha nessun fatto dello
// studio (note revisione v4, 27/11/2026). Quando mancano solo alcuni dati
// chiesti (costo, parcheggio) lo dice la riga Fatti del semaforo, sotto lo
// script (revisione v5).
const AVVISO_FATTI = "Il tema chiede un fatto dello studio (durata della visita, prezzi, orari, come si prenota) che nel Brand Kit non c'è: compila «Fatti dello studio» nel Brand Kit. Nello script non ho messo numeri sullo studio.";

// Revisione v7: la finestra prima di generare su un tema di medicina estetica.
function messaggioFuoriRegole(tema: string, suo = false): string {
  // Revisione 15: a chi fa medicina estetica non si dice che è «fuori» dal suo lavoro.
  if (suo) return `«${tema.trim()}» è un tema di medicina estetica, che ha regole sue su quello che si può pubblicare: io non le controllo. Vuoi generarlo lo stesso? Se sì, prima di pubblicarlo rileggilo con le regole del tuo Ordine.`;
  return `«${tema.trim()}» è un tema di medicina estetica: le regole che conosco valgono per fisioterapia, osteopatia, nutrizione e riabilitazione, e la pubblicità della medicina estetica ne ha di sue. Vuoi generarlo lo stesso? Se sì, prima di pubblicarlo fallo rileggere a chi conosce quelle regole.`;
}

// Regole cliniche per i reel (test del 27/11/2026: «la colonna è come
// cuscinetti, l'ernia si sposta», autotest letti come diagnosi). Revisione v5
// (02/12/2026): la cautela va su ogni azione per il paziente, qualunque tono
// o tema (mancava nel reel Tecnico e in quello sull'anno nuovo); niente
// esperienza raccontata come fatto («Ogni settimana in studio vedo persone…»).
const REGOLE_CLINICHE = `=== SPIEGAZIONI E AUTOTEST (profilo sanitario) ===
- Niente metafore anatomiche sbagliate: la colonna non è una pila di «cuscinetti», l'ernia non «si sposta» né «scivola», le vertebre non «escono» e non «vanno fuori posto». Se l'immagine non è corretta, spiega senza immagine.
- L'autotest serve a notare un segnale, non a fare una diagnosi: mai «se senti X allora è Y», «allora non è l'orecchio», «allora è la cervicale». Di' che è un segnale da far guardare a un professionista. Le letture del test non si contraddicono fra loro.
- A chi ha vertigini, formicolii o dolore che scende nel braccio o nella gamba proponi solo gesti lenti e da seduto.
- Quando l'AZIONE propone un gesto col corpo, un esercizio o un autotest, o parla di un sintomo, con qualunque tono e su qualunque tema, finisce con: «${FRASE_CAUTELA}» La stessa frase va nella caption, dopo il gesto. Non va dopo un'azione che non tocca il corpo: annotare i pasti, guardarsi allo specchio, scrivere qualcosa, prenotare.
- Niente esperienza dello studio raccontata come fatto («ogni settimana in studio vedo…», «centinaia di pazienti», «in vent'anni di lavoro», «si presenta spesso nei pazienti che arrivano in studio», «molti dei pazienti che vedo…»): se non è nei Fatti dello studio non si scrive. Spiega il meccanismo, non quante volte lo vedi.`;

/**
 * Revisione 15: le righe su colonna, ernia e vertebre valgono per chi lavora
 * sul movimento (fisioterapista, osteopata, chiropratico, personal trainer, o
 * il centro quando sul tema parla uno di loro). Agli altri restano le regole
 * che valgono per tutti: niente diagnosi da un test, cautela, niente
 * esperienza raccontata come fatto.
 */
function regoleCliniche(movimento: boolean, delLuogoDiChi = "dello studio", inLuogo = "in studio", persone = "pazienti"): string {
  let sue = REGOLE_CLINICHE.replace("Niente esperienza dello studio raccontata", `Niente esperienza ${delLuogoDiChi} raccontata`);
  // Revisione 15: gli esempi parlano del luogo e delle persone di chi pubblica.
  if (inLuogo !== "in studio") sue = sue.split("in studio").join(inLuogo);
  if (persone === "clienti") sue = sue.split("pazienti").join("clienti");
  if (movimento) return sue;
  const r = sue.split("\n");
  return [
    "=== SPIEGAZIONI E SEGNALI (profilo sanitario) ===",
    "- Niente immagini o paragoni sbagliati su come funziona il corpo: se l'immagine non è corretta, spiega senza immagine.",
    "- Un segnale da notare serve a notare, non a fare una diagnosi: mai «se senti X allora è Y», «allora è sicuramente…». Di' che è un segnale da far guardare a un professionista.",
    r[4],
    r[5],
  ].join("\n");
}

function str(v: unknown, max = 300): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** L'angolo arrivato dal client, ripulito (o null). */
function angoloDalBody(v: unknown): AngoloReel | null {
  const [a] = sistemaAngoli([v], 1);
  return a || null;
}

/** I pezzi degli altri script del lotto, ripuliti. */
function pezziDalBody(v: unknown): PezziScript[] {
  return (Array.isArray(v) ? v : []).slice(0, 12).map((x) => ({
    gancio: str(x?.gancio, 200),
    azione: str(x?.azione),
    cta: str(x?.cta, 200),
    // Revisione v7: la tesi degli altri script, per non contraddirla.
    tesi: str(x?.tesi, 700),
    // Prova dal vivo dell'08/12: il loro «perché succede», da non usare.
    perche: str(x?.perche),
    // Prova delle dieci generazioni (10/12): il loro titolo, da non ripetere.
    titolo: str(x?.titolo, 200),
    // PR #61: il paragone del loro angolo, da non riprendere.
    paragone: str(x?.paragone, 160),
  })).filter((x) => x.gancio || x.azione || x.cta || x.tesi || x.titolo);
}

// La forma dello script, per la richiesta nuova dopo una risposta illeggibile.
const FORMA_SCRIPT = {
  type: "OBJECT",
  properties: {
    titolo_reel: { type: "STRING" },
    sezioni: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { nome: { type: "STRING" }, testo: { type: "STRING" }, testo_a_schermo: { type: "STRING" }, inquadratura: { type: "STRING" } },
        required: ["nome", "testo", "testo_a_schermo", "inquadratura"],
      },
    },
    caption_instagram: { type: "STRING" },
    hashtag_suggeriti: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["titolo_reel", "sezioni", "caption_instagram", "hashtag_suggeriti"],
};

// Archivio per brand: la colonna brand_id si prova una volta per istanza.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  // Durata massima (revisione v4, riga 1): sotto i 150 s del gateway.
  const scadenza = scadenzaDa();
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const json = (dati: unknown) => new Response(JSON.stringify(dati), {
    status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

  try {
    const body = await req.json().catch(() => ({}));
    const { topic, brandId, durata: durataChiesta, variante, totale } = body;
    // fase «angoli»: prima si scelgono N angoli diversi in una chiamata, poi
    // ogni script si scrive sul suo (come i post multipli).
    const faseAngoli = body?.fase === "angoli";
    const angolo = faseAngoli ? null : angoloDalBody(body?.angolo);
    const altri = pezziDalBody(body?.altri);
    const confermaTema = body?.confermaTema === true;
    // Durata a scelta (30, 45 o 60 secondi). Le parole si contano a 2,5 al
    // secondo e i tempi delle sezioni si calcolano dopo, dalle parole
    // (note del reparto social, 18/11/2026: i tempi scritti dal modello non
    // corrispondevano alle parole).
    const durata = [30, 45, 60].includes(Number(durataChiesta)) ? Number(durataChiesta) : 45;
    const P = parolePerDurata(durata);
    const quanti = Math.max(1, Math.min(10, Number(totale) || 1));

    if (!topic || typeof topic !== "string" || topic.trim().length < 2) {
      return json({ error: "Scrivi di cosa vuoi parlare nel reel (almeno due lettere)." });
    }

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) {
      console.error("generate-reel-script: GEMINI_API_KEY mancante");
      return json({ error: "Il servizio di scrittura non è configurato: avvisa l'assistenza." });
    }

    // Load brand kit
    let brandContext = "";
    let isPlural = false;
    let personaIo = false;
    // 09/12/2026: per il femminile a chi ascolta (undefined = brand non letto).
    let targetPazienti: string | undefined;
    let coseDaNonDire: string[] = [];
    let tonoVoce: unknown = "";
    let fattiStudio = "";
    let testoKit = "";
    let kitHashtag: string[] = [];
    let serviziKit: string[] = [];
    let citta = "";
    let ultimi: ContenutoPrecedente[] = [];
    // Gli ultimi 40 reel, con quello che raccontano e i loro paragoni.
    let reelFatti: ReelInArchivio[] = [];
    let prof: ResolvedProfession = resolveProfession(null, topic);
    // Revisione 15: esempi, campo e luogo di chi pubblica; per un centro sono
    // quelli dello specialista che parla su questo tema.
    let pt: ProfiloDelTema = profiloDelTema(prof, { tema: topic });
    let resolvedUserId: string | null = null;
    let resolvedBrandId: string | null = null;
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

          const accesso = await controllaAccesso(supabase, user.id);
          if (!accesso.ok) {
            return new Response(JSON.stringify({ error: accesso.error, motivo: accesso.motivo }), {
              status: accesso.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }

          // Limite: 25 chiamate al minuto. Un lotto da 10 ne fa fino a 24
          // (1 per gli angoli, 10 script, fino a 9 riscritture dei doppioni e il
          // secondo giro, che l'app ferma a CHIAMATE_PER_LOTTO).
          const rl = await requireWithinRateLimit(supabase, user.id, "generate-reel-script", 25, 60);
          if (!rl.ok) {
            return new Response(JSON.stringify({ error: rl.error }), {
              status: 429,
              headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": String(rl.retryAfter ?? 60) },
            });
          }

          let brandQuery = supabase.from("brands").select("*").eq("user_id", user.id);
          if (brandId) brandQuery = brandQuery.eq("id", brandId);
          const { data: brand } = await brandQuery.limit(1).maybeSingle();
          if (brand) {
            resolvedBrandId = brand.id;
            prof = resolveProfession(brand, topic);
            isPlural = brand.persona_scrittura === "noi";
            personaIo = brand.persona_scrittura === "io";
            targetPazienti = typeof brand.target_pazienti === "string" ? brand.target_pazienti : "";
            citta = typeof brand.citta === "string" ? brand.citta.trim() : "";
            // La CTA del Kit NON entra più: chiudeva un reel sul mal di testa
            // con «Hai vertigini? Scopri il nostro trattamento…» (18/11/2026).
            // La CTA si scrive sul tema del video.
            coseDaNonDire = (brand.parole_da_evitare || []).filter(Boolean);
            tonoVoce = brand.tono_voce;
            // fatti_studio sta in una migrazione che può non essere ancora
            // applicata: si legge da select("*") e manca = vuoto.
            fattiStudio = typeof brand.fatti_studio === "string" ? brand.fatti_studio.trim() : "";
            const lista = (v: unknown): string[] => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string" && x.trim().length > 0);
            serviziKit = lista(brand.servizi);
            pt = profiloDelTema(prof, { tema: topic, servizi: serviziKit });
            const Ek = pt.esempi;
            const luogoK = prof.profile.luogo;
            const ilLuogoK = luogoK === "palestra" ? "la palestra" : luogoK === "centro" ? "il centro" : "lo studio";
            // Revisione 15: senza professione nel Kit non si scrive «Fisioterapista» da nessuna parte.
            const nota = prof.source !== "default";
            kitHashtag = [...(nota ? [prof.label, prof.profile.settore] : []), ...serviziKit, ...lista(brand.categorie), ...lista(brand.temi_chiave)];
            testoKit = [brand.nome_business, ...kitHashtag, brand.target_pazienti, brand.descrizione, brand.mission, brand.identita_core, fattiStudio]
              .filter((x) => typeof x === "string" && x.trim()).join("\n");
            const frasiPazienti = (Array.isArray(brand.frasi_pazienti) ? brand.frasi_pazienti : []).filter(Boolean);
            const convinzione = typeof brand.convinzione_da_ribaltare === "string" ? brand.convinzione_da_ribaltare.trim() : "";
            brandContext = `
DATI DEL PROFESSIONISTA:
Nome/${luogoK === "centro" ? "Centro" : luogoK === "palestra" ? "Palestra" : "Studio"}: ${brand.nome_business || (luogoK === "centro" ? "Centro" : luogoK === "palestra" ? "Palestra" : "Studio")}
Professione: ${nota ? prof.label : "non indicata nel Brand Kit"}
Specializzazione: ${(brand.categorie || []).join(", ") || (nota ? prof.profile.settore : "non indicata")}
Servizi principali: ${(brand.servizi || []).join(", ")}
Target: ${brand.target_pazienti || "pubblico generale"}
Come parla ${ilLuogoK}: ${isPlural ? `al PLURALE (noi valutiamo, ${nelMioLuogo(prof.profile, true)}, scrivici)` : `al SINGOLARE (io valuto, ${nelMioLuogo(prof.profile, false)}, scrivimi)`}
${frasiPazienti.length > 0 ? `Frasi testuali dei pazienti, per sapere come parlano: ${frasiPazienti.map((f: string) => `«${f}»`).join(" · ")}
Usale SOLO nel GANCIO, riformulate come le diresti tu alla persona (es. «${Ek.frasePaziente}» → «${Ek.gancioDaFrase}»). Mai tra virgolette, mai incollate dentro una frase tua.` : ""}
${convinzione ? `Convinzione del settore da ribaltare quando il tema lo permette: «${convinzione}»` : ""}

REGOLA DI PERSONA (revisione v7): la persona del Kit vale SOLO per chi parla, cioè ${ilLuogoK} (${isPlural ? `«noi valutiamo», «${nelMioLuogo(prof.profile, true)}», «scrivici», «ti rispondiamo»` : `«io valuto», «${nelMioLuogo(prof.profile, false)}», «scrivimi», «ti rispondo»`}). Chi ascolta è SEMPRE una persona sola, «tu»: «ti svegli», «prova», «puoi prenotare», «scrivi», mai «vi svegliate», «provate», «potete», «scrivete».
${regolaGenereDiChiAscolta(brand.target_pazienti, Ek.senzaGenere)}
La specializzazione e i servizi dicono CHI parla, non DI COSA si parla: il video resta sul tema chiesto e non devia verso la nicchia ${delLuogo(prof.profile)}.`;
          }

          // Rev8 (note v6): «Già detto» guarda tutto l'archivio del brand,
          // post, storie, reel e copioni dei Video virali, non solo i reel.
          // I reel vengono prima: titoli e ganci simili contano nello stesso
          // formato, le contraddizioni fra tutti.
          const archivio = await leggiArchivioPerReel(supabase, { userId: user.id, brandId: resolvedBrandId });
          ultimi = archivio.ultimi;
          reelFatti = archivio.reel;
        }
      } catch (e) { console.error("Brand load error:", e); }
    }

    const sanitario = prof.id !== "altro";
    // Chi pubblica, per il semaforo e le finestre, lo decide solo il Brand Kit.
    const chi = profiloDelTema(soloDalBrand(prof), { tema: topic, servizi: serviziKit }).chi;
    const E = pt.esempi;
    const movimento = delMovimento(prof, { tema: topic, servizi: serviziKit });
    const luogo = prof.profile.luogo;
    const inLuogo = luogo === "centro" ? "nel centro" : luogo === "palestra" ? "in palestra" : "in studio";
    const ilLuogo = luogo === "palestra" ? "la palestra" : luogo === "centro" ? "il centro" : "lo studio";
    const delTuoLuogo = luogo === "palestra" ? "della tua palestra" : `del tuo ${luogo}`;
    // Per il fisioterapista (scelto o letto dal Kit) le frasi restano quelle di
    // sempre, parola per parola (revisione della PR #54).
    const fisioDiSempre = chi.professione === "fisioterapista" && chi.indicata !== false;
    const campoMio = fisioDiSempre ? "movimento, postura, abitudini" : (chi.campo || "movimento, postura, abitudini");
    // Revisione 16 (note v9): su una visita o un esame la casella AZIONE non
    // propone un gesto da fare a casa. Per il fisioterapista di sempre non cambia.
    const visitaEsame = !fisioDiSempre && temaDiVisitaOEsame(topic);
    const nomeAzione = visitaEsame ? etichettaDellAzione(topic) : "";
    const tipi = tipiGancio(E, isPlural);
    const gancio = (angolo && tipi.find((t) => t.id === angolo.tipo_gancio)) || gancioPerVariante(variante, tipi);
    if (!testoKit) testoKit = [prof.label, prof.profile.settore].join("\n");
    if (kitHashtag.length === 0 && prof.source !== "default") kitHashtag = [prof.label, prof.profile.settore];

    // Pertinenza (revisione v5): un tema che non c'entra con professione e
    // servizi del Kit («la ricetta della carbonara») o che è il lavoro di
    // un'altra professione sanitaria («la dieta giusta per dimagrire dopo le
    // feste», farmaci, psicologia) si genera solo dopo la conferma. Il codice
    // resta TEMA_FUORI_MESTIERE per le pagine già aperte; `motivo` dice quale.
    const domanda = temaDaConfermare(topic, testoKit, serviziKit, chi);
    // Revisione v7 (08/12/2026): fili biostimolanti e peeling uscivano senza
    // nessuna finestra (il Kit dello studio ha la medicina estetica fra i
    // servizi, quindi non è «un'altra professione»). Un tema fuori dalle
    // regole che il semaforo conosce chiede conferma come gli altri.
    const fuoriRegole = sanitario && temaFuoriRegole(topic, chi, serviziKit).length > 0;
    // Revisione 15: per il medico estetico ogni tema è «di medicina estetica».
    // La finestra a ogni script non serve: resta l'avviso in testa e la riga del
    // semaforo. Al centro che ha la medicina estetica fra i servizi la finestra
    // resta, con parole sue.
    const esteticaSua = esteticaPropria(chi, serviziKit);
    if (!confermaTema && !angolo && domanda) {
      return json({ codice: "TEMA_FUORI_MESTIERE", motivo: domanda.motivo, messaggio: domanda.messaggio });
    }
    if (!confermaTema && !angolo && fuoriRegole && prof.id !== "medico_estetico") {
      return json({ codice: "TEMA_FUORI_MESTIERE", motivo: "fuori_regole", messaggio: messaggioFuoriRegole(topic, esteticaSua) });
    }
    // Tema di un'altra professione confermato: si resta sul proprio campo.
    const regolaAltra = regolaAltraProfessione(topic, testoKit, serviziKit, chi);
    const altraProfessione = regolaAltra.length > 0;
    // Revisione v7 (come nei post): il nutrizionista fra i servizi del Kit è
    // «il nutrizionista del nostro studio», e un servizio del Kit non è mai
    // l'errore da ribaltare. Il nutrizionista che scrive per sé non rimanda a
    // sé stesso (regolaCampoDelloStudio salta con la sua professione).
    const regolaStudio = sanitario ? regolaCampoDelloStudio(topic, testoKit, serviziKit, chi) : "";
    const regolaServizi = sanitario ? regolaServiziDelloStudio(serviziKit, { luogo, movimento }) : "";
    // Revisione 15: le figure che il Kit ha dentro (nel centro tutti gli
    // specialisti): servono a riportare «rivolgiti a un cardiologo» al
    // cardiologo del centro.
    const figureDelKit = sanitario ? figureDentro(testoKit, serviziKit, chi) : [];
    const conAltriNelloStudio = regolaStudio.length > 0 || figureDelKit.length > 0;
    const suffissoStudio = delloStudio(prof.profile.luogo, !isPlural);

    // Avvisi in testa: richiesta riscritta (promozione, regalo, promessa di
    // guarigione o di sedute), tema di un'altra professione, Kit senza fatti
    // dello studio quando il tema li chiede.
    const avvisi: string[] = [...avvisiDellaRichiesta(topic, sanitario)];
    if (altraProfessione) avvisi.push(avvisoAltraProfessione(topic, testoKit, serviziKit, chi));
    if (fuoriRegole) avvisi.push(esteticaSua
      ? "Tema di medicina estetica: ha regole sue su quello che si può pubblicare, e io non le controllo. Prima di pubblicare rileggi lo script con le regole del tuo Ordine."
      : "Tema di medicina estetica: le mie regole non lo coprono. Prima di pubblicare, fai rileggere lo script a chi conosce le regole della pubblicità in medicina estetica.");
    // Costo, parcheggio, orari… chiesti e non nei Fatti li dice la riga Fatti
    // del semaforo sotto lo script; qui solo quello che quella riga non copre.
    if (temaChiedeFattiStudio(topic) && !fattiStudio && datiChiestiNonNelKit(topic, fattiStudio).length === 0) avvisi.push(AVVISO_FATTI);
    // Prova delle dieci generazioni (10/12/2026): «Dove si parcheggia quando
    // vieni in studio» col Kit senza parcheggio. Il parcheggio si inventava in
    // 9 script su 10: ora non si scrive, il reel dice cosa sapere prima di
    // venire, e le frasi inventate che restano si tolgono dopo.
    const datiMancanti = datiChiestiNonNelKit(topic, fattiStudio);
    const soloDatiMancanti = richiestaSoloDatiMancanti(topic, fattiStudio);
    if (soloDatiMancanti.length) avvisi.push(avvisoRichiestaSoloDati(soloDatiMancanti));
    const doveArrivi = luogo === "centro" ? "al centro" : luogo === "palestra" ? "in palestra" : "in studio";
    // Con un tema fatto solo del dato che manca il modello ne parlava
    // comunque, con altre parole («la via è larga e offre posti liberi»): al
    // modello va il tema riscritto.
    const temaPerIlModello = soloDatiMancanti.length ? `Cosa sapere prima di venire ${doveArrivi}` : topic;
    // «Come riconoscere un melanoma da soli»: chi fa la diagnosi sul tema.
    const diagnosiChiesta = sanitario && diagnosiDaSoli(topic).length > 0;
    const chiValuta = chiFaLaDiagnosi(topic);
    // Revisione 16 (note v9, tassativo 3): gli hashtag si scelgono
    // dall'argomento. Per un centro le voci del Kit buone come hashtag sono
    // solo quelle dello specialista del tema (mai #fisioterapia sotto la
    // cardiologia), e quello con la professione ha la radice scritta a mano
    // (#poliambulatoriomodena, non #poliambulatoriocentromedicomodena).
    const centro = prof.id === "poliambulatorio";
    const kitTag = centro ? kitHashtagDelCentro(kitHashtag.slice(2), topic, serviziKit) : kitHashtag;
    const radiceProfessione = prof.source !== "default" ? HASHTAG_PROFESSIONE[prof.id] : undefined;
    const nicchia = elencoNicchia(kitTag, topic).slice(0, 15);
    const oggi = new Date();

    const regoleComuni = [
      bloccoChiPubblica(prof, { tema: topic, servizi: serviziKit, io: !isPlural }),
      sanitario ? REGOLA_CLAIM : "",
      sanitario ? regolaSemaforo(chi) : "",
      sanitario ? regoleCliniche(movimento, delLuogo(prof.profile), inLuogo, prof.profile.clientePlurale) : "",
      // Prova dal vivo del 16/12/2026, PR #61: cause inventate, paragoni
      // impossibili e il paziente trattato come chi fa l'esame.
      sanitario ? REGOLA_VERO : "",
      visitaEsame ? REGOLA_PAZIENTE : "",
      regolaAltra,
      regolaStudio,
      regolaServizi,
      regolaCoseDelBrand(coseDaNonDire),
      regolaTono(tonoVoce, Number(variante) || undefined, E),
      regolaFattiStudio(fattiStudio),
      // Prova dal vivo del 16/12/2026: con la frase intera il modello la copiava.
      regolaUltimiContenuti(ultimi, 12, { soloParolaCta: true }),
      regolaReelGiaFatti(reelFatti, topic),
      regolaData(oggi),
    ].filter(Boolean).join("\n\n");
    // Promozione, regalo o promessa nella richiesta: cosa non riscrivere.
    const istruzionePromozione = istruzioneRichiesta(topic, sanitario) + istruzioneDatiMancanti(topic, fattiStudio, inLuogo);

    // ── Fase 1 del lotto: N angoli diversi in una sola chiamata ──
    if (faseAngoli) {
      const n = Math.max(2, Math.min(10, Number(totale) || 2));
      const tipiLotto = Array.from({ length: n }, (_, i) => tipi[i % tipi.length]);
      // Se l'Archivio ha già dei reel, qualche angolo in più: quelli che
      // raccontano la stessa cosa di un reel fatto si scartano qui, senza
      // un'altra richiesta. Niente «Lista», che vuole il suo elenco.
      const semplici = tipi.filter((t) => t.id !== "lista");
      const diRiserva = reelFatti.length > 0 ? Math.min(4, Math.ceil(n * 0.6)) : 0;
      for (let i = 0; i < diRiserva; i++) tipiLotto.push(semplici[i % semplici.length]);
      const sys = `Sei il content strategist di ${prof.profile.labelPlural} per i reel (metodo Short Form Academy). Proponi angoli DIVERSI sullo stesso tema: ognuno diventerà un reel a sé, registrato dalla stessa persona, e nessuno deve sembrare la copia di un altro.
${brandContext}

${regoleComuni}

Rispondi SOLO con JSON valido.`;
      const usr = `TEMA: "${temaPerIlModello.trim()}"${istruzionePromozione}
Proponi ESATTAMENTE ${tipiLotto.length} angoli. Per ognuno:
- "tipo_gancio": quello indicato sotto, nell'ordine;
- "titolo": l'angolo in una riga, che diventa il titolo del reel: DIVERSO per ogni angolo (mai due titoli che dicono la stessa cosa, come «Come si svolge l'esame» due volte);
- "idea": la cosa che la persona non sa, in una frase (una causa, un errore, un segnale, un falso mito, un momento della giornata, un'abitudine: ogni angolo una cosa DIVERSA). Prima di rispondere rileggi le idee: se due angoli parlano della stessa cosa con parole diverse${visitaEsame ? " (due volte il gel, due volte lo stare fermi, due volte le regolazioni dell'apparecchio, due volte i passaggi dell'esame)" : ""}, cambia il secondo;
- "perche": perché succede, il meccanismo che il reel spiega, in una frase semplice; un perché DIVERSO per ogni angolo, anche quando l'angolo è un errore, un segnale o un'abitudine (se un angolo spiega con ${E.perche}, nessun altro usa questa spiegazione);
- "immagine": facoltativa, un paragone con una cosa di tutti i giorni che spiega il «perche», in poche parole (es. «${E.immagine}»): solo se regge davvero, cioè la scena è possibile e ogni suo pezzo corrisponde a una cosa vera; DIVERSO per ogni angolo. Se non ne trovi uno così, "";
- "gancio": la prima frase detta, al massimo ${Math.round(SECONDI_GANCIO_MAX * PAROLE_AL_SECONDO)} parole, con chi è il video e il suo problema; niente numeri di cose («due abitudini», «tre passaggi»): il reel ne spiega una sola. Solo per «lista» il gancio può dire quante cose sono (due o tre), e «elenco» le scrive tutte;
- "elenco": solo per «lista», le cose promesse dal gancio, una per una, in poche parole concrete (tante quante ne dice il gancio); altrimenti [];
- "errore": solo per «negativo», l'errore concreto in parole semplici (${visitaEsame ? "un errore del paziente: come arriva, cosa non dice, cosa non chiede; mai di chi fa l'esame" : `es. «${E.erroreConcreto}»`}), che il reel dirà subito; altrimenti "";
- "azione": ${visitaEsame ? "UNA cosa da sapere prima di venire, DIVERSA per ogni angolo (come si svolge, cosa portare, cosa chiedere quando prenoti; i referti o i farmaci da portare in UN angolo solo): mai un esercizio, un gesto col corpo, una respirazione o un autotest, mai «non serve» per una cosa che il medico può chiedere durante l'esame" : movimento ? "UN gesto concreto e sicuro da provare da soli, DIVERSO per ogni angolo (mai due volte lo stesso test o lo stesso movimento)" : `UNA cosa concreta e sicura da provare da soli (${E.azioneSicura}), DIVERSA per ogni angolo (mai due volte la stessa)`};
- "parola_cta": la parola da scrivere nei commenti, in maiuscolo, legata a QUESTO angolo e DIVERSA per ogni angolo (${movimento ? "non tutte la stessa zona del corpo" : "non tutte la stessa parola"}).
Gli angoli sono diversi ma NON si contraddicono: se un angolo dice che una cosa non c'entra (${E.nonCause}), nessun altro la mette fra le cause, e viceversa.

Tipi di gancio, nell'ordine:
${tipiLotto.map((t, i) => `${i + 1}. ${t.id} (${t.nome}): ${t.istruzione}`).join("\n")}

Rispondi con {"angoli":[{"tipo_gancio":"…","titolo":"…","idea":"…","perche":"…","immagine":"","gancio":"…","errore":"…","elenco":[],"azione":"…","parola_cta":"…"}]}`;
      const r = await callGeminiWithRetry({
        apiKey: GEMINI_API_KEY,
        maxRetries: 2,
        // Gli angoli sono il primo passo: al massimo 40 s, poi si va avanti senza.
        tempoMassimoMs: 40_000,
        scadenza,
        body: {
          system_instruction: { parts: [{ text: sys }] },
          contents: [{ role: "user", parts: [{ text: usr }] }],
          generationConfig: { temperature: 0.95, responseMimeType: "application/json" },
        },
      });
      let angoli: AngoloReel[] = [];
      // Revisione v7: tutte le parti della risposta, non solo la prima.
      const lettura = r.ok ? letturaGemini(r.data) : null;
      const letti = lettura ? oggettoConElenco(lettura.testo, "angoli") : null;
      if (letti?.oggetto) {
        const scelti = angoliNuovi(letti.oggetto.angoli, n, reelFatti, { tema: topic });
        angoli = sistemaAngoli(scelti.angoli, n);
        if (letti.riparazioni.length) console.warn("generate-reel-script: angoli riparati", comeEraRotta(letti));
        if (scelti.ripetuti > 0) console.log("generate-reel-script: angoli già raccontati in un reel", { ripetuti: scelti.ripetuti, chiesti: tipiLotto.length });
      } else if (lettura && letti) console.warn("generate-reel-script: angoli non letti", { motivo: lettura.motivo, blocco: lettura.blocco, lunghezza: lettura.testo.length, ...comeEraRotta(letti) });
      // Tema di un'altra professione: niente parola della CTA come DIETA.
      if (altraProfessione) angoli = angoli.map((a) => (ctaSulCampoAltrui(a.parola_cta) ? { ...a, parola_cta: "" } : a));
      // Prova degli 80 script (16/12/2026): una parola vuota la sceglieva ogni
      // script da sé, e due scrivevano la stessa.
      else angoli = angoliSenzaRipetizioni(angoli, { visita: visitaEsame });
      // Gli angoli mancanti li sceglie ogni script da sé (tipo di gancio a rotazione).
      return json({ angoli, avvisi });
    }

    const B = paroleSezioni(P.obiettivo);
    // Prova dal vivo del 16/12/2026, PR #60: «Trovi il numero sullo schermo» in
    // 2 script di un centro che nel Brand Kit il telefono non l'ha scritto.
    const haTelefono = !!telefonoDalKit(testoKit);
    // Il lotto chiede di rifare lo script perché racconta la stessa cosa di un
    // altro: con lo stesso angolo tornerebbe uguale, quindi l'angolo si lascia.
    const stessaCosa = (Array.isArray(body?.motivi) ? body.motivi : []).filter((m: unknown): m is string => typeof m === "string" && m.startsWith(RACCONTA_LA_STESSA_COSA)).map((m: string) => m.slice(0, 200));
    const systemPrompt = `Scrivi script per video brevi (Reels/TikTok) col metodo Short Form Academy: ogni frase deve tenere lo spettatore fino alla successiva, e il copione deve poter essere DETTO AD ALTA VOCE da un professionista sanitario davanti al telefono.

PARLATO NATURALE:
- Scrivi come si PARLA, non come si titola. Frasi intorno alle 8-12 parole, legate tra loro: una conversazione con UNA persona («tu»), non slogan staccati.
- Chi ascolta è sempre UNA persona: «tu» («ti svegli», «prova», «puoi prenotare», «scrivi»), MAI «voi» («vi svegliate», «provate», «potete», «scrivete»), qualunque sia la persona ${delLuogo(prof.profile)}.
- VIETATO il ritmo a stacchi di 3-4 parole. Esempio SBAGLIATO: "${E.parlato[isPlural ? 1 : 0]}" Esempio GIUSTO: "${E.parlato[isPlural ? 3 : 2]}"
- Livello prima media, zero gergo non spiegato, mai linguaggio aziendale.
- Chi parla è sicuro di quello che dice: VIETATE le frasi di permesso o di comprensione come «Forse ci dici», «Magari senti», «Magari ti capita», «Noi capiamo bene», «Sappiamo quanto sia», «Non preoccuparti». Si dice la cosa e basta.
- Niente frasi tra virgolette nel parlato: le parole dei pazienti, riformulate, stanno solo nel GANCIO.
- Mai un numero di telefono nel parlato, né in cifre né in lettere: ${haTelefono ? "si dice «trovi il numero sullo schermo» e il numero va nel TESTO A SCHERMO di quella sezione" : "nel Brand Kit il telefono non c'è, quindi niente «trovi il numero sullo schermo»: si dice «chiedi quando prenoti»"}.
- Scrivi con parole tue: non copiare frasi dal sito o dal Brand Kit.

LUNGHEZZA (si misura, non si stima):
- Si parla a ${PAROLE_AL_SECONDO} parole al secondo: ${durata} secondi sono ${P.obiettivo} PAROLE TOTALI (tra ${P.min} e ${P.max}). Sotto ${P.min} il video dura meno di quanto chiesto: non accorciare.
- Parole per sezione, circa: GANCIO ${B.gancio} (non di più: il contenuto vero parte entro il quinto secondo), RISPOSTA ${B.risposta}, SPIEGAZIONE ${B.spiegazione}, AZIONE ${B.azione}, CTA ${B.cta}. Conta le parole prima di rispondere.

STRUTTURA (5 sezioni, in quest'ordine):
1. GANCIO: per chi è il video e il suo problema, nella prima frase. Mai annunciare cosa dirai dopo («Oggi ti spiego…», «Resta fino alla fine»): la risposta arriva subito. Se il gancio promette un numero di cose («due abitudini», «tre errori»), lo script le dice tutte, una per una; meglio un gancio su una cosa sola.
2. RISPOSTA: la cosa che la persona non sa, detta subito, in una o due frasi. Niente domande di fila senza informazione.
3. SPIEGAZIONE: il meccanismo in parole semplici (${E.meccanismo}). È il meccanismo che convince. Un paragone aiuta solo se regge (es. «${E.immagine}»): ${angolo ? (angolo.immagine ? "usa quello indicato per questo script, qui sotto nella richiesta" : "per questo script non ce n'è uno, quindi spiega cosa succede con parole concrete e senza «è come»") : "se non ne hai uno vero in ogni suo pezzo, spiega cosa succede con parole concrete"}.
${visitaEsame ? `4. AZIONE (in questo script la casella si chiama «${nomeAzione}»): il tema è una visita o un esame, quindi NIENTE esercizi, gesti col corpo, respirazioni o autotest da fare a casa. Di' in una o due frasi ${angolo ? "la cosa da sapere dell'angolo di questo script (in «Azione da far provare» qui sotto): i referti o l'elenco dei farmaci solo se l'angolo parla di questo (gli altri script del lotto hanno ognuno la sua cosa)" : "come si svolge e cosa portare (i referti e gli esami già fatti, l'elenco dei farmaci che prendi)"}, usando solo i Fatti del Kit e quello che vale per ogni visita. Durata, costi, digiuno, farmaci da sospendere e ogni altra preparazione si dicono solo se sono nei Fatti del Kit: altrimenti di' di chiederli in segreteria quando si prenota. Niente frase di cautela, e dopo l'elenco dei farmaci da portare niente «Se te l'ha indicato il medico…». Mai dire che non serve una cosa che il medico può chiedere durante l'esame (trattenere il respiro, cambiare posizione, stare fermi). Mai inventare cose ${delLuogo(prof.profile)} (un'app, una bacheca, strumenti speciali, il referto pronto subito) che i Fatti del Kit non dicono.` : `4. AZIONE: UNA cosa concreta che la persona può fare o provare da sola, oggi o domattina, con quando e come (es. «${E.azione}»). Deve essere sicura per chiunque: ${E.azioneSicura}, mai un esercizio rischioso o una cura. Non vale «${E.azioneVaga}»: serve ${movimento ? "un gesto da fare" : "una cosa da fare"}.${sanitario ? ` Se l'azione è un gesto col corpo, un esercizio o un autotest, o nomina un sintomo, chiudila, con qualunque tono, con: «${FRASE_CAUTELA}». Se è annotare, osservare, scrivere o prenotare, niente frase di cautela.` : ""}`}
5. CTA: una sola, sul TEMA del video, con una parola chiave da scrivere nei commenti legata al tema, come ${E.parolaCta} (parti dalla chiusura indicata per questo script, qui sotto nella richiesta). Niente link, niente «contattaci ora», niente servizi ${delLuogo(prof.profile)} che c'entrano con un altro tema.${altraProfessione ? ` Il tema è di un'altra professione: la parola chiave è sul TUO lavoro (${campoMio}), ${fisioDiSempre ? "mai DIETA, FARMACI o simili" : "mai una parola del campo di un altro (DIETA, FARMACI e simili, se non sono il tuo lavoro)"}, e niente invito a iniziare un percorso ${inLuogo} per quella parte.` : ""}

TESTO A SCHERMO: la maggior parte guarda senza audio. Per ogni sezione scrivi il testo in sovrimpressione: massimo 7 parole, dice la stessa cosa del parlato (il gancio a schermo deve fermare anche senza audio).

INQUADRATURA: per ogni sezione cosa si vede (${E.inquadratura}). Senza secondi: i tempi li calcola l'app dalle parole.

HASHTAG: 5-8, come nei post: sul TEMA del video (${movimento ? "zona, sintomo, gesto di cui parla" : "l'argomento, il problema o l'abitudine di cui parla"})${citta ? ` e sulla città ${delLuogo(prof.profile)} (${citta})` : ""}. Puoi partire da questo elenco: ${nicchia.join(", ") || (prof.source !== "default" ? prof.label : "le parole del tema")}. Al massimo due sulla professione o sui servizi ${delLuogo(prof.profile)}, e solo se c'entrano col tema${fuoriRegole && !esteticaSua ? "; su questo tema NESSUN hashtag della professione (niente #fisioterapia, #osteopatia, #medicinadellosport)" : ""}. Mai parole prese dal titolo, mai generici come «salute», «benessere», «trattamento», «dolori», «terapia» o «manuale».

RILETTURA: prima di rispondere rileggi ogni frase come un correttore. Nessuna parola storpiata, niente «del eco» o «dell ecografia» al posto di «dell'eco» e «dell'ecografia», niente «gia» al posto di «già», niente «visita dermatologa» al posto di «visita dermatologica», nessuna parola o verbo ripetuto nella stessa frase («non sfrutta… ma sfrutta»), nessuna frase detta due volte.
${brandContext}

${regoleComuni}

Rispondi SOLO con JSON valido.`;

    // Prova dal vivo del 16/12/2026: ogni script parte da una chiusura diversa,
    // che gli ultimi contenuti del brand non hanno usato.
    const opzChiusura = { variante: Number(variante) || 0, ultime: ultimi.map((u) => u.cta), altre: altri.map((a) => a.cta), io: !isPlural, visita: visitaEsame };
    const primaNonCausa = E.nonCause.split(",")[0].trim();
    const userPrompt = `TEMA DEL REEL: "${temaPerIlModello.trim()}"${istruzionePromozione}
Resta su QUESTO tema dall'inizio alla fine, anche se ${ilLuogo} si occupa di altro.
DURATA: ${durata} secondi = ${P.obiettivo} parole in tutto (tra ${P.min} e ${P.max}).
TIPO DI GANCIO: ${gancio.nome}, cioè ${gancio.istruzione}.${angolo ? `
ANGOLO DI QUESTO SCRIPT (già scelto perché sia diverso dagli altri del lotto: seguilo):${angolo.titolo ? `
- Titolo del reel: parti da «${angolo.titolo}» (diverso dai titoli degli altri script)` : ""}
${stessaCosa.length ? `- La versione di prima ${stessaCosa.join(" e ")}: cambia ARGOMENTO, non parole. Scegli un'altra cosa vera sul tema che nessuno degli altri script dice, e cambia titolo, gancio e spiegazione di conseguenza
` : ""}- Idea${stessaCosa.length ? " di partenza, da cambiare" : ""}: ${angolo.idea || angolo.titolo}
- Perché succede (la SPIEGAZIONE racconta questo meccanismo, con parole tue, e non quello degli altri script): ${angolo.perche || "scegline uno diverso da quelli degli altri script del lotto"}${angolo.immagine ? `
- Paragone da usare nella SPIEGAZIONE, una volta sola: ${angolo.immagine}` : ""}
- Gancio da cui partire: «${angolo.gancio}» (puoi limarlo, non cambiarne l'idea)${angolo.errore ? `
- L'errore da DIRE entro la frase dopo il gancio, con parole concrete: ${angolo.errore}` : ""}
${angolo.elenco?.length ? `- Le cose che il gancio promette: dille TUTTE nella RISPOSTA o nella SPIEGAZIONE, numerate a voce (la prima…, la seconda…): ${angolo.elenco.map((x, i) => `${i + 1}) ${x}`).join("; ")}
` : ""}- Azione da far provare: ${angolo.azione}
- Parola della CTA: ${(altraProfessione && ctaSulCampoAltrui(angolo.parola_cta) ? "" : angolo.parola_cta) || "scegline una legata a questo angolo"}` : quanti > 1 ? `
Questo è lo script ${Number(variante) + 1} di ${quanti}: gli altri usano altri tipi di gancio. Scegli anche un angolo tuo sul tema (una causa, un errore, un segnale, un falso mito), non il più ovvio.` : ""}${altri.length ? `
GLI ALTRI SCRIPT DI QUESTO LOTTO usano già questi pezzi: NON riusarli, né uguali né simili (titolo, gancio, azione, parola della CTA e perché succede devono essere diversi: la SPIEGAZIONE di questo script non racconta il meccanismo di un altro, nemmeno con altre parole):
${altri.map((a) => `- ${a.titolo ? `titolo «${a.titolo}» · ` : ""}gancio «${a.gancio}» · azione «${gestoDellAzione(a.azione) || a.azione}» · parola della chiusura «${parolaDellaCta(a.cta) || a.cta}»${a.perche ? ` · perché «${a.perche}»` : ""}${[a.paragone || "", ...paragoniDi(a.tesi)].filter(Boolean).slice(0, 2).map((p) => ` · paragone «${paragoneCorto(p)}»`).join("")}`).join("\n")}${altri.some((a) => a.tesi) ? `
E dicono queste cose: lo script è diverso ma NON le contraddice (se un altro mette ${primaNonCausa} fra le cause, questo non dice che ${primaNonCausa} non c'entra, e viceversa):
${altri.filter((a) => a.tesi).map((a) => `- «${a.tesi}»`).join("\n")}` : ""}` : ""}

CHIUSURA DI QUESTO SCRIPT: parti da «${chiusuraPer("PAROLA", opzChiusura)}», con la tua parola al posto di PAROLA. Puoi limarla sul tema; la stessa frase va dopo 👉 nella didascalia.

Rispondi con questo JSON (i valori sono esempi della forma, non da copiare):
{
  "titolo_reel": "Titolo breve del reel",
  "sezioni": [
    { "nome": "GANCIO", "testo": "parlato", "testo_a_schermo": "max 7 parole", "inquadratura": "Primo piano, guarda in camera" },
    { "nome": "RISPOSTA", "testo": "parlato", "testo_a_schermo": "max 7 parole", "inquadratura": "..." },
    { "nome": "SPIEGAZIONE", "testo": "parlato", "testo_a_schermo": "max 7 parole", "inquadratura": "..." },
    { "nome": "AZIONE", "testo": "parlato", "testo_a_schermo": "max 7 parole", "inquadratura": "${movimento ? "mostra il gesto" : "mostra la cosa da fare"}" },
    { "nome": "CTA", "testo": "parlato", "testo_a_schermo": "Scrivi PAROLA nei commenti", "inquadratura": "Primo piano, tono caldo" }
  ],
  "caption_instagram": "Gancio\\n\\nParagrafo breve\\n\\nL'azione da provare (con la frase di cautela solo se è un gesto col corpo o parla di un sintomo)\\n\\n👉 la stessa CTA (niente hashtag qui)",
  "hashtag_suggeriti": ["5-8 hashtag in minuscolo dall'elenco della nicchia, attaccati senza maiuscole"]
}`;

    // Revisione v7 (08/12/2026): «al primo tentativo lo script non è arrivato e
    // la pagina non ha detto niente». Nei log dell'8/12 le richieste sulla
    // prima visita tornavano in 4 s con «Lo script è arrivato incompleto»:
    // si leggeva solo la prima parte della risposta e il motivo dello stop
    // (RECITATION, SAFETY, MAX_TOKENS) non finiva da nessuna parte. Ora si
    // leggono tutte le parti, il JSON si cerca anche dentro una frase, il
    // motivo va nei log e una risposta che non si legge si chiede fino a due
    // volte ancora, chiedendo parole proprie (il tema copiava il sito).
    // Prova dal vivo del 16/12/2026, PR #61: 12 risposte su 51 non si leggevano,
    // tutte intere (STOP, 1851-2683 lettere): un errore di scrittura nel JSON.
    // Ora il testo si ripara (jsonModello.ts), si tiene solo se lo script c'è
    // tutto, e nei log resta che cosa era rotto e dove.
    const leggi = (r: any, dove: string): any => {
      if (!r?.ok) return null;
      const l = letturaGemini(r.data);
      const j = oggettoConElenco(l.testo, "sezioni");
      if (scriptUsabile(j)) {
        if (j.riparazioni.length) console.warn("generate-reel-script: risposta riparata", { dove, ...comeEraRotta(j) });
        return j.oggetto;
      }
      console.warn("generate-reel-script: risposta non letta", { dove, motivo: l.motivo, blocco: l.blocco, lunghezza: l.testo.length, ...comeEraRotta(j) });
      return null;
    };
    const ANTI_COPIA = "Scrivi con parole tue: non copiare frasi del sito o del Brand Kit (indirizzo, telefono, descrizioni).";
    // `forma`: con lo schema è il servizio a scrivere parentesi e virgolette al
    // posto giusto. Solo sulla prima richiesta nuova: se lo schema non fosse
    // accettato (400), la seconda va come prima.
    const chiedi = (testoUtente: string, temperatura: number, maxRetries?: number, forma = false) => callGeminiWithRetry({
      apiKey: GEMINI_API_KEY,
      ...(maxRetries !== undefined ? { maxRetries } : {}),
      scadenza,
      body: {
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: testoUtente }] }],
        generationConfig: { temperature: temperatura, responseMimeType: "application/json", ...(forma ? { responseSchema: FORMA_SCRIPT } : {}) },
      },
    });

    const geminiResult = await chiedi(userPrompt, body?.rifai ? 1 : 0.85);

    if (!geminiResult.ok) {
      console.error("generate-reel-script: Gemini", geminiResult.status);
      const userMsg = geminiResult.tempo
        ? MESSAGGIO_TEMPO_SCADUTO
        : geminiResult.status === 503
        ? "Il servizio di scrittura è sovraccarico in questo momento. Riprova tra 30 secondi."
        : geminiResult.status === 429
        ? "Il servizio di scrittura ha ricevuto troppe richieste. Riprova tra qualche minuto."
        : "Il servizio di scrittura non ha risposto. Riprova tra poco.";
      return json({ error: userMsg });
    }

    let parsed: any = leggi(geminiResult, "prima risposta");
    for (let prova = 1; !parsed && prova <= 2; prova++) {
      const ancora = await chiedi(`${userPrompt}\n\n${ANTI_COPIA}`, prova === 1 ? 0.7 : 1, 1, prova === 1);
      if (!ancora.ok && ancora.tempo) break;
      parsed = leggi(ancora, `nuova richiesta ${prova}`);
    }
    if (!parsed) {
      return json({ error: "Lo script è arrivato incompleto e non sono riuscito a leggerlo. Riprova: di solito al secondo tentativo esce." });
    }

    // Controlli su quello che il modello non sa misurare da solo: il semaforo
    // (promesse, promozioni, fatti non nel Kit, cautele, date, già detto),
    // frasi insicure, citazioni incollate, parole rispetto alla durata,
    // gancio troppo lungo, AZIONE mancante, errore non detto, doppioni del
    // lotto. Una sola riscrittura con tutti i problemi insieme; quello che
    // resta lo vede chi registra.
    const sezioniDi = (p: any): any[] => (Array.isArray(p?.sezioni) ? p.sezioni : []);
    const parlato = (p: any) => sezioniDi(p).map((x: any) => String(x?.testo || "")).join(" ");
    const testoScript = (p: any) => [parlato(p), p?.caption_instagram, p?.titolo_reel]
      .filter((x) => typeof x === "string").join("\n");

    // Revisione v7: il testo che si registra si sistema PRIMA dei controlli,
    // così semaforo e controlli leggono lo script vero. A chi ascolta si dà
    // del «tu» (lo script sulla prima visita diceva «Ci trovate»), lo studio
    // parla come dice il Kit, «scrivite» diventa «scrivete», il numero di
    // telefono passa dal parlato al testo a schermo, la cautela resta solo
    // dopo un gesto col corpo o un sintomo (non dopo «bevi un bicchiere
    // d'acqua»), rimando al medico su farmaci e presidi, CTA al singolare
    // con la persona «io».
    let numeroSpostato = "";
    const finalizza = (p: any): any => {
      const pulite = sezioniDi(p).map((x: any) => ({
        nome: String(x?.nome || "").toUpperCase().trim() || "CONTENUTO",
        testo: String(x?.testo || "").trim(),
        testo_a_schermo: String(x?.testo_a_schermo || "").trim(),
        inquadratura: String(x?.inquadratura || "").trim(),
      }));
      const detto = parlatoDelloScript({
        sezioni: pulite,
        caption: String(p?.caption_instagram || "").split("\\n").join("\n").trim(),
        titolo: String(p?.titolo_reel || ""),
      }, { plurale: isPlural, kit: testoKit });
      if (detto.numero) numeroSpostato = detto.numero;
      // Revisione 16 (note v9): i refusi sicuri si correggono prima di mostrare
      // lo script («del eco» → «dell'eco», «visita dermatologa» → «visita dermatologica»).
      // Prova dal vivo del 16/12/2026: «digiuno nei giorni precedenti»,
      // «arrivare preparata» a un target di uomini e donne.
      const perTutti = targetPazienti !== undefined && !parlaDiDonne(targetPazienti) && !parlaDiDonne(topic);
      const corretto = (t: string) => {
        const pulito = sanitario ? senzaDigiunoDiGiorni(senzaRefusi(t), topic) : senzaRefusi(t);
        return perTutti ? arrivareSenzaFemminile(pulito) : pulito;
      };
      let sezioni = detto.sezioni.map((x) => ({ ...x, testo: corretto(x.testo), testo_a_schermo: corretto(x.testo_a_schermo) }));
      if (sanitario) sezioni = rimandoMedicoNelloScript(cautelaSoloSeServe(sezioni));
      const conAzione = sezioni.some((x) => eSezione(x.nome, "AZIONE") && azionePerIlPaziente(x.testo));
      if (!isPlural) {
        sezioni = sezioni.map((x) => eSezione(x.nome, "CTA")
          ? { ...x, testo: alSingolare(x.testo), testo_a_schermo: alSingolare(x.testo_a_schermo) }
          : x);
      }
      let caption = corretto(detto.caption);
      if (!isPlural) {
        const paragrafi = caption.split(/\n\s*\n/);
        paragrafi[paragrafi.length - 1] = alSingolare(paragrafi[paragrafi.length - 1]);
        caption = paragrafi.join("\n\n");
      }
      if (sanitario) caption = captionConRimandoMedico(captionCautelaSoloSeServe(caption, { conAzione }));
      // Prova del 10/12/2026: «Come riconoscere un melanoma da soli» restava
      // nel titolo 10 volte su 10.
      // Prova degli 80 script (16/12/2026): «Le due fasi principali dell ecografia».
      const titolo = corretto(String(detto.titolo || p?.titolo_reel || ""));
      return { ...p, titolo_reel: sanitario ? senzaDiagnosiDaSoli(titolo) : titolo, sezioni, caption_instagram: caption };
    };
    parsed = finalizza(parsed);

    // I numeri dell'AZIONE (es. «per un minuto») sono dosi del gesto, non fatti
    // sullo studio: si passano a parte (`dosi`). Prova degli 80 script
    // (16/12/2026): prima l'AZIONE stava fra le fonti, e quello che lo script si
    // era inventato lì passava per «scritto nel Kit». Rev8 (note v6): la
    // richiesta non sta più fra le fonti, ma a parte, così parcheggio,
    // indirizzo e frasi «in studio…» si confrontano col Kit sul testo finito
    // (un parcheggio inventato passava perché il tema lo nominava).
    // `completo` aggiunge i dati chiesti che i Fatti dello studio non hanno
    // (costo, parcheggio): vanno detti a chi registra, non fatti correggere al
    // modello, che li inventerebbe.
    // Revisione 16: `daRiscrivere` lascia fuori la riga «Tema da medico», che
    // nessuna riscrittura può togliere (se no ogni script di un centro su un
    // tema da medico faceva due giri di correzione a vuoto).
    const semaforoDi = (p: any, completo = false, daRiscrivere = false) => {
      const pezzi = pezziDelloScript(sezioniDi(p));
      return avvisiSemaforo(testoScript(p), {
        sanitario,
        coseDaNonDire,
        fonti: testoKit,
        dosi: pezzi.azione,
        oggi,
        ultimi,
        nuovo: { titolo: p?.titolo_reel, gancio: pezzi.gancio, cta: pezzi.cta, formato: "reel" as const },
        richiesta: topic,
        // Revisione v7: i servizi del Kit per le voci «professionista di
        // fuori» e «servizio chiamato errore» (vanno anche nella correzione).
        servizi: serviziKit,
        // Revisione 15: i messaggi parlano del luogo e della disciplina di chi pubblica.
        chi,
        ...(completo ? { fattiStudio } : {}),
      }, daRiscrivere ? ["tema_medico"] : []);
    };
    const ctaAltrui = (p: any) => (altraProfessione ? ctaSulCampoAltrui(pezziDelloScript(sezioniDi(p)).cta) : "");
    // Revisione v7: le tesi degli altri script del lotto, per non smentirle.
    const tesiAltri = altri.map((a) => ({ testo: [a.gancio, a.tesi].filter(Boolean).join(" ") }));
    const secondiDi = (p: any) => tempiDaParole(sezioniDi(p).map((x: any) => String(x?.testo || ""))).secondi;
    const raccontatoGia = (p: Record<string, unknown>): ReelInArchivio | undefined => {
      const x = pezziDelloScript(sezioniDi(p), p?.titolo_reel);
      return giaRaccontato({ titolo: x.titolo, racconto: `${x.gancio} ${x.tesi}` }, reelFatti, { tema: topic, massimo: 1 })[0];
    };
    const problemi = (p: any) => {
      const fuori = semaforoDi(p, false, true);
      for (const f of frasiInsicure(parlato(p))) fuori.push(`frase che fa sembrare insicuro chi parla: «${f}»`);
      const parole = contaParole(parlato(p));
      const secondi = secondiDi(p);
      const correggi: string[] = [];
      // Quello che si sistema cambiando una frase o aggiungendone una: lo fa il
      // revisore qui sotto, senza riscrivere lo script.
      const ritocchi: DaCambiare[] = [];
      const daRitoccare = (frase: string, perche: string) => {
        correggi.push(`la frase «${frase}» va cambiata: ${perche}`);
        ritocchi.push({ frase, perche });
      };
      const fraseCon = (pezzo: string) => (parlato(p).match(/[^.!?\n]+[.!?]*/gu) || []).map((f: string) => f.trim()).find((f: string) => f.includes(pezzo)) || pezzo;
      // Revisione v7: la durata resta entro il 10% di quella scelta (nel lotto
      // da 45 secondi uno usciva da 50).
      const lungo = parole > P.max || secondi > durata * 1.1;
      const corto = parole < P.min || secondi < durata * 0.9;
      if (lungo) correggi.push(`lo script ha ${parole} parole, ${secondi} secondi detti invece di ${durata}: accorcialo a circa ${P.obiettivo} parole (tra ${P.min} e ${P.max}) togliendo frasi, non il senso`);
      // PR #61: «allungalo a circa 112 parole» non bastava (9 script su 25 fra
      // 36 e 40 secondi): si dice dove mancano.
      const mancano = corto ? P.obiettivo - parole : 0;
      const sezioniCorte = corto ? ([["RISPOSTA", B.risposta], ["SPIEGAZIONE", B.spiegazione], ["AZIONE", B.azione]] as [string, number][])
        .map(([nome, quante]) => ({ nome, quante, ha: contaParole(sezioniDi(p).find((x) => eSezione(x?.nome, nome))?.testo) }))
        .filter((x) => x.quante - x.ha >= 4).map((x) => `${x.nome} ne ha ${x.ha}, portala a ${x.quante}`) : [];
      if (corto) correggi.push(`lo script ha solo ${parole} parole, ${secondi} secondi detti invece di ${durata}: aggiungi ${mancano} parole per arrivare a circa ${P.obiettivo} (tra ${P.min} e ${P.max})${sezioniCorte.length ? `. ${sezioniCorte.join("; ")}` : ""}, con un pezzo in più del meccanismo e dettagli concreti, senza ripetere`);
      const g = sezioniDi(p)[0];
      const paroleGancio = contaParole(g?.testo);
      if (paroleGancio > Math.round(SECONDI_GANCIO_MAX * PAROLE_AL_SECONDO) + 2) correggi.push(`il GANCIO ha ${paroleGancio} parole: deve starne al massimo ${Math.round(SECONDI_GANCIO_MAX * PAROLE_AL_SECONDO)}`);
      if (!sezioniDi(p).some((x: any) => eSezione(x?.nome, "AZIONE") && contaParole(x?.testo) >= 8)) correggi.push(visitaEsame ? "manca la sezione AZIONE: come si svolge la visita o l'esame e cosa portare" : "manca la sezione AZIONE: una cosa concreta che la persona può provare da sola");
      if (visitaEsame && sezioniDi(p).some((x: any) => eSezione(x?.nome, "AZIONE") && azionePerIlPaziente(String(x?.testo || "")))) correggi.push("la sezione AZIONE propone un gesto o un esercizio, ma il tema è una visita o un esame: di' come si svolge e cosa portare, senza niente da fare col corpo");
      // Prova delle 10 generazioni: «Due abitudini serali…» con una sola abitudine.
      const promesso = numeroNonMantenuto(sezioniDi(p), p?.titolo_reel);
      if (promesso) correggi.push(`il gancio o il titolo promette «${promesso}» ma lo script non le dice: ${angolo?.elenco?.length ? `dille tutte, una per una (${angolo.elenco.join("; ")})` : "dille tutte, una per una, oppure riscrivi gancio e titolo su una cosa sola"}`);
      // Prova dal vivo del 16/12/2026: «Il cardiologo esamina la tua storia clinica…».
      if (visitaEsame && sezioniDi(p).some((x: any) => eSezione(x?.nome, "AZIONE") && !azioneDiceCosaFare(x?.testo))) correggi.push(`la sezione AZIONE racconta cosa fa il medico ma non dice a chi ascolta cosa fare: aggiungi una cosa concreta da fare prima della visita${angolo?.azione ? ` («${angolo.azione}»)` : ""}`);
      if (angolo?.errore && !erroreDettoSubito(sezioniDi(p), angolo.errore)) correggi.push(`il gancio annuncia un errore ma non lo dice: scrivi l'errore («${angolo.errore}») entro la frase dopo il gancio`);
      for (const c of citazioniNelParlato(sezioniDi(p))) correggi.push(`togli la frase tra virgolette «${c.frase}» dalla sezione ${c.sezione}: le parole dei pazienti stanno solo nel GANCIO, riformulate, senza virgolette`);
      const pezziMiei = pezziDelloScript(sezioniDi(p), p?.titolo_reel);
      for (const d of doppioneDi(pezziMiei, altri)) {
        const paragone = d.startsWith("usa lo stesso paragone") ? paragoniDi(pezziMiei.tesi).find((x) => d.includes(paragoneCorto(x))) : "";
        if (paragone) { daRitoccare(fraseCon(paragone), `${d}: un altro paragone che regge, oppure nessuno`); continue; }
        correggi.push(d.startsWith(RACCONTA_LA_STESSA_COSA) ? `${d}: cambia argomento, non parole` : `${d}, già usato da un altro script del lotto: cambialo seguendo l'angolo di questo script`);
      }
      // PR #61: le stesse cose di un reel già in Archivio, anche con altre parole.
      const gia = raccontatoGia(p);
      if (gia) correggi.push(`racconta la stessa cosa del reel «${gia.titolo}» ${gia.quando}: cambia argomento, non parole. Scegli un'altra cosa vera sul tema, e cambia titolo, gancio e spiegazione di conseguenza`);
      for (const x of paragoniGiaUsati(parlato(p), reelFatti).slice(0, 2)) daRitoccare(fraseCon(x.paragone), `il paragone «${paragoneCorto(x.paragone)}» c'è già ${x.dove}: un altro che regge, oppure nessuno`);
      if (visitaEsame) for (const f of pazienteComeOperatore(parlato(p)).slice(0, 3)) daRitoccare(f, "parla a chi ascolta come se facesse lui l'esame: il soggetto è il medico, chi ascolta è il paziente");
      // Prova dal vivo del 16/12/2026, PR #60: la stessa spiegazione in 4 visite su 5.
      for (const x of frasiGiaDette(sezioniDi(p), ultimi).slice(0, 3)) daRitoccare(x.frase, `c'è già quasi uguale nel reel «${x.titolo}»: di' un'altra cosa vera sul tema, non la stessa con altre parole`);
      // Prova del 10/12/2026: sul melanoma, 5 script su 10 senza il dermatologo.
      if (diagnosiChiesta && !nominaChiValuta(parlato(p), chiValuta)) correggi.push(`lo script non dice chi fa la diagnosi: aggiungi una frase col soggetto, per esempio «Solo ${chiValuta} può dirti cos'è: se noti uno di questi segnali, prenota una visita»`);
      // Revisione 16 (note v9): frasi dette due volte e lo stesso verbo ripetuto.
      for (const r of refusiDelTesto(parlato(p)).filter((v) => !v.sostituzione).slice(0, 3)) correggi.push(`${r.perche.replace(/\.$/, "")}${r.frase ? ` nella frase «${r.frase}»` : ""}: ${r.proposta}`);
      for (const c of contraddizioniCon(parlato(p), tesiAltri)) correggi.push(`lo script ${c}: non smentire gli altri script del lotto, scegli un'altra causa o un altro errore`);
      // Revisione v7: quello che la pulizia non ha potuto sistemare da sola.
      const voi = vociAlVoi(parlato(p));
      if (voi.length) correggi.push(`a chi ascolta dai del «voi» (${voi.slice(0, 4).map((v) => `«${v}»`).join(", ")}): dai sempre del «tu» a una persona sola`);
      const io = isPlural ? primaPersonaSingolare(parlato(p)) : [];
      // Prova delle 10 generazioni (08/12/2026): con la persona «io» un reel
      // diceva «Ti spiego come lavoriamo». Lo stesso controllo dei post.
      const noi = personaIo ? pluraleConIo(parlato(p)) : [];
      if (noi.length) correggi.push(`hai scelto la persona «io», ma qui c'è il plurale ${noi.slice(0, 3).map((v) => `«${v}»`).join(", ")}: riscrivi con io, mio, verbi al singolare (a chi ascolta sempre «tu»)`);
      // Prova dal vivo del 09/12/2026: «Quando ti svegli bloccata» con un target misto.
      const fem = targetPazienti !== undefined && !parlaDiDonne(targetPazienti) && !parlaDiDonne(topic) ? femminileATu(parlato(p)) : [];
      if (fem.length) correggi.push(`a chi ascolta parli al femminile (${fem.slice(0, 4).map((v) => `«${v}»`).join(", ")}), ma il target non è solo di donne: scrivi frasi senza genere («${E.senzaGenere[0]}») o al maschile`);
      if (io.length) correggi.push(`${ilLuogo} parla al plurale nel Brand Kit, ma qui dice ${io.slice(0, 4).map((v) => `«${v}»`).join(", ")}: usa «noi» (valutiamo, ${nelMioLuogo(prof.profile, true)}, scrivici), a chi ascolta sempre «tu»`);
      if (telefoniDetti(parlato(p)).length) correggi.push(`togli il numero di telefono dal parlato: ${haTelefono ? "di' «trovi il numero sullo schermo» e metti il numero nel testo a schermo" : "di' «chiedi quando prenoti»"}`);
      const w = ctaAltrui(p);
      if (w) correggi.push(`la CTA usa «${w}», che è il lavoro di un'altra professione: chiudi con una parola chiave sul tuo lavoro (${campoMio}), senza invito ${inLuogo} per quella parte`);
      const pochePiu = mancano > 0 && mancano <= PAROLE_DA_AGGIUNGERE_MAX;
      const grossi = correggi.length - ritocchi.length - (pochePiu ? 1 : 0) - (gia ? 1 : 0);
      return { fuori, correggi, durataFuori: lungo || corto, ritocchi, mancano, parole, grossi, gia: !!gia };
    };
    // Revisione v7: fino a due giri di correzione (prima uno). Una
    // riscrittura si tiene se non peggiora il semaforo e non aggiunge
    // problemi; a parità, se rimette la durata nel 10%.
    let esito = problemi(parsed);
    // PR #61: si riscrive tutto solo per quello che non si sistema cambiando una
    // frase. Un reel che racconta la stessa cosa di uno in Archivio ha un giro
    // solo: se il tema chiede proprio quella, un secondo non la cambia.
    for (let giro = 1; giro <= 2 && esito.fuori.length + esito.grossi + (giro === 1 && esito.gia ? 1 : 0) > 0; giro++) {
      // Se il tempo finisce si tiene la versione che c'è.
      const riscrittura = await chiedi(`${userPrompt}

Hai già scritto questo script:
${JSON.stringify({ titolo_reel: parsed.titolo_reel, sezioni: parsed.sezioni, caption_instagram: parsed.caption_instagram, hashtag_suggeriti: parsed.hashtag_suggeriti })}

Riscrivilo, stesso JSON, stesso angolo, correggendo SOLO questo:
${[...esito.correggi, ...esito.fuori.map((a) => `sistema: ${a}`)].map((a) => `- ${a}`).join("\n")}`, 0.6, 2);
      if (!riscrittura.ok && riscrittura.tempo) break;
      const grezzo = leggi(riscrittura, `correzione ${giro}`);
      if (!grezzo) continue;
      const secondo = finalizza(grezzo);
      const esito2 = problemi(secondo);
      const meglio = esito2.fuori.length <= esito.fuori.length && (
        esito2.correggi.length < esito.correggi.length ||
        (esito2.correggi.length <= esito.correggi.length + 1 && !(esito2.durataFuori && !esito.durataFuori))
      );
      if (meglio) { parsed = secondo; esito = esito2; }
      else console.log("generate-reel-script: riscrittura scartata", { giro, prima: esito.correggi.length, dopo: esito2.correggi.length, semaforo: [esito.fuori.length, esito2.fuori.length] });
    }

    // Il revisore: rilegge lo script e cambia solo le frasi sbagliate (cause
    // inventate, paragoni che non reggono, il paziente trattato come il
    // medico), quelle già dette in un altro reel, e aggiunge le parole che
    // mancano. Se non risponde o peggiora qualcosa, resta lo script di prima.
    if ((sanitario || esito.ritocchi.length > 0 || esito.mancano > 0) && msRestanti(scadenza) > 25_000) {
      const r = await callGeminiWithRetry({
        apiKey: GEMINI_API_KEY,
        maxRetries: 1,
        tempoMassimoMs: 30_000,
        scadenza,
        body: {
          system_instruction: { parts: [{ text: `${brandContext}\n\n${regoleComuni}` }] },
          contents: [{
            role: "user",
            parts: [{
              text: richiestaRevisore({
                tema: temaPerIlModello,
                sezioni: sezioniDi(parsed),
                caption: String(parsed.caption_instagram || ""),
                daCambiare: esito.ritocchi,
                mancano: esito.mancano,
                visita: visitaEsame,
                paragoni: [...new Set([...altri.map((a) => a.paragone || ""), ...paragoniUsati(reelFatti, 8)])].filter(Boolean),
              }),
            }],
          }],
          generationConfig: { temperature: 0.4, responseMimeType: "application/json" },
        },
      });
      const lettura = r.ok ? leggiJsonDelModello(letturaGemini(r.data).testo) : null;
      if (lettura?.riparazioni.length) console.warn("generate-reel-script: revisore riparato", { riparazioni: lettura.riparazioni, punto: lettura.punto });
      const letti = ritocchiLetti(lettura?.valore);
      const prove = [letti, ...(letti.aggiungi && letti.cambia.length ? [{ cambia: letti.cambia, aggiungi: null }, { cambia: [], aggiungi: letti.aggiungi }] : [])];
      for (const prova of prove) {
        const nuovo = scriptRitoccato({ sezioni: sezioniDi(parsed), caption: String(parsed.caption_instagram || "") }, prova, { parole: esito.mancano > 0 ? Math.max(0, P.max - esito.parole) : 0 });
        if (nuovo.cambiate.length === 0 && !nuovo.aggiunta) break;
        const dopo = finalizza({ ...parsed, sezioni: nuovo.sezioni, caption_instagram: nuovo.caption });
        const esito2 = problemi(dopo);
        if (esito2.fuori.length > esito.fuori.length || esito2.correggi.length > esito.correggi.length || (esito2.durataFuori && !esito.durataFuori)) continue;
        console.log("generate-reel-script: ritocchi", { cambiate: nuovo.cambiate.map((c) => c.difetto), parole: [esito.parole, esito2.parole] });
        parsed = dopo;
        esito = esito2;
        break;
      }
    }

    // Prova delle dieci generazioni (10/12/2026): quello che i due giri di
    // correzione non hanno sistemato si sistema qui. Sul melanoma, la frase
    // col soggetto («solo il dermatologo può dirti cos'è»); sul parcheggio
    // che il Kit non ha, le frasi inventate escono e resta «chiedi le
    // indicazioni quando prenoti».
    if (sanitario && (diagnosiChiesta || diagnosiDaSoli(testoScript(parsed)).length > 0)) {
      parsed.sezioni = scriptConChiValuta(sezioniDi(parsed), chiValuta);
    }
    const datiDaTogliere = datiMancanti.filter((d) => d === "parcheggio" || d === "indirizzo");
    if (datiDaTogliere.length) {
      const pulito = scriptSenzaDatiInventati(
        { sezioni: sezioniDi(parsed), caption: String(parsed.caption_instagram || ""), titolo: String(parsed.titolo_reel || "") },
        datiDaTogliere, testoKit, `Prima di venire ${doveArrivi}: cosa sapere`,
      );
      if (pulito.tolte) {
        parsed.sezioni = pulito.sezioni;
        parsed.caption_instagram = pulito.caption;
        parsed.titolo_reel = pulito.titolo;
        console.log("generate-reel-script: tolte le frasi su dati che il Kit non ha", { dati: datiDaTogliere });
      }
    }

    // Prova dal vivo del 16/12/2026: quello che i giri di correzione hanno
    // lasciato si sistema qui. Un numero di cose promesso e mai detto esce dal
    // gancio e dal titolo, un'AZIONE che non dice cosa fare prende la sua
    // indicazione, la chiusura già usata cambia frase, e nessuna sezione resta
    // senza testo a schermo.
    const senzaNumero = scriptSenzaNumeroPromesso({ sezioni: sezioniDi(parsed), caption: String(parsed.caption_instagram || ""), titolo: String(parsed.titolo_reel || "") });
    if (senzaNumero.tolto) {
      console.log("generate-reel-script: numero promesso e non detto", { tolto: senzaNumero.tolto });
      parsed.sezioni = senzaNumero.sezioni;
      parsed.caption_instagram = senzaNumero.caption;
      parsed.titolo_reel = senzaNumero.titolo;
    }
    if (visitaEsame) parsed.sezioni = scriptConCosaFare(sezioniDi(parsed));
    const conChiusura = scriptConChiusuraNuova({ sezioni: sezioniDi(parsed), caption: String(parsed.caption_instagram || "") }, opzChiusura);
    if (conChiusura.cambiata) {
      parsed.sezioni = conChiusura.sezioni;
      parsed.caption_instagram = conChiusura.caption;
    }
    // PR #60: «Il gel non serve a…» nel titolo, «non serve solo a…» detto.
    const conSolo = soloAncheNelTitolo(schermiCoerenti(sezioniDi(parsed)), String(parsed.titolo_reel || ""));
    parsed.titolo_reel = conSolo.titolo;
    parsed.sezioni = schermiPieni(visitaEsame ? schermiDelPaziente(conSolo.sezioni) : conSolo.sezioni, parsed.titolo_reel);

    // Revisione v7 (come nei post): quello che dopo la correzione manda
    // ancora fuori il professionista dello studio si porta dentro qui
    // («Affidati a un nutrizionista» → «… al nutrizionista del nostro studio»).
    if (conAltriNelloStudio) {
      const fuoriStudio = professionistaDiFuori(testoScript(parsed), testoKit, serviziKit, chi).map((v) => v.frase);
      const figure = figurePerRiscrivere(figureDelKit.map((x) => x.id));
      if (fuoriStudio.length > 0) {
        const cambi: string[] = [];
        const alloStudio = (t: string) => {
          const r = frasiAlloStudio(t, fuoriStudio, suffissoStudio, figure || undefined);
          for (const c of r.cambi) cambi.push(`Ho corretto «${c.da}» in «${c.a}»: il professionista è fra i servizi ${delTuoLuogo}.`);
          return r.testo;
        };
        parsed.sezioni = sezioniDi(parsed).map((x: any) => ({ ...x, testo: alloStudio(String(x?.testo || "")), testo_a_schermo: alloStudio(String(x?.testo_a_schermo || "")) }));
        parsed.caption_instagram = alloStudio(String(parsed.caption_instagram || ""));
        parsed.titolo_reel = alloStudio(String(parsed.titolo_reel || ""));
        for (const c of new Set(cambi)) avvisi.push(c);
      }
    }

    const sezioni = sezioniDi(parsed);

    // Tempi, durata e script completo si ricavano dalle parole vere.
    const { tempi, secondi } = tempiDaParole(sezioni.map((x) => x.testo));
    parsed.sezioni = sezioni.map((x, i) => ({ ...x, timing: `${tempi[i]} s` }));
    parsed.durata_stimata = `${secondi} secondi detti (${contaParole(parlato(parsed))} parole)`;
    parsed.script_completo = sezioni.map((x) => x.testo).join("\n\n");
    parsed.tipo_gancio = gancio.nome;
    if (angolo) parsed.angolo = angolo.titolo;
    // Revisione v7: il numero detto a voce è stato spostato a schermo.
    if (numeroSpostato && telefoniDetti(parsed.script_completo).length === 0) avvisi.push(AVVISO_TELEFONO);
    parsed.avvisi = avvisi;
    const parolaAltrui = ctaAltrui(parsed);
    const giaInArchivio = raccontatoGia(parsed);
    parsed.da_rivedere = [
      ...new Set([
        ...semaforoDi(parsed, true),
        ...frasiInsicure(parlato(parsed)).map((f) => `frase che fa sembrare insicuro chi parla: «${f}»`),
      ]),
      ...frasiGiaDette(sezioni, ultimi).slice(0, 2).map((x) => `«${x.frase}» c'è già, quasi uguale, nel reel «${x.titolo}»: dilla in un altro modo, oppure spiega un'altra cosa`),
      ...paragoniGiaUsati(parlato(parsed), reelFatti).slice(0, 2).map((x) => `il paragone «${paragoneCorto(x.paragone)}» c'è già ${x.dove}: cambialo o toglilo`),
      ...(giaInArchivio ? [`racconta la stessa cosa del reel «${giaInArchivio.titolo}» ${giaInArchivio.quando}: cambia argomento, oppure ripubblica quello`] : []),
      ...(visitaEsame ? pazienteComeOperatore(parlato(parsed)).slice(0, 2).map((f) => `«${f}» parla a chi ascolta come se facesse lui l'esame: di' cosa fa il medico`) : []),
      ...(secondi > durata * 1.1 ? [`dura circa ${secondi} secondi detti, più dei ${durata} scelti: taglia qualche frase`] : []),
      ...(secondi < durata * 0.9 ? [`dura circa ${secondi} secondi detti, meno dei ${durata} scelti: aggiungi una frase alla spiegazione`] : []),
      ...(parolaAltrui ? [`la CTA invita su «${parolaAltrui}», che è il lavoro di un'altra professione: cambiala con una parola sul tuo lavoro`] : []),
      // Prova dal vivo del 09/12/2026: «come lavoriamo» con la persona «io»
      // restava dopo i due giri di correzione e nessuno lo sapeva.
      ...vociPersona(parlato(parsed), personaIo ? "io" : isPlural ? "noi" : "", { target: targetPazienti, tema: topic, senzaGenere: E.senzaGenere, luogo }).map((v) => `${v.perche}${v.frase ? ` «${v.frase}»` : ""} ${v.proposta || ""}`.trim()),
    ];
    // Gli ultimi contenuti per la riga «Già detto» del semaforo sotto lo script.
    parsed.ultimi = ultimi;
    // I reel già fatti, per dire sullo schermo «racconta la stessa cosa di…» anche dopo una modifica.
    parsed.reel_fatti = reelFatti.slice(0, 30).map((x) => ({ ...x, racconto: x.racconto.slice(0, 900) }));
    // Rev8: durata e CTA su un altro campo diventano una riga del semaforo
    // («Durata e forma»), non più un riquadro a parte.
    parsed.durata_scelta = durata;
    parsed.campo_altrui = altraProfessione;
    // Revisione 16: su una visita o un esame la casella si chiama «Cosa aspettarti» o «Cosa portare».
    if (visitaEsame && Array.isArray(parsed.sezioni)) {
      parsed.sezioni = parsed.sezioni.map((x: any) => (eSezione(x?.nome, "AZIONE") ? { ...x, etichetta: nomeAzione } : x));
    }
    parsed.hashtag_suggeriti = hashtagDiNicchia(parsed.hashtag_suggeriti, {
      kit: kitTag,
      tema: topic,
      coseDaNonDire,
      sanitario,
      // Tema fuori mestiere confermato da chi scrive: le sue parole valgono
      // (prima valevano in ogni lotto, perché il lotto manda sempre la conferma).
      // Revisione 16: per un centro valgono sempre, insieme alle parole dello script.
      paroleDelTema: domanda?.motivo === "fuori_mestiere" || centro,
      ...(centro ? { testo: (Array.isArray(parsed.sezioni) ? parsed.sezioni : []).map((x: { testo?: unknown }) => String(x?.testo ?? "")).join("\n") } : {}),
      ...(radiceProfessione !== undefined ? { professione: radiceProfessione } : {}),
      // Tema di un'altra professione: niente #dieta o #farmaci.
      campoAltrui: altraProfessione,
      // Revisione v7: come nei post, tema e città; su un tema di medicina
      // estetica niente #fisioterapia o #osteopatia dal Kit.
      citta,
      fuoriRegole: fuoriRegole && !esteticaSua,
    }).hashtag;

    if (resolvedUserId) {
      await logGeneration({
        userId: resolvedUserId,
        brandId: resolvedBrandId,
        type: "reel",
        topic,
        title: parsed.titolo_reel || topic.substring(0, 80),
        metadata: { professione: prof.id, professione_source: prof.source },
        preview: {
          durata_stimata: parsed.durata_stimata,
          script_preview: (parsed.script_completo || "").substring(0, 200),
          hashtags: parsed.hashtag_suggeriti || [],
        },
        status: "success",
      });
    }

    return json(parsed);
  } catch (e) {
    // Il messaggio tecnico resta nei log; a chi scrive arriva una frase in italiano.
    console.error("generate-reel-script error:", e);
    return json({ error: "Qualcosa non ha funzionato nella scrittura dello script. Riprova tra poco." });
  }
});
