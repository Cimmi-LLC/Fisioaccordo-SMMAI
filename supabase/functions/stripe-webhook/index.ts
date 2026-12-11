// Riceve gli eventi di Stripe e aggiorna abbonamento e crediti (11/12/2026).
//
// Si chiama da Stripe, non dal sito: verify_jwt = false in config.toml e la
// sicurezza sta nella firma (segreto STRIPE_WEBHOOK_SECRET nei secret di
// Supabase, lo mette il titolare: non va mai scritto nel codice o in chat).
//
// Eventi da attivare su Stripe per questo indirizzo:
//   checkout.session.completed, checkout.session.async_payment_succeeded,
//   customer.subscription.created, customer.subscription.updated,
//   customer.subscription.deleted, invoice.payment_failed

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { azioneDaEvento, erroreFirmaStripe } from "../_shared/stripeWebhook.ts";

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Solo POST" }, 405);

  const segreto = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
  const corpo = await req.text();
  const errore = await erroreFirmaStripe(corpo, req.headers.get("stripe-signature"), segreto);
  if (errore) {
    console.warn("stripe-webhook: rifiutato:", errore);
    return json({ error: errore }, errore === "segreto del webhook mancante" ? 500 : 400);
  }

  // deno-lint-ignore no-explicit-any
  let evento: any;
  try {
    evento = JSON.parse(corpo);
  } catch {
    return json({ error: "corpo non valido" }, 400);
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const azione = azioneDaEvento(evento);
  const adesso = new Date().toISOString();

  try {
    if (azione.tipo === "abbonamento_pagato") {
      const { error } = await supabase.from("abbonamenti").upsert({
        user_id: azione.userId,
        stripe_customer_id: azione.customerId,
        stripe_subscription_id: azione.subscriptionId,
        stripe_stato: azione.stato,
        coupon: azione.coupon,
        aggiornato_il: adesso,
      }, { onConflict: "user_id" });
      if (error) throw error;
      console.log(`stripe-webhook: abbonamento ${azione.stato} per l'utente ${azione.userId}`);
    } else if (azione.tipo === "stato_abbonamento") {
      const filtro = azione.subscriptionId
        ? `stripe_subscription_id.eq.${azione.subscriptionId}`
        : `stripe_customer_id.eq.${azione.customerId}`;
      if (!azione.subscriptionId && !azione.customerId) {
        console.warn("stripe-webhook: abbonamento senza id, ignorato");
      } else {
        const cambi: Record<string, unknown> = { stripe_stato: azione.stato, aggiornato_il: adesso };
        if (azione.periodoFine) cambi.periodo_fine = azione.periodoFine;
        const { data, error } = await supabase.from("abbonamenti").update(cambi).or(filtro).select("user_id");
        if (error) throw error;
        // Se l'evento arriva prima del pagamento (succede), ci pensa
        // checkout.session.completed a creare la riga.
        console.log(`stripe-webhook: ${evento.type} → ${azione.stato} (${data?.length ?? 0} righe)`);
      }
    } else if (azione.tipo === "crediti_comprati") {
      const { error } = await supabase.from("crediti_acquisti").upsert({
        user_id: azione.userId,
        crediti: azione.crediti,
        importo_centesimi: azione.importoCentesimi,
        stripe_session_id: azione.sessionId,
      }, { onConflict: "stripe_session_id", ignoreDuplicates: true });
      if (error) throw error;
      console.log(`stripe-webhook: ${azione.crediti} crediti all'utente ${azione.userId}`);
    } else {
      console.log(`stripe-webhook: ${evento?.type ?? "?"} ignorato: ${azione.motivo}`);
    }
  } catch (e) {
    // 23503: il codice nel pagamento non è un utente dell'app (account
    // cancellato, link copiato a mano). Riprovare non serve: si segna e basta.
    if ((e as { code?: string } | null)?.code === "23503") {
      console.warn(`stripe-webhook: ${evento?.type ?? "?"} con un utente che non esiste nell'app, ignorato`);
      return json({ ignorato: "utente inesistente" });
    }
    // 500: Stripe riprova da solo nelle ore dopo.
    console.error("stripe-webhook: errore nel database:", e instanceof Error ? e.message : JSON.stringify(e));
    return json({ error: "errore nel salvataggio" }, 500);
  }

  if (typeof evento?.id === "string") {
    await supabase.from("stripe_eventi").upsert({ id: evento.id, tipo: String(evento.type ?? "") }, { onConflict: "id", ignoreDuplicates: true });
  }
  return json({ ricevuto: true });
});
