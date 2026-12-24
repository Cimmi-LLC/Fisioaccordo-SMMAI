// Disdetta dell'abbonamento dall'app (20/12/2026): testi e letture per la
// finestra nelle Impostazioni e per la scheda «Disdette» di Admin.
//
// Decisione del titolare: per disdire basta un pulsante e una domanda sul
// motivo; la prima volta che uno prova a disdire gli si offre un mese in
// regalo; poi si disdice in due clic. Tutto il lavoro lo fa la funzione del
// server disdetta-abbonamento (regola in supabase/functions/_shared/disdetta.ts):
// qui non si decide niente.

import { PREZZO_MESE_EURO } from '@/lib/abbonamento';

/** I motivi, nell'ordine in cui si leggono. I codici sono gli stessi del server. */
export const MOTIVI_DISDETTA = [
  { codice: 'costa_troppo', etichetta: 'Costa troppo per me' },
  { codice: 'la_uso_poco', etichetta: 'La uso poco, non ho tempo' },
  { codice: 'contenuti', etichetta: 'I contenuti non mi convincono' },
  { codice: 'manca_funzione', etichetta: 'Mi manca una funzione' },
  { codice: 'difficile', etichetta: 'È difficile da usare o non funziona bene' },
  { codice: 'altro_strumento', etichetta: "Uso un altro strumento o un'agenzia" },
  { codice: 'chiudo_attivita', etichetta: "Chiudo o metto in pausa l'attività" },
  { codice: 'altro', etichetta: 'Altro' },
] as const;
export type CodiceMotivo = typeof MOTIVI_DISDETTA[number]['codice'];

export const DETTAGLIO_MASSIMO = 1000;

export function etichettaMotivo(codice: string): string {
  return MOTIVI_DISDETTA.find((m) => m.codice === codice)?.etichetta ?? codice;
}

// ── Lo stato che dà il server ─────────────────────────────────────────────

export interface StatoDisdetta {
  /** Il server ha la chiave dei pagamenti: senza, si torna all'email. */
  configurato: boolean;
  /** C'è un abbonamento che si può disdire. */
  abbonato: boolean;
  come: 'fine_periodo' | 'subito' | null;
  /** Già disdetto: resta attivo fino a questo giorno. */
  disdettaDal: string | null;
  periodoFine: string | null;
  /** Si può offrire il mese in regalo. */
  offerta: boolean;
}

export const DISDETTA_NON_DISPONIBILE: StatoDisdetta = {
  configurato: false, abbonato: false, come: null, disdettaDal: null, periodoFine: null, offerta: false,
};

const data = (v: unknown): string | null => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null);

/** Legge la risposta di «stato»; qualunque cosa strana vale «non disponibile». */
export function leggiStatoDisdetta(corpo: unknown): StatoDisdetta {
  if (!corpo || typeof corpo !== 'object') return DISDETTA_NON_DISPONIBILE;
  const c = corpo as Record<string, unknown>;
  if (c.configurato !== true) return DISDETTA_NON_DISPONIBILE;
  const come = c.come === 'fine_periodo' || c.come === 'subito' ? c.come : null;
  return {
    configurato: true,
    abbonato: c.abbonato === true && come !== null,
    come,
    disdettaDal: data(c.disdettaDal),
    periodoFine: data(c.periodoFine),
    offerta: c.offerta === true && come !== null,
  };
}

// ── Le frasi ──────────────────────────────────────────────────────────────

/** «12 gennaio 2027», con l'ora di Roma. Null se la data manca. */
export function giornoLungo(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome' });
}

/** Cosa succede se disdice adesso (prima di confermare). */
export function cosaSuccede(s: Pick<StatoDisdetta, 'come' | 'periodoFine'>): string {
  if (s.come === 'subito') return "L'abbonamento si chiude subito e non ti addebitiamo più niente.";
  const fine = giornoLungo(s.periodoFine);
  return fine
    ? `L'abbonamento resta attivo fino al ${fine}, il periodo che hai già pagato. Poi si chiude e non paghi più niente.`
    : "L'abbonamento resta attivo fino alla fine del periodo che hai già pagato. Poi si chiude e non paghi più niente.";
}

/** L'offerta del mese in regalo. */
export function testoOfferta(periodoFine: string | null): { titolo: string; testo: string } {
  const fine = giornoLungo(periodoFine);
  return {
    titolo: 'Prima di andare: il prossimo mese te lo regaliamo',
    testo: `${fine ? `Al rinnovo del ${fine}` : 'Al prossimo rinnovo'} non paghi niente: un mese intero in regalo, per riprovare con calma. `
      + `Dopo, l'abbonamento continua a ${PREZZO_MESE_EURO} € al mese e lo puoi disdire quando vuoi, da qui.`,
  };
}

export type EsitoDisdetta =
  | { esito: 'mese_regalato'; prossimoRinnovo: string | null }
  | { esito: 'disdetta'; come: 'fine_periodo' | 'subito'; finoAl: string | null }
  | { esito: 'annullata' };

/** La frase che si legge quando è fatta. */
export function testoFatto(e: EsitoDisdetta): { titolo: string; testo: string } {
  if (e.esito === 'mese_regalato') {
    const fine = giornoLungo(e.prossimoRinnovo);
    return {
      titolo: 'Fatto: il prossimo mese è in regalo',
      testo: `${fine ? `Al rinnovo del ${fine}` : 'Al prossimo rinnovo'} non paghi niente. L'abbonamento resta attivo e non devi fare altro.`,
    };
  }
  if (e.esito === 'annullata') {
    return { titolo: 'Abbonamento riattivato', testo: "La disdetta è annullata: l'abbonamento continua come prima." };
  }
  if (e.come === 'subito') {
    return { titolo: 'Abbonamento disdetto', testo: "L'abbonamento è chiuso e non ti addebitiamo più niente." };
  }
  const fine = giornoLungo(e.finoAl);
  return {
    titolo: 'Abbonamento disdetto',
    testo: `${fine ? `Resta attivo fino al ${fine}` : 'Resta attivo fino alla fine del periodo pagato'}, poi si chiude e non paghi più niente. Se cambi idea, lo riattivi da questa pagina con un clic.`,
  };
}

/** Legge la risposta di un'azione andata bene; null se non si capisce. */
export function leggiEsito(corpo: unknown): EsitoDisdetta | null {
  if (!corpo || typeof corpo !== 'object') return null;
  const c = corpo as Record<string, unknown>;
  if (c.ok !== true) return null;
  if (c.esito === 'mese_regalato') return { esito: 'mese_regalato', prossimoRinnovo: data(c.prossimoRinnovo) };
  if (c.esito === 'annullata') return { esito: 'annullata' };
  if (c.esito === 'disdetta') return { esito: 'disdetta', come: c.come === 'subito' ? 'subito' : 'fine_periodo', finoAl: data(c.finoAl) };
  return null;
}

export const ERRORE_DISDETTA = 'Non siamo riusciti a completare la richiesta. Riprova tra poco: non è cambiato nulla.';

/** Il messaggio d'errore del server (già in italiano), o quello generico. */
export function messaggioDisdetta(corpo: unknown): string {
  const m = corpo && typeof corpo === 'object' ? (corpo as { error?: unknown }).error : null;
  return typeof m === 'string' && m.trim() ? m.trim() : ERRORE_DISDETTA;
}

// ── Admin: i motivi raccolti ──────────────────────────────────────────────

export interface RigaDisdetta {
  id: string;
  user_id: string;
  motivo: string;
  dettaglio: string;
  offerta_mostrata: boolean;
  esito: string;
  creata_il: string;
}

export const ETICHETTE_ESITO: Record<string, string> = {
  disdetta: 'Ha disdetto',
  mese_regalato: 'Ha accettato il mese in regalo',
  in_sospeso: 'Si è fermato prima di disdire',
};

export interface RiepilogoDisdette {
  disdette: number;
  mesiRegalati: number;
  inSospeso: number;
  /** Quante offerte del mese in regalo sono state viste, e quante accettate. */
  offerteViste: number;
  /** I motivi, dal più frequente. */
  motivi: { codice: string; etichetta: string; quanti: number }[];
}

export function riepilogoDisdette(righe: RigaDisdetta[]): RiepilogoDisdette {
  const conta = new Map<string, number>();
  let disdette = 0, mesiRegalati = 0, inSospeso = 0, offerteViste = 0;
  for (const r of righe) {
    conta.set(r.motivo, (conta.get(r.motivo) ?? 0) + 1);
    if (r.esito === 'disdetta') disdette++;
    else if (r.esito === 'mese_regalato') mesiRegalati++;
    else inSospeso++;
    if (r.offerta_mostrata && r.esito !== 'in_sospeso') offerteViste++;
  }
  const motivi = [...conta.entries()]
    .map(([codice, quanti]) => ({ codice, etichetta: etichettaMotivo(codice), quanti }))
    .sort((a, b) => b.quanti - a.quanti || a.etichetta.localeCompare(b.etichetta, 'it'));
  return { disdette, mesiRegalati, inSospeso, offerteViste, motivi };
}
