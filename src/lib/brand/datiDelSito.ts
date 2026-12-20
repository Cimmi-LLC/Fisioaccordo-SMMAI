// Dati dello studio letti dal sito (note revisione v6, 03/12/2026).
//
// «Lascia fuori cose che sul sito ci sono: la città (campo vuoto, la città è
// nel titolo del sito), indirizzo, telefono, WhatsApp e orari dei
// professionisti (i Fatti dello studio restano vuoti).» E sulla persona:
// «Dopo l'importazione la persona resta "Io" … Per uno studio con nove
// professionisti e un sito al plurale la proposta giusta è l'altra.»
//
// Qui, senza rete: città, indirizzo, telefono, WhatsApp, orari e come si
// prenota, presi dai dati strutturati (JSON-LD), dai link e dal testo del
// sito; i «Fatti dello studio» scritti con quello che il sito dichiara; la
// persona di scrittura letta da come parla il sito (singolare o plurale).
//
// File PURO, specchiato in supabase/functions/_shared/brand/datiDelSito.ts.

/** Quello che arriva dalla lettura del sito (scrape-website) o del profilo. */
export interface DatiGrezziSito {
  title?: unknown;
  description?: unknown;
  bodyText?: unknown;
  address?: unknown;
  phone?: unknown;
  email?: unknown;
  jsonLd?: unknown;
  /** Numero del link WhatsApp (wa.me), se il sito ne ha uno. */
  whatsapp?: unknown;
  /** Vero se nel sito c'è un link a WhatsApp, anche senza numero leggibile. */
  haWhatsapp?: unknown;
  /** Testo di testata e piè di pagina (lì stanno indirizzo e orari). */
  contattiTesto?: unknown;
  /** Pagine dei servizi lette oltre alla home. */
  pagine?: unknown;
}

export interface ContattiSito {
  citta: string;
  indirizzo: string;
  telefono: string;
  whatsapp: string;
  haWhatsapp: boolean;
  email: string;
  orari: string;
  prenotaOnline: boolean;
}

/** Quello che ha letto il modello nell'analisi, usato quando il sito non lo dice in chiaro. */
export interface ContattiDalModello {
  citta?: unknown;
  indirizzo?: unknown;
  telefono?: unknown;
  whatsapp?: unknown;
  orari?: unknown;
}

const s = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();

/** Il testo del sito in un pezzo solo: testata e piè di pagina, home, pagine dei servizi. */
export function testoDelSito(d: DatiGrezziSito | null | undefined): string {
  if (!d) return '';
  const pagine = Array.isArray(d.pagine) ? (d.pagine as Array<{ titolo?: unknown; testo?: unknown }>) : [];
  return [d.title, d.description, d.contattiTesto, d.bodyText, ...pagine.map((p) => `${s(p?.titolo)} ${s(p?.testo)}`)]
    .map(s).filter(Boolean).join('\n');
}

// ── Dati strutturati (JSON-LD) ──

function oggettiJsonLd(v: unknown, out: Record<string, unknown>[] = [], profondita = 0): Record<string, unknown>[] {
  if (profondita > 6 || v == null) return out;
  if (Array.isArray(v)) { for (const x of v) oggettiJsonLd(x, out, profondita + 1); return out; }
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    out.push(o);
    for (const k of ['@graph', 'mainEntity', 'location', 'department', 'subOrganization', 'provider', 'publisher']) {
      if (o[k]) oggettiJsonLd(o[k], out, profondita + 1);
    }
  }
  return out;
}

const GIORNI_EN: Record<string, number> = {
  mo: 0, monday: 0, tu: 1, tuesday: 1, we: 2, wednesday: 2, th: 3, thursday: 3, fr: 4, friday: 4, sa: 5, saturday: 5, su: 6, sunday: 6,
};
const GIORNI_IT = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];

function giornoEn(v: unknown): number {
  const k = s(v).replace(/^https?:\/\/schema\.org\//i, '').toLowerCase();
  return k in GIORNI_EN ? GIORNI_EN[k] : -1;
}

const oraCorta = (o: string) => o.replace(/^(\d{1,2}):(\d{2})(?::\d{2})?$/, (_m, h: string, m: string) => `${Number(h)}:${m}`);

/** Giorni con lo stesso orario, scritti come si dicono: «dal lunedì al venerdì 9:00-19:00». */
function orarioPerGiorni(giorni: number[], fascia: string): string {
  const g = [...new Set(giorni)].filter((x) => x >= 0).sort((a, b) => a - b);
  if (g.length === 0) return '';
  const consecutivi = g.every((x, i) => i === 0 || x === g[i - 1] + 1);
  const nomi = consecutivi && g.length >= 3
    ? `dal ${GIORNI_IT[g[0]]} al ${GIORNI_IT[g[g.length - 1]]}`
    : g.map((x) => GIORNI_IT[x]).join(', ');
  return `${nomi} ${fascia}`;
}

function orariJsonLd(o: Record<string, unknown>): string {
  const spec = Array.isArray(o.openingHoursSpecification) ? o.openingHoursSpecification
    : o.openingHoursSpecification ? [o.openingHoursSpecification] : [];
  const perFascia = new Map<string, number[]>();
  for (const x of spec as Array<Record<string, unknown>>) {
    const apre = s(x?.opens); const chiude = s(x?.closes);
    if (!/^\d{1,2}:\d{2}/.test(apre) || !/^\d{1,2}:\d{2}/.test(chiude)) continue;
    const fascia = `${oraCorta(apre)}-${oraCorta(chiude)}`;
    const giorni = (Array.isArray(x.dayOfWeek) ? x.dayOfWeek : [x.dayOfWeek]).map(giornoEn).filter((g) => g >= 0);
    perFascia.set(fascia, [...(perFascia.get(fascia) || []), ...giorni]);
  }
  if (perFascia.size) return [...perFascia].map(([f, g]) => orarioPerGiorni(g, f)).filter(Boolean).join('; ');
  // «Mo-Fr 09:00-19:00»
  const testi = (Array.isArray(o.openingHours) ? o.openingHours : o.openingHours ? [o.openingHours] : []).map(s);
  const righe: string[] = [];
  for (const t of testi) {
    const m = t.match(/^([A-Za-z]{2})(?:\s*-\s*([A-Za-z]{2}))?(?:\s*,\s*[A-Za-z]{2})*\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/);
    if (!m) continue;
    const da = giornoEn(m[1]); const a = m[2] ? giornoEn(m[2]) : da;
    if (da < 0 || a < da) continue;
    righe.push(orarioPerGiorni(Array.from({ length: a - da + 1 }, (_x, i) => da + i), `${oraCorta(m[3])}-${oraCorta(m[4])}`));
  }
  return righe.join('; ');
}

interface DaJsonLd { citta: string; indirizzo: string; telefono: string; orari: string }

function datiJsonLd(jsonLd: unknown): DaJsonLd {
  const out: DaJsonLd = { citta: '', indirizzo: '', telefono: '', orari: '' };
  for (const o of oggettiJsonLd(jsonLd)) {
    const a = o.address;
    if (a && typeof a === 'object' && !Array.isArray(a)) {
      const ad = a as Record<string, unknown>;
      const via = s(ad.streetAddress); const cap = s(ad.postalCode); const citta = s(ad.addressLocality);
      if (!out.citta && citta) out.citta = citta;
      if (!out.indirizzo && via) out.indirizzo = [via, [cap, citta].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    } else if (!out.indirizzo && typeof a === 'string' && /\d/.test(a)) {
      out.indirizzo = s(a);
    }
    if (!out.telefono && typeof o.telephone === 'string') out.telefono = s(o.telephone);
    if (!out.orari) out.orari = orariJsonLd(o);
  }
  return out;
}

// ── Testo del sito ──

const VIA = String.raw`(?:Via|Viale|V\.le|Corso|C\.so|Piazza|P\.zza|Piazzale|Largo|Strada|Vicolo|Contrada|Borgo|Lungomare)`;
const PAROLA_MAIUSCOLA = String.raw`[A-ZÀ-Ý][a-zA-ZÀ-ÖØ-öø-ɏ'’]+`;
const INDIRIZZO = new RegExp(
  String.raw`\b${VIA}\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ'’.]+\s+){0,6}?\d{1,4}(?:\s?\/\s?[A-Za-z]|[A-Za-z](?![a-zA-ZÀ-ÖØ-öø-ɏ]))?(?:\s*[,\-–]?\s*\d{5}\s+${PAROLA_MAIUSCOLA}(?:\s+(?:(?:di|del|della|sul|in|d['’])\s+)?${PAROLA_MAIUSCOLA}){0,2}(?:\s*\(?[A-Z]{2}\)?)?)?`,
  'u',
);
const CAP_CITTA = new RegExp(String.raw`\b\d{5}\s+(${PAROLA_MAIUSCOLA}(?:\s+(?:(?:di|del|della|sul|in|d['’])\s+)?${PAROLA_MAIUSCOLA}){0,2})`, 'u');
const CITTA_PROVINCIA = new RegExp(String.raw`\b(${PAROLA_MAIUSCOLA}(?:\s+${PAROLA_MAIUSCOLA}){0,2})\s*\(([A-Z]{2})\)`, 'u');
// «Fisioterapista a Collinara | …»: la città dopo «a» nel titolo, se torna anche nel testo.
const CITTA_NEL_TITOLO = new RegExp(String.raw`(?:^|\s)(?:a|ad)\s+(${PAROLA_MAIUSCOLA}(?:\s+${PAROLA_MAIUSCOLA})?)`, 'u');
const NON_CITTA = new Set(['domicilio', 'distanza', 'casa', 'tutti', 'te', 'voi', 'noi', 'studio', 'centro']);

function senzaProvincia(c: string): string {
  return c.replace(/\s*\(?[A-Z]{2}\)?$/u, '').replace(/\s+(?:Italia|Italy)$/u, '').trim();
}

function cittaDalTesto(titolo: string, indirizzo: string, testo: string): string {
  const daCap = (t: string) => senzaProvincia(t.match(CAP_CITTA)?.[1] || '');
  const c1 = daCap(indirizzo) || daCap(testo);
  if (c1) return c1;
  const c2 = senzaProvincia(testo.match(CITTA_PROVINCIA)?.[1] || '');
  if (c2 && !NON_CITTA.has(c2.toLocaleLowerCase('it'))) return c2;
  const c3 = titolo.match(CITTA_NEL_TITOLO)?.[1] || '';
  if (c3 && !NON_CITTA.has(c3.toLocaleLowerCase('it')) && testo.split(c3).length > 1) return c3;
  return '';
}

const cifre = (t: string) => t.replace(/\D/g, '');

/**
 * Quante cifre ha il prefisso di un fisso italiano: 2 per Milano e Roma (02,
 * 06), 3 per i 28 distretti che finiscono per 0, 1, 5 o 9 (010, 051, 085…),
 * 4 per tutti gli altri (0521, 0733, 0984…). Prima erano sempre 2 o 3, e
 * «0521 000003» usciva «052 1000003» (trovato il 19/12/2026).
 */
function cifreDelPrefisso(c: string): number {
  if (/^0[26]/.test(c)) return 2;
  return /^0\d[0159]/.test(c) ? 3 : 4;
}

/** Un numero di telefono italiano credibile (9-11 cifre senza il +39), scritto pulito. */
export function telefonoPulito(v: unknown): string {
  const t = decodeURIComponent(s(v).replace(/%(?![0-9a-f]{2})/gi, '')).replace(/^tel:/i, '').trim();
  let c = cifre(t);
  if (c.startsWith('0039')) c = c.slice(4);
  else if (c.startsWith('39') && c.length >= 11) c = c.slice(2);
  if (c.length < 9 || c.length > 11 || !/^[03]/.test(c)) return '';
  const piu = /^\s*(?:\+|00)39/.test(t) ? '+39 ' : '';
  // Fisso: prefisso (02, 085, 0521…) e resto; cellulare: 3xx xxx xxxx.
  const p = cifreDelPrefisso(c);
  const corpo = c.startsWith('3')
    ? `${c.slice(0, 3)} ${c.slice(3, 6)} ${c.slice(6)}`
    : `${c.slice(0, p)} ${c.slice(p)}`;
  return piu + corpo;
}

const TELEFONO_NEL_TESTO = /(?:\+39[\s.]?)?(?:0\d{1,3}|3\d{2})[\s.\-/]?\d{2,4}[\s.\-]?\d{2,4}(?:[\s.\-]?\d{2,4})?/g;

function telefonoDalTesto(testo: string): string {
  for (const m of testo.matchAll(TELEFONO_NEL_TESTO)) {
    const prima = testo.slice(Math.max(0, (m.index ?? 0) - 24), m.index ?? 0);
    // Partita IVA, codice fiscale, CAP e numeri di iscrizione all'albo non sono telefoni.
    if (/(?:iva|p\.?\s?i\.?|c\.?\s?f\.?|fiscale|rea|albo|iscrizion[a-zA-ZÀ-ÖØ-öø-ɏ]*|n\.|cap)\s*[:.]?\s*$/iu.test(prima)) continue;
    const t = telefonoPulito(m[0]);
    if (t) return t;
  }
  return '';
}

function whatsappDalTesto(testo: string): string {
  const m = testo.match(/whats\s?app[^\d+]{0,25}((?:\+39[\s.]?)?3\d{2}[\s.\-]?\d{3}[\s.\-]?\d{3,4})/iu);
  return m ? telefonoPulito(m[1]) : '';
}

const GIORNO = String.raw`(?:luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica|lun|mar|mer|gio|ven|sab|dom)\.?(?![a-zA-ZÀ-ÖØ-öø-ɏ])`;
// Prima le ore da 20 a 24: con «[01]?\d» davanti, «20:00» si fermava a «2» e
// «8:00-20:00» finiva nei fatti dello studio come «8:00-2» (trovato il 19/12/2026).
const ORA = String.raw`(?:2[0-4]|[01]?\d)(?:[:.][0-5]\d)?`;
const FASCIA = String.raw`(?:dalle\s+(?:ore\s+)?)?${ORA}\s*(?:-|–|—|alle(?:\s+ore)?|a)\s*${ORA}`;
const ORARIO = new RegExp(
  String.raw`(?:(?:dal|da)\s+)?${GIORNO}(?:\s*(?:-|–|—|al|a|e|,)\s*${GIORNO})*\s*:?\s*(?:ore\s+)?${FASCIA}(?:\s*(?:e|,|\/|;)\s*(?:${FASCIA}))?`,
  'giu',
);

function orariDalTesto(testo: string): string {
  const visti = new Set<string>();
  const out: string[] = [];
  for (const m of testo.matchAll(ORARIO)) {
    const t = m[0].replace(/\s+/g, ' ').trim();
    const k = t.toLocaleLowerCase('it');
    if (visti.has(k)) continue;
    visti.add(k);
    out.push(t);
    if (out.length >= 3) break;
  }
  return out.join('; ');
}

const PRENOTA_ONLINE = /\bprenot[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:online|on-line|on line)\b|\bprenotazion[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:online|on-line)\b|\bmiodottore\b|\bdoctolib\b|\bbook\s+(?:now|online)\b/iu;

/**
 * Città, indirizzo, telefono, WhatsApp, orari e prenotazione online letti dal
 * sito. Prima i dati strutturati, poi i link e il testo; il modello serve
 * solo per quello che il sito non scrive in chiaro.
 */
export function contattiDalSito(d: DatiGrezziSito | null | undefined, modello: ContattiDalModello = {}): ContattiSito {
  const testo = testoDelSito(d);
  const j = datiJsonLd(d?.jsonLd);
  const daRegex = (s(d?.address).match(INDIRIZZO)?.[0] || testo.match(INDIRIZZO)?.[0] || '').replace(/[\s,]+$/, '');
  const indirizzo = j.indirizzo || daRegex || s(modello.indirizzo);
  const testoSenzaTitolo = testoDelSito({ ...d, title: '' });
  const citta = senzaProvincia(j.citta) || s(modello.citta) || cittaDalTesto(s(d?.title), indirizzo, testoSenzaTitolo);
  const telefono = telefonoPulito(d?.phone) || telefonoPulito(j.telefono) || telefonoDalTesto(testo) || telefonoPulito(modello.telefono);
  const whatsapp = telefonoPulito(d?.whatsapp) || whatsappDalTesto(testo) || telefonoPulito(modello.whatsapp);
  const email = s(d?.email).replace(/^mailto:/i, '').split('?')[0];
  return {
    citta,
    indirizzo,
    telefono,
    whatsapp,
    haWhatsapp: !!whatsapp || d?.haWhatsapp === true,
    email: /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email) ? email : '',
    orari: j.orari || orariDalTesto(testo) || s(modello.orari),
    prenotaOnline: PRENOTA_ONLINE.test(testo),
  };
}

function elenco(voci: string[]): string {
  if (voci.length <= 1) return voci[0] || '';
  return `${voci.slice(0, -1).join(', ')} o ${voci[voci.length - 1]}`;
}

/**
 * I «Fatti dello studio» con quello che il sito dichiara: indirizzo, come si
 * prenota, orari. Vuoto se il sito non dice niente di questo.
 */
export function fattiDalSito(c: ContattiSito | null | undefined): string {
  if (!c) return '';
  const righe: string[] = [];
  if (c.indirizzo) {
    const conCitta = c.citta && !c.indirizzo.toLocaleLowerCase('it').includes(c.citta.toLocaleLowerCase('it'));
    righe.push(`Indirizzo: ${c.indirizzo}${conCitta ? `, ${c.citta}` : ''}.`);
  }
  const modi: string[] = [];
  if (c.telefono) modi.push(`al telefono (${c.telefono})`);
  if (c.whatsapp) modi.push(`su WhatsApp (${c.whatsapp})`);
  else if (c.haWhatsapp) modi.push('su WhatsApp');
  if (c.prenotaOnline) modi.push('online dal sito');
  if (!modi.length && c.email) modi.push(`per email (${c.email})`);
  if (modi.length) righe.push(`Si prenota ${elenco(modi)}.`);
  if (c.orari) righe.push(`Orari: ${c.orari.replace(/[.;\s]+$/, '')}.`);
  return righe.join('\n');
}

const INIZIO_RIGA = (r: string) => r.toLocaleLowerCase('it').replace(/[:\s].*$/, '');

/**
 * I fatti già scritti più le righe nuove lette dal sito: non si cancella
 * niente di quello che il terapista ha scritto, e una riga che c'è già
 * (stesso inizio: «Indirizzo», «Si prenota», «Orari») non si ripete.
 */
export function unisciFatti(attuali: unknown, nuovi: unknown): string {
  const a = String(attuali ?? '').trim();
  const righeNuove = String(nuovi ?? '').split('\n').map((r) => r.trim()).filter(Boolean);
  if (!a) return righeNuove.join('\n');
  const basso = a.toLocaleLowerCase('it');
  const inizi = new Set(a.split('\n').map((r) => INIZIO_RIGA(r.trim())));
  const daAggiungere = righeNuove.filter((r) => !basso.includes(r.toLocaleLowerCase('it')) && !inizi.has(INIZIO_RIGA(r)));
  return daAggiungere.length ? `${a}\n${daAggiungere.join('\n')}` : a;
}

// ── Più sedi: catene e centri con più sedi ──
//
// 19/12/2026: «Mi serve che il singolo centro possa fare i post come singolo
// centro». Con il sito di una catena si prendeva la prima sede scritta:
// indirizzo, città e telefono di un altro centro finivano nel Kit e nei post.
// Qui si leggono tutte le sedi che il sito dichiara. Se sono più d'una sceglie
// chi usa l'app, e nel Kit entrano solo i dati della sua.

/** Una sede dichiarata dal sito: un indirizzo, con quello che gli sta vicino. */
export interface SedeSito {
  citta: string;
  indirizzo: string;
  telefono: string;
  orari: string;
}

const INDIRIZZI = new RegExp(INDIRIZZO.source, 'gu');
// La sede legale o amministrativa non riceve pazienti: non è una sede da scegliere.
const NON_RICEVE = /sede\s+(?:legale|amministrativa)\s*[:\-–,]?\s*$/iu;
const CITTA_PRIMA = new RegExp(String.raw`(${PAROLA_MAIUSCOLA}(?:\s+${PAROLA_MAIUSCOLA}){0,2})\s*[:\-–]\s*$`, 'u');
const MAX_SEDI = 20;

/** L'indirizzo ridotto a strada e numero, per riconoscere la stessa sede scritta in due modi. */
function chiaveSede(indirizzo: string): string {
  const strada = indirizzo.split(/\s*[,\-–]?\s*\d{5}(?!\d)/u)[0] || indirizzo;
  return strada.toLocaleLowerCase('it')
    .replace(/v\.le/g, 'viale').replace(/c\.so/g, 'corso').replace(/p\.zza/g, 'piazza')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

function sediJsonLd(jsonLd: unknown): SedeSito[] {
  const out: SedeSito[] = [];
  for (const o of oggettiJsonLd(jsonLd)) {
    const indirizzi = Array.isArray(o.address) ? o.address : [o.address];
    for (const a of indirizzi) {
      if (!a || typeof a !== 'object' || Array.isArray(a)) continue;
      const ad = a as Record<string, unknown>;
      const via = s(ad.streetAddress); const cap = s(ad.postalCode); const citta = s(ad.addressLocality);
      if (!via || !/\d/.test(via)) continue;
      out.push({
        citta: senzaProvincia(citta),
        indirizzo: [via, [cap, citta].filter(Boolean).join(' ')].filter(Boolean).join(', '),
        telefono: typeof o.telephone === 'string' ? telefonoPulito(o.telephone) : '',
        orari: orariJsonLd(o),
      });
    }
  }
  return out;
}

function sediDalTesto(testo: string): SedeSito[] {
  const trovati = [...testo.matchAll(INDIRIZZI)];
  const out: SedeSito[] = [];
  for (let i = 0; i < trovati.length && out.length < MAX_SEDI * 4; i++) {
    const inizio = trovati[i].index ?? 0;
    const prima = testo.slice(Math.max(0, inizio - 60), inizio);
    if (NON_RICEVE.test(prima)) continue;
    const indirizzo = trovati[i][0].replace(/[\s,]+$/, '');
    const fine = inizio + trovati[i][0].length;
    // Telefono e orari di una sede stanno fra il suo indirizzo e quello dopo.
    const dopo = testo.slice(fine, Math.min(trovati[i + 1]?.index ?? testo.length, fine + 240));
    const vicino = dopo.slice(0, 60);
    const citta = senzaProvincia(indirizzo.match(CAP_CITTA)?.[1] || '')
      || senzaProvincia(vicino.match(CAP_CITTA)?.[1] || vicino.match(CITTA_PROVINCIA)?.[1] || '')
      || (prima.match(CITTA_PRIMA)?.[1] || '');
    out.push({
      citta: NON_CITTA.has(citta.toLocaleLowerCase('it')) ? '' : citta,
      indirizzo,
      telefono: telefonoDalTesto(dopo),
      orari: orariDalTesto(dopo),
    });
  }
  return out;
}

/**
 * Le sedi che il sito dichiara, una per indirizzo diverso (la stessa sede
 * ripetuta in testata, piè di pagina e pagine dei servizi conta una volta).
 * Con una sede sola, o nessuna, non c'è niente da scegliere.
 */
export function sediDelSito(d: DatiGrezziSito | null | undefined): SedeSito[] {
  if (!d) return [];
  const viste = new Map<string, SedeSito>();
  for (const sede of [...sediJsonLd(d.jsonLd), ...sediDalTesto(`${s(d.address)}\n${testoDelSito(d)}`)]) {
    const k = chiaveSede(sede.indirizzo);
    if (!k) continue;
    const gia = viste.get(k);
    if (!gia) { if (viste.size < MAX_SEDI) viste.set(k, { ...sede }); continue; }
    if (!gia.citta) gia.citta = sede.citta;
    if (!gia.telefono) gia.telefono = sede.telefono;
    if (!gia.orari) gia.orari = sede.orari;
    if (!/\d{5}/.test(gia.indirizzo) && /\d{5}/.test(sede.indirizzo)) gia.indirizzo = sede.indirizzo;
  }
  return [...viste.values()];
}

const parolePiane = (v: unknown): string => s(v).toLocaleLowerCase('it').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * La sede che si può proporre senza chiedere: quella della città già scritta
 * nel Kit, o l'unica nominata nel titolo della pagina o nel suo indirizzo
 * (la pagina «…/sedi/parma» di una catena). Con più sedi nella stessa città, o
 * più città nominate insieme, non si propone niente: sceglie la persona.
 */
export function sedeIndicata(sedi: SedeSito[], dove: { citta?: unknown; titolo?: unknown; url?: unknown }): number | null {
  if (!Array.isArray(sedi) || sedi.length < 2) return null;
  const citta = sedi.map((x) => parolePiane(x.citta));
  const unica = (vale: (c: string) => boolean): number | null => {
    const trovate = citta.map((c, i) => (c && vale(c) ? i : -1)).filter((i) => i >= 0);
    return trovate.length === 1 ? trovate[0] : null;
  };
  const delKit = parolePiane(dove.citta);
  if (delKit) {
    const i = unica((c) => c === delKit);
    if (i != null) return i;
    // Il Kit ha già una città che non è fra le sedi lette: non si indovina.
    if (!citta.includes(delKit)) return null;
  }
  for (const testo of [parolePiane(dove.titolo), parolePiane(s(dove.url).replace(/^https?:\/\//i, ''))]) {
    if (!testo) continue;
    const i = unica((c) => ` ${testo} `.includes(` ${c} `));
    if (i != null) return i;
  }
  return null;
}

/**
 * I contatti per la sede scelta. Senza scelta (`indice` null) città e
 * indirizzo restano vuoti: meglio un Kit senza indirizzo che con quello di un
 * altro centro. Il telefono e gli orari generali del sito valgono solo se non
 * sono quelli di un'altra sede.
 */
export function contattiPerSede(c: ContattiSito, sedi: SedeSito[], indice: number | null): ContattiSito {
  if (!Array.isArray(sedi) || sedi.length < 2) return c;
  const sede = indice != null && indice >= 0 ? sedi[indice] : undefined;
  const altre = sedi.filter((x) => x !== sede);
  const diUnAltra = (numero: string) => !!numero && altre.some((x) => x.telefono === numero);
  return {
    ...c,
    citta: sede?.citta || '',
    indirizzo: sede?.indirizzo || '',
    telefono: sede?.telefono || (diUnAltra(c.telefono) ? '' : c.telefono),
    whatsapp: diUnAltra(c.whatsapp) ? '' : c.whatsapp,
    orari: sede?.orari || (altre.some((x) => x.orari) ? '' : c.orari),
  };
}

/** «Parma · Corso Prova 7, 43121 Parma»: la sede come si legge nell'elenco da scegliere. */
export function nomeSede(sede: SedeSito): string {
  const basso = sede.indirizzo.toLocaleLowerCase('it');
  return sede.citta && !basso.startsWith(sede.citta.toLocaleLowerCase('it')) ? `${sede.citta} · ${sede.indirizzo}` : sede.indirizzo;
}

/**
 * I «Fatti dello studio» del modulo quando si cambia sede: escono le righe
 * scritte per la sede di prima, entrano quelle della nuova. Le righe scritte
 * a mano restano dove sono.
 */
export function fattiCambiandoSede(attuali: unknown, prima: unknown, dopo: unknown): string {
  const righe = (v: unknown) => String(v ?? '').split('\n').map((r) => r.trim()).filter(Boolean);
  const vecchie = new Set(righe(prima));
  const tenute = righe(attuali).filter((r) => !vecchie.has(r));
  const nuove = righe(dopo).filter((r) => !tenute.includes(r));
  return [...nuove, ...tenute].join('\n');
}

/**
 * I «Fatti dello studio» già nel Kit senza le righe che portano l'indirizzo o
 * il telefono di un'altra sede (il Kit fatto prima, quando si prendeva la
 * prima sede del sito). `tolte` dice quali righe escono.
 */
export function fattiSenzaAltreSedi(attuali: unknown, sedi: SedeSito[], indice: number | null): { testo: string; tolte: string[] } {
  const righe = String(attuali ?? '').split('\n').map((r) => r.trim()).filter(Boolean);
  const sede = indice != null && indice >= 0 ? sedi[indice] : undefined;
  if (!sede || sedi.length < 2) return { testo: righe.join('\n'), tolte: [] };
  const sua = chiaveSede(sede.indirizzo);
  const altre = sedi.filter((x) => x !== sede);
  const tolte: string[] = [];
  const tenute = righe.filter((r) => {
    const piana = chiaveSede(r);
    const numeri = cifre(r);
    const diAltra = altre.some((x) => {
      const k = chiaveSede(x.indirizzo);
      const tel = cifre(x.telefono);
      return (k.length >= 6 && k !== sua && piana.includes(k)) || (tel.length >= 9 && tel !== cifre(sede.telefono) && numeri.includes(tel));
    });
    if (diAltra) tolte.push(r);
    return !diAltra;
  });
  return { testo: tenute.join('\n'), tolte };
}

// ── Persona di scrittura: come parla il sito ──

const SEGNI_NOI = /\b(?:siamo|abbiamo|offriamo|proponiamo|lavoriamo|accogliamo|seguiamo|crediamo|aiutiamo|trattiamo|utilizziamo|usiamo|riceviamo|ci\s+occupiamo|ci\s+prendiamo|contattaci|chiamaci|scrivici|prenota\s+con\s+noi|vieni\s+a\s+trovarci|il\s+nostro|la\s+nostra|i\s+nostri|le\s+nostre|nostro\s+team|il\s+team|l['’]\s?[ée]quipe|la\s+squadra)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu;
const SEGNI_IO = /\b(?:mi\s+chiamo|mi\s+occupo|mi\s+sono\s+(?:laureat|format|specializzat)[a-zA-ZÀ-ÖØ-öø-ɏ]*|ho\s+conseguito|sono\s+(?:il|la|un|una)\s+(?:dott|dr|fisioterapist|osteopat|nutrizionist|psicolog|logoped|biolog|chinesiolog|dietist|podolog|personal\s+trainer)[a-zA-ZÀ-ÖØ-öø-ɏ]*|lavoro\s+(?:come|da)|accolgo|contattami|chiamami|scrivimi|prenota\s+con\s+me|vieni\s+a\s+trovarmi|il\s+mio\s+(?:studio|lavoro|metodo|approccio|percorso)|la\s+mia\s+(?:esperienza|formazione|passione)|i\s+miei\s+pazienti)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu;
const PROFESSIONISTA = /\b(?:Dott\.?(?:ssa)?|Dr\.?(?:ssa)?|D\.O\.)\s+([A-ZÀ-Ý][a-zA-ZÀ-ÖØ-öø-ɏ'’]+(?:\s+[A-ZÀ-Ý][a-zA-ZÀ-ÖØ-öø-ɏ'’]+)?)/gu;

// Parole con cui un sito si presenta come centro con più persone (revisione 16).
const SEGNI_CENTRO = /(?:poliambulatori[a-zA-ZÀ-ÖØ-öø-ɏ]*|centr[oi]\s+medic[a-zA-ZÀ-ÖØ-öø-ɏ]*|centr[oi]\s+polispecialistic[a-zA-ZÀ-ÖØ-öø-ɏ]*|polispecialistic[a-zA-ZÀ-ÖØ-öø-ɏ]*|multidisciplinar[a-zA-ZÀ-ÖØ-öø-ɏ]*|[ée]quipe|il\s+nostro\s+(?:team|staff)|i\s+nostri\s+(?:specialisti|medici|professionisti))(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu;

export interface PersonaDalSito {
  /** Null quando il sito non lo dice chiaro: si lascia la scelta all'analisi. */
  persona: 'io' | 'noi' | null;
  /** Le parole del sito che l'hanno decisa, da mostrare accanto alla proposta. */
  indizi: string[];
  professionisti: number;
}

function segni(testo: string, re: RegExp): string[] {
  return [...testo.matchAll(re)].map((m) => m[0].replace(/\s+/g, ' ').toLocaleLowerCase('it'));
}

/**
 * Se il sito parla al singolare («mi occupo», «il mio studio») o al plurale
 * («siamo», «i nostri professionisti»), e quanti professionisti nomina.
 * Più professionisti con nome e un sito al plurale: «noi».
 */
export function personaDalTesto(testo: unknown): PersonaDalSito {
  const t = String(testo ?? '');
  const noi = segni(t, SEGNI_NOI);
  const io = segni(t, SEGNI_IO);
  const nomi = new Set([...t.matchAll(PROFESSIONISTA)].map((m) => m[1].toLocaleLowerCase('it')));
  const professionisti = nomi.size;
  const primi = (l: string[]) => [...new Set(l)].slice(0, 3);
  if ((professionisti >= 2 && noi.length >= io.length && noi.length > 0) || (noi.length >= 3 && noi.length >= 2 * io.length)) {
    const indizi = primi(noi);
    if (professionisti >= 2) indizi.push(`${professionisti} professionisti con nome`);
    return { persona: 'noi', indizi, professionisti };
  }
  if (io.length >= 2 && io.length >= 2 * noi.length && professionisti <= 1) return { persona: 'io', indizi: primi(io), professionisti };
  // Revisione 16 (note v9): «"io" o "noi" si sceglie a mano», perché con un
  // sito poco chiaro non si proponeva niente. Ora si propone anche con meno
  // indizi, purché vadano tutti dalla stessa parte: un sito da centro o con
  // più professionisti con nome è «noi»; un solo professionista che parla di
  // sé è «io». Se gli indizi si contraddicono resta la scelta a mano.
  const centro = segni(t, SEGNI_CENTRO);
  if (io.length === 0 && (noi.length > 0 || professionisti >= 2 || centro.length > 0)) {
    const indizi = primi([...noi, ...centro]);
    if (professionisti >= 2) indizi.push(`${professionisti} professionisti con nome`);
    return { persona: 'noi', indizi, professionisti };
  }
  if (io.length > 0 && noi.length === 0 && centro.length === 0 && professionisti <= 1) return { persona: 'io', indizi: primi(io), professionisti };
  return { persona: null, indizi: [], professionisti };
}

// Le CTA al plurale per la persona «Noi» (il contrario di alSingolare del semaforo).
const SINGOLARE_PLURALE: [RegExp, string][] = [
  [/\b([Cc])hiamami\b/g, '$1hiamaci'],
  [/\b([Cc])ontattami\b/g, '$1ontattaci'],
  [/\b([Ss])crivimi\b/g, '$1crivici'],
  [/\b([Vv])ieni\s+a\s+trovarmi\b/g, '$1ieni a trovarci'],
  [/\b([Pp])renota\s+con\s+me\b/g, '$1renota con noi'],
  [/\b([Ss])eguimi\b/g, '$1eguici'],
  [/\b([Nn])el\s+mio\b/g, '$1el nostro'],
  [/\b([Nn])ella\s+mia\b/g, '$1ella nostra'],
  [/\b([Ii])l\s+mio\b/g, '$1l nostro'],
  [/\b([Ll])a\s+mia\b/g, '$1a nostra'],
  [/\b([Ii])\s+miei\b/g, '$1 nostri'],
  [/\b([Ll])e\s+mie\b/g, '$1e nostre'],
  [/\b([Dd])a\s+me\b/g, '$1a noi'],
  [/\b([Cc])on\s+me\b/g, '$1on noi'],
  [/\b([Ll])asciami\b/g, '$1asciaci'],
  [/\b([Rr])accontami\b/g, '$1accontaci'],
  [/\b([Dd])immi\b/g, '$1icci'],
  [/\b([Ff])ammi\s+sapere\b/g, '$1acci sapere'],
];

/** Una CTA scritta al singolare, riscritta al plurale (persona «Noi»). Uguale se non c'è niente da cambiare. */
export function alPlurale(testo: unknown): string {
  let t = String(testo ?? '');
  for (const [re, sost] of SINGOLARE_PLURALE) t = t.replace(re, sost);
  return t;
}

// ── Lettura del sito oltre la home (scrape-website) ──
//
// «Legge solo la home: dei servizi del poliambulatorio ne è rimasto uno solo,
// medico.» Qui, sull'HTML già scaricato: i link della stessa sede con il loro
// testo, le pagine dei servizi da leggere, il numero WhatsApp e il testo di
// testata e piè di pagina (dove stanno indirizzo, telefono e orari).

export interface LinkSito {
  url: string;
  testo: string;
}

const NON_PAGINA = /\.(?:jpe?g|png|gif|webp|svg|ico|pdf|zip|mp4|mp3|docx?|xlsx?|pptx?|css|js|xml|json)$/i;

function dominio(u: string): string {
  try { return new URL(u).hostname.replace(/^www\./i, '').toLowerCase(); } catch { return ''; }
}

function testoSemplice(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#0?39;|&apos;|&rsquo;/gi, '’')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** I link verso pagine dello stesso sito, col loro testo, nell'ordine in cui compaiono (senza doppioni). */
export function linkDelSito(html: string, base: string): LinkSito[] {
  const casa = dominio(base);
  if (!casa) return [];
  const visti = new Set<string>();
  const out: LinkSito[] = [];
  for (const m of String(html || '').matchAll(/<a\b[^>]*?href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let u: URL;
    try { u = new URL(m[1].trim(), base); } catch { continue; }
    if (!/^https?:$/.test(u.protocol) || dominio(u.href) !== casa || NON_PAGINA.test(u.pathname)) continue;
    u.hash = '';
    u.search = '';
    const chiave = u.href.replace(/\/+$/, '').toLowerCase();
    if (visti.has(chiave)) continue;
    visti.add(chiave);
    out.push({ url: u.href, testo: testoSemplice(m[2]).slice(0, 80) });
  }
  return out;
}

const PAGINA_SERVIZI = /servizi|trattament|prestazion|specialist|specialit|ambulator|visit[ae]|terapi|aree|branch|cosa-facciamo|di-cosa-ci-occupiamo|cure\b|riabilitazion|fisioterapi|osteopati|nutrizion|medicin|diagnost|esami|percorsi|discipline/i;
const PAGINA_CONTATTI = /contatt|dove-siamo|dove-trovarci|orari|prenota|chi-siamo|team|equipe|staff|professionisti|medici/i;
const PAGINA_DA_SALTARE = /privacy|cookie|login|account|carrello|cart|checkout|wp-admin|wp-login|feed|\/tag\/|\/category\/|\/author\/|\/page\/\d|blog|news|articol|lavora-con-noi|careers|termini|condizioni|note-legali|\/en\/|\/de\/|\/fr\//i;

/**
 * Le pagine da leggere oltre alla home: prima quelle dei servizi (l'elenco
 * prima delle singole), poi una pagina dei contatti o del team. Mai la home,
 * mai pagine di privacy, blog o account.
 */
export function pagineDaLeggere(link: LinkSito[], base: string, massimo = 4): string[] {
  const home = (() => { try { return new URL(base).href.replace(/\/+$/, '').toLowerCase(); } catch { return ''; } })();
  const candidati = (Array.isArray(link) ? link : []).filter((l) => {
    const k = l.url.replace(/\/+$/, '').toLowerCase();
    let percorso = '';
    try { percorso = new URL(l.url).pathname; } catch { return false; }
    return k !== home && percorso.replace(/\/+$/, '') !== '' && !PAGINA_DA_SALTARE.test(percorso);
  });
  const profondita = (u: string) => { try { return new URL(u).pathname.split('/').filter(Boolean).length; } catch { return 9; } };
  const servizi = candidati
    .filter((l) => PAGINA_SERVIZI.test(l.url) || PAGINA_SERVIZI.test(l.testo))
    .map((l, i) => ({ l, i }))
    .sort((a, b) => profondita(a.l.url) - profondita(b.l.url) || a.i - b.i)
    .map((x) => x.l.url);
  const contatti = candidati.filter((l) => !servizi.includes(l.url) && (PAGINA_CONTATTI.test(l.url) || PAGINA_CONTATTI.test(l.testo))).map((l) => l.url);
  const scelte = servizi.slice(0, Math.max(1, massimo - (contatti.length ? 1 : 0)));
  if (contatti.length && scelte.length < massimo) scelte.push(contatti[0]);
  return scelte.slice(0, massimo);
}

/** Il numero dei link WhatsApp del sito (wa.me, api.whatsapp.com), e se un link a WhatsApp c'è. */
export function whatsappDalHtml(html: string): { numero: string; presente: boolean } {
  const h = String(html || '');
  const m = h.match(/(?:wa\.me\/|api\.whatsapp\.com\/send\/?\?(?:[^"'\s]*?&(?:amp;)?)?phone=|whatsapp:\/\/send\?phone=)\+?(\d{8,15})/i);
  return { numero: m ? m[1] : '', presente: !!m || /href\s*=\s*["'][^"']*whatsapp/i.test(h) };
}

/** Il testo di testata e piè di pagina (lì stanno di solito indirizzo, telefono e orari). */
export function testoTestataPiede(html: string, massimo = 1500): string {
  const pezzi: string[] = [];
  for (const m of String(html || '').matchAll(/<(header|footer)\b[^>]*>([\s\S]*?)<\/\1>/gi)) pezzi.push(testoSemplice(m[2]));
  return pezzi.filter(Boolean).join(' | ').slice(0, massimo);
}

/** Le voci del menu: i testi dei link, corti e senza doppioni. */
export function vociDelMenu(link: LinkSito[], massimo = 40): string[] {
  const viste = new Set<string>();
  const out: string[] = [];
  for (const l of Array.isArray(link) ? link : []) {
    const t = l.testo.trim();
    const k = t.toLocaleLowerCase('it');
    if (t.length < 3 || t.length > 60 || viste.has(k) || /^(?:home|menu|leggi|scopri|vai|clicca|privacy|cookie)/i.test(t)) continue;
    viste.add(k);
    out.push(t);
    if (out.length >= massimo) break;
  }
  return out;
}
