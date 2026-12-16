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
//
// Note revisione v5 (02/12/2026), sezione Script reel: il buono regalo passava
// senza avviso; la richiesta riscritta («guarire dall'ernia in 3 sedute») non
// lo diceva; la cautela mancava nel reel col tono Tecnico e in quello
// sull'anno nuovo; gli hashtag restavano generici (#trattamento, #dolori,
// #terapia, #manuale); la dieta chiudeva con «scrivimi DIETA».
// Importa solo semaforo.ts, metodoCopy.ts, parlato.ts, postCaroselli.ts
// (pluraleConIo, dal 09/12/2026) e ripetizioniReel.ts, specchiati anche loro.

import {
  FRASE_CAUTELA, FRASE_MEDICO_CON_SOGGETTO, FRASE_MEDICO_FARMACI, autotestSenzaCautela, conRimandoMedico, giaDetto, refusiDelTesto, rimandoConSoggetto, senzaRefusi, haAzionePerIlPaziente, hashtagGenerico, hashtagSicuri,
  promozioniSanitarie, regolaAltraProfessione, richiestaRiscritta, semaforo, storieConEsito, farmaciDaRimandare, fraseDelRimando, senzaRimandoFuoriPosto, type ContenutoPrecedente, type Voce,
  avvisoDiagnosiDaSoli, chiFaLaDiagnosi, diagnosiDaSoli, fraseChiValuta, fraseChiediDato, fraseCheRimanda, istruzioneDiagnosiDaSoli, nominaChiValuta,
  senzaDatiChiestiInventati, senzaDiagnosiDaSoli, senzaGestiDiChiVisita,
} from './semaforo.ts';
import { claimSanitari } from './metodoCopy.ts';
import type { ChiPubblica, ProfessionEsempi } from './profession.ts';
import { senzaModiDiDire, specialistaPerTema, specialistiDelKit } from './specialisti.ts';
import { alPluraleDelloStudio, alTu, civiciInCifre, correggiForme, femminileATu, parlaDiDonne, primaPersonaSingolare, senzaTelefonoDetto, telefoniInCifre, telefonoDalKit, vociAlVoi } from './parlato.ts';
import { pluraleConIo } from './postCaroselli.ts';
import { paragoneCorto, paragoniDi, stessoParagone } from './ripetizioniReel.ts';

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
  return t.split(/\s+/).filter((p) => /[a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]/u.test(p)).length;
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
    // Prova dal vivo del 09/12/2026: l'esempio era «Ogni settimana in studio
    // vedo persone…», proprio la frase che il semaforo segna come esperienza
    // inventata; il modello scriveva «Spesso vedo persone che arrivano in visita…».
    istruzione: 'quello che il professionista controlla o spiega in visita, in prima persona, come metodo e non come statistica (es. «Quando il mal di testa parte dal collo, la prima cosa che controllo in visita è…»); mai quante persone vede né quanto spesso («ogni settimana vedo…», «spesso arrivano in studio…»), salvo che sia scritto nei Fatti dello studio',
  },
  {
    id: 'curiosita',
    nome: 'Curiosità',
    istruzione: 'un fatto che sorprende e contraddice quello che la gente crede (es. «Il tuo mal di testa forse non nasce nella testa»), spiegato nella frase dopo, senza farlo aspettare',
  },
];

/**
 * I tipi di gancio con gli esempi della professione di chi pubblica
 * (revisione 15, 09/12/2026: a un nutrizionista e a un centro medico
 * arrivavano gli esempi sul mal di testa che parte dal collo). Senza esempi
 * sono quelli di sempre.
 */
export function tipiGancio(e?: Pick<ProfessionEsempi, 'domanda' | 'errore' | 'erroreConcreto' | 'lista' | 'metodo' | 'curiosita'> | null, plurale = false): TipoGancio[] {
  if (!e) return TIPI_GANCIO;
  return [
    { id: 'domanda', nome: 'Domanda', istruzione: `una domanda in cui chi ha quel problema si riconosce subito (es. «${e.domanda}»), seguita SUBITO dalla risposta` },
    { id: 'negativo', nome: 'Errore da evitare', istruzione: `l'errore che quasi tutti fanno, detto in modo diretto (es. «${e.errore}»), e SUBITO nella frase dopo qual è l'errore, con parole concrete (es. «${e.erroreConcreto}»): mai lasciarlo sottinteso` },
    { id: 'lista', nome: 'Lista', istruzione: `un numero preciso di cose, segnali o motivi (es. «${e.lista}»), poi le cose una per una, numerate a voce` },
    { id: 'autorita', nome: 'Esperienza', istruzione: `quello che il professionista controlla o spiega in visita, in prima persona, come metodo e non come statistica (es. «${e.metodo[plurale ? 1 : 0]}»); mai quante persone vede né quanto spesso («ogni settimana vedo…», «spesso arrivano in studio…»), salvo che sia scritto nei Fatti dello studio` },
    { id: 'curiosita', nome: 'Curiosità', istruzione: `un fatto che sorprende e contraddice quello che la gente crede (es. «${e.curiosita}»), spiegato nella frase dopo, senza farlo aspettare` },
  ];
}

/** Il gancio per la variante i (da 0): con una sola variante si parte dalla domanda. */
export function gancioPerVariante(variante: unknown, tipi: TipoGancio[] = TIPI_GANCIO): TipoGancio {
  const i = Math.max(0, Math.floor(Number(variante) || 0));
  return tipi[i % tipi.length];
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
    .split(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u)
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
    const h = piano(String(v ?? '').replace(/^#+/, '')).replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}_]/gu, '');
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
    const candidate = piano(opz.tema).split(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u).filter((w) => w.length >= 6 && !verbi.test(w));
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
    .split(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u)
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

// Prova dal vivo dell'08/12/2026 sera (lotto di 5 reel sulla cervicale): la
// frase di cautela, uguale in ogni AZIONE, faceva sembrare «quasi uguali»
// «Da seduto, inclina l'orecchio verso la spalla» e «Osserva il tuo respiro
// da seduto». Nei confronti conta solo il gesto.
const RIMANDO_AL_MEDICO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:medic[oi]|professionist[a-zA-ZÀ-ÖØ-öø-ɏ]*|specialist[a-zA-ZÀ-ÖØ-öø-ɏ]*|pronto\s+soccorso)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

/** Il gesto dell'azione, senza le frasi di cautela (quella fissa e quelle scritte dal modello che rimandano al medico). */
export function gestoDellAzione(azione: unknown): string {
  const t = String(azione ?? '').split(FRASE_CAUTELA).join(' ').split(FRASE_MEDICO_FARMACI).join(' ').split(FRASE_MEDICO_CON_SOGGETTO).join(' ');
  return (t.match(/[^.!?\n]+[.!?]*/gu) || [])
    .filter((f) => !RIMANDO_AL_MEDICO.test(f))
    .join(' ').replace(/\s+/g, ' ').trim();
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
  /**
   * Prova dal vivo dell'08/12/2026 sera: perché succede, il meccanismo che la
   * SPIEGAZIONE racconta. Diverso per ogni angolo: con idee diverse, tre
   * script su cinque spiegavano lo stesso («i muscoli restano contratti tutta
   * la notte»). Vuoto se il modello non l'ha dato o se ripete quello di un
   * altro angolo: allora lo script ne sceglie uno diverso da quelli degli altri.
   */
  perche: string;
  /** Solo per il gancio «Errore da evitare»: l'errore concreto, da dire subito. */
  errore: string;
  /** Il gesto da provare da soli. */
  azione: string;
  /** La parola da scrivere nei commenti, in maiuscolo. */
  parola_cta: string;
  /**
   * Prova dal vivo del 16/12/2026: solo per il gancio «Lista», le cose che il
   * gancio promette, una per una. «Tre passaggi fondamentali compongono la tua
   * seduta» usciva senza dire quali: 4 script su 25.
   */
  elenco?: string[];
  /**
   * Prova dal vivo del 16/12/2026, PR #61: il paragone della SPIEGAZIONE,
   * scelto qui perché ogni script abbia il suo e nessuno riprenda quello di un
   * reel recente. Vuoto se il modello non ne ha trovato uno che regge: allora
   * lo script spiega senza paragone.
   */
  immagine?: string;
}

function testo(v: unknown, max = 300): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function parolaMaiuscola(v: unknown): string {
  const w = piano(String(v ?? '')).split(/[^a-zA-ZÀ-ÖØ-öø-ɏ]+/u).find((x) => x.length >= 3) || '';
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
    let gancio = testo(a.gancio, 200);
    // Il modello scrive la cautela anche nell'azione dell'angolo: la si toglie
    // (lo script la rimette dove serve), così non rende «uguali» due gesti diversi.
    const azione = gestoDellAzione(testo(a.azione));
    if (!gancio || !azione) continue;
    if (out.some((o) => somiglianzaParole(o.gancio, gancio) >= 0.7 || somiglianzaParole(o.azione, azione) >= 0.7)) continue;
    if (tipiUsati.size >= TIPI_GANCIO.length) tipiUsati = new Set();
    let tipo = TIPI_GANCIO.find((t) => t.id === a.tipo_gancio)?.id;
    if (!tipo || tipiUsati.has(tipo)) {
      // Un angolo di riserva non diventa una «Lista» senza le cose da elencare
      // né un «Errore da evitare» senza l'errore.
      const adatto = (t: TipoGancio) => !tipiUsati.has(t.id) && (t.id !== 'lista' || Array.isArray(a.elenco) && a.elenco.length > 1) && (t.id !== 'negativo' || !!testo(a.errore));
      tipo = (TIPI_GANCIO.find(adatto) || TIPI_GANCIO.find((t) => !tipiUsati.has(t.id)) || TIPI_GANCIO[0]).id;
    }
    tipiUsati.add(tipo);
    let parola = parolaMaiuscola(a.parola_cta);
    if (paroleUsate.has(parola)) parola = '';
    if (parola) paroleUsate.add(parola);
    let perche = testo(a.perche);
    if (perche && out.some((o) => o.perche && somiglianzaParole(o.perche, perche) >= 0.6)) perche = '';
    const immagine = testo(a.immagine, 160).replace(/^(?:è\s+)?come\s+/iu, '');
    // Le cose promesse dal gancio «Lista». Se non ci sono tutte, il numero si
    // toglie dal gancio e dal titolo: lo script non può mantenerlo.
    const elenco = tipo === 'lista' && Array.isArray(a.elenco) ? a.elenco.map((x) => testo(x, 120)).filter((x) => contaParole(x) >= 2).slice(0, 4) : [];
    const promesse = Math.max(quanteCose(gancio), quanteCose(testo(a.titolo, 120)));
    const mantenute = promesse === 0 || elenco.length >= promesse;
    let titolo = testo(a.titolo, 120) || gancio;
    if (!mantenute) {
      gancio = senzaNumeroDiCose(gancio);
      titolo = senzaNumeroDiCose(titolo);
    }
    out.push({
      titolo,
      tipo_gancio: tipo,
      gancio,
      idea: testo(a.idea),
      perche,
      errore: tipo === 'negativo' ? testo(a.errore) : '',
      azione,
      parola_cta: parola,
      ...(mantenute && promesse > 0 ? { elenco: elenco.slice(0, promesse) } : {}),
      ...(immagine && !out.some((o) => o.immagine && stessoParagone(o.immagine, immagine)) ? { immagine } : {}),
    });
  }
  return out;
}

// ── Doppioni nel lotto ──

export interface PezziScript {
  gancio: string;
  azione: string;
  cta: string;
  /**
   * Prova delle dieci generazioni (10/12/2026): il titolo, perché due script
   * dello stesso lotto non si chiamino tutti «Come si svolge l'ecografia».
   */
  titolo?: string;
  /**
   * Revisione v7: la tesi dello script (la RISPOSTA), passata agli altri
   * del lotto perché non la contraddicano («la scelta del cuscino» contro
   * «Il tuo cuscino forse non c'entra nulla»).
   */
  tesi?: string;
  /**
   * Prova dal vivo dell'08/12/2026 sera: il «perché succede» dell'angolo,
   * passato agli altri script del lotto perché non spieghino con lo stesso
   * meccanismo. Va confrontato dal modello: lo stesso perché detto con altre
   * parole ha in comune due parole su nove, quanto due perché diversi.
   */
  perche?: string;
  /** Il paragone scelto con l'angolo: negli altri script non si riusa. */
  paragone?: string;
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
export function pezziDelloScript(sezioni: SezioneTesto[], titolo?: unknown): PezziScript {
  const lista = Array.isArray(sezioni) ? sezioni : [];
  const t = String(titolo ?? '').trim();
  return {
    gancio: sezioneDi(lista, 'GANCIO') || String(lista[0]?.testo ?? '').trim(),
    azione: sezioneDi(lista, 'AZIONE'),
    cta: sezioneDi(lista, 'CTA') || String(lista[lista.length - 1]?.testo ?? '').trim(),
    tesi: [sezioneDi(lista, 'RISPOSTA'), sezioneDi(lista, 'SPIEGAZIONE')].filter(Boolean).join(' ').slice(0, 700),
    ...(t ? { titolo: t } : {}),
  };
}

// ── Tesi in contrasto nel lotto (revisione v7) ──
//
// Note v7, lotto da cinque sulla cervicale: uno script metteva tra i motivi
// «la scelta del cuscino», un altro apriva con «Il tuo cuscino forse non
// c'entra nulla». Qui le cose che uno script dice «non c'entrano» si cercano
// negli altri.

const NEGA_COSA = [
  // «il tuo cuscino (forse) non c'entra», «il cuscino non è il problema»
  String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:il\s+|lo\s+|la\s+|l['’]\s*|i\s+|gli\s+|le\s+|tuo\s+|tua\s+|tuoi\s+|tue\s+)(?:tuo\s+|tua\s+|tuoi\s+|tue\s+)?([a-zA-ZÀ-ÖØ-öø-ɏ]{4,})\s+(?:forse\s+|spesso\s+|quasi\s+mai\s+|di\s+solito\s+|davvero\s+)?non\s+(?:c['’]entra(?:no)?|è\s+(?:il\s+problema|la\s+causa|il\s+colpevole|colpa\s+sua)|sono\s+(?:il\s+problema|la\s+causa|i\s+colpevoli)|conta|contano|dipende)`,
  // «non è colpa del cuscino», «non dipende dal cuscino»
  String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])non\s+(?:è|sono)\s+(?:colpa|causa|merito)\s+(?:del|della|dello|dei|delle|degli|di)\s+(?:tuo\s+|tua\s+|tuoi\s+|tue\s+)?([a-zA-ZÀ-ÖØ-öø-ɏ]{4,})`,
  String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])non\s+dipende\s+(?:dal|dalla|dallo|dai|dalle|dagli|da)\s+(?:tuo\s+|tua\s+|tuoi\s+|tue\s+)?([a-zA-ZÀ-ÖØ-öø-ɏ]{4,})`,
  // «non è il cuscino», «non è il materasso il problema»
  String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])non\s+è\s+(?:il\s+|lo\s+|la\s+|l['’]\s*)(?:tuo\s+|tua\s+)?([a-zA-ZÀ-ÖØ-öø-ɏ]{4,})(?:\s+(?:il\s+problema|la\s+causa|il\s+colpevole))?(?=[\s,.!?:;]|$)`,
  // «dimentica il cuscino», «lascia perdere il cuscino»
  String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:dimentica|lascia\s+perdere|scorda(?:ti)?)\s+(?:il\s+|lo\s+|la\s+|l['’]\s*|i\s+|gli\s+|le\s+)(?:tuo\s+|tua\s+)?([a-zA-ZÀ-ÖØ-öø-ɏ]{4,})`,
  // Note revisione v9: «Spesso il motivo non è una cattiva posizione, ma…»
  // contro «non è colpa del cuscino, ma della posizione che mantieni per ore».
  String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:il\s+motivo|la\s+causa|il\s+problema|la\s+colpa|il\s+colpevole|l['’]\s*origine)\s+(?:spesso\s+|forse\s+|quasi\s+mai\s+|di\s+solito\s+|vero\s+|vera\s+)?non\s+è\s+(?:un\s+|una\s+|un['’]\s*|il\s+|lo\s+|la\s+|l['’]\s*)(?:tuo\s+|tua\s+)?(?:(?:cattiv|brutt|sbagliat|scorrett|pessim)[aoie]\s+)?([a-zA-ZÀ-ÖØ-öø-ɏ]{4,})`,
].map((r) => new RegExp(r, 'giu'));

// Parole che dopo «non è il / la …» non sono una cosa del discorso.
const NON_COSE = new Set(['problema', 'causa', 'colpevole', 'momento', 'caso', 'modo', 'punto', 'tempo', 'motivo', 'vero', 'solo', 'primo', 'unico', 'fatto', 'dolore']);

/**
 * La radice di una parola per il confronto fra script: la parola senza le
 * vocali finali. Prova dal vivo del 09/12/2026: con le prime 5 lettere «forma»
 * del cuscino era «formando» una corazza, e lo script si riscriveva per niente.
 * Così «cuscino» e «cuscini», «fianco» e «fianchi», «faccia» e «facce» restano
 * la stessa cosa, «forma» e «formando» no.
 */
function radice(parola: string): string {
  const r = parola.replace(/[aeiou]+$/u, '').replace(/([cg])h$/u, '$1');
  return r.length >= 3 ? r : parola;
}

/** Le cose che il testo dice che «non c'entrano»: radice → parola com'è scritta. */
function coseNegateConParola(testo: unknown): Map<string, string> {
  const t = String(testo ?? '');
  const out = new Map<string, string>();
  for (const re of NEGA_COSA) {
    for (const m of t.matchAll(re)) {
      const w = piano(m[1] || '');
      if (w.length >= 4 && !NON_COSE.has(w) && !PAROLE_VUOTE.has(w) && !out.has(radice(w))) out.set(radice(w), String(m[1]).toLocaleLowerCase('it'));
    }
  }
  return out;
}

/** Le cose che il testo dice che «non c'entrano» (radici: «cuscin» per cuscino e cuscini). */
export function coseNegate(testo: unknown): string[] {
  return [...coseNegateConParola(testo).keys()];
}

const IN_PAROLE: Record<number, string> = { 2: 'due', 3: 'tre', 4: 'quattro', 5: 'cinque' };
/** Perché `testo` contraddice uno degli `altri` (vuoto se non lo fa): cose negate da una parte e dette dall'altra. */
export function contraddizioniCon(testo: unknown, altri: Array<{ testo: unknown; nome?: string }>): string[] {
  const t = String(testo ?? '');
  const mieNegate = coseNegateConParola(t);
  const parole = (x: string) => new Set(piano(x).split(/[^a-zA-ZÀ-ÖØ-öø-ɏ]+/u).filter((w) => w.length >= 4).map(radice));
  const mie = parole(t);
  const perche: string[] = [];
  for (const a of Array.isArray(altri) ? altri : []) {
    const at = String(a?.testo ?? '');
    if (!at.trim()) continue;
    const loro = parole(at);
    const loroNegate = coseNegateConParola(at);
    for (const [r, w] of mieNegate) {
      if (loro.has(r) && !loroNegate.has(r)) perche.push(`dice che «${w}» non c'entra, ma ${a.nome || 'un altro script del lotto'} lo mette fra le cause`);
    }
    for (const [r, w] of loroNegate) {
      if (mie.has(r) && !mieNegate.has(r)) perche.push(`parla di «${w}», ma ${a.nome || 'un altro script del lotto'} dice che non c'entra`);
    }
    const [f, fa] = [fasiContate(t), fasiContate(at)];
    if (f && fa && f !== fa) perche.push(`conta ${IN_PAROLE[f]} fasi, ma ${a.nome || 'un altro script del lotto'} ne conta ${IN_PAROLE[fa]}`);
  }
  return [...new Set(perche)];
}

/**
 * Gli script del lotto che contraddicono uno di quelli prima: sono quelli da
 * riscrivere (come i doppioni). `testi` è il parlato intero di ogni script.
 */
export function contraddizioniNelLotto(testi: unknown[]): { indice: number; perche: string[] }[] {
  const lista = (Array.isArray(testi) ? testi : []).map((x) => String(x ?? ''));
  const out: { indice: number; perche: string[] }[] = [];
  for (let j = 1; j < lista.length; j++) {
    const perche = contraddizioniCon(lista[j], lista.slice(0, j).map((testo, k) => ({ testo, nome: `lo script ${k + 1}` })));
    if (perche.length) out.push({ indice: j, perche });
  }
  return out;
}

/** La parola da scrivere nei commenti: quella in MAIUSCOLO o quella dopo «scrivi». */
export function parolaDellaCta(cta: unknown): string {
  const t = String(cta ?? '');
  const maiuscola = t.match(/(?<![a-zA-ZÀ-ÖØ-öø-ɏ])[A-ZÀÈÉÌÒÙ]{3,}(?![a-zA-ZÀ-ÖØ-öø-ɏ])/u)?.[0];
  if (maiuscola && maiuscola !== 'CTA') return parolaMaiuscola(maiuscola);
  const dopo = t.match(/\bscriv[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:la\s+parola\s+)?[«"“']?([a-zA-ZÀ-ÖØ-öø-ɏ]{3,})/iu)?.[1];
  return dopo ? parolaMaiuscola(dopo) : '';
}

// Prova delle dieci generazioni (10/12/2026), lotti da cinque sull'ecografia:
// in 2 lotti su 10 tre script si chiamavano «Come si svolge l'ecografia», e
// «porta i referti precedenti» tornava in 3 caselle «Cosa aspettarti» su 5.
// Il controllo del lotto guardava gancio, gesto e parola della CTA, non il
// titolo né la cosa da portare.

/** Due titoli quasi uguali: le stesse parole, o quattro su cinque di quelle che contano. */
export function titoliQuasiUguali(a: unknown, b: unknown): boolean {
  const pulito = (s: unknown) => piano(String(s ?? '')).replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/gu, ' ').trim();
  const pa = pulito(a);
  const pb = pulito(b);
  if (!pa || !pb) return false;
  return pa === pb || somiglianzaParole(pa, pb) >= 0.8;
}

const COSE_DA_PORTARE: [RegExp, string][] = [
  [/(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])refert[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu, 'i referti'],
  [/(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:esami\s+(?:precedent|già|fatt|recent|del\s+sangue)[a-zA-ZÀ-ÖØ-öø-ɏ]*|analisi)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu, 'gli esami già fatti'],
  [/(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:farmac|medicin)[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu, "l'elenco dei farmaci"],
  [/(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:impegnativ|ricett|prescrizion)[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu, "l'impegnativa"],
  [/(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:tessera\s+sanitaria|document[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu, 'i documenti'],
];
const VERBO_PORTARE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:port[aio][a-zA-ZÀ-ÖØ-öø-ɏ]*|tieni\s+pront[a-zA-ZÀ-ÖØ-öø-ɏ]*|prepar[a-zA-ZÀ-ÖØ-öø-ɏ]*|ricordat[a-zA-ZÀ-ÖØ-öø-ɏ]*|abbi\s+con\s+te|metti\s+in\s+borsa)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

/** Le cose da portare alla visita che una casella AZIONE nomina («porta i referti e l'elenco dei farmaci»). */
export function coseDaPortare(azione: unknown): string[] {
  const out: string[] = [];
  for (const f of String(azione ?? '').match(/[^.!?\n]+[.!?]*/gu) || []) {
    if (!VERBO_PORTARE.test(f)) continue;
    for (const [re, nome] of COSE_DA_PORTARE) if (re.test(f) && !out.includes(nome)) out.push(nome);
  }
  return out;
}

// Prova dal vivo del 16/12/2026, PR #60: in 3 lotti su 5 due script dicevano
// quasi la stessa cosa con un altro titolo («Due momenti chiave» e «Cosa
// controlliamo prima di iniziare»: tutti e due i parametri dell'ecografo). Si
// confrontano le parole che gli altri script del lotto non usano: «schermo»,
// «tessuti» e «immagini» in un lotto sull'ecografia le dicono tutti.
const STESSA_COSA = 0.27;
/** Così comincia il motivo: chi riscrive deve cambiare argomento, non parole. */
export const RACCONTA_LA_STESSA_COSA = 'racconta la stessa cosa';
const PAROLE_DI_TUTTI = new Set(['ogni', 'singo', 'nostr', 'essen', 'tutto', 'tutti', 'tutte', 'durante', 'duran', 'davve', 'detta', 'cosa', 'cose', 'centr', 'studi', 'medic', 'speci', 'sempr', 'subit', 'serve', 'fonda', 'impor', 'senza', 'dell', 'della', 'nella', 'sulla', 'dalla']);
// Quando il tema è un esame, due script possono parlare dello stesso punto con
// parole tutte diverse («mantenere una postura stabile» e «fermare un attimo il
// respiro»): per i punti che tornano sempre si contano le parole di quel punto.
const E_UN_ESAME = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:ecograf|scansion|sonda|immagin[ei]|esame|risonanza|radiograf)/iu;
const PUNTI_DI_UN_ESAME: { parole: RegExp; volte: number }[] = [
  { parole: /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:stabil|immobil|trattien|trattener|respir|postur|ferm(?:o|a|i|are|arsi|arti)(?![a-zA-ZÀ-ÖØ-öø-ɏ]))/giu, volte: 3 },
  { parole: /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])gel(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, volte: 2 },
  { parole: /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:parametr|calibr|configur|frequenz|impostazion|regolazion)/giu, volte: 3 },
];
// «Tre momenti compongono la tua ecografia» e «Ecco due fasi dell'ecografia»
// nello stesso lotto: lo stesso elenco, e con due numeri diversi.
const FASI_CONTATE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(due|tre|quattro|cinque|[2-5])\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+)?(?:fasi|momenti|passaggi|tappe|step)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
/** Quante fasi dice che ha l'esame o la visita (0 se non lo dice). */
function fasiContate(t: unknown): number {
  const n = FASI_CONTATE.exec(String(t ?? ''))?.[1]?.toLocaleLowerCase('it') || '';
  return n ? QUANTE[n] || Number(n) || 0 : 0;
}
function stessoPuntoDellEsame(a: PezziScript, b: PezziScript): boolean {
  const [ta, tb] = [a, b].map((p) => [p.titolo, p.gancio, p.tesi].filter(Boolean).join(' '));
  if (!E_UN_ESAME.test(ta) || !E_UN_ESAME.test(tb)) return false;
  const quante = (t: string, r: RegExp) => (t.match(r) || []).length;
  return PUNTI_DI_UN_ESAME.some((x) => quante(ta, x.parole) >= x.volte && quante(tb, x.parole) >= x.volte)
    || (fasiContate(ta) > 0 && fasiContate(tb) > 0);
}
function paroleDelRacconto(p: PezziScript): Set<string> {
  return new Set(radici([p.titolo, p.gancio, p.tesi].filter(Boolean).join(' ')).filter((w) => w.length > 3 && !PAROLE_DI_TUTTI.has(w)));
}

/** Gli `altri` script del lotto che raccontano la stessa cosa di `nuovo`, anche con un titolo diverso. Serve il testo vero: un angolo, che è una frase, non si confronta. */
export function raccontaLaStessaCosa(nuovo: PezziScript, altri: PezziScript[]): PezziScript[] {
  const mie = paroleDelRacconto(nuovo);
  const lista = (Array.isArray(altri) ? altri : []).filter(Boolean).map((a) => ({ a, parole: paroleDelRacconto(a) })).filter((x) => x.parole.size >= 14);
  if (mie.size < 14 || lista.length === 0) return [];
  const quanti = (w: string) => (mie.has(w) ? 1 : 0) + lista.filter((x) => x.parole.has(w)).length;
  const diTutti = (w: string) => lista.length >= 2 && quanti(w) >= Math.max(3, Math.ceil((lista.length + 1) * 0.6));
  const proprie = (s: Set<string>) => [...s].filter((w) => !diTutti(w));
  const m = proprie(mie);
  return lista.filter(({ a, parole }) => {
    const loro = proprie(parole);
    const comuni = m.filter((w) => parole.has(w)).length;
    return stessoPuntoDellEsame(nuovo, a) || comuni >= 5 && comuni / Math.max(1, Math.min(m.length, loro.length)) >= (lista.length >= 2 ? STESSA_COSA : 0.5);
  }).map((x) => x.a);
}

/** Perché `nuovo` è un doppione di uno degli `altri` (vuoto se non lo è). */
export function doppioneDi(nuovo: PezziScript, altri: PezziScript[]): string[] {
  const perche: string[] = [];
  const mieDaPortare = coseDaPortare(nuovo.azione);
  for (const a of raccontaLaStessaCosa(nuovo, altri)) perche.push(`${RACCONTA_LA_STESSA_COSA} di «${a.titolo || a.gancio}»`);
  const mieiParagoni = paragoniDi(nuovo.tesi);
  for (const a of Array.isArray(altri) ? altri : []) {
    if (!a) continue;
    const paragone = mieiParagoni.find((p) => [a.paragone || '', ...paragoniDi(a.tesi)].some((q) => q && stessoParagone(p, q)));
    if (paragone) perche.push(`usa lo stesso paragone di «${a.titolo || a.gancio}» («${paragoneCorto(paragone)}»)`);
    if (nuovo.titolo && a.titolo && titoliQuasiUguali(nuovo.titolo, a.titolo)) {
      perche.push(`il titolo è quasi uguale a «${a.titolo}»`);
    }
    const stesse = mieDaPortare.filter((c) => coseDaPortare(a.azione).includes(c));
    if (stesse.length) {
      perche.push(`l'azione dice di nuovo di portare ${stesse.length === 1 ? stesse[0] : `${stesse.slice(0, -1).join(', ')} e ${stesse[stesse.length - 1]}`}`);
    }
    if (nuovo.gancio && a.gancio && giaDetto({ gancio: nuovo.gancio }, [{ gancio: a.gancio }]).length > 0) {
      perche.push(`il gancio è quasi uguale a «${a.gancio}»`);
    }
    // Solo il gesto: la frase di cautela è la stessa in ogni azione.
    const gesto = gestoDellAzione(nuovo.azione);
    const gestoAltro = gestoDellAzione(a.azione);
    if (gesto && gestoAltro && somiglianzaParole(gesto, gestoAltro) >= 0.6) {
      perche.push(`l'azione è quasi uguale a «${gestoAltro}»`);
    }
    // Prova dal vivo dell'08/12/2026: «Scrivi SPALLA nei commenti e ti spiego
    // cosa fare» era «la stessa chiusura» di «Scrivi COLLO…». Con due parole
    // diverse da commentare la chiusura è diversa: il resto della frase si
    // confronta solo quando una delle due non ha la parola.
    const p = parolaDellaCta(nuovo.cta);
    const pa = parolaDellaCta(a.cta);
    const stessaFrase = (!p || !pa) && !!nuovo.cta && !!a.cta && giaDetto({ cta: nuovo.cta }, [{ cta: a.cta }]).length > 0;
    if ((p && p === pa) || stessaFrase) {
      perche.push(`la chiusura è la stessa di «${a.cta}»${p && p === pa ? ` (parola ${p})` : ''}`);
    }
  }
  return [...new Set(perche)];
}

// Prova dal vivo del 16/12/2026, PR #60: cinque visite cardiologiche chieste
// una dopo l'altra, e in quattro la stessa spiegazione, parola per parola. Gli
// altri contenuti arrivavano al modello, ma nessuno guardava le frasi.
// Fuori le frasi che devono esserci in ogni script: «chiedi quando prenoti» e
// «solo il dermatologo può dirti cos'è».
const FRASE_DI_SERVIZIO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:(?:chied|prenot|contatt|segreteri)[a-zA-ZÀ-ÖØ-öø-ɏ]*|(?:solo|soltanto)\s+(?:il|lo|la|un|uno|una|l['’]|un['’])\s*[^.!?]{3,60}?(?:può|possono|sa)(?![a-zA-ZÀ-ÖØ-öø-ɏ]))/iu;

/** Le frasi di RISPOSTA e SPIEGAZIONE che un reel recente ha già detto quasi uguali, col titolo di quel reel. */
export function frasiGiaDette(sezioni: SezioneTesto[], ultimi: ContenutoPrecedente[]): { frase: string; titolo: string }[] {
  const lista = Array.isArray(sezioni) ? sezioni : [];
  const reel = (Array.isArray(ultimi) ? ultimi : []).filter((u) => u?.formato === 'reel' && u.tesi);
  if (!reel.length) return [];
  const spezza = (t: unknown) => (String(t ?? '').match(/[^.!?\n]+[.!?]*/gu) || []).map((f) => f.trim());
  const dette = reel.flatMap((u) => spezza(u.tesi).map((f) => ({ titolo: String(u.titolo || 'un reel recente'), parole: new Set(radici(f)) }))).filter((x) => x.parole.size >= 5);
  const out: { frase: string; titolo: string }[] = [];
  for (const frase of [sezioneDi(lista, 'RISPOSTA'), sezioneDi(lista, 'SPIEGAZIONE')].flatMap(spezza)) {
    const mie = new Set(radici(frase));
    if (mie.size < 5 || FRASE_DI_SERVIZIO.test(frase)) continue;
    const uguale = dette.find((d) => [...mie].filter((w) => d.parole.has(w)).length / Math.max(mie.size, d.parole.size) >= 0.75);
    if (uguale) out.push({ frase, titolo: uguale.titolo });
  }
  return out;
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

/**
 * Revisione v7: gli script del lotto da riscrivere, doppioni e tesi in
 * contrasto insieme (uno script dice che il cuscino non c'entra, un altro lo
 * mette fra le cause). Uno script compare una volta sola, con tutti i motivi.
 * `parlati` è il parlato intero di ogni script, nello stesso ordine di `lotto`.
 */
export function daRiscrivereNelLotto(lotto: PezziScript[], parlati: unknown[]): { indice: number; perche: string[] }[] {
  const motivi = new Map<number, string[]>();
  const aggiungi = (indice: number, perche: string[]) => motivi.set(indice, [...new Set([...(motivi.get(indice) || []), ...perche])]);
  for (const d of doppioniNelLotto(lotto)) aggiungi(d.indice, d.perche);
  for (const c of contraddizioniNelLotto(parlati)) aggiungi(c.indice, c.perche);
  return [...motivi.entries()].sort((a, b) => a[0] - b[0]).map(([indice, perche]) => ({ indice, perche }));
}

// ── Script non arrivati (revisione v7) ──
//
// Note v7: «al primo tentativo lo script non è arrivato e la pagina non ha
// detto niente», e in un lotto «1 script su 5 non sono usciti». Uno script
// vuoto o illeggibile si chiede di nuovo da solo; le troppe richieste, il
// tempo scaduto, la configurazione e l'accesso no (riprovare non serve o
// peggiora).

const NON_RIPROVARE = /troppe\s+richieste|too\s+many|rate.?limit|\b429\b|quota|resource_exhausted|non\s+è\s+configurat|configurazione|non\s+autorizzat|\bjwt\b|due\s+minuti|timeout|nessuna\s+risposta\s+dopo|scrivi\s+di\s+cosa/iu;

/** Se uno script che non è arrivato (errore o risposta vuota) si può chiedere di nuovo da solo. */
export function scriptDaRiprovare(errore: unknown): boolean {
  // deno-lint-ignore no-explicit-any
  const e = errore as any;
  const stato = Number(e?.context?.status ?? e?.status ?? 0);
  if (stato === 429 || stato === 401 || stato === 403) return false;
  const testo = errore instanceof Error ? `${errore.name} ${errore.message}` : typeof errore === 'string' ? errore : String(e?.message ?? e?.error ?? '');
  // Risposta vuota, senza nessun messaggio: si riprova.
  if (!testo.trim()) return true;
  return !NON_RIPROVARE.test(testo);
}

/**
 * Revisione v7: gli avvisi in testa ai risultati, con la frase «Ho riscritto
 * la tua richiesta: …» quando la richiesta aveva promesse o la storia di un
 * paziente col risultato (la pagina non diceva di averla cambiata). Senza
 * doppioni, e senza l'avviso della promozione quando c'è già quella frase.
 */
export function avvisiConRichiesta(avvisi: string[], tema: string, sanitario: boolean): string[] {
  const tutti = [...new Set([...avvisiDellaRichiesta(tema, sanitario), ...(Array.isArray(avvisi) ? avvisi : [])].filter((a) => typeof a === 'string' && a.trim()))];
  // Prova del 10/12/2026: la diagnosi da soli e i dati che il Kit non ha
  // hanno un loro «Ho riscritto…», che non dice niente della promozione.
  const riscritta = tutti.some((a) => a.startsWith('Ho riscritto la tua richiesta') && a.includes('profilo sanitario'));
  return riscritta ? tutti.filter((a) => a !== AVVISO_PROMOZIONE) : tutti;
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

// Prova delle 10 generazioni (08/12/2026): due ganci «Due abitudini serali…»
// ne spiegavano una sola. Un gancio che promette un numero di cose chiede
// che lo script arrivi alla seconda: se dopo il gancio non c'è nessun segno
// di una seconda cosa («la seconda», «l'altra», «poi c'è»…), va rivisto.
// Prova dal vivo del 16/12/2026: «Tre passaggi fondamentali», «Tre momenti
// della giornata», «Le tre parti della tua ecografia» non si vedevano (parole
// fuori dall'elenco), e nessuno dei quattro script diceva quali fossero. Il
// genere serve per togliere il numero («Tre passaggi» → «I passaggi»).
const COSE_CONTATE: [string, 'i' | 'gli' | 'le'][] = [
  [String.raw`abitudin[ei]`, 'le'], [String.raw`error[ei]`, 'gli'], ['cose', 'le'], [String.raw`segnal[ei]`, 'i'], [String.raw`motiv[oi]`, 'i'], [String.raw`esercizi[o]?`, 'gli'],
  [String.raw`trucc?h?[oi]`, 'i'], [String.raw`gest[oi]`, 'i'], [String.raw`regol[ae]|regole`, 'le'], [String.raw`caus[ae]`, 'le'], [String.raw`consigl[io]+`, 'i'], ['mod[oi]', 'i'],
  [String.raw`sbagli[o]?`, 'gli'], ['mosse', 'le'], ['passi', 'i'], [String.raw`passaggi`, 'i'], ['momenti', 'i'], ['fasi', 'le'], ['parti', 'le'], ['dettagli', 'i'],
  ['aspetti', 'gli'], ['elementi', 'gli'], ['ragioni', 'le'], ['punti', 'i'], ['domande', 'le'], ['indicazioni', 'le'], ['informazioni', 'le'], ['accorgimenti', 'gli'],
  ['verità', 'le'], ['segreti', 'i'], ['falsi\\s+miti', 'i'], ['miti', 'i'], ['curiosità', 'le'], ['controlli', 'i'], ['attenzioni', 'le'],
];
const NOMI_CONTATI = COSE_CONTATE.map(([n]) => n).join('|');
const NUMERO_DI_COSE = new RegExp(String.raw`(^|[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}])(due|tre|quattro|cinque|[2-5])\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+)?(${NOMI_CONTATI})(?![a-zA-ZÀ-ÖØ-öø-ɏ])`, 'iu');
const QUANTE: Record<string, number> = { due: 2, tre: 3, quattro: 4, cinque: 5 };
const SECONDA_COSA = /(^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:second[oaie]|terz[oaie]|quart[oaie]|l['’]altr[oaie]|gli\s+altri|le\s+altre|poi\s+c['’]è|e\s+poi|in\s+più|inoltre|infine|per\s+ultim[oa]|anche\s+(?:la|il|lo|l['’])|numero\s+(?:due|2)|ultim[oaie]|seguit[oaie]\s+da[a-zA-ZÀ-ÖØ-öø-ɏ]*|(?:continua|prosegue|si\s+conclude|si\s+chiude|termina|finisce)\s+con)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
// «L'esame unisce l'accoglienza iniziale, l'applicazione del gel e la lettura
// delle immagini»: le tre cose sono dette, anche senza numerarle.
const ARTICOLO = String.raw`(?:(?:il|lo|la|i|gli|le|un|uno|una|del|dello|della|dei|degli|delle)\s+|(?:l|un|dell)['’]\s*)`;
const IN_FILA = new RegExp(String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])${ARTICOLO}[a-zA-ZÀ-ÖØ-öø-ɏ][^.!?,;:]*,\s+(?:poi\s+)?${ARTICOLO}[a-zA-ZÀ-ÖØ-öø-ɏ][^.!?]*?(?:,|\s+e)\s+(?:infine\s+)?${ARTICOLO}[a-zA-ZÀ-ÖØ-öø-ɏ]`, 'iu');

/** Quante cose promette una frase («tre passaggi» → 3), altrimenti 0. */
export function quanteCose(frase: unknown): number {
  const n = NUMERO_DI_COSE.exec(String(frase ?? ''))?.[2]?.toLocaleLowerCase('it') || '';
  return n ? QUANTE[n] || Number(n) || 0 : 0;
}

/**
 * Il numero promesso dal gancio o dal titolo («due abitudini») se lo script non
 * arriva alla seconda cosa, altrimenti ''.
 */
export function numeroNonMantenuto(sezioni: SezioneTesto[], titolo?: unknown): string {
  const m = NUMERO_DI_COSE.exec(sezioneDi(sezioni, 'GANCIO')) || NUMERO_DI_COSE.exec(String(titolo ?? ''));
  if (!m) return '';
  const resto = (Array.isArray(sezioni) ? sezioni : []).filter((x) => !eSezione(x.nome, 'GANCIO') && !eSezione(x.nome, 'CTA')).map((x) => String(x.testo ?? '')).join(' ');
  return SECONDA_COSA.test(resto) || IN_FILA.test(resto) ? '' : m[0].replace(/^[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u, '').trim();
}

/**
 * Toglie il numero promesso: «Tre passaggi fondamentali compongono…» → «I
 * passaggi fondamentali compongono…», «Le tre parti» → «Le parti», «seguiamo
 * tre momenti» → «seguiamo dei momenti», «in tre fasi» → «in fasi».
 */
export function senzaNumeroDiCose(testo: unknown): string {
  const tutti = new RegExp(NUMERO_DI_COSE.source, 'giu');
  return String(testo ?? '').replace(tutti, (intero: string, prima: string, numero: string, nome: string, indice: number, t: string) => {
    const inizio = indice + prima.length;
    const davanti = t.slice(0, inizio);
    const resto = intero.slice(prima.length + numero.length).trimStart();
    const art = COSE_CONTATE.find(([n]) => new RegExp(`^(?:${n})$`, 'iu').test(nome))?.[1] || 'i';
    if (/(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:i|gli|le|dei|degli|delle|nei|negli|nelle|ai|agli|alle|sui|sugli|sulle|dai|dagli|dalle|quest[ei]|quell[ei]|quei|in|di|a|con|per|su|da|tuoi|tue|nostri|nostre)\s*$/iu.test(davanti)) return `${prima}${resto}`;
    if (!/[a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]/u.test(davanti) || /[.!?:«"“]\s*$/u.test(davanti)) return `${prima}${art.charAt(0).toLocaleUpperCase('it')}${art.slice(1)} ${resto}`;
    return `${prima}${art === 'i' ? 'dei' : art === 'gli' ? 'degli' : 'delle'} ${resto}`;
  });
}

/**
 * Lo script che promette un numero di cose e, dopo le correzioni, ancora non
 * le dice: il numero esce da titolo, parlato, testo a schermo e caption.
 */
export function scriptSenzaNumeroPromesso<T extends { nome: string; testo: string; testo_a_schermo?: string }>(
  script: { sezioni: T[]; caption: string; titolo: string },
): { sezioni: T[]; caption: string; titolo: string; tolto: string } {
  const tolto = numeroNonMantenuto(script.sezioni, script.titolo);
  if (!tolto) return { ...script, tolto: '' };
  return {
    sezioni: script.sezioni.map((x) => ({ ...x, testo: senzaNumeroDiCose(x.testo), ...(x.testo_a_schermo === undefined ? {} : { testo_a_schermo: senzaNumeroDiCose(x.testo_a_schermo) }) })),
    caption: senzaNumeroDiCose(script.caption),
    titolo: senzaNumeroDiCose(script.titolo),
    tolto,
  };
}

// ── Testo a schermo (prova dal vivo del 16/12/2026) ──

const FINE_MONCA = /(?:^|\s)(?:e|ed|o|ma|che|di|a|da|in|con|su|per|tra|fra|il|lo|la|i|gli|le|l['’]|un|uno|una|del|dello|della|dei|degli|delle|al|allo|alla|ai|alle|nel|nella|sul|sulla|se|come|quando|dove|cosa|perché|non|più|molto|ogni|tuo|tua|tuoi|tue|quanto|quanta)$/iu;

/** Un testo a schermo preso dal parlato: la prima frase se è corta, altrimenti il suo inizio fino a una pausa (al massimo sette parole). */
export function schermoDalParlato(testo: unknown, titolo?: unknown): string {
  const frase = (String(testo ?? '').match(/[^.!?\n]+[.!?]?/u)?.[0] || '').trim();
  const domanda = frase.endsWith('?') ? '?' : '';
  const nuda = frase.replace(/[.!?\s]+$/u, '');
  if (nuda && contaParole(nuda) <= 7) return `${nuda}${domanda}`;
  let migliore = '';
  for (const m of nuda.matchAll(/[,;:]\s+|\s+(?=(?:e|ed|ma|che|perché|quando|mentre|per|così)\s)/giu)) {
    const pezzo = nuda.slice(0, m.index).trim();
    const n = contaParole(pezzo);
    if (n >= 4 && n <= 7 && !FINE_MONCA.test(pezzo)) migliore = pezzo;
  }
  if (migliore) return `${migliore}${domanda}`;
  return String(titolo ?? '').trim();
}

/**
 * Nessuna sezione senza testo a schermo: chi guarda senza audio non vede
 * niente. Il gancio di due reel su cinque restava vuoto, perché la frase sul
 * parcheggio inventato si toglieva e al suo posto non andava niente.
 */
export function schermiPieni<T extends { nome: string; testo: string; testo_a_schermo?: string }>(sezioni: T[], titolo?: unknown): T[] {
  return sezioni.map((x) => {
    if (String(x.testo_a_schermo ?? '').trim() || !String(x.testo || '').trim()) return x;
    const parola = eSezione(x.nome, 'CTA') ? parolaDellaCta(x.testo) : '';
    const nuovo = parola ? `Scrivi ${parola} nei commenti` : schermoDalParlato(x.testo, titolo);
    return nuovo ? { ...x, testo_a_schermo: nuovo } : x;
  });
}

/**
 * Il testo a schermo che smentisce il parlato: «Non serve affatto a farti
 * rilassare» detto, «Non serve solo a farti rilassare» scritto.
 */
export function schermiCoerenti<T extends { testo: string; testo_a_schermo?: string }>(sezioni: T[]): T[] {
  return sezioni.map((x) => {
    const detto = String(x.testo || '');
    const schermo = String(x.testo_a_schermo ?? '');
    if (!/(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])non\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){1,2}(?:affatto|per\s+niente)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu.test(detto) || /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:solo|soltanto|solamente)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu.test(detto)) return x;
    const nuovo = schermo.replace(/((?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])non\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+)\s+(?:solo|soltanto|solamente)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu, '$1');
    return nuovo === schermo ? x : { ...x, testo_a_schermo: nuovo };
  });
}

// Prova dal vivo del 16/12/2026, PR #60: «Il gel trasparente non serve a far
// scorrere lo strumento» nel titolo, «non serve solo a fare scorrere lo
// strumento» detto: il titolo diceva il contrario.
const NON_SOLO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])non\s+([a-zA-ZÀ-ÖØ-öø-ɏ]+)\s+(?:solo|soltanto|solamente)\s+([^.!?,;:\n]{3,80})/giu;
function conSolo(testo: string, negazioni: { verbo: string; parole: Set<string> }[]): string {
  return testo.replace(/((?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])non\s+)([a-zA-ZÀ-ÖØ-öø-ɏ]+)(\s+)(?!(?:solo|soltanto|solamente|affatto|per\s+niente)(?![a-zA-ZÀ-ÖØ-öø-ɏ]))([^.!?,;:\n]{3,80})/giu, (m, non: string, verbo: string, spazio: string, resto: string) =>
    (negazioni.some((n) => n.verbo === piano(verbo) && radici(resto).some((w) => n.parole.has(w))) ? `${non}${verbo}${spazio}solo ${resto}` : m));
}

/** Il «non … solo …» detto a voce vale anche nel titolo e nel testo a schermo. */
export function soloAncheNelTitolo<T extends { testo: string; testo_a_schermo?: string }>(sezioni: T[], titolo: string): { sezioni: T[]; titolo: string } {
  const negazioni = [...sezioni.map((x) => String(x.testo || '')).join('\n').matchAll(NON_SOLO)].map((m) => ({ verbo: piano(m[1]), parole: new Set(radici(m[2])) }));
  if (!negazioni.length) return { sezioni, titolo };
  return {
    titolo: conSolo(titolo, negazioni),
    sezioni: sezioni.map((x) => {
      if (!x.testo_a_schermo) return x;
      const nuovo = conSolo(x.testo_a_schermo, negazioni);
      return nuovo === x.testo_a_schermo ? x : { ...x, testo_a_schermo: nuovo };
    }),
  };
}

// Prova dal vivo del 16/12/2026: «verifica le indicazioni sul digiuno da
// seguire nei giorni precedenti». Per un esame si sta a digiuno ore, non giorni.
const DIGIUNO_DI_GIORNI = /((?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])digiun[a-zA-ZÀ-ÖØ-öø-ɏ]*(?:\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+){0,4}?)\s+(?:nei|per\s+i|durante\s+i)\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+)?giorni\s+(?:precedenti|prima|che\s+precedono)(?:\s+(?:a|al|alla|all['’]|d(?:i|el|ella|ell['’])|il|la|l['’])\s*(?:esame|visita|controllo|ecografia))?(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu;

/** Il digiuno «nei giorni precedenti» diventa «prima dell'esame» (o della visita). */
export function senzaDigiunoDiGiorni(testo: unknown, tema: unknown = ''): string {
  const t = String(testo ?? '');
  const esame = /esam|ecograf|prelievo|analisi|risonanz|\btac\b|radiograf|gastroscop|colonscop/iu.test(`${tema} ${t}`);
  return t.replace(DIGIUNO_DI_GIORNI, `$1 prima ${esame ? "dell'esame" : 'della visita'}`);
}

// ── L'AZIONE che non dice cosa fare (prova dal vivo del 16/12/2026) ──

// «Il cardiologo esamina la tua storia clinica e guarda con attenzione ogni
// esame precedente»: racconta cosa fa il medico, chi ascolta non sa cosa fare.
const CHIEDE_A_CHI_ASCOLTA = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:puoi|potrai|devi|dovrai|ti\s+(?:consigli|invit|ricord|sugger|raccomand|chied|bast|convien|serv)[a-zA-ZÀ-ÖØ-öø-ɏ]*|ricord(?:a|ati|are)(?!\s+(?:sempre\s+)?che(?![a-zA-ZÀ-ÖØ-öø-ɏ]))|è\s+(?:bene|meglio|utile|importante)|non\s+(?:dimenticare|serve|aver[a-zA-ZÀ-ÖØ-öø-ɏ]*|sottovalutare)|cerca\s+di|prova\s+a)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
const SUBITO_UN_INVITO = /^(?:(?:e|ed|poi|quindi|così|allora|intanto|sempre|non|prima|subito|oggi|stasera|domani|domattina)\s+)*(?:prova|fai|resta|rimani|conta|nota|annota|osserva|guarda|ascolta|senti|metti|porta|portati|tieni|mantieni|gira|ruota|piega|inclina|abbassa|solleva|alza|appoggia|spingi|premi|allunga|stendi|stringi|apri|chiudi|respira|inspira|espira|cammina|cambia|scegli|bevi|mangia|sposta|segna|controlla|misura|ripeti|alterna|rilassa|muovi|accompagna|tocca|massaggia|usa|evita|comincia|inizia|lascia|scendi|sali|scrivi|scrivici|scrivimi|chiedi|chiedici|chiedimi|domanda|indossa|metti|togli|arriva|presentati|verifica|segnala|indica|comunica|racconta|raccontaci|raccontami|spiega|spiegaci|raccogli|prepara|segui|leggi|chiama|chiamaci|chiamami|contatta|contattaci|contattami|telefona|prenota|avvisa|avvisaci|informa|informati|informaci|di['’]|dicci|dimmi|elenca|fotografa|salva|conserva|consegna|mostra|mostraci|mostrami|confronta|organizza|programma|pianifica|dedica|prenditi|concediti|mettiti|sdraiati|siediti|alzati|fermati|muoviti|rilassati|girati|piegati|appoggiati|allungati|assicurati|parla|parlane|parlaci|parlami|rispondi|vieni|torna|cerca|crea|fissa|stabilisci|compila|stampa|aggiungi|riduci|aumenta|sostituisci|riempi|pesa|dormi|spegni|accendi)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

/** L'AZIONE dice a chi ascolta una cosa da fare? Vero anche se la sezione è vuota (lo dice già un altro controllo). */
export function azioneDiceCosaFare(azione: unknown): boolean {
  const t = String(azione ?? '').trim();
  if (!t) return true;
  for (const f of t.match(/[^.!?\n]+[.!?]*/gu) || []) {
    if (CHIEDE_A_CHI_ASCOLTA.test(f)) return true;
    const pezzi = f.trim().split(/[,;:]\s+/u);
    if (pezzi.some((x) => SUBITO_UN_INVITO.test(x.trim()))) return true;
    // «Quando arrivi in studio chiedi…», senza virgola.
    if (/^(?:quando|prima\s+d[a-zA-ZÀ-ÖØ-öø-ɏ]*|dopo|se|durante|appena|al|alla|per)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu.test(f.trim()) && f.trim().split(/\s+/u).some((_, k, a) => k >= 2 && SUBITO_UN_INVITO.test(a.slice(k).join(' ')) && !/^(?:e|ed|non|prima|sempre|così)$/iu.test(a[k]))) return true;
  }
  return false;
}

/** Su una visita o un esame, l'AZIONE che non dice cosa fare prende il suo testo a schermo («Porta tutti i vecchi esami»), o una frase vera dovunque. */
export function scriptConCosaFare<T extends { nome: string; testo: string; testo_a_schermo?: string }>(sezioni: T[]): T[] {
  return sezioni.map((x) => {
    if (!eSezione(x.nome, 'AZIONE') || azioneDiceCosaFare(x.testo)) return x;
    const schermo = String(x.testo_a_schermo ?? '').trim().replace(/[.!?]+$/u, '');
    const dallo = contaParole(schermo) >= 3 && SUBITO_UN_INVITO.test(schermo) ? `${schermo}.` : '';
    return {
      ...x,
      testo: conFraseInFondo(x.testo, dallo || 'Quando prenoti, chiedi se ti serve una preparazione particolare.'),
      ...(dallo || x.testo_a_schermo === undefined ? {} : { testo_a_schermo: 'Chiedi quando prenoti' }),
    };
  });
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
 * Vero se il testo ha già una frase di cautela («fatti vedere da un medico»,
 * «il tuo medico»…), con la stessa regola del semaforo: si chiede al semaforo
 * se un gesto messo davanti al testo resterebbe senza cautela.
 */
function haCautela(testo: string): boolean {
  return autotestSenzaCautela(`Prova questo. ${String(testo || '')}`).length === 0;
}

// Verbi all'imperativo con cui la sezione AZIONE propone qualcosa da fare da
// soli: più larghi di quelli del semaforo, perché nell'AZIONE ogni invito è un
// gesto per il paziente («resta seduto sul bordo del letto e conta fino a
// dieci»). Le parole della CTA (scrivi, commenta, prenota) non contano.
const IMPERATIVI_AZIONE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:prova|fai|resta|rimani|conta|nota|osserva|guarda|ascolta|senti|metti|porta|tieni|mantieni|gira|ruota|piega|inclina|abbassa|solleva|alza|appoggia|spingi|premi|allunga|stendi|stringi|apri|chiudi|respira|inspira|espira|cammina|cambia|scegli|bevi|sposta|segna|controlla|misura|ripeti|alterna|rilassa|muovi|accompagna|tocca|massaggia|usa|evita|comincia|inizia|lascia|scendi|sali|sdraiati|siediti|alzati|fermati|muoviti|rilassati|prenditi|mettiti|girati|piegati|appoggiati|allungati)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

// Rev8 (note revisione v6): la frase di cautela usciva dopo «annota ogni
// pasto», «osserva allo specchio dove la pelle è più sottile», le istruzioni
// per prenotare e un copione sulle criptovalute. Ora serve un gesto col corpo
// o un sintomo: i verbi che muovono sempre il corpo bastano da soli; quelli
// che possono voler dire altro («metti», «porta», «alza», «resta») valgono con
// una parte del corpo o una posizione; ogni altro invito vale solo se la
// sezione parla di un sintomo.
const MOVIMENTO_SEMPRE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:ruota|piega|inclina|solleva|allunga|stendi|respira|inspira|espira|cammina|ripeti|alterna|massaggia|muovi|sdraiati|siediti|alzati|muoviti|girati|piegati|appoggiati|allungati|stirati)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
const MOVIMENTO_COL_CORPO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:gira|metti|porta|tieni|mantieni|resta|rimani|apri|chiudi|abbassa|alza|appoggia|spingi|premi|stringi|sposta|tocca|accompagna|scendi|sali|rilassa|rilassati|fermati|mettiti|prova|fai)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
const CORPO_O_POSIZIONE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:test[ae]|coll[oi]|spall[ae]|schien[ae]|ginocch[a-zA-ZÀ-ÖØ-öø-ɏ]*|bracci[oa]|bracc[a-zA-ZÀ-ÖØ-öø-ɏ]*|gamb[ae]|ment[oa]|pied[ei]|cavigli[a-zA-ZÀ-ÖØ-öø-ɏ]*|anc[ae]|bacin[a-zA-ZÀ-ÖØ-öø-ɏ]*|gomit[oi]|pols[oi]|man[oi]|dit[ao]|lomba[a-zA-ZÀ-ÖØ-öø-ɏ]*|cervical[a-zA-ZÀ-ÖØ-öø-ɏ]*|muscol[a-zA-ZÀ-ÖØ-öø-ɏ]*|articola[a-zA-ZÀ-ÖØ-öø-ɏ]*|pancia|addom[a-zA-ZÀ-ÖØ-öø-ɏ]*|glute[a-zA-ZÀ-ÖØ-öø-ɏ]*|scapol[a-zA-ZÀ-ÖØ-öø-ɏ]*|mascell[a-zA-ZÀ-ÖØ-öø-ɏ]*|corpo|busto|sterno|petto|nuca|seduto|seduta|sdraiat[a-zA-ZÀ-ÖØ-öø-ɏ]*|in\s+piedi|supin[a-zA-ZÀ-ÖØ-öø-ɏ]*|pron[oa]|bordo\s+del\s+letto|sedia|muro|pavimento|a\s+terra|tappetino|posizione|respir[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
const SINTOMO_NELL_AZIONE = /\bdolor[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfastidi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bformicol[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bvertigin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcapogir[a-zA-ZÀ-ÖØ-öø-ɏ]*|\brigidit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bbrucior[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfitt[ae]\b|\bintorpid[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bgonfi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\birradi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsintom[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu;

/**
 * Vero se la sezione AZIONE propone al paziente un gesto col corpo, un test,
 * oppure un invito a fare qualcosa quando c'è un sintomo (rev8).
 */
export function azionePerIlPaziente(testo: unknown): boolean {
  // Revisione v7 (08/12/2026): la frase di cautela scritta dal modello
  // («Se il sintomo è nuovo…») contiene «sintomo» e faceva contare come
  // gesto anche «bevi un bicchiere d'acqua prima di ogni pasto». Le frasi
  // fisse non contano.
  const t = senzaGestiDiChiVisita(senzaFrasiFisse(String(testo ?? '')));
  return haAzionePerIlPaziente(t)
    || MOVIMENTO_SEMPRE.test(t)
    || (MOVIMENTO_COL_CORPO.test(t) && CORPO_O_POSIZIONE.test(t))
    || (IMPERATIVI_AZIONE.test(t) && SINTOMO_NELL_AZIONE.test(t));
}

/** Il testo senza la frase di cautela e quella sul medico (sono fisse, non dicono cosa chiede lo script). */
function senzaFrasiFisse(t: string): string {
  return t.split(FRASE_CAUTELA).join(' ').split(FRASE_MEDICO_FARMACI).join(' ').split(FRASE_MEDICO_CON_SOGGETTO).join(' ');
}

/** La cautela serve? Un gesto nell'AZIONE o un autotest che il semaforo vede, senza contare la cautela già scritta. */
function cautelaServe(sezioni: Array<{ nome: string; testo: string }>): boolean {
  const azione = sezioni.find((s) => eSezione(s.nome, 'AZIONE'));
  const tutto = senzaFrasiFisse(sezioni.map((s) => s.testo).join(' '));
  return (!!azione && azionePerIlPaziente(azione.testo)) || autotestSenzaCautela(tutto).length > 0;
}

/** Il testo senza la frase di cautela (e gli spazi in più). */
function senzaCautela(t: string): string {
  return t.split(FRASE_CAUTELA).join(' ').replace(/[ \t]{2,}/g, ' ').replace(/\s+([.!?])/g, '$1').replace(/^[ \t]+|[ \t]+$/gm, '').trim();
}

/**
 * Revisione v7 (08/12/2026): «la frase sul medico è ancora in fondo a ogni
 * script, anche dopo "bevi un bicchiere d'acqua prima di ogni pasto"». Il
 * modello la scriveva sempre (anche nella caption, dove lo chiedeva il
 * modello di JSON). Se lo script non chiede un gesto col corpo né parla di un
 * sintomo, la frase di cautela si toglie; se serve e manca, si aggiunge.
 */
export function cautelaSoloSeServe<T extends { nome: string; testo: string }>(sezioni: T[]): T[] {
  if (cautelaServe(sezioni)) return cautelaNellAzione(sezioni);
  return sezioni.map((s) => (s.testo.includes(FRASE_CAUTELA) ? { ...s, testo: senzaCautela(s.testo) } : s));
}

/** La stessa regola sulla caption: via la frase di cautela se lo script non la chiede, altrimenti captionConCautela. */
export function captionCautelaSoloSeServe(caption: string, opz: { conAzione?: boolean } = {}): string {
  const c = String(caption || '');
  if (opz.conAzione === true || autotestSenzaCautela(senzaFrasiFisse(c)).length > 0) return captionConCautela(c, opz);
  if (!c.includes(FRASE_CAUTELA)) return c;
  return c.split('\n').map((r) => (r.includes(FRASE_CAUTELA) ? senzaCautela(r) : r)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * La frase di cautela in fondo alla sezione AZIONE (o a quella prima della
 * CTA). Revisione v5: si aggancia alla presenza di un'azione per il paziente,
 * qualunque sia il tono o il tema (mancava nel reel Tecnico e in quello
 * sull'anno nuovo): oltre ai gesti che riconosce il semaforo, vale ogni invito
 * a fare qualcosa scritto nell'AZIONE. Non si aggiunge se lo script ha già una
 * cautela.
 */
export function cautelaNellAzione<T extends { nome: string; testo: string }>(sezioni: T[]): T[] {
  const tutto = sezioni.map((s) => s.testo).join(' ');
  const azione = sezioni.findIndex((s) => eSezione(s.nome, 'AZIONE'));
  const serve = (azione >= 0 && azionePerIlPaziente(sezioni[azione].testo)) || autotestSenzaCautela(tutto).length > 0;
  if (!serve || haCautela(tutto)) return sezioni;
  let i = azione;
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

/** Una frase messa nella caption prima della riga della CTA (👉), o in fondo. */
function fraseNellaCaption(caption: string, frase: string): string {
  const c = String(caption || '');
  const righe = c.split('\n');
  const i = righe.findIndex((r) => r.trim().startsWith('👉'));
  if (i < 0) return `${c.trim()}\n\n${frase}`;
  return [...righe.slice(0, i), frase, '', ...righe.slice(i)].join('\n');
}

/**
 * La stessa cautela nella caption, prima della riga della CTA (👉). Con
 * `conAzione` (lo script propone un gesto e la caption lo riprende) si mette
 * anche se il semaforo non riconosce il verbo.
 */
export function captionConCautela(caption: string, opz: { conAzione?: boolean } = {}): string {
  const c = String(caption || '');
  if (!c.trim()) return c;
  const serve = autotestSenzaCautela(c).length > 0 || (opz.conAzione === true && !haCautela(c));
  return serve ? fraseNellaCaption(c, FRASE_CAUTELA) : c;
}

/**
 * Farmaci o presidi nel parlato senza il rimando al medico (revisione v5,
 * bloccante): la frase fissa va in fondo alla prima sezione che li nomina.
 */
export function rimandoMedicoNelloScript<T extends { nome: string; testo: string }>(sezioniArrivate: T[]): T[] {
  // Revisione 16 (note v9): «Se te li ha indicati, continua a seguire le sue
  // indicazioni» prende il soggetto, e non si aggiunge la frase una seconda volta.
  // Prova degli 80 script (16/12/2026): dopo «porta l'elenco dei farmaci» la
  // frase non c'entra, e se l'ha scritta il modello si toglie.
  const arrivato = sezioniArrivate.map((s) => s.testo).join(' ');
  const sezioni = sezioniArrivate.map((s) => { const testo = senzaRimandoFuoriPosto(rimandoConSoggetto(s.testo), arrivato); return testo === s.testo ? s : { ...s, testo }; });
  const tutto = sezioni.map((s) => s.testo).join(' ').trim();
  if (!farmaciDaRimandare(tutto) || conRimandoMedico(tutto) === tutto) return sezioni;
  const i = sezioni.findIndex((s) => farmaciDaRimandare(s.testo));
  if (i < 0) return sezioni;
  return sezioni.map((s, k) => (k === i ? { ...s, testo: conRimandoMedico(s.testo) } : s));
}

/** Lo stesso rimando al medico nella caption, prima della riga della CTA; via se i farmaci sono solo l'elenco da portare. */
export function captionConRimandoMedico(caption: string): string {
  const c = senzaRimandoFuoriPosto(String(caption || ''));
  if (!farmaciDaRimandare(c) || conRimandoMedico(c.trim()) === c.trim()) return c;
  return fraseNellaCaption(c, fraseDelRimando(c));
}

// ── Diagnosi da soli e dati inventati nello script finito (prova del 10/12/2026) ──

/** Aggiunge una frase in fondo a un testo, col punto in mezzo. */
function conFraseInFondo(testo: string, frase: string): string {
  const t = String(testo || '').trim();
  return t ? `${t}${/[.!?]$/.test(t) ? '' : '.'} ${frase}` : frase;
}

/**
 * Lo script su una diagnosi chiesta da soli: i testi a schermo perdono «da
 * soli» e, se il parlato non dice chi valuta, in fondo all'AZIONE va la frase
 * col soggetto («solo il dermatologo può dirti cos'è»). In 5 script su 10 sul
 * melanoma il dermatologo non c'era.
 */
export function scriptConChiValuta<T extends { nome: string; testo: string; testo_a_schermo?: string }>(sezioni: T[], chi: string): T[] {
  const out = sezioni.map((s) => {
    if (s.testo_a_schermo === undefined) return s;
    const a = senzaDiagnosiDaSoli(s.testo_a_schermo);
    return a === s.testo_a_schermo ? s : { ...s, testo_a_schermo: a };
  });
  if (out.length === 0 || nominaChiValuta(out.map((s) => s.testo).join(' '), chi)) return out;
  const azione = out.findIndex((s) => eSezione(s.nome, 'AZIONE'));
  const cta = out.findIndex((s) => eSezione(s.nome, 'CTA'));
  const i = azione >= 0 ? azione : cta > 0 ? cta - 1 : out.length - 1;
  return out.map((s, k) => (k === i ? { ...s, testo: conFraseInFondo(s.testo, fraseChiValuta(chi)) } : s));
}

/**
 * Lo script senza le frasi sul parcheggio o su come si arriva che la
 * richiesta chiedeva e il Kit non ha (9 script su 10 col fisioterapista).
 * Dove si toglie, una volta sola, va «Per il parcheggio, chiedi le
 * indicazioni quando prenoti». Un titolo che lo nomina diventa
 * `titoloDiRiserva`.
 */
export function scriptSenzaDatiInventati<T extends { nome: string; testo: string; testo_a_schermo?: string }>(
  script: { sezioni: T[]; caption: string; titolo: string },
  mancanti: string[],
  kit: string,
  titoloDiRiserva: string,
): { sezioni: T[]; caption: string; titolo: string; tolte: boolean } {
  const togli = (x: string) => senzaDatiChiestiInventati(x, mancanti, kit);
  const rimando = fraseChiediDato(mancanti);
  const rimanda = (t: string) => (String(t || '').match(/[^.!?\n]+[.!?]*/gu) || [])
    .some((f) => fraseCheRimanda(f) && !/\?\s*$/u.test(f) && /parcheg|posteggi|indicazion|arriv/iu.test(f));
  const pulite = script.sezioni.map((s) => {
    const testo = togli(s.testo);
    const schermo = s.testo_a_schermo === undefined ? undefined : togli(s.testo_a_schermo);
    return { s, testo, schermo, cambiata: testo !== s.testo };
  });
  // Il rimando va una volta sola: nella sezione rimasta vuota (meglio
  // l'AZIONE), altrimenti nell'AZIONE o nella prima sezione toccata.
  const giaRimanda = script.sezioni.some((s) => rimanda(s.testo));
  const vuote = pulite.map((x, i) => (x.cambiata && !x.testo ? i : -1)).filter((i) => i >= 0);
  const toccate = pulite.map((x, i) => (x.cambiata ? i : -1)).filter((i) => i >= 0);
  const azione = (lista: number[]) => lista.find((i) => eSezione(pulite[i].s.nome, 'AZIONE'));
  const dove = giaRimanda && vuote.length === 0 ? -1 : (azione(vuote) ?? vuote[0] ?? azione(toccate) ?? toccate[0] ?? -1);
  const sezioni = pulite.map(({ s, testo, schermo }, i) => {
    if (testo === s.testo && schermo === s.testo_a_schermo) return s;
    const nuovo = i !== dove ? testo : eSezione(s.nome, 'CTA') ? `${rimando} ${testo}`.trim() : conFraseInFondo(testo, rimando);
    return { ...s, testo: nuovo, ...(schermo === undefined ? {} : { testo_a_schermo: schermo || (i === dove ? 'Chiedi quando prenoti' : schermoDalParlato(nuovo, togli(script.titolo))) }) };
  });
  const caption = togli(script.caption);
  const titolo = togli(script.titolo) !== script.titolo ? titoloDiRiserva : script.titolo;
  return { sezioni, caption, titolo, tolte: toccate.length > 0 || sezioni.some((x, i) => x !== script.sezioni[i]) || caption !== script.caption || titolo !== script.titolo };
}

// ── Avvisi sulla richiesta (in testa ai risultati) ──

/** Tema promozionale o regalo: si scrive la versione informativa (v4, v5). */
export const AVVISO_PROMOZIONE = 'Questo è un messaggio promozionale: per un sanitario va verificato. Ho scritto la versione informativa (cosa succede in visita, per chi è, come prenotare), senza prezzo, sconto, gratuità, regalo o scadenza.';

/**
 * Gli avvisi gialli sulla richiesta di chi scrive. Solo promozione o regalo:
 * l'avviso della promozione. Con promesse (guarigione, sedute, «senza
 * farmaci»), anche insieme alla promozione: la frase del semaforo che dice
 * cosa è stato tolto (v5: «Come guarire dall'ernia cervicale in 3 sedute senza
 * farmaci» diventava un altro titolo senza spiegazione). Mai due avvisi sulla
 * stessa cosa.
 */
export function avvisiDellaRichiesta(tema: string, sanitario: boolean): string[] {
  const t = String(tema || '');
  // Prova delle dieci generazioni (10/12/2026): «Come riconoscere un melanoma
  // da soli» si ribalta, e lo si dice.
  const d = sanitario ? diagnosiDaSoli(t)[0] : undefined;
  const diagnosi = d ? [avvisoDiagnosiDaSoli(d.parole, chiFaLaDiagnosi(t))] : [];
  const r = richiestaRiscritta(tema, sanitario);
  if (!r) return diagnosi;
  // Revisione v7 (08/12/2026): la storia di un paziente col risultato
  // riceveva l'avviso della promozione («Questo è un messaggio
  // promozionale»), e la pagina non diceva di aver cambiato la richiesta.
  // L'avviso della promozione resta solo quando c'è soltanto la promozione.
  const soloPromozione = claimSanitari(t).length === 0 && storieConEsito(t).length === 0;
  return [soloPromozione ? AVVISO_PROMOZIONE : r, ...diagnosi];
}

/** Le istruzioni per il modello quando la richiesta va riscritta. */
export function istruzioneRichiesta(tema: string, sanitario: boolean): string {
  if (!sanitario) return '';
  const t = String(tema || '');
  const righe: string[] = [];
  if (promozioniSanitarie(t).length) {
    righe.push('IL TEMA CHIESTO È UN\'OFFERTA PROMOZIONALE O UN REGALO: non scrivere prezzi, sconti, percentuali, «gratis», pacchetti, scadenze, buoni regalo, voucher, omaggi o sedute da regalare o donare, e la parola della CTA non è REGALO né OFFERTA. Scrivi la versione INFORMATIVA dello stesso argomento: cosa succede in visita, per chi è, come si prenota.');
  }
  if (storieConEsito(t).length) {
    righe.push('LA RICHIESTA RACCONTA LA STORIA DI UN PAZIENTE CON IL SUO RISULTATO: non raccontare il caso né il risultato (né come storia, né come esempio). Spiega lo stesso problema dicendo cosa succede, cosa si guarda in visita e cosa si può fare.');
  }
  const claim = claimSanitari(t);
  if (claim.length) {
    righe.push(`LA RICHIESTA CONTIENE UNA PROMESSA (${[...new Set(claim.map((c) => c.cosa))].join(', ')}): né il titolo né lo script la ripetono, nemmeno come domanda. Parla dello stesso argomento dicendo cosa fai, per chi e come.`);
  }
  const diagnosi = istruzioneDiagnosiDaSoli(t).trim();
  if (diagnosi) righe.push(diagnosi);
  return righe.length ? `\n${righe.join('\n')}` : '';
}

/**
 * L'avviso quando chi scrive ha confermato un tema di un'altra professione
 * sanitaria (dieta, farmaci, psicologia): lo script resta sul suo campo.
 */
export function avvisoAltraProfessione(tema: string, kit: string, servizi?: unknown, chi?: ChiPubblica | null): string {
  const regola = regolaAltraProfessione(tema, kit, servizi, chi);
  if (!regola) return '';
  const campo = (regola.split('\n')[0].match(/PROFESSIONE \((.*)\) ===/) || [])[1] || 'un campo';
  const dove = chi?.luogo === 'centro' ? 'nel centro' : chi?.luogo === 'palestra' ? 'in palestra' : 'in studio';
  return `Il tema tocca ${campo}, che è il lavoro di un'altra professione sanitaria: lo script resta sul tuo campo, rimanda al professionista giusto e non invita ${dove} per quella parte.`;
}

// Le parole di un'altra professione sanitaria: nella CTA e negli hashtag di un
// tema confermato non ci vanno (v5: la dieta chiudeva con «scrivimi DIETA»).
const CAMPI_ALTRUI = /\bdiet[ae]\b|\bdietetic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdimagr[a-zA-ZÀ-ÖØ-öø-ɏ]*|\balimentazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bnutrizion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcalori[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bintegrator[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfarmac[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bantidolorific[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bantinfiammator[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpillol[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpsicolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpsicoterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdepression[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bansia\b/iu;

/** La parola della CTA che invita su un campo di un'altra professione («DIETA»), o ''. */
export function ctaSulCampoAltrui(cta: unknown): string {
  const m = String(cta ?? '').match(CAMPI_ALTRUI);
  return m ? m[0] : '';
}

/** Il tema chiede un fatto dello studio (durata della visita, prezzo, orari, come si prenota)? */
export function temaChiedeFattiStudio(tema: string): boolean {
  return /\bquanto\s+(?:dura|durano|costa|costano|tempo)|\bdurata\b|\bprezz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btariff[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcost[oi]\b|\borari[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsiete\s+apert|\bsei\s+apert|\bcome\s+(?:si\s+)?prenot|\bprenotazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bquante\s+sedute|\btempi\s+d'attesa|\blista\s+d'attesa|\bindirizzo\b|\bparchegg[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcosa\s+(?:succede|portare)\s+(?:alla|in|nella)\s+(?:prima\s+)?visita/iu.test(String(tema || ''));
}

// ── Il parlato dello script (revisione v7) ──

interface SezioneDaSistemare { nome: string; testo: string; testo_a_schermo?: string; inquadratura?: string }

// Prova dal vivo del 16/12/2026, PR #60: «Trovi il numero sullo schermo per
// qualsiasi domanda» in 2 script su 29 di un centro senza telefono nel Brand
// Kit: a schermo il numero non c'era.
const NUMERO_A_SCHERMO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])numero\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,4}(?:sullo|a|nello)\s+schermo(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
const haUnNumero = (t: unknown): boolean => String(t ?? '').replace(/\D/g, '').length >= 6;

/** Se lo script rimanda al numero sullo schermo, il numero c'è (dal Kit), altrimenti la frase rimanda a chi risponde quando si prenota. */
export function numeroSulloSchermo<T extends SezioneDaSistemare>(sezioni: T[], kit: string): { sezioni: T[]; numero: string } {
  const dove = sezioni.findIndex((x) => NUMERO_A_SCHERMO.test(x.testo));
  if (dove < 0 || sezioni.some((x) => haUnNumero(x.testo_a_schermo))) return { sezioni, numero: '' };
  const numero = telefonoDalKit(kit);
  if (numero) {
    return {
      numero,
      sezioni: sezioni.map((x, i) => (i === dove ? { ...x, testo_a_schermo: [String(x.testo_a_schermo ?? '').trim(), `Tel. ${numero}`].filter(Boolean).join(' · ') } : x)),
    };
  }
  return {
    numero: '',
    sezioni: sezioni.map((x) => {
      if (!NUMERO_A_SCHERMO.test(x.testo)) return x;
      const frasi = x.testo.match(/[^.!?\n]+[.!?]*/gu) || [];
      const tenute = frasi.filter((f) => !NUMERO_A_SCHERMO.test(f)).map((f) => f.trim());
      const giaLoDice = tenute.some((f) => /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:chied|domand|segreteri|contatt)[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu.test(f));
      let messa = giaLoDice && contaParole(tenute.join(' ')) >= 8;
      const testo = frasi.map((f) => {
        if (!NUMERO_A_SCHERMO.test(f)) return f.trim();
        if (messa) return '';
        messa = true;
        return 'Per qualsiasi domanda, chiedi quando prenoti.';
      }).filter(Boolean).join(' ');
      return { ...x, testo };
    }),
  };
}

/**
 * Revisione v7 (08/12/2026): chi ascolta sempre al «tu» (alTu), forme
 * sbagliate corrette («scrivite»), lo studio al plurale quando il Kit dice
 * «noi» («voglio» → «vogliamo»), il numero di telefono mai detto a voce: si
 * dice «il numero che vedi sullo schermo» e il numero va nel testo a schermo
 * della stessa sezione. `numero` è quello messo a schermo ('' se non c'era).
 */
export function parlatoDelloScript<T extends SezioneDaSistemare>(
  script: { sezioni: T[]; caption?: string; titolo?: string },
  opz: { plurale?: boolean; kit?: string } = {},
): { sezioni: T[]; caption: string; titolo: string; numero: string } {
  const sistema = (t: string) => {
    const s = correggiForme(alTu(String(t ?? '')));
    return opz.plurale ? alPluraleDelloStudio(s) : s;
  };
  let numero = '';
  const sezioni = (Array.isArray(script.sezioni) ? script.sezioni : []).map((x) => {
    const detto = senzaTelefonoDetto(sistema(x.testo), { kit: opz.kit });
    const conNumero: T = {
      ...x,
      testo: detto.testo,
      ...(x.testo_a_schermo !== undefined ? { testo_a_schermo: sistema(x.testo_a_schermo) } : {}),
      ...(x.inquadratura !== undefined ? { inquadratura: alTu(x.inquadratura) } : {}),
    };
    if (!detto.numero) return conNumero;
    numero = numero || detto.numero;
    const schermo = String(conNumero.testo_a_schermo ?? '').trim();
    const cifre = detto.numero.replace(/\D/g, '');
    return {
      ...conNumero,
      testo_a_schermo: schermo.replace(/\D/g, '').includes(cifre) ? schermo : [schermo, `Tel. ${detto.numero}`].filter(Boolean).join(' · '),
      inquadratura: [String(conNumero.inquadratura ?? '').trim(), 'Il numero di telefono si legge a schermo: non dirlo a voce.'].filter(Boolean).join(' '),
    };
  });
  // Revisione 16 (note v9): nella didascalia il civico torna in cifre («Via Roma venti» → «Via Roma 20»).
  const caption = civiciInCifre(telefoniInCifre(sistema(String(script.caption ?? '')), { kit: opz.kit }), opz.kit);
  const conNumero = numeroSulloSchermo(sezioni, opz.kit || '');
  // Nella didascalia uno schermo non c'è: la frase rimanda a quando si prenota.
  const senzaSchermo = NUMERO_A_SCHERMO.test(caption) ? caption.split('\n').map((r) => (NUMERO_A_SCHERMO.test(r) ? numeroSulloSchermo([{ nome: '', testo: r }], '').sezioni[0].testo : r)).join('\n') : caption;
  return { sezioni: conNumero.sezioni, caption: senzaSchermo, titolo: sistema(String(script.titolo ?? '')), numero: numero || conNumero.numero };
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
    const parole = piano(String(t ?? '')).split(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u).filter(Boolean);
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
  // Mai i generici (#trattamento, #terapia, #manuale: revisione v5), nemmeno se stanno nel Kit.
  const metti = (h: string) => { if (h.length >= 3 && h.length <= 30 && !out.includes(h) && !hashtagGenerico(h)) out.push(h); };
  for (const g of grammi([tema])) if (ZONE_E_SINTOMI.has(g)) metti(g);
  for (const v of kit) {
    const c = piano(String(v ?? '')).replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]/gu, '');
    if (c.length <= 25) metti(c);
  }
  for (const v of kit) {
    for (const w of piano(String(v ?? '')).split(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u)) if (w.length >= 5 && !PAROLE_VUOTE.has(w)) metti(w);
  }
  return out;
}

// Parole da titolo che non portano nessuno alla nicchia (v4: #perfetta), anche
// quando il tema fuori mestiere è confermato e le sue parole valgono.
const PAROLE_DA_TITOLO = new Set([
  'perfetta', 'perfetto', 'perfette', 'perfetti', 'giusta', 'giusto', 'giuste', 'giusti', 'migliore', 'migliori', 'facile',
  'facili', 'veloce', 'veloci', 'semplice', 'semplici', 'nuova', 'nuovo', 'nuove', 'nuovi', 'vera', 'vero', 'vere', 'veri',
  'davvero', 'sempre', 'subito', 'dopo', 'prima', 'feste', 'oggi', 'domani', 'perche', 'quando', 'quanto', 'quale', 'quali',
]);

/**
 * Hashtag di nicchia: si tengono solo quelli fatti con parole del Kit
 * (servizi, categorie, temi chiave, professione), con una zona o un sintomo
 * del tema o con la città; niente parole prese dal titolo (#peggiorano,
 * #perfetta) e niente generici (#salute, #benessere, #trattamento, #dolori,
 * #terapia, #manuale: revisione v5), nemmeno se una voce del Kit li contiene
 * («Terapia manuale» dà #terapiamanuale, non #terapia e #manuale). Poi il
 * filtro del semaforo (#postura fuori se «postura» è fra le cose da non dire).
 * Con `campoAltrui` (tema di un'altra professione confermato) via anche
 * #dieta, #dimagrimento, #farmaci. Se ne restano meno di 5 si riempie: prima
 * il tema, poi la città, poi il Kit.
 *
 * Revisione v7 (08/12/2026): «Gli hashtag sono ancora le categorie del Kit»
 * e su fili biostimolanti e peeling uscivano #fisioterapia #osteopatia
 * #medicinadellosport. Come nei post, gli hashtag sono sul tema e sulla città
 * (`citta`): delle voci del Kit che col tema non c'entrano ne restano al
 * massimo due. Con `fuoriRegole` (medicina estetica) nessuna voce del Kit che
 * non stia nel tema: niente #fisioterapia su un video sul peeling.
 */
/**
 * Le voci del Kit di un centro che possono diventare hashtag per questo tema
 * (note revisione v9, tassativo 3: «#fisioterapia» sotto la cardiologia, la
 * dermatologia e l'endocrinologia). Restano «poliambulatorio» e «centro
 * medico», i servizi dello specialista che parla su questo tema e le voci che
 * hanno una parola del tema. Le altre etichette del Kit restano fuori.
 */
export function kitHashtagDelCentro(voci: unknown[], tema: string, servizi: unknown): string[] {
  // Chi parla su questo tema, e gli altri specialisti del Kit che il tema
  // nomina («Integratori e tiroide»: il nutrizionista e l'endocrinologo).
  const t = senzaModiDiDire(String(tema || ''));
  const primo = specialistaPerTema(tema, servizi, true);
  const delTema = specialistiDelKit(servizi, true).filter((s) => s.id === primo?.id || s.temi.test(t));
  const figure = delTema.map((s) => new RegExp(`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:${s.figura})(?![a-zA-ZÀ-ÖØ-öø-ɏ])`, 'iu'));
  const paroleTema = new Set(piano(String(tema || '')).split(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u).filter((w) => w.length >= 5 && !PAROLE_VUOTE.has(w)));
  const out = ['Poliambulatorio', 'Centromedico'];
  for (const v of Array.isArray(voci) ? voci : []) {
    const s = String(v ?? '').trim();
    if (!s || out.includes(s)) continue;
    const delloSpecialista = delTema.some((sp) => sp.servizio.test(s)) || figure.some((f) => f.test(s));
    const nelTema = piano(s).split(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u).some((w) => paroleTema.has(w));
    if (delloSpecialista || nelTema) out.push(s);
  }
  return out;
}

export function hashtagDiNicchia(
  lista: unknown,
  opz: {
    kit: unknown[]; tema?: string; coseDaNonDire?: unknown; sanitario?: boolean; massimo?: number; paroleDelTema?: boolean;
    campoAltrui?: boolean; citta?: string; fuoriRegole?: boolean;
    /**
     * Revisione 16 (note v9): la radice dell'hashtag «professione + città»,
     * scritta a mano per ogni professione (HASHTAG_PROFESSIONE). Senza, resta
     * la prima voce del Kit, come prima. Vuota: quell'hashtag non si mette.
     */
    professione?: string;
    /**
     * Revisione 16 (note v9): il testo dello script. Con `paroleDelTema` valgono
     * come hashtag anche le parole dette nello script (#ipertensione in uno
     * script sulla pressione alta), non solo quelle della richiesta.
     */
    testo?: string;
  },
): { hashtag: string[]; tolti: string[] } {
  const massimo = opz.massimo ?? 8;
  const tema = opz.tema || '';
  const grammiTema = new Set(grammi([tema]));
  const ammessiTema = new Set<string>();
  for (const g of grammiTema) {
    if (ZONE_E_SINTOMI.has(g) || ((opz.paroleDelTema || opz.fuoriRegole) && g.length >= 5 && !PAROLE_DA_TITOLO.has(g))) ammessiTema.add(g);
  }
  // Revisione 16: le parole dello script contano come tema (l'hashtag si
  // sceglie dall'argomento, come nei copioni e nei caroselli).
  if (opz.paroleDelTema && opz.testo) {
    for (const g of grammi([opz.testo])) if (g.length >= 5 && !PAROLE_DA_TITOLO.has(g)) ammessiTema.add(g);
  }
  // Le voci del Kit: quelle che stanno nel tema contano come tema, le altre
  // sono etichette dello studio (#fisioterapia, #osteopatia).
  const grammiKit = new Set(grammi(opz.kit));
  // Sulla medicina estetica valgono solo le voci del Kit di quel campo («medicinaestetica»).
  const delCampoEstetico = (h: string) => /estetic/u.test(h);
  const etichetta = (h: string) => grammiKit.has(h) && !grammiTema.has(h) && !ZONE_E_SINTOMI.has(h) && !(opz.fuoriRegole && delCampoEstetico(h));
  const citta = piano(String(opz.citta || '')).replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]/gu, '');
  const professione = piano(String((opz.professione !== undefined ? opz.professione : Array.isArray(opz.kit) ? opz.kit[0] : '') ?? '')).replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]/gu, '');
  const diCitta = citta.length >= 3 ? [citta, ...(professione && !opz.fuoriRegole ? [`${professione}${citta}`] : [])] : [];
  const ammessi = new Set<string>([...ammessiTema, ...diCitta, ...(opz.fuoriRegole ? [...grammiKit].filter(delCampoEstetico) : grammiKit)]);
  const vale = (h: string) => !hashtagGenerico(h) && !(opz.campoAltrui && CAMPI_ALTRUI.test(h));
  const maxEtichette = opz.fuoriRegole ? 0 : 2;
  const scelti: string[] = [];
  const tolti: string[] = [];
  const prova = (v: unknown) => {
    const h = piano(String(v ?? '').replace(/^#+/, '')).replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}_]/gu, '');
    if (!h || scelti.includes(h)) return;
    if (h.length < 3 || h.length > 30 || !ammessi.has(h) || !vale(h)) { tolti.push(h); return; }
    if (etichetta(h) && scelti.filter(etichetta).length >= maxEtichette) { tolti.push(h); return; }
    scelti.push(h);
  };
  for (const v of Array.isArray(lista) ? lista : []) prova(v);
  const filtro = { coseDaNonDire: opz.coseDaNonDire, sanitario: opz.sanitario };
  const sicuri = hashtagSicuri(scelti, filtro);
  tolti.push(...sicuri.tolti);
  const out = sicuri.tenuti.slice(0, massimo);
  const minimo = Math.min(5, massimo);
  if (out.length < minimo) {
    // Prima il tema e la città, poi (non per la medicina estetica) il Kit.
    // Revisione v7: del tema prima le parole sole, poi le coppie di parole
    // piene («filibiostimolanti»), mai pezzi che finiscono con «e» o «per».
    const delTema = elencoNicchia([], tema).filter((h) => ammessiTema.has(h) || ZONE_E_SINTOMI.has(h));
    const paroleTema = piano(tema).split(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u).filter(Boolean);
    const sole = paroleTema.filter((w) => ammessiTema.has(w));
    const coppie = paroleTema.slice(1)
      .map((w, i) => [paroleTema[i], w])
      .filter(([a, b]) => !PAROLE_VUOTE.has(a) && !PAROLE_VUOTE.has(b) && a.length >= 3 && b.length >= 3)
      .map(([a, b]) => a + b)
      .filter((h) => ammessiTema.has(h));
    // Revisione 16: quando gli hashtag si scelgono dall'argomento (un centro),
    // la riserva sono le zone del tema, le voci del Kit di quel tema e la
    // città: non le parole sciolte della richiesta («#posto», «#funziona»).
    const riserva = (opz.testo !== undefined && !opz.fuoriRegole
      ? [...delTema, ...elencoNicchia(opz.kit, tema), ...diCitta]
      : [...delTema, ...sole, ...diCitta, ...coppie, ...(opz.fuoriRegole ? [] : elencoNicchia(opz.kit, tema))]).filter(vale);
    for (const h of hashtagSicuri(riserva, filtro).tenuti) {
      if (out.length >= minimo) break;
      if (!out.includes(h)) out.push(h);
    }
  }
  // Revisione v7: come nei post, la città dello studio c'è sempre; se la
  // lista è piena prende il posto di una voce del Kit (o dell'ultima).
  const conCitta = diCitta.find((h) => vale(h) && hashtagSicuri([h], filtro).tenuti.length > 0);
  if (conCitta && !out.some((h) => diCitta.includes(h))) {
    if (out.length < massimo) out.push(conCitta);
    else {
      const k = [...out.keys()].reverse().find((i) => etichetta(out[i]));
      out[k ?? out.length - 1] = conCitta;
    }
  }
  return { hashtag: out, tolti: [...new Set(tolti.filter((h) => !out.includes(h)))] };
}

// ── Il semaforo sullo script intero (pannello sotto lo script) ──

/** Fra una parte e l'altra dello script nel testo del semaforo: una riga a sé, che nessuna frase contiene. */
const SEPARATORE_PARTI = '\n¶\n';

interface SezioneModificabile { nome: string; testo: string; testo_a_schermo?: string; timing?: string }
interface ScriptModificabile {
  titolo_reel?: string;
  sezioni?: SezioneModificabile[];
  caption_instagram?: string;
  script_completo?: string;
  durata_stimata?: string;
}

function partiDelloScript(s: ScriptModificabile): string[] {
  const caption = String(s.caption_instagram || '').split('\\n').join('\n').trim();
  return [
    String(s.titolo_reel || '').trim(),
    ...(s.sezioni || []).flatMap((x) => [String(x.testo || '').trim(), String(x.testo_a_schermo || '').trim()]),
    caption,
  ];
}

/**
 * Il testo su cui gira il semaforo: titolo, parlato e testo a schermo di ogni
 * sezione, caption. Ogni parte sta su righe sue, così una correzione con un
 * clic tocca una parte sola e si rimette al suo posto (scriptDaTesto).
 */
export function testoDelloScript(s: ScriptModificabile): string {
  return partiDelloScript(s).join(SEPARATORE_PARTI);
}

/**
 * Lo script con il testo corretto dal semaforo: ogni parte torna al suo
 * posto; parlato completo, tempi e durata si ricalcolano dalle parole. Null
 * se il testo non ha più lo stesso numero di parti (allora non si tocca niente).
 */
export function scriptDaTesto<T extends ScriptModificabile>(s: T, nuovo: string): T | null {
  const parti = String(nuovo ?? '').split(/\s*¶\s*/u);
  const sezioni = s.sezioni || [];
  if (parti.length !== 2 + sezioni.length * 2) return null;
  const nuoveSezioni = sezioni.map((x, i) => ({
    ...x,
    testo: parti[1 + i * 2].trim(),
    ...(x.testo_a_schermo !== undefined || parti[2 + i * 2].trim() ? { testo_a_schermo: parti[2 + i * 2].trim() } : {}),
  }));
  const { tempi, secondi } = tempiDaParole(nuoveSezioni.map((x) => x.testo));
  const parole = nuoveSezioni.reduce((n, x) => n + contaParole(x.testo), 0);
  return {
    ...s,
    titolo_reel: parti[0].trim() || s.titolo_reel,
    sezioni: nuoveSezioni.map((x, i) => ({ ...x, timing: `${tempi[i]} s` })),
    caption_instagram: parti[parti.length - 1].trim(),
    script_completo: nuoveSezioni.map((x) => x.testo).join('\n\n'),
    durata_stimata: `${secondi} secondi detti (${parole} parole)`,
  };
}

// I nomi delle righe del semaforo: le voci che cominciano così le mostra il
// pannello, il riquadro «Da rivedere» tiene solo le altre (frasi insicure, durata).
const NOMI_RIGHE = [...semaforo('', { sanitario: true }).map((r) => `${r.nome}: `), 'Durata e forma: ', 'Tema fuori dalle regole che conosco: ', 'Tema da medico: '];

/** Le voci di «Da rivedere» che il semaforo non mostra già. */
export function fuoriDalSemaforo(voci: unknown): string[] {
  return (Array.isArray(voci) ? voci : [])
    .map((v) => String(v ?? ''))
    .filter((v) => v.trim() && !NOMI_RIGHE.some((n) => v.startsWith(n)));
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

// ── Reel su una visita o un esame (revisione 16, note v9) ──
//
// «Ogni script ha la casella "Azione", un gesto da fare a casa. Su un esame
// diagnostico non ha senso e lo strumento ne inventa uno: "Poggia una mano sul
// petto e respira lentamente contando fino a cinque" in un reel su come
// funzionano gli ultrasuoni». Per questi temi la casella diventa «Cosa
// aspettarti» o «Cosa portare», senza esercizio.

const VISITA_O_ESAME = new RegExp([
  String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:prima\s+)?visit[ae](?![a-zA-ZÀ-ÖØ-öø-ɏ])`, String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])esam[ei](?![a-zA-ZÀ-ÖØ-öø-ɏ])`, String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])check[\s-]?up(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:ecografi|ecocardio|ecodoppler|ecocolordoppler|elettrocardiogramm|radiografi|mammografi|spirometri|gastroscopi|colonscopi|endoscopi|densitometri|elettromiografi)[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
  String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:ecg|holter|risonanza|tac|moc|pap[\s-]?test|doppler|prelievo|prelievi|screening|biopsi[ae])(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])analisi\s+del\s+sangue`, String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])test\s+da\s+sforzo`, String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])mappatura\s+dei\s+nei`, String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])controllo\s+dei\s+nei`,
].join('|'), 'iu');
const COSA_PORTARE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:cosa\s+portare|port(?:o|are|i)|prepar[a-zA-ZÀ-ÖØ-öø-ɏ]*|document[a-zA-ZÀ-ÖØ-öø-ɏ]*|prima\s+di\s+(?:venire|fare|arrivare))(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

/** Il tema è una visita o un esame: la casella AZIONE non propone un gesto. */
export function temaDiVisitaOEsame(tema: unknown): boolean {
  const t = String(tema ?? '');
  // «Esami di maturità e mal di testa» non è un esame medico.
  if (/(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])esam[ei]\s+(?:di\s+(?:maturit|stato|guida|scuola|terza)|universitar|scolastic)/iu.test(t)) return false;
  return VISITA_O_ESAME.test(t);
}

/** Il nome da mostrare al posto di «Azione» su un tema di visita o di esame. */
export function etichettaDellAzione(tema: unknown): string {
  return COSA_PORTARE.test(String(tema ?? '')) ? 'Cosa portare' : 'Cosa aspettarti';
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

/**
 * Gli ultimi script salvati, nella forma che usano giaDetto e
 * regolaUltimiContenuti. Rev8: con il formato («reel») e la tesi (RISPOSTA e
 * AZIONE), che serve a trovare le contraddizioni con post, storie e copioni.
 */
export function ultimiDaArchivio(righe: { title?: unknown; content_text?: unknown; created_at?: unknown }[]): ContenutoPrecedente[] {
  return (Array.isArray(righe) ? righe : []).map((r) => {
    const blocchi = String(r?.content_text ?? '').split(/\n\s*\n/);
    const parlato = (nome: string) => {
      const b = blocchi.find((x) => x.trim().toUpperCase().startsWith(nome));
      return b ? (b.trim().split('\n')[1] || '').trim() : '';
    };
    const quando = typeof r?.created_at === 'string' ? r.created_at.slice(0, 10) : '';
    // 420 lettere: a 300 l'ultima frase della spiegazione restava a metà e non si riconosceva.
    const tesi = [parlato('RISPOSTA'), parlato('SPIEGAZIONE')].filter(Boolean).join(' ').slice(0, 420);
    return {
      titolo: typeof r?.title === 'string' ? r.title : '',
      gancio: parlato('GANCIO'),
      cta: parlato('CTA'),
      tesi: tesi || null,
      quando: quando ? `reel del ${quando.split('-').reverse().join('/')}` : 'reel recente',
      formato: 'reel' as const,
    };
  }).filter((u) => u.gancio || u.cta);
}

/**
 * Rev8 (note revisione v6, «un solo controllo»): nei reel il riquadro «Da
 * rivedere prima di registrare» diceva solo la durata mentre il semaforo era
 * tutto verde. Ora la durata è una voce del semaforo, nella riga «Durata e
 * forma», insieme alle frasi che fanno sembrare insicuro chi parla e alla CTA
 * su un campo di un'altra professione. Si ricalcola sul testo di adesso.
 */
export function vociDurataEForma(
  s: { sezioni?: { nome: string; testo: string }[] | null },
  opz: { durata?: number | null; campoAltrui?: boolean; persona?: unknown; target?: unknown; tema?: unknown; chi?: ChiPubblica | null } = {},
): Voce[] {
  const sezioni = Array.isArray(s?.sezioni) ? s.sezioni : [];
  const voci: Voce[] = [];
  const durata = Number(opz.durata);
  if ([30, 45, 60].includes(durata) && sezioni.length) {
    const { secondi } = tempiDaParole(sezioni.map((x) => String(x?.testo ?? '')));
    if (secondi > durata * 1.1) voci.push({ tipo: 'forma', frase: '', perche: `Dura circa ${secondi} secondi detti, più dei ${durata} scelti.`, proposta: 'Taglia qualche frase.' });
    if (secondi < durata * 0.9) voci.push({ tipo: 'forma', frase: '', perche: `Dura circa ${secondi} secondi detti, meno dei ${durata} scelti.`, proposta: 'Aggiungi una frase alla spiegazione.' });
  }
  for (const f of frasiInsicure(sezioni.map((x) => String(x?.testo ?? '')).join('\n'))) {
    voci.push({ tipo: 'forma', frase: f, perche: 'Questa frase fa sembrare insicuro chi parla.', proposta: 'Dilla in modo diretto, oppure toglila.' });
  }
  // Revisione 16 (note v9): refusi e frasi dette due volte.
  voci.push(...refusiDelTesto(sezioni.map((x) => String(x?.testo ?? '')).join('\n')));
  if (opz.campoAltrui) {
    const w = ctaSulCampoAltrui(pezziDelloScript(sezioni).cta);
    if (w) voci.push({ tipo: 'forma', frase: '', perche: `La CTA invita su «${w}», che è il lavoro di un'altra professione.`, proposta: 'Cambiala con una parola sul tuo lavoro.' });
  }
  voci.push(...vociPersona(sezioni.map((x) => String(x?.testo ?? '')).join('\n'), opz.persona, { target: opz.target, tema: opz.tema, senzaGenere: opz.chi?.senzaGenere, luogo: opz.chi?.luogo }));
  return voci;
}

/**
 * La persona sbagliata nel parlato, col Brand Kit: il plurale quando si è
 * scelto «io», l'«io» quando lo studio parla al plurale, il «voi» a chi
 * ascolta. Prova dal vivo del 09/12/2026: con la persona «io» uno script
 * chiudeva con «ti spiego come lavoriamo in studio»; la funzione prova a
 * correggerlo due volte, ma quello che restava non arrivava a nessuno. Qui si
 * ricalcola sul testo di adesso (riga «Durata e forma» del semaforo).
 */
export function vociPersona(testo: unknown, persona: unknown, opz: { target?: unknown; tema?: unknown; senzaGenere?: [string, string] | null; luogo?: string | null } = {}): Voce[] {
  const t = String(testo ?? '');
  const p = String(persona ?? '').trim().toLowerCase();
  const voci: Voce[] = [];
  if (p === 'io') {
    for (const f of pluraleConIo(t).slice(0, 4)) {
      voci.push({ tipo: 'forma', frase: f, perche: 'Hai scelto di parlare in prima persona («io»), ma qui c\'è il plurale.', proposta: 'Riscrivila con io, mio e i verbi al singolare.' });
    }
  }
  if (p === 'noi') {
    const io = primaPersonaSingolare(t);
    const chiParla = opz.luogo === 'centro' ? 'Il centro' : opz.luogo === 'palestra' ? 'La palestra' : 'Lo studio';
    if (io.length) voci.push({ tipo: 'forma', frase: '', perche: `${chiParla} parla al plurale («noi»), ma qui c'è ${io.slice(0, 4).map((v) => `«${v}»`).join(', ')}.`, proposta: 'Usa noi, nostro e i verbi al plurale; a chi ascolta sempre «tu».' });
  }
  const voi = vociAlVoi(t);
  if (voi.length) voci.push({ tipo: 'forma', frase: '', perche: `A chi ascolta dai del «voi» (${voi.slice(0, 4).map((v) => `«${v}»`).join(', ')}).`, proposta: 'Dai sempre del «tu» a una persona sola.' });
  // Prova dal vivo del 09/12/2026: «Quando ti svegli bloccata», «Quando passi
  // ore seduta» con un target misto. Solo se il target si conosce (anche
  // vuoto, cioè misto) e né il target né il tema parlano di donne.
  if (opz.target !== undefined && !parlaDiDonne(opz.target) && !parlaDiDonne(opz.tema)) {
    const fem = femminileATu(t);
    if (fem.length) voci.push({ tipo: 'forma', frase: '', perche: `A chi ascolta parli al femminile (${fem.slice(0, 4).map((v) => `«${v}»`).join(', ')}), ma il target non è solo di donne.`, proposta: `Scrivi una frase senza genere («${opz.senzaGenere?.[0] || 'ti svegli col collo bloccato'}») o al maschile.` });
  }
  return voci;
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
  const simile = (a: string) => out.some((o) => titoliQuasiUguali(o, a));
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

// Revisione 16: la correzione dei refusi sicuri, per la funzione dei Reel.
export { refusiDelTesto, senzaRefusi } from './semaforo.ts';
