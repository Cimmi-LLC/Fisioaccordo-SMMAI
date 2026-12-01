/**
 * Pull a human-readable message out of anything that can be thrown / returned
 * as an error: Error instance, Supabase FunctionsError, plain object, string.
 * Use this in toast `description` so the user sees the REAL reason — not a
 * generic "Errore. Riprova." that hides the diagnosis.
 */
export function extractErrorMessage(err: unknown, fallback = 'Errore sconosciuto'): string {
  if (!err) return fallback;
  if (typeof err === 'string') return err.length > 300 ? err.slice(0, 300) + '…' : err;
  if (err instanceof Error) return err.message || fallback;
  if (typeof err === 'object') {
    const e = err as Record<string, any>;
    // Supabase functions: error.context?.body sometimes carries the real msg
    if (e.message) return String(e.message);
    if (e.error_description) return String(e.error_description);
    if (e.error) return typeof e.error === 'string' ? e.error : (e.error.message || JSON.stringify(e.error).slice(0, 200));
    if (e.msg) return String(e.msg);
    try {
      return JSON.stringify(e).slice(0, 300);
    } catch {
      return fallback;
    }
  }
  return String(err);
}

// ── Errori in italiano, con cosa fare dopo (note revisione v4, 27/11/2026:
// «Edge Function returned a non-2xx status code», «Richiede la chiave OpenAI
// configurata» comparivano a vista). ──

const TRADUZIONI: [RegExp, string][] = [
  [/non-2xx|edge function|functionshttperror|status code 5\d\d|internal server error/i, 'Il server non è riuscito a finire il lavoro. Riprova tra un minuto; se succede ancora, scrivici.'],
  [/timed? ?out|timeout|deadline|aborted|aborterror|504|gateway/i, 'Il server non ha risposto in tempo. Riprova; se chiedi molti contenuti insieme, prova con meno.'],
  [/failed to fetch|networkerror|network request failed|load failed|err_network|fetch failed/i, 'Non riusciamo a collegarci. Controlla la connessione e riprova.'],
  [/rate.?limit|too many requests|429|quota/i, 'Hai fatto molte richieste di fila. Aspetta un minuto e riprova.'],
  [/jwt|not authenticated|unauthori[sz]ed|401|invalid.*token|session.*expired/i, 'La sessione è scaduta. Esci e rientra, poi riprova.'],
  [/forbidden|403|permission denied|not allowed/i, 'Non hai il permesso per questa operazione su questo brand.'],
  [/openai|api key|apikey|chiave .*configurat/i, 'Questa funzione non è ancora attiva sul tuo account. Scrivici per attivarla.'],
  [/unexpected token|json|parse|formato che non riesco/i, 'La risposta è arrivata incompleta. Riprova: se chiedi molti contenuti insieme, prova con meno.'],
  [/not found|404|non trovat/i, 'Non l\'abbiamo trovato: controlla il nome o il link e riprova.'],
  [/payload too large|413|too large|troppo grand/i, 'Il file è troppo grande. Prova con uno più leggero.'],
];

/** Il messaggio è già scritto per le persone (italiano, niente sigle tecniche)? */
function giaInItaliano(m: string): boolean {
  return /[àèéìòù]|\b(?:riprova|non |il |la |per |del |della |hai |sono |è )/i.test(m) && !/[A-Z][a-z]+[A-Z]|_|\bstatus\b|\bnull\b|\bundefined\b|\.txt\b|\.ts\b/.test(m);
}

/**
 * Un errore qualsiasi trasformato in una frase in italiano con cosa fare dopo.
 * Nomi di campo, di file e sigle tecniche non arrivano mai all'interfaccia.
 */
export function messaggioErrore(err: unknown, fallback = 'Qualcosa non è andato. Riprova tra poco.'): string {
  const m = extractErrorMessage(err, '');
  if (!m) return fallback;
  for (const [re, frase] of TRADUZIONI) if (re.test(m)) return frase;
  return giaInItaliano(m) ? m : fallback;
}
