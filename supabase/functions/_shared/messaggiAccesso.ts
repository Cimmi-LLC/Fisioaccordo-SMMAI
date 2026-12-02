// Messaggi per chi usa il sito quando l'accesso non passa (revisione v5,
// 02/12/2026: «niente messaggi in inglese o tecnici»). I controlli in auth.ts
// restano com'erano; i loro testi («JWT invalido», «limite di 20 chiamate ogni
// 60s su generate-content») sono per i log, non per lo studio.

/** Login mancante o scaduto (401) o servizio non configurato (500). */
export function messaggioLogin(status: number): string {
  return status === 401
    ? "La sessione è scaduta: esci, rientra e riprova."
    : "Il servizio non risponde: riprova tra poco.";
}

/** Brand mancante (400), non dell'utente (403) o non controllabile (500). */
export function messaggioBrand(status: number): string {
  if (status === 400) return "Manca il brand: scegline uno e riprova.";
  if (status === 403) return "Questo brand non risulta tuo o non esiste più: ricarica la pagina e riprova.";
  return "Non riesco a controllare il brand: riprova tra poco.";
}

/** Troppe richieste in poco tempo. `cosa`: «post», «slide»… */
export function messaggioLimite(cosa: string): string {
  return `Hai chiesto molti ${cosa} in pochi secondi: aspetta un minuto e riprova.`;
}
