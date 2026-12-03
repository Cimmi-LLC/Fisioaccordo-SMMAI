/**
 * Shared Gemini API client with retry on transient errors.
 *
 * Retries on 503 (server overload), 429 (rate limit) and 5xx with
 * exponential backoff. Other errors propagate immediately.
 *
 * Durata massima (note revisione v4, riga 1 «Tenuta sotto sforzo»): ogni
 * tentativo si chiude dopo `tempoMassimoMs` (120 s di serie) e, se chi chiama
 * passa una `scadenza`, non si comincia un tentativo che non finirebbe in
 * tempo. Prima un Gemini lento teneva la funzione aperta fino ai 150 s del
 * gateway, che la chiudeva con un 504 senza spiegazioni.
 */

import { CHIAMATA_MASSIMA_MS, MARGINE_MINIMO_MS, msRestanti, tempoPerChiamata } from "./durata.ts";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

interface GeminiCallOpts {
  apiKey: string;
  model?: string;              // default: gemini-2.5-flash
  body: any;                    // full Gemini request body
  maxRetries?: number;          // default 3
  baseDelayMs?: number;         // default 1000 (1s, 2s, 4s)
  /** Tetto di ogni tentativo, in ms (di serie CHIAMATA_MASSIMA_MS, 120 s). */
  tempoMassimoMs?: number;
  /** Istante (ms) entro cui tutta la generazione deve finire: vedi durata.ts. */
  scadenza?: number;
}

export interface GeminiCallResult {
  ok: boolean;
  status: number;
  data?: any;
  errorBody?: string;
  attempts: number;
  /** Vero se la chiamata è stata chiusa perché il tempo era finito. */
  tempo?: boolean;
}

/**
 * Call Gemini's generateContent endpoint with automatic retry on 503/429/5xx.
 * Returns a structured result so the caller can inspect status before throwing.
 */
export async function callGeminiWithRetry(opts: GeminiCallOpts): Promise<GeminiCallResult> {
  const model = opts.model || "gemini-2.5-flash";
  const url = `${GEMINI_BASE}/${model}:generateContent?key=${opts.apiKey}`;
  const maxRetries = opts.maxRetries ?? 3;
  const baseDelay = opts.baseDelayMs ?? 1000;

  let lastStatus = 0;
  let lastErrorBody = "";

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const durata = tempoPerChiamata(opts.scadenza, opts.tempoMassimoMs ?? CHIAMATA_MASSIMA_MS);
    if (durata === null) {
      console.warn(`Gemini: tempo finito prima del tentativo ${attempt}`);
      return { ok: false, status: 504, errorBody: "tempo scaduto", attempts: attempt - 1, tempo: true };
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), durata);
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(opts.body),
        signal: ctrl.signal,
      });
      if (response.ok) {
        try {
          const data = await response.json();
          return { ok: true, status: response.status, data, attempts: attempt };
        } catch (e) {
          if (ctrl.signal.aborted) {
            console.warn(`Gemini: risposta oltre ${Math.round(durata / 1000)} s, chiusa (tentativo ${attempt})`);
            return { ok: false, status: 504, errorBody: "tempo scaduto", attempts: attempt, tempo: true };
          }
          return { ok: false, status: response.status, errorBody: "Invalid JSON", attempts: attempt };
        }
      }
      lastStatus = response.status;
      try { lastErrorBody = await response.text(); } catch { lastErrorBody = ""; }
    } catch (e) {
      if (ctrl.signal.aborted) {
        // Un tentativo arrivato al suo tetto non si ripete: il prossimo
        // durerebbe uguale e farebbe superare la durata massima.
        console.warn(`Gemini: nessuna risposta in ${Math.round(durata / 1000)} s, chiusa (tentativo ${attempt})`);
        return { ok: false, status: 504, errorBody: "tempo scaduto", attempts: attempt, tempo: true };
      }
      // Network error — retry
      lastErrorBody = e instanceof Error ? e.message : String(e);
      console.warn(`Gemini network error attempt ${attempt}:`, lastErrorBody);
      if (attempt < maxRetries) {
        await new Promise(r => setTimeout(r, pausaPrima(baseDelay * Math.pow(2, attempt - 1), opts.scadenza)));
        continue;
      }
      return { ok: false, status: 0, errorBody: lastErrorBody, attempts: attempt };
    } finally {
      clearTimeout(timer);
    }

    // Retry on 503 (overload), 429 (rate), 500/502/504 (transient)
    const isRetryable = response.status === 503
      || response.status === 429
      || response.status === 500
      || response.status === 502
      || response.status === 504;

    if (!isRetryable || attempt === maxRetries) {
      console.error(`Gemini ${response.status} (final, attempt ${attempt}):`, lastErrorBody.slice(0, 300));
      return { ok: false, status: response.status, errorBody: lastErrorBody, attempts: attempt };
    }

    // Backoff: 1s, 2s, 4s (mai oltre la scadenza)
    const delay = pausaPrima(baseDelay * Math.pow(2, attempt - 1), opts.scadenza);
    console.warn(`Gemini ${response.status} attempt ${attempt}/${maxRetries}, retrying in ${delay}ms`);
    await new Promise(r => setTimeout(r, delay));
  }

  return { ok: false, status: lastStatus, errorBody: lastErrorBody, attempts: maxRetries };
}

/** La pausa fra due tentativi, accorciata se la scadenza è vicina. */
function pausaPrima(ms: number, scadenza?: number): number {
  if (scadenza === undefined) return ms;
  return Math.max(0, Math.min(ms, msRestanti(scadenza) - MARGINE_MINIMO_MS));
}
