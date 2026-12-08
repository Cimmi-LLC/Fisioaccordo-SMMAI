// Tempi d'attesa scritti nelle pagine (revisione v7, 08/12/2026).
//
// Le note della v7 li hanno misurati tutti, e quasi tutti erano scritti molto
// più lunghi del vero: copione di un reel da tema in 6-10 secondi (la pagina
// diceva «da 30 secondi a un minuto e mezzo»), Trend in circa 8 secondi
// («30-60 secondi»), analisi di un competitor in circa 8 («30-60 secondi»),
// analisi del sito in circa 6 («fino a un minuto»), analisi di un video da 20
// MB in circa 22 secondi («30-90 secondi»), slide grafiche pronte pochi
// secondi dopo il testo («circa 20-40 secondi a slide»). Il copione da un
// video nuovo (1-3 minuti) era già giusto e resta dov'è.
//
// Post, caroselli e storie hanno la loro stima sul numero chiesto:
// stimaTempi in src/lib/brand/postCaroselli.ts e stimaTempo in src/lib/storie.ts.

import { intervalloTempo, stimaTempi } from './brand/postCaroselli';

/** Copione di un reel da un tema (misurato 6-10 secondi). */
export const TEMPO_COPIONE_REEL = '5-15 secondi';
/** Ricerca dei Trend con i video di esempio (misurata circa 8 secondi). */
export const TEMPO_TREND = '5-15 secondi';
/** Analisi dei post di un competitor (misurata circa 8 secondi). */
export const TEMPO_COMPETITOR = '5-15 secondi';
/** Lettura e analisi del sito per il Brand Kit (misurata circa 6 secondi). */
export const TEMPO_SITO = '5-15 secondi';

/**
 * Analisi di un video caricato: circa 22 secondi per 20 MB. Senza la misura
 * del file, la fascia di un video normale.
 */
export function tempoAnalisiVideo(mb?: number | null): string {
  if (typeof mb !== 'number' || !Number.isFinite(mb) || mb <= 0) return '20-40 secondi';
  if (mb <= 10) return '10-30 secondi';
  if (mb <= 40) return '20-40 secondi';
  return '30-60 secondi';
}

/**
 * Le slide grafiche di un carosello. Coi layout dello studio le disegna il
 * server in pochi secondi (stimaTempi); con le immagini generate (solo il
 * brand pilota) il tempo è a slide e non è stato rimisurato.
 */
export function tempoSlide(slide: number, conLayout: boolean): string {
  if (!conLayout) return 'circa 20-40 secondi a slide';
  return `circa ${intervalloTempo(stimaTempi(1, slide).slide)} in tutto`;
}
