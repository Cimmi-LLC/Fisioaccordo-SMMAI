// Tempo massimo sulle richieste del client Supabase (note revisione v4,
// 27/11/2026: dopo tre generazioni lunghe fallite le richieste al database
// restavano appese e tutte le pagine giravano su una rotella bianca per più
// di 25 minuti). Una richiesta che non risponde in tempo si chiude con un
// errore, e la pagina può dire «Non riusciamo a collegarci, riprova».
//
// Le Edge Functions NON hanno questo limite: le generazioni lunghe hanno già
// i loro tempi (e una chiusa a metà farebbe pagare la generazione per niente).

/** Letture dal database e dall'autenticazione. */
export const TEMPO_LETTURA_MS = 15_000;
/** Scritture (un Brand Kit con foto incorporate può pesare qualche MB). */
export const TEMPO_SCRITTURA_MS = 30_000;
/** Caricamento di foto e file nello storage. */
export const TEMPO_CARICAMENTO_MS = 120_000;

/** Tempo massimo per una richiesta, o null se non si limita. */
export function tempoMassimo(url: string, metodo = 'GET'): number | null {
  const u = String(url || '');
  const m = String(metodo || 'GET').toUpperCase();
  if (/\/functions\/v1\//.test(u)) return null;
  if (/\/realtime\/v1\//.test(u)) return null;
  if (/\/storage\/v1\//.test(u)) return m === 'GET' || m === 'HEAD' ? TEMPO_SCRITTURA_MS : TEMPO_CARICAMENTO_MS;
  return m === 'GET' || m === 'HEAD' ? TEMPO_LETTURA_MS : TEMPO_SCRITTURA_MS;
}

function indirizzo(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return (input as Request).url;
}

/** Un fetch che si ferma da solo dopo il tempo massimo (rispetta anche il segnale di chi chiama). */
export function fetchConTempo(base: typeof fetch = (input, init) => fetch(input, init)): typeof fetch {
  return (input: RequestInfo | URL, init?: RequestInit) => {
    const metodo = init?.method || (typeof input === 'object' && 'method' in input ? (input as Request).method : 'GET');
    const ms = tempoMassimo(indirizzo(input), metodo);
    if (ms == null) return base(input, init);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(new DOMException('Il server non ha risposto in tempo (timeout)', 'TimeoutError')), ms);
    const esterno = init?.signal;
    if (esterno) {
      if (esterno.aborted) ctrl.abort(esterno.reason);
      else esterno.addEventListener('abort', () => ctrl.abort(esterno.reason), { once: true });
    }
    return base(input, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(timer));
  };
}
