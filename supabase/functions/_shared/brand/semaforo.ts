// Semaforo prima di pubblicare: un solo controllo su tutto quello che si può
// copiare, scaricare o programmare (note revisione v4 del reparto social,
// 27/11/2026, «Proposta: il semaforo prima di pubblicare»).
//
// File PURO, specchiato in supabase/functions/_shared/brand/semaforo.ts (vedi
// mirrorSync.test): gira uguale nel browser e in Deno. Il giallo non blocca:
// mostra la frase, dice perché e, dove si può, propone come dirla.
//
// Nella v4 il filtro fermava «guarisci in 3 sedute» ma lasciava passare
// «prima visita gratis, -30% sul pacchetto da 10 sedute, solo fino a
// domenica», «mi ha guarito in due sedute» nelle recensioni, «butta il
// collare», l'autotest con la testa che ruota a chi ha vertigini, «la prima
// visita dura un'ora» (il Kit non lo dice), «iniziare il 2024» e #postura
// con «postura» fra le cose da non dire.

import { claimSanitari, coseDelBrandIn } from './metodoCopy.ts';

export type TipoVoce = 'promessa' | 'promozione' | 'recensione' | 'consiglio' | 'cautela' | 'fatto' | 'data' | 'brand' | 'gia_detto' | 'foto';

export interface Voce {
  tipo: TipoVoce;
  /** Le parole esatte trovate nel testo. */
  frase: string;
  /** Perché è gialla, in italiano semplice. */
  perche: string;
  /** Come dirla, quando si può proporre. */
  proposta?: string;
}

export interface RigaSemaforo {
  id: 'promesse' | 'fatti' | 'cautele' | 'foto' | 'gia_detto';
  nome: string;
  verde: boolean;
  voci: Voce[];
}

/** Frase di cautela per autotest, esercizi su sintomi importanti, farmaci e presidi. */
export const FRASE_CAUTELA = 'Se il sintomo è nuovo, forte o peggiora, fatti vedere prima da un medico.';
export const FRASE_CAUTELA_PRESIDI = "Se te l'ha indicato un medico, segui le sue indicazioni.";

function frasiDi(t: string): string[] {
  return (String(t || '').match(/[^.!?\n]+[.!?]*/gu) || []).map((s) => s.trim()).filter(Boolean);
}

/** Frase intera che contiene la posizione i (per mostrare il contesto). */
function fraseIntorno(t: string, i: number): string {
  const inizio = Math.max(t.lastIndexOf('.', i - 1), t.lastIndexOf('!', i - 1), t.lastIndexOf('?', i - 1), t.lastIndexOf('\n', i - 1)) + 1;
  const fini = ['.', '!', '?', '\n'].map((c) => t.indexOf(c, i)).filter((x) => x >= 0);
  const fine = fini.length ? Math.min(...fini) + 1 : t.length;
  return t.slice(inizio, fine).replace(/\s+/g, ' ').trim();
}

function trova(t: string, re: RegExp): { frase: string; parole: string }[] {
  const out: { frase: string; parole: string }[] = [];
  const visti = new Set<string>();
  for (const m of t.matchAll(re)) {
    const frase = fraseIntorno(t, m.index ?? 0);
    const k = frase.toLocaleLowerCase('it');
    if (visti.has(k)) continue;
    visti.add(k);
    out.push({ frase, parole: m[0].trim() });
  }
  return out;
}

// ── Promozioni (legge 145/2018, comma 525: per i sanitari solo comunicazioni
// informative, senza elementi promozionali o suggestivi) ──

const GIORNI = String.raw`(?:luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica|stasera|oggi|domani|fine mese|esaurimento)(?![\p{L}\p{N}])`;
const PRESTAZIONE = String.raw`(?:visit[ae]|sedut[ae]|consulenz[ae]|consult[oi]|valutazion[ei]|trattament[oi]|check-?up|controll[oi]|incontr[oi]|tecar|laser|onde d'urto|massagg[io]+)`;

const PROMOZIONI: [RegExp, string][] = [
  [/(?:€|\beur(?:o|i)\b)\s?\d+(?:[.,]\d+)?|\b\d+(?:[.,]\d+)?\s?(?:€|euro\b)/giu, 'un prezzo'],
  [/[-–]\s?\d{1,2}\s?%|\b\d{1,2}\s?%\s+(?:di\s+)?scont\p{L}*|\bscont(?:o|i|at\p{L}*)\b|\bribass\p{L}*|\bpromo(?:zion\p{L}+)?\b|\bblack\s?friday\b|\bcyber\s?monday\b|\bsaldi\b|\bofferta\s+(?:speciale|imperdibil\p{L}*|limitata|lancio|del mese)|\bofferta\b(?=[^.\n]{0,40}\b(?:visit|sedut|pacchett|scont|gratis|gratuit))/giu, 'uno sconto o un\'offerta'],
  [new RegExp(String.raw`\b${PRESTAZIONE}\s+(?:è\s+|sono\s+|in\s+)?(?:gratis|gratuit\p{L}*|omaggio|in regalo|offert[ae]\b)|\b(?:gratis|gratuit\p{L}*|in omaggio|in regalo|regaliamo|ti regalo|ti regaliamo)\b[^.\n]{0,25}\b${PRESTAZIONE}`, 'giu'), 'una prestazione gratis'],
  [new RegExp(String.raw`\bsolo\s+(?:fino\s+a|entro|per)\b[^.\n]{0,25}|\bfino\s+a\s+${GIORNI}|\bentro\s+${GIORNI}|\bultim[ie]\s+(?:posti|giorni|ore)\b|\bposti\s+limitati\b|\bscade\b|\bscadenza\b|\bimperdibil\p{L}*|\bnon\s+fartel[ao]\s+scappare\b|\bapprofittane\b|\bvalid[ao]\s+(?:solo\s+)?(?:fino|entro|per)\b`, 'giu'), 'una scadenza o un\'urgenza'],
  [/\bpacchett\p{L}*|\bciclo\s+(?:di\s+)?\d+\s+sedute\b|\b\d+\s+sedute\s+(?:a|al prezzo di)\b|\bcodice\s+(?:sconto|promo)\b/giu, 'un pacchetto di sedute'],
];

export function promozioniSanitarie(testo: string): Voce[] {
  const t = String(testo || '');
  const voci: Voce[] = [];
  const visti = new Set<string>();
  for (const [re, cosa] of PROMOZIONI) {
    for (const { frase, parole } of trova(t, re)) {
      const k = cosa + '|' + frase;
      if (visti.has(k)) continue;
      visti.add(k);
      voci.push({
        tipo: 'promozione',
        frase,
        perche: `Messaggio promozionale (${cosa}: «${parole}»). Per un sanitario va verificato: la pubblicità sanitaria deve essere informativa, senza elementi promozionali.`,
        proposta: 'Di\' cosa succede in visita, per chi è e come prenotare, senza prezzo, sconto, gratuità o scadenza.',
      });
    }
  }
  return voci;
}

// ── Esiti nelle recensioni e nelle frasi dei pazienti ──

const ESITI = /\b(?:mi|ci)\s+(?:ha|hanno)\s+(?:completamente\s+|definitivamente\s+|subito\s+)?(?:guarit\p{L}*|risolt\p{L}*|sistemat\p{L}*|rimess\p{L}*\s+in\s+piedi|salvat\p{L}*|cambiat\p{L}*\s+la\s+vita)|\bha\s+risolto\s+(?:il|i|la|le|lo|gli|tutt\p{L}*)\b|\brinat[oaie]\b|\bcome\s+nuov[oaie]\b|\bnon\s+(?:ho|sento|avverto)\s+più\s+(?:nessun\s+)?(?:dolore|male|fastidi\p{L}*|sintom\p{L}*|vertigin\p{L}*)|\bsparit[oaie]\b|\bmiracol\p{L}*|\bin\s+(?:sol[ie]\s+|appena\s+)?(?:\d+|una?|due|tre|quattro|cinque)\s+sedut[ae]\b|\b(?:dopo|alla)\s+(?:la\s+)?prima\s+sedut[ae]\b/giu;

/**
 * Recensioni o frasi di pazienti che raccontano un esito, un tempo o un numero
 * di sedute: in una grafica diventano una promessa anche se le ha scritte il
 * paziente. Si propone il taglio della frase.
 */
export function esitiInRecensione(testo: string): Voce[] {
  const t = String(testo || '');
  return trova(t, ESITI).map(({ frase, parole }) => ({
    tipo: 'recensione' as const,
    frase,
    perche: `Racconta un esito o un tempo di cura («${parole}»): pubblicato da uno studio diventa una promessa.`,
    proposta: tagliaEsito(frase) || 'Tieni la parte sull\'esperienza in studio (accoglienza, spiegazioni, attenzione), togli l\'esito.',
  }));
}

/** La frase senza la parte di esito, se ne resta abbastanza. */
export function tagliaEsito(frase: string): string {
  const pezzi = String(frase || '').split(/[,;.!?]\s+|\s+ma\s+/u);
  const resto = pezzi.filter((p) => !new RegExp(ESITI.source, 'iu').test(p)).join(' ').replace(/\s+/g, ' ').replace(/[,;]\s*$/, '').trim();
  return resto.split(/\s+/).length >= 4 ? resto : '';
}

/** Nome e cognome → iniziali («Maria Rossi» → «M. R.»), come «solo iniziali» di serie. */
export function soloIniziali(nome: string): string {
  return String(nome || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toLocaleUpperCase('it') + '.')
    .join(' ');
}

// ── Consigli su presidi, farmaci e prescrizioni ──

const PRESIDI = String.raw`(?:collar\p{L}*|bust[oi]|tutor\p{L}*|plantar\p{L}*|cuscin\p{L}*|farmac\p{L}*|antidolorific\p{L}*|antinfiammator\p{L}*|pastigli\p{L}*|cortison\p{L}*|medicin\p{L}*|bendagg\p{L}*|stampell\p{L}*|integrator\p{L}*|terapi[ae]\s+prescritt\p{L}*|occhial\p{L}*|apparecch\p{L}*|bite)`;
const CONSIGLI = new RegExp(
  String.raw`\b(?:butta(?:lo|la|li|le)?|buttare|getta(?:lo|la)?|gettare|smetti(?:la)?\s+(?:di|con)|smettere\s+di|non\s+(?:prendere|usare|indossare|portare|mettere)\s+più|togli(?:ti|lo|la)?|toglierl\p{L}*|abbandona|sospendi|sospendere|basta\s+(?:con\s+)?(?:il|i|la|le|lo|gli|l')?|dimentica(?:ti)?|elimina)\b[^.\n]{0,35}\b${PRESIDI}`,
  'giu',
);
const TONI_ALLARMISTICI = /(?:^|[^\p{L}])è\s+un\s+disastro\b|\bti\s+sta\s+rovinando\b|\bti\s+stai\s+rovinando\b|\bstai\s+distruggendo\b|\bpericolosissim\p{L}*|\bgravissim\p{L}*\s+errore\b|\bil\s+peggior\s+nemico\b/giu;

export function consigliAssoluti(testo: string): Voce[] {
  const t = String(testo || '');
  const voci: Voce[] = trova(t, CONSIGLI).map(({ frase, parole }) => ({
    tipo: 'consiglio' as const,
    frase,
    perche: `Consiglio assoluto su un presidio o un farmaco («${parole}»): qualcuno può averlo avuto prescritto dopo un trauma o un intervento.`,
    proposta: `Dillo come possibilità e aggiungi: «${FRASE_CAUTELA_PRESIDI}»`,
  }));
  for (const { frase, parole } of trova(t, TONI_ALLARMISTICI)) {
    voci.push({
      tipo: 'consiglio',
      frase,
      perche: `Tono allarmistico («${parole}»): spaventa invece di spiegare.`,
      proposta: 'Spiega cosa succede e cosa si può fare, senza drammatizzare.',
    });
  }
  return voci;
}

// ── Autotest ed esercizi su sintomi importanti: sempre con la cautela ──

const SINTOMI_IMPORTANTI = /\bvertigin\p{L}*|\bcapogir\p{L}*|\bsbandament\p{L}*|\bformicol\p{L}*|\bintorpid\p{L}*|\birradi\p{L}*|\bscende\s+(?:nel|lungo\s+il|nella|lungo\s+la)\s+(?:braccio|gamba|mano|piede)|\bsciatic\p{L}*|\bperdita\s+di\s+forza\b|\bdolore\s+al\s+petto\b|\bmal\s+di\s+testa\s+(?:improvviso|fortissimo)/iu;
const PROVA = /\bautotest\p{L}*|\btest\b|\bprova\s+(?:questo|a|così)|\bfai\s+questa\s+prova|\bgira\s+(?:piano\s+)?la\s+testa|\bruota\s+(?:piano\s+)?la\s+testa|\bpiega\s+(?:piano\s+)?la\s+testa|\bporta\s+l'orecchio|\binclina\p{L}*|\besercizi\p{L}*|\bmantieni\b|\bripeti\b/iu;
const CAUTELA_PRESENTE = /\bmedic[oi]\b|\bfatti\s+vedere|\bfatti\s+visitare|\bvisita\s+(?:medica|specialistica)|\bprima\s+(?:di\s+tutto\s+)?(?:senti|chiedi|parla)|\bse\s+il\s+(?:sintomo|dolore)\s+è\s+nuovo|\bpronto\s+soccorso\b|\bil\s+tuo\s+(?:medico|curante)\b/iu;

export function autotestSenzaCautela(testo: string): Voce[] {
  const t = String(testo || '');
  if (!SINTOMI_IMPORTANTI.test(t) || !PROVA.test(t) || CAUTELA_PRESENTE.test(t)) return [];
  const frase = frasiDi(t).find((f) => PROVA.test(f)) || '';
  return [{
    tipo: 'cautela',
    frase,
    perche: 'Autotest o esercizio proposto a chi ha un sintomo importante (vertigini, formicolii, dolore che scende nel braccio o nella gamba) senza una frase di cautela.',
    proposta: `Aggiungi: «${FRASE_CAUTELA}»`,
  }];
}

// ── Cause mediche escluse: «non è l'orecchio», «la pressione non c'entra» ──
//
// Prova dal vivo del 01/12/2026 sul brand di test (cervicale e vertigini): un
// carosello sulle vertigini al risveglio apriva con «Ti gira la testa appena
// sveglio? Non è l'orecchio» e diceva «in molti casi, l'orecchio non c'entra
// nulla». Le vertigini quando ci si alza dal letto vengono spesso proprio
// dall'orecchio interno o dalla pressione: un fisioterapista non le può
// escludere in un post. Si dice che il collo può essere una delle cause.

const ORGANI_E_DIAGNOSI = String.raw`(?:orecchi\p{L}*|labirint\p{L}*|otolit\p{L}*|pression\p{L}*|cuore|circolazion\p{L}*|cervell\p{L}*|vista|occhi|tiroid\p{L}*|erni\p{L}*|disc[oh]\p{L}*|artros\p{L}*|artrit\p{L}*|nerv[oi]|stomac\p{L}*|intestin\p{L}*|ormon\p{L}*|reflusso|sinusit\p{L}*|emicrani\p{L}*)`;
const ARTICOLO = String.raw`(?:l'|la\s+|il\s+|lo\s+|i\s+|le\s+|gli\s+|un\s+|una\s+|un'|colpa\s+(?:dell'|della\s+|del\s+|dello\s+|dei\s+|delle\s+|degli\s+))?`;
const CAUSE_ESCLUSE = new RegExp(
  String.raw`(?:^|[^\p{L}])non\s+(?:è|sono|dipende\s+(?:da|dal|dalla|dall'|dai|dalle|dagli))\s+${ARTICOLO}${ORGANI_E_DIAGNOSI}`
  + String.raw`|(?:^|[^\p{L}])${ARTICOLO}${ORGANI_E_DIAGNOSI}\s+non\s+c'entra(?:no)?`
  + String.raw`|(?:^|[^\p{L}])non\s+c'entra(?:no)?\s+(?:nulla|niente|per\s+niente)?\s*${ARTICOLO}${ORGANI_E_DIAGNOSI}`
  + String.raw`|(?:^|[^\p{L}])non\s+(?:serve|servono|ti\s+serve|c'è\s+bisogno\s+di)\s+(?:andare\s+)?(?:dal|da\s+un[o']?|il|un[o']?|l')?\s*(?:medic\p{L}*|otorin\p{L}*|neurolog\p{L}*|cardiolog\p{L}*|esam\p{L}*|risonanz\p{L}*|lastr\p{L}*)`,
  'giu',
);

/**
 * Frasi che escludono una causa medica di un sintomo: «non è l'orecchio»,
 * «l'orecchio non c'entra», «non serve il medico». «Non è solo l'orecchio»
 * passa: allarga le cause, non ne esclude.
 */
export function causeEscluse(testo: string): Voce[] {
  const t = String(testo || '');
  return trova(t, CAUSE_ESCLUSE).map(({ frase, parole }) => ({
    tipo: 'cautela' as const,
    frase,
    perche: `Esclude una causa medica («${parole.replace(/^[^\p{L}]+/u, '')}»): un sintomo può avere più cause e quelle mediche le esclude il medico, non un post.`,
    proposta: 'Di\' che il collo (o la zona che tratti) può essere una delle cause, da valutare in visita, e che le altre le esclude il medico.',
  }));
}

/** Aggiunge la frase di cautela in fondo se il testo ne ha bisogno e non ce l'ha. */
export function conCautela(testo: string): string {
  const t = String(testo || '').trim();
  return autotestSenzaCautela(t).length ? `${t}${/[.!?]$/.test(t) ? '' : '.'} ${FRASE_CAUTELA}` : t;
}

// ── Fatti: numeri, durate, prezzi, anni ──

const NUMERI_FATTO = /\b\d+(?:[.,]\d+)?\s*(?:minut\p{L}*|or[ae]\b|giorn\p{L}*|settiman\p{L}*|mes[ei]\b|ann[io]\b|€|euro\b|%|sedut[ae]\b|pazient[ie]\b|studi\b|sed[ei]\b)|\b(?:un'ora(?:\s+e\s+mezza)?|mezz'ora|un\s+quarto\s+d'ora)\b|\bdalle\s+\d{1,2}(?:[.:]\d{2})?\s+alle\s+\d{1,2}(?:[.:]\d{2})?/giu;

function normalizzaNumeri(s: string): string {
  return String(s || '').toLocaleLowerCase('it').replace(/\s+/g, ' ');
}

/**
 * Numeri, durate, prezzi e orari che il generatore scrive ma che nel Brand Kit
 * (fonti) non ci sono: «la prima visita dura un'ora» quando il Kit non lo dice.
 * Non blocca: chiede «l'ho scritto io: è vero?».
 */
export function fattiNonNelKit(testo: string, fonti: string): Voce[] {
  const t = String(testo || '');
  const kit = normalizzaNumeri(fonti);
  const voci: Voce[] = [];
  for (const { frase, parole } of trova(t, NUMERI_FATTO)) {
    const p = normalizzaNumeri(parole);
    const cifra = p.match(/\d+(?:[.,]\d+)?/)?.[0];
    if (kit.includes(p) || (cifra && new RegExp(`(^|[^\\d])${cifra.replace('.', '\\.')}([^\\d]|$)`).test(kit))) continue;
    voci.push({
      tipo: 'fatto',
      frase,
      perche: `«${parole}»: questo l'ho scritto io, nel Brand Kit non c'è. È vero?`,
      proposta: 'Se non è un dato vero dello studio, toglilo; se lo è, scrivilo nel Brand Kit in «Fatti dello studio».',
    });
  }
  return voci;
}

/** Anni che non sono quello di oggi o il prossimo: «iniziare il 2024» scritto a fine 2026. */
export function anniSbagliati(testo: string, oggi: Date = new Date()): Voce[] {
  const t = String(testo || '');
  const anno = oggi.getFullYear();
  const voci: Voce[] = [];
  for (const { frase, parole } of trova(t, /\b(?:19|20)\d{2}\b/g)) {
    const a = Number(parole);
    if (a === anno || a === anno + 1) continue;
    // Un anno passato citato come fatto storico («uno studio del 2019») va bene.
    if (a < anno && /\b(?:studio|ricerca|articolo|pubblicat\p{L}*|nel|dal|fondat\p{L}*|apert\p{L}*|dal)\b[^.\n]{0,15}$/iu.test(frase.slice(0, frase.indexOf(parole)))) continue;
    voci.push({
      tipo: 'data',
      frase,
      perche: `Anno «${parole}»: oggi è il ${oggi.getDate()}/${oggi.getMonth() + 1}/${anno}.`,
      proposta: `Controlla la data: forse è il ${a < anno ? anno + (oggi.getMonth() >= 10 ? 1 : 0) : anno}.`,
    });
  }
  return voci;
}

// ── Hashtag ──

function compatta(s: string): string {
  return String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it').replace(/[^\p{L}\p{N}]/gu, '');
}

const HASHTAG_VIETATI_SANITARI = /guari|miracol|garant|definitiv|scont|promo|gratis|gratuit|blackfriday|offerta|sbloc|primadopo|beforeafter/;

/**
 * Hashtag passati dallo stesso filtro dei testi: via quelli con una cosa che il
 * brand non dice («postura» → #postura, «mal di schiena» → #maldischiena) e,
 * per i sanitari, quelli che promettono o promuovono.
 */
export function hashtagSicuri(lista: unknown, opz: { coseDaNonDire?: unknown; sanitario?: boolean } = {}): { tenuti: string[]; tolti: string[] } {
  const vietate = (Array.isArray(opz.coseDaNonDire) ? opz.coseDaNonDire : []).map((v) => compatta(String(v || ''))).filter((v) => v.length > 2);
  const tenuti: string[] = [];
  const tolti: string[] = [];
  for (const v of Array.isArray(lista) ? lista : []) {
    const h = String(v ?? '').trim();
    if (!h) continue;
    const c = compatta(h.replace(/^#+/, ''));
    const fuori = vietate.some((w) => c.includes(w)) || (opz.sanitario !== false && HASHTAG_VIETATI_SANITARI.test(c));
    (fuori ? tolti : tenuti).push(h);
  }
  return { tenuti, tolti };
}

// ── Persona «Io»: CTA al singolare ──

const PLURALE_SINGOLARE: [RegExp, string][] = [
  [/\b([Cc])hiamaci\b/g, '$1hiamami'],
  [/\b([Cc])ontattaci\b/g, '$1ontattami'],
  [/\b([Ss])crivici\b/g, '$1crivimi'],
  [/\b([Vv])ieni\s+a\s+trovarci\b/g, '$1ieni a trovarmi'],
  [/\b([Pp])renota\s+con\s+noi\b/g, '$1renota con me'],
  [/\b([Ss])eguici\b/g, '$1eguimi'],
  [/\b([Ii])l\s+nostro\b/g, '$1l mio'],
  [/\b([Ll])a\s+nostra\b/g, '$1a mia'],
  [/\b([Ii])\s+nostri\b/g, '$1 miei'],
  [/\b([Ll])e\s+nostre\b/g, '$1e mie'],
  [/\bnostr([oaie])\b/g, 'mi$1'],
  [/\b([Nn])el\s+nostro\b/g, '$1el mio'],
  [/\b([Nn])ella\s+nostra\b/g, '$1ella mia'],
  [/\b([Dd])a\s+noi\b/g, '$1a me'],
  [/\b([Cc])on\s+noi\b/g, '$1on me'],
  [/\b([Ll])asciaci\b/g, '$1asciami'],
  [/\b([Rr])accontaci\b/g, '$1accontami'],
  [/\b([Dd])icci\b/g, '$1immi'],
  [/\b([Ff])acci\s+sapere\b/g, '$1ammi sapere'],
];

/** Una CTA scritta al plurale, riscritta al singolare (persona «Io»). Uguale se non c'è niente da cambiare. */
export function alSingolare(testo: string): string {
  let t = String(testo || '');
  for (const [re, sost] of PLURALE_SINGOLARE) t = t.replace(re, sost);
  return t.replace(/\bmii\b/g, 'miei');
}

export function eAlPlurale(testo: string): boolean {
  return alSingolare(testo) !== String(testo || '');
}

// ── Già detto: stesso gancio, stessa chiusura, tesi che smentisce ──

export interface ContenutoPrecedente {
  titolo?: string | null;
  gancio?: string | null;
  cta?: string | null;
  tesi?: string | null;
  quando?: string | null;
}

function parole(s: unknown): Set<string> {
  return new Set(compattaParole(String(s ?? '')));
}
function compattaParole(s: string): string[] {
  const VUOTE = new Set(['il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'una', 'uno', 'di', 'a', 'da', 'in', 'con', 'su', 'per', 'tra', 'fra', 'e', 'che', 'non', 'ti', 'tuo', 'tua', 'tuoi', 'tue', 'del', 'della', 'dei', 'delle', 'al', 'alla', 'ai', 'alle', 'nel', 'nella', 'è', 'cosa', 'fai', 'se', 'ma', 'o']);
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !VUOTE.has(w));
}
function somiglianza(a: unknown, b: unknown): number {
  const A = parole(a);
  const B = parole(b);
  if (A.size === 0 || B.size === 0) return 0;
  let comuni = 0;
  for (const w of A) if (B.has(w)) comuni++;
  return comuni / Math.min(A.size, B.size);
}
/** Le prime tre parole così come sono: «La cosa peggiore…» è uno stampo anche se il resto cambia. */
function stampo(s: unknown): string {
  return String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it').split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 3).join(' ');
}

export function giaDetto(nuovo: ContenutoPrecedente, ultimi: ContenutoPrecedente[]): Voce[] {
  const voci: Voce[] = [];
  for (const u of Array.isArray(ultimi) ? ultimi : []) {
    const quando = u.quando ? ` (${u.quando})` : '';
    if (nuovo.gancio && u.gancio && (somiglianza(nuovo.gancio, u.gancio) >= 0.7 || (stampo(nuovo.gancio).length > 8 && stampo(nuovo.gancio) === stampo(u.gancio)))) {
      voci.push({ tipo: 'gia_detto', frase: String(nuovo.gancio), perche: `Apre quasi come «${u.gancio}»${quando}.`, proposta: 'Cambia il tipo di apertura.' });
    } else if (nuovo.titolo && u.titolo && somiglianza(nuovo.titolo, u.titolo) >= 0.75) {
      voci.push({ tipo: 'gia_detto', frase: String(nuovo.titolo), perche: `Titolo quasi uguale a «${u.titolo}»${quando}.` });
    }
    if (nuovo.cta && u.cta && compatta(nuovo.cta) === compatta(u.cta)) {
      voci.push({ tipo: 'gia_detto', frase: String(nuovo.cta), perche: `Stessa chiusura di «${u.titolo || u.gancio || 'un contenuto recente'}»${quando}.` });
    }
  }
  return voci.slice(0, 3);
}

/** Blocco per i prompt: gli ultimi contenuti, da non ripetere e non smentire. */
export function regolaUltimiContenuti(ultimi: ContenutoPrecedente[], massimo = 12): string {
  const righe = (Array.isArray(ultimi) ? ultimi : [])
    .slice(0, massimo)
    .map((u) => [u.titolo, u.tesi && `tesi: ${u.tesi}`, u.gancio && `gancio: ${u.gancio}`, u.cta && `chiusura: ${u.cta}`].filter(Boolean).join(' · '))
    .filter(Boolean);
  if (righe.length === 0) return '';
  return `=== ULTIMI CONTENUTI DI QUESTO BRAND (non ripeterli e non smentirli) ===
${righe.map((r) => `- ${r}`).join('\n')}
- Non riusare lo stesso gancio, lo stesso stampo d'apertura o la stessa chiusura.
- Non dire il contrario di una tesi qui sopra: se il tema è lo stesso, aggiungi un pezzo nuovo coerente.`;
}

// ── Regole per i prompt ──

/** Regole su promozioni, consigli e cautele: si aggiungono a REGOLA_CLAIM per i profili sanitari. */
export const REGOLA_SEMAFORO = `=== PROMOZIONI, CONSIGLI E CAUTELE (profilo sanitario: vale sempre) ===
- Niente promozioni: mai prezzi, sconti, percentuali, «gratis» o «gratuita» su visite o sedute, scadenze («solo fino a domenica», «ultimi posti»), pacchetti di sedute, Black Friday. Se il tema chiesto è un'offerta, scrivi la versione informativa: cosa succede in visita, per chi è, come prenotare.
- Mai consigli assoluti su presidi, farmaci o prescrizioni (mai «butta il collare», «smetti di prendere…»): parlane come possibilità e di' «${FRASE_CAUTELA_PRESIDI}»
- Autotest ed esercizi su vertigini, formicolii, dolore che scende nel braccio o nella gamba: sempre con la frase «${FRASE_CAUTELA}»
- Niente toni allarmistici («è un disastro», «ti sta rovinando»).
- Mai escludere una causa medica di un sintomo («non è l'orecchio», «la pressione non c'entra», «non serve il medico»): di' che il collo, o la zona che tratti, può essere UNA delle cause, da valutare in visita; le altre le esclude il medico.
- Recensioni e frasi dei pazienti: mai l'esito, il tempo o il numero di sedute («mi ha guarito in due sedute»): tieni l'esperienza, togli l'esito.
- Formato «prima e dopo»: non si usa; al suo posto «cosa succede in visita».`;

/** Data di oggi per il generatore: niente anni sbagliati, stagione giusta. */
export function regolaData(oggi: Date = new Date()): string {
  const mesi = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  return `Oggi è il ${oggi.getDate()} ${mesi[oggi.getMonth()]} ${oggi.getFullYear()}. Ogni anno o data che scrivi deve tornare con questa data.`;
}

/**
 * Fatti dello studio scritti nel Brand Kit (durata della visita, come si
 * prenota, orari). Senza, il generatore non cita numeri sullo studio.
 */
export function regolaFattiStudio(fatti: unknown): string {
  const t = String(fatti ?? '').trim();
  if (!t) {
    return `=== FATTI DELLO STUDIO ===
Il Brand Kit non ha fatti sullo studio: NON scrivere durata della visita, prezzi, orari, tempi d'attesa, numero di pazienti o anni di attività. Se servono, di' «scrivimi e ti spiego» senza numeri.`;
  }
  return `=== FATTI DELLO STUDIO (gli unici numeri sullo studio che puoi citare) ===
${t}
Durata della visita, prezzi, orari e altri numeri sullo studio che non stanno qui NON si scrivono.`;
}

const ESEMPI_TONO: Record<string, { regole: string[]; esempio: string }> = {
  professionale: {
    regole: ['frasi di 10-18 parole, complete', 'termini clinici solo se spiegati subito', 'niente punti esclamativi né battute'],
    esempio: 'Il dolore al collo da scrivania nasce spesso dai muscoli alla base del cranio: in visita capiamo quali.',
  },
  empatico: {
    regole: ['parti da come si sente la persona, in seconda persona', 'frasi brevi e calde, al massimo un punto esclamativo', 'nessun termine clinico senza spiegazione'],
    esempio: 'Ti svegli già con il collo rigido e la giornata parte in salita. Capita a tanti, e si può capire da dove nasce.',
  },
  informale: {
    regole: ['frasi corte da 4-10 parole, come parlando a un amico', 'parole di tutti i giorni, zero termini clinici', 'domande dirette a chi legge'],
    esempio: 'Collo bloccato dopo otto ore al pc? Succede. Ecco da dove parte.',
  },
  tecnico: {
    regole: ['usa i nomi corretti di muscoli, articolazioni e test, spiegati in una parentesi breve', 'frasi precise di 12-20 parole, niente metafore', 'cita il meccanismo, non l\'emozione'],
    esempio: 'La cervicalgia da postura prolungata coinvolge spesso i suboccipitali (i muscoli alla base del cranio), che limitano la rotazione.',
  },
};

/** Regole verificabili per il tono di voce scelto nel Kit, con una frase d'esempio. */
export function regolaTono(tono: unknown): string {
  const k = String(tono ?? '').trim().toLocaleLowerCase('it');
  const t = ESEMPI_TONO[k] || ESEMPI_TONO.professionale;
  return `=== TONO DI VOCE: ${k || 'professionale'} (rispettalo in ogni frase) ===
${t.regole.map((r) => `- ${r}`).join('\n')}
Esempio di frase in questo tono: «${t.esempio}»`;
}

export function esempioTono(tono: unknown): { regole: string[]; esempio: string } {
  const k = String(tono ?? '').trim().toLocaleLowerCase('it');
  return ESEMPI_TONO[k] || ESEMPI_TONO.professionale;
}

// ── Il semaforo ──

export interface OpzioniSemaforo {
  sanitario: boolean;
  coseDaNonDire?: unknown;
  /** Testo del Brand Kit: i numeri che stanno qui non sono «inventati». */
  fonti?: string;
  oggi?: Date;
  ultimi?: ContenutoPrecedente[];
  nuovo?: ContenutoPrecedente;
  /** Avvisi sulla foto calcolati da chi la sceglie (tema, volto, misura). */
  foto?: Voce[];
  /** Il testo contiene recensioni o frasi di pazienti. */
  recensioni?: boolean;
}

/** Le cinque righe del semaforo: verde se non c'è niente, giallo con le voci. */
export function semaforo(testo: string, opz: OpzioniSemaforo): RigaSemaforo[] {
  const t = String(testo || '');
  const promesse: Voce[] = [];
  if (opz.sanitario) {
    for (const c of claimSanitari(t)) promesse.push({ tipo: 'promessa', frase: c.frase, perche: `Promessa che un profilo sanitario non pubblica (${c.cosa}).`, proposta: 'Di\' cosa fai, per chi e come, senza promettere il risultato.' });
    promesse.push(...promozioniSanitarie(t));
    if (opz.recensioni) promesse.push(...esitiInRecensione(t));
  }
  for (const w of coseDelBrandIn(t, opz.coseDaNonDire)) promesse.push({ tipo: 'brand', frase: w, perche: 'Nel Brand Kit hai scritto di non dirlo.' });

  const fatti: Voce[] = [...anniSbagliati(t, opz.oggi)];
  if (opz.fonti !== undefined) fatti.push(...fattiNonNelKit(t, opz.fonti));

  const cautele: Voce[] = opz.sanitario ? [...autotestSenzaCautela(t), ...consigliAssoluti(t), ...causeEscluse(t)] : [];
  const gia = opz.nuovo && opz.ultimi?.length ? giaDetto(opz.nuovo, opz.ultimi) : [];
  const foto = opz.foto || [];

  return [
    { id: 'promesse', nome: 'Promesse e promozioni', verde: promesse.length === 0, voci: promesse },
    { id: 'fatti', nome: 'Fatti', verde: fatti.length === 0, voci: fatti },
    { id: 'cautele', nome: 'Cautele', verde: cautele.length === 0, voci: cautele },
    { id: 'foto', nome: 'Foto', verde: foto.length === 0, voci: foto },
    { id: 'gia_detto', nome: 'Già detto', verde: gia.length === 0, voci: gia },
  ];
}

/** Le voci gialle come frasi pronte, per i riquadri «Da rivedere» che già esistono. */
export function avvisiSemaforo(testo: string, opz: OpzioniSemaforo): string[] {
  const out: string[] = [];
  // Stesso motivo su una frase che contiene l'altra, una volta sola: «Commenta
  // PACCHETTO» nella slide e «Commenta PACCHETTO e ti rispondo sul tuo caso»
  // nella caption davano due avvisi uguali (prova dal vivo del 01/12/2026).
  const viste = new Map<string, string[]>();
  const piana = (s: string) => s.toLocaleLowerCase('it').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  for (const r of semaforo(testo, opz)) {
    for (const v of r.voci) {
      const k = `${r.nome}|${v.perche}`;
      const f = piana(v.frase || '');
      const prima = viste.get(k) || [];
      if (prima.some((p) => p.includes(f) || f.includes(p))) continue;
      viste.set(k, [...prima, f]);
      out.push(`${r.nome}: ${v.perche}${v.frase && !v.perche.includes(v.frase) ? ` «${v.frase}»` : ''}${v.proposta ? ` → ${v.proposta}` : ''}`);
    }
  }
  return [...new Set(out)];
}

// ── Pertinenza: il tema c'entra con la professione e i servizi? ──

/**
 * Vero se il tema non ha nessuna parola in comune con professione, servizi e
 * categorie del Kit e contiene una parola chiaramente fuori mestiere («la
 * ricetta della carbonara», «investire in criptovalute»): si chiede conferma
 * prima di generare. Nel dubbio, false (non si blocca un tema vicino).
 */
const FUORI_MESTIERE = /\bricett\p{L}*|\bcarbonar\p{L}*|\bpasta\b|\bdolc[ei]\b(?!\s+(?:movimento|esercizi))|\bcripto\p{L}*|\bbitcoin\b|\binvest\p{L}*|\bborsa\b|\btrading\b|\bcalcio\b(?!\s+(?:nel sangue|e ossa))|\bpolitic\p{L}*|\belezion\p{L}*|\boroscop\p{L}*|\bgossip\b|\bfilm\b|\bserie\s+tv\b|\bvideogioc\p{L}*|\bauto(?:mobil\p{L}*)?\b|\bmoda\b|\btrucco\b|\bviaggi?\b/iu;

export function temaFuoriMestiere(tema: string, kit: string): boolean {
  const t = String(tema || '');
  if (!FUORI_MESTIERE.test(t)) return false;
  const T = parole(t);
  const K = parole(kit);
  let comuni = 0;
  for (const w of T) if (w.length > 3 && K.has(w)) comuni++;
  return comuni === 0;
}
