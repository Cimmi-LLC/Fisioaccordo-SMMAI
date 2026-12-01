// Post e caroselli: regole pure decise in codice, non lasciate al modello.
//
// Note revisione v4 del reparto social (27/11/2026), sezione «Post e
// caroselli»: avviso di servizio trasformato in vendita, «Commenta SPALLA» su
// un carosello sul collo, due inviti nella slide finale, persona «Io» con le
// CTA al plurale, foto della gamba su un carosello sul collo, tempi
// dichiarati «~10s a post» quando il testo di 4 post ne chiede 60-127.
//
// File PURO, specchiato byte per byte in
// supabase/functions/_shared/brand/postCaroselli.ts (vedi mirrorSync.test).

import { alSingolare, type ContenutoPrecedente } from './semaforo.ts';

function senzaAccenti(s: string): string {
  return String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it');
}

function paroleDi(s: string): string[] {
  return senzaAccenti(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

// ── Avviso di servizio ──────────────────────────────────────────────

const AVVISO = /\b(?:(?:studio|ambulatorio|centro|siamo|saremo|sarà|resta|restiamo|rimane|rimaniamo|rimarrà|rimarremo)\s+(?:\p{L}+\s+){0,2}chius[oi]|chiusura\s+(?:dello|del|per|natalizia|estiva|invernale|straordinaria)|ferie|festivit\p{L}*|vacanz\p{L}*\s+(?:dello|di)\s+studio|riapr\p{L}*|riapertura|nuov[oi]\s+orari?|orari\s+(?:di|delle|del|per)|cambi[oa]\s+(?:di\s+)?orari|ci\s+trasferiamo|mi\s+trasferisco|trasferiment\p{L}*|nuova\s+sede|cambio\s+(?:di\s+)?sede|trasloc\p{L}*|avviso|comunicazione\s+(?:importante|ai\s+pazienti)|come\s+prenotare|prenotazioni\s+(?:per|di|da)|agenda\s+(?:di|per)\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)|siamo\s+aperti|resta(?:no)?\s+apert)/iu;
const DATE = /\b(?:dal|al|fino\s+al)\s+\d{1,2}\b|\b\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b/iu;

/**
 * Il tema chiesto è un avviso di servizio (chiusura, ferie, orari, sede,
 * come prenotare), non un contenuto da far girare: «Lo studio resta chiuso
 * dal 24 dicembre al 6 gennaio: come prenotare per gennaio».
 */
export function eAvvisoDiServizio(tema: string): boolean {
  const t = String(tema || '');
  if (AVVISO.test(t)) return true;
  // Due date in una richiesta breve («dal 10 al 20 agosto»): quasi sempre un avviso.
  return DATE.test(t) && /\b(?:studio|ambulatorio|centro|prenot\p{L}*|apert\p{L}*)\b/iu.test(t);
}

/** Blocco per il prompt quando il tema è un avviso di servizio. */
export function regolaAvvisoServizio(): string {
  return `=== QUESTO È UN AVVISO DI SERVIZIO, NON UN POST DI CONTENUTO ===
Chi pubblica deve informare i suoi pazienti. Scrivi solo:
1. cosa succede, con le date ESATTE come sono scritte nella richiesta (giorni e mesi uguali, l'anno solo se è quello giusto);
2. cosa cambia per chi legge (visite, sedute, prenotazioni);
3. come contattare lo studio o prenotare, con le azioni approvate dal brand e i fatti dello studio.
- Rispondi a tutte le domande della richiesta (es. «come prenotare»).
- Niente contrarian take, niente consigli di salute, niente vendita.
- Niente urgenza o scarsità che il brand non ha scritto («non farti trovare impreparato», «posti limitati», «agenda già piena», «affrettati»).
- Niente fatti sull'agenda (posti liberi, liste d'attesa, giorni già pieni) che non stanno nei fatti dello studio.
- Tono sereno e cortese, frasi brevi. Nel brief scrivi "formato": "avviso".`;
}

// ── Parola chiave della CTA ─────────────────────────────────────────

/** Parti del corpo e temi frequenti, con le varianti che portano alla stessa parola. */
const TEMI: Array<[RegExp, string]> = [
  [/^(?:collo|colli|cervical\p{L}*|cervicalgi\p{L}*)$/u, 'COLLO'],
  [/^(?:vertigin\p{L}*|capogir\p{L}*|sbandament\p{L}*)$/u, 'VERTIGINI'],
  [/^(?:schiena|lombar\p{L}*|lombalgi\p{L}*|dorsal\p{L}*|dorso)$/u, 'SCHIENA'],
  [/^(?:sciatic\p{L}*|sciatalgi\p{L}*)$/u, 'SCIATICA'],
  [/^(?:spall\p{L}*|cuffia)$/u, 'SPALLA'],
  [/^(?:ginocch\p{L}*|menisc\p{L}*|rotule\p{L}*|crociat\p{L}*)$/u, 'GINOCCHIO'],
  [/^(?:anca|bacino|coxartros\p{L}*)$/u, 'ANCA'],
  [/^(?:cavigli\p{L}*|distorsion\p{L}*)$/u, 'CAVIGLIA'],
  [/^(?:piede|piedi|plantar\p{L}*|tallon\p{L}*|alluce)$/u, 'PIEDE'],
  [/^(?:polso|polsi|tunnel)$/u, 'POLSO'],
  [/^(?:gomit\p{L}*|epicondil\p{L}*)$/u, 'GOMITO'],
  [/^(?:mano|mani|dita)$/u, 'MANO'],
  [/^(?:testa|emicrani\p{L}*|cefale\p{L}*)$/u, 'TESTA'],
  [/^(?:mandibol\p{L}*|bruxism\p{L}*|atm)$/u, 'MANDIBOLA'],
  [/^(?:tendin\p{L}*|tendinit\p{L}*|tendinopat\p{L}*)$/u, 'TENDINE'],
  [/^(?:postur\p{L}*)$/u, 'POSTURA'],
  [/^(?:gravidanz\p{L}*)$/u, 'GRAVIDANZA'],
  [/^(?:pavimento)$/u, 'PAVIMENTO'],
  [/^(?:dieta|alimentazion\p{L}*)$/u, 'DIETA'],
  [/^(?:sonno|insonni\p{L}*)$/u, 'SONNO'],
  [/^(?:intestin\p{L}*|gonfiore|digestion\p{L}*)$/u, 'INTESTINO'],
];

const PAROLE_VUOTE = new Set([
  'perche', 'quanti', 'quante', 'quanto', 'quando', 'quale', 'quali', 'come', 'cosa', 'dove', 'sempre', 'anche',
  'ancora', 'molto', 'tutti', 'tutte', 'tutto', 'questo', 'questa', 'questi', 'queste', 'prima', 'dopo', 'senza',
  'della', 'delle', 'degli', 'nella', 'nelle', 'nostro', 'nostra', 'essere', 'fare', 'sono', 'hanno', 'puoi',
  'devi', 'ogni', 'oppure', 'pero', 'percio', 'serve', 'servono', 'vero', 'falso', 'errore', 'errori', 'cose',
  'motivi', 'segnali', 'modo', 'modi', 'davvero', 'proprio', 'solo', 'dolore', 'dolori', 'male', 'hook',
  'studio', 'pazienti', 'paziente', 'persone', 'giorni', 'giorno', 'tempo', 'volte', 'mesi', 'anni', 'stai',
  'fai', 'fanno', 'tuoi', 'tue', 'tuo', 'tua', 'loro', 'quella', 'quello', 'quelli', 'altri', 'altre', 'altro',
  'mentre', 'invece', 'quindi', 'allora', 'mal', 'peggiore', 'migliore', 'meglio', 'peggio', 'bisogna',
]);

/** La parola del tema in maiuscolo per «Commenta PAROLA»: «collo e vertigini» → «COLLO». */
function temaDi(parola: string): string | null {
  for (const [re, tema] of TEMI) if (re.test(parola)) return tema;
  return null;
}

/**
 * Parola chiave della CTA, ricavata dal tema chiesto e poi dal titolo: prima
 * una parte del corpo o un tema noto, altrimenti la parola piena più lunga.
 * Il primo testo comanda: il tema chiesto dallo studio vince sul titolo.
 */
export function parolaChiave(...testi: Array<string | null | undefined>): string {
  for (const t of testi) {
    for (const w of paroleDi(String(t || ''))) {
      const tema = temaDi(w);
      if (tema) return tema;
    }
  }
  for (const t of testi) {
    // Niente verbi all'infinito («scegliere»): la parola deve dire il tema.
    const piene = paroleDi(String(t || '')).filter((w) => w.length >= 5 && !PAROLE_VUOTE.has(w) && !/\d/.test(w) && !/(?:are|ere|ire)$/.test(w));
    if (piene.length > 0) {
      const lunga = piene.reduce((a, b) => (b.length >= a.length ? b : a));
      return lunga.slice(0, 14).toLocaleUpperCase('it');
    }
  }
  return 'INFO';
}

// Parole che non diventano mai la parola della CTA. Prova dal vivo del
// 01/12/2026: il tema «Offerta Black Friday: prima visita gratis e -30% sul
// pacchetto da 10 sedute» dava un post informativo giusto ma chiuso con
// «Commenta PACCHETTO», che il semaforo poi segnava come promozione.
// Fuori anche giorni, mesi e parole della scadenza: senza «pacchetto» la
// parola più lunga di quel tema era «domenica».
const PAROLE_PROMOZIONE = /^(?:offert\p{L}*|scont\p{L}*|gratis|gratuit\p{L}*|omaggi\p{L}*|regal\p{L}*|promo\p{L}*|pacchett\p{L}*|prezz\p{L}*|black|friday|cyber|monday|saldi|coupon|codice|imperdibil\p{L}*|scadenz\p{L}*|esclusiv\p{L}*|sedut[ae]|valid[oaie]|ultim\p{L}*|posti|limitat\p{L}*|stasera|domani|oggi|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)$/u;

/**
 * Come parolaChiave, senza le parole delle promozioni e quelle che il brand
 * ha fra le cose da non dire (con «postura» vietata, niente «Commenta
 * POSTURA»). Se resta solo una parola vietata, «INFO».
 */
export function parolaChiaveSicura(testi: Array<string | null | undefined>, vietate: unknown = []): string {
  const frasiVietate = (Array.isArray(vietate) ? vietate : [])
    .map((v) => paroleDi(String(v ?? '')).join(' '))
    .filter(Boolean);
  const pulisci = (t: string | null | undefined): string => {
    let s = ` ${paroleDi(String(t || '')).join(' ')} `;
    for (const f of frasiVietate) s = s.split(` ${f} `).join(' ');
    return s.split(' ').filter((w) => w && !PAROLE_PROMOZIONE.test(w)).join(' ');
  };
  const parola = parolaChiave(...testi.map(pulisci));
  return frasiVietate.includes(senzaAccenti(parola)) ? 'INFO' : parola;
}

/** La parola della CTA c'entra col tema? «SPALLA» su un carosello sul collo no. */
export function parolaSulTema(parola: string, ...testi: Array<string | null | undefined>): boolean {
  const p = senzaAccenti(parola);
  if (!p) return false;
  for (const t of testi) {
    for (const w of paroleDi(String(t || ''))) {
      if (w === p || temaDi(w) === p.toLocaleUpperCase('it') || (p.length >= 5 && w.startsWith(p.slice(0, 5)))) return true;
    }
  }
  return false;
}

// ── Una sola CTA ────────────────────────────────────────────────────

const INVITO = /\b(?:chiama(?:ci|mi)?|telefona(?:ci|mi)?|prenota(?:ci|re)?|scrivi(?:ci|mi)?|contatta(?:ci|mi)?|commenta|vieni\s+a\s+trovar(?:ci|mi)|clicca|link\s+in\s+bio|mandaci|mandami|manda\s+un|seguici|seguimi|salva\s+(?:il|questo)\s+post|condividi)\b/iu;

function frasiDi(t: string): string[] {
  return (String(t || '').match(/[^.!?\n]+[.!?]*\n?/gu) || []);
}

/** Toglie dal testo le frasi con un invito all'azione (restano le altre, nell'ordine). */
export function senzaInviti(testo: string): string {
  return frasiDi(testo).filter((f) => !INVITO.test(f)).join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export type CtaDecisa = {
  /** Il testo del pulsante della slide finale («Commenta COLLO»). */
  bottone: string;
  /** La frase per la caption («Commenta COLLO e ti rispondiamo sul tuo caso.»). */
  frase: string;
};

/**
 * La CTA di un contenuto, decisa in codice e uguale con 1 o 4 post: la parola
 * chiave del tema; per un avviso di servizio, come contattare lo studio (la
 * prima azione del Kit).
 */
export function ctaDecisa(o: { parola: string; persona: 'io' | 'noi'; avviso: boolean; ctaKit: string[] }): CtaDecisa {
  if (o.avviso) {
    const kit = (o.ctaKit || []).map((c) => String(c || '').trim()).find((c) => c.length > 0 && c.length <= 60);
    const base = kit || (o.persona === 'io' ? 'Scrivimi in direct per prenotare' : 'Scrivici in direct per prenotare');
    const bottone = o.persona === 'io' ? alSingolare(base) : base;
    return { bottone, frase: /[.!?]$/.test(bottone) ? bottone : bottone + '.' };
  }
  const bottone = `Commenta ${o.parola}`;
  return { bottone, frase: `${bottone} e ${o.persona === 'io' ? 'ti rispondo' : 'ti rispondiamo'} sul tuo caso.` };
}

type SlideCopia = Record<string, unknown> & { tipo?: unknown; testo_cta?: unknown; bottone_cta?: unknown };
export type CopiaConCta = { slides?: SlideCopia[]; caption_instagram?: unknown; cta_finale?: unknown };

/**
 * Una sola CTA per contenuto (note revisione v4: slide finale con «Chiamaci…»
 * e «Commenta…» insieme). Il pulsante della slide finale e la caption portano
 * la CTA decisa; le altre frasi d'invito si tolgono. In un avviso di servizio
 * (`togliInviti` false) le frasi su come prenotare restano: sono l'avviso.
 * Restituisce una copia.
 */
export function unaSolaCta<T extends CopiaConCta>(c: T, cta: CtaDecisa, togliInviti = true): T {
  const slides = Array.isArray(c.slides) ? c.slides.map((s) => ({ ...s })) : [];
  if (slides.length > 1) {
    const ultima = slides[slides.length - 1];
    ultima.bottone_cta = cta.bottone;
    const testo = typeof ultima.testo_cta === 'string' ? ultima.testo_cta : '';
    ultima.testo_cta = togliInviti ? senzaInviti(testo) : testo;
  }
  let caption = typeof c.caption_instagram === 'string' ? c.caption_instagram : '';
  if (caption) {
    if (togliInviti) {
      const paragrafi = caption.split(/\n{2,}/);
      const puliti = paragrafi.map((p, i) => (i === 0 ? p : senzaInviti(p))).filter((p) => p.trim());
      caption = [...puliti, cta.frase].join('\n\n');
    } else if (!senzaAccenti(caption).includes(senzaAccenti(cta.bottone))) {
      caption = `${caption.trim()}\n\n${cta.frase}`;
    }
  }
  return { ...c, slides, caption_instagram: caption, cta_finale: cta.bottone };
}

// ── Persona «Io» ────────────────────────────────────────────────────

const PLURALE_IO = /\b(?:noi|nostr[oaie]|chiamaci|contattaci|scrivici|seguici|lasciaci|raccontaci|dicci|vieni\s+a\s+trovarci|prenota\s+con\s+noi|da\s+noi|con\s+noi|(?:utilizz|us|facc|lavor|tratt|valut|segu|offr|propon|ricev|aiut|spieg|accogl|visit|consigl|cur|insegn|guid|prepar|pens|cred|chied|conosc|sappi|vogl|poss|dobb)iamo|abbiamo|siamo)\b/giu;

/** Frasi scritte al plurale in un testo che deve parlare in prima persona singolare. */
export function pluraleConIo(testo: string): string[] {
  const t = String(testo || '');
  const out = new Set<string>();
  for (const f of frasiDi(t)) {
    PLURALE_IO.lastIndex = 0;
    if (PLURALE_IO.test(f)) out.add(f.replace(/\s+/g, ' ').trim());
  }
  return [...out];
}

/** Le CTA del Kit nella persona scelta: con «io», al singolare. */
export function ctaPerPersona(lista: unknown, persona: 'io' | 'noi'): string[] {
  const voci = (Array.isArray(lista) ? lista : []).map((v) => String(v ?? '').trim()).filter(Boolean);
  return persona === 'io' ? voci.map(alSingolare) : voci;
}

/** Riga del prompt contro le affermazioni assolute sul corpo. */
export const REGOLA_AFFERMAZIONI = `=== AFFERMAZIONI SUL CORPO DI CHI LEGGE ===
- Mai sentenze assolute su chi legge («Non hai i muscoli corti, hai i muscoli deboli», «il tuo problema è X»): non l'hai visitato. Dillo come possibilità frequente: «spesso», «in molti casi», «può succedere che».
- La contrarian take resta forte, ma vale per tanti, non per tutti: lascia sempre spazio alla visita.`;

// ── Ultimi contenuti del brand ──────────────────────────────────────

type RigaStoria = { title?: unknown; topic?: unknown; created_at?: unknown; preview?: unknown; metadata?: unknown; generation_type?: unknown };
type RigaStorie = { created_at?: unknown; source_meta?: unknown; stories?: unknown; source_type?: unknown };

function testo(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function quandoDi(v: unknown): string {
  const d = new Date(String(v || ''));
  return Number.isFinite(d.getTime()) ? `${d.getDate()}/${d.getMonth() + 1}` : '';
}

/**
 * Ultimi contenuti del brand per `regolaUltimiContenuti` e `giaDetto`: post e
 * caroselli dallo storico delle generazioni, storie dai loro lotti. I più
 * recenti per primi.
 */
export function ultimiContenuti(storico: RigaStoria[], storie: RigaStorie[] = [], massimo = 12): ContenutoPrecedente[] {
  const voci: Array<ContenutoPrecedente & { t: number }> = [];
  for (const r of Array.isArray(storico) ? storico : []) {
    const p = (r.preview && typeof r.preview === 'object' ? r.preview : {}) as Record<string, unknown>;
    const m = (r.metadata && typeof r.metadata === 'object' ? r.metadata : {}) as Record<string, unknown>;
    const brief = (m.brief && typeof m.brief === 'object' ? m.brief : {}) as Record<string, unknown>;
    const titolo = testo(r.title) || testo(r.topic);
    if (!titolo) continue;
    voci.push({
      titolo,
      gancio: testo(p.first_title) || null,
      tesi: testo(brief.contrarian_take) || testo(m.tesi) || null,
      cta: testo(p.cta) || testo(m.cta) || null,
      quando: quandoDi(r.created_at),
      t: Date.parse(String(r.created_at || '')) || 0,
    });
  }
  for (const b of Array.isArray(storie) ? storie : []) {
    if (b.source_type && b.source_type !== 'topic') continue;
    const lista = (Array.isArray(b.stories) ? b.stories : []) as Array<Record<string, unknown>>;
    const titoli = lista.map((s) => testo(s?.headline)).filter(Boolean);
    if (titoli.length === 0) continue;
    const meta = (b.source_meta && typeof b.source_meta === 'object' ? b.source_meta : {}) as Record<string, unknown>;
    voci.push({
      titolo: `Storie: ${testo(meta.label) || titoli[0]}`,
      gancio: titoli[0],
      tesi: titoli.slice(0, 4).join(' / '),
      cta: null,
      quando: quandoDi(b.created_at),
      t: Date.parse(String(b.created_at || '')) || 0,
    });
  }
  return voci.sort((a, b) => b.t - a.t).slice(0, massimo).map((v) => ({ titolo: v.titolo, gancio: v.gancio, tesi: v.tesi, cta: v.cta, quando: v.quando }));
}

// ── Foto per tema ───────────────────────────────────────────────────

/** Parole troppo generiche per dire che una foto c'entra col tema. */
const GENERICHE = new Set([
  'studio', 'ambulatorio', 'clinica', 'clinic', 'fisioterapia', 'fisioterapista', 'physiotherapy', 'physiotherapist',
  'terapia', 'therapy', 'trattamento', 'treatment', 'paziente', 'patient', 'dolore', 'pain', 'salute', 'health',
  'benessere', 'wellness', 'professionista', 'medico', 'doctor', 'persona', 'person', 'people', 'donna', 'woman',
  'uomo', 'man', 'lettino', 'table', 'room', 'stanza', 'interno', 'indoor', 'office', 'ufficio', 'sorriso', 'smile',
]);

const SINONIMI: Array<string[]> = [
  ['collo', 'cervicale', 'cervical', 'neck', 'nuca'],
  ['schiena', 'lombare', 'back', 'spine', 'colonna', 'lumbar'],
  ['spalla', 'shoulder'],
  ['ginocchio', 'knee', 'rotula'],
  ['anca', 'hip', 'bacino', 'pelvis'],
  ['caviglia', 'ankle'],
  ['piede', 'foot', 'feet', 'plantare'],
  ['polso', 'wrist'],
  ['gomito', 'elbow'],
  ['mano', 'hand'],
  ['testa', 'head', 'cefalea', 'emicrania', 'headache'],
  ['vertigini', 'vertigo', 'dizziness', 'equilibrio', 'balance'],
  ['gamba', 'leg', 'polpaccio', 'calf', 'coscia', 'thigh'],
  ['mandibola', 'jaw'],
  ['postura', 'posture'],
];

function radice(w: string): string {
  return w.length > 5 ? w.slice(0, 5) : w;
}

/** Parole del tema utili a scegliere la foto, con i sinonimi (anche in inglese). */
export function paroleDelTema(...testi: Array<string | null | undefined>): string[] {
  const out = new Set<string>();
  for (const t of testi) {
    for (const w of paroleDi(String(t || ''))) {
      if (w.length < 4 || PAROLE_VUOTE.has(w) || GENERICHE.has(w)) continue;
      out.add(w);
      for (const gruppo of SINONIMI) if (gruppo.some((g) => radice(g) === radice(w))) gruppo.forEach((g) => out.add(g));
    }
  }
  return [...out];
}

export type FotoConTag = { tags?: string[] | null; caption?: string | null };

function puntiFoto(f: FotoConTag, parole: string[]): number {
  const dove = [...(f.tags || []).filter((t) => t && !t.startsWith('__')), f.caption || '']
    .flatMap((t) => paroleDi(t))
    .filter((w) => w.length >= 3 && !GENERICHE.has(w));
  let n = 0;
  for (const p of parole) if (dove.some((w) => w === p || (p.length >= 5 && w.length >= 5 && radice(w) === radice(p)))) n++;
  return n;
}

/**
 * Le foto del brand che c'entrano col tema, dalla più coerente; le altre
 * restano fuori (note revisione v4: carosello su collo e vertigini con la foto
 * del trattamento alla gamba). A parità resta l'ordine della galleria.
 */
export function fotoPerTema<T extends FotoConTag>(pool: T[], parole: string[]): T[] {
  return (Array.isArray(pool) ? pool : [])
    .map((f, i) => ({ f, i, p: puntiFoto(f, parole) }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || a.i - b.i)
    .map((x) => x.f);
}

/**
 * Una foto si usa solo se è abbastanza grande per dove va: a tutta pagina
 * (layout foto editoriale) almeno 1080 px sul lato corto, in una card almeno
 * 600. Senza misure si usa (non si può controllare).
 */
export function fotoAbbastanzaGrande(dim: { w: number; h: number } | null | undefined, aTuttaPagina: boolean): boolean {
  if (!dim || !(dim.w > 0) || !(dim.h > 0)) return true;
  return Math.min(dim.w, dim.h) >= (aTuttaPagina ? 1080 : 600);
}

/** Quale foto coerente va a quale slide: copertina la prima, chiusura la seconda (mai la stessa). */
export function postoFoto(role: string): number {
  return role === 'cta' ? 1 : 0;
}

// ── Slide da produrre ───────────────────────────────────────────────

export type SlideDaProdurre = {
  index: number;
  role: 'cover' | 'content' | 'cta';
  title: string;
  body: string;
  button: string;
  number: string;
  illustration: string;
};

type SlideDelCopy = {
  numero?: unknown; tipo?: unknown; hook?: unknown; titolo?: unknown; sottotitolo?: unknown;
  testo?: unknown; testo_cta?: unknown; bottone_cta?: unknown; keywords_stock?: unknown;
};

function prima(t: string): string {
  const riga = t.split('\n').map((r) => r.trim()).find(Boolean) || '';
  const frase = riga.match(/^[^.!?]+[.!?]?/u)?.[0] || riga;
  return frase.trim();
}

/**
 * Le slide del copy nel formato della produzione. Un post singolo (una slide)
 * esce col modello della copertina: titolo, una riga, logo, foto facoltativa,
 * senza numerazione (note revisione v4: usciva come slide interna «01», «1/1»).
 */
export function slideDaCopy(slides: SlideDelCopy[]): SlideDaProdurre[] {
  const lista = Array.isArray(slides) ? slides : [];
  if (lista.length === 1) {
    const s = lista[0];
    return [{
      index: 0, role: 'cover',
      title: testo(s.hook) || testo(s.titolo),
      body: testo(s.sottotitolo) || prima(testo(s.testo)),
      button: '', number: '01', illustration: '',
    }];
  }
  return lista.map((s, i) => {
    const role: SlideDaProdurre['role'] = s.tipo === 'cover' ? 'cover' : s.tipo === 'cta' ? 'cta' : i === 0 ? 'cover' : i === lista.length - 1 ? 'cta' : 'content';
    const title = testo(s.hook) || testo(s.titolo);
    const body = role === 'cover' ? testo(s.sottotitolo) : role === 'cta' ? (testo(s.testo_cta) || testo(s.testo)) : testo(s.testo);
    const kw = (Array.isArray(s.keywords_stock) ? s.keywords_stock : []).map((k) => String(k ?? '')).filter(Boolean).slice(0, 3).join(', ');
    return {
      index: i, role, title, body,
      button: role === 'cta' ? testo(s.bottone_cta) : '',
      number: String(Number(s.numero) || i + 1).padStart(2, '0'),
      illustration: role === 'content' ? (kw || title) : '',
    };
  });
}

/** Titolo di copertina oltre il quale il testo non sta più bene sopra la foto. */
export const COPERTINA_MAX_CARATTERI = 50;

export function copertinaTroppoLunga(titolo: unknown): boolean {
  return String(titolo ?? '').replace(/\*/g, '').trim().length > COPERTINA_MAX_CARATTERI;
}

// ── Tempi ───────────────────────────────────────────────────────────

/**
 * Tempi stimati sul numero di post e di slide scelti (misure del 27/11/2026:
 * il testo di 4 post arriva fra 60 e 127 secondi, le slide 40-60 secondi
 * l'una, una dopo l'altra; i caroselli di varianti diverse vanno insieme).
 */
export function stimaTempi(post: number, slide: number): { testo: [number, number]; slide: [number, number]; frase: string } {
  const n = Math.max(1, Math.min(4, Math.round(post) || 1));
  const s = Math.max(1, Math.min(10, Math.round(slide) || 1));
  const testoS: [number, number] = [30 + 10 * (n - 1), 90 + 12 * (n - 1)];
  const slideS: [number, number] = [40 * s, 60 * s];
  const sec = (x: number) => (x < 90 ? `${x} secondi` : `${Math.round(x / 60)} minut${Math.round(x / 60) === 1 ? 'o' : 'i'}`);
  const frase = `Il testo arriva in ${sec(testoS[0])}-${sec(testoS[1])}; poi le slide grafiche, circa ${sec(slideS[0])}-${sec(slideS[1])}${n > 1 ? ' per ogni post (i post vanno avanti insieme)' : ''}. Le slide le prepara il server: puoi anche chiudere la pagina e ritrovarle in «Caroselli prodotti».`;
  return { testo: testoS, slide: slideS, frase };
}
