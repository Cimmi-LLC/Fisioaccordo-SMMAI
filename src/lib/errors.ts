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
// configurata» comparivano a vista). Revisione v5 (02/12/2026): restava
// «Errore analisi. Edge Function returned a non-2xx status code» in Analisi
// post e l'errore in inglese del file finto. Si aggiungono gli errori in
// inglese di Gemini, del login e del database; un messaggio già scritto in
// italiano per le persone («Video troppo grande. Max 20 MB…») resta com'è. ──

// Revisione v6: «Gemini non ha scritto il copione (503)» e «Gemini è
// temporaneamente sovraccarico. Riprova tra 30 secondi.» passavano com'erano,
// perché sembravano italiano. Il servizio carico e le troppe richieste hanno
// una frase loro; ogni altro messaggio che nomina un fornitore o un codice
// tecnico diventa «Il servizio non ha risposto, riprova tra poco.».
export const ERRORE_SERVIZIO_CARICO = 'Il servizio di scrittura è molto carico in questo momento. Riprova tra 30 secondi.';
export const ERRORE_TROPPE_RICHIESTE = 'Troppe richieste in poco tempo: riprova tra qualche minuto.';
export const ERRORE_SERVIZIO = 'Il servizio non ha risposto, riprova tra poco.';

/** Nomi di fornitori e sigle che le persone non devono mai leggere. */
const NOMI_TECNICI = /\b(?:gemini|apify|supabase|freepik|lovable|openai|edge\s?functions?)\b|\(\s*\d{3}\s*\)|non-2xx/i;

/** Errori tecnici: si traducono sempre, anche dentro una frase italiana. */
const TECNICI: [RegExp, string][] = [
  [/\b503\b|overload|sovraccaric|service unavailable|\bunavailable\b|molto carico/i, ERRORE_SERVIZIO_CARICO],
  [/invalid login credentials|invalid email or password/i, 'Email o password non corrette. Controllale e riprova, oppure recupera la password.'],
  [/email not confirmed/i, "Devi ancora confermare l'email: apri il messaggio che ti abbiamo mandato e premi il link, poi accedi."],
  [/user already registered|already been registered|already exists.*user|email.*already.*(?:use|registered)/i, "Con questa email c'è già un account: accedi, oppure recupera la password."],
  [/password should be at least|password.*(?:too short|at least \d+ characters)|weak.?password/i, 'La password è troppo corta o troppo semplice: allungala, con lettere e numeri, e riprova.'],
  [/lovable|payment required|\b402\b|insufficient.*(?:credit|fund|quota)|billing/i, 'Il servizio che genera i testi ha raggiunto il limite di spesa. Scrivici: lo riattiviamo noi.'],
  [/unsupported (?:mime|file|media)|mime.?type|invalid argument|could not (?:process|decode|read) (?:the )?(?:file|video|image|media)|no pages|corrupt/i, "Non riesco a leggere questo file. Controlla che sia un video o un'immagine che si apre sul tuo telefono, poi riprova."],
  [/non-2xx|edge function|functionshttperror|functionsrelayerror|functionsfetcherror|status code 5\d\d|internal server error|(?:api error|status|http|error|code)\D{0,12}5\d\d|bad gateway/i, 'Il server non è riuscito a finire il lavoro. Riprova tra un minuto; se succede ancora, scrivici.'],
  [/timed? ?out|timeout|deadline|aborted|aborterror|\b504\b|gateway/i, 'Il server non ha risposto in tempo. Riprova; se chiedi molti contenuti insieme, prova con meno.'],
  [/failed to fetch|networkerror|network request failed|load failed|err_network|err_internet|fetch failed|the internet connection appears to be offline/i, 'Non riusciamo a collegarci. Controlla la connessione e riprova.'],
  [/rate.?limit|too many requests|\b429\b|quota|resource_exhausted|troppe richieste/i, ERRORE_TROPPE_RICHIESTE],
  [/jwt|not authenticated|unauthori[sz]ed|\b401\b|invalid.*token|refresh.?token|session.*(?:expired|missing|not found)|auth session missing/i, 'La sessione è scaduta. Esci e rientra, poi riprova.'],
  [/forbidden|\b403\b|permission denied|not allowed|row-level security|violates.*policy/i, 'Non hai il permesso per questa operazione su questo brand.'],
  [/openai|api.?key|apikey|chiave .*configurat|non configurat[ao]/i, 'Questa funzione non è ancora attiva sul tuo account. Scrivici per attivarla.'],
  [/duplicate key|already exists|unique constraint/i, 'C\'è già un elemento uguale. Cambia il nome o aggiorna la pagina e riprova.'],
  [/unexpected token|is not valid json|json|parse|formato che non riesco/i, 'La risposta è arrivata incompleta. Riprova: se chiedi molti contenuti insieme, prova con meno.'],
  [/payload too large|\b413\b|entity too large|too large|exceeded the maximum allowed size/i, 'Il file è troppo grande. Prova con uno più leggero.'],
  [/not found|\b404\b/i, 'Non l\'abbiamo trovato: controlla il nome o il link e riprova.'],
];

/** Messaggi italiani generici: si sostituiscono solo se non sono già scritti per le persone. */
const ITALIANI: [RegExp, string][] = [
  [/troppo grand/i, 'Il file è troppo grande. Prova con uno più leggero.'],
  [/non trovat/i, 'Non l\'abbiamo trovato: controlla il nome o il link e riprova.'],
];

/** Il messaggio è già scritto per le persone (italiano, niente sigle tecniche)? */
function giaInItaliano(m: string): boolean {
  return /[àèéìòù]|\b(?:riprova|non |il |la |per |del |della |hai |sono |è )/i.test(m) && !/[A-Z][a-z]+[A-Z]|_|\bstatus\b|\bnull\b|\bundefined\b|\bNaN\b|\[object|\.txt\b|\.ts\b/.test(m)
    && !/\b(?:error|failed|cannot|invalid|exception|the|is not)\b/i.test(m);
}

/**
 * Un errore qualsiasi trasformato in una frase in italiano con cosa fare dopo.
 * Nomi di campo, di file e sigle tecniche non arrivano mai all'interfaccia.
 */
export function messaggioErrore(err: unknown, fallback = 'Qualcosa non è andato. Riprova tra poco.'): string {
  const m = extractErrorMessage(err, '');
  if (!m) return fallback;
  for (const [re, frase] of TECNICI) if (re.test(m)) return frase;
  // Un fornitore o un codice tecnico nel messaggio: mai a vista, anche se il
  // resto della frase è in italiano.
  if (NOMI_TECNICI.test(m)) return ERRORE_SERVIZIO;
  if (giaInItaliano(m)) return m;
  for (const [re, frase] of ITALIANI) if (re.test(m)) return frase;
  return fallback;
}
