import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logGeneration } from "../_shared/historyLogger.ts";
import { requireWithinRateLimit } from "../_shared/auth.ts";
import { leggiArchivioDiConfronto } from "../_shared/leggiArchivio.ts";
import { callGeminiWithRetry } from "../_shared/gemini.ts";
import { MESSAGGIO_TEMPO_SCADUTO, scadenzaDa } from "../_shared/durata.ts";
import { resolveProfession, professionPromptBlock, type ResolvedProfession } from "../_shared/brand/profession.ts";
import { REGOLA_CLAIM, regolaCoseDelBrand } from "../_shared/brand/metodoCopy.ts";
import {
  FRASE_CAUTELA, REGOLA_SEMAFORO, alSingolare, avvisiSemaforo, datiChiestiNonNelKit, regolaAltraProfessione, regolaData, regolaFattiStudio,
  regolaTono, regolaUltimiContenuti, temaDaConfermare, type ContenutoPrecedente,
} from "../_shared/brand/semaforo.ts";
import {
  PAROLE_AL_SECONDO, SECONDI_GANCIO_MAX, TIPI_GANCIO, avvisiDellaRichiesta, avvisoAltraProfessione, azionePerIlPaziente, captionConCautela,
  captionConRimandoMedico, cautelaNellAzione, citazioniNelParlato, contaParole, ctaSulCampoAltrui, doppioneDi, eSezione,
  elencoNicchia, erroreDettoSubito, frasiInsicure, gancioPerVariante, hashtagDiNicchia, istruzioneRichiesta, parolePerDurata,
  paroleSezioni, pezziDelloScript, rimandoMedicoNelloScript, sistemaAngoli, tempiDaParole, temaChiedeFattiStudio,
  type AngoloReel, type PezziScript,
} from "../_shared/brand/copioneReel.ts";

// Frase mostrata in testa ai risultati quando il Kit non ha nessun fatto dello
// studio (note revisione v4, 27/11/2026). Quando mancano solo alcuni dati
// chiesti (costo, parcheggio) lo dice la riga Fatti del semaforo, sotto lo
// script (revisione v5).
const AVVISO_FATTI = "Il tema chiede un fatto dello studio (durata della visita, prezzi, orari, come si prenota) che nel Brand Kit non c'è: compila «Fatti dello studio» nel Brand Kit. Nello script non ho messo numeri sullo studio.";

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
- Niente esperienza dello studio raccontata come fatto («ogni settimana in studio vedo…», «centinaia di pazienti», «in vent'anni di lavoro»): se non è nei Fatti dello studio non si scrive.`;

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
  })).filter((x) => x.gancio || x.azione || x.cta);
}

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
    const gancio = (angolo && TIPI_GANCIO.find((t) => t.id === angolo.tipo_gancio)) || gancioPerVariante(variante);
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
    let coseDaNonDire: string[] = [];
    let tonoVoce: unknown = "";
    let fattiStudio = "";
    let testoKit = "";
    let kitHashtag: string[] = [];
    let serviziKit: string[] = [];
    let ultimi: ContenutoPrecedente[] = [];
    let prof: ResolvedProfession = resolveProfession(null, topic);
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

          // Limite: 25 chiamate al minuto. Un lotto da 10 ne fa fino a 20
          // (1 per gli angoli, 10 script, fino a 9 riscritture dei doppioni).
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
            kitHashtag = [prof.label, prof.profile.settore, ...serviziKit, ...lista(brand.categorie), ...lista(brand.temi_chiave)];
            testoKit = [brand.nome_business, ...kitHashtag, brand.target_pazienti, brand.descrizione, brand.mission, brand.identita_core, fattiStudio]
              .filter((x) => typeof x === "string" && x.trim()).join("\n");
            const frasiPazienti = (Array.isArray(brand.frasi_pazienti) ? brand.frasi_pazienti : []).filter(Boolean);
            const convinzione = typeof brand.convinzione_da_ribaltare === "string" ? brand.convinzione_da_ribaltare.trim() : "";
            brandContext = `
DATI DEL PROFESSIONISTA:
Nome/Studio: ${brand.nome_business || "Studio"}
Professione: ${prof.label}
Specializzazione: ${(brand.categorie || []).join(", ") || prof.profile.settore}
Servizi principali: ${(brand.servizi || []).join(", ")}
Target: ${brand.target_pazienti || "pubblico generale"}
Persona: ${isPlural ? "PLURALE (noi, offriamo, aiutiamo)" : "SINGOLARE (io, offro, aiuto)"}
${frasiPazienti.length > 0 ? `Frasi testuali dei pazienti, per sapere come parlano: ${frasiPazienti.map((f: string) => `«${f}»`).join(" · ")}
Usale SOLO nel GANCIO, riformulate come le diresti tu alla persona (es. «mi si blocca il collo» → «Ti si blocca il collo appena ti svegli?»). Mai tra virgolette, mai incollate dentro una frase tua.` : ""}
${convinzione ? `Convinzione del settore da ribaltare quando il tema lo permette: «${convinzione}»` : ""}

REGOLA: Usa SEMPRE la persona ${isPlural ? "plurale" : "singolare"} in tutto lo script.
La specializzazione e i servizi dicono CHI parla, non DI COSA si parla: il video resta sul tema chiesto e non devia verso la nicchia dello studio.`;
          }

          // Rev8 (note v6): «Già detto» guarda tutto l'archivio del brand,
          // post, storie, reel e copioni dei Video virali, non solo i reel.
          // I reel vengono prima: titoli e ganci simili contano nello stesso
          // formato, le contraddizioni fra tutti.
          ultimi = await leggiArchivioDiConfronto(supabase, { userId: user.id, brandId: resolvedBrandId, primo: "reel" });
        }
      } catch (e) { console.error("Brand load error:", e); }
    }

    const sanitario = prof.id !== "altro";
    if (!testoKit) testoKit = [prof.label, prof.profile.settore].join("\n");
    if (kitHashtag.length === 0) kitHashtag = [prof.label, prof.profile.settore];

    // Pertinenza (revisione v5): un tema che non c'entra con professione e
    // servizi del Kit («la ricetta della carbonara») o che è il lavoro di
    // un'altra professione sanitaria («la dieta giusta per dimagrire dopo le
    // feste», farmaci, psicologia) si genera solo dopo la conferma. Il codice
    // resta TEMA_FUORI_MESTIERE per le pagine già aperte; `motivo` dice quale.
    const domanda = temaDaConfermare(topic, testoKit, serviziKit);
    if (!confermaTema && !angolo && domanda) {
      return json({ codice: "TEMA_FUORI_MESTIERE", motivo: domanda.motivo, messaggio: domanda.messaggio });
    }
    // Tema di un'altra professione confermato: si resta sul proprio campo.
    const regolaAltra = regolaAltraProfessione(topic, testoKit, serviziKit);
    const altraProfessione = regolaAltra.length > 0;

    // Avvisi in testa: richiesta riscritta (promozione, regalo, promessa di
    // guarigione o di sedute), tema di un'altra professione, Kit senza fatti
    // dello studio quando il tema li chiede.
    const avvisi: string[] = [...avvisiDellaRichiesta(topic, sanitario)];
    if (altraProfessione) avvisi.push(avvisoAltraProfessione(topic, testoKit, serviziKit));
    // Costo, parcheggio, orari… chiesti e non nei Fatti li dice la riga Fatti
    // del semaforo sotto lo script; qui solo quello che quella riga non copre.
    if (temaChiedeFattiStudio(topic) && !fattiStudio && datiChiestiNonNelKit(topic, fattiStudio).length === 0) avvisi.push(AVVISO_FATTI);
    const nicchia = elencoNicchia(kitHashtag, topic).slice(0, 15);
    const oggi = new Date();

    const regoleComuni = [
      professionPromptBlock(prof),
      sanitario ? REGOLA_CLAIM : "",
      sanitario ? REGOLA_SEMAFORO : "",
      sanitario ? REGOLE_CLINICHE : "",
      regolaAltra,
      regolaCoseDelBrand(coseDaNonDire),
      regolaTono(tonoVoce, Number(variante) || undefined),
      regolaFattiStudio(fattiStudio),
      regolaUltimiContenuti(ultimi),
      regolaData(oggi),
    ].filter(Boolean).join("\n\n");
    // Promozione, regalo o promessa nella richiesta: cosa non riscrivere.
    const istruzionePromozione = istruzioneRichiesta(topic, sanitario);

    // ── Fase 1 del lotto: N angoli diversi in una sola chiamata ──
    if (faseAngoli) {
      const n = Math.max(2, Math.min(10, Number(totale) || 2));
      const tipi = Array.from({ length: n }, (_, i) => TIPI_GANCIO[i % TIPI_GANCIO.length]);
      const sys = `Sei il content strategist di ${prof.profile.labelPlural} per i reel (metodo Short Form Academy). Proponi angoli DIVERSI sullo stesso tema: ognuno diventerà un reel a sé, registrato dalla stessa persona, e nessuno deve sembrare la copia di un altro.
${brandContext}

${regoleComuni}

Rispondi SOLO con JSON valido.`;
      const usr = `TEMA: "${topic.trim()}"${istruzionePromozione}
Proponi ESATTAMENTE ${n} angoli. Per ognuno:
- "tipo_gancio": quello indicato sotto, nell'ordine;
- "titolo": l'angolo in una riga;
- "idea": la cosa che la persona non sa, in una frase (una causa, un errore, un segnale, un falso mito, un momento della giornata, un'abitudine: ogni angolo una cosa DIVERSA);
- "gancio": la prima frase detta, al massimo ${Math.round(SECONDI_GANCIO_MAX * PAROLE_AL_SECONDO)} parole, con chi è il video e il suo problema;
- "errore": solo per «negativo», l'errore concreto in parole semplici (es. «girare il collo di scatto appena sveglio»), che il reel dirà subito; altrimenti "";
- "azione": UN gesto concreto e sicuro da provare da soli, DIVERSO per ogni angolo (mai due volte lo stesso test o lo stesso movimento);
- "parola_cta": la parola da scrivere nei commenti, in maiuscolo, legata a QUESTO angolo e DIVERSA per ogni angolo (non tutte la stessa zona del corpo).

Tipi di gancio, nell'ordine:
${tipi.map((t, i) => `${i + 1}. ${t.id} (${t.nome}): ${t.istruzione}`).join("\n")}

Rispondi con {"angoli":[{"tipo_gancio":"…","titolo":"…","idea":"…","gancio":"…","errore":"…","azione":"…","parola_cta":"…"}]}`;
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
      const t = r.ok ? r.data?.candidates?.[0]?.content?.parts?.[0]?.text : null;
      if (t) {
        try { angoli = sistemaAngoli(JSON.parse(t.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim()), n); } catch { angoli = []; }
      }
      // Tema di un'altra professione: niente parola della CTA come DIETA.
      if (altraProfessione) angoli = angoli.map((a) => (ctaSulCampoAltrui(a.parola_cta) ? { ...a, parola_cta: "" } : a));
      // Gli angoli mancanti li sceglie ogni script da sé (tipo di gancio a rotazione).
      return json({ angoli, avvisi });
    }

    const B = paroleSezioni(P.obiettivo);
    const systemPrompt = `Scrivi script per video brevi (Reels/TikTok) col metodo Short Form Academy: ogni frase deve tenere lo spettatore fino alla successiva, e il copione deve poter essere DETTO AD ALTA VOCE da un professionista sanitario davanti al telefono.

PARLATO NATURALE:
- Scrivi come si PARLA, non come si titola. Frasi intorno alle 8-12 parole, legate tra loro: una conversazione con UNA persona («tu»), non slogan staccati.
- VIETATO il ritmo a stacchi di 3-4 parole. Esempio SBAGLIATO: "Non la causa. Io cerco l'origine. Valuto il tuo corpo." Esempio GIUSTO: "Io non mi fermo al punto dove ti fa male: cerco da dove parte, e per farlo guardo come si muove tutto il corpo."
- Livello prima media, zero gergo non spiegato, mai linguaggio aziendale.
- Chi parla è sicuro di quello che dice: VIETATE le frasi di permesso o di comprensione come «Forse ci dici», «Magari senti», «Magari ti capita», «Noi capiamo bene», «Sappiamo quanto sia», «Non preoccuparti». Si dice la cosa e basta.
- Niente frasi tra virgolette nel parlato: le parole dei pazienti, riformulate, stanno solo nel GANCIO.

LUNGHEZZA (si misura, non si stima):
- Si parla a ${PAROLE_AL_SECONDO} parole al secondo: ${durata} secondi sono ${P.obiettivo} PAROLE TOTALI (tra ${P.min} e ${P.max}). Sotto ${P.min} il video dura meno di quanto chiesto: non accorciare.
- Parole per sezione, circa: GANCIO ${B.gancio} (non di più: il contenuto vero parte entro il quinto secondo), RISPOSTA ${B.risposta}, SPIEGAZIONE ${B.spiegazione}, AZIONE ${B.azione}, CTA ${B.cta}. Conta le parole prima di rispondere.

STRUTTURA (5 sezioni, in quest'ordine):
1. GANCIO: per chi è il video e il suo problema, nella prima frase. Mai annunciare cosa dirai dopo («Oggi ti spiego…», «Resta fino alla fine»): la risposta arriva subito.
2. RISPOSTA: la cosa che la persona non sa, detta subito, in una o due frasi. Niente domande di fila senza informazione.
3. SPIEGAZIONE: il meccanismo in parole semplici (cosa succede nel corpo e perché), con un'immagine che resta in testa ed è corretta (es. «è un falso allarme: la testa fa male, ma il problema è sotto»). È il meccanismo che convince.
4. AZIONE: UNA cosa concreta che la persona può fare o provare da sola, oggi o domattina, con quando e come (es. «Prova questo domattina: prima di alzarti, gira piano la testa a destra e a sinistra…»). Deve essere sicura per chiunque: un test di movimento, un'abitudine, un segnale da notare, mai un esercizio rischioso o una cura. Non vale «senti la rigidità del collo»: serve un gesto da fare.${sanitario ? ` Se l'azione è un gesto col corpo, un esercizio o un autotest, o nomina un sintomo, chiudila, con qualunque tono, con: «${FRASE_CAUTELA}». Se è annotare, osservare, scrivere o prenotare, niente frase di cautela.` : ""}
5. CTA: una sola, sul TEMA del video, con una parola chiave da scrivere nei commenti legata al tema (es. «Se ti riconosci, scrivi${isPlural ? "ci" : "mi"} COLLO nei commenti e ti dico cosa guardare»). Niente link, niente «contattaci ora», niente servizi dello studio che c'entrano con un altro tema.${altraProfessione ? " Il tema è di un'altra professione: la parola chiave è sul TUO lavoro (movimento, postura, abitudini), mai DIETA, FARMACI o simili, e niente invito a iniziare un percorso in studio per quella parte." : ""}

TESTO A SCHERMO: la maggior parte guarda senza audio. Per ogni sezione scrivi il testo in sovrimpressione: massimo 7 parole, dice la stessa cosa del parlato (il gancio a schermo deve fermare anche senza audio).

INQUADRATURA: per ogni sezione cosa si vede (primo piano, mano sul punto, movimento mostrato, schema). Senza secondi: i tempi li calcola l'app dalle parole.

HASHTAG: 5-8, scelti da questo elenco della nicchia dello studio (o fatti con le sue parole): ${nicchia.join(", ") || prof.label}. Mai parole prese dal titolo, mai generici come «salute», «benessere», «trattamento», «dolori», «terapia» o «manuale».
${brandContext}

${regoleComuni}

Rispondi SOLO con JSON valido.`;

    const userPrompt = `TEMA DEL REEL: "${topic.trim()}"${istruzionePromozione}
Resta su QUESTO tema dall'inizio alla fine, anche se lo studio si occupa di altro.
DURATA: ${durata} secondi = ${P.obiettivo} parole in tutto (tra ${P.min} e ${P.max}).
TIPO DI GANCIO: ${gancio.nome}, cioè ${gancio.istruzione}.${angolo ? `
ANGOLO DI QUESTO SCRIPT (già scelto perché sia diverso dagli altri del lotto: seguilo):
- Idea: ${angolo.idea || angolo.titolo}
- Gancio da cui partire: «${angolo.gancio}» (puoi limarlo, non cambiarne l'idea)${angolo.errore ? `
- L'errore da DIRE entro la frase dopo il gancio, con parole concrete: ${angolo.errore}` : ""}
- Azione da far provare: ${angolo.azione}
- Parola della CTA: ${(altraProfessione && ctaSulCampoAltrui(angolo.parola_cta) ? "" : angolo.parola_cta) || "scegline una legata a questo angolo"}` : quanti > 1 ? `
Questo è lo script ${Number(variante) + 1} di ${quanti}: gli altri usano altri tipi di gancio. Scegli anche un angolo tuo sul tema (una causa, un errore, un segnale, un falso mito), non il più ovvio.` : ""}${altri.length ? `
GLI ALTRI SCRIPT DI QUESTO LOTTO usano già questi pezzi: NON riusarli, né uguali né simili (gancio, azione e parola della CTA devono essere diversi):
${altri.map((a) => `- gancio «${a.gancio}» · azione «${a.azione}» · chiusura «${a.cta}»`).join("\n")}` : ""}

Rispondi con questo JSON (i valori sono esempi della forma, non da copiare):
{
  "titolo_reel": "Titolo breve del reel",
  "sezioni": [
    { "nome": "GANCIO", "testo": "parlato", "testo_a_schermo": "max 7 parole", "inquadratura": "Primo piano, guarda in camera" },
    { "nome": "RISPOSTA", "testo": "parlato", "testo_a_schermo": "max 7 parole", "inquadratura": "..." },
    { "nome": "SPIEGAZIONE", "testo": "parlato", "testo_a_schermo": "max 7 parole", "inquadratura": "..." },
    { "nome": "AZIONE", "testo": "parlato", "testo_a_schermo": "max 7 parole", "inquadratura": "mostra il gesto" },
    { "nome": "CTA", "testo": "parlato", "testo_a_schermo": "Scrivi PAROLA nei commenti", "inquadratura": "Primo piano, tono caldo" }
  ],
  "caption_instagram": "Gancio\\n\\nParagrafo breve\\n\\nL'azione da provare e la frase di cautela\\n\\n👉 la stessa CTA (niente hashtag qui)",
  "hashtag_suggeriti": ["5-8 hashtag in minuscolo dall'elenco della nicchia, attaccati senza maiuscole"]
}`;

    const leggi = (r: any) => {
      const t = r?.ok ? r.data?.candidates?.[0]?.content?.parts?.[0]?.text : null;
      if (!t) return null;
      try {
        const j = JSON.parse(t.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim());
        return j && Array.isArray(j.sezioni) && j.sezioni.length > 0 ? j : null;
      } catch { return null; }
    };

    const geminiResult = await callGeminiWithRetry({
      apiKey: GEMINI_API_KEY,
      scadenza,
      body: {
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: body?.rifai ? 1 : 0.85, responseMimeType: "application/json" },
      },
    });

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

    // Una risposta che non si legge si chiede una seconda volta, poi si dice
    // cosa è successo (revisione v5: «al primo tentativo la pagina è tornata
    // vuota senza messaggio»).
    let parsed: any = leggi(geminiResult);
    if (!parsed) {
      const ancora = await callGeminiWithRetry({
        apiKey: GEMINI_API_KEY,
        maxRetries: 1,
        scadenza,
        body: {
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.7, responseMimeType: "application/json" },
        },
      });
      parsed = leggi(ancora);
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
    // I numeri dell'AZIONE (es. «per un minuto») sono dosi del gesto, non fatti
    // sullo studio: stanno fra le fonti come il Kit. Rev8 (note v6): la
    // richiesta non sta più fra le fonti, ma a parte, così parcheggio,
    // indirizzo e frasi «in studio…» si confrontano col Kit sul testo finito
    // (un parcheggio inventato passava perché il tema lo nominava).
    const fontiDi = (p: any) => [testoKit, pezziDelloScript(sezioniDi(p)).azione].join("\n");
    // `completo` aggiunge i dati chiesti che i Fatti dello studio non hanno
    // (costo, parcheggio): vanno detti a chi registra, non fatti correggere al
    // modello, che li inventerebbe.
    const semaforoDi = (p: any, completo = false) => {
      const pezzi = pezziDelloScript(sezioniDi(p));
      return avvisiSemaforo(testoScript(p), {
        sanitario,
        coseDaNonDire,
        fonti: fontiDi(p),
        oggi,
        ultimi,
        nuovo: { titolo: p?.titolo_reel, gancio: pezzi.gancio, cta: pezzi.cta, formato: "reel" as const },
        richiesta: topic,
        ...(completo ? { fattiStudio } : {}),
      });
    };
    const ctaAltrui = (p: any) => (altraProfessione ? ctaSulCampoAltrui(pezziDelloScript(sezioniDi(p)).cta) : "");
    const problemi = (p: any) => {
      const fuori = semaforoDi(p);
      for (const f of frasiInsicure(parlato(p))) fuori.push(`frase che fa sembrare insicuro chi parla: «${f}»`);
      const parole = contaParole(parlato(p));
      const correggi: string[] = [];
      if (parole > P.max) correggi.push(`lo script ha ${parole} parole, ${Math.round(parole / PAROLE_AL_SECONDO)} secondi detti: accorcialo a circa ${P.obiettivo} parole (tra ${P.min} e ${P.max}) togliendo frasi, non il senso`);
      if (parole < P.min) correggi.push(`lo script ha solo ${parole} parole, ${Math.round(parole / PAROLE_AL_SECONDO)} secondi detti invece di ${durata}: allungalo a circa ${P.obiettivo} parole (tra ${P.min} e ${P.max}) spiegando meglio il meccanismo e il gesto`);
      const g = sezioniDi(p)[0];
      const paroleGancio = contaParole(g?.testo);
      if (paroleGancio > Math.round(SECONDI_GANCIO_MAX * PAROLE_AL_SECONDO) + 2) correggi.push(`il GANCIO ha ${paroleGancio} parole: deve starne al massimo ${Math.round(SECONDI_GANCIO_MAX * PAROLE_AL_SECONDO)}`);
      if (!sezioniDi(p).some((x: any) => eSezione(x?.nome, "AZIONE") && contaParole(x?.testo) >= 8)) correggi.push("manca la sezione AZIONE: una cosa concreta che la persona può provare da sola");
      if (angolo?.errore && !erroreDettoSubito(sezioniDi(p), angolo.errore)) correggi.push(`il gancio annuncia un errore ma non lo dice: scrivi l'errore («${angolo.errore}») entro la frase dopo il gancio`);
      for (const c of citazioniNelParlato(sezioniDi(p))) correggi.push(`togli la frase tra virgolette «${c.frase}» dalla sezione ${c.sezione}: le parole dei pazienti stanno solo nel GANCIO, riformulate, senza virgolette`);
      for (const d of doppioneDi(pezziDelloScript(sezioniDi(p)), altri)) correggi.push(`${d}, già usato da un altro script del lotto: cambialo seguendo l'angolo di questo script`);
      const w = ctaAltrui(p);
      if (w) correggi.push(`la CTA usa «${w}», che è il lavoro di un'altra professione: chiudi con una parola chiave sul tuo lavoro (movimento, postura, abitudini), senza invito in studio per quella parte`);
      return { fuori, correggi };
    };
    let esito = problemi(parsed);
    if (esito.fuori.length + esito.correggi.length > 0) {
      // Se il tempo finisce si tiene la prima versione.
      const riscrittura = await callGeminiWithRetry({
        apiKey: GEMINI_API_KEY,
        maxRetries: 2,
        scadenza,
        body: {
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: `${userPrompt}

Hai già scritto questo script:
${JSON.stringify(parsed)}

Riscrivilo, stesso JSON, stesso angolo, correggendo SOLO questo:
${[...esito.correggi, ...esito.fuori.map((a) => `sistema: ${a}`)].map((a) => `- ${a}`).join("\n")}` }] }],
          generationConfig: { temperature: 0.6, responseMimeType: "application/json" },
        },
      });
      const secondo = leggi(riscrittura);
      if (secondo) {
        const esito2 = problemi(secondo);
        // Si tiene la riscrittura se non peggiora il semaforo e non aggiunge problemi.
        if (esito2.fuori.length <= esito.fuori.length && esito2.correggi.length <= esito.correggi.length + 1) { parsed = secondo; esito = esito2; }
      }
    }

    // Sezioni pulite; cautela aggiunta se manca; CTA al singolare con la persona «io».
    let sezioni = sezioniDi(parsed).map((x: any) => ({
      nome: String(x?.nome || "").toUpperCase().trim() || "CONTENUTO",
      testo: String(x?.testo || "").trim(),
      testo_a_schermo: String(x?.testo_a_schermo || "").trim(),
      inquadratura: String(x?.inquadratura || "").trim(),
    }));
    // Cautela su ogni AZIONE e rimando al medico se si parla di farmaci o
    // presidi (revisione v5): si aggiungono qui, qualunque cosa abbia scritto il modello.
    if (sanitario) sezioni = rimandoMedicoNelloScript(cautelaNellAzione(sezioni));
    const conAzione = sezioni.some((x) => eSezione(x.nome, "AZIONE") && azionePerIlPaziente(x.testo));
    if (!isPlural) {
      sezioni = sezioni.map((x) => eSezione(x.nome, "CTA")
        ? { ...x, testo: alSingolare(x.testo), testo_a_schermo: alSingolare(x.testo_a_schermo) }
        : x);
    }
    let caption = String(parsed.caption_instagram || "").split("\\n").join("\n").trim();
    if (!isPlural) {
      const paragrafi = caption.split(/\n\s*\n/);
      paragrafi[paragrafi.length - 1] = alSingolare(paragrafi[paragrafi.length - 1]);
      caption = paragrafi.join("\n\n");
    }
    if (sanitario) caption = captionConRimandoMedico(captionConCautela(caption, { conAzione }));
    parsed.caption_instagram = caption;

    // Tempi, durata e script completo si ricavano dalle parole vere.
    const { tempi, secondi } = tempiDaParole(sezioni.map((x) => x.testo));
    parsed.sezioni = sezioni.map((x, i) => ({ ...x, timing: `${tempi[i]} s` }));
    parsed.durata_stimata = `${secondi} secondi detti (${contaParole(parlato(parsed))} parole)`;
    parsed.script_completo = sezioni.map((x) => x.testo).join("\n\n");
    parsed.tipo_gancio = gancio.nome;
    if (angolo) parsed.angolo = angolo.titolo;
    parsed.avvisi = avvisi;
    const parolaAltrui = ctaAltrui(parsed);
    parsed.da_rivedere = [
      ...new Set([
        ...semaforoDi(parsed, true),
        ...frasiInsicure(parlato(parsed)).map((f) => `frase che fa sembrare insicuro chi parla: «${f}»`),
      ]),
      ...(secondi > durata * 1.1 ? [`dura circa ${secondi} secondi detti, più dei ${durata} scelti: taglia qualche frase`] : []),
      ...(secondi < durata * 0.9 ? [`dura circa ${secondi} secondi detti, meno dei ${durata} scelti: aggiungi una frase alla spiegazione`] : []),
      ...(parolaAltrui ? [`la CTA invita su «${parolaAltrui}», che è il lavoro di un'altra professione: cambiala con una parola sul tuo lavoro`] : []),
    ];
    // Gli ultimi contenuti per la riga «Già detto» del semaforo sotto lo script.
    parsed.ultimi = ultimi;
    // Rev8: durata e CTA su un altro campo diventano una riga del semaforo
    // («Durata e forma»), non più un riquadro a parte.
    parsed.durata_scelta = durata;
    parsed.campo_altrui = altraProfessione;
    parsed.hashtag_suggeriti = hashtagDiNicchia(parsed.hashtag_suggeriti, {
      kit: kitHashtag,
      tema: topic,
      coseDaNonDire,
      sanitario,
      // Tema fuori mestiere confermato da chi scrive: le sue parole valgono
      // (prima valevano in ogni lotto, perché il lotto manda sempre la conferma).
      paroleDelTema: domanda?.motivo === "fuori_mestiere",
      // Tema di un'altra professione: niente #dieta o #farmaci.
      campoAltrui: altraProfessione,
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
