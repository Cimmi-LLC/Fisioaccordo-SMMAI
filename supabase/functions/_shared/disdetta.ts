// Disdetta dell'abbonamento dall'app (20/12/2026).
//
// Decisione del titolare: per disdire basta un pulsante e una domanda sul
// motivo («per darci la possibilità di migliorare»); la prima volta che uno
// prova a disdire gli si offre un mese in regalo; poi si disdice in due clic.
// Prima si disdiceva solo scrivendo un'email.
//
// Qui c'è tutta la regola, senza Deno e senza rete, provata in
// disdetta_test.ts. La funzione disdetta-abbonamento ci mette il database
// (Archivio) e Stripe (ClientStripe).
//
// Come si disdice:
// - abbonamento attivo: resta attivo fino alla fine del periodo già pagato,
//   poi Stripe lo chiude da solo (cancel_at_period_end);
// - pagamento fallito o in sospeso: si chiude subito.
//
// Il mese in regalo: un coupon del 100% che vale per una sola fattura
// (duration = once), messo sull'abbonamento. Si offre solo a chi paga il prezzo
// pieno: mettere uno sconto su un abbonamento ne sostituisce gli altri, e chi
// ha già il codice dei clienti (abbonamento a 0 €) lo perderebbe.

export const MOTIVI_DISDETTA = [
  "costa_troppo",
  "la_uso_poco",
  "contenuti",
  "manca_funzione",
  "difficile",
  "altro_strumento",
  "chiudo_attivita",
  "altro",
] as const;
export type MotivoDisdetta = typeof MOTIVI_DISDETTA[number];

/** Quanto può essere lungo il testo libero. */
export const DETTAGLIO_MASSIMO = 1000;

/** Il coupon del mese in regalo sull'account Stripe (creato alla prima occorrenza). */
export const COUPON_MESE_REGALO = {
  id: "smmai-mese-in-regalo",
  nome: "Social Manager AI: un mese in regalo", // al massimo 40 caratteri
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── La richiesta che arriva dal sito ──────────────────────────────────────

export type Richiesta =
  | { azione: "stato" }
  | { azione: "motivo"; motivo: MotivoDisdetta; dettaglio: string }
  | { azione: "accetta_mese"; richiesta: string }
  | { azione: "disdici"; richiesta: string }
  | { azione: "annulla" };

export function leggiRichiesta(corpo: unknown): Richiesta | { errore: string } {
  const c = corpo && typeof corpo === "object" ? corpo as Record<string, unknown> : {};
  switch (c.azione) {
    case "stato":
    case "annulla":
      return { azione: c.azione };
    case "motivo": {
      if (!(MOTIVI_DISDETTA as readonly unknown[]).includes(c.motivo)) return { errore: "Scegli un motivo dall'elenco." };
      const dettaglio = typeof c.dettaglio === "string" ? c.dettaglio.trim().slice(0, DETTAGLIO_MASSIMO) : "";
      return { azione: "motivo", motivo: c.motivo as MotivoDisdetta, dettaglio };
    }
    case "accetta_mese":
    case "disdici":
      if (typeof c.richiesta !== "string" || !UUID.test(c.richiesta)) return { errore: "Richiesta di disdetta non valida." };
      return { azione: c.azione, richiesta: c.richiesta };
    default:
      return { errore: "Azione non riconosciuta." };
  }
}

// ── La riga dell'abbonamento e cosa se ne può fare ────────────────────────

export interface RigaAbbonamento {
  stripe_subscription_id: string | null;
  stripe_stato: string | null;
  periodo_fine: string | null;
  coupon: string | null;
  disdetta_dal: string | null;
  mese_regalato_il: string | null;
}

export type ComeDisdire = "fine_periodo" | "subito";

/** Come si chiude questo abbonamento, o null se non c'è niente da disdire. */
export function comeDisdire(r: RigaAbbonamento | null | undefined): ComeDisdire | null {
  if (!r?.stripe_subscription_id) return null;
  switch (r.stripe_stato) {
    case "active":
    case "trialing":
      return "fine_periodo";
    case "past_due":
    case "unpaid":
    case "incomplete":
    case "paused":
      return "subito";
    default: // canceled, incomplete_expired, vuoto
      return null;
  }
}

/** Il giorno in cui finisce un abbonamento già disdetto e ancora attivo, o null. */
export function disdettaInCorso(r: RigaAbbonamento | null | undefined, ora: number): string | null {
  if (!r?.disdetta_dal || comeDisdire(r) !== "fine_periodo") return null;
  const fine = Date.parse(r.disdetta_dal);
  return Number.isFinite(fine) && fine > ora ? r.disdetta_dal : null;
}

/**
 * Il mese in regalo si può offrire? Solo a chi ha un abbonamento attivo a
 * prezzo pieno, non l'ha mai ricevuto, non ha già visto l'offerta in una
 * disdetta portata a termine e non ha una disdetta in corso.
 */
export function offertaPossibile(r: RigaAbbonamento | null | undefined, offertaGiaVista: boolean, ora: number): boolean {
  if (!r || r.stripe_stato !== "active" || !r.stripe_subscription_id) return false;
  if (r.coupon || r.mese_regalato_il || offertaGiaVista) return false;
  return disdettaInCorso(r, ora) === null;
}

// ── Stripe ────────────────────────────────────────────────────────────────

// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Oggetto = Record<string, any>;

export type Fetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<{ status: number; json(): Promise<unknown> }>;

export class ErroreStripe extends Error {
  constructor(public status: number, public codice: string | null, messaggio: string) {
    super(messaggio);
    this.name = "ErroreStripe";
  }
}

/** La fine del periodo pagato (dalla versione 2025-03-31 dell'API sta sulle righe). */
export function fineDelPeriodo(sub: Oggetto): string | null {
  const sec = typeof sub?.current_period_end === "number"
    ? sub.current_period_end
    : typeof sub?.items?.data?.[0]?.current_period_end === "number"
    ? sub.items.data[0].current_period_end
    : null;
  return sec === null ? null : new Date(sec * 1000).toISOString();
}

/** L'abbonamento ha già uno sconto (il codice dei clienti, una promozione)? */
export function haSconti(sub: Oggetto): boolean {
  return (Array.isArray(sub?.discounts) && sub.discounts.length > 0) || Boolean(sub?.discount);
}

export interface ClientStripe {
  abbonamento(id: string): Promise<Oggetto>;
  disdiciAFinePeriodo(id: string, disdetto: boolean): Promise<Oggetto>;
  chiudiSubito(id: string): Promise<Oggetto>;
  assicuraCoupon(): Promise<void>;
  regalaMese(id: string): Promise<Oggetto>;
}

/**
 * Le poche chiamate a Stripe che servono, senza libreria. L'id dell'abbonamento
 * arriva sempre dal database (lo scrive solo stripe-webhook), mai dal sito.
 */
export function clientStripe(chiave: string, f: Fetch): ClientStripe {
  const chiama = async (metodo: "GET" | "POST" | "DELETE", percorso: string, parametri?: Record<string, string>, idempotenza?: string): Promise<Oggetto> => {
    const headers: Record<string, string> = { Authorization: `Bearer ${chiave}` };
    if (parametri) headers["Content-Type"] = "application/x-www-form-urlencoded";
    if (idempotenza && metodo === "POST") headers["Idempotency-Key"] = idempotenza;
    const risposta = await f(`https://api.stripe.com/v1/${percorso}`, {
      method: metodo,
      headers,
      body: parametri ? new URLSearchParams(parametri).toString() : undefined,
    });
    let corpo: Oggetto = {};
    try {
      corpo = (await risposta.json()) as Oggetto ?? {};
    } catch {
      corpo = {};
    }
    if (risposta.status >= 400) {
      throw new ErroreStripe(risposta.status, typeof corpo?.error?.code === "string" ? corpo.error.code : null, String(corpo?.error?.message ?? `Stripe ha risposto ${risposta.status}`));
    }
    return corpo;
  };
  const sub = (id: string) => `subscriptions/${encodeURIComponent(id)}`;
  return {
    abbonamento: (id) => chiama("GET", sub(id)),
    disdiciAFinePeriodo: (id, disdetto) => chiama("POST", sub(id), { cancel_at_period_end: disdetto ? "true" : "false" }),
    chiudiSubito: (id) => chiama("DELETE", sub(id)),
    assicuraCoupon: async () => {
      try {
        await chiama("GET", `coupons/${COUPON_MESE_REGALO.id}`);
        return;
      } catch (e) {
        if (!(e instanceof ErroreStripe) || e.status !== 404) throw e;
      }
      try {
        await chiama("POST", "coupons", {
          id: COUPON_MESE_REGALO.id,
          name: COUPON_MESE_REGALO.nome,
          percent_off: "100",
          duration: "once",
          "metadata[app]": "social-manager-ai",
        });
      } catch (e) {
        // Due persone nello stesso istante: il coupon l'ha già creato l'altra.
        if (!(e instanceof ErroreStripe) || e.codice !== "resource_already_exists") throw e;
      }
    },
    // La chiave di idempotenza: lo stesso abbonamento non riceve due volte il regalo.
    regalaMese: (id) => chiama("POST", sub(id), { "discounts[0][coupon]": COUPON_MESE_REGALO.id }, `smmai-mese-regalo-${id}`),
  };
}

// ── Il database, visto da qui ─────────────────────────────────────────────

export interface RichiestaSalvata {
  id: string;
  esito: string;
  offerta_mostrata: boolean;
}

export interface Archivio {
  abbonamento(userId: string): Promise<RigaAbbonamento | null>;
  /** Ha già visto l'offerta in una disdetta finita (accettata o rifiutata)? */
  offertaGiaVista(userId: string): Promise<boolean>;
  nuovaRichiesta(userId: string, motivo: MotivoDisdetta, dettaglio: string, offerta: boolean): Promise<string>;
  richiesta(userId: string, id: string): Promise<RichiestaSalvata | null>;
  chiudiRichiesta(id: string, esito: "mese_regalato" | "disdetta"): Promise<void>;
  segnaAbbonamento(userId: string, cambi: { disdetta_dal?: string | null; mese_regalato_il?: string | null }): Promise<void>;
}

// ── La regola, azione per azione ──────────────────────────────────────────

export interface Esito {
  status: number;
  corpo: Record<string, unknown>;
}

export const MESSAGGI_DISDETTA = {
  non_configurato: "La disdetta dall'app non è ancora attiva. Scrivici e la facciamo noi.",
  nessun_abbonamento: "Non c'è un abbonamento attivo da disdire.",
  gia_disdetto: "L'abbonamento è già disdetto.",
  richiesta_non_valida: "Questa richiesta di disdetta non è più valida: ricomincia.",
  offerta_non_disponibile: "Il mese in regalo non è più disponibile per questo abbonamento.",
  niente_da_annullare: "Non c'è una disdetta in corso da annullare.",
  pagamenti: "Non siamo riusciti a parlare con il sistema dei pagamenti. Riprova tra poco: non è cambiato nulla.",
} as const;

const no = (status: number, codice: keyof typeof MESSAGGI_DISDETTA): Esito => ({
  status,
  corpo: { error: MESSAGGI_DISDETTA[codice], codice },
});

/**
 * Fa quello che il sito chiede. `stripe` è null finché sul server non c'è la
 * chiave di Stripe: lo stato lo dice («configurato: false») e il sito torna
 * all'email; le altre azioni rispondono 503 senza toccare niente.
 */
export async function gestisciDisdetta(
  r: Richiesta,
  userId: string,
  db: Archivio,
  stripe: ClientStripe | null,
  ora: number = Date.now(),
): Promise<Esito> {
  const riga = await db.abbonamento(userId);
  const come = comeDisdire(riga);
  const inCorso = disdettaInCorso(riga, ora);

  if (r.azione === "stato") {
    const giaVista = come ? await db.offertaGiaVista(userId) : false;
    return {
      status: 200,
      corpo: {
        configurato: stripe !== null,
        abbonato: come !== null,
        come,
        disdettaDal: inCorso,
        periodoFine: riga?.periodo_fine ?? null,
        offerta: stripe !== null && offertaPossibile(riga, giaVista, ora),
      },
    };
  }

  if (!stripe) return no(503, "non_configurato");
  if (!riga || !come || !riga.stripe_subscription_id) return no(409, "nessun_abbonamento");
  const subId = riga.stripe_subscription_id;

  if (r.azione === "annulla") {
    if (!inCorso) return no(409, "niente_da_annullare");
    await stripe.disdiciAFinePeriodo(subId, false);
    await db.segnaAbbonamento(userId, { disdetta_dal: null });
    return { status: 200, corpo: { ok: true, esito: "annullata", periodoFine: riga.periodo_fine } };
  }

  if (inCorso) return no(409, "gia_disdetto");

  if (r.azione === "motivo") {
    const offerta = offertaPossibile(riga, await db.offertaGiaVista(userId), ora);
    const id = await db.nuovaRichiesta(userId, r.motivo, r.dettaglio, offerta);
    return { status: 200, corpo: { richiesta: id, offerta, come, periodoFine: riga.periodo_fine } };
  }

  const salvata = await db.richiesta(userId, r.richiesta);
  if (!salvata || salvata.esito !== "in_sospeso") return no(409, "richiesta_non_valida");

  if (r.azione === "accetta_mese") {
    if (!salvata.offerta_mostrata || !offertaPossibile(riga, await db.offertaGiaVista(userId), ora)) return no(409, "offerta_non_disponibile");
    const sub = await stripe.abbonamento(subId);
    if (sub.status !== "active" || sub.cancel_at_period_end === true || sub.cancel_at || haSconti(sub)) return no(409, "offerta_non_disponibile");
    // Prima si segna nel database, poi si regala: se Stripe non risponde si
    // torna indietro, e il regalo non può mai partire due volte.
    await db.segnaAbbonamento(userId, { mese_regalato_il: new Date(ora).toISOString() });
    try {
      await stripe.assicuraCoupon();
      await stripe.regalaMese(subId);
    } catch (e) {
      await db.segnaAbbonamento(userId, { mese_regalato_il: null });
      throw e;
    }
    await db.chiudiRichiesta(salvata.id, "mese_regalato");
    return { status: 200, corpo: { ok: true, esito: "mese_regalato", prossimoRinnovo: fineDelPeriodo(sub) ?? riga.periodo_fine } };
  }

  // disdici
  let finoAl: string;
  if (come === "fine_periodo") {
    const sub = await stripe.disdiciAFinePeriodo(subId, true);
    const fine = typeof sub.cancel_at === "number" ? new Date(sub.cancel_at * 1000).toISOString() : (fineDelPeriodo(sub) ?? riga.periodo_fine);
    finoAl = fine ?? new Date(ora).toISOString();
  } else {
    await stripe.chiudiSubito(subId);
    finoAl = new Date(ora).toISOString();
  }
  // Su Stripe la disdetta è fatta: se il database non risponde lo si scrive nei
  // log, ma a chi disdice si dice comunque che è andata.
  try {
    await db.segnaAbbonamento(userId, { disdetta_dal: finoAl });
    await db.chiudiRichiesta(salvata.id, "disdetta");
  } catch (e) {
    console.error("disdetta: fatta su Stripe, non segnata nel database:", e instanceof Error ? e.message : String(e));
  }
  return { status: 200, corpo: { ok: true, esito: "disdetta", come, finoAl } };
}
