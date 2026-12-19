// Professioni sanitarie supportate dal generatore.
//
// Un brand puo dichiarare la propria professione (brands.professione) oppure
// lasciarla rilevare dal codice: dai campi del brand kit (nome, descrizione,
// categorie, servizi, target, temi) e, in mancanza, dal topic del post.
// Ogni professione porta con se il vocabolario per i prompt di copy, la
// scena per le immagini AI, i filtri per lo stock Pixabay e il copy
// segnaposto del Template Genesis.
//
// File specchiato in supabase/functions/_shared/brand/profession.ts: il test
// mirrorSync pretende che le due copie siano byte-identiche. Nessun import,
// cosi gira identico in Vite e in Deno.

export type ProfessionId =
  | 'fisioterapista'
  | 'osteopata'
  | 'poliambulatorio'
  | 'nutrizionista'
  | 'personal_trainer'
  | 'psicologo'
  | 'dentista'
  | 'chiropratico'
  | 'logopedista'
  | 'podologo'
  | 'ostetrica'
  | 'medico_estetico'
  | 'medico'
  | 'altro';

/** Copy segnaposto per il Template Genesis (reso dentro l'immagine). */
export type ProfessionPlaceholderCopy = {
  cover: { kicker: string; title: string };
  content: { number: string; label: string; title: string; body: string };
  cta: { title: string; body: string };
};

export type ProfessionProfile = {
  id: ProfessionId;
  /** Etichetta singolare mostrata nell'interfaccia: "Nutrizionista". */
  label: string;
  /** Plurale per i prompt: "nutrizionisti". */
  labelPlural: string;
  /** Il settore, come lo si nominerebbe in una frase: "nutrizione e alimentazione". */
  settore: string;
  /** Kicker di copertina del template (maiuscolo, breve). */
  kicker: string;
  /** Dove lavora: "studio", "centro", "palestra". */
  luogo: string;
  /** Come chiama la persona che segue: "paziente", "cliente". */
  cliente: string;
  clientePlurale: string;
  /** Radici di parola (regex, case-insensitive) che fanno riconoscere la professione. */
  keywords: Array<{ re: string; peso: number }>;
  /** Categorie proposte nel brand kit. */
  categorie: string[];
  /** Idee rapide mostrate nel generatore. */
  temiEsempio: string[];
  /** Istruzioni di settore per il copywriter AI (vocabolario, temi, limiti deontologici). */
  promptContext: string;
  /** Scena per la fotografia AI delle slide. */
  imageScene: string;
  /** Cosa deve mostrare la scena quando il tema e dato ("il trattamento o la parte del corpo"). */
  imageSubject: string;
  /** Come sono vestite le persone nella scena. */
  imageOutfit: string;
  /** Tag Pixabay che rendono un'immagine pertinente per questa professione. */
  imageWhitelist: string[];
  /** Voci della blacklist stock da riammettere per questa professione. */
  imageUnblacklist: string[];
  /** Ultima query di ripiego per lo stock. */
  stockFallbackQuery: string;
  /** Esempi di keywords_stock per il prompt di copy (gia in forma "slide -> keywords"). */
  keywordExamples: string[];
  /** Esempi su misura per i prompt e per i testi dell'app. */
  esempi: ProfessionEsempi;
  placeholder: ProfessionPlaceholderCopy;
};

/**
 * Gli esempi che entrano nei prompt e nei testi mostrati a chi usa l'app,
 * scritti per ogni professione (revisione 15, 09/12/2026: «un nutrizionista
 * deve sentirlo fatto solo per i nutrizionisti»). Prima erano frasi da
 * fisioterapista scritte nel codice comune («mal di testa dal collo», «gira
 * piano la testa», «scrivi COLLO»): uno psicologo o un dentista ricevevano
 * quelle. Sono esempi di FORMA: i prompt dicono di non copiarli.
 */
export type ProfessionEsempi = {
  // ── Reel: i cinque ganci, sullo stesso tema ──
  /** Gancio a domanda. */
  domanda: string;
  /** Gancio «errore da evitare». */
  errore: string;
  /** L'errore detto con parole concrete. */
  erroreConcreto: string;
  /** Gancio a lista. */
  lista: string;
  /** Gancio di esperienza, come metodo: [io, noi]. */
  metodo: [string, string];
  /** Gancio di curiosità. */
  curiosita: string;
  /** Un «perché succede» che un altro angolo ha già usato. */
  perche: string;
  /** Cose che un angolo può dire che «non c'entrano». */
  nonCause: string;
  /** Cosa racconta la spiegazione: «cosa succede nel corpo e perché». */
  meccanismo: string;
  /** Un'immagine corretta che resta in testa. */
  immagine: string;
  /** L'azione detta bene, con quando e come. */
  azione: string;
  /** Che tipo di azione è sicura per chiunque. */
  azioneSicura: string;
  /** L'azione detta male, troppo vaga. */
  azioneVaga: string;
  /** La parola da scrivere nei commenti. */
  parolaCta: string;
  /** Cosa si vede nelle inquadrature. */
  inquadratura: string;
  /** Una frase come la dice chi arriva, e il gancio che ne esce. */
  frasePaziente: string;
  gancioDaFrase: string;
  /** Due frasi senza genere riferite a chi ascolta. */
  senzaGenere: [string, string];
  /** Il parlato a stacchi e quello legato: [staccato io, staccato noi, legato io, legato noi]. */
  parlato: [string, string, string, string];
  // ── Semaforo e regole ──
  /** La disciplina con l'articolo: «la fisioterapia». */
  disciplina: string;
  /** «il collo (o la zona che tratti) può essere una delle cause». */
  unaCausa: string;
  /** Il campo proprio, quando il tema è di un'altra professione. */
  campo: string;
  /** Cosa si aggiunge a un servizio dello studio: «il lavoro attivo». */
  aggiunta: string;
  /** Di cosa sono i nomi tecnici: «muscoli, articolazioni e test». */
  nomiTecnici: string;
  /** Esempi dei quattro toni di voce: il primo si vede nel Brand Kit, gli altri vanno al generatore. */
  tono: { professionale: string[]; empatico: string[]; informale: string[]; tecnico: string[] };
  // ── Storie ──
  storie: {
    titolo: string;
    mito: string;
    quiz: string;
    etichette: [string, string];
    opzione: string;
    sondaggio: [string, string];
    /** Il commento che dà ragione alla prima opzione del sondaggio (da non scrivere). */
    commento: string;
    diagnosi: [string, string, string];
    frase: string;
    passi: [string, string];
    infinito: string;
    fuoriNicchia: string;
    curiosita: string;
    fotoPer: string;
    foto: [string, string, string];
  };
  // ── Segnaposto dei campi ──
  segnaposto: { servizi: string; target: string; trend: string };
};

const PARLATO_CORPO: ProfessionEsempi['parlato'] = [
  "Non la causa. Io cerco l'origine. Valuto il tuo corpo.",
  "Non la causa. Cerchiamo l'origine. Valutiamo il tuo corpo.",
  'Io non mi fermo al punto dove ti fa male: cerco da dove parte, e per farlo guardo come si muove tutto il corpo.',
  'Non ci fermiamo al punto dove ti fa male: cerchiamo da dove parte, e per farlo guardiamo come si muove tutto il corpo.',
];
const PARLATO_COLLOQUIO: ProfessionEsempi['parlato'] = [
  "Non il sintomo. Io cerco l'origine. Valuto la tua situazione.",
  "Non il sintomo. Cerchiamo l'origine. Valutiamo la tua situazione.",
  'Io non mi fermo alla prima cosa che mi racconti: cerco da dove parte, e per farlo ti faccio qualche domanda in più.',
  'Non ci fermiamo alla prima cosa che ci racconti: cerchiamo da dove parte, e per farlo ti facciamo qualche domanda in più.',
];
const AZIONE_MOVIMENTO = "un test di movimento, un'abitudine, un segnale da notare";
const INQUADRATURA_CORPO = 'primo piano, mano sul punto, movimento mostrato, schema';

const ESEMPI: Record<ProfessionId, ProfessionEsempi> = {
  fisioterapista: {
    domanda: 'Mal di testa che parte dal collo e gli antidolorifici non bastano mai?',
    errore: 'Se hai mal di testa dal collo, smetti di fare questa cosa',
    erroreConcreto: 'girare il collo di scatto appena sveglio',
    lista: 'Tre segnali che il tuo mal di testa parte dal collo',
    metodo: [
      'Quando il mal di testa parte dal collo, la prima cosa che controllo in visita è…',
      'Quando il mal di testa parte dal collo, la prima cosa che controlliamo in visita è…',
    ],
    curiosita: 'Il tuo mal di testa forse non nasce nella testa',
    perche: 'i muscoli che restano contratti per ore',
    nonCause: 'il cuscino, la postura, il materasso',
    meccanismo: 'cosa succede nel corpo e perché',
    immagine: 'è un falso allarme: la testa fa male, ma il problema è sotto',
    azione: 'Prova questo domattina: prima di alzarti, gira piano la testa a destra e a sinistra…',
    azioneSicura: AZIONE_MOVIMENTO,
    azioneVaga: 'senti la rigidità del collo',
    parolaCta: 'COLLO',
    inquadratura: INQUADRATURA_CORPO,
    frasePaziente: 'mi si blocca il collo',
    gancioDaFrase: 'Ti si blocca il collo appena ti svegli?',
    senzaGenere: ['ti svegli col collo bloccato', 'passi ore alla scrivania'],
    parlato: PARLATO_CORPO,
    disciplina: 'la fisioterapia',
    unaCausa: 'il collo (o la zona che tratti) può essere una delle cause',
    campo: 'movimento, postura, carichi, abitudini',
    aggiunta: 'il lavoro attivo',
    nomiTecnici: 'muscoli, articolazioni e test',
    tono: {
      professionale: [
        'Il dolore al collo da scrivania nasce spesso dai muscoli alla base del cranio: in visita capiamo quali.',
        'Quando la spalla fa male di notte, la prima cosa da capire è quale movimento la irrita durante il giorno.',
        'Un ginocchio che si gonfia dopo la corsa chiede una valutazione del carico, non solo riposo.',
      ],
      empatico: [
        'Ti svegli già con il collo rigido e la giornata parte in salita. Capita a tanti, e si può capire da dove nasce.',
        'Ti sei abituata a girarti con tutto il busto per non sentire la fitta. Non è colpa tua, e non devi rassegnarti.',
        'Rinunci alla passeggiata della domenica perché la schiena ti frena. È una fatica che si può raccontare e capire.',
      ],
      informale: [
        'Collo bloccato dopo otto ore al pc? Succede. Ecco da dove parte.',
        'Spalla che tira quando alzi il braccio? Parliamone un attimo.',
        "Schiena a pezzi dopo il divano? Non sei l'unico.",
      ],
      tecnico: [
        'La cervicalgia da postura prolungata coinvolge spesso i suboccipitali (i muscoli alla base del cranio), che limitano la rotazione.',
        "Nel dolore anteriore di spalla il sovraspinato (il muscolo sopra la scapola) lavora spesso in compressione sotto l'acromion.",
        'La lombalgia da sedentarietà riduce il controllo dei multifidi (i piccoli muscoli vicino alle vertebre) nei cambi di posizione.',
      ],
    },
    storie: {
      titolo: 'Il collo rigido al mattino',
      mito: 'Mito o verità sulla cervicale',
      quiz: 'Quando senti di più il collo rigido?',
      etichette: ['Capita al risveglio', 'La paura in macchina'],
      opzione: 'C. Calo di pressione',
      sondaggio: ['Giro tutto il busto', 'Guido solo di giorno'],
      commento: 'Girare il busto protegge il collo',
      diagnosi: ['Vertigini da cervicale', 'Ernia', 'Labirintite'],
      frase: 'Ho fatto tutti gli esami e non hanno trovato niente',
      passi: ['Siediti', 'Inclina la testa'],
      infinito: 'Inclinare',
      fuoriNicchia: 'niente schiena per uno studio di cervicale e vertigini',
      curiosita: 'sul corpo o sul disturbo',
      fotoPer: 'uno studio che tratta cervicale e vertigini',
      foto: ['neck physiotherapy treatment', 'woman dizzy holding head', 'stiff neck at desk'],
    },
    segnaposto: {
      servizi: 'Es. Fisioterapia sportiva, riabilitazione dopo un intervento, terapia manuale',
      target: 'Es. Sportivi, anziani, lavoratori in ufficio',
      trend: 'es: cervicale e vertigini, mal di schiena, recupero dopo un intervento…',
    },
  },
  osteopata: {
    domanda: "Ti alzi dal letto con la schiena rigida e ti serve mezz'ora per scioglierti?",
    errore: 'Se ti svegli con la schiena rigida, smetti di fare questa cosa',
    erroreConcreto: 'piegarti in avanti di colpo appena giù dal letto',
    lista: 'Tre segnali che la schiena rigida del mattino dipende da come passi la giornata',
    metodo: [
      'Quando la schiena è rigida al mattino, la prima cosa che guardo in visita è…',
      'Quando la schiena è rigida al mattino, la prima cosa che guardiamo in visita è…',
    ],
    curiosita: 'La schiena rigida al mattino forse non dipende dal materasso',
    perche: 'la schiena che resta ferma per ore nella stessa posizione',
    nonCause: "il materasso, il cuscino, l'età",
    meccanismo: 'cosa succede nel corpo e perché',
    immagine: 'è come una porta che non si apre da giorni: non è rotta, ha solo bisogno di essere mossa piano',
    azione: 'Prova questo domattina: prima di alzarti, porta piano un ginocchio alla volta verso il petto…',
    azioneSicura: AZIONE_MOVIMENTO,
    azioneVaga: 'ascolta la tua schiena',
    parolaCta: 'SCHIENA',
    inquadratura: INQUADRATURA_CORPO,
    frasePaziente: 'la mattina sono un pezzo di legno',
    gancioDaFrase: 'La mattina ti senti un pezzo di legno?',
    senzaGenere: ['ti alzi con la schiena rigida', 'passi ore in macchina'],
    parlato: PARLATO_CORPO,
    disciplina: "l'osteopatia",
    unaCausa: 'la schiena (o la zona che tratti) può essere una delle cause',
    campo: 'movimento, postura, tensioni del corpo, abitudini',
    aggiunta: 'il movimento a casa',
    nomiTecnici: 'strutture del corpo, articolazioni e test',
    tono: {
      professionale: [
        'La schiena rigida al risveglio dipende spesso da come il corpo ha passato la giornata prima: in visita capiamo da dove parte.',
        'Quando il collo tira dopo ore di guida, la prima cosa da capire è quali movimenti ha smesso di fare.',
      ],
      empatico: [
        "Ti alzi dal letto e ti serve mezz'ora prima di sentirti a posto. Capita a tanti, e si può capire da dove nasce.",
        'Hai smesso di chinarti a giocare con i bambini perché la schiena ti frena. È una fatica che si può raccontare e capire.',
      ],
      informale: [
        'Schiena di legno appena sveglio? Succede. Ecco da dove parte.',
        'Collo che tira dopo due ore di guida? Parliamone un attimo.',
      ],
      tecnico: [
        'Nella rigidità lombare del mattino conta spesso la mobilità del diaframma (il muscolo della respirazione), che lavora insieme alla colonna.',
        'Nella cervicalgia da guida prolungata le prime coste (le costole più alte) perdono spesso mobilità e limitano la rotazione del collo.',
      ],
    },
    storie: {
      titolo: 'La schiena rigida al risveglio',
      mito: 'Mito o verità sul mal di schiena',
      quiz: 'Quando senti di più la schiena rigida?',
      etichette: ['Capita al risveglio', 'Il viaggio in macchina'],
      opzione: 'C. Dopo ore seduto',
      sondaggio: ['Mi stiro appena sveglio', 'Resto a letto finché passa'],
      commento: 'Stirarsi appena svegli fa bene alla schiena',
      diagnosi: ['Ernia del disco', 'Sciatica', 'Artrosi'],
      frase: "Mi hanno detto che è l'età",
      passi: ['Sdraiati', 'Porta un ginocchio al petto'],
      infinito: 'Portare',
      fuoriNicchia: 'niente ginocchio per uno studio che segue schiena e cervicale',
      curiosita: 'sul corpo o sul disturbo',
      fotoPer: 'uno studio che segue schiena e cervicale',
      foto: ['osteopath back treatment', 'man stiff back morning', 'neck tension driving'],
    },
    segnaposto: {
      servizi: 'Es. Trattamento osteopatico, osteopatia pediatrica, osteopatia in gravidanza',
      target: 'Es. Chi lavora seduto, sportivi, neonati e mamme',
      trend: 'es: schiena rigida al mattino, cervicale, osteopatia in gravidanza…',
    },
  },
  poliambulatorio: {
    domanda: 'Rimandi quella visita da mesi perché non sai da quale specialista andare?',
    errore: 'Se hai un disturbo che va e viene, smetti di fare questa cosa',
    erroreConcreto: 'cercare i sintomi su internet e aspettare che passi da solo',
    lista: 'Tre cose da portare con te alla prima visita specialistica',
    metodo: [
      'Quando arrivi per la prima visita, la prima cosa che ti chiedo è…',
      'Quando arrivi da noi per la prima visita, la prima cosa che ti chiediamo è…',
    ],
    curiosita: 'Lo specialista giusto forse non è quello a cui stai pensando',
    perche: 'gli esami fatti in posti diversi che nessuno ha mai letto insieme',
    nonCause: "l'età, lo stress, il cambio di stagione",
    meccanismo: 'cosa succede e perché',
    immagine: 'è come un puzzle: ogni specialista ha un pezzo, e servono tutti sullo stesso tavolo',
    azione: 'Fai questo stasera: scrivi su un foglio da quando hai il disturbo, quando si presenta e quali esami hai già fatto…',
    azioneSicura: "una cosa da annotare, un'abitudine, un segnale da notare, una domanda da preparare per la visita",
    azioneVaga: 'prenditi cura di te',
    parolaCta: 'VISITA',
    inquadratura: 'primo piano, la reception, la sala visite, il foglio con gli appunti',
    frasePaziente: 'non so da chi andare',
    gancioDaFrase: 'Non sai da quale specialista andare?',
    senzaGenere: ['rimandi la visita da mesi', "giri da uno specialista all'altro"],
    parlato: [
      'Non un solo parere. Guardiamo tutto. Lavoriamo in équipe.',
      'Non un solo parere. Guardiamo tutto. Lavoriamo in équipe.',
      "Io non ti lascio girare da uno specialista all'altro: guardo con te gli esami che hai già, e decidiamo insieme da dove partire.",
      "Non ti lasciamo girare da uno specialista all'altro: guardiamo con te gli esami che hai già, e decidiamo insieme da dove partire.",
    ],
    disciplina: 'le cure del centro',
    unaCausa: 'le cause possono essere più di una',
    campo: 'le visite e i servizi del centro',
    aggiunta: 'il percorso con lo specialista',
    nomiTecnici: 'esami, specialità e termini medici',
    tono: {
      professionale: [
        'Un disturbo che torna spesso merita una visita con lo specialista giusto: nel centro capiamo insieme da chi partire.',
        'Quando gli esami sono stati fatti in posti diversi, la prima cosa utile è metterli in ordine e leggerli insieme.',
      ],
      empatico: [
        'Rimandi quella visita da mesi, tra lavoro e famiglia. Capita a tanti, e si può partire da una cosa sola.',
        'Hai una cartellina piena di esami e nessuno che te li spieghi insieme. È una fatica che si può mettere in ordine.',
      ],
      informale: [
        'Visita rimandata da mesi? Succede. Ecco da dove partire.',
        'Esami sparsi in tre cartelline? Mettiamo ordine un attimo.',
      ],
      tecnico: [
        "Nella visita specialistica l'anamnesi (la raccolta della tua storia clinica) orienta la scelta degli esami più di un singolo sintomo.",
        'Un controllo di prevenzione parte dai fattori di rischio (età, familiarità, abitudini) e non da un elenco di esami uguale per tutti.',
      ],
    },
    storie: {
      titolo: 'Cosa portare alla prima visita',
      mito: 'Mito o verità sui controlli di prevenzione',
      quiz: "Quando hai fatto l'ultimo controllo?",
      etichette: ['La visita rimandata', 'Gli esami nel cassetto'],
      opzione: 'C. Più di due anni fa',
      sondaggio: ['Prenoto subito', 'Aspetto che passi'],
      commento: 'Prenotare subito è la scelta giusta',
      diagnosi: ['Ipertensione', 'Diabete', 'Tiroidite'],
      frase: 'Non so da quale specialista andare',
      passi: ['Prendi un foglio', 'Scrivi da quando hai il disturbo'],
      infinito: 'Scrivere',
      fuoriNicchia: 'niente odontoiatria per un centro che non ha il dentista',
      curiosita: 'sulla salute o sulla prevenzione',
      fotoPer: 'un centro con più specialisti',
      foto: ['medical center reception', 'doctor consultation room', 'specialist visit desk'],
    },
    segnaposto: {
      servizi: 'Es. Cardiologia, ginecologia, fisioterapia, ecografie',
      target: 'Es. Famiglie, over 50, sportivi',
      trend: 'es: visita cardiologica, mal di schiena, controlli di prevenzione…',
    },
  },
  nutrizionista: {
    domanda: 'Arrivi alle cinque del pomeriggio e apriresti la dispensa intera?',
    errore: 'Se a metà pomeriggio hai sempre fame, smetti di fare questa cosa',
    erroreConcreto: 'saltare lo spuntino per risparmiare calorie',
    lista: 'Tre segnali che la tua fame del pomeriggio parte dal pranzo',
    metodo: [
      'Quando la fame arriva sempre a metà pomeriggio, la prima cosa che guardo in visita è…',
      'Quando la fame arriva sempre a metà pomeriggio, la prima cosa che guardiamo in visita è…',
    ],
    curiosita: 'La fame delle cinque forse non è mancanza di volontà',
    perche: 'un pranzo con pochi alimenti che saziano a lungo',
    nonCause: "la forza di volontà, il metabolismo lento, l'età",
    meccanismo: 'cosa succede nel corpo quando mangi e perché',
    immagine: 'è come un camino: con la carta fa una fiammata e si spegne, con la legna tiene per ore',
    azione: 'Prova questo domani: a pranzo aggiungi una fonte di proteine e una di fibre, e segna a che ora ti torna la fame…',
    azioneSicura: "un'abitudine a tavola, una cosa da annotare, un segnale da notare",
    azioneVaga: 'mangia in modo più equilibrato',
    parolaCta: 'PRANZO',
    inquadratura: 'primo piano, il piatto, la spesa sul tavolo, schema',
    frasePaziente: 'alle cinque mangerei qualsiasi cosa',
    gancioDaFrase: 'Alle cinque mangeresti qualsiasi cosa?',
    senzaGenere: ['arrivi a cena con una fame da lupi', 'salti il pranzo per lavoro'],
    parlato: PARLATO_COLLOQUIO,
    disciplina: 'il percorso alimentare',
    unaCausa: "l'alimentazione può essere una delle cause",
    campo: 'alimentazione, abitudini a tavola, spesa, organizzazione dei pasti',
    aggiunta: 'il piano alimentare',
    nomiTecnici: 'nutrienti, alimenti e valori',
    tono: {
      professionale: [
        'La fame di metà pomeriggio dipende spesso da come è composto il pranzo: in visita guardiamo insieme cosa manca nel piatto.',
        'Quando il gonfiore arriva ogni sera, la prima cosa da capire è cosa e come hai mangiato durante la giornata.',
      ],
      empatico: [
        "Arrivi a sera e ti senti in colpa per quello che hai mangiato. Capita a tanti, e la volontà spesso non c'entra.",
        'Hai provato tante diete e ogni volta sei tornato al punto di partenza. Non è colpa tua, e si può ripartire in un altro modo.',
      ],
      informale: [
        'Fame da lupi alle cinque? Succede. Ecco da dove parte.',
        'Pancia gonfia ogni sera? Parliamone un attimo.',
      ],
      tecnico: [
        'Un pranzo povero di proteine e fibre può alzare in fretta la glicemia (lo zucchero nel sangue) e farla scendere altrettanto in fretta.',
        'Il senso di sazietà dipende anche dal volume del pasto e dallo svuotamento gastrico (quanto ci mette lo stomaco a svuotarsi).',
      ],
    },
    storie: {
      titolo: 'La fame delle cinque del pomeriggio',
      mito: 'Mito o verità sui carboidrati la sera',
      quiz: 'Quando ti viene più fame durante il giorno?',
      etichette: ['La fame del pomeriggio', 'Lo spuntino saltato'],
      opzione: 'C. Dopo cena',
      sondaggio: ['Faccio colazione ogni giorno', 'Bevo solo un caffè'],
      commento: 'Fare colazione è la scelta migliore',
      diagnosi: ['Celiachia', 'Intolleranza al lattosio', 'Colon irritabile'],
      frase: 'Mangio poco e non dimagrisco',
      passi: ['Prendi il piatto', 'Riempine metà di verdure'],
      infinito: 'Riempire',
      fuoriNicchia: 'niente esercizi per la schiena per uno studio di nutrizione',
      curiosita: 'sul cibo o su come il corpo lo usa',
      fotoPer: 'uno studio di nutrizione',
      foto: ['balanced lunch plate', 'vegetables market basket', 'nutritionist consultation desk'],
    },
    segnaposto: {
      servizi: 'Es. Piano alimentare personalizzato, educazione alimentare, analisi della composizione corporea',
      target: 'Es. Chi vuole dimagrire, sportivi, donne in menopausa',
      trend: 'es: fame nervosa, gonfiore addominale, alimentazione in menopausa…',
    },
  },
  personal_trainer: {
    domanda: 'Ti alleni da mesi e non vedi cambiare niente?',
    errore: 'Se ti alleni e sei sempre fermo allo stesso punto, smetti di fare questa cosa',
    erroreConcreto: 'ripetere la stessa scheda con gli stessi pesi per mesi',
    lista: 'Tre segnali che la tua scheda non è più adatta a te',
    metodo: [
      'Quando qualcuno non migliora più, la prima cosa che guardo nel primo allenamento è…',
      'Quando qualcuno non migliora più, la prima cosa che guardiamo nel primo allenamento è…',
    ],
    curiosita: 'Per migliorare forse non devi allenarti di più',
    perche: 'il corpo che si abitua a uno sforzo sempre uguale',
    nonCause: "la genetica, l'età, il poco tempo",
    meccanismo: 'cosa succede nel corpo quando ti alleni e perché',
    immagine: 'è come rileggere sempre la stessa pagina: la sai a memoria, ma nel libro non vai avanti',
    azione: 'Prova questo al prossimo allenamento: segna pesi e ripetizioni di ogni esercizio, e la volta dopo guarda se qualcosa è cambiato…',
    azioneSicura: "una cosa da annotare, un'abitudine, un movimento semplice da provare",
    azioneVaga: 'ascolta il tuo corpo',
    parolaCta: 'SCHEDA',
    inquadratura: "primo piano, l'esercizio mostrato, il foglio della scheda, la sala pesi",
    frasePaziente: 'mi alleno ma non cambia niente',
    gancioDaFrase: 'Ti alleni e non cambia niente?',
    senzaGenere: ['esci dalla palestra senza fiato', "salti l'allenamento per stanchezza"],
    parlato: [
      'Non una scheda. Io guardo te. Parto da lì.',
      'Non una scheda. Guardiamo te. Partiamo da lì.',
      'Io non ti do una scheda uguale per tutti: guardo come ti muovi oggi, e da lì decido con te da dove partire.',
      'Non ti diamo una scheda uguale per tutti: guardiamo come ti muovi oggi, e da lì decidiamo con te da dove partire.',
    ],
    disciplina: "l'allenamento",
    unaCausa: 'il poco movimento può essere una delle cause',
    campo: 'allenamento, movimento, forza, costanza',
    aggiunta: "l'allenamento seguito",
    nomiTecnici: "muscoli, esercizi e parametri dell'allenamento",
    tono: {
      professionale: [
        'Quando i progressi si fermano, spesso la scheda è rimasta uguale troppo a lungo: nel primo allenamento capiamo cosa cambiare.',
        "Chi riparte dopo anni di pausa ha bisogno di un carico che cresce piano, non della scheda di quando aveva vent'anni.",
      ],
      empatico: [
        "Ti iscrivi in palestra a settembre e a novembre hai già mollato. Capita a tanti, e la pigrizia spesso non c'entra.",
        'Ti senti fuori posto in sala pesi e non sai da dove cominciare. È normale, e si parte da una cosa alla volta.',
      ],
      informale: [
        'Stessa scheda da un anno? Ecco perché sei fermo.',
        'Zero voglia dopo il lavoro? Parliamone un attimo.',
      ],
      tecnico: [
        'Il sovraccarico progressivo (aumentare poco alla volta peso, ripetizioni o serie) è lo stimolo che fa adattare il muscolo.',
        'Il recupero tra le serie cambia il lavoro: pause brevi allenano la resistenza, pause lunghe la forza massima.',
      ],
    },
    storie: {
      titolo: 'La scheda che non cambia mai',
      mito: 'Mito o verità sugli addominali',
      quiz: 'Quante volte ti alleni a settimana?',
      etichette: ['La scheda ferma', 'La pausa di agosto'],
      opzione: 'C. Quando capita',
      sondaggio: ['Mi alleno la mattina', 'Mi alleno la sera'],
      commento: 'Allenarsi la mattina rende di più',
      diagnosi: ['Tendinite', 'Ernia', 'Lesione muscolare'],
      frase: 'Non ho tempo per allenarmi',
      passi: ['Mettiti in piedi', 'Piega le ginocchia'],
      infinito: 'Piegare',
      fuoriNicchia: 'niente piani alimentari per chi si occupa solo di allenamento',
      curiosita: "sul corpo o sull'allenamento",
      fotoPer: 'un personal trainer',
      foto: ['personal trainer gym session', 'dumbbell workout closeup', 'training plan notebook'],
    },
    segnaposto: {
      servizi: 'Es. Allenamento individuale, piccoli gruppi, ginnastica posturale',
      target: 'Es. Chi riparte da zero, over 50, sportivi amatoriali',
      trend: 'es: allenamento dopo i 50, tonificare a casa, ripartire dopo una pausa…',
    },
  },
  psicologo: {
    domanda: 'La domenica sera ti si chiude lo stomaco al pensiero del lunedì?',
    errore: "Se l'ansia ti prende la sera, smetti di fare questa cosa",
    erroreConcreto: 'ripeterti che devi solo stare calmo',
    lista: 'Tre segnali che quella stanchezza non è solo stanchezza',
    metodo: [
      "Quando qualcuno mi parla dell'ansia della sera, la prima cosa che chiedo nel primo colloquio è…",
      "Quando qualcuno ci parla dell'ansia della sera, la prima cosa che chiediamo nel primo colloquio è…",
    ],
    curiosita: "L'ansia della domenica sera forse non riguarda il lunedì",
    perche: 'i pensieri che di giorno tieni da parte e la sera tornano tutti insieme',
    nonCause: 'il carattere, la debolezza, la mancanza di volontà',
    meccanismo: 'cosa succede nella mente e nel corpo e perché',
    immagine: "è come un allarme antincendio che suona per il fumo dell'arrosto: funziona, ma scatta troppo presto",
    azione: 'Prova questo stasera: prima di cena scrivi su un foglio le tre cose che ti girano in testa, poi chiudilo in un cassetto…',
    azioneSicura: "una cosa da scrivere, un'abitudine, un segnale da notare",
    azioneVaga: 'prenditi del tempo per te',
    parolaCta: 'SERA',
    inquadratura: 'primo piano, la poltrona dello studio, il foglio e la penna, testo a schermo',
    frasePaziente: 'non riesco a staccare la testa',
    gancioDaFrase: 'Non riesci a staccare la testa nemmeno la sera?',
    senzaGenere: ['ti svegli alle quattro con i pensieri che girano', 'rimandi quella telefonata da giorni'],
    parlato: PARLATO_COLLOQUIO,
    disciplina: 'la psicoterapia',
    unaCausa: 'la parte emotiva può essere una delle cause',
    campo: 'emozioni, pensieri, relazioni, abitudini',
    aggiunta: 'il percorso con lo psicologo',
    nomiTecnici: 'termini e meccanismi della psicologia',
    tono: {
      professionale: [
        "L'ansia della sera arriva spesso quando la giornata rallenta e i pensieri rimandati tornano: nel primo colloquio capiamo quali.",
        'Quando il sonno si interrompe sempre alla stessa ora, la prima cosa da capire è cosa occupa la mente in quei minuti.',
      ],
      empatico: [
        'Arrivi a sera e i pensieri non si fermano più. Capita a tanti, e non vuol dire essere deboli.',
        'Dici a tutti che va tutto bene e poi in macchina ti viene da piangere. Non sei sbagliato, e se ne può parlare.',
      ],
      informale: [
        'Testa che non stacca mai? Succede. Ecco da dove parte.',
        'Domenica sera col nodo allo stomaco? Parliamone un attimo.',
      ],
      tecnico: [
        'La ruminazione (ripensare alle stesse cose senza arrivare a una soluzione) tiene attivo il corpo anche quando la giornata è finita.',
        "L'evitamento (rimandare ciò che mette ansia) dà sollievo sul momento e nel tempo può allargare la paura ad altre situazioni.",
      ],
    },
    storie: {
      titolo: "L'ansia della domenica sera",
      mito: 'Mito o verità sugli attacchi di panico',
      quiz: 'Quando i pensieri si fanno più pesanti?',
      etichette: ['Il nodo allo stomaco', 'La sveglia delle quattro'],
      opzione: 'C. Appena sveglio',
      sondaggio: ['Ne parlo con qualcuno', 'Tengo tutto per me'],
      commento: 'Parlarne è sempre la scelta giusta',
      diagnosi: ['Depressione', "Disturbo d'ansia", 'Burnout'],
      frase: 'Dovrei farcela da solo',
      passi: ['Siediti comodo', 'Appoggia i piedi a terra'],
      infinito: 'Appoggiare',
      fuoriNicchia: "niente consigli sull'alimentazione per uno studio di psicologia",
      curiosita: 'sulla mente o sulle emozioni',
      fotoPer: 'uno studio di psicologia',
      foto: ['therapy room armchair', 'window evening thoughts', 'notebook pen calm desk'],
    },
    segnaposto: {
      servizi: 'Es. Colloqui individuali, terapia di coppia, sostegno ai genitori',
      target: 'Es. Adulti con ansia, adolescenti, coppie',
      trend: 'es: ansia della sera, sonno e pensieri, rientro al lavoro…',
    },
  },
  dentista: {
    domanda: 'Ti sanguinano le gengive quando ti lavi i denti e pensi sia normale?',
    errore: 'Se ti sanguinano le gengive, smetti di fare questa cosa',
    erroreConcreto: 'saltare con lo spazzolino proprio il punto che sanguina',
    lista: 'Tre segnali che le tue gengive chiedono un controllo',
    metodo: [
      'Quando le gengive sanguinano, la prima cosa che controllo in visita è…',
      'Quando le gengive sanguinano, la prima cosa che controlliamo in visita è…',
    ],
    curiosita: 'Le gengive che sanguinano forse non dipendono dallo spazzolino',
    perche: 'la placca che resta lungo il bordo della gengiva',
    nonCause: "lo spazzolino, il dentifricio, l'età",
    meccanismo: 'cosa succede in bocca e perché',
    immagine: 'è come la polvere negli angoli: si ferma proprio dove non si passa mai',
    azione: 'Prova questo stasera: dopo lo spazzolino passa il filo davanti allo specchio, e guarda in quali punti la gengiva sanguina…',
    azioneSicura: "un'abitudine di igiene, un segnale da notare allo specchio, una cosa da annotare",
    azioneVaga: 'cura di più la tua igiene orale',
    parolaCta: 'GENGIVE',
    inquadratura: 'primo piano, lo spazzolino e il filo mostrati, il modello della bocca, schema',
    frasePaziente: 'ho paura del dentista',
    gancioDaFrase: 'Rimandi il dentista perché ti mette ansia?',
    senzaGenere: ['ti lavi i denti di corsa la mattina', 'rimandi il controllo da due anni'],
    parlato: PARLATO_COLLOQUIO,
    disciplina: 'le cure del dentista',
    unaCausa: 'la bocca può essere una delle cause',
    campo: 'denti, gengive, igiene orale, controlli',
    aggiunta: 'i controlli periodici',
    nomiTecnici: 'denti, tessuti della bocca e trattamenti',
    tono: {
      professionale: [
        'Le gengive che sanguinano allo spazzolino segnalano spesso placca lungo il bordo: in visita vediamo dove si ferma.',
        'Quando un dente dà fastidio con il freddo, la prima cosa da capire è da quanto succede e in quale punto.',
      ],
      empatico: [
        'Rimandi il controllo perché la poltrona ti mette ansia. Capita a tanti, e si può andare un passo alla volta.',
        'Nelle foto sorridi con la bocca chiusa. Non devi vergognarti, e in visita si capisce cosa si può fare.',
      ],
      informale: [
        'Gengive che sanguinano? Succede. Ecco da dove parte.',
        'Dente che tira col gelato? Parliamone un attimo.',
      ],
      tecnico: [
        "La gengivite (l'infiammazione della gengiva) nasce dal biofilm batterico, la placca, che si deposita lungo il solco gengivale.",
        'La sensibilità al freddo compare quando la dentina (lo strato sotto lo smalto) resta scoperta vicino al colletto del dente.',
      ],
    },
    storie: {
      titolo: 'Le gengive che sanguinano',
      mito: 'Mito o verità sullo sbiancamento',
      quiz: 'Ogni quanto cambi lo spazzolino?',
      etichette: ['Il filo dimenticato', 'La paura della poltrona'],
      opzione: 'C. Quando si rovina',
      sondaggio: ['Uso il filo ogni sera', 'Solo lo spazzolino'],
      commento: 'Usare il filo è la scelta giusta',
      diagnosi: ['Carie', 'Parodontite', 'Ascesso'],
      frase: 'Mi lavo sempre i denti, eppure sanguinano',
      passi: ['Prendi il filo', 'Passalo piano tra due denti'],
      infinito: 'Passare',
      fuoriNicchia: 'niente consigli sulla schiena per uno studio dentistico',
      curiosita: 'sulla bocca o sui denti',
      fotoPer: 'uno studio dentistico',
      foto: ['dental chair modern clinic', 'toothbrush floss bathroom', 'dentist teeth model'],
    },
    segnaposto: {
      servizi: 'Es. Igiene dentale, ortodonzia, implantologia',
      target: 'Es. Famiglie, bambini, adulti che rimandano il controllo',
      trend: 'es: gengive che sanguinano, apparecchio invisibile, paura del dentista…',
    },
  },
  chiropratico: {
    domanda: 'Dopo otto ore alla scrivania ti alzi e la schiena non ne vuole sapere?',
    errore: 'Se lavori seduto e la schiena ti tira, smetti di fare questa cosa',
    erroreConcreto: 'restare fermo nella stessa posizione finché non fa male',
    lista: 'Tre segnali che la tua schiena soffre la scrivania',
    metodo: [
      'Quando la schiena tira dopo ore alla scrivania, la prima cosa che controllo in visita è…',
      'Quando la schiena tira dopo ore alla scrivania, la prima cosa che controlliamo in visita è…',
    ],
    curiosita: 'La sedia ergonomica forse non basta alla tua schiena',
    perche: 'le articolazioni della colonna che restano ferme per ore',
    nonCause: 'la sedia, lo schermo, il materasso',
    meccanismo: 'cosa succede nel corpo e perché',
    immagine: "è come un cardine che non gira da tempo: non è rotto, ha perso l'abitudine a muoversi",
    azione: 'Prova questo domani in ufficio: ogni ora alzati, fai due passi e ruota piano il busto a destra e a sinistra…',
    azioneSicura: AZIONE_MOVIMENTO,
    azioneVaga: 'cerca di stare più dritto',
    parolaCta: 'SCRIVANIA',
    inquadratura: INQUADRATURA_CORPO,
    frasePaziente: 'a fine giornata sono a pezzi',
    gancioDaFrase: 'A fine giornata hai la schiena a pezzi?',
    senzaGenere: ['ti alzi dalla sedia a fatica', 'passi ore davanti allo schermo'],
    parlato: PARLATO_CORPO,
    disciplina: 'la chiropratica',
    unaCausa: 'la colonna può essere una delle cause',
    campo: 'colonna, movimento, postura, abitudini',
    aggiunta: 'il movimento di ogni giorno',
    nomiTecnici: 'articolazioni, colonna e test',
    tono: {
      professionale: [
        'La schiena che tira dopo ore alla scrivania dipende spesso da quanto poco si muove la colonna durante il giorno: in visita vediamo dove.',
        'Quando il collo si irrigidisce davanti allo schermo, la prima cosa da capire è quali movimenti evita.',
      ],
      empatico: [
        "Arrivi a sera e ti alzi dalla sedia come se avessi vent'anni di più. Capita a tanti, e si può capire da dove nasce.",
        "Hai cambiato sedia, schermo e cuscino e la schiena tira ancora. Non è colpa tua, e c'è altro da guardare.",
      ],
      informale: [
        "Schiena a pezzi dopo l'ufficio? Succede. Ecco da dove parte.",
        'Collo di marmo davanti al pc? Parliamone un attimo.',
      ],
      tecnico: [
        'Nella lombalgia da postura seduta le faccette articolari (le piccole articolazioni tra le vertebre) restano a lungo nella stessa posizione.',
        'Nel tratto cervicale la rotazione dipende molto dalle prime due vertebre, atlante ed epistrofeo, che lavorano insieme.',
      ],
    },
    storie: {
      titolo: 'La schiena dopo otto ore alla scrivania',
      mito: 'Mito o verità sulla postura',
      quiz: 'Quante ore passi alla scrivania ogni giorno?',
      etichette: ["La sedia dell'ufficio", 'Il viaggio in treno'],
      opzione: 'C. Più di otto',
      sondaggio: ['Mi alzo ogni ora', 'Resto seduto fino a pranzo'],
      commento: 'Alzarsi ogni ora è la scelta giusta',
      diagnosi: ['Ernia del disco', 'Sciatica', 'Scoliosi'],
      frase: 'Ho la schiena bloccata',
      passi: ['Alzati dalla sedia', 'Ruota piano il busto'],
      infinito: 'Ruotare',
      fuoriNicchia: 'niente piani alimentari per uno studio di chiropratica',
      curiosita: 'sul corpo o sul disturbo',
      fotoPer: 'uno studio di chiropratica',
      foto: ['chiropractor spine model', 'office chair back pain', 'desk stretching break'],
    },
    segnaposto: {
      servizi: 'Es. Visita chiropratica, trattamento della colonna, consigli per la postura',
      target: 'Es. Chi lavora seduto, sportivi, autisti',
      trend: 'es: schiena e scrivania, collo rigido, postura alla guida…',
    },
  },
  logopedista: {
    domanda: 'Tuo figlio ha due anni e dice ancora poche parole?',
    errore: 'Se tuo figlio parla poco, smetti di fare questa cosa',
    erroreConcreto: 'anticipare ogni sua richiesta prima che provi a dirla',
    lista: 'Tre segnali da guardare nel linguaggio di tuo figlio a due anni',
    metodo: [
      'Quando un bambino parla poco, la prima cosa che osservo in valutazione è…',
      'Quando un bambino parla poco, la prima cosa che osserviamo in valutazione è…',
    ],
    curiosita: 'Il bambino che parla poco forse non è solo pigro',
    perche: 'il bambino che ottiene tutto con un gesto e non ha bisogno della parola',
    nonCause: 'la pigrizia, il carattere, il fratello maggiore che parla per lui',
    meccanismo: 'come si sviluppa il linguaggio e perché',
    immagine: "è come imparare ad andare in bici: se qualcuno tiene sempre il sellino, l'equilibrio non lo scopri mai",
    azione: "Prova questo stasera: quando ti indica una cosa, aspetta qualche secondo prima di dargliela e di' tu il nome a voce alta…",
    azioneSicura: "un gioco, un'abitudine in casa, un segnale da osservare",
    azioneVaga: 'stimolalo di più',
    parolaCta: 'PAROLE',
    inquadratura: 'primo piano, i giochi sul tavolo, il libro illustrato, testo a schermo',
    frasePaziente: 'capisce tutto ma non parla',
    gancioDaFrase: 'Capisce tutto ma non dice quasi niente?',
    senzaGenere: ['gli leggi una storia ogni sera', 'ti chiedi se sia solo questione di tempo'],
    parlato: [
      'Non un test. Io osservo. Poi ti spiego.',
      'Non un test. Osserviamo. Poi ti spieghiamo.',
      'Io non mi fermo a quante parole dice: guardo come gioca e come chiede le cose, e da lì capisco a che punto è.',
      'Non ci fermiamo a quante parole dice: guardiamo come gioca e come chiede le cose, e da lì capiamo a che punto è.',
    ],
    disciplina: 'la logopedia',
    unaCausa: 'il linguaggio può essere una delle cose da valutare',
    campo: 'linguaggio, voce, deglutizione, comunicazione',
    aggiunta: 'gli esercizi a casa',
    nomiTecnici: 'suoni, funzioni e termini della logopedia',
    tono: {
      professionale: [
        'A due anni un bambino che usa poche parole merita uno sguardo attento: in valutazione capiamo come comunica oggi.',
        'Quando la voce si abbassa a fine giornata, la prima cosa da capire è come viene usata durante il lavoro.',
      ],
      empatico: [
        'Tutti ti dicono di aspettare, e intanto il dubbio resta. È un pensiero che hanno tanti genitori, e si può chiarire.',
        'Vedi gli altri bambini chiacchierare e ti chiedi se hai sbagliato qualcosa. Non è colpa tua, e si può capire a che punto è.',
      ],
      informale: [
        'Due anni e poche parole? Succede. Ecco cosa guardare.',
        'Voce che sparisce a fine giornata? Parliamone un attimo.',
      ],
      tecnico: [
        "L'esplosione del vocabolario (il periodo in cui le parole aumentano in fretta) arriva con tempi diversi da bambino a bambino.",
        'La deglutizione deviata (la lingua che spinge contro i denti quando si inghiotte) si valuta osservando la posizione della lingua a riposo.',
      ],
    },
    storie: {
      titolo: 'Le prime parole a due anni',
      mito: 'Mito o verità sul ciuccio',
      quiz: 'Quando leggete insieme una storia?',
      etichette: ['Il gesto al posto della parola', 'La storia della sera'],
      opzione: 'C. Quasi mai',
      sondaggio: ['Leggiamo ogni sera', 'Guardiamo i cartoni'],
      commento: 'Leggere ogni sera è la scelta giusta',
      diagnosi: ['Dislessia', 'Disturbo del linguaggio', 'Balbuzie'],
      frase: 'Capisce tutto ma non parla',
      passi: ['Siediti davanti a lui', "Nomina l'oggetto che guarda"],
      infinito: 'Nominare',
      fuoriNicchia: 'niente esercizi per la schiena per uno studio di logopedia',
      curiosita: 'sul linguaggio o sulla voce',
      fotoPer: 'uno studio di logopedia',
      foto: ['speech therapy picture cards', 'picture book bedtime', 'wooden toys table'],
    },
    segnaposto: {
      servizi: 'Es. Valutazione del linguaggio, terapia della voce, rieducazione della deglutizione',
      target: 'Es. Genitori di bambini da 2 a 6 anni, insegnanti, adulti',
      trend: 'es: prime parole, balbuzie, voce che si abbassa…',
    },
  },
  podologo: {
    domanda: 'Hai un callo che torna sempre nello stesso punto del piede?',
    errore: 'Se un callo ti torna sempre nello stesso punto, smetti di fare questa cosa',
    erroreConcreto: 'toglierlo da solo con la lametta',
    lista: "Tre segnali che le tue scarpe non vanno d'accordo con i tuoi piedi",
    metodo: [
      'Quando un callo torna sempre lì, la prima cosa che controllo in visita è…',
      'Quando un callo torna sempre lì, la prima cosa che controlliamo in visita è…',
    ],
    curiosita: 'Il callo che torna forse non dipende dalla scarpa',
    perche: 'il peso del corpo che cade sempre sullo stesso punto del piede',
    nonCause: "la scarpa, la pelle secca, l'età",
    meccanismo: 'cosa succede nel piede e perché',
    immagine: "è come il sentiero in un prato: l'erba cambia proprio dove si passa sempre",
    azione: 'Prova questo stasera: guarda la suola delle scarpe che usi di più e nota in quale punto è più segnata…',
    azioneSicura: "una cosa da osservare, un'abitudine, un segnale da notare",
    azioneVaga: 'prenditi cura dei tuoi piedi',
    parolaCta: 'PIEDI',
    inquadratura: 'primo piano, il piede e la scarpa mostrati, la suola, schema',
    frasePaziente: 'non trovo una scarpa che mi stia bene',
    gancioDaFrase: 'Non trovi una scarpa che ti stia comoda?',
    senzaGenere: ['resti in piedi tutto il giorno', 'togli le scarpe appena entri in casa'],
    parlato: [
      'Non solo il callo. Io guardo il passo. Poi la scarpa.',
      'Non solo il callo. Guardiamo il passo. Poi la scarpa.',
      'Io non mi fermo al callo: guardo come appoggi il piede quando cammini, e da lì capisco perché torna sempre lì.',
      'Non ci fermiamo al callo: guardiamo come appoggi il piede quando cammini, e da lì capiamo perché torna sempre lì.',
    ],
    disciplina: 'la podologia',
    unaCausa: "l'appoggio del piede può essere una delle cause",
    campo: 'piedi, unghie, appoggio, scarpe',
    aggiunta: 'i controlli periodici',
    nomiTecnici: 'parti del piede, appoggi e trattamenti',
    tono: {
      professionale: [
        'Un callo che torna nello stesso punto indica spesso un appoggio che carica sempre lì: in visita vediamo come cammini.',
        "Quando un'unghia cresce verso la pelle, la prima cosa da capire è come viene tagliata e quale scarpa la stringe.",
      ],
      empatico: [
        "A fine giornata non vedi l'ora di toglierti le scarpe. Capita a tanti, e si può capire da dove nasce.",
        "D'estate eviti i sandali perché non ti piacciono i tuoi piedi. Non sei il solo, e in visita si vede cosa si può fare.",
      ],
      informale: [
        'Callo che torna sempre lì? Succede. Ecco da dove parte.',
        'Scarpe nuove e piedi a pezzi? Parliamone un attimo.',
      ],
      tecnico: [
        "L'ipercheratosi plantare (l'ispessimento della pelle sotto il piede) compare dove il carico si concentra a ogni passo.",
        "Nell'onicocriptosi (l'unghia incarnita) il bordo dell'unghia preme sulla pelle del solco laterale e la irrita.",
      ],
    },
    storie: {
      titolo: 'Il callo che torna sempre lì',
      mito: 'Mito o verità sulle unghie incarnite',
      quiz: 'Come tagli le unghie dei piedi?',
      etichette: ['La scarpa stretta', 'Il callo ostinato'],
      opzione: 'C. Dritte',
      sondaggio: ['Scarpe comode sempre', 'Tacchi anche al lavoro'],
      commento: 'Le scarpe comode sono la scelta giusta',
      diagnosi: ['Alluce valgo', 'Fascite plantare', 'Micosi'],
      frase: 'Ho sempre i piedi stanchi',
      passi: ['Togli le scarpe', 'Guarda la suola'],
      infinito: 'Guardare',
      fuoriNicchia: 'niente consigli sulla cervicale per uno studio di podologia',
      curiosita: 'sui piedi o su come camminiamo',
      fotoPer: 'uno studio di podologia',
      foto: ['podiatrist foot examination', 'worn shoe sole', 'barefoot walking floor'],
    },
    segnaposto: {
      servizi: 'Es. Trattamento dei calli, unghia incarnita, plantari su misura',
      target: 'Es. Chi lavora in piedi, persone con diabete, sportivi',
      trend: 'es: calli che tornano, unghia incarnita, scarpe e piedi stanchi…',
    },
  },
  ostetrica: {
    domanda: 'Sei al terzo trimestre e il pensiero del parto non ti fa dormire?',
    errore: 'Se il parto ti fa paura, smetti di fare questa cosa',
    erroreConcreto: 'leggere di notte i racconti di parto degli altri sui forum',
    lista: "Tre cose da mettere nella borsa per l'ospedale che quasi nessuno ricorda",
    metodo: [
      'Quando una donna mi parla della paura del parto, la prima cosa che le chiedo è…',
      'Quando una donna ci parla della paura del parto, la prima cosa che le chiediamo è…',
    ],
    curiosita: 'La paura del parto forse non riguarda il dolore',
    perche: 'non sapere cosa succederà, momento per momento',
    nonCause: "la soglia del dolore, l'età, il carattere",
    meccanismo: 'cosa succede nel corpo in gravidanza e perché',
    immagine: 'è come un viaggio in un posto nuovo: con la mappa in mano la strada è la stessa, ma fa meno paura',
    azione: 'Prova questo stasera: scrivi le tre domande sul parto che non hai ancora fatto a nessuno e portale al prossimo incontro…',
    azioneSicura: "una cosa da scrivere, un'abitudine, un segnale da notare",
    azioneVaga: 'cerca di stare tranquilla',
    parolaCta: 'PARTO',
    inquadratura: "primo piano, la borsa per l'ospedale, il pancione, testo a schermo",
    frasePaziente: 'ho paura di non farcela',
    gancioDaFrase: 'Hai paura di non farcela, il giorno del parto?',
    senzaGenere: ['non dormi al pensiero del parto', 'conti le settimane che mancano'],
    parlato: PARLATO_COLLOQUIO,
    disciplina: "l'assistenza dell'ostetrica",
    unaCausa: 'la gravidanza può essere una delle cause',
    campo: 'gravidanza, parto, allattamento, pavimento pelvico',
    aggiunta: 'gli incontri di preparazione',
    nomiTecnici: "fasi, parti del corpo e termini dell'ostetricia",
    tono: {
      professionale: [
        'La paura del parto nasce spesso dal non sapere cosa succederà: negli incontri vediamo insieme ogni fase.',
        "Quando l'allattamento fa male nei primi giorni, la prima cosa da guardare è come il bambino si attacca al seno.",
      ],
      empatico: [
        'Tutti ti danno consigli e nessuno ti chiede come stai. Capita a tante mamme, e qui se ne può parlare.',
        'Hai partorito da un mese e la stanchezza supera la gioia. Non hai sbagliato niente, e non devi tenerlo per te.',
      ],
      informale: [
        'Paura del parto? È normale. Ecco da dove partire.',
        'Allattamento in salita? Parliamone un attimo.',
      ],
      tecnico: [
        'Il pavimento pelvico (i muscoli che sostengono vescica e utero) lavora in gravidanza sotto un carico che cresce di mese in mese.',
        'Nei prodromi (la fase che precede il travaglio attivo) le contrazioni sono irregolari e possono attenuarsi cambiando posizione.',
      ],
    },
    storie: {
      titolo: "La borsa per l'ospedale",
      mito: "Mito o verità sull'allattamento",
      quiz: 'Quando si prepara la borsa per il parto?',
      etichette: ['La paura del parto', 'Le notti in bianco'],
      opzione: "C. All'ultimo momento",
      sondaggio: ['Seguo un corso preparto', 'Mi informo per conto mio'],
      commento: 'Il corso preparto è la scelta giusta',
      diagnosi: ['Diabete gestazionale', 'Mastite', 'Depressione post parto'],
      frase: 'Nessuno mi aveva detto che sarebbe stato così',
      passi: ['Mettiti in una posizione comoda', 'Appoggia una mano sulla pancia'],
      infinito: 'Appoggiare',
      fuoriNicchia: "niente consigli sull'allenamento con i pesi per uno studio di ostetricia",
      curiosita: 'sulla gravidanza o sul corpo della donna',
      fotoPer: 'uno studio di ostetricia',
      foto: ['hospital bag pregnancy', 'prenatal class mats', 'newborn crib nursery'],
    },
    segnaposto: {
      servizi: "Es. Corso preparto, sostegno all'allattamento, riabilitazione del pavimento pelvico",
      target: 'Es. Donne in gravidanza, neomamme, donne in menopausa',
      trend: 'es: paura del parto, allattamento, pavimento pelvico dopo il parto…',
    },
  },
  medico_estetico: {
    domanda: "Ti guardi allo specchio e vedi macchie che un anno fa non c'erano?",
    errore: 'Se hai macchie sul viso, smetti di fare questa cosa',
    erroreConcreto: "provare un prodotto schiarente dopo l'altro senza una visita",
    lista: 'Tre domande da fare prima di qualsiasi trattamento al viso',
    metodo: [
      'Quando qualcuno mi chiede un trattamento per il viso, la prima cosa che guardo in visita è…',
      'Quando qualcuno ci chiede un trattamento per il viso, la prima cosa che guardiamo in visita è…',
    ],
    curiosita: "Le macchie sul viso forse non vengono solo dal sole dell'estate",
    perche: 'la pelle che si difende dalla luce anche nei mesi in cui non ci pensi',
    nonCause: "l'età, la crema sbagliata, lo stress",
    meccanismo: 'cosa succede nella pelle e perché',
    immagine: "è come un ombrello che la pelle apre da sola: dove il sole insiste di più, l'ombrello resta aperto",
    azione: 'Prova questo stasera: guarda la pelle alla luce della finestra e segna dove sono le macchie, così in visita sai cosa far vedere…',
    azioneSicura: "un'abitudine, una cosa da osservare allo specchio, una domanda da preparare per la visita",
    azioneVaga: 'prenditi cura della tua pelle',
    parolaCta: 'PELLE',
    inquadratura: 'primo piano del medico, lo studio, uno schema della pelle, testo a schermo',
    frasePaziente: "non voglio sembrare un'altra persona",
    gancioDaFrase: 'Hai paura di non riconoscerti più allo specchio?',
    senzaGenere: ['ti guardi allo specchio la mattina', 'rimandi la visita perché non sai cosa chiedere'],
    parlato: [
      'Non un trattamento. Io guardo la pelle. Poi decido.',
      'Non un trattamento. Guardiamo la pelle. Poi decidiamo.',
      'Io non parto dal trattamento che hai visto online: guardo la tua pelle, ti chiedo cosa ti aspetti, e solo dopo ti dico cosa ha senso.',
      'Non partiamo dal trattamento che hai visto online: guardiamo la tua pelle, ti chiediamo cosa ti aspetti, e solo dopo ti diciamo cosa ha senso.',
    ],
    disciplina: 'la medicina estetica',
    unaCausa: 'le cause possono essere più di una',
    campo: 'pelle, visita medica, trattamenti che si decidono con il medico',
    aggiunta: 'la visita medica',
    nomiTecnici: 'strati della pelle, sostanze e trattamenti',
    tono: {
      professionale: [
        'Ogni trattamento parte da una visita medica: lì capiamo cosa chiede la pelle e cosa ha senso fare.',
        "Quando compaiono macchie sul viso, la prima cosa da capire è da quanto ci sono e come cambia la pelle durante l'anno.",
      ],
      empatico: [
        'Ti piacerebbe vederti più riposato, ma hai paura di un effetto finto. È un dubbio che hanno in tanti, e in visita se ne parla.',
        'Non sai da dove cominciare e temi che ti propongano di tutto. È giusto fare domande, e nessuno deve metterti fretta.',
      ],
      informale: [
        'Macchie comparse dal nulla? Succede. Ecco da dove partire.',
        'Mille creme e nessuna idea? Parliamone un attimo.',
      ],
      tecnico: [
        'Il fotoinvecchiamento (i cambiamenti della pelle dovuti al sole) riguarda il derma, lo strato sotto la superficie, dove stanno collagene ed elastina.',
        'Le macchie solari nascono da un accumulo di melanina (il pigmento della pelle) nelle zone più esposte alla luce.',
      ],
    },
    storie: {
      titolo: 'Le macchie comparse sul viso',
      mito: 'Mito o verità sulla protezione solare',
      quiz: 'Usi la protezione solare in inverno?',
      etichette: ['La crema dimenticata', 'Il dubbio allo specchio'],
      opzione: 'C. Solo al mare',
      sondaggio: ["Protezione tutto l'anno", "Solo d'estate"],
      commento: "La protezione tutto l'anno è la scelta giusta",
      diagnosi: ['Melasma', 'Rosacea', 'Cheratosi'],
      frase: "Non voglio sembrare un'altra persona",
      passi: ['Mettiti davanti alla finestra', 'Guarda la pelle alla luce naturale'],
      infinito: 'Guardare',
      fuoriNicchia: 'niente consigli sulla dieta per uno studio di medicina estetica',
      curiosita: 'sulla pelle o su come cambia nel tempo',
      fotoPer: 'uno studio di medicina estetica',
      foto: ['aesthetic clinic consultation room', 'skincare mirror morning', 'sunscreen bottle shelf'],
    },
    segnaposto: {
      servizi: 'Es. Visita di medicina estetica, trattamenti per la pelle del viso, biorivitalizzazione',
      target: 'Es. Donne e uomini dai 35 anni in su',
      trend: 'es: macchie sul viso, protezione solare, prima visita di medicina estetica…',
    },
  },
  medico: {
    domanda: 'Ti misuri la pressione solo quando ti gira la testa?',
    errore: 'Se misuri la pressione a casa, smetti di fare questa cosa',
    erroreConcreto: 'misurarla appena salite le scale o subito dopo il caffè',
    lista: 'Tre cose da fare prima di misurare la pressione a casa',
    metodo: [
      'Quando qualcuno arriva con i valori della pressione, la prima cosa che chiedo in visita è…',
      'Quando qualcuno arriva con i valori della pressione, la prima cosa che chiediamo in visita è…',
    ],
    curiosita: 'La pressione che misuri a casa forse non è quella che conta',
    perche: 'la pressione che cambia durante la giornata e con quello che hai appena fatto',
    nonCause: "l'ansia del momento, il caffè, l'età",
    meccanismo: 'cosa succede nel corpo e perché',
    immagine: "è come pesarsi con il cappotto addosso: il numero c'è, ma non è quello giusto",
    azione: 'Prova questo domattina: siediti cinque minuti in silenzio, appoggia il braccio sul tavolo e solo dopo misura la pressione, poi segna il valore…',
    azioneSicura: "una misurazione fatta bene, una cosa da annotare, un segnale da notare",
    azioneVaga: 'tieni sotto controllo i valori',
    parolaCta: 'PRESSIONE',
    inquadratura: 'primo piano, lo strumento mostrato, il diario dei valori, schema',
    frasePaziente: 'mi sento bene, perché dovrei controllarmi',
    gancioDaFrase: 'Ti senti bene e rimandi i controlli?',
    senzaGenere: ['rimandi gli esami da un anno', 'misuri la pressione ogni tanto'],
    parlato: PARLATO_COLLOQUIO,
    disciplina: 'le altre cure',
    unaCausa: 'le cause possono essere più di una',
    campo: 'visite, esami, prevenzione, terapie decise in visita',
    aggiunta: 'i controlli periodici',
    nomiTecnici: 'organi, esami e termini medici',
    tono: {
      professionale: [
        'Una pressione misurata una volta sola dice poco: in visita guardiamo i valori di più giorni.',
        "Quando un esame esce dai valori di riferimento, la prima cosa da capire è com'era negli anni precedenti.",
      ],
      empatico: [
        'Rimandi i controlli perché hai paura di quello che potrebbero dire. Capita a tanti, e sapere aiuta a decidere.',
        'Esci dalla visita e ti accorgi di non aver fatto la domanda che contava. Succede spesso, e la si può preparare prima.',
      ],
      informale: [
        'Pressione misurata di corsa? Il numero inganna. Ecco perché.',
        'Esami nel cassetto da un anno? Parliamone un attimo.',
      ],
      tecnico: [
        'La pressione arteriosa segue un ritmo circadiano (cambia nelle ventiquattro ore): per questo una singola misura non basta a descriverla.',
        'Il colesterolo LDL (quello che si deposita nelle arterie) si valuta insieme agli altri fattori di rischio, non da solo.',
      ],
    },
    storie: {
      titolo: 'Misurare la pressione a casa',
      mito: 'Mito o verità sul colesterolo',
      quiz: 'Quando misuri la pressione?',
      etichette: ['Il controllo rimandato', 'Il valore fuori posto'],
      opzione: 'C. Solo dal medico',
      sondaggio: ['Faccio gli esami ogni anno', 'Solo se sto male'],
      commento: 'Fare gli esami ogni anno è la scelta giusta',
      diagnosi: ['Ipertensione', 'Diabete', 'Aritmia'],
      frase: 'Sto bene, non mi serve un controllo',
      passi: ['Siediti', 'Appoggia il braccio sul tavolo'],
      infinito: 'Appoggiare',
      fuoriNicchia: 'niente esercizi per la schiena per uno studio di cardiologia',
      curiosita: 'sul corpo o sulla prevenzione',
      fotoPer: 'uno studio medico specialistico',
      foto: ['blood pressure monitor table', 'doctor consultation desk', 'medical checkup results'],
    },
    segnaposto: {
      servizi: 'Es. Visita specialistica, ecografia, controlli periodici',
      target: 'Es. Adulti sopra i 40 anni, sportivi, famiglie',
      trend: 'es: pressione alta, esami di controllo, prevenzione dopo i 50…',
    },
  },
  altro: {
    domanda: 'Arrivi a sera senza energie e non capisci perché?',
    errore: 'Se arrivi a sera senza energie, smetti di fare questa cosa',
    erroreConcreto: 'saltare tutte le pause per finire prima',
    lista: 'Tre segnali che la tua giornata ha bisogno di una pausa in più',
    metodo: [
      'Quando qualcuno mi racconta questa stanchezza, la prima cosa che chiedo al primo incontro è…',
      'Quando qualcuno ci racconta questa stanchezza, la prima cosa che chiediamo al primo incontro è…',
    ],
    curiosita: 'La stanchezza della sera forse non dipende da quanto lavori',
    perche: 'le pause che salti durante la giornata',
    nonCause: "l'età, il lavoro, il poco tempo",
    meccanismo: 'cosa succede e perché',
    immagine: 'è come il telefono: se non lo metti mai in carica, a sera si spegne',
    azione: 'Prova questo domani: metti una sveglia a metà mattina, alzati e fai due minuti di pausa vera…',
    azioneSicura: "un'abitudine, una cosa da annotare, un segnale da notare",
    azioneVaga: 'prenditi cura di te',
    parolaCta: 'PAUSA',
    inquadratura: "primo piano, il gesto mostrato, l'ambiente di lavoro, testo a schermo",
    frasePaziente: 'non ho mai tempo per me',
    gancioDaFrase: 'Non trovi mai tempo per te?',
    senzaGenere: ['arrivi a sera senza energie', 'salti la pausa per finire prima'],
    parlato: PARLATO_COLLOQUIO,
    disciplina: 'il tuo lavoro',
    unaCausa: 'le cause possono essere più di una',
    campo: 'quello che fai ogni giorno con le persone che segui',
    aggiunta: 'il percorso seguito',
    nomiTecnici: 'termini del tuo settore',
    tono: {
      professionale: [
        'La stanchezza che arriva ogni sera dipende spesso da come è organizzata la giornata: al primo incontro capiamo dove.',
        "Quando un'abitudine non regge più di una settimana, la prima cosa da capire è quanto era grande il primo passo.",
      ],
      empatico: [
        'Arrivi a sera e non hai più energie per niente. Capita a tanti, e si può capire da dove partire.',
        'Ti prometti di cominciare lunedì e poi la settimana ti travolge. Non è colpa tua, e si può partire più in piccolo.',
      ],
      informale: [
        'Senza energie già alle sei? Succede. Ecco da dove parte.',
        'Buoni propositi finiti al martedì? Parliamone un attimo.',
      ],
      tecnico: [
        "Un'abitudine nuova regge meglio quando è legata a un gesto che fai già ogni giorno (il cosiddetto aggancio).",
        "Il recupero durante la giornata conta quanto quello della notte: pause brevi e regolari aiutano a tenere stabile l'attenzione.",
      ],
    },
    storie: {
      titolo: 'La stanchezza della sera',
      mito: 'Mito o verità sulle abitudini',
      quiz: 'Quante pause fai in una giornata?',
      etichette: ['La pausa saltata', 'Il lunedì che non arriva'],
      opzione: 'C. Nessuna',
      sondaggio: ['Mi fermo ogni due ore', 'Tiro dritto fino a sera'],
      commento: 'Fermarsi ogni due ore è la scelta giusta',
      diagnosi: ['Stress cronico', 'Burnout', 'Anemia'],
      frase: 'Non ho mai tempo per me',
      passi: ['Alzati dalla sedia', 'Fai dieci passi'],
      infinito: 'Fare',
      fuoriNicchia: 'niente temi lontani dal lavoro di chi pubblica',
      curiosita: 'sul tema di cui si occupa chi pubblica',
      fotoPer: 'uno studio professionale',
      foto: ['consultation desk notebook', 'window coffee break', 'morning planning notebook'],
    },
    segnaposto: {
      servizi: 'Es. Consulenza individuale, percorsi di gruppo, incontri online',
      target: 'Es. Adulti che lavorano, famiglie, sportivi',
      trend: 'es: stanchezza, abitudini, organizzazione della giornata…',
    },
  },
};

export const DEFAULT_PROFESSION_ID: ProfessionId = 'fisioterapista';

const CATEGORIE_COMUNI = ['Salute e Benessere', 'Studio Professionale'];

export const PROFESSIONS: ProfessionProfile[] = [
  {
    id: 'fisioterapista',
    esempi: ESEMPI.fisioterapista,
    label: 'Fisioterapista',
    labelPlural: 'fisioterapisti',
    settore: 'fisioterapia e riabilitazione',
    kicker: 'FISIOTERAPIA',
    luogo: 'studio',
    cliente: 'paziente',
    clientePlurale: 'pazienti',
    keywords: [
      { re: '\\bfisioterap', peso: 3 },
      { re: '\\bfisio\\b', peso: 2 },
      { re: '\\briabilitaz', peso: 2 },
      { re: '\\btecar', peso: 2 },
      { re: '\\bonde d.urto', peso: 2 },
      { re: '\\bposturolog', peso: 1 },
      { re: '\\brieducazione', peso: 1 },
      { re: '\\bterapia manuale', peso: 1 },
      { re: '\\bmal di schiena', peso: 1 },
      { re: '\\bcervical', peso: 1 },
      { re: '\\bphysio', peso: 2 },
    ],
    categorie: ['Fisioterapia', 'Riabilitazione', 'Medicina dello Sport', 'Fisioterapia Pediatrica', 'Fisioterapia in Gravidanza', 'Posturologia'],
    temiEsempio: [
      'Esercizi per il mal di schiena da scrivania',
      'Prevenzione infortuni sportivi',
      'Riabilitazione post-operatoria',
      'Routine di stretching mattutino',
      'Fisioterapia per anziani',
      'Recupero da distorsione alla caviglia',
      'Postura corretta al computer',
      'Benefici della terapia manuale',
    ],
    promptContext:
      'Parla di dolore, movimento, postura, recupero dopo infortuni e interventi, esercizi terapeutici, trattamenti manuali e strumentali. Lessico: valutazione, trattamento, seduta, esercizio, recupero funzionale. Mai promettere guarigioni certe o tempi garantiti.',
    imageScene:
      'centro di fisioterapia e riabilitazione in Italia: lettino, attrezzi riabilitativi, palestra terapeutica, trattamento manuale',
    imageSubject: 'il trattamento o la parte del corpo',
    imageOutfit: 'abbigliamento sportivo neutro o divisa sanitaria semplice',
    imageWhitelist: [],
    imageUnblacklist: [],
    stockFallbackQuery: 'physiotherapy clinic patient',
    keywordExamples: [
      'Slide "prevenzione dolore" -> ["physiotherapy prevention", "spine checkup clinic", "back care specialist"]',
      'Slide "mal di schiena cronico" -> ["chronic back pain office", "lower back pain treatment", "physiotherapist spine therapy"]',
      'Slide "postura corretta" -> ["posture correction therapy", "spine alignment physiotherapy", "posture assessment clinic"]',
      'Slide "esercizi riabilitativi" -> ["rehabilitation exercise clinic", "therapeutic exercise physiotherapy", "guided recovery exercise"]',
      'Slide "ginocchio dello sportivo" -> ["sport knee injury clinic", "knee rehabilitation specialist", "athlete knee therapy"]',
    ],
    placeholder: {
      cover: { kicker: 'FISIOTERAPIA', title: 'PERCHÉ LA SPALLA FA MALE ANCHE DA FERMA' },
      content: {
        number: '02',
        label: 'IL METODO',
        title: 'LA POSTURA NON È LA CAUSA',
        body: 'Il dolore persistente dipende da più fattori che agiscono insieme. Ridurlo a un solo elemento porta a scelte poco efficaci.',
      },
      cta: { title: 'PRENOTA UNA VALUTAZIONE', body: 'Scrivici in direct per parlarne.' },
    },
  },
  {
    id: 'osteopata',
    esempi: ESEMPI.osteopata,
    label: 'Osteopata',
    labelPlural: 'osteopati',
    settore: 'osteopatia',
    kicker: 'OSTEOPATIA',
    luogo: 'studio',
    cliente: 'paziente',
    clientePlurale: 'pazienti',
    keywords: [
      { re: '\\bosteopat', peso: 3 },
      { re: '\\btrattamento osteopatico', peso: 3 },
      { re: '\\bcraniosacral', peso: 2 },
      { re: '\\bviscerale', peso: 1 },
    ],
    categorie: ['Osteopatia', 'Posturologia', 'Osteopatia Pediatrica', 'Osteopatia in Gravidanza'],
    temiEsempio: [
      'Quando andare dall\'osteopata',
      'Mal di testa e tensioni cervicali',
      'Osteopatia per neonati e bambini',
      'Osteopatia in gravidanza',
      'Il corpo come sistema unico',
      'Dolore lombare e stile di vita',
      'Reflusso e tensioni del diaframma',
      'Differenza tra osteopata e fisioterapista',
    ],
    promptContext:
      'Parla di equilibrio globale del corpo, tensioni, mobilità, trattamento manuale dolce, prevenzione. Lessico: trattamento, seduta, valutazione, globalità. Mai presentare l\'osteopatia come cura di malattie né promettere risultati certi.',
    imageScene:
      'studio di osteopatia luminoso e accogliente in Italia: lettino da trattamento, trattamento manuale delicato, ambiente ordinato',
    imageSubject: 'il trattamento manuale o la parte del corpo',
    imageOutfit: 'abbigliamento comodo neutro o polo da professionista',
    imageWhitelist: [],
    imageUnblacklist: [],
    stockFallbackQuery: 'osteopathy manual therapy treatment',
    keywordExamples: [
      'Slide "trattamento osteopatico" -> ["osteopathy manual therapy", "osteopath treatment session", "spine manual treatment"]',
      'Slide "cervicale e mal di testa" -> ["neck manual therapy", "osteopath neck treatment", "tension headache treatment"]',
      'Slide "neonati" -> ["pediatric osteopathy", "baby gentle treatment", "infant osteopath session"]',
    ],
    placeholder: {
      cover: { kicker: 'OSTEOPATIA', title: 'PERCHÉ IL MAL DI TESTA PARTE DAL COLLO' },
      content: {
        number: '02',
        label: 'IL METODO',
        title: 'IL CORPO LAVORA COME UN SISTEMA',
        body: 'Una tensione in un punto cambia il modo in cui si muove tutto il resto. Per questo guardiamo l\'insieme, non il sintomo.',
      },
      cta: { title: 'PRENOTA UN TRATTAMENTO', body: 'Scrivici in direct per parlarne.' },
    },
  },
  {
    id: 'poliambulatorio',
    esempi: ESEMPI.poliambulatorio,
    label: 'Poliambulatorio / centro medico',
    labelPlural: 'poliambulatori e centri medici',
    settore: 'servizi sanitari di un centro medico polispecialistico',
    kicker: 'CENTRO MEDICO',
    luogo: 'centro',
    cliente: 'paziente',
    clientePlurale: 'pazienti',
    keywords: [
      { re: '\\bpoliambulator', peso: 3 },
      { re: '\\bcentro medic', peso: 3 },
      { re: '\\bpolispecialist', peso: 3 },
      { re: '\\bmultispecialist', peso: 3 },
      { re: '\\bpoliclinic', peso: 2 },
      { re: '\\bambulator', peso: 1 },
      { re: '\\bspecialist', peso: 1 },
    ],
    categorie: ['Poliambulatorio', 'Medicina Specialistica', 'Diagnostica', 'Riabilitazione', 'Medicina dello Sport'],
    temiEsempio: [
      'Tutte le specialità in un unico centro',
      'Come prenotare una visita specialistica',
      'Check-up di prevenzione annuale',
      'Il percorso del paziente dal primo contatto',
      'Quando serve una seconda opinione',
      'Il team del centro si presenta',
      'Come si prenota una visita nel centro',
      'Prevenzione per tutta la famiglia',
    ],
    promptContext:
      'Parla come un centro con più specialisti: continuità di cura, team, prenotazione semplice, prevenzione, percorsi integrati. Lessico: visita, specialista, equipe, percorso, prenotazione. Usa la prima persona plurale, salvo che il Brand Kit dica altro. Niente promesse di guarigione.',
    imageScene:
      'poliambulatorio moderno in Italia: reception accogliente, sala visite, equipe di specialisti, corridoio luminoso',
    imageSubject: 'la visita, il servizio o il reparto',
    imageOutfit: 'camice o divisa sanitaria semplice, abiti ordinati alla reception',
    imageWhitelist: ['reception', 'medical center', 'examination', 'consultation room', 'specialist'],
    imageUnblacklist: [],
    stockFallbackQuery: 'medical center doctor patient consultation',
    keywordExamples: [
      'Slide "prenota la visita" -> ["medical center reception", "clinic appointment desk", "doctor consultation room"]',
      'Slide "il nostro team" -> ["medical team clinic", "doctors staff hospital corridor", "healthcare team meeting"]',
      'Slide "check-up" -> ["health checkup doctor", "blood pressure measurement clinic", "preventive medical exam"]',
    ],
    placeholder: {
      cover: { kicker: 'CENTRO MEDICO', title: 'PERCHÉ RIMANDI LA VISITA DA MESI' },
      content: {
        number: '02',
        label: 'IL PERCORSO',
        title: 'UN SOLO POSTO, TUTTI GLI SPECIALISTI',
        body: 'Visite, esami e controlli nello stesso centro, con specialisti che si parlano. Un solo posto, un solo percorso.',
      },
      cta: { title: 'PRENOTA LA TUA VISITA', body: 'Scrivici in direct per parlarne.' },
    },
  },
  {
    id: 'nutrizionista',
    esempi: ESEMPI.nutrizionista,
    label: 'Nutrizionista / dietista',
    labelPlural: 'nutrizionisti e dietisti',
    settore: 'nutrizione e alimentazione',
    kicker: 'NUTRIZIONE',
    luogo: 'studio',
    cliente: 'paziente',
    clientePlurale: 'pazienti',
    keywords: [
      { re: '\\bnutrizion', peso: 3 },
      { re: '\\bdietist', peso: 3 },
      { re: '\\bdietolog', peso: 3 },
      { re: '\\balimentaz', peso: 2 },
      { re: '\\bdieta\\b', peso: 2 },
      { re: '\\bdiete\\b', peso: 2 },
      { re: '\\bpiano alimentare', peso: 3 },
      { re: '\\bpiani alimentari', peso: 3 },
      { re: '\\bdimagr', peso: 1 },
      { re: '\\bbioimpedenz', peso: 2 },
      { re: '\\bcomposizione corporea', peso: 2 },
      { re: '\\bnutrition', peso: 2 },
      { re: '\\bricett', peso: 1 },
      { re: '\\bmetabolism', peso: 1 },
    ],
    categorie: ['Nutrizione', 'Nutrizione Sportiva', 'Nutrizione Clinica', 'Educazione Alimentare', 'Composizione Corporea'],
    temiEsempio: [
      'Colazione: gli errori più comuni',
      'Perché le diete fai da te non durano',
      'Spuntini intelligenti in ufficio',
      'Leggere le etichette al supermercato',
      'Alimentazione e sonno',
      'Idratazione: quanto bere davvero',
      'Mangiare bene con poco tempo',
      'Peso che non scende: le cause nascoste',
    ],
    promptContext:
      'Parla di abitudini alimentari, piani personalizzati, composizione corporea, educazione alimentare, rapporto con il cibo, energia e benessere quotidiano. Lessico: piano alimentare, consulenza, abitudini, porzioni, equilibrio. Vietato: diete miracolose, chili persi in X giorni, demonizzare alimenti, consigli medici su patologie, diagnosi.',
    imageScene:
      'studio di nutrizione o cucina luminosa in Italia: alimenti freschi, verdura e frutta, piatti bilanciati, bilancia e strumenti per la composizione corporea, consulenza al tavolo',
    imageSubject: 'l\'alimento, il pasto o l\'abitudine alimentare',
    imageOutfit: 'abiti quotidiani curati o camice bianco leggero',
    imageWhitelist: [
      'food', 'healthy food', 'vegetables', 'vegetable', 'fruit', 'fruits', 'salad', 'meal', 'breakfast', 'lunch', 'dinner',
      'nutrition', 'nutritionist', 'diet', 'dietitian', 'kitchen', 'cooking', 'eating', 'eat', 'plate', 'bowl',
      'scale', 'weight', 'water', 'hydration', 'smoothie', 'grocery', 'supermarket', 'label',
      'cibo', 'verdura', 'verdure', 'frutta', 'insalata', 'colazione', 'pranzo', 'cena', 'nutrizione', 'dieta', 'cucina', 'bilancia',
    ],
    imageUnblacklist: ['food', 'cooking', 'recipe'],
    stockFallbackQuery: 'nutritionist healthy food consultation',
    keywordExamples: [
      'Slide "colazione sbagliata" -> ["healthy breakfast table", "oatmeal fruit bowl", "nutritionist breakfast plan"]',
      'Slide "leggere le etichette" -> ["reading food label supermarket", "grocery shopping nutrition", "woman checking food package"]',
      'Slide "piano alimentare" -> ["nutritionist consultation office", "dietitian meal plan desk", "healthy meal prep containers"]',
      'Slide "idratazione" -> ["glass of water kitchen", "woman drinking water morning", "water bottle healthy habit"]',
    ],
    placeholder: {
      cover: { kicker: 'NUTRIZIONE', title: 'PERCHÉ LA DIETA NON BASTA DA SOLA' },
      content: {
        number: '02',
        label: 'IL METODO',
        title: 'NON È FORZA DI VOLONTÀ',
        body: 'Quando il piano non regge, quasi sempre il problema sono le abitudini intorno al pasto, non la persona. Si lavora su quelle.',
      },
      cta: { title: 'PRENOTA UNA CONSULENZA', body: 'Scrivici in direct per parlarne.' },
    },
  },
  {
    id: 'personal_trainer',
    esempi: ESEMPI.personal_trainer,
    label: 'Personal trainer',
    labelPlural: 'personal trainer e preparatori atletici',
    settore: 'allenamento e preparazione fisica',
    kicker: 'ALLENAMENTO',
    luogo: 'palestra',
    cliente: 'cliente',
    clientePlurale: 'clienti',
    keywords: [
      { re: '\\bpersonal train', peso: 3 },
      { re: '\\bpersonal-train', peso: 3 },
      { re: '\\bpreparat(ore|ori|rice) atletic', peso: 3 },
      { re: '\\bpreparazione atletica', peso: 3 },
      { re: '\\bchinesiolog', peso: 2 },
      { re: '\\ballenament', peso: 2 },
      { re: '\\ballenator', peso: 2 },
      { re: '\\bpalestr', peso: 2 },
      { re: '\\bfitness', peso: 2 },
      { re: '\\bworkout', peso: 2 },
      { re: '\\bcoach\\b', peso: 1 },
      { re: '\\bforza\\b', peso: 1 },
      { re: '\\bipertrof', peso: 2 },
      { re: '\\bscheda\\b', peso: 1 },
      { re: '\\bfunctional', peso: 1 },
      { re: '\\bcrossfit', peso: 2 },
    ],
    categorie: ['Personal Training', 'Preparazione Atletica', 'Allenamento Funzionale', 'Fitness', 'Ginnastica Posturale'],
    temiEsempio: [
      'Perché non vedi risultati in palestra',
      'Allenarsi 3 volte a settimana basta?',
      'Riscaldamento: quello che tutti saltano',
      'Forza dopo i 40 anni',
      'Dimagrire con i pesi, non solo cardio',
      'Il recupero conta quanto l\'allenamento',
      'Esercizi da fare a casa in 15 minuti',
      'Come scegliere la scheda giusta',
    ],
    promptContext:
      'Parla di allenamento personalizzato, forza, mobilità, progressione, costanza, recupero, abitudini quotidiane, motivazione concreta. Lessico: scheda, seduta, serie, progressione, recupero, obiettivo. Da\' del tu con energia ma senza gergo da influencer. Vietato: promettere trasformazioni in tempi fissi, consigli medici o su patologie, estremismi alimentari.',
    imageScene:
      'palestra moderna o spazio per allenamento funzionale in Italia: manubri, kettlebell, bilanciere, tappetini, trainer che segue il cliente durante l\'esercizio',
    imageSubject: 'l\'esercizio, l\'attrezzo o il gesto atletico',
    imageOutfit: 'abbigliamento sportivo tecnico, trainer con maglietta semplice',
    imageWhitelist: [
      'gym', 'fitness', 'workout', 'training', 'trainer', 'personal trainer', 'exercise', 'exercising', 'dumbbell', 'dumbbells',
      'kettlebell', 'barbell', 'weights', 'weight training', 'strength', 'squat', 'push up', 'plank', 'running', 'treadmill',
      'stretching', 'yoga mat', 'athlete', 'sport', 'sports', 'cardio', 'crossfit', 'functional training',
      'palestra', 'allenamento', 'esercizio', 'manubri', 'pesi', 'atleta', 'sport',
    ],
    imageUnblacklist: ['muscular', 'fitness model', 'gym selfie', 'crossfit'],
    stockFallbackQuery: 'personal trainer gym training session',
    keywordExamples: [
      'Slide "non vedi risultati" -> ["personal trainer coaching client gym", "woman lifting dumbbells trainer", "strength training session"]',
      'Slide "riscaldamento" -> ["dynamic warm up gym", "stretching before workout", "mobility exercise mat"]',
      'Slide "forza dopo i 40" -> ["mature man weight training", "middle aged woman dumbbells", "strength training older adult"]',
      'Slide "allenamento a casa" -> ["home workout living room", "bodyweight exercise mat", "woman exercising at home"]',
    ],
    placeholder: {
      cover: { kicker: 'ALLENAMENTO', title: 'PERCHÉ NON VEDI RISULTATI IN PALESTRA' },
      content: {
        number: '02',
        label: 'IL METODO',
        title: 'NON È IL PESO. È LA PROGRESSIONE',
        body: 'Fare sempre la stessa seduta non cambia il corpo. Si cambia un parametro alla volta, con un piano che si adatta a te.',
      },
      cta: { title: 'PRENOTA UNA PROVA', body: 'Scrivici in direct per parlarne.' },
    },
  },
  {
    id: 'psicologo',
    esempi: ESEMPI.psicologo,
    label: 'Psicologo / psicoterapeuta',
    labelPlural: 'psicologi e psicoterapeuti',
    settore: 'psicologia e benessere mentale',
    kicker: 'PSICOLOGIA',
    luogo: 'studio',
    cliente: 'paziente',
    clientePlurale: 'pazienti',
    keywords: [
      { re: '\\bpsicolog', peso: 3 },
      { re: '\\bpsicoterap', peso: 3 },
      { re: '\\bpsicoterapeut', peso: 3 },
      { re: '\\bansia\\b', peso: 1 },
      { re: '\\bbenessere mentale', peso: 2 },
      { re: '\\bsalute mentale', peso: 2 },
      { re: '\\bmindfulness', peso: 1 },
    ],
    categorie: ['Psicologia', 'Psicoterapia', 'Psicologia dell\'Età Evolutiva', 'Terapia di Coppia', 'Benessere Mentale'],
    temiEsempio: [
      'Ansia: quando chiedere aiuto',
      'Stress da lavoro e segnali da non ignorare',
      'Cosa succede nel primo colloquio',
      'Dormire male: il ruolo dei pensieri',
      'Come parlare di emozioni ai figli',
      'Miti sulla psicoterapia',
      'Pause mentali durante la giornata',
      'Relazioni che stancano: perché',
    ],
    promptContext:
      'Parla di emozioni, pensieri, relazioni, stress, abitudini mentali, percorso di consapevolezza, con tono accogliente e mai giudicante. Lessico: colloquio, percorso, consapevolezza, strumenti, spazio. Vietato: diagnosi, etichette cliniche sulle persone, promesse di risoluzione, toni allarmistici, consigli su farmaci.',
    imageScene:
      'studio di psicologia tranquillo in Italia: poltrone, luce calda, piante, ambiente raccolto, colloquio sereno',
    imageSubject: 'il momento di vita, l\'emozione o il contesto quotidiano',
    imageOutfit: 'abiti quotidiani curati, nessuna divisa',
    imageWhitelist: [
      'psychology', 'psychologist', 'therapy session', 'counseling', 'mental health', 'mindfulness', 'calm', 'meditation',
      'conversation', 'talking', 'listening', 'thinking', 'anxiety', 'stress', 'relax', 'couch', 'armchair', 'journal', 'writing',
      'psicologia', 'colloquio', 'ascolto', 'calma', 'ansia', 'stress',
    ],
    imageUnblacklist: [],
    stockFallbackQuery: 'psychologist therapy session calm conversation',
    keywordExamples: [
      'Slide "ansia" -> ["woman thinking by window", "calm breathing exercise", "quiet moment morning coffee"]',
      'Slide "primo colloquio" -> ["therapy session armchairs", "psychologist listening client", "counseling office plants"]',
      'Slide "stress da lavoro" -> ["tired man office desk", "work stress laptop evening", "pause coffee break office"]',
    ],
    placeholder: {
      cover: { kicker: 'PSICOLOGIA', title: 'PERCHÉ LA MENTE NON SI SPEGNE LA SERA' },
      content: {
        number: '02',
        label: 'IL PERCORSO',
        title: 'NON DEVI ARRIVARE AL LIMITE',
        body: 'Chiedere uno spazio per sé prima che tutto pesi troppo non è debolezza. È il modo più semplice per non arrivarci.',
      },
      cta: { title: 'PRENOTA UN PRIMO COLLOQUIO', body: 'Scrivici in direct per parlarne.' },
    },
  },
  {
    id: 'dentista',
    esempi: ESEMPI.dentista,
    label: 'Dentista / studio odontoiatrico',
    labelPlural: 'dentisti e studi odontoiatrici',
    settore: 'odontoiatria e salute orale',
    kicker: 'SORRISO',
    luogo: 'studio',
    cliente: 'paziente',
    clientePlurale: 'pazienti',
    keywords: [
      { re: '\\bdentist', peso: 3 },
      { re: '\\bodontoiatr', peso: 3 },
      { re: '\\bortodon', peso: 3 },
      { re: '\\bimplantolog', peso: 3 },
      { re: '\\bigiene orale', peso: 3 },
      { re: '\\bigiene dentale', peso: 3 },
      { re: '\\bsbiancament', peso: 2 },
      { re: '\\bdenti\\b', peso: 2 },
      { re: '\\bcarie', peso: 2 },
      { re: '\\bdental', peso: 2 },
    ],
    categorie: ['Odontoiatria', 'Igiene Orale', 'Ortodonzia', 'Implantologia', 'Odontoiatria Pediatrica', 'Estetica Dentale'],
    temiEsempio: [
      'Quante volte lavare i denti davvero',
      'Paura del dentista: come la gestiamo',
      'Gengive che sanguinano: cosa significa',
      'Apparecchio da adulti, si può',
      'Sbiancamento: miti e realtà',
      'La prima visita dei bambini',
      'Alito cattivo: le cause vere',
      'Igiene professionale ogni quanto',
    ],
    promptContext:
      'Parla di prevenzione, igiene orale, controlli periodici, estetica del sorriso, cura dei bambini, gestione dell\'ansia da dentista. Lessico: visita, igiene, trattamento, controllo, sorriso. Vietato: promozioni aggressive, sconti nel copy, promesse di risultati estetici garantiti, sminuire altri professionisti.',
    imageScene:
      'studio dentistico moderno e luminoso in Italia: poltrona odontoiatrica, strumenti ordinati, sorriso sereno del paziente',
    imageSubject: 'il sorriso, i denti o la cura orale',
    imageOutfit: 'camice o divisa da studio dentistico',
    imageWhitelist: [
      'dentist', 'dental', 'teeth', 'tooth', 'smile', 'smiling', 'toothbrush', 'brushing', 'oral', 'orthodontic', 'braces',
      'dentista', 'denti', 'dente', 'sorriso', 'spazzolino',
    ],
    imageUnblacklist: [],
    stockFallbackQuery: 'dentist dental clinic patient smile',
    keywordExamples: [
      'Slide "lavare i denti" -> ["woman brushing teeth bathroom", "toothbrush toothpaste closeup", "child brushing teeth"]',
      'Slide "paura del dentista" -> ["calm patient dental chair", "dentist reassuring patient", "modern dental office"]',
      'Slide "sorriso" -> ["healthy smile closeup", "woman smiling teeth", "dental checkup mirror"]',
    ],
    placeholder: {
      cover: { kicker: 'SORRISO', title: 'PERCHÉ LE GENGIVE SANGUINANO AL MATTINO' },
      content: {
        number: '02',
        label: 'LA PREVENZIONE',
        title: 'NON È COLPA DELLO SPAZZOLINO',
        body: 'Il sangue sulle gengive è un segnale di infiammazione, non un effetto della pulizia. Si risolve con l\'igiene giusta, non evitandola.',
      },
      cta: { title: 'PRENOTA UN CONTROLLO', body: 'Scrivici in direct per parlarne.' },
    },
  },
  {
    id: 'chiropratico',
    esempi: ESEMPI.chiropratico,
    label: 'Chiropratico',
    labelPlural: 'chiropratici',
    settore: 'chiropratica',
    kicker: 'CHIROPRATICA',
    luogo: 'studio',
    cliente: 'paziente',
    clientePlurale: 'pazienti',
    keywords: [
      { re: '\\bchiropra', peso: 3 },
      { re: '\\bchiropract', peso: 3 },
      { re: '\\baggiustament', peso: 2 },
    ],
    categorie: ['Chiropratica', 'Posturologia', 'Salute della Colonna'],
    temiEsempio: [
      'Cosa fa davvero un chiropratico',
      'Colonna vertebrale e qualità del sonno',
      'Lavoro da scrivania e schiena rigida',
      'Mal di testa che parte dal collo',
      'Chiropratica per sportivi',
      'Il primo appuntamento spiegato',
      'Postura e respirazione',
      'Quando la schiena si blocca',
    ],
    promptContext:
      'Parla di colonna vertebrale, postura, mobilità, aggiustamenti, funzione del sistema nervoso, prevenzione. Lessico: aggiustamento, valutazione, seduta, colonna. Mai presentare la chiropratica come cura di malattie né promettere risultati certi.',
    imageScene:
      'studio chiropratico moderno in Italia: lettino da trattamento, valutazione posturale, trattamento della colonna',
    imageSubject: 'il trattamento o la parte del corpo',
    imageOutfit: 'polo o divisa semplice da professionista',
    imageWhitelist: ['chiropractor', 'chiropractic', 'spine adjustment', 'chiropratica', 'chiropratico'],
    imageUnblacklist: [],
    stockFallbackQuery: 'chiropractor spine treatment session',
    keywordExamples: [
      'Slide "schiena bloccata" -> ["chiropractor spine adjustment", "lower back treatment table", "spine alignment session"]',
      'Slide "scrivania" -> ["office worker back pain desk", "posture at computer", "ergonomic sitting posture"]',
    ],
    placeholder: {
      cover: { kicker: 'CHIROPRATICA', title: 'PERCHÉ LA SCHIENA SI BLOCCA SENZA MOTIVO' },
      content: {
        number: '02',
        label: 'IL METODO',
        title: 'IL BLOCCO È L\'ULTIMO SEGNALE',
        body: 'Prima del blocco ci sono settimane di rigidità e piccoli compensi. Lavorare su quelli evita di arrivare al dolore acuto.',
      },
      cta: { title: 'PRENOTA UNA VALUTAZIONE', body: 'Scrivici in direct per parlarne.' },
    },
  },
  {
    id: 'logopedista',
    esempi: ESEMPI.logopedista,
    label: 'Logopedista',
    labelPlural: 'logopedisti',
    settore: 'logopedia',
    kicker: 'LOGOPEDIA',
    luogo: 'studio',
    cliente: 'paziente',
    clientePlurale: 'pazienti',
    keywords: [
      { re: '\\blogoped', peso: 3 },
      { re: '\\bdeglutiz', peso: 2 },
      { re: '\\bbalbuz', peso: 2 },
      { re: '\\bdisturbi del linguaggio', peso: 3 },
      { re: '\\bvoce\\b', peso: 1 },
    ],
    categorie: ['Logopedia', 'Logopedia Pediatrica', 'Disturbi della Voce', 'Deglutizione', 'Apprendimento'],
    temiEsempio: [
      'Quando portare un bambino dal logopedista',
      'Ritardo del linguaggio: i segnali',
      'Voce stanca a fine giornata',
      'Deglutizione e postura della lingua',
      'Balbuzie: cosa fare e cosa evitare',
      'Giochi che aiutano il linguaggio',
      'Logopedia per adulti: quando serve',
      'Lettura e scrittura: i campanelli d\'allarme',
    ],
    promptContext:
      'Parla di linguaggio, comunicazione, voce, deglutizione, apprendimento, con esempi concreti per genitori e adulti. Lessico: valutazione, percorso, esercizi, seduta. Vietato: diagnosi via social, allarmismi sui bambini, promesse di tempi.',
    imageScene:
      'studio di logopedia accogliente in Italia: tavolo con giochi e schede, bambino e logopedista, specchio, ambiente luminoso',
    imageSubject: 'il momento di comunicazione, gioco o esercizio',
    imageOutfit: 'abiti quotidiani curati o camice leggero',
    imageWhitelist: ['speech therapy', 'speech therapist', 'child talking', 'reading child', 'language', 'voice', 'logopedia', 'bambino', 'lettura'],
    imageUnblacklist: [],
    stockFallbackQuery: 'speech therapist child session',
    keywordExamples: [
      'Slide "ritardo del linguaggio" -> ["child speech therapy session", "toddler talking mother", "speech therapist child mirror"]',
      'Slide "voce stanca" -> ["woman speaking microphone", "teacher classroom talking", "voice exercise session"]',
    ],
    placeholder: {
      cover: { kicker: 'LOGOPEDIA', title: 'PERCHÉ A 3 ANNI PARLA ANCORA POCO' },
      content: {
        number: '02',
        label: 'I SEGNALI',
        title: 'ASPETTARE NON È SEMPRE LA SCELTA GIUSTA',
        body: 'Ogni bambino ha i suoi tempi, ma alcuni segnali meritano uno sguardo in più. Una valutazione toglie dubbi ai genitori.',
      },
      cta: { title: 'PRENOTA UNA VALUTAZIONE', body: 'Scrivici in direct per parlarne.' },
    },
  },
  {
    id: 'podologo',
    esempi: ESEMPI.podologo,
    label: 'Podologo',
    labelPlural: 'podologi',
    settore: 'podologia',
    kicker: 'PODOLOGIA',
    luogo: 'studio',
    cliente: 'paziente',
    clientePlurale: 'pazienti',
    keywords: [
      { re: '\\bpodolog', peso: 3 },
      { re: '\\bplantar', peso: 2 },
      { re: '\\bunghia incarnit', peso: 3 },
      { re: '\\bpiede diabetic', peso: 3 },
      { re: '\\bpiedi\\b', peso: 1 },
    ],
    categorie: ['Podologia', 'Plantari su Misura', 'Piede Diabetico', 'Podologia Sportiva'],
    temiEsempio: [
      'Unghia incarnita: cosa non fare',
      'Plantari su misura: a chi servono',
      'Piede diabetico: la prevenzione',
      'Scarpe sbagliate e dolore al tallone',
      'Calli e duroni: perché tornano',
      'Piedi dei runner: i controlli',
      'Fascite plantare spiegata semplice',
      'Cura dei piedi d\'estate',
    ],
    promptContext:
      'Parla di salute del piede, unghie, pelle, appoggio, calzature, plantari, prevenzione nelle persone con diabete e negli sportivi. Lessico: trattamento, controllo, plantare, appoggio. Niente promesse di guarigione né consigli medici su patologie sistemiche.',
    imageScene:
      'studio podologico moderno in Italia: poltrona podologica, strumenti sterili, valutazione dell\'appoggio, plantari',
    imageSubject: 'il piede, la calzatura o il trattamento',
    imageOutfit: 'camice o divisa sanitaria semplice',
    imageWhitelist: ['foot', 'feet', 'podiatry', 'podiatrist', 'insole', 'shoes', 'heel', 'toes', 'piede', 'piedi', 'plantare', 'scarpe'],
    imageUnblacklist: [],
    stockFallbackQuery: 'podiatrist foot care treatment',
    keywordExamples: [
      'Slide "tallone" -> ["heel pain closeup", "foot massage treatment", "podiatrist examining foot"]',
      'Slide "plantari" -> ["custom insoles shoes", "foot pressure analysis", "orthotic insole fitting"]',
    ],
    placeholder: {
      cover: { kicker: 'PODOLOGIA', title: 'PERCHÉ IL TALLONE FA MALE AL MATTINO' },
      content: {
        number: '02',
        label: 'IL METODO',
        title: 'NON È LA SCARPA SBAGLIATA',
        body: 'Il dolore al primo passo dipende da come il piede appoggia e si carica. Si valuta l\'appoggio, poi si sceglie cosa fare.',
      },
      cta: { title: 'PRENOTA UN CONTROLLO', body: 'Scrivici in direct per parlarne.' },
    },
  },
  {
    id: 'ostetrica',
    esempi: ESEMPI.ostetrica,
    label: 'Ostetrica',
    labelPlural: 'ostetriche',
    settore: 'ostetricia, gravidanza e salute della donna',
    kicker: 'MATERNITÀ',
    luogo: 'studio',
    cliente: 'donna',
    clientePlurale: 'donne',
    keywords: [
      { re: '\\bostetric', peso: 3 },
      { re: '\\bgravidanz', peso: 2 },
      { re: '\\bpavimento pelvico', peso: 3 },
      { re: '\\ballattament', peso: 3 },
      { re: '\\bpost.?parto', peso: 3 },
      { re: '\\bpreparto', peso: 3 },
      { re: '\\bpuerperio', peso: 3 },
      { re: '\\bneomamm', peso: 2 },
      { re: '\\bmidwife', peso: 3 },
    ],
    categorie: ['Ostetricia', 'Gravidanza', 'Post Parto', 'Pavimento Pelvico', 'Allattamento'],
    temiEsempio: [
      'Primo trimestre: cosa aspettarsi',
      'Pavimento pelvico: perché allenarlo',
      'Allattamento: i dubbi più comuni',
      'Corso preparto: quando iniziare',
      'Post parto: il corpo che cambia',
      'Movimento in gravidanza',
      'Il ruolo dell\'ostetrica a casa',
      'Ciclo e salute della donna',
    ],
    promptContext:
      'Parla alle donne di gravidanza, parto, post parto, allattamento, pavimento pelvico, salute femminile, con tono caldo e rassicurante. Lessico: accompagnamento, incontro, percorso, ascolto. Vietato: consigli medici su complicanze, allarmismi, giudizi sulle scelte delle mamme.',
    imageScene:
      'studio di ostetricia caldo e luminoso in Italia: donna in gravidanza, neomamma con neonato, tappetino e cuscini, colloquio sereno',
    imageSubject: 'la donna, il neonato o il momento della maternità',
    imageOutfit: 'abiti comodi, ostetrica con divisa leggera o abiti quotidiani',
    imageWhitelist: ['pregnancy', 'pregnant', 'maternity', 'newborn', 'baby', 'mother', 'breastfeeding', 'midwife', 'gravidanza', 'incinta', 'neonato', 'mamma', 'allattamento'],
    imageUnblacklist: [],
    stockFallbackQuery: 'midwife pregnant woman consultation',
    keywordExamples: [
      'Slide "pavimento pelvico" -> ["pregnant woman exercise mat", "pelvic floor exercise class", "postpartum woman stretching"]',
      'Slide "allattamento" -> ["mother breastfeeding newborn", "midwife helping mother baby", "newborn baby mother calm"]',
    ],
    placeholder: {
      cover: { kicker: 'MATERNITÀ', title: 'PERCHÉ IL POST PARTO NESSUNO TE LO RACCONTA' },
      content: {
        number: '02',
        label: 'IL PERCORSO',
        title: 'IL CORPO HA BISOGNO DI TEMPO',
        body: 'Dopo il parto si riparte per gradi: pavimento pelvico, respiro, riposo. Un accompagnamento evita di fare tutto da sole.',
      },
      cta: { title: 'PRENOTA UN INCONTRO', body: 'Scrivici in direct per parlarne.' },
    },
  },
  {
    id: 'medico_estetico',
    esempi: ESEMPI.medico_estetico,
    label: 'Medicina estetica',
    labelPlural: 'medici estetici',
    settore: 'medicina estetica',
    kicker: 'MEDICINA ESTETICA',
    luogo: 'studio',
    cliente: 'paziente',
    clientePlurale: 'pazienti',
    keywords: [
      { re: '\\bmedicina estetic', peso: 3 },
      { re: '\\bmedico estetic', peso: 3 },
      { re: '\\bfiller', peso: 3 },
      { re: '\\bbotulin', peso: 3 },
      { re: '\\bbiorivitalizz', peso: 3 },
      { re: '\\bpeeling', peso: 2 },
      { re: '\\bringiovaniment', peso: 2 },
      { re: '\\bdermatolog', peso: 2 },
      { re: '\\bantiage', peso: 2 },
      { re: '\\banti-age', peso: 2 },
      { re: '\\bestetic', peso: 1 },
    ],
    categorie: ['Medicina Estetica', 'Dermatologia', 'Trattamenti Viso', 'Trattamenti Corpo', 'Anti-Age'],
    temiEsempio: [
      'Prevenzione delle rughe dopo i 30',
      'Filler: cosa chiedere alla prima visita',
      'Pelle e sole: proteggersi davvero',
      'Risultati naturali, non trasformazioni',
      'Macchie della pelle: le cause',
      'Routine serale che funziona',
      'Trattamenti prima di un evento',
      'Quanto durano i trattamenti',
    ],
    promptContext:
      'Parla di pelle, prevenzione, trattamenti con risultati naturali, consulenza personalizzata, benessere e sicurezza. Lessico: visita, trattamento, protocollo, naturalezza. Vietato: prezzi e promozioni nel copy, foto prima/dopo esagerate, promesse di risultati garantiti, toni che inducono insicurezza.',
    imageScene:
      'studio di medicina estetica elegante e luminoso in Italia: lettino, luce morbida, pelle curata, consulenza allo specchio',
    imageSubject: 'la pelle, il viso o il momento di cura',
    imageOutfit: 'camice bianco elegante, paziente con abiti sobri',
    imageWhitelist: ['skin', 'skincare', 'face', 'facial', 'beauty', 'cosmetic', 'dermatology', 'dermatologist', 'serum', 'cream', 'pelle', 'viso', 'bellezza', 'cosmetic treatment'],
    imageUnblacklist: [],
    stockFallbackQuery: 'aesthetic medicine skin consultation',
    keywordExamples: [
      'Slide "pelle e sole" -> ["woman applying sunscreen face", "skin protection summer", "dermatologist skin check"]',
      'Slide "routine serale" -> ["skincare routine bathroom mirror", "woman applying face cream", "serum bottle closeup"]',
    ],
    placeholder: {
      cover: { kicker: 'MEDICINA ESTETICA', title: 'PERCHÉ LA PELLE INVECCHIA PRIMA SUL COLLO' },
      content: {
        number: '02',
        label: 'IL METODO',
        title: 'NATURALE NON VUOL DIRE INVISIBILE',
        body: 'Un buon trattamento si vede nel modo in cui la pelle appare riposata, non nei tratti che cambiano. Si parte sempre da una visita.',
      },
      cta: { title: 'PRENOTA UNA VISITA', body: 'Scrivici in direct per parlarne.' },
    },
  },
  {
    id: 'medico',
    esempi: ESEMPI.medico,
    label: 'Medico specialista',
    labelPlural: 'medici specialisti',
    settore: 'medicina specialistica',
    kicker: 'SALUTE',
    luogo: 'studio',
    cliente: 'paziente',
    clientePlurale: 'pazienti',
    keywords: [
      { re: '\\bmedico\\b', peso: 1 },
      { re: '\\bdott\\.', peso: 1 },
      { re: '\\bcardiolog', peso: 3 },
      { re: '\\bortopedic', peso: 3 },
      { re: '\\bginecolog', peso: 3 },
      { re: '\\bendocrinolog', peso: 3 },
      { re: '\\bgastroenterolog', peso: 3 },
      { re: '\\bneurolog', peso: 3 },
      { re: '\\bpediatr', peso: 3 },
      { re: '\\burolog', peso: 3 },
      { re: '\\botorino', peso: 3 },
      { re: '\\boculist', peso: 3 },
      { re: '\\ballergolog', peso: 3 },
      { re: '\\bpneumolog', peso: 3 },
      { re: '\\bambulatorio medico', peso: 2 },
    ],
    categorie: ['Medicina Specialistica', 'Prevenzione', 'Diagnostica', 'Visite Specialistiche'],
    temiEsempio: [
      'Quando fare un controllo anche se stai bene',
      'I sintomi che non vanno ignorati',
      'Come prepararsi alla visita',
      'Esami di routine spiegati semplici',
      'Prevenzione per fasce d\'età',
      'Il referto: come leggerlo',
      'Domande da fare al medico',
      'Stile di vita e prevenzione',
    ],
    promptContext:
      'Parla di prevenzione, quando rivolgersi allo specialista, cosa aspettarsi dalla visita, educazione sanitaria chiara e senza allarmismi. Lessico: visita, controllo, esame, prevenzione. Vietato: diagnosi via social, consigli su farmaci, promesse di guarigione.',
    imageScene:
      'studio medico moderno in Italia: scrivania, stetoscopio, visita serena, ambiente ordinato e luminoso',
    imageSubject: 'la visita, l\'esame o il tema di salute',
    imageOutfit: 'camice bianco, paziente in abiti quotidiani',
    imageWhitelist: ['stethoscope', 'examination', 'checkup', 'consultation', 'prescription', 'visita', 'stetoscopio'],
    imageUnblacklist: [],
    stockFallbackQuery: 'doctor consultation patient office',
    keywordExamples: [
      'Slide "controllo" -> ["doctor consultation office", "stethoscope examination patient", "medical checkup desk"]',
      'Slide "prevenzione" -> ["blood pressure check clinic", "doctor explaining results", "health screening appointment"]',
    ],
    placeholder: {
      cover: { kicker: 'SALUTE', title: 'PERCHÉ IL CONTROLLO VA FATTO QUANDO STAI BENE' },
      content: {
        number: '02',
        label: 'LA PREVENZIONE',
        title: 'I SINTOMI ARRIVANO TARDI',
        body: 'Molte condizioni si vedono negli esami prima che nel corpo. Un controllo periodico anticipa, invece di rincorrere.',
      },
      cta: { title: 'PRENOTA UNA VISITA', body: 'Scrivici in direct per parlarne.' },
    },
  },
  {
    id: 'altro',
    esempi: ESEMPI.altro,
    label: 'Altra figura sanitaria',
    labelPlural: 'professionisti della salute',
    settore: 'salute e benessere',
    kicker: 'SALUTE',
    luogo: 'studio',
    cliente: 'paziente',
    clientePlurale: 'pazienti',
    keywords: [],
    categorie: ['Salute e Benessere', 'Prevenzione'],
    temiEsempio: [
      'Prevenzione: i controlli da non saltare',
      'Il primo appuntamento spiegato',
      'Miti da sfatare sul mio lavoro',
      'Abitudini quotidiane che fanno la differenza',
      'Quando chiedere aiuto a un professionista',
      'Cosa succede durante una seduta',
      'Domande frequenti dei pazienti',
      'Dietro le quinte dello studio',
    ],
    promptContext:
      'Parla con il lessico proprio di questa professione, dei suoi servizi e dei problemi reali delle persone che segue. Niente promesse di guarigione, niente diagnosi via social.',
    imageScene:
      'studio professionale sanitario moderno e luminoso in Italia, ambiente ordinato e accogliente',
    imageSubject: 'il servizio, il momento di cura o il tema trattato',
    imageOutfit: 'abiti quotidiani curati o divisa sanitaria semplice',
    imageWhitelist: ['wellness', 'care', 'consultation', 'professional', 'benessere', 'cura'],
    imageUnblacklist: [],
    stockFallbackQuery: 'healthcare professional consultation patient',
    keywordExamples: [
      'Slide "prevenzione" -> ["healthcare consultation office", "professional explaining patient", "health checkup appointment"]',
    ],
    placeholder: {
      cover: { kicker: 'SALUTE', title: 'PERCHÉ RIMANDI SEMPRE QUEL CONTROLLO' },
      content: {
        number: '02',
        label: 'IL METODO',
        title: 'PICCOLI SEGNALI, GRANDI DIFFERENZE',
        body: 'I problemi che si trascinano nascono quasi sempre da segnali ignorati per mesi. Guardarli per tempo cambia tutto.',
      },
      cta: { title: 'PRENOTA UN APPUNTAMENTO', body: 'Scrivici in direct per parlarne.' },
    },
  },
];

const BY_ID: Record<string, ProfessionProfile> = {};
for (const p of PROFESSIONS) BY_ID[p.id] = p;

export const PROFESSION_IDS: ProfessionId[] = PROFESSIONS.map((p) => p.id);

/** True se la stringa e uno slug di professione noto. */
export function isProfessionId(value: unknown): value is ProfessionId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(BY_ID, value);
}

export function getProfession(id: ProfessionId): ProfessionProfile {
  return BY_ID[id] || BY_ID[DEFAULT_PROFESSION_ID];
}

/** Tutte le categorie, senza doppioni, per il prompt di analisi del sito. */
export function allProfessionCategories(): string[] {
  const out: string[] = [];
  for (const p of PROFESSIONS) {
    for (const c of p.categorie) if (out.indexOf(c) === -1) out.push(c);
  }
  for (const c of CATEGORIE_COMUNI) if (out.indexOf(c) === -1) out.push(c);
  return out;
}

/** Categorie proposte nel brand kit: quelle della professione piu quelle comuni e quelle gia scelte. */
export function categorieOptionsFor(id: ProfessionId | null | undefined, selected: string[] = []): string[] {
  const base = getProfession(id || DEFAULT_PROFESSION_ID).categorie.slice();
  for (const c of CATEGORIE_COMUNI) if (base.indexOf(c) === -1) base.push(c);
  for (const c of selected) if (c && base.indexOf(c) === -1) base.push(c);
  return base;
}

/** Campi del brand (o del topic) su cui riconoscere la professione. Ogni campo ha un peso. */
export type ProfessionSignals = {
  nome_business?: string | null;
  descrizione?: string | null;
  categorie?: string[] | null;
  servizi?: string[] | null;
  target_pazienti?: string | null;
  temi_chiave?: string[] | null;
  mission?: string | null;
  identita_core?: string | null;
  website_url?: string | null;
  topic?: string | null;
};

export type ProfessionDetection = {
  id: ProfessionId;
  score: number;
  /** Punteggio del secondo classificato: serve a capire quanto e netta la scelta. */
  runnerUp: number;
  confidence: 'alta' | 'media' | 'bassa';
};

const FIELD_WEIGHTS: Array<{ key: keyof ProfessionSignals; peso: number }> = [
  { key: 'nome_business', peso: 3 },
  { key: 'categorie', peso: 3 },
  { key: 'website_url', peso: 2 },
  { key: 'servizi', peso: 2 },
  { key: 'descrizione', peso: 1.5 },
  { key: 'identita_core', peso: 1 },
  { key: 'mission', peso: 1 },
  { key: 'target_pazienti', peso: 1 },
  { key: 'temi_chiave', peso: 1 },
  { key: 'topic', peso: 1 },
];

/**
 * Chi nel nome o nell'indirizzo del sito si dichiara poliambulatorio o centro
 * medico E' un centro, anche quando la somma delle specialita nei servizi
 * («Cardiologia», «Ginecologia», «Fisioterapia»...) farebbe vincere un'altra
 * professione. Revisione 15 (09/12/2026): i centri veri che si chiamano cosi
 * venivano scritti come un medico o un dentista solo. Le categorie non
 * bastano: le scrive l'analisi del sito, e «Poliambulatorio» compare anche
 * nello studio di un osteopata. Quale specialista parla lo decide poi il tema
 * (specialisti.ts).
 */
const CENTRO_DICHIARATO = /\bpoliambulator|\bcentr[oi]\s+medic|\bpolispecialist|\bmultispecialist|\bpoliclinic/i;

function signalText(value: unknown): string {
  if (!value) return '';
  if (Array.isArray(value)) return value.filter(Boolean).join(' ');
  return String(value);
}

function countMatches(re: RegExp, text: string): number {
  let n = 0;
  let m: RegExpExecArray | null;
  const r = new RegExp(re.source, re.flags.indexOf('g') === -1 ? re.flags + 'g' : re.flags);
  while ((m = r.exec(text)) !== null) {
    n++;
    if (n >= 3) break; // tre occorrenze bastano: oltre non aggiungono informazione
    if (m.index === r.lastIndex) r.lastIndex++;
  }
  return n;
}

/**
 * Riconosce la professione dai segnali del brand e/o dal topic.
 * Restituisce null quando non c'e nessun indizio o quando due professioni
 * sono troppo vicine per decidere. `minScore` alza l'asticella quando il
 * segnale e debole per natura (es. il solo topic di un post).
 */
export function detectProfession(
  signals: ProfessionSignals | string,
  minScore = 2,
): ProfessionDetection | null {
  const s: ProfessionSignals = typeof signals === 'string' ? { topic: signals } : signals || {};
  const scores: Record<string, number> = {};
  // Quanto di ogni punteggio viene dal resto del Kit, tolti nome e sito (serve
  // al nome da centro).
  const dalResto: Record<string, number> = {};

  for (const field of FIELD_WEIGHTS) {
    const text = signalText(s[field.key]).toLowerCase();
    if (!text) continue;
    for (const p of PROFESSIONS) {
      if (p.id === 'altro') continue;
      for (const k of p.keywords) {
        const hits = countMatches(new RegExp(k.re, 'i'), text);
        if (hits > 0) {
          const punti = k.peso * field.peso * Math.min(hits, 3);
          scores[p.id] = (scores[p.id] || 0) + punti;
          if (field.key !== 'nome_business' && field.key !== 'website_url') dalResto[p.id] = (dalResto[p.id] || 0) + punti;
        }
      }
    }
  }

  const ranked = Object.keys(scores)
    .map((id) => ({ id: id as ProfessionId, score: scores[id] }))
    .sort((a, b) => b.score - a.score);
  if (ranked.length === 0) return null;

  const dichiarato = [s.nome_business, s.website_url].map(signalText).join(' ').replace(/[-_.]+/g, ' ');
  if (CENTRO_DICHIARATO.test(dichiarato)) {
    const altri = ranked.filter((r) => r.id !== 'poliambulatorio');
    // Il nome da centro vince, salvo quando il resto del Kit (servizi,
    // categorie, descrizione) dice chiaramente UNA professione che non e il
    // medico: un «Centro Medico Fisioterapico» con fisioterapia, tecar e
    // riabilitazione fra i servizi e uno studio di fisioterapia (revisione
    // della PR #54). Tante specialita mediche, o servizi di professioni
    // diverse, restano un centro.
    const sua = altri[0];
    const suoi = sua ? dalResto[sua.id] || 0 : 0;
    const altrui = Object.keys(dalResto).reduce((n, id) => (sua && id !== sua.id && id !== 'poliambulatorio' ? n + dalResto[id] : n), 0);
    const chiara = !!sua && sua.id !== 'medico' && suoi > 0 && suoi >= 2 * altrui
      && sua.score > (scores.poliambulatorio || 0) && sua.score >= 2 * altri.slice(1).reduce((n, r) => n + r.score, 0);
    const secondo = sua ? ranked.find((r) => r.id !== sua.id)?.score || 0 : 0;
    if (!chiara || sua.score < minScore || sua.score - secondo < 1.5) {
      return { id: 'poliambulatorio', score: Math.max(scores.poliambulatorio || 0, minScore), runnerUp: altri[0]?.score || 0, confidence: 'alta' };
    }
    // Altrimenti decide il punteggio, come per ogni altro brand.
  }

  const best = ranked[0];
  const runnerUp = ranked[1]?.score || 0;
  if (best.score < minScore) return null;
  // Due professioni quasi alla pari: non si decide (es. "fisioterapia e osteopatia").
  if (runnerUp > 0 && best.score - runnerUp < 1.5) return null;

  const confidence: ProfessionDetection['confidence'] =
    best.score >= 9 && best.score >= runnerUp * 2 ? 'alta' : best.score >= 4 ? 'media' : 'bassa';
  return { id: best.id, score: best.score, runnerUp, confidence };
}

/** Riga del brand per come arriva da Supabase (solo i campi che servono qui). */
export type ProfessionBrandLike = ProfessionSignals & {
  professione?: string | null;
  professione_custom?: string | null;
  raw_analysis?: { professione?: unknown; professione_label?: unknown } | null;
};

export type ResolvedProfession = {
  id: ProfessionId;
  profile: ProfessionProfile;
  /** Etichetta da mostrare e usare nei prompt: per "altro" e quella scritta dall'utente. */
  label: string;
  /** Kicker di copertina, gia in maiuscolo. */
  kicker: string;
  /** Come e stata decisa: scelta dall'utente, rilevata dal codice, o predefinita. */
  source: 'scelta' | 'rilevata' | 'default';
  /** Da cosa e stata rilevata: dai campi del brand (affidabile) o dal solo topic (debole). */
  detectedFrom: 'brand' | 'topic' | null;
  detection: ProfessionDetection | null;
};

function cleanCustomLabel(value: unknown): string {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, 60);
}

function kickerFromLabel(label: string, fallback: string): string {
  const k = label.toUpperCase().replace(/[^A-ZÀ-ÿ0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!k) return fallback;
  return k.length > 22 ? k.split(' ')[0].slice(0, 22) : k;
}

/**
 * Decide la professione di un brand: la scelta esplicita vince; altrimenti si
 * rileva dai campi del brand e dal topic; in mancanza di indizi resta il
 * default storico (fisioterapista), cosi i brand esistenti non cambiano.
 */
function professioneDelBrand(
  brand: ProfessionBrandLike | null | undefined,
  topic?: string | null,
): ResolvedProfession {
  const b = brand || {};
  const chosen = typeof b.professione === 'string' ? b.professione.trim() : '';

  if (isProfessionId(chosen)) {
    const profile = getProfession(chosen);
    if (chosen === 'altro') {
      const custom = cleanCustomLabel(b.professione_custom);
      const label = custom || profile.label;
      return {
        id: 'altro', profile, label,
        kicker: custom ? kickerFromLabel(custom, profile.kicker) : profile.kicker,
        source: 'scelta', detectedFrom: null, detection: null,
      };
    }
    return { id: chosen, profile, label: profile.label, kicker: profile.kicker, source: 'scelta', detectedFrom: null, detection: null };
  }

  // L'analisi del sito puo aver gia riconosciuto la professione.
  const fromAnalysis = b.raw_analysis && isProfessionId(b.raw_analysis.professione) ? b.raw_analysis.professione : null;
  if (fromAnalysis && fromAnalysis !== 'altro') {
    const profile = getProfession(fromAnalysis);
    return {
      id: fromAnalysis, profile, label: profile.label, kicker: profile.kicker, source: 'rilevata', detectedFrom: 'brand',
      detection: { id: fromAnalysis, score: 0, runnerUp: 0, confidence: 'media' },
    };
  }

  // Prima i campi del brand (chi pubblica), senza il topic: il topic di un
  // singolo post non deve cambiare mestiere a un brand gia riconoscibile.
  const fromBrand = detectProfession({ ...b, topic: null });
  if (fromBrand) {
    const profile = getProfession(fromBrand.id);
    return { id: fromBrand.id, profile, label: profile.label, kicker: profile.kicker, source: 'rilevata', detectedFrom: 'brand', detection: fromBrand };
  }

  // Poi il solo topic, con asticella piu alta: e un indizio debole.
  const topicText = topic || b.topic || null;
  const fromTopic = topicText ? detectProfession({ topic: topicText }, 4) : null;
  if (fromTopic) {
    const profile = getProfession(fromTopic.id);
    return { id: fromTopic.id, profile, label: profile.label, kicker: profile.kicker, source: 'rilevata', detectedFrom: 'topic', detection: fromTopic };
  }

  const profile = getProfession(DEFAULT_PROFESSION_ID);
  return { id: DEFAULT_PROFESSION_ID, profile, label: profile.label, kicker: profile.kicker, source: 'default', detectedFrom: null, detection: null };
}

// «Centro» o «studio»: vale come si chiama da solo chi pubblica (19/12/2026,
// catene e centri con piu sedi). Il luogo era solo quello della professione:
// i «Centri Podologici» di una catena o un «Centro Fisioterapico» venivano
// scritti «lo studio». Qui si legge il nome, e solo se il nome non dice ne
// l'uno ne l'altro la descrizione. «In centro», «centro storico» e simili
// dicono dove si trova, non che cos'e.
const DOVE_SI_TROVA = /\b(?:in|al|del|dal|nel|sul|vicino\s+al)\s+centro\b|\bcentro\s+(?:storico|citt[aà](?![a-zA-ZÀ-ÖØ-öø-ɏ])|commerciale|direzionale|sportivo|congressi)/gi;
const DICE_CENTRO = /\bcentr[oi]\b|\bpoliambulator/i;
const DICE_STUDIO = /\bstudi[oi]?\b/i;
const DISCIPLINE = '(?:podologia|fisioterapia|osteopatia|riabilitazione|logopedia|nutrizione|psicologia|psicoterapia|odontoiatria|chiropratica|ostetricia|medicina\\s+estetica)';
const DISCIPLINA_AGG = '(?:podologic|fisioterapic|osteopatic|riabilitativ|logopedic|odontoiatric|dentistic|chiropratic|ostetric)[oi]';
const NOSTRO_CENTRO = new RegExp(
  '\\b(?:il|nel|al|del|presso\\s+il)\\s+nostro\\s+centro\\b|\\b(?:i|nei|ai|dei)\\s+nostri\\s+centri\\b'
  + '|\\bcentr[oi]\\s+(?:di|per\\s+la)\\s+' + DISCIPLINE + '\\b|\\bcentr[oi]\\s+' + DISCIPLINA_AGG + '\\b',
  'i',
);
const NOSTRO_STUDIO = new RegExp(
  '\\b(?:il|lo|nel|nello|al|allo|del|dello|presso\\s+lo)\\s+(?:nostro|mio)\\s+studio\\b|\\b(?:i|nei|ai|dei)\\s+nostri\\s+studi\\b'
  + '|\\bstudi[oi]?\\s+(?:di|per\\s+la)\\s+' + DISCIPLINE + '\\b|\\bstudi[oi]?\\s+' + DISCIPLINA_AGG + '\\b',
  'i',
);

/**
 * Come chiamare il luogo di QUESTO brand: «centro» quando la professione dice
 * «studio» ma chi pubblica si chiama centro. Negli altri casi resta il luogo
 * della professione (la palestra resta palestra, il centro resta centro).
 */
export function luogoDelBrand(brand: ProfessionBrandLike | null | undefined, luogo: string): string {
  if (luogo !== 'studio' || !brand) return luogo;
  const nome = signalText(brand.nome_business).replace(DOVE_SI_TROVA, ' ');
  if (DICE_STUDIO.test(nome)) return luogo;
  if (DICE_CENTRO.test(nome)) return 'centro';
  const testo = signalText(brand.descrizione);
  return NOSTRO_CENTRO.test(testo) && !NOSTRO_STUDIO.test(testo) ? 'centro' : luogo;
}

/**
 * La professione di un brand (vedi professioneDelBrand), con il luogo come lo
 * chiama il brand: un «Centro Podologico» scrive «nel centro», non «in studio».
 */
export function resolveProfession(
  brand: ProfessionBrandLike | null | undefined,
  topic?: string | null,
): ResolvedProfession {
  const r = professioneDelBrand(brand, topic);
  const luogo = luogoDelBrand(brand, r.profile.luogo);
  return luogo === r.profile.luogo ? r : { ...r, profile: { ...r.profile, luogo } };
}

/** "dello studio", "del centro", "della palestra". */
export function delLuogo(p: ProfessionProfile): string {
  if (p.luogo === 'palestra') return 'della palestra';
  if (p.luogo === 'centro') return 'del centro';
  return 'dello ' + p.luogo;
}

/** "nello studio", "nel centro", "nella palestra". */
export function nelLuogo(p: ProfessionProfile): string {
  if (p.luogo === 'palestra') return 'nella palestra';
  if (p.luogo === 'centro') return 'nel centro';
  return 'nello ' + p.luogo;
}

/** "nel mio studio" / "nel nostro centro" / "nella mia palestra". */
export function nelMioLuogo(p: ProfessionProfile, plurale = false): string {
  if (p.luogo === 'palestra') return plurale ? 'nella nostra palestra' : 'nella mia palestra';
  return (plurale ? 'nel nostro ' : 'nel mio ') + p.luogo;
}

/** "il paziente" / "la donna" / "il cliente" e la forma con "al"/"alla". */
export function ilCliente(p: ProfessionProfile): string {
  return (p.cliente === 'donna' ? 'la ' : 'il ') + p.cliente;
}
export function alCliente(p: ProfessionProfile): string {
  return (p.cliente === 'donna' ? 'alla ' : 'al ') + p.cliente;
}

/** Elenco "slug: etichetta" per i prompt che devono scegliere una professione. */
export function professionListForPrompt(): string {
  return PROFESSIONS.map((p) => p.id + ' (' + p.label + ')').join(', ');
}

/**
 * Gli esempi da usare per chi pubblica. Senza nessun indizio sulla
 * professione (`source: 'default'`) non si danno per buoni quelli del
 * fisioterapista: valgono quelli neutri.
 */
export function esempiDi(resolved: ResolvedProfession | null | undefined): ProfessionEsempi {
  if (!resolved) return getProfession(DEFAULT_PROFESSION_ID).esempi;
  return resolved.source === 'default' ? getProfession('altro').esempi : resolved.profile.esempi;
}

/** La disciplina senza articolo: «la fisioterapia» -> «fisioterapia». */
export function senzaArticolo(nome: string): string {
  return String(nome || '').replace(/^(?:il|lo|la|i|gli|le)\s+|^l['’]/i, '');
}

/**
 * Chi pubblica, per i messaggi del semaforo e le regole dei prompt: solo
 * testo, cosi i moduli che lo ricevono non devono conoscere il catalogo.
 */
export type ChiPubblica = {
  /** Id della professione («poliambulatorio», «nutrizionista»...). */
  professione?: string;
  /** «studio», «centro», «palestra». */
  luogo?: string;
  /** «la fisioterapia», «il percorso alimentare». */
  disciplina?: string;
  /** «il collo (o la zona che tratti) puo essere una delle cause». */
  unaCausa?: string;
  /** «movimento, postura, carichi, abitudini». */
  campo?: string;
  /** «il lavoro attivo». */
  aggiunta?: string;
  /** Due frasi senza genere riferite a chi ascolta. */
  senzaGenere?: [string, string];
  /** Chi pubblica e un medico o un centro con medici: le cause mediche le valuta lui. */
  medico?: boolean;
  /**
   * La professione e scelta o letta dal Brand Kit (false: nessun indizio, vale
   * il fisioterapista di sempre ma con parole neutre).
   */
  indicata?: boolean;
};

const CON_MEDICI: ProfessionId[] = ['medico', 'medico_estetico', 'dentista', 'poliambulatorio'];

/**
 * La professione decisa solo dal Brand Kit. Quando e stata intuita dal solo
 * tema di un contenuto vale quella senza indizi: il tema puo dare il lessico
 * al testo, ma non decide chi pubblica nel semaforo e nelle finestre prima di
 * generare («Piano alimentare e dieta» chiesto da uno studio senza indizi non
 * lo fa diventare un nutrizionista; revisione della PR #54).
 */
export function soloDalBrand(resolved: ResolvedProfession): ResolvedProfession {
  if (resolved.detectedFrom !== 'topic') return resolved;
  const base = resolveProfession(null);
  // Il luogo che il brand si e dato col nome («centro») resta anche qui.
  const delBrand = resolved.profile.luogo !== getProfession(resolved.id).luogo;
  return delBrand ? { ...base, profile: { ...base.profile, luogo: resolved.profile.luogo } } : base;
}

/** Chi pubblica in forma di testo, dal profilo risolto. */
export function chiPubblica(resolved: ResolvedProfession | null | undefined): ChiPubblica {
  if (!resolved) return {};
  const e = esempiDi(resolved);
  return {
    professione: resolved.id,
    luogo: resolved.profile.luogo,
    disciplina: e.disciplina,
    unaCausa: e.unaCausa,
    campo: e.campo,
    aggiunta: e.aggiunta,
    senzaGenere: e.senzaGenere,
    medico: CON_MEDICI.indexOf(resolved.id) !== -1,
    indicata: resolved.source !== 'default',
  };
}

/**
 * Blocco di istruzioni per i prompt di copy: chi pubblica, come chiama le
 * persone che segue, di cosa parla e cosa non deve fare.
 */
export function professionPromptBlock(resolved: ResolvedProfession): string {
  const p = resolved.profile;
  const label = resolved.label;
  // Nessun indizio sulla professione: non si scrive «fisioterapista» a chi
  // non lo ha mai detto (revisione 15: agenzie, holding e podcast senza
  // indizi ricevevano il lessico della fisioterapia).
  if (resolved.source === 'default') {
    return [
      '=== CHI PUBBLICA: PROFESSIONE NON INDICATA ===',
      'Nel Brand Kit la professione non e indicata: scrivi per un professionista della salute senza dare per scontata una disciplina. Usa il lessico del tema chiesto e dei servizi del Kit; non nominare fisioterapia, osteopatia o altre professioni se il tema o il Kit non lo dicono.',
      'Chiama la persona che segue "' + p.cliente + '" (plurale "' + p.clientePlurale + '") e il luogo di lavoro "' + p.luogo + '".',
    ].join('\n');
  }
  const centro = resolved.id === 'poliambulatorio';
  const lines = [
    '=== CHI PUBBLICA: ' + label.toUpperCase() + ' ===',
    centro
      ? 'Il contenuto e firmato da un centro con piu specialisti, non da un professionista solo. ' + p.promptContext
      : 'Il contenuto e firmato da un professionista del settore "' + (resolved.id === 'altro' ? label : p.settore) + '". Scrivi con il lessico di QUESTO settore, non di un altro: ' + p.promptContext,
    'Chiama la persona che segue "' + p.cliente + '" (plurale "' + p.clientePlurale + '") e il luogo di lavoro "' + p.luogo + '".',
  ];
  // Il divieto esplicito solo quando il mestiere e certo (scelto o letto dal
  // brand): se e stato intuito dal solo topic non si chiude nessuna porta.
  const certo = resolved.source === 'scelta' || resolved.detectedFrom === 'brand';
  if (certo && resolved.id !== 'fisioterapista' && resolved.id !== 'osteopata' && resolved.id !== 'poliambulatorio') {
    lines.push('Non parlare di fisioterapia, riabilitazione o trattamenti manuali a meno che il topic lo richieda esplicitamente: non e il mestiere di chi pubblica.');
  }
  return lines.join('\n');
}

/**
 * La radice dell'hashtag «professione + città» (#fisioterapistamodena,
 * #poliambulatoriomodena), scritta a mano per ogni voce dell'elenco delle
 * professioni. Note revisione v9: dall'etichetta dell'elenco usciva
 * «#poliambulatoriocentromedicomodena». Vuota: quell'hashtag non si mette.
 */
export const HASHTAG_PROFESSIONE: Record<ProfessionId, string> = {
  fisioterapista: 'fisioterapista',
  osteopata: 'osteopata',
  poliambulatorio: 'poliambulatorio',
  nutrizionista: 'nutrizionista',
  personal_trainer: 'personaltrainer',
  psicologo: 'psicologo',
  dentista: 'dentista',
  chiropratico: 'chiropratico',
  logopedista: 'logopedista',
  podologo: 'podologo',
  ostetrica: 'ostetrica',
  medico_estetico: 'medicinaestetica',
  medico: 'studiomedico',
  altro: '',
};

/** Esempi di keywords_stock coerenti con la professione, per il prompt del carosello. */
export function professionKeywordExamples(resolved: ResolvedProfession): string {
  return resolved.profile.keywordExamples.map((e) => '- ' + e).join('\n');
}

/** Copy segnaposto del Template Genesis per la professione (kicker personalizzato per "altro"). */
export function placeholderCopyFor(resolved: ResolvedProfession): ProfessionPlaceholderCopy {
  const base = resolved.profile.placeholder;
  if (resolved.kicker === base.cover.kicker) return base;
  return { ...base, cover: { ...base.cover, kicker: resolved.kicker } };
}
