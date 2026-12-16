// Due analisi dello stesso sito, gli stessi testi (revisione v7, 08/12/2026).
//
// Note v7: «due analisi dello stesso sito danno testi diversi (mission e
// descrizione riscritte da capo), quindi chi rianalizza si trova a scegliere
// tra due versioni senza una ragione. […] se il sito non è cambiato, la
// seconda analisi propone solo le differenze vere.»
//
// Tre difese, dalla più forte:
// - l'impronta di quello che si manda al modello: se il sito non è cambiato,
//   si riusa la risposta di prima (improntaDelSito, analisiDaRiusare);
// - la temperatura del modello bassa in analyze-brand;
// - nella finestra del Kit non si propone un testo o un elenco che dice le
//   stesse cose di quello che c'è già, con altre parole (stessaSostanza).
//
// Modulo puro. Lo specchio in supabase/functions/_shared/brand/analisiStabile.ts
// è identico (src/lib/brand/__tests__/mirrorSync.test.ts).

/** Cambia quando cambia il modo di analizzare: le analisi ricordate prima non valgono più. */
export const VERSIONE_ANALISI = 1;

// Quello che dal sito arriva al modello (analyze-brand): se non cambia niente
// di questo, l'analisi di prima vale ancora.
const CAMPI_IMPRONTA = [
  'source', 'title', 'description', 'headings', 'phone', 'email', 'address', 'whatsapp', 'menu',
  'contattiTesto', 'bodyText', 'pagine', 'jsonLd', 'cssColors', 'cssColorCounts', 'logoUrl',
] as const;

function normale(v: unknown): unknown {
  if (typeof v === 'string') return v.replace(/\s+/g, ' ').trim().toLocaleLowerCase('it');
  if (Array.isArray(v)) return v.map(normale);
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return Object.fromEntries(Object.keys(o).sort().map((k) => [k, normale(o[k])]));
  }
  return v ?? null;
}

/** FNV-1a a 32 bit, in esadecimale: basta a dire «è lo stesso testo». */
function fnv1a(testo: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < testo.length; i++) {
    h ^= testo.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * L'impronta di quello che il sito (o il profilo Instagram) manda all'analisi:
 * testi, menu, pagine, contatti, colori e logo, senza differenze di spazi e
 * maiuscole. Due letture dello stesso sito danno la stessa impronta.
 */
export function improntaDelSito(scrape: Record<string, unknown> | null | undefined): string {
  if (!scrape) return '';
  const dati = Object.fromEntries(CAMPI_IMPRONTA.map((k) => [k, normale(scrape[k])]));
  const testo = JSON.stringify(dati);
  // Due hash con un seme diverso: 64 bit, così due siti diversi non si confondono.
  return `${fnv1a(testo)}${fnv1a(`·${testo}`)}`;
}

export interface AnalisiRicordata<R = Record<string, unknown>> {
  versione: number;
  impronta: string;
  /** Quando è stata fatta (ISO). */
  quando: string;
  /** La risposta di analyze-brand, intera. */
  risposta: R;
}

/** La risposta da ricordare per la prossima analisi dello stesso sito. */
export function ricordaAnalisi<R>(impronta: string, risposta: R, adesso: Date = new Date()): AnalisiRicordata<R> {
  return { versione: VERSIONE_ANALISI, impronta, quando: adesso.toISOString(), risposta };
}

/**
 * La risposta di prima, se il sito non è cambiato (stessa impronta), è della
 * stessa versione dell'analisi e non ha più di `giorni` giorni; altrimenti null.
 */
export function analisiDaRiusare<R = Record<string, unknown>>(
  ricordata: unknown,
  impronta: string,
  adesso: Date = new Date(),
  giorni = 30,
): R | null {
  if (!impronta || !ricordata || typeof ricordata !== 'object') return null;
  const r = ricordata as Partial<AnalisiRicordata<R>>;
  if (r.versione !== VERSIONE_ANALISI || r.impronta !== impronta || !r.risposta || typeof r.risposta !== 'object') return null;
  const quando = Date.parse(String(r.quando || ''));
  if (!Number.isFinite(quando) || adesso.getTime() - quando > giorni * 86400000 || quando - adesso.getTime() > 86400000) return null;
  return r.risposta;
}

// ── Stessa sostanza, altre parole ──

const VUOTE = new Set([
  'della', 'delle', 'dello', 'degli', 'dalla', 'dalle', 'dallo', 'dagli', 'nella', 'nelle', 'nello', 'negli',
  'sulla', 'sulle', 'sullo', 'sugli', 'alla', 'alle', 'allo', 'agli', 'con', 'per', 'tra', 'fra', 'che', 'chi',
  'come', 'cosa', 'sono', 'siamo', 'anche', 'molto', 'tutto', 'tutti', 'tutte', 'ogni', 'nostro', 'nostra',
  'nostri', 'nostre', 'tuo', 'tua', 'tuoi', 'tue', 'suo', 'sua', 'suoi', 'sue', 'una', 'uno', 'gli', 'dei',
  'del', 'dal', 'nel', 'sul', 'al', 'non', 'più', 'piu', 'questo', 'questa', 'questi', 'queste', 'quello',
  'quella', 'loro', 'essere', 'avere', 'hanno', 'fare', 'dove', 'quando', 'sempre', 'già', 'gia', 'cui',
  'presso', 'verso', 'senza', 'sia', 'solo',
]);

/** Le radici (5 lettere) delle parole che contano. */
function radici(testo: unknown): Set<string> {
  const parole = String(testo ?? '')
    .toLocaleLowerCase('it')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .split(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u)
    .filter((w) => w.length >= 3 && !VUOTE.has(w));
  return new Set(parole.map((w) => w.slice(0, 5)));
}

/** Somiglianza fra due testi (0-1): parole in comune, contate per radice. */
export function somiglianza(a: unknown, b: unknown): number {
  const A = radici(a);
  const B = radici(b);
  if (A.size === 0 && B.size === 0) return 1;
  if (A.size === 0 || B.size === 0) return 0;
  let comuni = 0;
  for (const r of A) if (B.has(r)) comuni++;
  return (2 * comuni) / (A.size + B.size);
}

const compatto = (s: unknown) => String(s ?? '').toLocaleLowerCase('it').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/gu, '');

/** Due voci di un elenco sono la stessa cosa («Tecarterapia» e «Tecar terapia»). */
function stessaVoce(a: string, b: string): boolean {
  return compatto(a) === compatto(b) || somiglianza(a, b) >= 0.75;
}

/** Soglie: un testo riscritto con poche parole cambiate resta sopra, uno che dice altro scende sotto. */
export const SOGLIA_TESTO = 0.7;

/**
 * Vero se il valore nuovo dice le stesse cose di quello di adesso con altre
 * parole: un testo con le stesse parole che contano, o un elenco con le
 * stesse voci (ognuna trova la sua nell'altro). Falso se uno dei due è vuoto.
 */
export function stessaSostanza(nuovo: string | string[] | null | undefined, ora: string | string[] | null | undefined): boolean {
  if (Array.isArray(nuovo) || Array.isArray(ora)) {
    const N = (Array.isArray(nuovo) ? nuovo : [nuovo]).map((x) => String(x ?? '').trim()).filter(Boolean);
    const O = (Array.isArray(ora) ? ora : [ora]).map((x) => String(x ?? '').trim()).filter(Boolean);
    if (N.length === 0 || O.length === 0) return false;
    return N.every((n) => O.some((o) => stessaVoce(n, o))) && O.every((o) => N.some((n) => stessaVoce(n, o)));
  }
  const n = String(nuovo ?? '').trim();
  const o = String(ora ?? '').trim();
  if (!n || !o) return false;
  return compatto(n) === compatto(o) || somiglianza(n, o) >= SOGLIA_TESTO;
}
