import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { azioneDaEvento, erroreFirmaStripe } from "./stripeWebhook.ts";

const SEGRETO = "whsec_prova_finta";
const UTENTE = "11111111-2222-3333-4444-555555555555";
const LINK_ABBONAMENTO = "plink_1UlVVPLJceKlo3i849VcHkO5";

async function firma(corpo: string, t: number, segreto = SEGRETO): Promise<string> {
  const chiave = await crypto.subtle.importKey("raw", new TextEncoder().encode(segreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", chiave, new TextEncoder().encode(`${t}.${corpo}`));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.test("Firma: giusta passa, sbagliata o vecchia no", async () => {
  const corpo = '{"id":"evt_1"}';
  const t = 1_800_000_000;
  const giusta = await firma(corpo, t);
  assertEquals(await erroreFirmaStripe(corpo, `t=${t},v1=${giusta}`, SEGRETO, t + 10), null);
  assertEquals(await erroreFirmaStripe(corpo, `t=${t},v1=deadbeef,v1=${giusta}`, SEGRETO, t), null);
  assertEquals(await erroreFirmaStripe(corpo + " ", `t=${t},v1=${giusta}`, SEGRETO, t), "firma non valida");
  assertEquals(await erroreFirmaStripe(corpo, `t=${t},v1=${await firma(corpo, t, "altro")}`, SEGRETO, t), "firma non valida");
  assertEquals(await erroreFirmaStripe(corpo, `t=${t},v1=${giusta}`, SEGRETO, t + 301), "evento fuori tempo");
  assertEquals(await erroreFirmaStripe(corpo, null, SEGRETO, t), "intestazione Stripe-Signature mancante");
  assertEquals(await erroreFirmaStripe(corpo, `v1=${giusta}`, SEGRETO, t), "intestazione Stripe-Signature non valida");
  assertEquals(await erroreFirmaStripe(corpo, `t=${t},v1=${giusta}`, "", t), "segreto del webhook mancante");
});

Deno.test("Abbonamento pagato: utente, cliente, abbonamento, coupon", () => {
  const a = azioneDaEvento({
    type: "checkout.session.completed",
    data: { object: {
      id: "cs_1", mode: "subscription", payment_status: "paid", client_reference_id: UTENTE,
      payment_link: LINK_ABBONAMENTO, customer: "cus_1", subscription: "sub_1", total_details: { amount_discount: 0 },
    } },
  });
  assertEquals(a, { tipo: "abbonamento_pagato", userId: UTENTE, customerId: "cus_1", subscriptionId: "sub_1", stato: "active", coupon: null });
});

Deno.test("Abbonamento col coupon a 0 €: attivo anche senza pagamento", () => {
  const a = azioneDaEvento({
    type: "checkout.session.completed",
    data: { object: {
      id: "cs_2", mode: "subscription", payment_status: "no_payment_required", client_reference_id: UTENTE,
      payment_link: LINK_ABBONAMENTO, customer: "cus_2", subscription: "sub_2", total_details: { amount_discount: 4900 },
      discounts: [{ coupon: "co_1", promotion_code: "promo_1" }],
    } },
  });
  assertEquals(a.tipo, "abbonamento_pagato");
  if (a.tipo === "abbonamento_pagato") {
    assertEquals(a.stato, "active");
    assertEquals(a.coupon, "promo_1");
  }
});

Deno.test("Senza utente dell'app o con un id strano: si ignora", () => {
  for (const ref of [undefined, "", "abc", "1; drop table"]) {
    const a = azioneDaEvento({ type: "checkout.session.completed", data: { object: { mode: "subscription", payment_status: "paid", client_reference_id: ref, payment_link: LINK_ABBONAMENTO } } });
    assertEquals(a.tipo, "ignora");
  }
});

Deno.test("Pagamenti degli altri prodotti dello stesso account Stripe: si ignorano", () => {
  // GestioMed, corsi e webinar di InfoAccordo, rate: anche loro con un UUID in client_reference_id.
  const altri = [
    { mode: "subscription", payment_status: "paid", client_reference_id: UTENTE, amount_total: 4900 },
    { mode: "subscription", payment_status: "paid", client_reference_id: UTENTE, amount_total: 2900, payment_link: "plink_altro" },
    { mode: "payment", payment_status: "paid", client_reference_id: UTENTE, amount_total: 1000, payment_link: { id: "plink_altro" } },
    { mode: "payment", payment_status: "paid", client_reference_id: UTENTE, amount_total: 4500, metadata: { prodotto: "corso" } },
  ];
  for (const s of altri) assertEquals(azioneDaEvento({ type: "checkout.session.completed", data: { object: { id: "cs_x", ...s } } }).tipo, "ignora");
  // Un link nuovo dell'app, fatto più avanti, si riconosce dal metadato.
  const nuovo = azioneDaEvento({ type: "checkout.session.completed", data: { object: {
    id: "cs_y", mode: "payment", payment_status: "paid", client_reference_id: UTENTE, amount_total: 1000,
    payment_link: "plink_nuovo", metadata: { app: "social-manager-ai" },
  } } });
  assertEquals(nuovo.tipo === "crediti_comprati" ? nuovo.crediti : 0, 100);
});

Deno.test("Crediti: dai metadati, se no dal link, se no dal prezzo del pacchetto", () => {
  const base = { mode: "payment", payment_status: "paid", client_reference_id: UTENTE, metadata: { app: "social-manager-ai" } };
  assertEquals(
    azioneDaEvento({ type: "checkout.session.completed", data: { object: { ...base, id: "cs_a", amount_total: 1000 } } }),
    { tipo: "crediti_comprati", userId: UTENTE, crediti: 100, importoCentesimi: 1000, sessionId: "cs_a" },
  );
  const p500 = azioneDaEvento({ type: "checkout.session.completed", data: { object: { ...base, id: "cs_b", amount_total: 4500 } } });
  assertEquals(p500.tipo === "crediti_comprati" ? p500.crediti : 0, 500);
  const p1000 = azioneDaEvento({ type: "checkout.session.completed", data: { object: { ...base, id: "cs_c", amount_total: 8000 } } });
  assertEquals(p1000.tipo === "crediti_comprati" ? p1000.crediti : 0, 1000);
  const meta = azioneDaEvento({ type: "checkout.session.completed", data: { object: { ...base, id: "cs_d", amount_total: 999, metadata: { app: "social-manager-ai", crediti: "250" } } } });
  const dalLink = azioneDaEvento({ type: "checkout.session.completed", data: { object: { mode: "payment", payment_status: "paid", client_reference_id: UTENTE, id: "cs_g", amount_total: 4500, payment_link: "plink_1UlVWVLJceKlo3i8qyDEZHKG" } } });
  assertEquals(dalLink.tipo === "crediti_comprati" ? dalLink.crediti : 0, 500);
  assertEquals(meta.tipo === "crediti_comprati" ? meta.crediti : 0, 250);
  assertEquals(azioneDaEvento({ type: "checkout.session.completed", data: { object: { ...base, id: "cs_e", amount_total: 1234 } } }).tipo, "ignora");
  assertEquals(azioneDaEvento({ type: "checkout.session.completed", data: { object: { ...base, id: "cs_f", amount_total: 1000, payment_status: "unpaid" } } }).tipo, "ignora");
});

Deno.test("Stato dell'abbonamento: rinnovo, pagamento fallito, chiusura", () => {
  assertEquals(
    azioneDaEvento({ type: "customer.subscription.updated", data: { object: { id: "sub_1", customer: "cus_1", status: "past_due", items: { data: [{ current_period_end: 1_800_000_000 }] } } } }),
    { tipo: "stato_abbonamento", subscriptionId: "sub_1", customerId: "cus_1", stato: "past_due", periodoFine: new Date(1_800_000_000_000).toISOString() },
  );
  const chiuso = azioneDaEvento({ type: "customer.subscription.deleted", data: { object: { id: "sub_1", customer: "cus_1", status: "active" } } });
  assertEquals(chiuso.tipo === "stato_abbonamento" ? chiuso.stato : "", "canceled");
  const fallito = azioneDaEvento({ type: "invoice.payment_failed", data: { object: { customer: "cus_1", parent: { subscription_details: { subscription: "sub_9" } } } } });
  assertEquals(fallito, { tipo: "stato_abbonamento", subscriptionId: "sub_9", customerId: "cus_1", stato: "past_due", periodoFine: null });
  assertEquals(azioneDaEvento({ type: "invoice.paid", data: { object: {} } }).tipo, "ignora");
});
