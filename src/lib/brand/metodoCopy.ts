// Metodo per scrivere caroselli e post: le regole della Short Form Academy
// di Kallaway (corso letto riga per riga il 07/11/2026; manuale nel vault,
// wiki/concepts/metodo-contenuti-organici-kallaway.md) più le regole di
// Attilio. Prende il posto del vecchio prompt «$100M Playbook»: il copy
// usciva senza un'idea dietro, perché si scriveva l'hook prima di sapere
// che cosa dire.
//
// Ordine di lavoro del corso: format → idea (seed, convinzione comune,
// contrarian take, prove) → hook → corpo → CTA. Poi un giudice vota il
// testo e, sotto la soglia, lo si riscrive una volta.
//
// File PURO, specchiato in supabase/functions/_shared/brand/metodoCopy.ts.

export type Pubblico = 'B2C' | 'B2B';

export type BrandPerPubblico = {
  avatar_type?: string | null;
  target_pazienti?: string | null;
};

// Mestieri e strutture sanitarie: se il target è fatto solo di questi, i
// post parlano ai titolari, anche con avatar_type rimasto al default B2C.
const TARGET_PROFESSIONISTI = /\b(fisioterapist|osteopat|nutrizionist|dietist|chiropratic|logopedist|psicolog|podolog|massoterapist|chinesiolog|dentist|odontoiatr|medici|titolari|colleghi|personal trainer|professionisti (sanitari|della salute)|poliambulator|cliniche|studi (medici|sanitari|dentistici|di fisioterapia|di osteopatia)|centri (medici|sanitari|di fisioterapia|di riabilitazione))/i;
const TARGET_PERSONE = /\b(pazient|persone|chi (ha|soffre|vuole|cerca|fa)|donne|uomini|mamme|neomamme|anzian|over\s?\d|sportiv|runner|atlet|bambin|ragazz|famiglie|lavorator)/i;

/**
 * A chi parlano i post. B2B scelto nel kit vince; altrimenti decide il
 * target: GestioMed («Fisioterapisti, osteopati e poliambulatori») era
 * rimasto B2C di default e il copy parlava ai pazienti degli studi.
 */
export function pubblicoDelBrand(b: BrandPerPubblico | null | undefined, richiesto?: string): Pubblico {
  if (b?.avatar_type === 'B2B') return 'B2B';
  const target = String(b?.target_pazienti || '');
  if (TARGET_PROFESSIONISTI.test(target) && !TARGET_PERSONE.test(target)) return 'B2B';
  if (b?.avatar_type === 'B2C') return 'B2C';
  return richiesto === 'B2B' ? 'B2B' : 'B2C';
}

export type Formato = {
  id: string;
  nome: string;
  /** Il «punto di partenza» che fa riconoscere il format. */
  partenza: string;
  /** Le parti in ordine, dalla seconda slide alla penultima. */
  parti: string[];
  /** Il secret sauce: cosa lo fa funzionare. */
  segreto: string;
  /** Schemi di copertina presi dagli hook vincenti del corso. */
  copertine: string[];
  cta: string;
};

// Solo format educativi: per un servizio sanitario o un gestionale si
// compra per fiducia, e la fiducia la costruiscono questi (corso, 6.2).
// Case study e storie personali restano fuori finché il brand non dà casi
// veri: il corso vieta le prove inventate.
export const FORMATI: Formato[] = [
  {
    id: 'errore',
    nome: 'Errore comune',
    partenza: 'un errore che il lettore fa senza saperlo',
    parti: ["l'errore, detto in concreto come lo fa lui", 'perché è un errore (il meccanismo; con il suo nome solo se ne ha uno vero del mestiere)', "l'alternativa, con un primo passo da fare oggi"],
    segreto: "abbastanza specifico da importare, abbastanza nuovo da non essere già sentito; dire sempre PERCHÉ è un errore",
    copertine: ['La cosa peggiore che puoi fare per [X] è [abitudine comune]', 'Stai facendo [X] nel modo sbagliato', 'Smetti di [abitudine comune] se [situazione]'],
    cta: 'salva, oppure commenta una parola per una risposta sul tuo caso',
  },
  {
    id: 'problema',
    nome: 'Problema e soluzione',
    partenza: 'un problema che il lettore sente ogni giorno',
    parti: ['il problema, fatto sentire con una scena precisa della sua giornata', 'perché le soluzioni solite non bastano', 'la soluzione, con il motivo per cui funziona', 'cosa cambia quando lo risolve'],
    segreto: 'far sentire il dolore, un lettore molto preciso, una soluzione diversa da quelle già sentite',
    copertine: ['Se [problema preciso], fai solo questo', 'Il motivo per cui [sintomo] è [causa precisa]', 'Il modo più veloce per [risultato]'],
    cta: 'commenta una parola per avere informazioni',
  },
  {
    id: 'spiegazione',
    nome: 'Spiegazione',
    partenza: 'un fatto o un meccanismo che il lettore non conosce',
    parti: ['il fatto più interessante, subito', 'il meccanismo in parole semplici, con una metafora', 'cosa significa per lui', 'cosa farne'],
    segreto: "o sei il primo o sei unico: un'idea mai sentita o una presa di posizione contro il pensiero comune",
    copertine: ['[Fatto sorprendente]. Ecco cosa significa per te', '[Sintomo] non viene da dove pensi', 'Non è [causa ovvia]. È [causa vera]'],
    cta: 'commenta una parola per una risposta sul tuo caso, oppure segui',
  },
  {
    id: 'tutorial',
    nome: 'Tutorial',
    partenza: 'un risultato da ottenere passo per passo',
    parti: ['il risultato e quanto ci vuole', 'passo 1', 'passo 2', 'passo 3', "l'errore che rovina tutto"],
    segreto: 'un tutorial breve serve a farsi salvare: passaggi densi, numerati, eseguibili',
    copertine: ['Come [risultato] in [tempo breve]', '[Risultato] in [numero] passaggi'],
    cta: 'salva il carosello per rifarlo con calma',
  },
  {
    id: 'lista',
    nome: 'Lista',
    partenza: 'una lista di opzioni per un problema',
    parti: ['la voce più forte e meno ovvia', 'la seconda voce', 'la terza voce'],
    segreto: "ogni voce deve contare; la prima è la più sorprendente, perché se è ovvia il resto non lo legge nessuno; niente voci messe lì per fare numero",
    copertine: ['[Numero] [cose] per [risultato] che nessuno ti dice', 'Lascia perdere [soluzione solita]: ecco [numero] alternative'],
    cta: 'salva oppure commenta una parola',
  },
  {
    id: 'confronto',
    nome: 'A contro B',
    partenza: 'due modi di fare la stessa cosa: uno ovvio che non funziona, uno non ovvio che funziona',
    parti: ['cosa sono A e B, il prima possibile', 'la differenza non ovvia', 'cosa succede con A, cosa succede con B', 'come passare a B'],
    segreto: "il confronto è il motivo per cui si legge: mostrare in fretta la differenza non ovvia, così il lettore capisce che fa A e vorrebbe B",
    copertine: ['[A] contro [B]', 'Non fare [X] è male. Farlo così è peggio. Farlo così è giusto'],
    cta: 'commenta una parola per capire se fai A o B',
  },
  {
    id: 'domanda',
    nome: 'Domanda e risposta',
    partenza: 'una domanda che il lettore si fa già',
    parti: ['la domanda, esplicita', "l'inizio della risposta, non ovvio", 'il perché', 'cosa fare'],
    segreto: 'una domanda giusta per il lettore e una risposta che non inizia come se l\'aspetta',
    copertine: ['È normale che [situazione]?', 'Quanto [dubbio concreto]?', 'Perché [cosa che non torna]?'],
    cta: 'commenta una parola per la risposta sul tuo caso',
  },
  {
    id: 'livelli',
    nome: 'Tre livelli',
    partenza: 'tre modi di fare la stessa cosa, dal peggiore al migliore',
    parti: ['livello 1: quello che fa quasi tutti (ci si riconosce)', 'livello 2', 'livello 3: quello che fa chi ottiene il risultato', 'come salire di livello'],
    segreto: 'il livello 1 è quello che il lettore considera normale; in ogni livello qualcosa a cui non avrebbe pensato, con il tuo parere',
    copertine: ['Tre livelli di [X]', 'Da principiante a esperto: [X]'],
    cta: 'commenta il tuo livello con una parola e ti dico il passo dopo',
  },
  {
    id: 'scenario',
    nome: 'Scenario',
    partenza: "un'ipotesi: «se arrivasse da noi qualcuno con [situazione], faremmo questo»",
    parti: ['lo scenario, preciso e riconoscibile', 'cosa faremmo e perché, in un modo che non si aspetta', 'il primo passo che può fare anche lui', 'quando serve il professionista'],
    segreto: 'mostra la competenza senza un caso vero: situazione estrema, soluzione semplice e non ovvia',
    copertine: ['Se avessi [situazione], farei solo questo', 'Cosa farei io con [situazione] in [tempo]'],
    cta: 'commenta una parola per parlarne',
  },
];

export function formatoPerId(id: unknown): Formato | null {
  const k = String(id || '').trim().toLowerCase();
  // Il modello a volte scrive il nome («Errore comune») invece dell'id.
  return FORMATI.find((f) => f.id === k || f.nome.toLowerCase() === k) ?? null;
}

/** Come si distribuiscono le parti del format su N slide (copertina e CTA comprese). */
export function pianoSlide(f: Formato, n: number): string[] {
  const tot = Math.max(2, Math.min(10, Math.round(n) || 5));
  const interne = tot - 2;
  const piano = ['copertina: l\'hook'];
  for (let i = 0; i < interne; i++) {
    if (i < f.parti.length) piano.push(f.parti[i]);
    else piano.push(i === interne - 1 ? 'il payoff: «Quindi: non X, fai Y»' : 'una prova o un esempio in più sul punto prima');
  }
  // Con poche slide le parti in eccesso si fondono nell'ultima interna.
  if (interne > 0 && f.parti.length > interne) {
    piano[piano.length - 1] = f.parti.slice(interne - 1).join(' + ');
  }
  piano.push('CTA');
  return piano;
}

export type ContestoMetodo = {
  pubblico: Pubblico;
  /** «i pazienti», «i clienti», «gli studi»: come si chiama chi legge. */
  lettori: string;
  sanitario: boolean;
  /**
   * Revisione 15: come si allargano le cause per chi pubblica («l'alimentazione
   * può essere una delle cause»). Senza, l'esempio di sempre sul collo.
   */
  unaCausa?: string | null;
  /** «studio», «centro», «palestra»: dove lavora chi pubblica (revisione 15). */
  luogo?: string | null;
  /** Un'ovvietà del mestiere di chi pubblica, al posto di «muoviti di più» (revisione 15). */
  ovvieta?: string | null;
};

/** Regole del corso + regole di Attilio, per il prompt di sistema. */
export function regoleMetodo(c: ContestoMetodo): string {
  const aChi = c.pubblico === 'B2B'
    ? `Parli al titolare o al professionista (${c.lettori}): i suoi problemi sono tempo, soldi, agenda, collaboratori, pazienti persi. Mai consigli di salute ai pazienti.`
    : `Parli alla persona che ha il problema (${c.lettori}), con il tu: sintomi, giornata, cosa non riesce più a fare. Mai al professionista, mai parole come marketing, fatturato, posizionamento.`;
  const terapista = c.sanitario && c.pubblico === 'B2C'
    ? `\n- Il post non deve MAI dire o far capire che si può fare a meno del professionista o ${c.luogo === 'centro' ? 'del centro' : c.luogo === 'palestra' ? 'della palestra' : 'dello studio'} (esercizi, app o video «al posto» della terapia). Criticare una pratica va bene; il professionista resta la persona giusta a cui chiedere.\n- La contrarian take non smentisce mai una causa medica («non è l'orecchio», «la pressione non c'entra»): allarga le cause («non è solo l'orecchio: ${c.unaCausa && c.unaCausa !== 'il collo (o la zona che tratti) può essere una delle cause' ? c.unaCausa : 'anche il collo può contare'}, e si valuta in visita»).\n- Linguaggio da benessere e vita quotidiana, non da cartella clinica.`
    : '';
  return `=== METODO (Short Form Academy di Kallaway): ORDINE DI LAVORO ===
1. FORMAT per primo: il modo in cui l'informazione è organizzata (errore, lista, confronto…). Si riconosce in 3 secondi.
2. IDEA prima di scrivere: un seed di una riga, la CONVINZIONE COMUNE del lettore (A) e la tua CONTRARIAN TAKE (B), 2-3 fatti veri che la provano, un esempio con una persona normale.
3. HOOK (copertina) solo quando l'idea c'è.
4. CORPO: le prove, nell'ordine del format.
5. CTA: una sola.

=== A CHI PARLI ===
${aChi}
Nella prima frase della copertina il lettore deve capire che parla di lui: il target o la sua situazione detti subito.

=== CONTRARIAN TAKE (il cuore del post) ===
- Una cosa che credi vera e che il lettore non sa, dimostrabile in meno di un minuto di lettura.
- Contrasto massimo fra quello che crede (A) e quello che sai tu (B): «tutti fanno A, ma è B».
- Test: se chiunque nella nicchia potrebbe scriverla, scartala e cercane un'altra. Ovvietà come «${c.ovvieta || 'muoviti di più'}», «ascolta il tuo corpo», «affidati a professionisti», «la prevenzione è importante», «organizzati meglio» sono vietate come idea centrale.

=== HOOK = COPERTINA (on target curiosity loop) ===
- Contesto rapido + contrasto, dichiarato («Smetti di X, fai Y») o implicito.
- Apri dal risultato che vuole o dal dolore che ha, mai dal termine tecnico.
- Il tu, non l'io. Parole da terza media, il minimo di parole, una sola lettura possibile (test dell'ambiguità).
- Deve aprire UNA domanda precisa nella testa del lettore, e il carosello deve chiuderla.
- Il titolo di copertina è un «title text»: dice il beneficio, il soggetto in 2-3 parole, la lezione, la domanda centrale o le etichette A/B.
- Allineamento massimo: copertina, foto e prima riga della caption dicono la stessa cosa.
- Vietati: «non ci crederai», «storia pazzesca», «secondo me», «sapevi che», «il tuo corpo ti sta parlando», «X cose che non sai», «non sottovalutare», «la verità su», «attenzione!», domande generiche tipo «ti è mai capitato?».

=== CORPO ===
- Speed to value: la slide 2 dà già una verità non ovvia. Niente riscaldamento, niente «in questo carosello vedremo».
- L'avvocato: la copertina è la tesi, ogni slide porta una prova (fatto, esempio, meccanismo). 2-3 blocchi di prova bastano.
- Distanza minima: ogni frase dice la cosa più vicina a quella prima. Niente salti.
- Lean in / snap back: descrivi in concreto cosa fa di solito il lettore, poi «Ma è proprio questo che…», poi «Invece…».
- Se il meccanismo ha un nome vero del mestiere, quello che un collega troverebbe sui libri, dallo («Si chiama…»); mai inventare nomi, sindromi o etichette da marketing («collo di bottiglia amministrativo», «gestione attiva dell'agenda»). Nel dubbio non dare nessun nome: spiega il meccanismo a parole. Di' perché funziona in una frase a sé.
- Repeater: il punto chiave si dice due volte, con il termine e con una metafora semplice.
- Re-hook a metà con «ma in realtà», «il punto è che».
- Payoff prima della CTA: «Quindi: non X. Fai Y.»
- Walkaway value: almeno una cosa concreta, piccola, da fare o da capire subito.

=== STILE ===
- Frasi di circa 8 parole, voce attiva, niente subordinate lunghe, niente parentesi.
- Ritmo frastagliato: alterna frasi brevi e medie. Ogni frase va a capo (\\n) dentro il testo della slide.
- Mai la stessa parola in due frasi di fila.
- Scrivi a una persona sola, come a un amico che ha lo stesso problema. Prima il terreno comune, poi la novità.
- Ogni frase deve valere 100 euro: se la togli e non cambia niente, toglila.
- Italiano corretto e naturale. Niente lineette lunghe, niente emoji nelle slide, niente parole inglesi se c'è quella italiana (posto libero, non slot; disdetta, non no-show; richiamo, non follow-up).

=== PROVE E NUMERI ===
- Numeri, percentuali, casi, studi, prezzi, durate: SOLO se sono nel brand kit o nel topic. Mai inventarli, nemmeno «tondi».
- Le prove si buttano lì di lato («quando lo facciamo ${c.luogo === 'centro' ? 'nel centro' : c.luogo === 'palestra' ? 'in palestra' : 'in studio'}…»), non si sbandierano.
- Le opinioni si dichiarano come opinioni.
- Mai promettere guarigioni o risultati garantiti.${c.sanitario ? '\n\n' + REGOLA_CLAIM : ''}

=== CTA ===
- UNA sola, nativa: un'estensione del valore appena dato, mai incollata.
- Ordine di preferenza: commenta una parola per ricevere qualcosa legato al post (solo se il brand lo può davvero mandare: una risposta, una spiegazione sul suo caso, la guida dei passaggi appena visti) > commenta una parola per informazioni > salva (tutorial e liste) > segui (solo se non c'è di meglio).
- Vietati «tagga un amico» e «commenta la tua opinione».
- Vendita diretta (prenota, chiama) solo se il post annuncia una novità del brand, o se il brand ha solo CTA dirette approvate.

=== CAPTION ===
- La prima riga è l'hook e funziona da sola, senza la foto; nomina il tema e il lettore.
- Poi 2-3 paragrafi brevi che aggiungono (non ripetono) il perché e il passo pratico, poi la CTA.

=== REGOLE DI ATTILIO ===
- Le parole dei clienti battono quelle del sito: usa le frasi vere quando ci sono.
- Mai «sbloccare» (né i pazienti, né le articolazioni, né i risultati): si aiuta, si risolve in meno tempo, si ottengono più risultati.${terapista}`;
}

export type Brief = {
  formato: string;
  seed: string;
  convinzione_comune: string;
  contrarian_take: string;
  fatti: string[];
  esempio: string;
  emozione: string;
  domanda_hook: string;
  copertine_alternative: string[];
};

/** Il brief da compilare prima delle slide, nello stesso JSON. */
export const SCHEMA_BRIEF = `"brief": {
    "formato": "id del format scelto",
    "seed": "l'idea in una riga",
    "convinzione_comune": "cosa crede o fa di solito il lettore (A), in concreto",
    "contrarian_take": "cosa sai tu che lui non sa (B), in una frase",
    "fatti": ["2-3 fatti veri che provano B, presi dal tuo mestiere o dal brand kit"],
    "esempio": "una persona normale del target in una situazione precisa",
    "emozione": "l'emozione che deve provare leggendo",
    "domanda_hook": "la domanda che la copertina apre nella sua testa",
    "copertine_alternative": ["altre 3 copertine possibili, ognuna di un tipo diverso"]
  }`;

export function elencoFormati(): string {
  return FORMATI.map((f) => `- ${f.id} («${f.nome}»): parte da ${f.partenza}. Parti in ordine: ${f.parti.join(' → ')}. Funziona se: ${f.segreto}. Copertine: ${f.copertine.map((c) => `«${c}»`).join(', ')}.`).join('\n');
}

export function bloccoFormato(f: Formato, n: number): string {
  const piano = pianoSlide(f, n);
  return `=== FORMAT: ${f.nome.toUpperCase()} (${f.id}) ===
Punto di partenza: ${f.partenza}.
Cosa lo fa funzionare: ${f.segreto}.
Schemi di copertina (adattali, non copiarli parola per parola): ${f.copertine.map((c) => `«${c}»`).join(', ')}.
Piano delle ${piano.length} slide:
${piano.map((p, i) => `${i + 1}. ${p}`).join('\n')}
CTA adatta: ${f.cta}.`;
}

// ── Cose da non dire: promesse che un profilo sanitario non pubblica ──
//
// Revisione del reparto social, 09/11/2026: il generatore legge meglio il sito
// e ne porta le promesse nei contenuti («risoluzione duratura», «senza
// farmaci», «i tuoi sbandamenti spariranno»). Qui c'è la lista di base, uguale
// per tutti i profili sanitari; il brand aggiunge le sue nel Brand Kit («Cose
// da non dire», campo parole_da_evitare).
//
// «Risolvere» come verbo resta: è la parola che la regola di Attilio indica al
// posto di «sbloccare» («si risolve in meno tempo»). È una promessa solo
// quando è rivolta a chi legge («Risolvi i tuoi dolori cervicali», la CTA
// segnalata dal reparto) o con «definitivamente», «per sempre», «duraturo».

// Rev8: pezzi per «chili, centimetri o taglie accanto a un tempo».
const NUMERO_RISULTATO = String.raw`(?:\d+(?:[.,]\d+)?|un|uno|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|dodici|quindici|venti|qualche|poch[ei])`;
const UNITA_RISULTATO = String.raw`(?:chil[oi]|chilogramm[oi]|kg|centimetr[oi]|cm|tagli[ae])(?![a-zA-ZÀ-ÖØ-öø-ɏ])`;
const TEMPO_RISULTATO = String.raw`\b(?:in|entro|dopo|per)\s+(?:sol[ie]\s+|appena\s+|meno\s+di\s+)?(?:\d+|un[oa]?|un'|due|tre|quattro|cinque|sei|sette|otto|dieci|dodici|poch[ei]|qualche)\s*(?:giorn[oi]|settiman[ae]|mes[ei]|sedut[ae]|ann[oi])(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\bal\s+mese\b|\ba\s+settimana\b|\bentro\s+(?:l'estate|natale|pasqua|le\s+feste)\b|\bprima\s+(?:dell'estate|della\s+prova\s+costume|di\s+natale|delle\s+feste|delle\s+vacanze|del\s+matrimonio)\b|\bper\s+(?:l'estate|natale|la\s+prova\s+costume)\b`;
const METODO_RISULTATO = String.raw`\bcon\s+(?:il\s+|questo\s+)?(?:nostro\s+|mio\s+)?(?:metodo|percorso|programma|protocollo)\b`;

/** [regola, cosa promette]. Niente lookbehind: questo file gira anche nel browser. */
const CLAIM_SANITARI: [RegExp, string][] = [
  [/\bguar(?:ir|isc|igion)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bguarit[oaie]\b|\bmiracol[a-zA-ZÀ-ÖØ-öø-ɏ]*/giu, 'promessa di guarigione'],
  [/\bgarant[a-zA-ZÀ-ÖØ-öø-ɏ]+|\bgaranzi[a-zA-ZÀ-ÖØ-öø-ɏ]+|\b100\s?%/giu, 'risultato garantito'],
  [/\bdefinitiv[a-zA-ZÀ-ÖØ-öø-ɏ]+|\bper sempre\b|\buna volta per tutte\b|\bduratur[a-zA-ZÀ-ÖØ-öø-ɏ]+|\bpermanent[a-zA-ZÀ-ÖØ-öø-ɏ]+/giu, 'risultato promesso per sempre'],
  [/\bsenza\s+(?:più\s+|piu\s+|dover\s+|ricorrere\s+a(?:i|lla|gli)?\s+|bisogno\s+di\s+|prendere\s+|assumere\s+|l'uso\s+di\s+){0,2}(?:i\s+|gli\s+|le\s+)?(?:farmac|medicin|antidolorific|antinfiammator|pastigli|operazion|chirurgi|bisturi|infiltrazion)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfarmaci\s+inutili\b/giu, '«senza farmaci» o «senza operazione»'],
  [/\b(?:spar(?:ir|isc)|scompar|svan(?:ir|isc))[a-zA-ZÀ-ÖØ-öø-ɏ]*|\b(?:d[iì]'?|dire|dici|dirai|direte)\s+addio\s+(?:a|al|ai|alla|alle|agli|all')\s*(?:(?:tuo|tuoi|tua|tue|quel|quei|quella|quelle|questo|questi|questa|queste)\s+)?(?:dolor|mal\b|male\b|sintom|vertigin|fastidi|sbandament|tension|infiammazion|problem|cervical|emicrani|cefale|rigidit|contrattur|mal\s+di|acciacch|lombalgi|sciatic|chil|kg)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\belimin[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+(?:definitivamente\s+)?(?:(?:il|i|la|le|lo|gli|ogni|tuo|tuoi|tua|tue|quei|quel|quella|quelle|questi|questo|questa|queste)\s+|l'){1,2}(?:dolor|mal\b|sintom|vertigin|fastidi|sbandament|tension|infiammazion|problem)[a-zA-ZÀ-ÖØ-öø-ɏ]*/giu, 'sintomi che spariscono'],
  // Revisione v6: il risultato al passato, raccontato come fatto («Dopo 3
  // sedute il dolore è sparito», «Vertigini sparite in una settimana»,
  // «Grazie al trattamento non ho più dolore»).
  [/\bsparit[oaie]\b|\bscompars[oaie]\b|\bsvanit[oaie]\b|\b(?:dolor[ei]|mal\s+di\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+|fastidi[oi]?|vertigini|sintom[oi])\s+(?:è|sono|era|erano)\s+(?:completamente\s+|del\s+tutto\s+)?passat[oaie]\b|\bnon\s+(?:ho|hai|avrai|sento|senti|sentirai|avverto|soffro|soffrirai)\s+più\s+(?:(?:nessun|alcun)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+|il\s+|la\s+|i\s+|le\s+|di\s+)?(?:dolor|mal\b|male\b|mal\s+di|fastidi|sintom|vertigin|formicol|rigidit|emicrani|cefale)[a-zA-ZÀ-ÖØ-öø-ɏ]*/giu, 'sintomi che spariscono'],
  [/\brisolv(?:i|erai)\s+(?:subito\s+|finalmente\s+)?(?:(?:il|i|la|le|lo|gli)\s+)?(?:tuo|tuoi|tua|tue)\b/giu, 'risultato promesso a chi legge'],
  // Revisione v5 (02/12/2026): «Risolvi il dolore al collo o lo nascondi?» in
  // copertina, «torni a muoverti libero», «ritrovare il movimento senza fatica».
  [/\brisolv(?:i|erai)\s+(?:subito\s+|finalmente\s+|davvero\s+)?(?:il\s+|i\s+|la\s+|le\s+|lo\s+|gli\s+|l'\s*)(?:dolor|mal\b|male\b|sintom|vertigin|cervical|fastidi|tension|problem|rigidit|sbandament|contrattur|infiammazion|mal\s+di)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btorn(?:i|erai)\s+a\s+(?:muoverti|camminare|girare|correre|allenarti|dormire|vivere)\s+(?:liber[a-zA-ZÀ-ÖØ-öø-ɏ]*|come\s+prima|senza\s+(?:dolore|fastidi[a-zA-ZÀ-ÖØ-öø-ɏ]*|paura|limiti))|\britrov(?:i|erai|are)\s+(?:il\s+movimento|la\s+libert[àa]|la\s+mobilit[àa]|il\s+benessere)\s+senza\s+(?:fatica|dolore|limiti)/giu, 'risultato promesso a chi legge'],
  // Revisione v6: la promessa al futuro («Starai meglio.», «ti sentirai
  // meglio»): il copione dei virali toglieva «se seguirai questo profilo» e
  // lasciava «Starai meglio.».
  // «subito meglio» ha già la sua regola (tempi promessi): qui non si ripete.
  [/\bstarai\s+(?:molto\s+|presto\s+|finalmente\s+|davvero\s+|di\s+nuovo\s+)?(?:meglio|bene|benissimo)\b|\bti\s+sentirai\s+(?:molto\s+|presto\s+|finalmente\s+|davvero\s+|di\s+nuovo\s+)?(?:meglio|bene|benissimo|rinat[a-zA-ZÀ-ÖØ-öø-ɏ]*|liber[a-zA-ZÀ-ÖØ-öø-ɏ]*|come\s+nuov[a-zA-ZÀ-ÖØ-öø-ɏ]*|legger[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\bsentirai\s+(?:subito\s+)?(?:meno\s+dolore|la\s+differenza)\b|\btornerai\s+a\s+stare\s+bene\b/giu, 'risultato promesso a chi legge'],
  [/\bin\s+(?:sol[ie]\s+|appena\s+|meno\s+di\s+)?(?:\d+|una?|due|tre|quattro|cinque|sei|poch[ei])\s+(?:sedut[ae]|trattament[oi]|incontr[oi])\b|\b(?:già\s+|fin\s+)?dalla\s+prima\s+seduta\b|\bsubito\s+meglio\b|\bsollievo\s+immediato\b|\brisultat[oi]\s+immediat[oi]\b|\b(?:riduzione\s+del\s+numero\s+di|ridurre\s+il\s+numero\s+di|meno)\s+sedute\b/giu, 'tempi o numero di sedute promessi'],
  // Revisione v6, rev8: l'esito dato per certo, anche senza le parole della
  // guarigione («Solo rinforzando la struttura puoi smettere di avere
  // ricadute», «torni a correre», «solo così…»). Una condizione davanti
  // («quando torni a correre», «se smetti di…») lo rende un consiglio: si salta
  // in claimSanitari (CONDIZIONE_PRIMA).
  [/\b(?:smetti|smetterai|smettete|smetterete|(?:puoi|potrai|potete|potrete|riesci\s+a|riuscirai\s+a)\s+smettere)\s+di\s+(?:avere|soffrire|sentire|provare|convivere|svegliarti|rinunciare|stare\s+male)\b|\b(?:torni|tornerai|ritorni|ritornerai|riprendi|riprenderai|ricominci|ricomincerai|(?:puoi|potrai|potete|potrete|riesci\s+a|riuscirai\s+a)\s+(?:tornare|ritornare|riprendere|ricominciare))\s+a\s+(?:correre|camminare|allenarti|giocare|dormire|lavorare|muoverti|nuotare|sciare|ballare|guidare|vivere|sollevare|piegarti|girarti|fare\s+sport|fare\s+tutto|stare\s+bene)\b|\bsolo\s+(?:così|cosi|in\s+questo\s+modo|con\s+(?:questo|questa|il\s+nostro|il\s+mio)\s+(?:metodo|percorso|esercizio|trattamento|programma))(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\bsolo\s+(?!quando\b|secondo\b)[a-zA-ZÀ-ÖØ-öø-ɏ]{3,}(?:ando|endo)\b|\bl'unic[oa]\s+(?:modo|strada|soluzione|cosa\s+che\s+funziona)\s+(?:per|di|che)\b/giu, 'esito dato per certo'],
  // Chili, centimetri o taglie accanto a un tempo o al «nostro metodo»
  // («perdere 5 chili in un mese», «Perdere cinque chili con il nostro metodo»):
  // come «guarire in 3 sedute».
  [new RegExp(String.raw`\b${NUMERO_RISULTATO}\s+${UNITA_RISULTATO}[^.!?\n]{0,40}?(?:${TEMPO_RISULTATO}|${METODO_RISULTATO})|(?:${TEMPO_RISULTATO})[^.!?\n]{0,40}?\b${NUMERO_RISULTATO}\s+${UNITA_RISULTATO}`, 'giu'), 'risultato con numero e tempo'],
  // Revisione v7: «Vuoi alleggerirti di cinque chili ma le diete non bastano
  // mai?», «Perdi una taglia prima dell'estate»: i chili o le taglie dati come
  // obiettivo a chi legge sono una promessa anche senza un tempo.
  [new RegExp(String.raw`\b(?:perder(?:e|li|ne|ai|ete)?|perdi|perdete|alleggerir(?:e|ti|vi)|alleggerisci|dimagrire|dimagrisci|dimagrirai|smaltir(?:e|li)|smaltisci|buttare\s+giù|butti\s+giù|toglierti|levarti|scendere|scendi|scenderai|calare|cali|calerai)\s+(?:(?:di|almeno|anche|fino\s+a|ben|quei|quelle|i|le|gli|altri|altre)\s+){0,2}${NUMERO_RISULTATO}\s+${UNITA_RISULTATO}`, 'giu'), 'chili o taglie promessi'],
  // Revisione v7: l'esito dato per certo con altre parole: «i tuoi muscoli
  // smetteranno di irrigidirsi», «il dolore smette di tornare», «non tornerà
  // più», «così il peso scende in modo costante», «torni più forte di prima».
  [/\b(?:smetterà|smetteranno)\s+di\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+|\b(?:dolor[ei]|mal\s+di\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+|fastidi[oi]?|sintom[oi]|rigidit[àa]|contrattur[ae]|tension[ei]|blocc(?:o|hi)|crisi|vertigini)\s+(?:smette|smettono)\s+di\s+(?:tornare|ripresentarsi|farsi\s+sentire|esserci)\b|\bnon\s+(?:torner[àa]|torneranno|ritorner[àa]|ritorneranno|si\s+ripresenter(?:à|anno))\s+più(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\bse\s+ne\s+andr(?:à|anno)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\b(?:il\s+)?peso\s+(?:scende|cala|diminuisce|si\s+abbassa|scenderà|calerà|diminuirà)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\b(?:torn|ritorn)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:a\s+essere\s+)?più\s+(?:forte|in\s+forma|agile|san[oa]|efficiente|resistente)\s+(?:di|che)\s+prima\b/giu, 'esito dato per certo'],
  // Revisione v7: «per risultati concreti»: vantare il risultato è già una promessa.
  [/\brisultat[oi]\s+(?:concret|real|visibil|tangibil|cert|sicur|rapid|veloc|straordinar|incredibil|eccezional|stabil|misurabil)[a-zA-ZÀ-ÖØ-öø-ɏ]*/giu, 'risultati promessi'],
  // Prova delle dieci generazioni (08/12 sera): il modello evita le frasi
  // delle note ma ne scrive di vicine. Caroselli usciti tutti verdi con
  // «Il movimento mirato insegna alla schiena a sostenerti senza fatica»,
  // «Così impari a sostenerti senza contrarti. E la rigidità lascia spazio
  // alla mobilità», «La terapia manuale scioglie la tensione accumulata».
  // Il risultato dato per certo: insegnare o permettere di fare qualcosa
  // «senza fatica / fastidi / contrarti»; «così impari / il collo impara»;
  // il sintomo che «lascia spazio»; un trattamento che scioglie, elimina,
  // toglie o restituisce. Con «può», «aiuta a» o una condizione davanti no.
  [/(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:insegn|impar|permett|consent)[a-zA-ZÀ-ÖØ-öø-ɏ]*[^.!?\n]{0,60}?\bsenza\s+(?:più\s+)?(?:fatica|fastidi[oi]?|dolor[ei]|male|contrar[a-zA-ZÀ-ÖØ-öø-ɏ]*|irrigid[a-zA-ZÀ-ÖØ-öø-ɏ]*|bloccar[a-zA-ZÀ-ÖØ-öø-ɏ]*|tension[ei]|rigidit[àa]|limiti)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:così|cosi)\s+(?:(?:il|la|lo|i|le|gli|tuo|tua|tuoi|tue)\s+){0,2}(?:(?!(?:può|puo|possono|potr[a-zA-ZÀ-ÖØ-öø-ɏ]*|aiut[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ]))[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+)?(?:impar[aoi][a-zA-ZÀ-ÖØ-öø-ɏ]*|ritrov[aio][a-zA-ZÀ-ÖØ-öø-ɏ]*|recuper[aio][a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\b(?:rigidit[àa]|dolor[ei]|tension[ei]|fastidi[oi]?|contrattur[ae]|blocc(?:o|hi))\s+(?:lascia|lasciano|lascerà|lasceranno)\s+(?:il\s+)?(?:spazio|posto)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\b(?:terapia\s+manuale|riabilitazione|fisioterapia|osteopatia|trattament[oi]|percors[oi]|metodo|eserciz[io]\s+(?:mirat|specific|terapeutic)[a-zA-ZÀ-ÖØ-öø-ɏ]*|moviment[oi]\s+(?:mirat|specific|giust)[a-zA-ZÀ-ÖØ-öø-ɏ]*|lavoro\s+(?:mirato|specifico))\s+(?:(?!(?:non|può|puo|possono|potrebbe|potrebbero|aiut[a-zA-ZÀ-ÖØ-öø-ɏ]*|per)(?![a-zA-ZÀ-ÖØ-öø-ɏ]))[a-zA-ZÀ-ÖØ-öø-ɏ']+\s+){0,2}?(?:scioglie|sciolgono|scioglierà|elimina|eliminano|eliminerà|toglie|tolgono|toglierà|risolve|risolvono|risolverà|libera|liberano|restituisce|restituiscono|ridà|ridanno|ripristina|ripristinano|cancella|cancellano|azzera|azzerano)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'esito dato per certo'],
  // Rev8, dal ramo fix/rev8-avvio: «Il movimento senza dolore come base…» nei
  // titoli dei Trend, «muoverti senza fastidi», «trattamento indolore»:
  // promette che non farà male o che il dolore passa. Solo accanto a un gesto,
  // al movimento o a un trattamento: «rigidità anche senza dolore» descrive.
  // Note revisione v9: anche accanto a un esame o a una visita («L'esame si fa
  // senza alcun fastidio per te»); con «alcun», «nessun», «il minimo» è una
  // promessa in qualunque frase, come «non sentirai dolore».
  [/(?:\b(?:muov[a-zA-ZÀ-ÖØ-öø-ɏ]*|moviment[oi]|cammin[a-zA-ZÀ-ÖØ-öø-ɏ]*|corr(?:i|ere|erai)|dorm[a-zA-ZÀ-ÖØ-öø-ɏ]*|allen[a-zA-ZÀ-ÖØ-öø-ɏ]*|vivere|vivi|vivrai|vita|giornat[ae]|nott[ei]|alzarti|piegarti|girarti|gioc[a-zA-ZÀ-ÖØ-öø-ɏ]*|lavor[a-zA-ZÀ-ÖØ-öø-ɏ]*|sport|sedut[ae]|trattament[oi]|terapi[ae]|metodo|percors[oi]|eserciz[a-zA-ZÀ-ÖØ-öø-ɏ]*|guid(?:are|i)|esam[ei]|visit[ae]|ecografi[a-zA-ZÀ-ÖØ-öø-ɏ]*|preliev[oi]|controll[oi]|procedur[ae]|manovr[ae]|massaggi[a-zA-ZÀ-ÖØ-öø-ɏ]*|agopuntur[a-zA-ZÀ-ÖØ-öø-ɏ]*|infiltrazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|iniezion[a-zA-ZÀ-ÖØ-öø-ɏ]*|si\s+fa|si\s+fanno|si\s+svolg[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ']+\s+){0,2}senza\s+(?:più\s+|piu\s+)?(?:(?:il|i|alcun[oa]?|nessun[oa]?|il\s+minimo|troppo|troppi)\s+)?(?:dolor[ei]|male|fastidi[oi]?)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\bindolor[ei]\b|\bsenza\s+(?:alcun[oa]?|nessun[oa]?|il\s+minimo|il\s+benché\s+minimo)\s+(?:dolor[ei]|male|fastidi[oi]?)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\bnon\s+(?:sentirai|sentirete|proverai|avvertirai)\s+(?:(?:alcun[oa]?|nessun[oa]?|il\s+minimo)\s+)?(?:dolor[ei]|male|fastidi[oi]?|niente|nulla)(?![a-zA-ZÀ-ÖØ-öø-ɏ]))/giu, 'nessun dolore promesso'],
  // Prova dal vivo del 16/12/2026: «permette al medico di distinguere ogni
  // struttura senza lasciare spazio a dubbi interpretativi». Nessun esame
  // toglie ogni dubbio. «È senza dubbio il momento giusto» è un modo di dire.
  [/\bsenza\s+(?:lasciar[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+)?(?:alcuno?\s+|nessuno?\s+)?(?:spazio|margin[ei]|possibilità)\s+(?:a|ad|ai|agli|per|di|d['’])\s*(?:(?:alcuno?|nessuno?|ogni|eventuali|i|gli)\s+)?(?:dubb|error|incertezz|equivoc|interpretazion)[a-zA-ZÀ-ÖØ-öø-ɏ]*(?:\s+interpretativ[a-zA-ZÀ-ÖØ-öø-ɏ]*)?|\b(?:togli|elimin|cancell|scart)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:ogni|qualsiasi|tutti\s+i)\s+dubb[a-zA-ZÀ-ÖØ-öø-ɏ]*|\b(?:certezza|precisione|sicurezza)\s+assoluta\b|\bassoluta\s+(?:certezza|precisione|sicurezza)\b|\bdiagnosi\s+(?:cert|sicur|infallibil)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\binfallibil[a-zA-ZÀ-ÖØ-öø-ɏ]*/giu, 'certezza promessa'],
];

// Rev8: le regole nuove non ripetono un pezzo già preso da un'altra.
const SENZA_RIPETERE = new Set(['esito dato per certo', 'risultato con numero e tempo', 'nessun dolore promesso', 'chili o taglie promessi', 'risultati promessi']);

/** Una negazione poco prima («non», «nessun», «mai») rende la frase onesta: «il dolore non sparisce da solo». */
const NEGATO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:non|nessun[oa]?|mai|né)(?:[^a-zA-ZÀ-ÖØ-öø-ɏ.!?\n][^.!?\n]{0,24})?$/iu;

// Rev8: «Garanzia di professionalità» è un complimento, non un risultato
// garantito (in una recensione usciva gialla).
const GARANZIA_DI_QUALITA = /^\s+(?:(?:di|della|del|delle|dei|la|una|il|un|sempre|massima|totale|grande|vera|assoluta)\s+){0,2}(?:professionalit|seriet|competenz|qualit|cortesi|gentilezz|pulizi|igien|puntualit|riservatezz|affidabilit|attenzion|cura\b|ascolto|precision|privacy|rispetto|disponibilit|preparazion|esperienz)/iu;
// Rev8: «quando torni a correre», «se smetti di…», «vuoi tornare a…»: con una
// condizione davanti l'esito non è dato per certo.
// La condizione conta solo nella stessa parte di frase: «Se segui il percorso,
// torni a correre» resta una promessa (la virgola chiude la condizione).
const CONDIZIONE_PRIMA = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:quando|se|appena|finché|finche|prima\s+di|dopo\s+che|mentre|aiut[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+a|obiettivo\s+(?:è|e)|vuoi|vorresti|speri|sogni)(?:[^a-zA-ZÀ-ÖØ-öø-ɏ.!?\n,;:][^.!?\n,;:]{0,30})?$/iu;

// Prova dell'08/12 sera: «Molti pensano che dimagrire sia l'unica strada per
// gestire i fastidi» usciva come promessa. È la convinzione che il contenuto
// smentisce: dentro «molti pensano che…», «pensi che…», «il mito è…» non si
// promette niente.
const CREDENZA_PRIMA = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:(?:molti|molte|tanti|tante|in\s+tanti|in\s+molti|la\s+gente|spesso\s+si|si|c'è\s+chi|alcuni|alcune)\s+(?:pensa|pensano|crede|credono|dice|dicono|è\s+convint[a-zA-ZÀ-ÖØ-öø-ɏ]*|sono\s+convint[a-zA-ZÀ-ÖØ-öø-ɏ]*)|(?:pensi|credi|pensavi|credevi|ti\s+hanno\s+detto|ti\s+dicono|senti\s+dire|si\s+sente\s+dire)\s+che|(?:falso\s+)?mito|luogo\s+comune)(?![a-zA-ZÀ-ÖØ-öø-ɏ])[^.!?\n]*$/iu;

export type Claim = { cosa: string; frase: string };

/** Promesse sanitarie trovate in un testo, con le parole esatte. */
export function claimSanitari(testo: string): Claim[] {
  const t = String(testo || '');
  const trovati: Claim[] = [];
  const visti = new Set<string>();
  // Rev8: le due regole nuove non ripetono un pezzo già preso da un'altra
  // («torni a muoverti libero» è già «risultato promesso a chi legge»).
  const presi: [number, number][] = [];
  for (const [re, cosa] of CLAIM_SANITARI) {
    for (const m of t.matchAll(re)) {
      const da = m.index ?? 0;
      const a = da + m[0].length;
      if (SENZA_RIPETERE.has(cosa) && presi.some(([x, y]) => da < y && a > x)) continue;
      const prima = t.slice(Math.max(0, (m.index ?? 0) - 40), m.index ?? 0);
      if (NEGATO.test(prima)) continue;
      if (CREDENZA_PRIMA.test(t.slice(Math.max(0, da - 120), da).split(/[.!?\n]/u).pop() || '')) continue;
      const dopo = t.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 60);
      if (cosa === 'risultato garantito' && GARANZIA_DI_QUALITA.test(dopo)) continue;
      if (cosa === 'nessun dolore promesso' && CONDIZIONE_PRIMA.test(prima)) continue;
      if (cosa === 'esito dato per certo' && (CONDIZIONE_PRIMA.test(prima) || /^[^.!?\n]*\bnon\s+(?:basta|serve|funziona|bastano|servono)\b/iu.test(dopo))) continue;
      const frase = m[0].replace(/\s+/g, ' ').trim();
      const chiave = cosa + '|' + frase.toLocaleLowerCase('it');
      if (visti.has(chiave)) continue;
      visti.add(chiave);
      presi.push([da, a]);
      trovati.push({ cosa, frase });
    }
  }
  return trovati;
}

// ── Cose da non dire: si cerca la radice, non la parola intera ──
//
// Revisione v5 (02/12/2026): con «postura» vietata passavano #posturologia e
// «segnali posturali» nel Competitor. Di ogni parola lunga si tiene la radice
// («postura» → «postur»), che prende tutta la famiglia.

function senzaAccenti(s: string): string {
  return String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it');
}

/** Radice di una parola: le parole oltre i 5 caratteri perdono le vocali finali. */
export function radiceParola(parola: string): string {
  const w = senzaAccenti(parola).replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]/gu, '');
  return w.length > 5 ? w.replace(/[aeiou]+$/u, '') : w;
}

function reVoce(voce: string): RegExp | null {
  const parti = senzaAccenti(voce).split(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u).filter(Boolean);
  if (parti.length === 0) return null;
  const pezzi = parti.map((p) => {
    const r = radiceParola(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return r.length >= 5 && r !== p ? `${r}[a-zA-ZÀ-ÖØ-öø-ɏ]*` : `${r}(?![a-zA-ZÀ-ÖØ-öø-ɏ\\p{N}])`;
  });
  return new RegExp(`(^|[^a-zA-ZÀ-ÖØ-öø-ɏ\\p{N}])(${pezzi.join('[^a-zA-ZÀ-ÖØ-öø-ɏ\\p{N}]+')})`, 'giu');
}

/** Le voci del brand trovate nel testo, con le parole esatte («postura» → «posturologia»). */
export function coseDelBrandTrovate(testo: string, coseDaNonDire: unknown): { voce: string; parole: string }[] {
  const piano = senzaAccenti(testo);
  const lista = Array.isArray(coseDaNonDire) ? coseDaNonDire : [];
  const out: { voce: string; parole: string }[] = [];
  const viste = new Set<string>();
  for (const p of lista) {
    const w = String(p || '').trim();
    if (w.length <= 2) continue;
    const re = reVoce(w);
    if (!re) continue;
    for (const m of piano.matchAll(re)) {
      // Le parole esatte dal testo senza accenti (stesse posizioni del testo «piano»).
      const inizio = (m.index ?? 0) + m[1].length;
      const parole = String(testo || '').normalize('NFD').replace(/\p{M}/gu, '').slice(inizio, inizio + m[2].length);
      const k = `${w}|${m[2]}`;
      if (viste.has(k)) continue;
      viste.add(k);
      out.push({ voce: w, parole });
    }
  }
  return out;
}

/** Le voci del brand («Cose da non dire») che compaiono nel testo, anche come parole della stessa famiglia. */
export function coseDelBrandIn(testo: string, coseDaNonDire: unknown): string[] {
  return [...new Set(coseDelBrandTrovate(testo, coseDaNonDire).map((c) => c.voce))];
}

/**
 * Avvisi per chi pubblica o registra: promesse sanitarie (solo per i profili
 * sanitari) e cose che il brand non dice. Frasi pronte da mostrare.
 */
export function daRivedere(testo: string, opz: { sanitario: boolean; coseDaNonDire?: unknown }): string[] {
  const avvisi = opz.sanitario ? claimSanitari(testo).map((c) => `${c.cosa}: «${c.frase}»`) : [];
  for (const w of coseDelBrandIn(testo, opz.coseDaNonDire)) avvisi.push(`il brand non lo dice: «${w}»`);
  return avvisi;
}

/**
 * Toglie da una lista del Brand Kit (vantaggi, CTA) le voci che sono promesse:
 * prese dal sito, non devono arrivare al modello come «prove» o «azioni
 * approvate».
 */
export function senzaClaim(voci: unknown): { tenute: string[]; tolte: string[] } {
  const tenute: string[] = [];
  const tolte: string[] = [];
  for (const v of Array.isArray(voci) ? voci : []) {
    const t = String(v || '').trim();
    if (!t) continue;
    (claimSanitari(t).length > 0 ? tolte : tenute).push(t);
  }
  return { tenute, tolte };
}

/** Regola per i prompt di ogni generatore (post, storie, reel, copioni, idee). */
export const REGOLA_CLAIM = `=== COSE DA NON DIRE (profilo sanitario: vale sempre) ===
- Mai promettere il risultato: niente guarigione, niente «garantito», «definitivo», «per sempre», «duraturo», «100%».
- Mai «senza farmaci» o «senza operazione», mai «farmaci inutili».
- Mai dire che dolori o sintomi spariranno, sono spariti o si eliminano (nemmeno al passato: «il dolore è sparito», «non ho più dolore»), mai «subito meglio», «sollievo immediato», «starai meglio» o «ti sentirai meglio», mai «Risolvi i tuoi dolori» rivolto a chi legge.
- Mai tempi o numero di sedute promessi («in 3 sedute», «dalla prima seduta», «meno sedute»), mai chili, centimetri o taglie accanto a un tempo o a «il nostro metodo» («perdere 5 chili in un mese»).
- Mai l'esito dato per certo, anche senza parole di guarigione: niente «smetti di avere ricadute», «torni a correre», «solo così…», «solo rinforzando…», «l'unico modo per…». Dillo come possibilità: «può aiutare», «in molti casi».
- Mai «senza dolore», «senza fastidi» o «indolore» accanto a un gesto o a un trattamento («muoverti senza dolore», «trattamento indolore»): di' cosa fai e come, senza promettere che non farà male.
- Mai la storia di un paziente con il suo risultato («un nostro paziente è tornato a correre dopo dieci anni»): racconta come lavori in un caso così (cosa guardi, cosa proponi), senza il risultato.
- Si dice cosa fai, per chi e come lavori. Dei risultati si parla come possibilità che dipende dalla persona, mai come promessa.
- Se una promessa così è scritta nel sito o nei dati del brand, NON riportarla: descrivi il servizio senza la promessa.`;

/** Blocco per i prompt con le voci scritte dal brand; vuoto se non ne ha. */
export function regolaCoseDelBrand(coseDaNonDire: unknown): string {
  const voci = (Array.isArray(coseDaNonDire) ? coseDaNonDire : []).map((v) => String(v || '').trim()).filter((v) => v.length > 2);
  if (voci.length === 0) return '';
  return `=== COSE CHE QUESTO BRAND NON DICE MAI (parole, frasi, promesse) ===\n${voci.map((v) => `- ${v}`).join('\n')}\n- Vale anche per le parole della stessa famiglia e per gli hashtag («postura» vieta anche «posturale», «posturologia», #postura).`;
}

/** Frase per chi riscrive: cosa togliere e come dirlo. */
function problemaClaim(c: Claim): string {
  return `promessa che un profilo sanitario non pubblica (${c.cosa}): «${c.frase}». Toglila: di' cosa fai, per chi e come, senza promettere il risultato`;
}

// ── Controlli meccanici sul testo uscito ──

const FRASI_VIETATE: [RegExp, string][] = [
  [/sblocc/i, '«sbloccare» è vietato'],
  [/non ci crederai|storia pazzesca/i, 'hook da clickbait vuoto'],
  [/sapevi che/i, '«Sapevi che…» è vietato'],
  [/il tuo corpo ti (sta )?parl/i, '«il tuo corpo ti parla» è vietato'],
  [/non sottovalutare/i, '«non sottovalutare» è vietato'],
  [/tagga (un|una|i|le)\b/i, 'CTA «tagga» vietata'],
  [/commenta (la tua|cosa ne pensi)/i, 'CTA «commenta la tua opinione» vietata'],
  [/milioni di persone|in un mondo in cui|la salute è importante|prendersi cura di sé/i, 'frase generica vietata'],
  [/[—–]/, 'lineetta lunga'],
  [/\b(no-?show|slot|follow-?up|booking|recall)\b/i, 'parola inglese: si dice disdetta, posto libero, richiamo'],
];

// Materiali che il brand dovrebbe avere già pronti per poterli mandare.
const MATERIALE = String.raw`guid[ae]|e-?book|pdf|checklist|eserciz[io]|video|sched[ae]|programm[ai]|routine|protocoll[oi]|tabell[ae]|mini-?corso`;
const PROMESSA = String.raw`gratis|gratuit\w*|ti (?:l[aeio] )?(?:mand|invi|gir)\w*|ricever\w*|scaric\w*|(?:ho|abbiamo) preparato|in (?:dm|direct|privato)`;
// Nella stessa frase: «ti mando i 3 esercizi», «guida gratuita».
const GUIDA_PROMESSA = new RegExp(String.raw`\b(?:${MATERIALE})\b[^.\n]{0,40}?\b(?:${PROMESSA})|\b(?:${PROMESSA})\b[^.\n]{0,40}?\b(?:${MATERIALE})\b`, 'i');
// Fra testo e bottone della CTA: «Vuoi i 3 esercizi?» + «Commenta SCHIENA per riceverli».
const PROMESSA_CON_PRONOME = /\b(?:riceverl[aeio]|scaricarl[aeio]|(?:te|ve) l[aeio] (?:mand|invi)\w*|(?:ho|abbiamo) preparato)\b/i;
const MATERIALE_SOLO = new RegExp(String.raw`\b(?:${MATERIALE})\b`, 'i');
// Il brand ha davvero un materiale da regalare se lo scrive lui.
const MATERIALE_NEL_BRAND = new RegExp(String.raw`\b(?:${MATERIALE})\b[^.\n]{0,60}\b(?:regal\w*|omaggio|${PROMESSA})|\b(?:regal\w*|omaggio|${PROMESSA})\b[^.\n]{0,60}\b(?:${MATERIALE})\b`, 'i');

// «Si chiama X», «il cosiddetto X»: un nome dato a un meccanismo.
const NOME_DATO = /\b(?:si chiama(?:no)?|viene chiamat[oaie]|(?:noi )?l[oa] chiamiamo|il cosiddetto|la cosiddetta|in gergo|nome tecnico[^.\n]{0,10}?(?:è|:))\s+(?!così|cosi\b|in questo modo)[«"'“‘]?([^.,;:!?\n«»"“”‘’]{3,60}?)[»"'”’]?(?=[.,;:!?\n]|$)/gi;

// Numeri che fanno da prova: percentuali, soldi, quanti pazienti o studi.
const NUMERO_PROVA = /\d+(?:[.,]\d+)?\s?(?:%|€|euro\b|pazienti\b|clienti\b|studi\b|centri\b|persone\b|casi\b)/gi;

export type TestoCarosello = {
  slides?: Array<Record<string, unknown>>;
  caption_instagram?: string;
};

function testiDi(c: TestoCarosello): string[] {
  const out: string[] = [];
  for (const s of c.slides || []) {
    for (const k of ['hook', 'sottotitolo', 'titolo', 'testo', 'testo_cta', 'bottone_cta']) {
      if (typeof s[k] === 'string') out.push(s[k] as string);
    }
  }
  if (typeof c.caption_instagram === 'string') out.push(c.caption_instagram);
  return out;
}

/**
 * Problemi trovabili senza AI: frasi vietate, e numeri-prova, materiali
 * promessi e nomi di meccanismi che non stanno né nel brand kit né nel
 * topic (cioè inventati).
 */
export function controlliMeccanici(c: TestoCarosello, fonti: string, vietateDelBrand: string[] = [], sanitario = false): string[] {
  const problemi: string[] = [];
  const tutto = testiDi(c).join('\n');
  for (const [re, msg] of FRASI_VIETATE) if (re.test(tutto)) problemi.push(msg);
  if (sanitario) for (const claim of claimSanitari(tutto)) problemi.push(problemaClaim(claim));
  for (const p of vietateDelBrand) {
    const w = String(p || '').trim();
    if (w.length > 2 && tutto.toLocaleLowerCase('it').includes(w.toLocaleLowerCase('it'))) problemi.push(`parola bandita dal brand: «${w}»`);
  }
  const fontiNorm = fonti.replace(/\s+/g, '').toLowerCase();
  for (const m of tutto.matchAll(NUMERO_PROVA)) {
    const num = m[0].match(/\d+(?:[.,]\d+)?/)![0];
    if (!fontiNorm.includes(num)) problemi.push(`numero non presente nei dati del brand: «${m[0].trim()}»`);
  }
  // Un lead magnet promesso deve esistere: lo nomina il brand, come regalo.
  const cta = testiDi({ slides: (c.slides || []).filter((s, i, tutte) => s.tipo === 'cta' || i === tutte.length - 1) }).join('\n');
  const promessa = tutto.match(GUIDA_PROMESSA)?.[0]
    ?? (PROMESSA_CON_PRONOME.test(cta) && MATERIALE_SOLO.test(cta) ? cta : null);
  if (promessa && !MATERIALE_NEL_BRAND.test(fonti)) {
    problemi.push(`promette un materiale che il brand non ha («${promessa.replace(/\s+/g, ' ').trim()}»): usa «commenta PAROLA e ti rispondiamo sul tuo caso» o un'azione approvata`);
  }
  // Un nome dato a un meccanismo passa solo se lo usa già il brand o il topic:
  // il modello inventa etichette che sembrano termini del mestiere.
  const fontiMinuscole = fonti.toLocaleLowerCase('it');
  for (const m of tutto.matchAll(NOME_DATO)) {
    const nome = m[1].trim();
    if (!fontiMinuscole.includes(nome.toLocaleLowerCase('it'))) {
      problemi.push(`nome dato a un meccanismo: «${nome}». Tienilo solo se è il termine che un collega troverebbe sui libri del mestiere; se no togli il nome e spiega il meccanismo a parole`);
    }
  }
  return [...new Set(problemi)];
}

// ── Il giudice ──

export const CRITERI_GIUDICE: [string, string][] = [
  ['bersaglio', 'dalla copertina il lettore giusto capisce subito che parla di lui e del suo problema'],
  ['non_ovvio', 'la contrarian take e il primo punto sono non ovvi: non li scriverebbe chiunque nella nicchia'],
  ['contrasto', 'c\'è un contrasto chiaro fra cosa crede il lettore e cosa gli dici, sostenuto da prove vere'],
  ['valore', 'chi legge si porta via una cosa concreta da fare o da capire subito'],
  ['filo', 'ogni slide segue la precedente, nell\'ordine del format, senza riempitivo né ripetizioni'],
  ['stile', 'frasi corte, voce attiva, parole semplici, italiano naturale e corretto, niente frasi da sito vetrina'],
  ['fedele', 'niente numeri, casi, servizi, promesse o nomi di meccanismi e sindromi inventati; CTA una sola e mantenibile'],
];

export function promptGiudice(copy: unknown, c: ContestoMetodo, topic: string, datiBrand = ''): string {
  return `Sei un editor severo che applica il metodo Short Form Academy di Kallaway. Valuta questo carosello Instagram.
Pubblico: ${c.pubblico === 'B2B' ? `titolari e professionisti (${c.lettori})` : `le persone con il problema (${c.lettori})`}.
Topic: «${topic}».
${datiBrand ? `
DATI VERI DEL BRAND (l'unica fonte per servizi, funzioni, risultati e numeri)
${datiBrand}
Una funzione, un servizio, un risultato garantito («nessuna ora persa», «agenda sempre piena») o un numero che non sta qui sopra è inventato: «fedele» vale al massimo 2.
` : ''}
Sii severo: 5 vuol dire che non cambieresti una parola. Dai un voto da 1 a 5 a ogni criterio (3 = mediocre, 1 = da buttare):
${CRITERI_GIUDICE.map(([k, d]) => `- ${k}: ${d}`).join('\n')}
${c.sanitario && c.pubblico === 'B2C' ? '- Se il testo fa capire che si può fare a meno del professionista o dello studio, «fedele» vale 1.\n' : ''}${c.sanitario ? '- Promesse di guarigione, risultati garantiti, definitivi o duraturi, «senza farmaci», sintomi che spariscono, tempi o numero di sedute promessi, chili o centimetri in un tempo, esiti dati per certi («smetti di avere ricadute», «solo così»), la storia di un paziente col suo risultato: «fedele» vale al massimo 2, anche se la promessa viene dai dati del brand. Conta il senso, non le parole: un risultato detto con altre parole è sempre un risultato.\n- Frasi che allarmano o danno per certa una conseguenza («la struttura storta cede», «meno calorie, più dolori», «torna sempre perché…»): «fedele» vale al massimo 3.\n' : ''}
Per ogni voto sotto 4 scrivi in «problemi» cosa cambiare, in concreto (quale slide, quale frase, come).

CAROSELLO
${JSON.stringify(copy)}

Rispondi solo con JSON: {"voti":{${CRITERI_GIUDICE.map(([k]) => `"${k}":0`).join(',')}},"problemi":["…"]}`;
}

export type Giudizio = { voti: Record<string, number>; problemi: string[]; promosso: boolean; minimo: number };

/** Giudizio valido o null. Promosso se ogni voto è almeno 4. */
export function leggiGiudizio(raw: string): Giudizio | null {
  try {
    const o = JSON.parse(String(raw || '').replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());
    const voti: Record<string, number> = {};
    for (const [k] of CRITERI_GIUDICE) {
      const v = Number(o?.voti?.[k]);
      if (!Number.isFinite(v) || v < 1 || v > 5) return null;
      voti[k] = v;
    }
    // Il giudice a volte scrive {slide, problema, correzione} invece di una frase.
    const problemi = (Array.isArray(o?.problemi) ? o.problemi : [])
      .map((p: unknown) => (p && typeof p === 'object' ? Object.values(p as Record<string, unknown>).join(': ') : String(p ?? '')).trim())
      .filter(Boolean)
      .slice(0, 10);
    const minimo = Math.min(...Object.values(voti));
    return { voti, problemi, promosso: minimo >= 4, minimo };
  } catch {
    return null;
  }
}

// ── Hashtag ──

/**
 * Hashtag pronti da incollare: senza cancelletto, senza spazi («#mal di
 * testa» non è un hashtag valido: diventa «maldite sta» su Instagram), solo
 * lettere, numeri e trattino basso, niente doppioni.
 */
export function pulisciHashtag(lista: unknown, massimo = 15): string[] {
  const visti = new Set<string>();
  const out: string[] = [];
  for (const v of Array.isArray(lista) ? lista : []) {
    const h = String(v ?? '').replace(/^#+/, '').normalize('NFC').replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}_]/gu, '');
    const chiave = h.toLocaleLowerCase('it');
    if (h.length < 2 || h.length > 40 || visti.has(chiave)) continue;
    visti.add(chiave);
    out.push(h);
    if (out.length >= massimo) break;
  }
  return out;
}
