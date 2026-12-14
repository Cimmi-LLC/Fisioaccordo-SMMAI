// Abbonamento e prova gratuita nel sito (11/12/2026).
//
// Decisioni del titolare: 14 giorni di prova gratuita senza carta, poi 49 € al
// mese con 200 crediti al mese compresi; se il pagamento non va a buon fine
// l'app si ferma; ai clienti FisioAccordo l'abbonamento base è gratis col
// «coupon Fisioaccordo» (si inserisce nella pagina di pagamento di Stripe);
// crediti in più a pacchetti.
//
// La regola vera sta nel database (accesso_mio, migrazione 20261211100000) e
// nelle funzioni del server, che rifiutano generazioni e pubblicazioni: qui si
// legge lo stato per mostrarlo e si preparano i link di pagamento.

export const PREZZO_MESE_EURO = 49;
export const CREDITI_COMPRESI_MESE = 200;
export const GIORNI_PROVA = 14;
/** Dove si scrive per disdire (lo stesso indirizzo di Privacy e cancellazione dati). */
export const EMAIL_DISDETTA = 'teamcimmi@gmail.com';

/**
 * I link di pagamento di Stripe (Payment Links, pubblici per definizione),
 * account Stripe «fisioaccordo.it», creati l'11/12/2026. Vuoto = il pulsante
 * non compare.
 */
export const LINK_STRIPE = {
  abbonamento: 'https://buy.stripe.com/6oUdRabjd4525cq3JycMM3k',
  crediti100: 'https://buy.stripe.com/6oU3cw9b5596fR47ZOcMM3l',
  crediti500: 'https://buy.stripe.com/5kQ9AU1ID9pm7ky6VKcMM3m',
  crediti1000: 'https://buy.stripe.com/6oU28s72XfNK20ea7WcMM3n',
  /**
   * Portale clienti di Stripe: cambio carta e fatture. La disdetta dal portale
   * è spenta perché sullo stesso account ci sono anche le rate dei pazienti e i
   * clienti dell'agenzia: si disdice scrivendoci.
   */
  gestione: 'https://billing.stripe.com/p/login/cNi5kE0Ezbxu6gu0xmcMM00',
} as const;

export const PACCHETTI_CREDITI = [
  { crediti: 100, euro: 10, link: 'crediti100' },
  { crediti: 500, euro: 45, link: 'crediti500' },
  { crediti: 1000, euro: 80, link: 'crediti1000' },
] as const;

export type MotivoAccesso =
  | 'admin' | 'esente' | 'abbonamento' | 'pagamento_in_corso' | 'prova' | 'prova_finita' | 'pagamento_fallito' | 'abbonamento_chiuso';

export type StatoAccesso =
  | { stato: 'caricamento' }
  | { stato: 'non_disponibile' }
  | { stato: 'pronto'; consentito: boolean; motivo: MotivoAccesso; provaFine: string | null; periodoFine: string | null };

export const ACCESSO_IN_CARICAMENTO: StatoAccesso = { stato: 'caricamento' };
export const ACCESSO_NON_DISPONIBILE: StatoAccesso = { stato: 'non_disponibile' };

const MOTIVI: readonly MotivoAccesso[] = ['admin', 'esente', 'abbonamento', 'pagamento_in_corso', 'prova', 'prova_finita', 'pagamento_fallito', 'abbonamento_chiuso'];

/** La risposta di accesso_mio(). Qualunque errore vuol dire «non disponibile». */
export function leggiRispostaAccesso(risposta: { data?: unknown; error?: unknown } | null | undefined): StatoAccesso {
  if (!risposta || risposta.error) return ACCESSO_NON_DISPONIBILE;
  const riga = Array.isArray(risposta.data) ? risposta.data[0] : risposta.data;
  if (!riga || typeof riga !== 'object') return ACCESSO_NON_DISPONIBILE;
  const r = riga as { consentito?: unknown; motivo?: unknown; prova_fine?: unknown; periodo_fine?: unknown };
  if (typeof r.consentito !== 'boolean' || !MOTIVI.includes(r.motivo as MotivoAccesso)) return ACCESSO_NON_DISPONIBILE;
  return {
    stato: 'pronto',
    consentito: r.consentito,
    motivo: r.motivo as MotivoAccesso,
    provaFine: typeof r.prova_fine === 'string' ? r.prova_fine : null,
    periodoFine: typeof r.periodo_fine === 'string' ? r.periodo_fine : null,
  };
}

/** Giorni di prova che restano (arrotondati per eccesso, mai sotto zero). */
export function giorniDiProva(provaFine: string | null, ora: number = Date.now()): number {
  if (!provaFine) return 0;
  const fine = Date.parse(provaFine);
  if (!Number.isFinite(fine)) return 0;
  return Math.max(0, Math.ceil((fine - ora) / 86_400_000));
}

/**
 * Il link di pagamento con l'utente dentro: Stripe rimanda indietro
 * client_reference_id e così il pagamento si attacca all'account giusto.
 */
export function linkConUtente(base: string, userId: string | null | undefined, email?: string | null): string | null {
  if (!base || !userId) return null;
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    return null;
  }
  url.searchParams.set('client_reference_id', userId);
  if (email) url.searchParams.set('prefilled_email', email);
  return url.toString();
}

export interface Avviso {
  tono: 'info' | 'allarme';
  testo: string;
  pulsante: string;
  /** Quale link apre il pulsante. */
  link: 'abbonamento' | 'gestione';
}

/** La riga in alto nell'app. Null quando non c'è niente da dire. */
export function avvisoAccesso(s: StatoAccesso, ora: number = Date.now()): Avviso | null {
  if (s.stato !== 'pronto') return null;
  switch (s.motivo) {
    case 'prova': {
      const g = giorniDiProva(s.provaFine, ora);
      const quando = g <= 1 ? 'Ultimo giorno di prova gratuita' : `Prova gratuita: ti restano ${g} giorni`;
      return { tono: 'info', testo: `${quando}. Poi ${PREZZO_MESE_EURO} € al mese, con ${CREDITI_COMPRESI_MESE} crediti compresi.`, pulsante: "Attiva l'abbonamento", link: 'abbonamento' };
    }
    case 'prova_finita':
      return { tono: 'allarme', testo: "La prova gratuita è finita: per generare e pubblicare attiva l'abbonamento.", pulsante: "Attiva l'abbonamento", link: 'abbonamento' };
    case 'pagamento_fallito':
      return { tono: 'allarme', testo: "Il pagamento dell'abbonamento non è andato a buon fine: generazioni e pubblicazioni sono ferme finché non lo aggiorni.", pulsante: 'Aggiorna il pagamento', link: 'gestione' };
    case 'abbonamento_chiuso':
      return { tono: 'allarme', testo: "L'abbonamento non è attivo: per generare e pubblicare riattivalo.", pulsante: "Riattiva l'abbonamento", link: 'abbonamento' };
    default:
      return null;
  }
}

/** Il portale clienti di Stripe (carta e fatture), con l'email già scritta. */
export function linkPortale(email?: string | null): string | null {
  if (!LINK_STRIPE.gestione) return null;
  try {
    const url = new URL(LINK_STRIPE.gestione);
    if (email) url.searchParams.set('prefilled_email', email);
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Il link da aprire per un avviso. Col pagamento fallito si va solo al
 * portale (aggiornare la carta): mai alla pagina dell'abbonamento, che ne
 * aprirebbe un secondo.
 */
export function linkDellAvviso(a: Avviso, userId: string | null | undefined, email?: string | null): string | null {
  if (a.link === 'gestione') return linkPortale(email);
  return linkConUtente(LINK_STRIPE.abbonamento, userId, email);
}
