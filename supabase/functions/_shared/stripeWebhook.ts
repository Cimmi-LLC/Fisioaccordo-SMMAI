// Stripe → app: firma degli eventi e cosa cambiare nel database (11/12/2026).
//
// Funzioni pure, provate in stripeWebhook_test.ts. La funzione stripe-webhook
// le usa e scrive nel database con il service role.
//
// Come arriva l'utente: i link di pagamento si aprono dall'app con
// ?client_reference_id=<id dell'utente>, che Stripe rimette nella sessione
// di pagamento (checkout.session.completed). Gli eventi dopo (rinnovi,
// pagamenti falliti, abbonamento chiuso) si ritrovano dall'id
// dell'abbonamento o del cliente Stripe salvati al primo pagamento.
//
// Sullo stesso account Stripe (fisioaccordo.it) passano anche GestioMed, i
// corsi e il webinar di InfoAccordo, le rate dei pazienti: anche loro usano
// client_reference_id con un codice a forma di UUID. Per questo un pagamento
// conta solo se viene da uno dei link qui sotto (campo payment_link della
// sessione) o porta metadata.app = "social-manager-ai".

/** I link di pagamento dell'app (creati l'11/12/2026), con i crediti che danno. */
export const LINK_PAGAMENTO_APP: Readonly<Record<string, { crediti: number } | { abbonamento: true }>> = {
  plink_1UlVVPLJceKlo3i849VcHkO5: { abbonamento: true }, // abbonamento base 49 €/mese
  plink_1UlVVzLJceKlo3i8VcuzXb4j: { crediti: 100 }, // 10 €
  plink_1UlVWVLJceKlo3i8qyDEZHKG: { crediti: 500 }, // 45 €
  plink_1UlVWwLJceKlo3i8LyPUmF4u: { crediti: 1000 }, // 80 €
};

/** Il metadato che segna un pagamento dell'app, per i link fatti in futuro. */
export const METADATO_APP = "social-manager-ai";

/** Quanti crediti dà un pagamento singolo, dal prezzo (in centesimi). */
export const CREDITI_PER_IMPORTO: Readonly<Record<number, number>> = {
  1000: 100, // 100 crediti a 10 €
  4500: 500, // 500 crediti a 45 €
  8000: 1000, // 1.000 crediti a 80 €
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Tolleranza della firma: un evento più vecchio di 5 minuti si rifiuta. */
export const TOLLERANZA_SECONDI = 300;

function esadecimale(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function ugualiATempoCostante(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Controlla l'intestazione Stripe-Signature (t=…,v1=…) sul corpo grezzo.
 * Restituisce un motivo se la firma non va, null se va bene.
 */
export async function erroreFirmaStripe(
  corpo: string,
  intestazione: string | null,
  segreto: string,
  oraSecondi: number = Math.floor(Date.now() / 1000),
): Promise<string | null> {
  if (!segreto) return "segreto del webhook mancante";
  if (!intestazione) return "intestazione Stripe-Signature mancante";
  let t: number | null = null;
  const firme: string[] = [];
  for (const parte of intestazione.split(",")) {
    const i = parte.indexOf("=");
    if (i < 0) continue;
    const k = parte.slice(0, i).trim();
    const v = parte.slice(i + 1).trim();
    if (k === "t" && /^\d+$/.test(v)) t = Number(v);
    if (k === "v1" && v) firme.push(v);
  }
  if (t === null || firme.length === 0) return "intestazione Stripe-Signature non valida";
  if (Math.abs(oraSecondi - t) > TOLLERANZA_SECONDI) return "evento fuori tempo";
  const chiave = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(segreto),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const attesa = esadecimale(await crypto.subtle.sign("HMAC", chiave, new TextEncoder().encode(`${t}.${corpo}`)));
  return firme.some((f) => ugualiATempoCostante(f, attesa)) ? null : "firma non valida";
}

export type Azione =
  | {
    tipo: "abbonamento_pagato";
    userId: string;
    customerId: string | null;
    subscriptionId: string | null;
    stato: string;
    coupon: string | null;
  }
  | { tipo: "stato_abbonamento"; subscriptionId: string | null; customerId: string | null; stato: string; periodoFine: string | null }
  | { tipo: "crediti_comprati"; userId: string; crediti: number; importoCentesimi: number; sessionId: string }
  | { tipo: "ignora"; motivo: string };

// deno-lint-ignore no-explicit-any
type Oggetto = Record<string, any>;

const testo = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const idDi = (v: unknown): string | null => testo(v) ?? (v && typeof v === "object" ? testo((v as Oggetto).id) : null);

function fineDelPeriodo(sub: Oggetto): string | null {
  // Dalla versione 2025-03-31 dell'API la fine del periodo sta sulle righe.
  const sec = typeof sub.current_period_end === "number"
    ? sub.current_period_end
    : typeof sub.items?.data?.[0]?.current_period_end === "number"
    ? sub.items.data[0].current_period_end
    : null;
  return sec === null ? null : new Date(sec * 1000).toISOString();
}

function abbonamentoDellaFattura(fattura: Oggetto): string | null {
  return idDi(fattura.subscription) ??
    idDi(fattura.parent?.subscription_details?.subscription) ??
    idDi(fattura.lines?.data?.[0]?.subscription);
}

/** Da un evento di Stripe a cosa cambiare nel database. */
export function azioneDaEvento(evento: Oggetto): Azione {
  const tipo = testo(evento?.type);
  const ogg: Oggetto = evento?.data?.object ?? {};
  if (!tipo) return { tipo: "ignora", motivo: "evento senza tipo" };

  if (tipo === "checkout.session.completed" || tipo === "checkout.session.async_payment_succeeded") {
    const link = idDi(ogg.payment_link);
    const voceLink = link ? LINK_PAGAMENTO_APP[link] : undefined;
    if (!voceLink && ogg.metadata?.app !== METADATO_APP) {
      return { tipo: "ignora", motivo: `pagamento di un altro prodotto dell'account (${link ?? "senza link"})` };
    }
    const userId = testo(ogg.client_reference_id);
    if (!userId || !UUID.test(userId)) return { tipo: "ignora", motivo: "pagamento senza utente dell'app (client_reference_id)" };
    if (ogg.mode === "subscription") {
      const pagato = ogg.payment_status === "paid" || ogg.payment_status === "no_payment_required";
      const sconto = Number(ogg.total_details?.amount_discount ?? 0) > 0;
      return {
        tipo: "abbonamento_pagato",
        userId,
        customerId: idDi(ogg.customer),
        subscriptionId: idDi(ogg.subscription),
        stato: pagato ? "active" : "incomplete",
        coupon: sconto ? (testo(ogg.discounts?.[0]?.promotion_code) ?? testo(ogg.discounts?.[0]?.coupon) ?? "sconto") : null,
      };
    }
    if (ogg.mode === "payment") {
      if (ogg.payment_status !== "paid") return { tipo: "ignora", motivo: "pagamento singolo non ancora incassato" };
      const sessionId = testo(ogg.id);
      if (!sessionId) return { tipo: "ignora", motivo: "sessione senza id" };
      const importo = Number(ogg.amount_total ?? 0);
      const daMetadati = Number(ogg.metadata?.crediti);
      const daLink = voceLink && "crediti" in voceLink ? voceLink.crediti : undefined;
      const crediti = Number.isInteger(daMetadati) && daMetadati > 0 ? daMetadati : (daLink ?? CREDITI_PER_IMPORTO[importo]);
      if (!crediti) return { tipo: "ignora", motivo: `importo ${importo} senza pacchetto di crediti` };
      return { tipo: "crediti_comprati", userId, crediti, importoCentesimi: importo, sessionId };
    }
    return { tipo: "ignora", motivo: `sessione di tipo ${ogg.mode}` };
  }

  if (tipo === "customer.subscription.created" || tipo === "customer.subscription.updated" || tipo === "customer.subscription.deleted") {
    const stato = tipo === "customer.subscription.deleted" ? "canceled" : (testo(ogg.status) ?? "incomplete");
    return {
      tipo: "stato_abbonamento",
      subscriptionId: idDi(ogg.id),
      customerId: idDi(ogg.customer),
      stato,
      periodoFine: fineDelPeriodo(ogg),
    };
  }

  if (tipo === "invoice.payment_failed") {
    const subscriptionId = abbonamentoDellaFattura(ogg);
    if (!subscriptionId) return { tipo: "ignora", motivo: "fattura senza abbonamento" };
    return { tipo: "stato_abbonamento", subscriptionId, customerId: idDi(ogg.customer), stato: "past_due", periodoFine: null };
  }

  return { tipo: "ignora", motivo: `evento ${tipo} non usato` };
}
