// Script dei reel: misure e controlli che non si lasciano al modello.
// File PURO, specchiato in supabase/functions/_shared/brand/copioneReel.ts
// (vedi mirrorSync.test): importa solo semaforo.ts (anche lui specchiato),
// gira uguale in Vite e in Deno.
//
// Nato dal test del reparto social del 18/11/2026 (note revisione v3, punto 4):
// a 45 secondi uno script aveva 216 parole (86 secondi detti) e il «Gancio
// 0-3 s» ne aveva 18; i tempi scritti dal modello non c'entravano con le
// parole. Qui i tempi si calcolano dalle parole, a 2,5 parole al secondo.
//
// Note revisione v4 (27/11/2026): cinque script «con angoli diversi» erano lo
// stesso script; gli script restavano sotto la durata chiesta del 5-20%;
// autotest su vertigini senza cautela; frasi dei pazienti incollate tra
// virgolette; hashtag presi dalle parole del titolo (#peggiorano, #perfetta).

import { FRASE_CAUTELA, autotestSenzaCautela, giaDetto, hashtagSicuri, type ContenutoPrecedente } from './semaforo.ts';

/** Ritmo del parlato in camera, misurato dal reparto social. */
export const PAROLE_AL_SECONDO = 2.5;

/** Il contenuto vero deve partire entro questo secondo. */
export const SECONDI_GANCIO_MAX = 5;

/**
 * Parole giuste per una durata: l'obiettivo è la durata detta a 2,5 parole al
 * secondo (75, 112, 150 parole per 30, 45, 60 secondi). Prima il massimo era
 * l'obiettivo e gli script uscivano corti del 5-20%: ora si punta al numero
 * pieno, con poco margine sotto e sopra.
 */
export function parolePerDurata(secondi: number): { min: number; max: number; obiettivo: number } {
  const obiettivo = Math.floor(secondi * PAROLE_AL_SECONDO);
  return { min: Math.round(obiettivo * 0.93), max: Math.round(obiettivo * 1.05), obiettivo };
}

/** Parole per sezione, per arrivare all'obiettivo: il gancio resta entro il quinto secondo. */
export function paroleSezioni(obiettivo: number): { gancio: number; risposta: number; spiegazione: number; azione: number; cta: number } {
  const gancio = Math.min(Math.round(SECONDI_GANCIO_MAX * PAROLE_AL_SECONDO), Math.round(obiettivo * 0.13));
  const cta = Math.max(8, Math.round(obiettivo * 0.11));
  const resto = Math.max(0, obiettivo - gancio - cta);
  const risposta = Math.round(resto * 0.25);
  const spiegazione = Math.round(resto * 0.42);
  return { gancio, risposta, spiegazione, azione: resto - risposta - spiegazione, cta };
}

export function contaParole(testo: unknown): number {
  const t = String(testo ?? '').trim();
  if (!t) return 0;
  return t.split(/\s+/).filter((p) => /[\p{L}\p{N}]/u.test(p)).length;
}

/**
 * Tempi delle sezioni calcolati dalle parole: «0-4», «4-12»… Ogni sezione
 * comincia dove finisce la precedente; l'ultimo numero è la durata detta.
 */
export function tempiDaParole(testi: string[], ritmo = PAROLE_AL_SECONDO): { tempi: string[]; secondi: number } {
  let parole = 0;
  const tempi: string[] = [];
  for (const t of testi) {
    const inizio = Math.round(parole / ritmo);
    parole += contaParole(t);
    const fine = Math.max(inizio + 1, Math.round(parole / ritmo));
    tempi.push(`${inizio}-${fine}`);
  }
  return { tempi, secondi: Math.round(parole / ritmo) };
}

// ── Ganci ──

export interface TipoGancio {
  id: 'domanda' | 'negativo' | 'lista' | 'autorita' | 'curiosita';
  nome: string;
  istruzione: string;
}

/**
 * Tipi di gancio a rotazione: con 2 o più script ognuno parte da un tipo
 * diverso, così il terapista ha davvero qualcosa da mettere a confronto
 * (prima uscivano tutti con lo stesso angolo e la stessa struttura).
 */
export const TIPI_GANCIO: TipoGancio[] = [
  {
    id: 'domanda',
    nome: 'Domanda',
    istruzione: 'una domanda in cui chi ha quel problema si riconosce subito (es. «Mal di testa che parte dal collo e gli antidolorifici non bastano mai?»), seguita SUBITO dalla risposta',
  },
  {
    id: 'negativo',
    nome: 'Errore da evitare',
    istruzione: 'l\'errore che quasi tutti fanno, detto in modo diretto (es. «Se hai mal di testa dal collo, smetti di fare questa cosa»), e SUBITO nella frase dopo qual è l\'errore, con parole concrete (es. «girare il collo di scatto appena sveglio»): mai lasciarlo sottinteso',
  },
  {
    id: 'lista',
    nome: 'Lista',
    istruzione: 'un numero preciso di cose, segnali o motivi (es. «Tre segnali che il tuo mal di testa parte dal collo»), poi le cose una per una, numerate a voce',
  },
  {
    id: 'autorita',
    nome: 'Esperienza',
    istruzione: 'quello che il professionista vede in studio, in prima persona (es. «Ogni settimana in studio vedo persone con mal di testa che…»), senza numeri o statistiche inventate',
  },
  {
    id: 'curiosita',
    nome: 'Curiosità',
    istruzione: 'un fatto che sorprende e contraddice quello che la gente crede (es. «Il tuo mal di testa forse non nasce nella testa»), spiegato nella frase dopo, senza farlo aspettare',
  },
];

/** Il gancio per la variante i (da 0): con una sola variante si parte dalla domanda. */
export function gancioPerVariante(variante: unknown): TipoGancio {
  const i = Math.max(0, Math.floor(Number(variante) || 0));
  return TIPI_GANCIO[i % TIPI_GANCIO.length];
}

// ── Frasi insicure ──

/**
 * Frasi di permesso o di comprensione che fanno sembrare insicuro chi parla
 * («Forse ci dici», «Magari senti», «Noi capiamo bene»): il reparto social le
 * ha segnate da togliere il 18/11/2026.
 */
const FRASI_INSICURE: RegExp[] = [
  /\b(?:forse|magari)\s+(?:anche\s+)?(?:tu\s+|voi\s+)?(?:ti|ci|mi|vi|senti|sentite|hai|avete|provi|provate|pensi|pensate|stai|state|dici|dite|sei|siete|soffri|soffrite|ti\s+capita|vi\s+capita)\b[^.!?\n]*/giu,
  /\b(?:noi\s+|io\s+)?(?:capiamo|capisco|comprendiamo|comprendo)\s+(?:bene|benissimo|perfettamente|quanto|come|questa|la\s+tua|il\s+tuo|la\s+vostra|il\s+vostro)\b[^.!?\n]*/giu,
  /\b(?:sappiamo|so)\s+(?:bene\s+)?(?:quanto|come)\s+(?:sia|possa|può|sei|siete)\b[^.!?\n]*/giu,
  /\bnon\s+(?:preoccuparti|preoccupatevi|ti\s+preoccupare)\b[^.!?\n]*/giu,
];

export function frasiInsicure(testo: unknown): string[] {
  const t = String(testo ?? '');
  const trovate: string[] = [];
  for (const re of FRASI_INSICURE) {
    for (const m of t.matchAll(re)) {
      const f = m[0].trim();
      if (f && !trovate.includes(f)) trovate.push(f);
    }
  }
  return trovate;
}

// ── Hashtag ──

/** Hashtag comuni del settore che si tengono anche se il testo non li contiene. */
const HASHTAG_DEL_SETTORE = new Set([
  'fisioterapia', 'fisioterapista', 'osteopatia', 'osteopata', 'riabilitazione', 'postura',
  'movimento', 'esercizi', 'esercizio', 'terapiamanuale',
  'chinesiologia', 'nutrizione', 'nutrizionista', 'dietista', 'psicologia', 'psicologo',
  'logopedia', 'podologia', 'massoterapia', 'sport', 'sportivi', 'mobilita', 'stretching',
]);

function piano(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it');
}

/**
 * Hashtag in minuscolo (niente CamelCase), senza refusi. Un hashtag si tiene
 * se è scritto con parole che stanno davvero nei testi (1-4 parole di fila,
 * attaccate: «mal di testa» → «malditesta») o se è uno dei comuni del settore.
 * Così «#malotesta», «#maliditesta» e «#studiodefisioterapia» non passano.
 * Se ne restano meno di 3, si aggiungono le parole del tema.
 */
export function hashtagControllati(lista: unknown, testi: unknown[], opz: { tema?: string; massimo?: number } = {}): string[] {
  const massimo = opz.massimo ?? 8;
  const parole = testi
    .map((t) => piano(String(t ?? '')))
    .join(' \n ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const ammessi = new Set<string>();
  for (let i = 0; i < parole.length; i++) {
    let s = '';
    for (let n = 0; n < 4 && i + n < parole.length; n++) {
      s += parole[i + n];
      ammessi.add(s);
    }
  }
  const visti = new Set<string>();
  const out: string[] = [];
  const prova = (v: unknown) => {
    const h = piano(String(v ?? '').replace(/^#+/, '')).replace(/[^\p{L}\p{N}_]/gu, '');
    if (h.length < 3 || h.length > 30 || visti.has(h)) return;
    if (!ammessi.has(h) && !HASHTAG_DEL_SETTORE.has(h)) return;
    visti.add(h);
    out.push(h);
  };
  for (const v of Array.isArray(lista) ? lista : []) {
    if (out.length >= massimo) break;
    prova(v);
  }
  if (out.length < 3 && opz.tema) {
    // Le due parole più lunghe del tema (di solito i nomi: «antidolorifici»,
    // «cervicale»), saltando i verbi più comuni.
    const verbi = /^(?:bastano|basta|passa|passano|parte|partono|funziona|funzionano|serve|servono|capire|sapere|fare|fanno|succede|davvero|sempre)$/;
    const candidate = piano(opz.tema).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 6 && !verbi.test(w));
    candidate.sort((a, b) => b.length - a.length);
    for (const w of candidate.slice(0, 2)) prova(w);
  }
  return out;
}

// ── Parole a confronto ──

const PAROLE_VUOTE = new Set([
  'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'una', 'uno', 'di', 'a', 'da', 'in', 'con', 'su', 'per', 'tra', 'fra', 'e', 'che',
  'non', 'ti', 'tuo', 'tua', 'tuoi', 'tue', 'del', 'della', 'dei', 'delle', 'al', 'alla', 'ai', 'alle', 'nel', 'nella', 'è',
  'se', 'ma', 'o', 'mi', 'ci', 'si', 'questo', 'questa', 'quando', 'come', 'più', 'poi', 'anche', 'sono', 'hai', 'fai',
  'prova', 'scrivi', 'scrivimi', 'scrivici', 'commenti', 'nei', 'parola',
]);

/** Le parole che contano, ridotte alle prime 5 lettere: «girare» e «giri» non si somigliano, «rigidità» e «rigido» sì. */
function radici(s: unknown): string[] {
  return piano(String(s ?? ''))
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2 && !PAROLE_VUOTE.has(w))
    .map((w) => w.slice(0, 5));
}

/** Quante parole del più corto stanno anche nell'altro (da 0 a 1). */
export function somiglianzaParole(a: unknown, b: unknown): number {
  const A = new Set(radici(a));
  const B = new Set(radici(b));
  if (A.size === 0 || B.size === 0) return 0;
  let comuni = 0;
  for (const w of A) if (B.has(w)) comuni++;
  return comuni / Math.min(A.size, B.size);
}

// ── Angoli del lotto ──

/**
 * Un angolo per ogni script del lotto, scelto PRIMA di scrivere (come i post
 * multipli): idea, gancio, azione e parola della CTA diversi per ognuno.
 * Prima ogni script si scriveva da solo e cinque su cinque aprivano con la
 * stessa frase e chiudevano con «scrivimi COLLO».
 */
export interface AngoloReel {
  titolo: string;
  tipo_gancio: TipoGancio['id'];
  /** La prima frase detta. */
  gancio: string;
  /** La cosa che la persona non sa, in una frase. */
  idea: string;
  /** Solo per il gancio «Errore da evitare»: l'errore concreto, da dire subito. */
  errore: string;
  /** Il gesto da provare da soli. */
  azione: string;
  /** La parola da scrivere nei commenti, in maiuscolo. */
  parola_cta: string;
}

function testo(v: unknown, max = 300): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function parolaMaiuscola(v: unknown): string {
  const w = piano(String(v ?? '')).split(/[^\p{L}]+/u).find((x) => x.length >= 3) || '';
  return w.toLocaleUpperCase('it');
}

/**
 * Pulisce gli angoli scritti dal modello: niente doppioni (stesso gancio,
 * stessa azione), un tipo di gancio diverso per ognuno finché ce ne sono, una
 * parola della CTA diversa per ognuno (se si ripete resta vuota e lo script
 * ne sceglie una sua).
 */
export function sistemaAngoli(raw: unknown, quanti: number): AngoloReel[] {
  const lista: unknown[] = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { angoli?: unknown }).angoli)
      ? (raw as { angoli: unknown[] }).angoli
      : [];
  const out: AngoloReel[] = [];
  let tipiUsati = new Set<string>();
  const paroleUsate = new Set<string>();
  for (const v of lista) {
    if (out.length >= quanti) break;
    if (!v || typeof v !== 'object') continue;
    const a = v as Record<string, unknown>;
    const gancio = testo(a.gancio, 200);
    const azione = testo(a.azione);
    if (!gancio || !azione) continue;
    if (out.some((o) => somiglianzaParole(o.gancio, gancio) >= 0.7 || somiglianzaParole(o.azione, azione) >= 0.7)) continue;
    if (tipiUsati.size >= TIPI_GANCIO.length) tipiUsati = new Set();
    let tipo = TIPI_GANCIO.find((t) => t.id === a.tipo_gancio)?.id;
    if (!tipo || tipiUsati.has(tipo)) tipo = (TIPI_GANCIO.find((t) => !tipiUsati.has(t.id)) || TIPI_GANCIO[0]).id;
    tipiUsati.add(tipo);
    let parola = parolaMaiuscola(a.parola_cta);
    if (paroleUsate.has(parola)) parola = '';
    if (parola) paroleUsate.add(parola);
    out.push({
      titolo: testo(a.titolo, 120) || gancio,
      tipo_gancio: tipo,
      gancio,
      idea: testo(a.idea),
      errore: tipo === 'negativo' ? testo(a.errore) : '',
      azione,
      parola_cta: parola,
    });
  }
  return out;
}

// ── Doppioni nel lotto ──

export interface PezziScript {
  gancio: string;
  azione: string;
  cta: string;
}

interface SezioneTesto { nome?: unknown; testo?: unknown }

/**
 * La sezione si chiama così? Per parole intere: «CHIUSURA + CTA» è una CTA,
 * «SPIEGAZIONE» NON è un'AZIONE (con includes() lo era).
 */
export function eSezione(nome: unknown, quale: string): boolean {
  return String(nome ?? '').toUpperCase().split(/[^A-ZÀ-Ù]+/u).includes(quale.toUpperCase());
}

function sezioneDi(sezioni: SezioneTesto[], nome: string): string {
  const s = (Array.isArray(sezioni) ? sezioni : []).find((x) => eSezione(x?.nome, nome));
  return String(s?.testo ?? '').trim();
}

/** Gancio, azione e chiusura di uno script, per confrontarli con gli altri. */
export function pezziDelloScript(sezioni: SezioneTesto[]): PezziScript {
  const lista = Array.isArray(sezioni) ? sezioni : [];
  return {
    gancio: sezioneDi(lista, 'GANCIO') || String(lista[0]?.testo ?? '').trim(),
    azione: sezioneDi(lista, 'AZIONE'),
    cta: sezioneDi(lista, 'CTA') || String(lista[lista.length - 1]?.testo ?? '').trim(),
  };
}

/** La parola da scrivere nei commenti: quella in MAIUSCOLO o quella dopo «scrivi». */
export function parolaDellaCta(cta: unknown): string {
  const t = String(cta ?? '');
  const maiuscola = t.match(/(?<![\p{L}])[A-ZÀÈÉÌÒÙ]{3,}(?![\p{L}])/u)?.[0];
  if (maiuscola && maiuscola !== 'CTA') return parolaMaiuscola(maiuscola);
  const dopo = t.match(/\bscriv\p{L}*\s+(?:la\s+parola\s+)?[«"“']?(\p{L}{3,})/iu)?.[1];
  return dopo ? parolaMaiuscola(dopo) : '';
}

/** Perché `nuovo` è un doppione di uno degli `altri` (vuoto se non lo è). */
export function doppioneDi(nuovo: PezziScript, altri: PezziScript[]): string[] {
  const perche: string[] = [];
  for (const a of Array.isArray(altri) ? altri : []) {
    if (!a) continue;
    if (nuovo.gancio && a.gancio && giaDetto({ gancio: nuovo.gancio }, [{ gancio: a.gancio }]).length > 0) {
      perche.push(`il gancio è quasi uguale a «${a.gancio}»`);
    }
    if (nuovo.azione && a.azione && somiglianzaParole(nuovo.azione, a.azione) >= 0.6) {
      perche.push(`l'azione è quasi uguale a «${a.azione}»`);
    }
    const p = parolaDellaCta(nuovo.cta);
    if ((p && p === parolaDellaCta(a.cta)) || (nuovo.cta && a.cta && giaDetto({ cta: nuovo.cta }, [{ cta: a.cta }]).length > 0)) {
      perche.push(`la chiusura è la stessa di «${a.cta}»${p ? ` (parola ${p})` : ''}`);
    }
  }
  return [...new Set(perche)];
}

/**
 * Gli script del lotto che ripetono gancio, azione o chiusura di uno che viene
 * prima: sono quelli da riscrivere. Il primo di ogni coppia si tiene.
 */
export function doppioniNelLotto(lotto: PezziScript[]): { indice: number; perche: string[] }[] {
  const out: { indice: number; perche: string[] }[] = [];
  const lista = Array.isArray(lotto) ? lotto : [];
  for (let j = 1; j < lista.length; j++) {
    const perche = doppioneDi(lista[j], lista.slice(0, j));
    if (perche.length) out.push({ indice: j, perche });
  }
  return out;
}

// ── Controlli sul testo ──

function primeFrasi(t: string, quante: number): string {
  return (t.match(/[^.!?\n]+[.!?]*/gu) || []).slice(0, quante).join(' ');
}

/**
 * Il gancio «Errore da evitare» dice l'errore entro la frase dopo? Si guarda
 * se le parole dell'errore scelto stanno nelle prime due frasi.
 */
export function erroreDettoSubito(sezioni: SezioneTesto[], errore: string): boolean {
  const chiave = [...new Set(radici(errore))];
  if (chiave.length === 0) return true;
  const inizio = primeFrasi(`${sezioneDi(sezioni, 'GANCIO')} ${sezioneDi(sezioni, 'RISPOSTA')}`, 2);
  const presenti = new Set(radici(inizio));
  const trovate = chiave.filter((w) => presenti.has(w)).length;
  return trovate >= Math.min(2, chiave.length);
}

/**
 * Frasi tra virgolette nel parlato (di solito le parole di un paziente
 * incollate dentro una frase del terapista: a voce non reggono).
 */
export function citazioniNelParlato(sezioni: SezioneTesto[]): { sezione: string; frase: string }[] {
  const out: { sezione: string; frase: string }[] = [];
  for (const s of Array.isArray(sezioni) ? sezioni : []) {
    for (const m of String(s?.testo ?? '').matchAll(/[«"“]([^»"”]+)[»"”]/gu)) {
      if (contaParole(m[1]) >= 4) out.push({ sezione: String(s?.nome ?? ''), frase: m[1].trim() });
    }
  }
  return out;
}

/**
 * Autotest o esercizi su vertigini, formicolii o dolore che scende nel
 * braccio senza la frase di cautela: la si aggiunge in fondo alla sezione
 * AZIONE (o a quella prima della CTA).
 */
export function cautelaNellAzione<T extends { nome: string; testo: string }>(sezioni: T[]): T[] {
  const tutto = sezioni.map((s) => s.testo).join(' ');
  if (autotestSenzaCautela(tutto).length === 0) return sezioni;
  let i = sezioni.findIndex((s) => eSezione(s.nome, 'AZIONE'));
  if (i < 0) {
    const cta = sezioni.findIndex((s) => eSezione(s.nome, 'CTA'));
    i = cta > 0 ? cta - 1 : sezioni.length - 1;
  }
  if (i < 0) return sezioni;
  return sezioni.map((s, k) => {
    if (k !== i) return s;
    const t = s.testo.trim();
    return { ...s, testo: `${t}${t && !/[.!?]$/.test(t) ? '.' : ''}${t ? ' ' : ''}${FRASE_CAUTELA}` };
  });
}

/** La stessa cautela nella caption, prima della riga della CTA (👉). */
export function captionConCautela(caption: string): string {
  const c = String(caption || '');
  if (autotestSenzaCautela(c).length === 0) return c;
  const righe = c.split('\n');
  const i = righe.findIndex((r) => r.trim().startsWith('👉'));
  if (i < 0) return `${c.trim()}\n\n${FRASE_CAUTELA}`;
  return [...righe.slice(0, i), FRASE_CAUTELA, '', ...righe.slice(i)].join('\n');
}

/** Il tema chiede un fatto dello studio (durata della visita, prezzo, orari, come si prenota)? */
export function temaChiedeFattiStudio(tema: string): boolean {
  return /\bquanto\s+(?:dura|durano|costa|costano|tempo)|\bdurata\b|\bprezz\p{L}*|\btariff\p{L}*|\bcost[oi]\b|\borari\p{L}*|\bsiete\s+apert|\bsei\s+apert|\bcome\s+(?:si\s+)?prenot|\bprenotazion\p{L}*|\bquante\s+sedute|\btempi\s+d'attesa|\blista\s+d'attesa|\bindirizzo\b|\bparchegg\p{L}*|\bcosa\s+(?:succede|portare)\s+(?:alla|in|nella)\s+(?:prima\s+)?visita/iu.test(String(tema || ''));
}

// ── Hashtag di nicchia ──

/** Zone del corpo, sintomi e condizioni: dal tema si prendono solo questi. */
const ZONE_E_SINTOMI = new Set([
  'collo', 'cervicale', 'cervicali', 'cervicalgia', 'schiena', 'maldischiena', 'lombare', 'lombalgia', 'dorsale', 'spalla',
  'spalle', 'gomito', 'polso', 'mano', 'mani', 'anca', 'ginocchio', 'ginocchia', 'caviglia', 'piede', 'piedi', 'tallone',
  'malditesta', 'cefalea', 'cefalee', 'emicrania', 'vertigini', 'sciatica', 'sciatalgia', 'cruralgia', 'ernia', 'erniadeldisco',
  'artrosi', 'tendinite', 'tendinopatia', 'fascite', 'fasciteplantare', 'mandibola', 'scoliosi', 'pavimentopelvico', 'diastasi',
  'gravidanza', 'postparto', 'menopausa', 'osteoporosi', 'distorsione', 'protesi', 'tunnelcarpale', 'epicondilite',
  'cuffiadeirotatori', 'spallacongelata', 'colpodifrusta', 'contrattura', 'stiramento', 'formicolio', 'formicolii', 'rigidita',
  'mobilita', 'insonnia', 'sonno', 'stress', 'ansia', 'dimagrimento', 'intestino', 'reflusso', 'gonfiore', 'glicemia',
  'colesterolo', 'alimentazione', 'running', 'corsa', 'palestra', 'tennis', 'padel', 'nuoto', 'ciclismo', 'linfedema', 'lipedema',
]);

function grammi(testi: unknown[]): string[] {
  const out: string[] = [];
  for (const t of testi) {
    const parole = piano(String(t ?? '')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    for (let i = 0; i < parole.length; i++) {
      let s = '';
      for (let n = 0; n < 4 && i + n < parole.length; n++) {
        s += parole[i + n];
        if (n > 0 || (parole[i].length >= 4 && !PAROLE_VUOTE.has(parole[i]))) out.push(s);
      }
    }
  }
  return out;
}

/**
 * Elenco di hashtag della nicchia: le zone e i sintomi del tema, poi le voci
 * del Kit intere (servizi, categorie, temi chiave, professione), poi le loro
 * parole. Va nel prompt e serve a riempire se ne restano pochi.
 */
export function elencoNicchia(kit: unknown[], tema: string): string[] {
  const out: string[] = [];
  const metti = (h: string) => { if (h.length >= 3 && h.length <= 30 && !out.includes(h)) out.push(h); };
  for (const g of grammi([tema])) if (ZONE_E_SINTOMI.has(g)) metti(g);
  for (const v of kit) {
    const c = piano(String(v ?? '')).replace(/[^\p{L}\p{N}]/gu, '');
    if (c.length <= 25) metti(c);
  }
  for (const v of kit) {
    for (const w of piano(String(v ?? '')).split(/[^\p{L}\p{N}]+/u)) if (w.length >= 5 && !PAROLE_VUOTE.has(w)) metti(w);
  }
  return out;
}

/**
 * Hashtag di nicchia: si tengono solo quelli fatti con parole del Kit
 * (servizi, categorie, temi chiave, professione) o con una zona o un sintomo
 * del tema; niente parole prese dal titolo (#peggiorano, #perfetta) e niente
 * generici (#salute, #benessere) se il Kit non li ha. Poi il filtro del
 * semaforo (#postura fuori se «postura» è fra le cose da non dire). Se ne
 * restano meno di 3 si riempie dall'elenco di nicchia.
 */
export function hashtagDiNicchia(
  lista: unknown,
  opz: { kit: unknown[]; tema?: string; coseDaNonDire?: unknown; sanitario?: boolean; massimo?: number; paroleDelTema?: boolean },
): { hashtag: string[]; tolti: string[] } {
  const massimo = opz.massimo ?? 8;
  const tema = opz.tema || '';
  const ammessi = new Set<string>(grammi(opz.kit));
  for (const g of grammi([tema])) if (ZONE_E_SINTOMI.has(g) || (opz.paroleDelTema && g.length >= 5)) ammessi.add(g);
  const scelti: string[] = [];
  const tolti: string[] = [];
  const prova = (v: unknown) => {
    const h = piano(String(v ?? '').replace(/^#+/, '')).replace(/[^\p{L}\p{N}_]/gu, '');
    if (!h || scelti.includes(h)) return;
    if (h.length < 3 || h.length > 30 || !ammessi.has(h)) { tolti.push(h); return; }
    scelti.push(h);
  };
  for (const v of Array.isArray(lista) ? lista : []) prova(v);
  const filtro = { coseDaNonDire: opz.coseDaNonDire, sanitario: opz.sanitario };
  const sicuri = hashtagSicuri(scelti, filtro);
  tolti.push(...sicuri.tolti);
  const out = sicuri.tenuti.slice(0, massimo);
  if (out.length < 3) {
    for (const h of hashtagSicuri(elencoNicchia(opz.kit, tema), filtro).tenuti) {
      if (out.length >= Math.min(5, massimo)) break;
      if (!out.includes(h)) out.push(h);
    }
  }
  return { hashtag: out, tolti: [...new Set(tolti)] };
}

// ── Archivio e tempi ──

interface ScriptPerArchivio {
  titolo_reel?: string;
  sezioni?: { nome: string; testo: string; testo_a_schermo?: string; timing?: string }[];
  script_completo?: string;
  caption_instagram?: string;
  hashtag_suggeriti?: string[];
  da_rivedere?: string[];
}

/**
 * Lo script come testo da salvare in Archivio: una sezione per blocco (nome,
 * parlato, testo a schermo), poi caption e hashtag. Si rilegge con
 * ultimiDaArchivio per non ripetere ganci e chiusure.
 */
export function testoReelPerArchivio(s: ScriptPerArchivio): string {
  const sezioni = (s.sezioni || []).map((x) => [
    `${x.nome}${x.timing ? ` (${x.timing})` : ''}`,
    x.testo,
    x.testo_a_schermo ? `A schermo: ${x.testo_a_schermo}` : '',
  ].filter(Boolean).join('\n'));
  const corpo = sezioni.length ? sezioni.join('\n\n') : String(s.script_completo || '');
  const caption = String(s.caption_instagram || '').split('\\n').join('\n').trim();
  const hashtag = (s.hashtag_suggeriti || []).map((h) => '#' + String(h).replace(/^#+/, '').toLowerCase()).join(' ');
  const rivedere = (s.da_rivedere || []).length ? `DA RIVEDERE\n${(s.da_rivedere || []).map((v) => `- ${v}`).join('\n')}` : '';
  return [corpo, caption && `CAPTION\n${caption}`, hashtag, rivedere].filter(Boolean).join('\n\n');
}

/** Gli ultimi script salvati, nella forma che usano giaDetto e regolaUltimiContenuti. */
export function ultimiDaArchivio(righe: { title?: unknown; content_text?: unknown; created_at?: unknown }[]): ContenutoPrecedente[] {
  return (Array.isArray(righe) ? righe : []).map((r) => {
    const blocchi = String(r?.content_text ?? '').split(/\n\s*\n/);
    const parlato = (nome: string) => {
      const b = blocchi.find((x) => x.trim().toUpperCase().startsWith(nome));
      return b ? (b.trim().split('\n')[1] || '').trim() : '';
    };
    const quando = typeof r?.created_at === 'string' ? r.created_at.slice(0, 10) : '';
    return {
      titolo: typeof r?.title === 'string' ? r.title : '',
      gancio: parlato('GANCIO'),
      cta: parlato('CTA'),
      quando: quando ? `reel del ${quando.split('-').reverse().join('/')}` : 'reel recente',
    };
  }).filter((u) => u.gancio || u.cta);
}

function durataDetta(s: number): string {
  if (s < 60) return `${Math.round(s / 5) * 5} secondi`;
  const m = Math.round(s / 60);
  return m === 1 ? 'un minuto' : `${m} minuti`;
}

/** Quanto ci vuole per un lotto di n script (angoli, script in parallelo, controllo dei doppioni). */
export function stimaTempoLotto(n: number): string {
  const q = Math.max(1, Math.floor(Number(n) || 1));
  const min = q === 1 ? 20 : 30 + 2 * q;
  const max = q === 1 ? 60 : 60 + 6 * q;
  return `da ${durataDetta(min)} a ${durataDetta(max)}`;
}

/**
 * Titoli del lotto tutti diversi. Prova dal vivo del 01/12/2026: su 5 script
 * due si chiamavano «Vertigini mattutine: la vera causa» e «Vertigini
 * mattutine: la vera causa?», e in Archivio non si distinguevano. Un titolo
 * uguale o quasi a uno di prima diventa la prima frase del suo gancio, che nel
 * lotto è sempre diversa.
 */
export function titoliDiversi(lotto: Array<{ titolo?: unknown; gancio?: unknown }>): string[] {
  const out: string[] = [];
  const pulito = (s: string) => piano(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const simile = (a: string) => out.some((o) => pulito(o) === pulito(a) || somiglianzaParole(o, a) >= 0.8);
  for (const x of Array.isArray(lotto) ? lotto : []) {
    const t = String(x?.titolo ?? '').trim();
    if (t && !simile(t)) {
      out.push(t);
      continue;
    }
    const frase = (String(x?.gancio ?? '').match(/[^.!?\n]+[.!?]?/u)?.[0] || '').trim();
    const corta = frase.length > 90 ? `${frase.slice(0, 90).replace(/\s+\S*$/u, '')}…` : frase;
    out.push(corta && !simile(corta) ? corta : t);
  }
  return out;
}
