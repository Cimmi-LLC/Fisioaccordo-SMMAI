import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import {
  allProfessionCategories,
  detectProfession,
  isProfessionId,
  professionListForPrompt,
} from "../_shared/brand/profession.ts";
import { CAMPI_TESTO, kitSenzaPromesse } from "../_shared/brand/kitPulito.ts";
import { personaDalTesto, testoDelSito } from "../_shared/brand/datiDelSito.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { scrapedData } = await req.json();

    if (!scrapedData || !scrapedData.bodyText) {
      return new Response(JSON.stringify({ error: "Dati del sito mancanti" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) {
      return new Response(JSON.stringify({ error: "Il servizio di analisi non è attivo: avvisa l'assistenza." }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Build context from scraped data
    // Dal 02/11/2026 il profilo puo arrivare anche da Instagram (scrape-instagram).
    const daInstagram = scrapedData.source === "instagram";
    let websiteContent = "";
    if (scrapedData.title) websiteContent += `TITOLO SITO: ${scrapedData.title}\n`;
    if (scrapedData.description) websiteContent += `META DESCRIPTION: ${scrapedData.description}\n`;
    if (scrapedData.headings?.length > 0) websiteContent += `TITOLI PAGINA: ${scrapedData.headings.join(" | ")}\n`;
    if (scrapedData.phone) websiteContent += `TELEFONO: ${scrapedData.phone}\n`;
    if (scrapedData.email) websiteContent += `EMAIL: ${scrapedData.email}\n`;
    if (scrapedData.address) websiteContent += `INDIRIZZO: ${scrapedData.address}\n`;
    if (scrapedData.whatsapp) websiteContent += `WHATSAPP: ${scrapedData.whatsapp}\n`;
    // Revisione v6 (03/12/2026): menu, testata e piè di pagina, pagine dei servizi.
    if (Array.isArray(scrapedData.menu) && scrapedData.menu.length > 0) websiteContent += `VOCI DEL MENU: ${scrapedData.menu.slice(0, 40).join(" | ")}\n`;
    if (scrapedData.contattiTesto) websiteContent += `TESTATA E PIÈ DI PAGINA: ${String(scrapedData.contattiTesto).slice(0, 2500)}\n`;
    websiteContent += daInstagram
      ? `\nCONTENUTO DEL PROFILO INSTAGRAM:\n${scrapedData.bodyText}`
      : `\nCONTENUTO TESTUALE DEL SITO (home):\n${scrapedData.bodyText}`;
    if (Array.isArray(scrapedData.pagine)) {
      for (const pg of scrapedData.pagine.slice(0, 4)) {
        if (pg?.testo) websiteContent += `\n\nPAGINA DEL SITO «${String(pg.titolo || pg.url || "").slice(0, 120)}»:\n${String(pg.testo).slice(0, 3000)}`;
      }
    }

    // Add JSON-LD if available
    if (scrapedData.jsonLd?.length > 0) {
      websiteContent += `\n\nDATI STRUTTURATI (JSON-LD):\n${JSON.stringify(scrapedData.jsonLd).substring(0, 2000)}`;
    }

    // Colori del sito con quanti elementi della pagina li usano (coloriSito.ts).
    const coloriConUso = (d: { cssColors: string[]; cssColorCounts?: Array<{ hex: string; count: number }> }) => {
      const usi = new Map((d.cssColorCounts || []).map((c) => [c.hex, c.count]));
      // I primi 8: oltre, sono colori di pochi elementi (icone, messaggi del modulo).
      return d.cssColors.slice(0, 8).map((h) => (usi.has(h) ? `${h} (${usi.get(h)} ${usi.get(h) === 1 ? "elemento" : "elementi"})` : h)).join(", ");
    };

    // Add CSS colors found on the site
    if (scrapedData.cssColors?.length > 0) {
      websiteContent += daInstagram
        ? `\n\nCOLORI RICORRENTI NELLE IMMAGINI DEL PROFILO: ${scrapedData.cssColors.join(", ")}\nUsa questi colori come riferimento per determinare i colori del brand.`
        : `\n\nCOLORI CSS TROVATI NEL SITO, in ordine di quanto si vedono: ${coloriConUso(scrapedData)}\nUsa questi colori come riferimento per determinare i colori del brand. Rispetta l'ordine: il secondario è il colore che viene dopo il primario nella lista, non un colore in fondo alla lista scelto perché contrasta (revisione del 18/11/2026: un arancione presente su un solo cerchietto del sito era diventato il secondario).`;
    }

    // Add logo URL if scraped
    if (scrapedData.logoUrl) {
      websiteContent += `\n\nLOGO TROVATO NEL SITO: ${scrapedData.logoUrl}\nUsa questo URL come logo del brand.`;
    }

    const systemPrompt = `Sei un esperto di marketing per professionisti della salute (fisioterapisti, osteopati, poliambulatori, nutrizionisti, personal trainer, psicologi, dentisti e altre figure sanitarie) e anche per brand di altri settori, compresi i personal brand. Hai estratto il contenuto del sito web o del profilo Instagram (bio e didascalie dei post) di uno studio, di un professionista o di un brand. Il tuo compito è analizzare questo contenuto e costruire un profilo completo del brand.

Analizza attentamente e ricava:
- Il nome dello studio/brand come lo direbbe un paziente: corto, al massimo 40 caratteri, senza l'elenco dei servizi. Se il titolo del sito è «Studio di Fisioterapia Cervicale Vertigini del Dott. Mario Rossi», il nome è «Studio Dott. Mario Rossi»
- La professione di chi pubblica: scegli UNO slug tra [${professionListForPrompt()}]. Usa "altro" solo se nessuna voce descrive il mestiere, e in quel caso scrivi l'etichetta in "professione_label" (es. "Terapista occupazionale"). Se lo studio riunisce più specialisti scegli "poliambulatorio".
- Una descrizione breve e professionale (max 300 caratteri)
- I servizi offerti, con il lessico della professione (es. fisioterapia, piani alimentari, personal training, igiene orale, ecc.). Leggi anche le VOCI DEL MENU e le PAGINE DEL SITO: elenca ogni servizio e ogni visita specialistica che il sito nomina, uno per voce (es. «Visita fisiatrica», «Visita ortopedica», «Tecarterapia»), fino a 20, senza raggrupparli in una voce sola e senza tenerne solo uno
- La città dove si trova lo studio (solo il nome della città, senza provincia), l'indirizzo, il telefono, il numero WhatsApp e gli orari, solo se il sito li scrive (anche in testata, piè di pagina o pagina dei contatti); altrimenti stringa vuota. Non inventarli
- Il target di pazienti o clienti (anziani, sportivi, bambini, donne in gravidanza, ecc.)
- Il tono di comunicazione percepito (professionale, empatico, informale, tecnico)
- I punti di forza e vantaggi competitivi: solo FATTI verificabili (specializzazione, formazione, anni di attività, strumenti; le recensioni solo con il numero e la fonte scritti sul sito, es. «120 recensioni su Google»). MAI promesse di risultato prese dal sito: niente «risoluzione duratura», «guarigione», «risultati garantiti», «senza farmaci», «meno sedute», «efficace». MAI vanti che il paziente non può verificare: niente «elevato numero di recensioni positive», «pazienti soddisfatti», «il migliore», «leader». Se il sito ha solo promesse, scrivi il fatto che c'è dietro (es. «si occupa solo di cervicale e vertigini») o lascia fuori la voce
- La mission o i valori del brand (se presenti), in frasi intere e senza promettere esiti
- Suggerisci 5 temi chiave adatti per i post social, coerenti con la professione: argomenti da spiegare (cosa succede, come si fa, quando serve), mai esiti o efficacia promessa («perché è efficace», «storie di successo»)
- Suggerisci 3 call to action adatte: un'azione (prenota una valutazione, scrivici, chiama), mai una promessa di risultato («Risolvi i tuoi dolori»)
- La persona di scrittura: "io" se il sito presenta UNA sola persona (un nome e cognome, «Dott.», «il mio studio», una sola biografia), anche quando si chiama «Studio…»; "noi" se ci sono più professionisti o un centro con un team, o se il sito parla al plurale («siamo», «il nostro team», «contattaci»). Le call to action seguono la persona: «Chiamami» con "io", «Chiamaci» con "noi"
- I colori principali del brand: scegli SOLO tra i colori della lista fornita sopra (COLORI CSS TROVATI NEL SITO, oppure COLORI RICORRENTI NELLE IMMAGINI DEL PROFILO se arriva da Instagram: sono i colori che il visitatore vede davvero). Il primario è quello più usato per bottoni, titoli e marchio. Restituisci 3 colori hex presi da quella lista. Se la lista manca o non basta, lascia stringa vuota nei campi che non puoi riempire: NON inventare MAI un colore e NON suggerire colori «di settore».
- Categorie: scegli tra [${allProfessionCategories().join(", ")}, altro], coerenti con la professione rilevata

Rispondi SOLO con JSON valido.`;

    const userPrompt = `Contenuto estratto dal sito web o dal profilo Instagram:

${websiteContent}

Rispondi con questo JSON esatto:
{
  "nome_business": "nome dello studio",
  "professione": "slug della professione (es. fisioterapista, nutrizionista, personal_trainer, altro)",
  "professione_label": "etichetta breve della professione, obbligatoria se professione vale altro, altrimenti stringa vuota",
  "descrizione": "descrizione breve max 300 caratteri",
  "categorie": ["categoria 1", "..."],
  "servizi": ["servizio 1", "servizio 2", "..."],
  "target_pazienti": "descrizione del target principale",
  "tono_voce": "professionale|empatico|informale|tecnico",
  "vantaggi_competitivi": ["vantaggio 1", "vantaggio 2", "..."],
  "mission": "mission o valori del brand",
  "temi_chiave": ["tema 1", "tema 2", "tema 3", "tema 4", "tema 5"],
  "cta_suggerite": ["cta 1", "cta 2", "cta 3"],
  "persona_scrittura": "io|noi",
  "citta": "città dello studio scritta sul sito, altrimenti stringa vuota",
  "indirizzo": "indirizzo scritto sul sito, altrimenti stringa vuota",
  "telefono": "telefono scritto sul sito, altrimenti stringa vuota",
  "whatsapp": "numero WhatsApp scritto sul sito, altrimenti stringa vuota",
  "orari": "orari scritti sul sito, in breve (es. dal lunedì al venerdì 9-19), altrimenti stringa vuota",
  "colore_primario": "#hex preso dalla lista dei colori (sito o profilo), altrimenti stringa vuota",
  "colore_secondario": "#hex preso dalla lista dei colori (sito o profilo), altrimenti stringa vuota",
  "colore_terziario": "#hex preso dalla lista dei colori (sito o profilo), altrimenti stringa vuota",
  "logo_url": "URL del logo se trovato (passalo identico a quello fornito sopra), altrimenti stringa vuota"
}`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            // Revisione v7 (08/12/2026): due analisi dello stesso sito davano
            // mission e descrizione riscritte da capo. Temperatura bassa: lo
            // stesso sito, gli stessi testi (e src/lib/brand/analisiStabile.ts:
            // se cambi il prompt, alza lì VERSIONE_ANALISI, così il browser non
            // riusa le analisi fatte col prompt di prima).
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      console.error("Gemini API error:", response.status, errText);
      throw new Error(`Gemini API error: ${response.status}`);
    }

    const data = await response.json();
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || "";

    let parsed;
    try {
      parsed = JSON.parse(raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim());
    } catch {
      console.error("Failed to parse Gemini response:", raw.substring(0, 500));
      return new Response(JSON.stringify({ error: "Errore nell'analisi. Riprova o compila manualmente." }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Le promesse e le promozioni del sito non entrano nel Brand Kit: da lì
    // passavano dritte nei post (revisioni del reparto social del 09/11 e del
    // 27/11/2026: «risoluzione efficace e duratura del problema» nella
    // descrizione, «Riduzione del numero di sedute» nei vantaggi, «Risolvi i
    // tuoi dolori cervicali: prenota una visita» nelle CTA, «Storie di
    // successo dei pazienti» nei temi). Le frasi si riscrivono senza la
    // promessa o si tolgono; con persona «io» le CTA vanno al singolare.
    // Il controllo vale per i profili sanitari, cioè tutto tranne «altro».
    const profSlug = typeof parsed.professione === "string" ? parsed.professione.trim().toLowerCase() : "";
    // Revisione v6: la persona la decide come parla il sito, quando è chiaro
    // (un poliambulatorio con nove professionisti e un sito al plurale restava «Io»).
    const personaSito = personaDalTesto(testoDelSito(scrapedData));
    if (personaSito.persona) parsed.persona_scrittura = personaSito.persona;
    // I testi come li scrive il sito: il Brand Kit li segna in giallo e li fa
    // riscrivere interi, invece della proposta veloce di qui.
    const testiDalSito: Record<string, string> = {};
    for (const c of CAMPI_TESTO) if (typeof parsed[c] === "string" && parsed[c].trim()) testiDalSito[c] = parsed[c];
    const pulito = kitSenzaPromesse(parsed, {
      sanitario: profSlug !== "altro",
      persona: parsed.persona_scrittura === "io" ? "io" : "noi",
    });
    if (pulito.cambiate.length) console.log("Promesse riscritte o tolte dal kit:", pulito.cambiate.join(" | "));
    parsed = pulito.profilo;

    // Fallback: if Gemini omitted logo_url but we have one from scraping, inject it
    if (!parsed.logo_url && scrapedData.logoUrl) {
      parsed.logo_url = scrapedData.logoUrl;
    }

    // Professione: lo slug del modello vale solo se e nella lista; altrimenti
    // si prova a riconoscerla dal testo del sito e dai campi appena estratti.
    // Un valore non riconoscibile resta null: il brand kit la rilevera da se.
    const modelSlug = typeof parsed.professione === "string" ? parsed.professione.trim().toLowerCase() : "";
    if (!isProfessionId(modelSlug)) {
      const detected = detectProfession({
        nome_business: parsed.nome_business,
        descrizione: [scrapedData.title, scrapedData.description, parsed.descrizione].filter(Boolean).join(" "),
        categorie: Array.isArray(parsed.categorie) ? parsed.categorie : [],
        servizi: Array.isArray(parsed.servizi) ? parsed.servizi : [],
        temi_chiave: Array.isArray(parsed.temi_chiave) ? parsed.temi_chiave : [],
        topic: String(scrapedData.bodyText || "").slice(0, 4000),
      });
      parsed.professione = detected ? detected.id : null;
    } else {
      parsed.professione = modelSlug;
    }
    parsed.professione_label = typeof parsed.professione_label === "string"
      ? parsed.professione_label.trim().slice(0, 60)
      : "";
    if (parsed.professione !== "altro") parsed.professione_label = "";

    return new Response(JSON.stringify({ success: true, brandProfile: parsed, testiDalSito, riscritte: pulito.riscritte }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("analyze-brand error:", e);
    // Mai il messaggio tecnico («Gemini API error: 503») a vista: una frase
    // in italiano con cosa fare (revisione v5, «Messaggi tecnici a vista»).
    return new Response(JSON.stringify({ error: "L'analisi del sito non è riuscita adesso. Riprova tra un minuto o compila i campi a mano." }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
