// Costo delle immagini generate (note revisione v4, 27/11/2026: in
// Impostazioni il generatore ha un costo a immagine ma non si vedeva quanto
// consuma una generazione). Il saldo dei crediti NON esiste ancora nei dati:
// qui c'è solo il costo stimato, da mostrare prima di generare.

import { genomaDelPilota } from '@/lib/brand/layouts';

/** 1 credito = 0,10 euro per il cliente finale. */
export const EURO_PER_CREDITO = 0.10;

/** Crediti per singola immagine, per motore (valori di brands.image_model). */
export const CREDITI_PER_IMMAGINE: Record<string, number> = {
  'nano-2': 1,
  'nano-pro': 3,
  'gpt-2': 5,
  stock: 0,
};

export const MOTORE_PREDEFINITO = 'nano-2';

/** 0,6 → «0,60 €». */
export function inEuro(valore: number): string {
  return `${valore.toFixed(2).replace('.', ',')} €`;
}

export interface CostoStimato {
  immagini: number;
  crediti: number;
  euro: number;
  /** «6 immagini × 0,10 € = 0,60 €» oppure «Gratis». */
  testo: string;
}

/** Costo stimato di `immagini` immagini col motore scelto (sconosciuto = quello predefinito). */
export function costoStimato(motore: unknown, immagini: number): CostoStimato {
  const chiave = typeof motore === 'string' && motore in CREDITI_PER_IMMAGINE ? motore : MOTORE_PREDEFINITO;
  const n = Math.max(0, Math.round(Number(immagini) || 0));
  const crediti = CREDITI_PER_IMMAGINE[chiave] * n;
  const euro = Math.round(crediti * EURO_PER_CREDITO * 100) / 100;
  const unitario = CREDITI_PER_IMMAGINE[chiave] * EURO_PER_CREDITO;
  const testo = crediti === 0
    ? 'Gratis'
    : `${n} ${n === 1 ? 'immagine' : 'immagini'} × ${inEuro(unitario)} = ${inEuro(euro)}`;
  return { immagini: n, crediti, euro, testo };
}

/** «6 crediti» (vuoto se è gratis). */
export function testoCrediti(c: Pick<CostoStimato, 'crediti'>): string {
  return c.crediti > 0 ? `${c.crediti} ${c.crediti === 1 ? 'credito' : 'crediti'}` : '';
}

/**
 * Revisione v4: «costo in crediti prima di generare». Il costo si calcola; il
 * saldo dei crediti nei dati non c'è ancora, e la pagina lo dice invece di
 * inventarlo.
 */
export const SALDO_NON_DISPONIBILE = 'Il saldo dei crediti non è ancora disponibile.';

/** Le immagini di una generazione di post: un'immagine per slide, per ogni post. */
export function immaginiDeiPost(post: number, slidePerPost: number): number {
  return Math.max(0, Math.round(Number(post) || 0)) * Math.max(1, Math.round(Number(slidePerPost) || 1));
}

/**
 * Quante di queste immagini si pagano davvero. Dal 10/11/2026 le slide le
 * disegna il server con il testo esatto e le foto dello studio (nessuna
 * immagine generata, costo zero); il modello delle immagini lavora ancora
 * solo per il brand del pilota (produceConNb2 in brand/layouts). Senza questo
 * controllo la pagina Post mostrava «6 immagini × 0,10 €» a chi non paga nulla.
 */
export function immaginiAPagamento(brand: { genome?: unknown } | null | undefined, immagini: number): number {
  return genomaDelPilota(brand?.genome) ? Math.max(0, Math.round(Number(immagini) || 0)) : 0;
}

/** Riga sotto «Genera»: costo, crediti e saldo che non c'è ancora. */
export function rigaCostoPost(costo: Pick<CostoStimato, 'crediti'>): string {
  return costo.crediti > 0
    ? ` (${testoCrediti(costo)}). ${SALDO_NON_DISPONIBILE}`
    : ': le slide le disegna lo strumento con le foto dello studio, senza immagini generate.';
}
