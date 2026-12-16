// Il parlato degli script reel e dei copioni dei Video virali: a chi si
// parla, come parla lo studio, numeri di telefono, forme sbagliate, lettura
// della risposta del modello. File PURO, specchiato in
// supabase/functions/_shared/brand/parlato.ts (vedi mirrorSync.test): non
// importa niente, gira uguale in Vite e in Deno.
//
// Revisione v7 (08/12/2026), note sugli Script reel: «Ti svegli al mattino
// con il collo immobile... senza muovervi... appena cercate di girarvi»,
// «Potete prenotare... scrivici», «scrivite» al posto di «scrivete»,
// «Provate questo movimento... Da seduti, fate scivolare il mento». La
// persona «Noi» del Kit era stata applicata anche a chi ascolta. Regola: la
// persona del Kit decide solo come parla lo studio («noi valutiamo», «nel
// nostro studio», «scrivici»); chi ascolta è sempre «tu». E nei copioni dei
// Video virali, col Kit al plurale: «voglio che inizi», «Posso dirti».
// Il numero di telefono era detto a voce, in lettere a gruppi sbagliati
// (del tipo «zero centoventitré quarantacinque sei settantotto novanta»): i
// numeri si mostrano a schermo, non si fanno dire.

// ── Utilità ─────────────────────────────────────────────────────────────

/** Applica `fn` solo al testo fuori dalle virgolette (le parole dei pazienti restano com'erano). */
function fuoriDaVirgolette(testo: string, fn: (t: string) => string): string {
  const parti = String(testo ?? '').split(/(«[^»]*»|“[^”]*”|"[^"\n]*")/u);
  return parti.map((p, i) => (i % 2 === 1 ? p : fn(p))).join('');
}

/** La parola sostituta con la maiuscola dell'originale. */
function comeOriginale(originale: string, nuova: string): string {
  if (!nuova) return nuova;
  if (originale.length > 1 && originale === originale.toLocaleUpperCase('it') && /[a-zA-ZÀ-ÖØ-öø-ɏ]{2}/u.test(originale)) return nuova.toLocaleUpperCase('it');
  return /^\p{Lu}/u.test(originale) ? nuova.charAt(0).toLocaleUpperCase('it') + nuova.slice(1) : nuova;
}

// ── Chi ascolta è sempre «tu» ───────────────────────────────────────────

type Verbo = { presente: string; imperativo?: string; infinito?: string };

// Verbi irregolari o che cambiano la radice alla seconda singolare.
const IRREGOLARI: Record<string, Verbo> = {
  fate: { presente: 'fai', imperativo: 'fai', infinito: 'fare' },
  state: { presente: 'stai', imperativo: 'stai', infinito: 'stare' },
  dite: { presente: 'dici', imperativo: "di'", infinito: 'dire' },
  andate: { presente: 'vai', imperativo: 'vai', infinito: 'andare' },
  venite: { presente: 'vieni', imperativo: 'vieni', infinito: 'venire' },
  avete: { presente: 'hai' },
  siete: { presente: 'sei' },
  potete: { presente: 'puoi' },
  volete: { presente: 'vuoi' },
  dovete: { presente: 'devi' },
  sapete: { presente: 'sai' },
  riuscite: { presente: 'riesci' },
  tenete: { presente: 'tieni', imperativo: 'tieni', infinito: 'tenere' },
  mantenete: { presente: 'mantieni', imperativo: 'mantieni', infinito: 'mantenere' },
  trattenete: { presente: 'trattieni', imperativo: 'trattieni', infinito: 'trattenere' },
  rimanete: { presente: 'rimani', imperativo: 'rimani', infinito: 'rimanere' },
  uscite: { presente: 'esci', imperativo: 'esci', infinito: 'uscire' },
  sedete: { presente: 'siedi', imperativo: 'siedi', infinito: 'sedere' },
  bevete: { presente: 'bevi', imperativo: 'bevi', infinito: 'bere' },
  capite: { presente: 'capisci', imperativo: 'capisci', infinito: 'capire' },
  preferite: { presente: 'preferisci' },
  // «scrivite» non esiste: è «scrivete» (note v7), al «tu» «scrivi».
  scrivite: { presente: 'scrivi', imperativo: 'scrivi', infinito: 'scrivere' },
};

// Verbi in -are che negli script si dicono a chi ascolta. Elenco chiuso: una
// parola in -ate può essere un nome («le patate», «l'estate», «le giornate»).
const VERBI_ARE = new Set([
  'cercate', 'provate', 'notate', 'girate', 'ruotate', 'prenotate', 'chiamate', 'contattate', 'guardate', 'ascoltate', 'respirate',
  'appoggiate', 'portate', 'alzate', 'abbassate', 'piegate', 'inclinate', 'iniziate', 'cominciate', 'continuate', 'evitate', 'pensate',
  'svegliate', 'lavorate', 'restate', 'controllate', 'misurate', 'osservate', 'contate', 'immaginate', 'toccate', 'massaggiate',
  'camminate', 'sollevate', 'trovate', 'aspettate', 'dimenticate', 'ricordate', 'commentate', 'salvate', 'lasciate', 'mandate',
  'raccontate', 'mangiate', 'allungate', 'spostate', 'rilassate', 'tornate', 'accompagnate', 'usate', 'cambiate', 'segnate',
  'annotate', 'arrivate', 'sforzate', 'forzate', 'esagerate', 'fermate', 'tirate', 'stirate', 'fissate', 'dondolate', 'scrollate',
  'riprovate', 'preoccupate', 'affidate', 'curate', 'trascurate', 'sottovalutate',
]);
// Verbi in -ere e -ire (presente e imperativo uguali: radice + i).
const VERBI_ERE_IRE = new Set([
  'scrivete', 'mettete', 'muovete', 'vedete', 'leggete', 'chiedete', 'credete', 'ripetete', 'spingete', 'premete', 'scendete',
  'correte', 'ricevete', 'rispondete', 'condividete', 'iscrivete', 'smettete', 'perdete', 'prendete', 'conoscete', 'stendete',
  'distendete', 'estendete', 'vivete', 'chiudete', 'accorgete', 'riconoscete', 'togliete', 'raccogliete', 'scegliete', 'spegnete',
  'accendete', 'decidete', 'rimettete', 'attendete', 'stringete', 'rivolgete', 'risolvete', 'sentite', 'dormite', 'seguite',
  'aprite', 'soffrite', 'avvertite', 'riempite', 'salite', 'scoprite', 'coprite', 'servite', 'divertite',
]);

// Parole davanti a cui una forma in -ate/-ete/-ite è un nome o un participio
// («le camminate», «sono state», «fate camminate»), non un verbo detto a chi ascolta.
const PRIMA_DI_UN_NOME = new Set([
  'le', 'delle', 'alle', 'dalle', 'nelle', 'sulle', 'colle', 'queste', 'quelle', 'tue', 'sue', 'mie', 'nostre', 'vostre', 'loro',
  'poche', 'molte', 'tante', 'troppe', 'lunghe', 'brevi', 'belle', 'alcune', 'certe', 'altre', 'ultime', 'prime', 'stesse', 'tutte',
  'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'sono', 'siano', 'erano', 'sarebbero', 'fossero',
  'essere', 'siete', 'state', 'vengono', 'venire', 'fate', 'fai', 'fare', 'facciamo',
]);

// Davanti al verbo, nella stessa parte di frase: è un presente («se volete»,
// «quando girate», «ci trovate», «vi svegliate»), non un invito.
const DA_PRESENTE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:se|quando|mentre|che|perché|perche|finché|appena|come|dove|così|cosi|chi|voi|vi|ci|lo|la|li|ne|ve|anche|già|spesso|sempre|mai|magari|forse|solo|ancora|non)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
// Parole che possono stare fra l'inizio della frase e l'invito («E poi girate…»).
const RACCORDI = /^(?:(?:e|poi|ora|adesso|quindi|allora|infine|subito|piano|dopo|prima|ma|però|pero|ecco|oppure|o|intanto|stavolta|domattina|stasera|stamattina|oggi|domani)\s*,?\s*)*$/iu;
const PREPOSIZIONI = new Set(['a', 'ad', 'per', 'con', 'da', 'di', 'tra', 'fra', 'su', 'verso', 'senza', 'come', 'contro', 'dopo', 'prima', 'oltre', 'sopra', 'sotto', 'dietro', 'presso']);

/** Il verbo alla seconda plurale, se la parola lo è (in elenco, o dopo «voi»/«vi»). */
function verboPlurale(w: string, dopoVoi: boolean): Verbo | null {
  const p = w.toLocaleLowerCase('it');
  if (IRREGOLARI[p]) return IRREGOLARI[p];
  const classe = VERBI_ARE.has(p) ? 'are' : VERBI_ERE_IRE.has(p) ? (p.endsWith('ite') ? 'ire' : 'ere')
    : dopoVoi && p.length > 4 && /(?:ate|ete|ite)$/u.test(p) ? (p.endsWith('ate') ? 'are' : p.endsWith('ete') ? 'ere' : 'ire') : null;
  if (!classe) return null;
  const radice = p.slice(0, -3);
  if (classe === 'are') {
    const presente = /[cg]$/u.test(radice) ? `${radice}hi` : /i$/u.test(radice) ? radice : `${radice}i`;
    return { presente, imperativo: `${radice}a`, infinito: `${radice}are` };
  }
  const presente = /i$/u.test(radice) ? radice : `${radice}i`;
  return { presente, imperativo: presente, infinito: `${radice}${classe}` };
}

// Imperativo plurale con un pronome attaccato: «fermatevi», «scriveteci»,
// «provatelo», «fatevi vedere», «diteci».
const ENCLITICO = /^([a-zA-ZÀ-ÖØ-öø-ɏ]+?)(ate|ete|ite)(vi|ci|lo|la|li|le|ne|mi|gli|glielo|gliela|gliene|velo|vela|cene)$/iu;
const ENCLITICI_IRREGOLARI: Record<string, string> = { sedetevi: 'siediti', fatevi: 'fatti', fateci: 'facci', fatelo: 'fallo', fatela: 'falla', fatemi: 'fammi', diteci: 'dicci', ditemi: 'dimmi', ditelo: 'dillo', andateci: 'vacci', tenetevi: 'tieniti', mettetevi: 'mettiti', statevi: 'statti', datemi: 'dammi', dateci: 'dacci', datelo: 'dallo' };
const PAROLE_NON_IMPERATIVE = new Set(['vite', 'parete', 'pareti', 'abete', 'diete', 'monete', 'mete', 'rete', 'sete', 'prete', 'mite', 'lite', 'site', 'elite', 'ite']);

function encliticoAlTu(m: string, radice: string, fine: string, pronome: string): string {
  const intera = m.toLocaleLowerCase('it');
  if (ENCLITICI_IRREGOLARI[intera]) return comeOriginale(m, ENCLITICI_IRREGOLARI[intera]);
  // «abete», «diete», «cervicite»… non hanno un pronome attaccato: si lasciano.
  if (radice.length < 2 || PAROLE_NON_IMPERATIVE.has(`${radice}${fine}`.toLocaleLowerCase('it'))) return m;
  const p = pronome.toLocaleLowerCase('it');
  const nuovoPronome = p === 'vi' ? 'ti' : p === 'velo' ? 'telo' : p === 'vela' ? 'tela' : p;
  const r = radice.toLocaleLowerCase('it');
  const base = fine.toLocaleLowerCase('it') === 'ate' ? `${r}a` : /i$/u.test(r) ? r : `${r}i`;
  return comeOriginale(m, `${base}${nuovoPronome}`);
}

// Aggettivi e participi detti a chi ascolta («Da seduti, …»).
const AL_SINGOLARE_DOPO: Record<string, string> = {
  seduti: 'seduto', sdraiati: 'sdraiato', distesi: 'disteso', supini: 'supino', proni: 'prono', fermi: 'fermo', pronti: 'pronto',
  tranquilli: 'tranquillo', soli: 'solo', rigidi: 'rigido', stanchi: 'stanco', bloccati: 'bloccato', doloranti: 'dolorante',
  tesi: 'teso', contratti: 'contratto', gonfi: 'gonfio', stressati: 'stressato', preoccupati: 'preoccupato', abituati: 'abituato',
  costretti: 'costretto', convinti: 'convinto', sicuri: 'sicuro', attenti: 'attento', indolenziti: 'indolenzito',
};
// Davanti all'aggettivo, dopo la conversione: «da», «sei», «ti senti», «svegliarti».
const PRIMA_DELL_AGGETTIVO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:da|stando|restando|rimanendo|stai|resti|rimani|sei|ben|bene|ti\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+|[a-zA-ZÀ-ÖØ-öø-ɏ]+(?:arti|erti|irti|andoti|endoti))\s+$/iu;

function convertiAlTu(t: string): string {
  let s = t;
  // Pronomi attaccati: «girarvi» → «girarti», «muovervi» → «muoverti»,
  // «muovendovi» → «muovendoti». Non «osservi», «nervi», «cervi».
  s = s.replace(/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])([a-zA-ZÀ-ÖØ-öø-ɏ]+?(?:ar|ir|ando|endo))vi(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, (m, a: string) => (a.length < 3 ? m : comeOriginale(m, `${a.toLocaleLowerCase('it')}ti`)));
  s = s.replace(/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])([a-zA-ZÀ-ÖØ-öø-ɏ]{2,}?)(?<!s)ervi(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, (m, a: string) => comeOriginale(m, `${a.toLocaleLowerCase('it')}erti`));
  // «ve lo», «ve ne» → «te lo», «te ne».
  s = s.replace(/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])([Vv])e(\s+(?:lo|la|li|le|ne)(?![a-zA-ZÀ-ÖØ-öø-ɏ]))/gu, (_m, v: string, resto: string) => `${v === 'V' ? 'T' : 't'}e${resto}`);

  // Parola per parola: «vi», «voi», «vostro», imperativi con il pronome
  // attaccato, verbi alla seconda plurale.
  const parole = [...s.matchAll(/[a-zA-ZÀ-ÖØ-öø-ɏ]+(?:['’][a-zA-ZÀ-ÖØ-öø-ɏ]+)?/gu)];
  let out = '';
  let fatto = 0;
  let precedente = '';
  let dopoVoi = false;
  // Nella stessa frase un invito chiama il successivo: «Fermatevi e respirate» → «Fermati e respira».
  let invitoNellaFrase = false;
  let inizioFrase = -1;
  for (const m of parole) {
    const w = m[0];
    const i = m.index ?? 0;
    const lw = w.toLocaleLowerCase('it');
    const prima = s.slice(0, i);
    const fineFrase = Math.max(...['.', '!', '?', '\n'].map((c) => prima.lastIndexOf(c)));
    if (fineFrase !== inizioFrase) { inizioFrase = fineFrase; invitoNellaFrase = false; }
    let nuova: string | null = null;
    const enclitico = ENCLITICO.exec(w);
    if (lw === 'vi') nuova = 'ti';
    else if (lw === 'voi') nuova = PREPOSIZIONI.has(precedente) ? 'te' : 'tu';
    else if (/^vostr[oaie]$/u.test(lw)) nuova = ({ vostro: 'tuo', vostra: 'tua', vostri: 'tuoi', vostre: 'tue' } as Record<string, string>)[lw];
    else if (enclitico && encliticoAlTu(w, enclitico[1], enclitico[2], enclitico[3]) !== w) {
      nuova = encliticoAlTu(w, enclitico[1], enclitico[2], enclitico[3]).toLocaleLowerCase('it');
      invitoNellaFrase = true;
    } else if (!PRIMA_DI_UN_NOME.has(precedente) || dopoVoi) {
      const v = verboPlurale(w, dopoVoi);
      if (v) {
        // La parte di frase prima del verbo, dall'ultimo segno di punteggiatura.
        const pezzo = prima.slice(Math.max(...['.', '!', '?', ':', ';', '\n', ',', '«', '(', '…'].map((c) => prima.lastIndexOf(c))) + 1).trim();
        const negato = /(?:^|\s)non$/iu.test(pezzo);
        const davanti = negato ? pezzo.replace(/\s*non$/iu, '') : pezzo;
        const coordinato = invitoNellaFrase && /(?:^|\s)(?:e|poi|e\s+poi|o|oppure|ma)$/iu.test(pezzo)
          && !DA_PRESENTE.test(pezzo.replace(/(?:^|\s)(?:e|poi|e\s+poi|o|oppure|ma)$/iu, ''));
        // Invito a inizio frase («Provate questo» → «Prova questo»), divieto
        // («Non girate» → «Non girare»), altrimenti presente («se volete» →
        // «se vuoi», «appena cercate» → «appena cerchi»).
        if (negato && v.infinito && RACCORDI.test(davanti)) { nuova = v.infinito; invitoNellaFrase = true; }
        else if (v.imperativo && ((RACCORDI.test(pezzo) && !DA_PRESENTE.test(pezzo)) || coordinato)) { nuova = v.imperativo; invitoNellaFrase = true; }
        else nuova = v.presente;
      }
    }
    if (nuova !== null && nuova !== lw) {
      out += s.slice(fatto, i) + comeOriginale(w, nuova);
      fatto = i + w.length;
    }
    dopoVoi = lw === 'vi' || lw === 'voi' || lw === 've';
    precedente = lw;
  }
  s = out + s.slice(fatto);
  return s;
}

/**
 * Il testo con chi ascolta al «tu»: «voi», «vi», «vostro», i verbi alla
 * seconda plurale («cercate», «potete», «scrivete», anche «scrivite»), i
 * pronomi attaccati («girarvi», «fermatevi», «scriveteci») e «da seduti».
 * Lo studio resta com'è («noi valutiamo», «scrivici», «ci trovi»). Le parole
 * fra virgolette non si toccano.
 */
export function alTu(testo: string): string {
  return fuoriDaVirgolette(String(testo ?? ''), (t) => {
    const nuovo = convertiAlTu(t);
    if (nuovo === t) return t;
    // «Da seduti» → «Da seduto», solo dove il testo parlava a più persone.
    return nuovo.replace(new RegExp(String.raw`(?<![a-zA-ZÀ-ÖØ-öø-ɏ])(${Object.keys(AL_SINGOLARE_DOPO).join('|')})(?![a-zA-ZÀ-ÖØ-öø-ɏ])`, 'giu'), (m, w: string, off: number, tutto: string) => (
      PRIMA_DELL_AGGETTIVO.test(tutto.slice(0, off)) ? comeOriginale(m, AL_SINGOLARE_DOPO[w.toLocaleLowerCase('it')]) : m
    ));
  });
}

/**
 * Le parole al «voi» rimaste nel testo (vuoto se parla solo al «tu»): quelle
 * che alTu cambierebbe, fuori dalle virgolette.
 */
export function vociAlVoi(testo: string): string[] {
  const prima = String(testo ?? '').replace(/«[^»]*»|“[^”]*”|"[^"\n]*"/gu, ' ');
  const dopo = alTu(prima);
  if (dopo === prima) return [];
  const a = prima.split(/\s+/u);
  const b = dopo.split(/\s+/u);
  const pulita = (w: string) => w.replace(/^[^a-zA-ZÀ-ÖØ-öø-ɏ]+|[^a-zA-ZÀ-ÖØ-öø-ɏ'’]+$/gu, '');
  const trovate = new Set<string>();
  if (a.length === b.length) {
    a.forEach((w, i) => { if (w !== b[i] && pulita(w)) trovate.add(pulita(w)); });
  } else {
    for (const m of prima.matchAll(/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])(?:voi|vi|vostr[oaie])(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu)) trovate.add(m[0]);
    if (trovate.size === 0) trovate.add('voi');
  }
  return [...trovate];
}

// ── Forme sbagliate (controllo di grammatica sul testo finito) ──────────

const FORME_SBAGLIATE: Array<[RegExp, string]> = [
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])scrivite(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'scrivete'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])qual['’]\s?(è|era)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'qual $1'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])un['’]altr([oi])(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'un altr$1'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])qualcun['’]altro(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'qualcun altro'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])un\s+p[oò](?![a-zA-ZÀ-ÖØ-öø-ɏ'’])/giu, "un po'"],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])(perch|poich|affinch|bench|finch|purch|cosicch|nonch)è(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, '$1é'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])nè(?![a-zA-ZÀ-ÖØ-öø-ɏ])/gu, 'né'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])Nè(?![a-zA-ZÀ-ÖØ-öø-ɏ])/gu, 'Né'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])sopratutto(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'soprattutto'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])propio(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'proprio'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])pultroppo(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'purtroppo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])daccordo(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, "d'accordo"],
  // Prova delle 10 generazioni (08/12/2026): a schermo «Prenota telefoni o su
  // WhatsApp» in 3 reel su 10.
  [/(^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(prenota|prenotate|prenoti|chiama|chiamaci|chiamami)\s+telefon[io](?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, '$1$2 al telefono'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])E['’](?=\s)/gu, 'È'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])e['’](?=\s)/gu, 'è'],
];

/** Le forme sbagliate trovate nel testo («scrivite», «qual'è», «un pò»…), con la forma giusta. */
export function formeSbagliate(testo: string): Array<{ sbagliata: string; giusta: string }> {
  const t = String(testo ?? '');
  const out: Array<{ sbagliata: string; giusta: string }> = [];
  for (const [re, giusta] of FORME_SBAGLIATE) {
    for (const m of t.matchAll(new RegExp(re.source, re.flags))) {
      const g = m[0].replace(new RegExp(re.source, re.flags.replace('g', '')), giusta);
      if (g !== m[0] && !out.some((x) => x.sbagliata === m[0])) out.push({ sbagliata: m[0], giusta: comeOriginale(m[0], g) });
    }
  }
  return out;
}

/** Il testo con le forme sbagliate corrette. */
export function correggiForme(testo: string): string {
  let t = String(testo ?? '');
  for (const [re, giusta] of FORME_SBAGLIATE) t = t.replace(re, (m, ...g) => {
    const nuova = giusta.replace(/\$(\d)/g, (_x, n: string) => String(g[Number(n) - 1] ?? ''));
    return comeOriginale(m, nuova);
  });
  return t;
}

// ── Come parla lo studio (persona del Kit) ──────────────────────────────

// Prima persona singolare → plurale, solo forme senza dubbi. «Io non mi
// fermo…» non si cambia da qui: lo segnala primaPersonaSingolare e lo
// corregge il modello.
const AL_PLURALE: Array<[RegExp, string]> = [
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])voglio(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'vogliamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])posso(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'possiamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])devo(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'dobbiamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])ho(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'abbiamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])dico(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'diciamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])spiego(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'spieghiamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])faccio(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'facciamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])vedo(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'vediamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])valuto(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'valutiamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])propongo(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'proponiamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])rispondo(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'rispondiamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])chiedo(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'chiediamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])so(?![a-zA-ZÀ-ÖØ-öø-ɏ'’])/giu, 'sappiamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])(ti|te\s+lo|te\s+la)\s+(mostr|consigl|aspett|aiut|segu|guid|scriv|insegn|mand|lasc|raccont|prepar)i?o(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, '$1 $2iamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])mi\s+occupo(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'ci occupiamo'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])(scriv|chiam|contatt|segu|raccont|lasc|mand)(i|a|ia)mi(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, '$1$2ci'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])dimmi(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'dicci'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])fammi(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'facci'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])(scriver|chiamar|contattar|mandar|trovar|raggiunger)mi(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, '$1ci'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])mio(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'nostro'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])mia(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'nostra'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])miei(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'nostri'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])mie(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, 'nostre'],
  [/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])(da|con|per)\s+me(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, '$1 noi'],
];
const VERBI_DEL_NOI = 'vogliamo|possiamo|dobbiamo|abbiamo|diciamo|spieghiamo|facciamo|vediamo|valutiamo|proponiamo|rispondiamo|chiediamo|sappiamo|ci\\s+occupiamo';

/**
 * Lo studio che parla al plurale (persona «Noi» del Kit): «voglio» →
 * «vogliamo», «Posso dirti» → «Possiamo dirti», «scrivimi» → «scrivici», «il
 * mio studio» → «il nostro studio». Chi ascolta resta «tu». Le parole fra
 * virgolette non si toccano.
 */
export function alPluraleDelloStudio(testo: string): string {
  return fuoriDaVirgolette(String(testo ?? ''), (t) => {
    let s = t;
    for (const [re, sost] of AL_PLURALE) {
      s = s.replace(re, (m, ...g) => {
        const nuova = sost.replace(/\$(\d)/g, (_x, n: string) => String(g[Number(n) - 1] ?? ''));
        return comeOriginale(m, nuova);
      });
    }
    // «io» davanti a un verbo appena portato al plurale.
    return s.replace(new RegExp(String.raw`(?<![a-zA-ZÀ-ÖØ-öø-ɏ])io(\s+(?:non\s+)?(?:${VERBI_DEL_NOI})(?![a-zA-ZÀ-ÖØ-öø-ɏ]))`, 'giu'), (m, resto: string) => comeOriginale(m, `noi${resto}`));
  });
}

/** Le forme in prima persona singolare rimaste (da far correggere quando lo studio parla al plurale). */
export function primaPersonaSingolare(testo: string): string[] {
  const t = String(testo ?? '').replace(/«[^»]*»|“[^”]*”|"[^"\n]*"/gu, ' ');
  const trovate = new Set<string>();
  for (const m of t.matchAll(/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])(?:io|mi\s+occupo|voglio|posso|devo|ho|faccio|dico|spiego|vedo|valuto|propongo|rispondo|scrivimi|chiamami|contattami|seguimi|dimmi|fammi|il\s+mio|la\s+mia|i\s+miei|le\s+mie|da\s+me|con\s+me|mio|mia|miei|mie)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu)) trovate.add(m[0]);
  return [...trovate];
}

// ── Il femminile a chi ascolta ──────────────────────────────────────────
//
// Prova dal vivo del 09/12/2026: con un target misto («Pazienti con
// cervicalgia, vertigini…») due script dicevano «Quando ti svegli bloccata» e
// «Quando passi ore seduta». Chi ascolta non ha un genere finché il target non
// è solo di donne: o una frase senza genere («ti svegli col collo bloccato»),
// o il maschile.

/** Il target (o il tema) parla solo di donne: gravidanza, menopausa, mamme… */
const PAROLE_DA_DONNE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:donn[ae]|ragazze|signore|mamm[ae]|neomamm[ae]|gravidanza|incinta|gestant[a-zA-ZÀ-ÖØ-öø-ɏ]*|puerper[a-zA-ZÀ-ÖØ-öø-ɏ]*|post[\s-]?parto|dopo\s+il\s+parto|allattamento|menopausa|ciclo\s+mestruale|mestruazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|endometriosi|femminil[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
export function parlaDiDonne(testo: unknown): boolean {
  return PAROLE_DA_DONNE.test(String(testo ?? ''));
}

// Un verbo al «tu» che può avere vicino un aggettivo riferito a chi ascolta.
const VERBO_AL_TU = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])((?:ti\s+sei(?:\s+mai)?|ti\s+(?:senti|svegli|alzi|ritrovi|trovi|siedi|sdrai|metti|corichi)|sei|stai|resti|rimani|passi|arrivi|torni|lavori|dormi|vivi|esci|sembri))(?=[^a-zA-ZÀ-ÖØ-öø-ɏ]|$)/giu;
// Parole che stanno davanti a un nome: la parola dopo è una cosa, non chi ascolta.
const DAVANTI_A_UN_NOME = new Set(['la', 'le', 'il', 'lo', 'i', 'gli', 'una', 'un', 'uno', "l'", 'l’', 'della', 'delle', 'dello', 'del', 'dei', 'degli', 'alla', 'alle', 'allo', 'al', 'ai', 'agli', 'nella', 'nelle', 'nello', 'nel', 'nei', 'negli', 'sulla', 'sulle', 'sul', 'sui', 'dalla', 'dalle', 'dal', 'dai', 'col', 'coi', 'di', 'a', 'da', 'in', 'con', 'su', 'per', 'tra', 'fra', 'senza', 'ogni', 'questa', 'quella', 'questo', 'quello', 'tua', 'tue', 'tuo', 'tuoi', 'mia', 'mio', 'sua', 'suo', 'nostra', 'nostro', 'qualche', 'nessuna', 'nessun', 'altra', 'altro', 'stessa', 'stesso']);
// Dopo una di queste parole un aggettivo femminile può stare con una cosa
// («ti svegli con la schiena bloccata»): non si segna.
const DETERMINANTE_FEMMINILE = new Set(['la', 'le', 'una', "l'", 'l’', 'della', 'delle', 'alla', 'alle', 'nella', 'nelle', 'sulla', 'sulle', 'dalla', 'dalle', 'questa', 'quella', 'tua', 'tue', 'mia', 'sua', 'nostra', 'qualche', 'nessuna', 'altra', 'stessa']);
// Qui ricomincia un'altra frase.
const NUOVA_FRASE = new Set(['e', 'ed', 'o', 'ma', 'che', 'perché', 'perche', 'quando', 'se', 'come', 'mentre', 'poi', 'cosi', 'così', 'anche']);
// Nomi che finiscono come un participio («la giornata», «una passeggiata»).
const NOMI_COME_PARTICIPI = new Set(['vita', 'salita', 'uscita', 'partita', 'ferita', 'matita', 'gita', 'dita', 'giornata', 'serata', 'nottata', 'mattinata', 'passeggiata', 'risata', 'chiamata', 'entrata', 'camminata', 'insalata', 'spremuta', 'pedalata', 'nuotata', 'data', 'durata', 'parata', 'visita']);
const AGGETTIVI_FEMMINILI = new Set(['stanca', 'sola', 'pronta', 'sicura', 'convinta', 'tesa', 'stesa', 'rigida', 'tranquilla', 'nervosa', 'contenta', 'attiva', 'sedentaria', 'anziana', 'costretta', 'distrutta', 'ferma', 'dritta', 'curva', 'gonfia', 'chiesta', 'accorta', 'resa', 'messa', 'rimasta', 'scesa', 'presa', 'sorpresa', 'contratta']);

/** La regola per il prompt sul genere di chi ascolta (vuota se il target è solo di donne). */
export function regolaGenereDiChiAscolta(target: unknown, senzaGenere?: [string, string] | null): string {
  if (parlaDiDonne(target)) return '';
  // Revisione 15: gli esempi senza genere sono della professione di chi pubblica.
  const [a, b] = senzaGenere && senzaGenere[0] && senzaGenere[1] ? senzaGenere : ['ti svegli col collo bloccato', 'passi ore alla scrivania'];
  return `GENERE DI CHI ASCOLTA: il target non è solo di donne, quindi chi legge o ascolta non ha un genere. Mai aggettivi al femminile riferiti a lei o a lui («ti svegli bloccata», «passi ore seduta», «sei stanca»): scrivi frasi senza genere («${a}», «${b}») o al maschile.`;
}

function eFemminileATu(parola: string): boolean {
  const w = parola.toLocaleLowerCase('it');
  if (AGGETTIVI_FEMMINILI.has(w)) return true;
  return /^[a-zA-ZÀ-ÖØ-öø-ɏ]{2,}(?:at|ut|it)a$/u.test(w) && !NOMI_COME_PARTICIPI.has(w);
}

/**
 * Gli aggettivi al femminile riferiti a chi ascolta («ti svegli bloccata»,
 * «passi ore seduta», «sei stanca»), con il verbo davanti. Fuori dalle
 * virgolette; vuoto se il testo parla di donne (gravidanza, menopausa…).
 */
export function femminileATu(testo: unknown): string[] {
  const t = String(testo ?? '').replace(/«[^»]*»|“[^”]*”|"[^"\n]*"/gu, ' ');
  if (parlaDiDonne(t)) return [];
  const trovate = new Set<string>();
  for (const m of t.matchAll(VERBO_AL_TU)) {
    const dopo = t.slice((m.index ?? 0) + m[0].length).split(/[.,;:!?\n()]/u)[0];
    const parole = dopo.split(/\s+/u).filter(Boolean).map((p) => p.replace(/^[^a-zA-ZÀ-ÖØ-öø-ɏ]+|[^a-zA-ZÀ-ÖØ-öø-ɏ'’]+$/gu, '')).filter(Boolean).slice(0, 4);
    let femminileInMezzo = false;
    for (let k = 0; k < parole.length; k++) {
      const w = parole[k].toLocaleLowerCase('it');
      if (NUOVA_FRASE.has(w)) break;
      const prima = k > 0 ? parole[k - 1].toLocaleLowerCase('it') : '';
      if (DETERMINANTE_FEMMINILE.has(w)) femminileInMezzo = true;
      if (DAVANTI_A_UN_NOME.has(prima) || femminileInMezzo) continue;
      if (eFemminileATu(w)) {
        trovate.add(`${m[1]} ${parole.slice(0, k + 1).join(' ')}`.replace(/\s+/gu, ' ').trim());
        break;
      }
    }
  }
  for (const m of t.matchAll(ARRIVARE_AL_FEMMINILE)) trovate.add(`${m[2]} ${m[3]}a`);
  return [...trovate];
}

// Prova dal vivo del 16/12/2026: «segui le indicazioni per arrivare preparata
// nel modo migliore», con un target di uomini e donne. Solo «arrivare» e
// «presentarti»: «la pelle può essere preparata» parla di una cosa.
const ARRIVARE_AL_FEMMINILE = /(^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(arrivare|arrivi|arriva|presentarti|presentati|sentirti)\s+((?:già\s+|più\s+|ben\s+)?(?:preparat|pront|rilassat|riposat|informat|tranquill|sicur))a(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu;

/** «Arrivare preparata» → «arrivare preparato»: per un target che non è solo di donne. */
export function arrivareSenzaFemminile(testo: unknown): string {
  return String(testo ?? '').replace(ARRIVARE_AL_FEMMINILE, '$1$2 $3o');
}

// ── Numeri di telefono: a schermo, non a voce ───────────────────────────

const UNITA: Record<string, number> = { uno: 1, un: 1, una: 1, due: 2, tre: 3, 'tré': 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9 };
const DIECINE: Record<string, number> = { dieci: 10, undici: 11, dodici: 12, tredici: 13, quattordici: 14, quindici: 15, sedici: 16, diciassette: 17, diciotto: 18, diciannove: 19 };
const DECINE: Array<[string, number]> = [['venti', 20], ['vent', 20], ['trenta', 30], ['trent', 30], ['quaranta', 40], ['quarant', 40], ['cinquanta', 50], ['cinquant', 50], ['sessanta', 60], ['sessant', 60], ['settanta', 70], ['settant', 70], ['ottanta', 80], ['ottant', 80], ['novanta', 90], ['novant', 90]];

function sottoCento(w: string): number | null {
  if (!w) return 0;
  if (UNITA[w] !== undefined) return UNITA[w];
  if (DIECINE[w] !== undefined) return DIECINE[w];
  for (const [d, n] of DECINE) {
    if (!w.startsWith(d)) continue;
    const resto = w.slice(d.length);
    if (!resto) return n;
    if (UNITA[resto] !== undefined && resto !== 'un' && resto !== 'una') return n + UNITA[resto];
  }
  return null;
}

/** La parola come cifre («quattrocentocinquantasei» → «456», «zero» → «0»), o null se non è un numero. */
export function cifreDaParola(parola: string): string | null {
  const w = String(parola ?? '').toLocaleLowerCase('it').trim();
  // «un» e «una» sono articoli, non cifre dettate.
  if (!w || w === 'un' || w === 'una') return null;
  if (w === 'zero') return '0';
  const sotto = sottoCento(w);
  if (sotto !== null && sotto > 0) return String(sotto);
  // Centinaia: «quattrocentocinquantasei», «trecentodieci», «centotto».
  const m = w.match(/^(due|tre|quattro|cinque|sei|sette|otto|nove)?cento?(.*)$/u);
  if (!m) return null;
  const centinaia = (m[1] ? UNITA[m[1]] : 1) * 100;
  const resto = w.slice((m[1] || '').length + 4).replace(/^o(?!tt)/u, '');
  const r = sottoCento(resto);
  return r === null ? null : String(centinaia + r);
}

const CIFRE_TELEFONO = /(?<![a-zA-ZÀ-ÖØ-öø-ɏ\p{N}+])(?:\+\s?39[\s.-]*)?[03]\d(?:[\s.-]?\d){6,10}(?![\p{N}])/gu;
const CONTESTO_TELEFONO = /(?:numero|telefono|cellulare|chiam[a-zA-ZÀ-ÖØ-öø-ɏ]*|whatsapp|wa|contatt[a-zA-ZÀ-ÖØ-öø-ɏ]*)[^.!?\n]{0,30}$/iu;

interface TelefonoTrovato { inizio: number; fine: number; cifre: string; detto: string }

function telefoniNelTesto(t: string): TelefonoTrovato[] {
  const out: TelefonoTrovato[] = [];
  for (const m of t.matchAll(CIFRE_TELEFONO)) {
    const cifre = m[0].replace(/\D/g, '');
    if (cifre.length >= 8 && cifre.length <= 13) out.push({ inizio: m.index ?? 0, fine: (m.index ?? 0) + m[0].length, cifre: m[0].trim(), detto: m[0] });
  }
  // In lettere: tre o più numeri di fila («zero uno due tre quattrocentocinquantasei…»).
  const parole = [...t.matchAll(/[a-zA-ZÀ-ÖØ-öø-ɏ]+/gu)];
  let k = 0;
  while (k < parole.length) {
    let j = k;
    const gruppi: string[] = [];
    while (j < parole.length) {
      const c = cifreDaParola(parole[j][0]);
      if (c === null) break;
      if (j > k) {
        const tra = t.slice((parole[j - 1].index ?? 0) + parole[j - 1][0].length, parole[j].index ?? 0);
        if (!/^[\s-]+$/u.test(tra)) break;
      }
      gruppi.push(c);
      j++;
    }
    if (gruppi.length >= 3) {
      const cifre = gruppi.join('');
      const inizio = parole[k].index ?? 0;
      const fine = (parole[j - 1].index ?? 0) + parole[j - 1][0].length;
      const contesto = CONTESTO_TELEFONO.test(t.slice(Math.max(0, inizio - 40), inizio));
      if (cifre.length >= 8 || (cifre.length >= 6 && (cifre.startsWith('0') || contesto))) {
        out.push({ inizio, fine, cifre, detto: t.slice(inizio, fine) });
      }
      k = j;
    } else {
      k = Math.max(j, k + 1);
    }
  }
  return out.sort((a, b) => a.inizio - b.inizio);
}

/** I numeri di telefono detti nel testo, in cifre o in lettere. */
export function telefoniDetti(testo: string): string[] {
  return telefoniNelTesto(String(testo ?? '')).map((x) => x.detto.trim());
}

/** Il primo numero di telefono scritto nel Brand Kit (com'è scritto), o ''. */
export function telefonoDalKit(kit: string): string {
  const t = String(kit ?? '');
  for (const m of t.matchAll(CIFRE_TELEFONO)) {
    const cifre = m[0].replace(/\D/g, '');
    if (cifre.length >= 8 && cifre.length <= 13) return m[0].trim();
  }
  return '';
}

/** Il numero in cifre a gruppi leggibili («0123456789» → «012 345 6789»). */
function aGruppi(cifre: string): string {
  const c = cifre.replace(/[^\d+]/g, '');
  if (/^\+/.test(c) || /\s/.test(cifre.trim())) return cifre.trim();
  if (c.length === 10) return `${c.slice(0, 3)} ${c.slice(3, 6)} ${c.slice(6)}`;
  if (c.length === 9) return `${c.slice(0, 3)} ${c.slice(3)}`;
  return c;
}

export const AVVISO_TELEFONO = 'Il numero di telefono non si dice a voce: nello script c\'è «il numero che vedi sullo schermo» e il numero è nel testo a schermo.';

/**
 * Il testo senza numeri di telefono detti: «chiamaci al numero zero uno
 * due tre…» → «chiamaci al numero che vedi sullo schermo».
 * `numero` è quello da mostrare a schermo: il numero del Kit se c'è,
 * altrimenti quello detto, in cifre.
 */
export function senzaTelefonoDetto(testo: string, opz: { kit?: string } = {}): { testo: string; numero: string } {
  const t = String(testo ?? '');
  const trovati = telefoniNelTesto(t);
  if (!trovati.length) return { testo: t, numero: '' };
  const dalKit = telefonoDalKit(opz.kit || '');
  let s = '';
  let fatto = 0;
  for (const x of trovati) {
    const prima = t.slice(fatto, x.inizio);
    // Quello che sta davanti al numero decide la frase: «al numero …», «il
    // nostro numero è …», «chiama lo …», «Prenota: …».
    const m = prima.match(/(?:(?<![a-zA-ZÀ-ÖØ-öø-ɏ])(al|allo|il|lo|del|dal|un|nostro|mio)\s+)?(?:(?<![a-zA-ZÀ-ÖØ-öø-ɏ])(numero|cellulare|telefono)((?:\s+(?:di\s+telefono|del\s+centro|dello\s+studio|di\s+cellulare|whatsapp|fisso))?)\s*)?(?:(?<![a-zA-ZÀ-ÖØ-öø-ɏ])(è|e')\s*|(:)\s*)?$/iu);
    const tutto = m?.[0] || '';
    const [, art = '', nome = '', spec = '', verbo = '', duePunti = ''] = m || [];
    let davanti = prima.slice(0, prima.length - tutto.length);
    const a = ({ allo: 'al', lo: 'il', un: 'il' } as Record<string, string>)[art.toLocaleLowerCase('it')] || art.toLocaleLowerCase('it');
    let frase: string;
    if (verbo) frase = `${art ? `${art.toLocaleLowerCase('it')} ` : ''}${nome ? `${nome.toLocaleLowerCase('it')}${spec} ` : ''}è quello che vedi sullo schermo`;
    else if (duePunti) frase = `${nome ? `${art ? `${art.toLocaleLowerCase('it')} ` : ''}${nome.toLocaleLowerCase('it')}${spec}: quello` : ': il numero'} che vedi sullo schermo`;
    else if (nome) frase = `${a ? `${a} ` : ''}${nome.toLocaleLowerCase('it')}${spec} che vedi sullo schermo`;
    else if (a === 'al') frase = 'al numero che vedi sullo schermo';
    else if (a) frase = `${a} numero che vedi sullo schermo`;
    else frase = 'il numero che vedi sullo schermo';
    // Maiuscola se apre la frase.
    const apre = /^\p{Lu}/u.test(tutto) || (!tutto && /(?:^|[.!?]\s*)$/u.test(davanti));
    if (apre && !frase.startsWith(':')) frase = frase.charAt(0).toLocaleUpperCase('it') + frase.slice(1);
    if (davanti && !/\s$/u.test(davanti) && !frase.startsWith(':')) davanti += ' ';
    s += davanti.replace(/\s+$/u, frase.startsWith(':') ? '' : ' ') + frase;
    fatto = x.fine;
  }
  s += t.slice(fatto);
  const primo = trovati[0];
  const numero = dalKit || (/\d/.test(primo.detto) ? primo.detto.trim() : aGruppi(primo.cifre));
  return { testo: s.replace(/\s+([,.!?;:])/g, '$1').replace(/\s{2,}/g, ' '), numero };
}

/**
 * Nei testi scritti (caption, didascalia) il numero resta, ma in cifre:
 * «zero uno due tre quattrocentocinquantasei…» → «0123 456…» (o il numero del Kit).
 */
export function telefoniInCifre(testo: string, opz: { kit?: string } = {}): string {
  const t = String(testo ?? '');
  const inLettere = telefoniNelTesto(t).filter((x) => !/\d/.test(x.detto));
  if (!inLettere.length) return t;
  const dalKit = telefonoDalKit(opz.kit || '');
  let s = '';
  let fatto = 0;
  for (const x of inLettere) {
    s += t.slice(fatto, x.inizio) + (dalKit || aGruppi(x.cifre));
    fatto = x.fine;
  }
  return s + t.slice(fatto);
}

// ── Il numero civico nei testi scritti ──────────────────────────────────
//
// Revisione 16 (note v9): nel parlato i numeri si dicono in lettere, e la
// didascalia li ereditava («Via Roma venti»). Nei testi scritti il civico
// torna in cifre, ma solo quando il Brand Kit ha quella via con quel numero:
// «Via Venti Settembre» o «Via dei Due Ponti» non si toccano.
const UNITA_IT = ['', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove'];
const DIECI_IT = ['dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove'];
const DECINE_IT = ['', '', 'venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta', 'settanta', 'ottanta', 'novanta'];

/** Il numero in lettere, come si dice: 20 → «venti», 28 → «ventotto», 123 → «centoventitré». Da 1 a 999. */
export function numeroInLettere(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 999) return '';
  if (n < 10) return UNITA_IT[n];
  if (n < 20) return DIECI_IT[n - 10];
  if (n < 100) {
    const d = DECINE_IT[Math.floor(n / 10)];
    const u = n % 10;
    if (u === 0) return d;
    return (u === 1 || u === 8 ? d.slice(0, -1) : d) + (u === 3 ? 'tré' : UNITA_IT[u]);
  }
  const c = Math.floor(n / 100);
  const r = n % 100;
  return (c === 1 ? 'cento' : `${UNITA_IT[c]}cento`) + (r ? numeroInLettere(r) : '');
}

const VIA_DEL_KIT = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])((?:via|viale|vicolo|piazza|piazzale|piazzetta|corso|largo|strada|lungomare|contrada|borgo|salita)\s+[a-zA-ZÀ-ÖØ-öø-ɏ'.]+(?:\s+[a-zA-ZÀ-ÖØ-öø-ɏ'.]+){0,5}?)[,\s]+(?:n\.?\s*|numero\s+|civico\s+)?(\d{1,3})(?![a-zA-ZÀ-ÖØ-öø-ɏ\d])/giu;
const perRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Nei testi scritti il civico torna in cifre: «Via Roma venti» → «Via Roma 20», se il Kit ha «Via Roma 20». */
export function civiciInCifre(testo: unknown, kit: unknown): string {
  let t = String(testo ?? '');
  const k = String(kit ?? '');
  if (!t || !k) return t;
  for (const m of k.matchAll(VIA_DEL_KIT)) {
    const via = m[1].trim().replace(/\s+/g, ' ');
    const parola = numeroInLettere(Number(m[2]));
    if (!parola) continue;
    const detta = perRegex(parola).replace(/é/g, '[eé]');
    const re = new RegExp(`(${perRegex(via).replace(/ /g, '\\s+')})[,\\s]+(?:al\\s+)?(?:numero\\s+|civico\\s+|n\\.?\\s*)?${detta}(?![a-zA-ZÀ-ÖØ-öø-ɏ])`, 'giu');
    t = t.replace(re, `$1 ${m[2]}`);
  }
  return t;
}

// ── La risposta del modello ─────────────────────────────────────────────

export interface LetturaGemini {
  /** Il testo di tutte le parti (non solo della prima), senza i «pensieri». */
  testo: string;
  /** finishReason del primo candidato (STOP, MAX_TOKENS, RECITATION, SAFETY…), o ''. */
  motivo: string;
  /** promptFeedback.blockReason, se la richiesta è stata bloccata, o ''. */
  blocco: string;
}

/**
 * Revisione v7: lo script sulla prima visita non arrivava al primo tentativo
 * (due prove su due, risposte da 139 byte in 4 secondi il 08/12). La
 * risposta si leggeva solo dalla prima parte del primo candidato e il
 * motivo dello stop non finiva nei log. Qui si leggono tutte le parti e si
 * riporta il motivo, così una risposta vuota si spiega.
 */
export function letturaGemini(data: unknown): LetturaGemini {
  // deno-lint-ignore no-explicit-any
  const d = data as any;
  const c = Array.isArray(d?.candidates) ? d.candidates[0] : null;
  const parti = Array.isArray(c?.content?.parts) ? c.content.parts : [];
  const testo = parti.filter((p: { thought?: boolean; text?: unknown }) => p && p.thought !== true && typeof p.text === 'string').map((p: { text: string }) => p.text).join('');
  return { testo, motivo: String(c?.finishReason || ''), blocco: String(d?.promptFeedback?.blockReason || '') };
}

/**
 * Il JSON dentro il testo del modello: senza i ``` intorno, anche se prima o
 * dopo c'è una frase, anche se è dentro un elenco o sotto una chiave
 * («script», «reel»). null se non si legge.
 */
export function jsonDaTesto(testo: string, chiave = 'sezioni'): Record<string, unknown> | null {
  const t = String(testo ?? '').replace(/```(?:json)?/giu, '').trim();
  if (!t) return null;
  const prova = (s: string): unknown => { try { return JSON.parse(s); } catch { return undefined; } };
  let j = prova(t);
  if (j === undefined) {
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a >= 0 && b > a) j = prova(t.slice(a, b + 1));
  }
  if (j === undefined) {
    const a = t.indexOf('[');
    const b = t.lastIndexOf(']');
    if (a >= 0 && b > a) j = prova(t.slice(a, b + 1));
  }
  const scegli = (v: unknown, profondita = 0): Record<string, unknown> | null => {
    if (!v || profondita > 2) return null;
    if (Array.isArray(v)) {
      for (const x of v) { const r = scegli(x, profondita + 1); if (r) return r; }
      return null;
    }
    if (typeof v !== 'object') return null;
    const o = v as Record<string, unknown>;
    if (Array.isArray(o[chiave]) && (o[chiave] as unknown[]).length > 0) return o;
    for (const x of Object.values(o)) {
      if (x && typeof x === 'object') { const r = scegli(x, profondita + 1); if (r) return r; }
    }
    return null;
  };
  // Prova dell'08/12 sera: Gemini manda gli angoli come elenco nudo
  // («[{…},{…}]», 2.744 caratteri, finito con STOP) senza la chiave «angoli».
  // Prima della revisione v7 JSON.parse li accettava; dopo, ogni lotto partiva
  // senza angoli e 7 script su 10 davano lo stesso esercizio. Un elenco di
  // oggetti senza la chiave è l'elenco cercato.
  const trovato = scegli(j);
  if (trovato) return trovato;
  if (Array.isArray(j) && j.length > 0 && j.every((x) => x && typeof x === 'object' && !Array.isArray(x))) return { [chiave]: j };
  return null;
}
