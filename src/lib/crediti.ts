// Crediti spesi, tetto mensile e saldo (revisione v7 del reparto social,
// 03/12/2026: «l'utente non vede quanto ha speso né quanto gli resta»).
//
// Qui c'è la regola dei crediti, in un punto solo lato sito. La stessa regola
// in SQL sta nella migrazione supabase/migrations/20261203120000_crediti_registro.sql
// (funzioni crediti_immagini, crediti_motore, crediti_per_immagine): deve dare
// gli stessi numeri. Lo controlla src/lib/__tests__/crediti.test.ts sui casi di
// crediti-casi.json, eseguiti su un Postgres vero da scripts/verifica-crediti-sql.mjs.
//
// LA REGOLA
// 1. Contano solo le immagini fatte dal modello delle immagini. Le generazioni
//    di solo testo (post, caroselli, reel, analisi, idee) sono gratis, come
//    dicono le Impostazioni; le slide disegnate dallo strumento (layout) sono
//    gratis; la creazione del template del brand non è nel listino mostrato
//    alle persone, quindi non conta.
// 2. Le immagini si leggono dalle fasi dello storico in cui il modello ha
//    lavorato (FASI_CON_IMMAGINI): dal campo `immagini` delle righe nuove,
//    altrimenti dal costo stimato registrato dal server (0,04 $ a immagine).
// 3. Il motore: quello registrato nella riga (`image_model`), altrimenti quello
//    di oggi del brand, altrimenti il predefinito (Nano Banana 2). Le righe
//    vecchie non hanno il motore: vale quello del brand quando la riga entra
//    nel registro, e da lì resta fermo.
// 4. Crediti = immagini × crediti a immagine del motore (CREDITI_PER_IMMAGINE).

import { CREDITI_PER_IMMAGINE, MOTORE_PREDEFINITO, motoreValido } from '@/lib/costiImmagini';

/** Le fasi dello storico (metadata.phase) in cui il modello delle immagini ha lavorato. */
export const FASI_CON_IMMAGINI = [
  'produce-slides',
  'resume-slides',
  'regenerate-slide',
  'scoperte-automatiche',
  'foto-storie',
] as const;

/** Costo stimato a immagine scritto dal server nelle righe vecchie (COST_NB2_IMAGE_1K). */
export const USD_PER_IMMAGINE_REGISTRATA = 0.04;

/** Difesa da valori sbagliati: nessuna generazione fa più di 1000 immagini. */
export const IMMAGINI_MASSIME_PER_RIGA = 1000;

type Metadati = Record<string, unknown>;

function comeOggetto(metadata: unknown): Metadati | null {
  return metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata as Metadati : null;
}

const numeroFinito = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

const limita = (n: number): number => Math.min(IMMAGINI_MASSIME_PER_RIGA, Math.max(0, n));

/** Quante immagini ha fatto il modello in questa riga dello storico. */
export function immaginiDellaGenerazione(metadata: unknown): number {
  const m = comeOggetto(metadata);
  if (!m) return 0;
  if (!(FASI_CON_IMMAGINI as readonly unknown[]).includes(m.phase)) return 0;
  if (m.layout === true) return 0;
  const esplicite = numeroFinito(m.immagini);
  if (esplicite !== null) return limita(Math.round(esplicite));
  const usd = numeroFinito(m.estimated_cost_usd);
  // Arrotondato a 4 decimali prima della divisione, come in SQL: 0,06 / 0,04
  // in virgola mobile fa 1,4999…, in SQL 1,5.
  if (usd !== null) return limita(Math.round(Math.round(usd * 10000) / (USD_PER_IMMAGINE_REGISTRATA * 10000)));
  return 0;
}

/** Il motore con cui contare le immagini della riga. */
export function motoreDellaGenerazione(metadata: unknown, motoreBrand: unknown): string {
  const scritto = comeOggetto(metadata)?.image_model;
  if (motoreValido(scritto)) return scritto;
  if (motoreValido(motoreBrand)) return motoreBrand;
  return MOTORE_PREDEFINITO;
}

export interface CreditiDiUnaGenerazione {
  immagini: number;
  motore: string;
  crediti: number;
}

/** I crediti di una riga dello storico (generation_history.metadata) col motore del brand. */
export function creditiDellaGenerazione(metadata: unknown, motoreBrand?: unknown): CreditiDiUnaGenerazione {
  const immagini = immaginiDellaGenerazione(metadata);
  const motore = motoreDellaGenerazione(metadata, motoreBrand);
  return { immagini, motore, crediti: immagini * CREDITI_PER_IMMAGINE[motore] };
}

// ── Saldo ────────────────────────────────────────────────────────────────

/**
 * Lo stato del saldo nel sito. «non_disponibile»: il database non ha ancora
 * il registro dei crediti (migrazione non applicata) o non ha risposto; il
 * sito torna ai messaggi di prima, senza errori a schermo.
 */
export type StatoSaldo =
  | { stato: 'caricamento' }
  | { stato: 'non_disponibile' }
  | { stato: 'pronto'; speso: number; tetto: number | null; acquistati?: number };

export const SALDO_IN_CARICAMENTO: StatoSaldo = { stato: 'caricamento' };
export const SALDO_NON_DISPONIBILE: StatoSaldo = { stato: 'non_disponibile' };

const interoNonNegativo = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};

/**
 * La risposta di `crediti_saldo()` (una riga: speso_mese, tetto_mensile).
 * Qualunque errore (funzione che non esiste ancora, tabella mancante, rete)
 * vuol dire «non disponibile».
 */
export function leggiRispostaSaldo(risposta: { data?: unknown; error?: unknown } | null | undefined): StatoSaldo {
  if (!risposta || risposta.error) return SALDO_NON_DISPONIBILE;
  const riga = Array.isArray(risposta.data) ? risposta.data[0] : risposta.data;
  if (!riga || typeof riga !== 'object') return SALDO_NON_DISPONIBILE;
  const r = riga as { speso_mese?: unknown; tetto_mensile?: unknown; acquistati_residui?: unknown };
  const speso = interoNonNegativo(r.speso_mese);
  if (speso === null) return SALDO_NON_DISPONIBILE;
  const tetto = r.tetto_mensile == null ? null : interoNonNegativo(r.tetto_mensile);
  // Crediti comprati e non ancora usati (dall'11/12/2026): si aggiungono a
  // quelli del mese e non scadono.
  const acquistati = interoNonNegativo(r.acquistati_residui) ?? 0;
  return acquistati > 0 ? { stato: 'pronto', speso, tetto, acquistati } : { stato: 'pronto', speso, tetto };
}

/** «1 credito», «0 crediti», «12 crediti». */
export function nCrediti(n: number): string {
  return `${n} ${n === 1 ? 'credito' : 'crediti'}`;
}

/** Crediti che restano: quelli del mese (mai sotto zero) più quelli comprati, o null senza tetto. */
export function creditiRimasti(s: StatoSaldo): number | null {
  if (s.stato !== 'pronto' || s.tetto === null) return null;
  return Math.max(0, s.tetto - s.speso) + (s.acquistati ?? 0);
}

// ── Il riquadro dei crediti (menu e Impostazioni, 20/12/2026) ────────────
// Prima il menu diceva «Speso questo mese: 10 crediti», tagliato, e non si
// capiva «su quanti». Ora si leggono sempre tre numeri: usati, compresi nel
// mese, rimasti.

export interface QuadroCrediti {
  /** Crediti del mese già usati (mai più di quelli compresi, quando c'è un limite). */
  usati: number;
  /** Crediti compresi nel mese; null = nessun limite (account amministratore senza tetto). */
  compresi: number | null;
  /** Crediti comprati che restano: non scadono, si usano quando finiscono quelli del mese. */
  comprati: number;
  /** Quanti ne restano in tutto (del mese più comprati); null senza limite. */
  rimasti: number | null;
  /** Da 0 a 100: quanta parte dei crediti del mese è già usata. */
  percentuale: number;
  /** Non ne resta nessuno: le immagini non si generano finché non si ricomincia o non si comprano crediti. */
  finiti: boolean;
  /** Ne resta meno di un decimo e non ci sono crediti comprati di scorta. */
  quasiFiniti: boolean;
}

/** I numeri del riquadro dei crediti, o null finché il saldo non c'è. */
export function quadroCrediti(s: StatoSaldo): QuadroCrediti | null {
  if (s.stato !== 'pronto') return null;
  const comprati = s.acquistati ?? 0;
  if (s.tetto === null) {
    return { usati: s.speso, compresi: null, comprati, rimasti: null, percentuale: 0, finiti: false, quasiFiniti: false };
  }
  const usati = Math.min(s.speso, s.tetto);
  const rimasti = Math.max(0, s.tetto - s.speso) + comprati;
  const percentuale = s.tetto > 0 ? Math.round((usati / s.tetto) * 100) : 100;
  return {
    usati, compresi: s.tetto, comprati, rimasti, percentuale,
    finiti: rimasti === 0,
    quasiFiniti: rimasti > 0 && comprati === 0 && percentuale >= 90,
  };
}

/** «Usati 10 su 200», oppure «Usati 10» quando non c'è un limite. */
export function rigaUsati(q: QuadroCrediti): string {
  return q.compresi === null ? `Usati ${q.usati}` : `Usati ${q.usati} su ${q.compresi}`;
}

/** «Te ne restano 190», «Te ne restano 690, di cui 500 comprati», «Crediti finiti», «Nessun limite mensile». */
export function rigaRimasti(q: QuadroCrediti): string {
  if (q.rimasti === null) return 'Nessun limite mensile';
  if (q.finiti) return 'Crediti finiti';
  const base = `Te ne ${q.rimasti === 1 ? 'resta' : 'restano'} ${q.rimasti}`;
  return q.comprati > 0 ? `${base}, di cui ${q.comprati} ${q.comprati === 1 ? 'comprato' : 'comprati'}` : base;
}

/** Una riga sola, per il telefono: «Usati 10 su 200 crediti», «Usati 1 credito». */
export function rigaCreditiCorta(q: QuadroCrediti): string {
  return q.compresi === null ? `Usati ${nCrediti(q.usati)}` : `${rigaUsati(q)} crediti`;
}

/**
 * Il giorno in cui ripartono i crediti del mese: il 1° del mese dopo, ora di
 * Roma come nel database (crediti_inizio_mese). «1° gennaio».
 */
export function prossimoRinnovoCrediti(ora: Date = new Date()): string {
  const parti = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit' }).formatToParts(ora);
  const numero = (tipo: string) => Number(parti.find((x) => x.type === tipo)?.value);
  const anno = numero('year');
  const mese = numero('month'); // da 1 a 12
  const primo = new Date(Date.UTC(mese === 12 ? anno + 1 : anno, mese % 12, 1, 12));
  return `1° ${new Intl.DateTimeFormat('it-IT', { month: 'long', timeZone: 'UTC' }).format(primo)}`;
}

/** La frase sotto la barra, nelle Impostazioni: i tre numeri detti a parole e quando ripartono. */
export function spiegazioneCrediti(q: QuadroCrediti, rinnovo: string): string {
  if (q.compresi === null) {
    return `Dal 1° del mese hai usato ${nCrediti(q.usati)}. Il tuo è un account amministratore: non ha un limite mensile. Il conteggio riparte il ${rinnovo}.`;
  }
  const riparte = `I crediti del mese ripartono il ${rinnovo}.`;
  if (q.finiti) {
    return `Hai usato tutti i ${q.compresi} crediti del mese. I testi restano gratis; per generare altre immagini compra dei crediti qui sotto, oppure aspetta il ${rinnovo}, quando ripartono.`;
  }
  if (q.comprati > 0 && q.usati >= q.compresi) {
    return `Hai usato tutti i ${q.compresi} crediti del mese: ora usi quelli comprati, che non scadono. Te ne ${q.comprati === 1 ? 'resta' : 'restano'} ${q.comprati}. ${riparte}`;
  }
  if (q.comprati > 0) {
    const delMese = q.compresi - q.usati;
    return `Hai usato ${nCrediti(q.usati)} su ${q.compresi} del mese: te ne ${delMese === 1 ? 'resta' : 'restano'} ${delMese}. In più hai ${nCrediti(q.comprati)} ${q.comprati === 1 ? 'comprato, che non scade' : 'comprati, che non scadono'}: si usano quando finiscono quelli del mese. ${riparte}`;
  }
  return `Hai usato ${nCrediti(q.usati)} su ${q.compresi}: te ne ${q.rimasti === 1 ? 'resta' : 'restano'} ${q.rimasti}. ${riparte}`;
}

/** La frase dopo il costo stimato, sotto «Genera». */
export function fraseSaldoDopoCosto(s: StatoSaldo): string | null {
  if (s.stato !== 'pronto') return null;
  const rimasti = creditiRimasti(s);
  return rimasti === null
    ? `Questo mese hai speso ${nCrediti(s.speso)}.`
    : `Questo mese ti ${rimasti === 1 ? 'resta' : 'restano'} ${nCrediti(rimasti)}.`;
}

/**
 * Avviso prima di generare: il costo stimato supera i crediti rimasti. Dall'11/12/2026
 * (abbonamento e crediti a pagamento, decisione del titolare) il server non
 * genera le immagini se i crediti non bastano: l'avviso dice di comprarne
 * altri. Senza tetto, o col costo dentro il saldo, nessun avviso.
 */
export function avvisoSaldo(costoCrediti: number, s: StatoSaldo, opzioni: { almassimo?: boolean } = {}): string | null {
  const rimasti = creditiRimasti(s);
  if (rimasti === null || !(costoCrediti > 0) || costoCrediti <= rimasti) return null;
  const costo = opzioni.almassimo ? `può costare fino a ${nCrediti(costoCrediti)}` : `costa circa ${nCrediti(costoCrediti)}`;
  const resto = rimasti === 0
    ? 'questo mese non ti restano crediti'
    : `questo mese ti ${rimasti === 1 ? 'resta' : 'restano'} ${nCrediti(rimasti)}`;
  return `Attenzione: questa generazione ${costo} e ${resto}. Compra altri crediti dalle Impostazioni per generare le immagini.`;
}

// ── Tetto (pagina Admin) ─────────────────────────────────────────────────

export const TETTO_MASSIMO = 1_000_000;

/** Il campo del tetto: vuoto = nessun tetto; altrimenti un numero intero da 0 a 1.000.000. */
export function leggiTetto(testo: string): { ok: true; tetto: number | null } | { ok: false; errore: string } {
  const t = testo.trim().replace(/\./g, '');
  if (t === '') return { ok: true, tetto: null };
  if (!/^\d+$/.test(t)) return { ok: false, errore: 'Scrivi un numero intero di crediti, oppure lascia vuoto per nessun tetto.' };
  const n = Number(t);
  if (n > TETTO_MASSIMO) return { ok: false, errore: 'Il tetto va da 0 a 1.000.000 crediti.' };
  return { ok: true, tetto: n };
}

/** Una riga della pagina Admin: un utente, i suoi studi, i crediti del mese e il tetto. */
export interface RigaCreditiAdmin {
  user_id: string;
  email: string | null;
  studi: string | null;
  speso_mese: number;
  tetto_mensile: number | null;
}

/**
 * La risposta di `crediti_admin_elenco()`. Con un errore (funzione che non
 * esiste ancora) il tetto non si può impostare: `disponibile` è false.
 */
export function leggiElencoCrediti(risposta: { data?: unknown; error?: unknown } | null | undefined): { disponibile: boolean; righe: RigaCreditiAdmin[] } {
  if (!risposta || risposta.error || !Array.isArray(risposta.data)) return { disponibile: false, righe: [] };
  const righe = risposta.data
    .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && typeof (r as { user_id?: unknown }).user_id === 'string')
    .map((r) => ({
      user_id: r.user_id as string,
      email: typeof r.email === 'string' ? r.email : null,
      studi: typeof r.studi === 'string' ? r.studi : null,
      speso_mese: interoNonNegativo(r.speso_mese) ?? 0,
      tetto_mensile: r.tetto_mensile == null ? null : interoNonNegativo(r.tetto_mensile),
    }));
  return { disponibile: true, righe };
}
