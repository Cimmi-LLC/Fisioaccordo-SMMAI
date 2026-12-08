// Costo delle immagini generate (note revisione v4, 27/11/2026: in
// Impostazioni il generatore ha un costo a immagine ma non si vedeva quanto
// consuma una generazione). Qui c'è il costo stimato, da mostrare prima di
// generare. Il saldo (crediti spesi e tetto del mese) è in src/lib/crediti.ts:
// finché il database non ha il registro dei crediti, si dice che non c'è.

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

/** Un motore del listino (non basta `in`: «toString» è in ogni oggetto). */
export function motoreValido(motore: unknown): motore is string {
  return typeof motore === 'string' && Object.prototype.hasOwnProperty.call(CREDITI_PER_IMMAGINE, motore);
}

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
  const chiave = motoreValido(motore) ? motore : MOTORE_PREDEFINITO;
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
 * Il costo scritto in un modo solo, dappertutto (revisione v7, 08/12/2026:
 * «In Impostazioni i costi sono ancora scritti in due modi»): euro e crediti
 * insieme, «6 immagini × 0,10 € = 0,60 € (6 crediti)», oppure «gratis».
 */
export function testoCosto(c: Pick<CostoStimato, 'crediti' | 'testo'>): string {
  return c.crediti > 0 ? `${c.testo} (${testoCrediti(c)})` : 'gratis';
}

/** Il prezzo di un motore, come nelle voci del Generatore di immagini: «0,30 € a immagine (3 crediti)» o «Gratis». */
export function prezzoDelMotore(motore: unknown): string {
  const crediti = motoreValido(motore) ? CREDITI_PER_IMMAGINE[motore] : CREDITI_PER_IMMAGINE[MOTORE_PREDEFINITO];
  return crediti > 0 ? `${inEuro(crediti * EURO_PER_CREDITO)} a immagine (${testoCrediti({ crediti })})` : 'Gratis';
}

/** «1 credito = 0,10 €», sempre col simbolo dell'euro. */
export const CREDITO_IN_EURO = `1 credito = ${inEuro(EURO_PER_CREDITO)}`;

/** Perché le foto di repertorio non costano. */
export const PERCHE_GRATIS_REPERTORIO = 'le foto di repertorio non usano crediti';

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

/** Perché una generazione di slide non costa: le disegna il server, senza modello delle immagini. */
export const PERCHE_GRATIS = 'le slide le disegna lo strumento con le foto dello studio, senza immagini generate';

/**
 * La frase del costo sotto «Genera», in italiano naturale (revisione dei
 * revisori, 03/12/2026: prima «Costo stimato: Gratis: le slide…», con due
 * volte i due punti): «Costo stimato: 6 immagini × 0,10 € = 0,60 € (6
 * crediti). Il saldo…» oppure «Costo stimato: gratis, perché le slide…».
 * `fraseSaldo` (src/lib/crediti.ts, fraseSaldoDopoCosto) prende il posto di
 * «Il saldo dei crediti non è ancora disponibile.» quando il saldo c'è.
 */
export function fraseCostoPost(costo: Pick<CostoStimato, 'crediti' | 'testo'>, fraseSaldo?: string | null): string {
  return costo.crediti > 0
    ? `Costo stimato: ${testoCosto(costo)}. ${fraseSaldo || SALDO_NON_DISPONIBILE}`
    : `Costo stimato: gratis, perché ${PERCHE_GRATIS}.`;
}

type BrandCosto = { image_model?: unknown; genome?: unknown } | null | undefined;

/** Le generazioni di cui le Impostazioni mostrano il costo, con quante immagini fanno. */
export const GENERAZIONI_CON_COSTO = [
  { cosa: 'Un post con un\'immagine', immagini: 1, slide: true },
  { cosa: 'Un carosello da 6 slide', immagini: 6, slide: true },
  { cosa: '5 storie con immagine', immagini: 5, slide: false },
] as const;

/**
 * Il costo di ogni generazione per lo studio attivo, con la stessa regola
 * della pagina Post (revisione dei revisori, 03/12/2026: le Impostazioni
 * dicevano «6 immagini × 0,10 € = 0,60 €» a tutti, la pagina Post «gratis» ai
 * brand fuori dal pilota). Post e caroselli contano solo le immagini a
 * pagamento (immaginiAPagamento); le storie generano le loro immagini per
 * tutti, al massimo una a storia.
 */
export function costiPerImpostazioni(brand: BrandCosto): Array<{ cosa: string; testo: string }> {
  return GENERAZIONI_CON_COSTO.map((g) => {
    const immagini = g.slide ? immaginiAPagamento(brand, g.immagini) : g.immagini;
    const costo = costoStimato(brand?.image_model, immagini);
    // Revisione v7: euro e crediti insieme, come sotto «Genera»; e il motivo
    // giusto del «gratis» (con le foto di repertorio le storie dicevano «le
    // slide le disegna lo strumento»).
    if (costo.crediti > 0) return { cosa: g.cosa, testo: testoCosto(costo) };
    return { cosa: g.cosa, testo: `gratis, perché ${immagini > 0 ? PERCHE_GRATIS_REPERTORIO : PERCHE_GRATIS}` };
  });
}
