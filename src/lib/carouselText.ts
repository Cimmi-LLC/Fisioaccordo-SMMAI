// Testo completo di un carosello generato (funzione pura).
//
// Senza template approvato le slide grafiche non si producono: prima si
// vedeva solo il titolo e i testi scritti dall'AI andavano persi (05/11).
// Questo è il testo che si legge, si copia e si salva nei contenuti.

import type { CarouselData, CarouselSlideData } from '@/types/carousel';
import { captionConHashtag, senzaBloccoHashtag } from './caption';
import { resolveProfession } from './brand/profession';
import { testoDelKit } from './brand/ideeSicure';

/** Righe di una slide, senza campi vuoti né ripetuti. */
export function righeSlide(s: CarouselSlideData): string[] {
  const campi = [s.hook, s.titolo, s.sottotitolo, s.testo, s.testo_cta, s.bottone_cta]
    .map((c) => (c || '').trim())
    .filter(Boolean);
  return Array.from(new Set(campi));
}

/** Caption pronta da pubblicare (testo + un solo blocco di hashtag). */
export function captionCarosello(c: CarouselData): string {
  return captionConHashtag(c.caption_instagram || '', c.hashtag_suggeriti);
}

/** Etichetta della didascalia nel testo salvato (prima era «Caption», in inglese). */
export const ETICHETTA_DIDASCALIA = 'Didascalia';

/** Tutto il testo: titolo, slide numerate e didascalia. */
export function testoCarosello(c: CarouselData): string {
  const parti: string[] = [];
  if (c.titolo_carosello?.trim()) parti.push(c.titolo_carosello.trim());
  c.slides.forEach((s, i) => {
    const righe = righeSlide(s);
    if (righe.length) parti.push(`Slide ${s.numero || i + 1}\n${righe.join('\n')}`);
  });
  const caption = captionCarosello(c);
  if (caption) parti.push(`${ETICHETTA_DIDASCALIA}\n${caption}`);
  return parti.join('\n\n');
}

/** Risposta di generate-content → CarouselData (campi mancanti riempiti). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function caroselloDaRisposta(raw: any, titoloRiserva: string): CarouselData {
  const slides = raw?.slides || [];
  return {
    titolo_carosello: raw?.titolo_carosello || titoloRiserva,
    hook_principale: raw?.hook_principale || '',
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    slides: slides.map((s: any, i: number) => ({
      numero: s.numero || i + 1,
      tipo: s.tipo || (i === 0 ? 'cover' : i === slides.length - 1 ? 'cta' : 'content'),
      hook: s.hook || '',
      sottotitolo: s.sottotitolo || '',
      titolo: s.titolo || s.title || '',
      testo: s.testo || s.body || '',
      testo_cta: s.testo_cta || '',
      bottone_cta: s.bottone_cta || '',
      keywords_stock: s.keywords_stock || [],
    })),
    cta_finale: raw?.cta_finale || '',
    caption_instagram: raw?.caption_instagram || raw?.content || '',
    hashtag_suggeriti: raw?.hashtag_suggeriti || [],
    da_rivedere: Array.isArray(raw?.da_rivedere) ? raw.da_rivedere.filter((x: unknown) => typeof x === 'string') : [],
    correzioni: Array.isArray(raw?.correzioni) ? raw.correzioni.filter((x: unknown) => typeof x === 'string' && x.trim()) : [],
    // Revisione v7: la tesi serve a «Già detto» (stesso tema e stessa tesi di un carosello di qualche giorno prima).
    brief: raw?.brief && typeof raw.brief === 'object'
      ? { contrarian_take: typeof raw.brief.contrarian_take === 'string' ? raw.brief.contrarian_take : null, formato: typeof raw.brief.formato === 'string' ? raw.brief.formato : null }
      : null,
  };
}

/**
 * Contenuto salvato (scritto da testoCarosello) → CarouselData, per creare
 * le slide di un testo che non le ha (pagina chiusa a metà, slide mai
 * partite). Null se il testo non ha le righe «Slide N»: è un testo libero.
 */
export function caroselloDaTesto(testo: string, titolo: string): CarouselData | null {
  const righe = String(testo || '').replace(/\r/g, '').split('\n');
  const blocchi: string[][] = [];
  let caption: string[] | null = null;
  let corrente: string[] | null = null;
  for (const r of righe) {
    const t = r.trim();
    if (caption) { caption.push(r); continue; }
    if (/^Slide \d+$/i.test(t)) { corrente = []; blocchi.push(corrente); continue; }
    // «Didascalia»; «Caption» nei testi salvati prima del 03/12/2026.
    if (/^(?:Caption|Didascalia)$/i.test(t)) { caption = []; corrente = null; continue; }
    if (corrente && t) corrente.push(t);
  }
  const piene = blocchi.filter((b) => b.length > 0);
  if (piene.length === 0) return null;
  const n = piene.length;
  const slides: CarouselSlideData[] = piene.map((b, i) => {
    const base = { numero: i + 1, hook: '', sottotitolo: '', titolo: '', testo: '', testo_cta: '', bottone_cta: '', keywords_stock: [] as string[] };
    if (i === 0) return { ...base, tipo: 'cover', hook: b[0], sottotitolo: b.slice(1).join(' ') };
    if (i === n - 1) {
      const conBottone = b.length >= 3 || (b.length === 2 && b[1].length <= 40);
      return {
        ...base, tipo: 'cta', titolo: b[0],
        testo_cta: (conBottone ? b.slice(1, -1) : b.slice(1)).join('\n'),
        bottone_cta: conBottone ? b[b.length - 1] : '',
      };
    }
    return { ...base, tipo: 'content', titolo: b[0], testo: b.slice(1).join('\n') };
  });
  const primaRiga = righe.find((r) => r.trim())?.trim() || '';
  const titoloCarosello = /^Slide \d+$/i.test(primaRiga) ? titolo : (primaRiga || titolo);
  const testoCaption = (caption || []).join('\n').trim();
  const hashtag = testoCaption.match(/#[\p{L}\p{N}_]+/gu) || [];
  return {
    titolo_carosello: titoloCarosello,
    hook_principale: slides[0].hook || '',
    slides,
    cta_finale: n > 1 ? (slides[n - 1].bottone_cta || '') : '',
    caption_instagram: testoCaption.replace(/(\s*#[\p{L}\p{N}_]+)+\s*$/u, '').trim(),
    hashtag_suggeriti: hashtag,
    da_rivedere: [],
  };
}

/** «1 immagine su 5 pronta», «3 immagini su 5 pronte»: singolare e plurale giusti. */
export function immaginiPronte(pronte: number, totale: number): string {
  const n = Math.max(0, Math.floor(Number(pronte) || 0));
  return n === 1 ? `1 immagine su ${totale} pronta` : `${n} immagini su ${totale} pronte`;
}

/**
 * Un turno alla volta: `prendi()` è vero solo se nessuno lo tiene; `lascia()`
 * lo libera. Serve a non far partire una seconda generazione mentre la prima
 * scrive (revisione v5: Invio durante la scrittura avviava un altro giro).
 */
export function prendiIlTurno(): { prendi: () => boolean; lascia: () => void; occupato: () => boolean } {
  let preso = false;
  return {
    prendi: () => {
      if (preso) return false;
      preso = true;
      return true;
    },
    lascia: () => { preso = false; },
    occupato: () => preso,
  };
}

/**
 * Invio nel campo dell'argomento avvia la generazione? Sì con un argomento
 * scritto, senza Maiuscole e solo se non ne sta già scrivendo un'altra
 * (revisione dei revisori, 03/12/2026: Invio durante la scrittura avviava un
 * secondo giro).
 */
export function invioAvviaGenerazione(e: { key: string; shiftKey?: boolean }, descrizione: string, inCorso: boolean): boolean {
  return e.key === 'Enter' && !e.shiftKey && !inCorso && !!String(descrizione || '').trim();
}

/** Numero di slide valido per il carosello (tornando da «Post singolo» restava 1). */
export function numSlideCarosello(v: string | null | undefined): string {
  return ['3', '5', '7', '10'].includes(String(v)) ? String(v) : '5';
}

/** I due tipi di post, nell'ordine in cui si propongono: il post singolo è quello di partenza. */
export const TIPI_DI_POST = [
  { valore: 'post-singolo', nome: 'Post singolo', cosa: 'Una sola immagine con il titolo.' },
  { valore: 'carosello', nome: 'Carosello', cosa: 'Più slide da scorrere.' },
] as const;

/** La riga sotto «Personalizza»: cosa esce adesso e cos'altro si può scegliere lì. */
export function sceltaAttuale(postType: string, numSlides: string): string {
  return postType === 'carosello'
    ? `Adesso: carosello da ${numSlideCarosello(numSlides)} slide. Tocca per cambiare.`
    : 'Adesso: post singolo. Tocca per fare un carosello.';
}

/** Una promessa con un tempo massimo: oltre, errore col messaggio dato. */
export function conTempoMassimo<T>(p: Promise<T>, ms: number, messaggio: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const scadenza = new Promise<never>((_, rifiuta) => { timer = setTimeout(() => rifiuta(new Error(messaggio)), ms); });
  return Promise.race([p, scadenza]).finally(() => clearTimeout(timer));
}

/** Evento della pagina: è nato o ripartito un carosello, la lista si rilegge. */
export const CAROSELLI_AGGIORNATI = 'caroselli-aggiornati';

/** Una produzione «in corso» senza novità da tanto è ferma (stesso tempo del server). */
export const PRODUZIONE_FERMA_MS = 3 * 60 * 1000;

/**
 * Il carosello ha slide da creare? Sì se ne mancano e la produzione non è
 * viva: chiusa male, oppure «in corso» ma ferma da più di 3 minuti.
 */
export function daRiprendere(
  r: { status: string; ok_count: number; total: number; updated_at?: string | null },
  adesso: number = Date.now(),
): boolean {
  if (!(r.total > 0) || r.ok_count >= r.total) return false;
  if (r.status !== 'producing') return true;
  const t = Date.parse(r.updated_at || '');
  return Number.isFinite(t) && adesso - t > PRODUZIONE_FERMA_MS;
}

// ── Semaforo nella pagina Post (revisione v4 e v5, 02/12/2026) ──────

// Rev8: anche le righe nuove (linguaggio che allarma, durata e forma, tema fuori dalle regole).
const RIGHE_SEMAFORO = ['Promesse e promozioni: ', 'Fatti: ', 'Cautele: ', 'Linguaggio che allarma: ', 'Foto: ', 'Già detto: ', 'Durata e forma: ', 'Tema fuori dalle regole che conosco: ', 'Tema da medico: '];

/**
 * Le note «Da rivedere» del server che il semaforo della pagina non mostra
 * già (persona, hashtag tolti, copertina cambiata, messaggio promozionale):
 * le righe del semaforo si ricalcolano sul testo attuale, quelle del server
 * resterebbero anche dopo la correzione.
 */
export function avvisiFuoriSemaforo(voci: unknown): string[] {
  return (Array.isArray(voci) ? voci : [])
    .filter((v): v is string => typeof v === 'string' && !!v.trim())
    .filter((v) => !RIGHE_SEMAFORO.some((r) => v.startsWith(r)));
}

/**
 * Il semaforo lavora sul testo unito (titoli, testi delle slide e caption):
 * quando corregge una frase, la modifica va riportata nella parte giusta.
 * Restituisce le parti nuove, o null se la modifica tocca più parti.
 */
export function riportaModifica(parti: string[], nuovo: string, sep = '\n\n'): string[] | null {
  const vecchio = parti.join(sep);
  if (nuovo === vecchio) return parti;
  let p = 0;
  while (p < vecchio.length && p < nuovo.length && vecchio[p] === nuovo[p]) p++;
  let s = 0;
  while (s < vecchio.length - p && s < nuovo.length - p && vecchio[vecchio.length - 1 - s] === nuovo[nuovo.length - 1 - s]) s++;
  const fineVecchio = vecchio.length - s;
  let inizio = 0;
  for (let i = 0; i < parti.length; i++) {
    const fine = inizio + parti[i].length;
    if (p >= inizio && fineVecchio <= fine) {
      const parte = parti[i].slice(0, p - inizio) + nuovo.slice(p, nuovo.length - s) + parti[i].slice(fineVecchio - inizio);
      return parti.map((x, j) => (j === i ? parte : x));
    }
    inizio = fine + sep.length;
  }
  return null;
}

/** Una parte del testo di un carosello che il semaforo legge, con il campo da cui viene. */
export type ParteCopia = { chiave: string; testo: string };

const CAMPI_COPIA = ['hook', 'titolo', 'sottotitolo', 'testo', 'testo_cta', 'bottone_cta'] as const;

/**
 * Le parti del testo di un carosello senza slide disegnate, nell'ordine:
 * titolo, i campi di ogni slide (senza ripetere lo stesso testo), caption con
 * hashtag. Il semaforo del riquadro «testi senza slide» lavora sul loro testo
 * unito, così una correzione con un clic torna nel campo giusto (revisione
 * dei revisori, 03/12/2026).
 */
export function partiDellaCopia(c: CarouselData): ParteCopia[] {
  const parti: ParteCopia[] = [];
  if (c.titolo_carosello?.trim()) parti.push({ chiave: 'titolo', testo: c.titolo_carosello.trim() });
  c.slides.forEach((s, i) => {
    const viste = new Set<string>();
    for (const k of CAMPI_COPIA) {
      const t = (s[k] || '').trim();
      if (!t || viste.has(t)) continue;
      viste.add(t);
      parti.push({ chiave: `${i}.${k}`, testo: t });
    }
  });
  const caption = captionCarosello(c);
  if (caption) parti.push({ chiave: 'caption', testo: caption });
  return parti;
}

/**
 * Il carosello con le parti cambiate (da riportaModifica). Un campo di slide
 * cambia insieme agli altri campi della stessa slide che avevano lo stesso
 * testo; dalla caption nuova il blocco di hashtag in fondo torna negli hashtag.
 */
export function copiaConParti(c: CarouselData, parti: ParteCopia[], nuove: string[]): CarouselData {
  const out: CarouselData = { ...c, slides: c.slides.map((s) => ({ ...s })) };
  nuove.forEach((t, i) => {
    const p = parti[i];
    if (!p || t === p.testo) return;
    if (p.chiave === 'titolo') {
      out.titolo_carosello = t;
    } else if (p.chiave === 'caption') {
      // Il blocco di hashtag in fondo torna negli hashtag, il resto è la caption.
      const corpo = senzaBloccoHashtag(t);
      out.caption_instagram = corpo;
      out.hashtag_suggeriti = t.slice(corpo.length).match(/#[\p{L}\p{N}_]+/gu) || [];
    } else {
      const n = Number(p.chiave.split('.')[0]);
      const s = out.slides[n];
      if (!s) return;
      for (const k of CAMPI_COPIA) if ((s[k] || '').trim() === p.testo) s[k] = t;
      if (n === 0 && (c.hook_principale || '').trim() === p.testo) out.hook_principale = t;
    }
  });
  return out;
}

/**
 * Il testo del Kit per il controllo di pertinenza prima di generare
 * (temaDaConfermare): la professione e quello che lo studio fa e tratta.
 * Lo stesso che usa il server (generate-content).
 */
export function kitPerPertinenza(brand: unknown): string {
  return `${resolveProfession(brand as never).label}\n${testoDelKit(brand as never)}`;
}
