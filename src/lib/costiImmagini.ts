// Costo delle immagini generate (note revisione v4, 27/11/2026: in
// Impostazioni il generatore ha un costo a immagine ma non si vedeva quanto
// consuma una generazione). Qui c'è il costo stimato, da mostrare prima di
// generare. Il saldo (crediti spesi e tetto del mese) è in src/lib/crediti.ts:
// finché il database non ha il registro dei crediti, si dice che non c'è.

import { motoreFotoCopertina } from '@/lib/brand/fotoCopertina';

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

type BrandCosto = { image_model?: unknown; genome?: unknown } | null | undefined;

/**
 * Le immagini che il modello fa per `post` post o caroselli: una a testa, la
 * copertina (dal 24/12/2026). Il testo, il logo e tutte le altre slide li
 * disegna lo strumento e non costano, quindi un carosello da 10 slide costa
 * come un post singolo. È il massimo: se in copertina va una foto dello
 * studio che c'entra col tema, non si genera niente e non si spende niente.
 */
export function immaginiDeiPost(post: number): number {
  return Math.max(0, Math.round(Number(post) || 0));
}

/** Il costo stimato di `post` post o caroselli per lo studio: le sole copertine, col motore che le fa. */
export function costoDeiPost(brand: BrandCosto, post: number): CostoStimato {
  return costoStimato(motoreFotoCopertina(brand?.image_model), immaginiDeiPost(post));
}

/**
 * La frase del costo sotto «Genera», in italiano naturale (revisione dei
 * revisori, 03/12/2026: prima «Costo stimato: Gratis: le slide…», con due
 * volte i due punti): «Costo stimato: 1 immagine × 0,10 € = 0,10 € (1
 * credito), per l'immagine di copertina. Il saldo…». `fraseSaldo`
 * (src/lib/crediti.ts, fraseSaldoDopoCosto) prende il posto di «Il saldo dei
 * crediti non è ancora disponibile.» quando il saldo c'è.
 */
export function fraseCostoPost(costo: Pick<CostoStimato, 'crediti' | 'testo'> & { immagini?: number }, fraseSaldo?: string | null): string {
  if (!(costo.crediti > 0)) return 'Costo stimato: gratis.';
  const cosa = costo.immagini !== undefined && costo.immagini > 1 ? 'per le immagini di copertina' : 'per l\'immagine di copertina';
  return `Costo stimato: ${testoCosto(costo)}, ${cosa}. ${fraseSaldo || SALDO_NON_DISPONIBILE}`;
}

/** Le generazioni di cui le Impostazioni mostrano il costo, con quante immagini fanno. */
export const GENERAZIONI_CON_COSTO = [
  { cosa: 'Un post singolo', immagini: 1, copertina: true },
  { cosa: 'Un carosello, con quante slide vuoi', immagini: 1, copertina: true },
  { cosa: '5 storie con immagine', immagini: 5, copertina: false },
] as const;

/**
 * Il costo di ogni generazione per lo studio attivo, con la stessa regola
 * della pagina Post (revisione dei revisori, 03/12/2026: le Impostazioni
 * dicevano una cosa e la pagina Post un'altra). Post e caroselli pagano la
 * sola immagine di copertina (costoDeiPost); le storie generano le loro
 * immagini col motore scelto, al massimo una a storia.
 */
export function costiPerImpostazioni(brand: BrandCosto): Array<{ cosa: string; testo: string }> {
  return GENERAZIONI_CON_COSTO.map((g) => {
    const costo = g.copertina ? costoDeiPost(brand, g.immagini) : costoStimato(brand?.image_model, g.immagini);
    // Revisione v7: euro e crediti insieme, come sotto «Genera».
    if (costo.crediti > 0) return { cosa: g.cosa, testo: testoCosto(costo) };
    return { cosa: g.cosa, testo: `gratis, perché ${PERCHE_GRATIS_REPERTORIO}` };
  });
}
