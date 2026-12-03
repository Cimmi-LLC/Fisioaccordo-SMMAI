// Durata massima delle generazioni lunghe (note revisione v4 del reparto
// social, riga 1 «Tenuta sotto sforzo»; v5, priorità 2).
//
// Il 27/11/2026 tre generazioni di storie sono rimaste aperte 76, 74 e 97
// secondi e la quarta è stata chiusa dal gateway a 150 secondi con un 504
// senza spiegazioni (log function_edge_logs). Qui ogni funzione che genera si
// dà una scadenza sotto i 150 secondi del gateway: allo scadere chiude le
// chiamate al modello e risponde con una frase in italiano, invece di restare
// appesa e farsi chiudere da fuori.
//
// File PURO (niente Deno.*): lo provano anche i test vitest del sito.

/** Tempo massimo di una generazione, sotto i 150 s dopo cui il gateway chiude la richiesta. */
export const DURATA_MASSIMA_MS = 135_000;

/** Tempo massimo di una singola chiamata al modello. */
export const CHIAMATA_MASSIMA_MS = 120_000;

/** Sotto questo margine non si comincia un tentativo nuovo: non finirebbe in tempo. */
export const MARGINE_MINIMO_MS = 5_000;

export const MESSAGGIO_TEMPO_SCADUTO =
  "La generazione ha superato i due minuti e l'ho fermata, per non tenere occupato il server. Riprova fra un minuto; se chiedi tanti contenuti insieme, chiedine meno alla volta.";

/** Istante (ms) entro cui la generazione deve finire. */
export function scadenzaDa(inizio: number = Date.now(), durata: number = DURATA_MASSIMA_MS): number {
  return inizio + durata;
}

/** Millisecondi che restano prima della scadenza (mai negativi). */
export function msRestanti(scadenza: number, ora: number = Date.now()): number {
  return Math.max(0, scadenza - ora);
}

/**
 * Quanto può durare la prossima chiamata: il minimo fra il suo tetto e il
 * tempo che resta. null se il tempo rimasto non basta per cominciarla.
 */
export function tempoPerChiamata(
  scadenza: number | undefined,
  massimo: number = CHIAMATA_MASSIMA_MS,
  ora: number = Date.now(),
): number | null {
  if (scadenza === undefined) return massimo;
  const resto = msRestanti(scadenza, ora);
  if (resto < MARGINE_MINIMO_MS) return null;
  return Math.min(massimo, resto);
}

/** Errore di tempo scaduto: chi lo riceve risponde con MESSAGGIO_TEMPO_SCADUTO. */
export class TempoScaduto extends Error {
  readonly tempoScaduto = true;
  constructor(messaggio: string = MESSAGGIO_TEMPO_SCADUTO) {
    super(messaggio);
    this.name = "TempoScaduto";
  }
}

export function eTempoScaduto(e: unknown): boolean {
  if (e instanceof TempoScaduto) return true;
  const n = (e as { name?: unknown })?.name;
  return n === "TempoScaduto" || n === "TimeoutError" || n === "AbortError";
}

/**
 * Un fetch che si chiude da solo al tempo dato (o alla scadenza, se arriva
 * prima). Lancia TempoScaduto se scade.
 */
export async function fetchEntro(
  url: string,
  init: RequestInit,
  opz: { scadenza?: number; massimoMs?: number } = {},
): Promise<Response> {
  const ms = tempoPerChiamata(opz.scadenza, opz.massimoMs ?? CHIAMATA_MASSIMA_MS);
  if (ms === null) throw new TempoScaduto();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (e) {
    if (ctrl.signal.aborted) throw new TempoScaduto();
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
