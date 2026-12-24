import { assert, assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  type Archivio,
  clientStripe,
  comeDisdire,
  COUPON_MESE_REGALO,
  disdettaInCorso,
  ErroreStripe,
  type Fetch,
  gestisciDisdetta,
  haSconti,
  leggiRichiesta,
  MOTIVI_DISDETTA,
  offertaPossibile,
  type RichiestaSalvata,
  type RigaAbbonamento,
} from "./disdetta.ts";

// Tutti i dati sono inventati.
const UTENTE = "11111111-2222-3333-4444-555555555555";
const RICHIESTA = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const SUB = "sub_prova_finta";
const ORA = Date.parse("2026-12-20T10:00:00Z");
const FINE = "2027-01-12T09:00:00.000Z";
const FINE_SEC = Date.parse(FINE) / 1000;

const riga = (cambi: Partial<RigaAbbonamento> = {}): RigaAbbonamento => ({
  stripe_subscription_id: SUB,
  stripe_stato: "active",
  periodo_fine: FINE,
  coupon: null,
  disdetta_dal: null,
  mese_regalato_il: null,
  ...cambi,
});

/** Un database finto: tiene la riga dell'abbonamento e le richieste di disdetta. */
function archivioFinto(iniziale: RigaAbbonamento | null, richieste: (RichiestaSalvata & { user_id: string })[] = []) {
  const stato = { riga: iniziale ? { ...iniziale } : null, richieste: richieste.map((r) => ({ ...r })), scritture: [] as string[] };
  const db: Archivio = {
    abbonamento: () => Promise.resolve(stato.riga ? { ...stato.riga } : null),
    offertaGiaVista: (userId) => Promise.resolve(stato.richieste.some((r) => r.user_id === userId && r.offerta_mostrata && r.esito !== "in_sospeso")),
    nuovaRichiesta: (userId, motivo, _dettaglio, offerta) => {
      stato.richieste.push({ id: RICHIESTA, esito: "in_sospeso", offerta_mostrata: offerta, user_id: userId });
      stato.scritture.push(`richiesta:${motivo}:${offerta}`);
      return Promise.resolve(RICHIESTA);
    },
    richiesta: (userId, id) => Promise.resolve(stato.richieste.find((r) => r.id === id && r.user_id === userId) ?? null),
    chiudiRichiesta: (id, esito) => {
      const r = stato.richieste.find((x) => x.id === id);
      if (r) r.esito = esito;
      stato.scritture.push(`chiusa:${esito}`);
      return Promise.resolve();
    },
    segnaAbbonamento: (_userId, cambi) => {
      if (stato.riga) Object.assign(stato.riga, cambi);
      stato.scritture.push(`abbonamento:${JSON.stringify(cambi)}`);
      return Promise.resolve();
    },
  };
  return { db, stato };
}

type Chiamata = { metodo: string; url: string; body?: string; headers: Record<string, string> };

/** Uno Stripe finto: registra le chiamate e risponde con quello che gli si dice. */
function stripeFinto(risposte: Record<string, { status: number; corpo: unknown }> = {}) {
  const chiamate: Chiamata[] = [];
  const f: Fetch = (url, init) => {
    chiamate.push({ metodo: init.method, url, body: init.body, headers: init.headers });
    const chiave = `${init.method} ${url.replace("https://api.stripe.com/v1/", "")}`;
    const r = risposte[chiave] ?? { status: 200, corpo: { id: SUB, status: "active", cancel_at_period_end: false, discounts: [], items: { data: [{ current_period_end: FINE_SEC }] } } };
    return Promise.resolve({ status: r.status, json: () => Promise.resolve(r.corpo) });
  };
  return { stripe: clientStripe("sk_test_finta", f), chiamate };
}

Deno.test("la richiesta dal sito: solo le azioni e i motivi previsti", () => {
  assertEquals(leggiRichiesta({ azione: "stato" }), { azione: "stato" });
  assertEquals(leggiRichiesta({ azione: "motivo", motivo: "costa_troppo", dettaglio: "  troppo per me  " }), { azione: "motivo", motivo: "costa_troppo", dettaglio: "troppo per me" });
  assertEquals(leggiRichiesta({ azione: "motivo", motivo: "altro" }), { azione: "motivo", motivo: "altro", dettaglio: "" });
  assert("errore" in leggiRichiesta({ azione: "motivo", motivo: "inventato" }));
  assert("errore" in leggiRichiesta({ azione: "disdici", richiesta: "non-un-uuid" }));
  assert("errore" in leggiRichiesta({ azione: "cancella_tutto" }));
  assert("errore" in leggiRichiesta(null));
  const lungo = leggiRichiesta({ azione: "motivo", motivo: "altro", dettaglio: "x".repeat(5000) });
  assert("dettaglio" in lungo && lungo.dettaglio.length === 1000);
  assertEquals(MOTIVI_DISDETTA.length, 8);
});

Deno.test("come si disdice: a fine periodo se è attivo, subito se il pagamento è fermo", () => {
  assertEquals(comeDisdire(riga()), "fine_periodo");
  assertEquals(comeDisdire(riga({ stripe_stato: "trialing" })), "fine_periodo");
  assertEquals(comeDisdire(riga({ stripe_stato: "past_due" })), "subito");
  assertEquals(comeDisdire(riga({ stripe_stato: "incomplete" })), "subito");
  assertEquals(comeDisdire(riga({ stripe_stato: "canceled" })), null);
  assertEquals(comeDisdire(riga({ stripe_subscription_id: null })), null);
  assertEquals(comeDisdire(null), null);
});

Deno.test("disdetta in corso: solo se il giorno è nel futuro e l'abbonamento è ancora attivo", () => {
  assertEquals(disdettaInCorso(riga({ disdetta_dal: FINE }), ORA), FINE);
  // Una disdetta vecchia, poi un abbonamento nuovo: non è più in corso.
  assertEquals(disdettaInCorso(riga({ disdetta_dal: "2026-11-01T00:00:00Z" }), ORA), null);
  assertEquals(disdettaInCorso(riga({ disdetta_dal: FINE, stripe_stato: "canceled" }), ORA), null);
  assertEquals(disdettaInCorso(riga(), ORA), null);
});

Deno.test("il mese in regalo si offre una volta sola, e mai a chi ha già uno sconto", () => {
  assert(offertaPossibile(riga(), false, ORA));
  // Chi ha il codice dei clienti paga 0 €: mettergli il regalo gli toglierebbe il codice.
  assert(!offertaPossibile(riga({ coupon: "FISIOACCORDO" }), false, ORA));
  assert(!offertaPossibile(riga({ mese_regalato_il: "2026-10-01T00:00:00Z" }), false, ORA));
  assert(!offertaPossibile(riga(), true, ORA));
  assert(!offertaPossibile(riga({ stripe_stato: "past_due" }), false, ORA));
  assert(!offertaPossibile(riga({ disdetta_dal: FINE }), false, ORA));
  assert(!offertaPossibile(null, false, ORA));
  assert(haSconti({ discounts: ["di_1"] }));
  assert(haSconti({ discount: { id: "di_1" } }));
  assert(!haSconti({ discounts: [] }));
});

Deno.test("stato: dice se si può disdire, se c'è l'offerta e se Stripe è configurato", async () => {
  const { db } = archivioFinto(riga());
  const { stripe } = stripeFinto();
  assertEquals((await gestisciDisdetta({ azione: "stato" }, UTENTE, db, stripe, ORA)).corpo, {
    configurato: true, abbonato: true, come: "fine_periodo", disdettaDal: null, periodoFine: FINE, offerta: true,
  });
  // Senza la chiave di Stripe: lo stato risponde lo stesso, senza offerta.
  assertEquals((await gestisciDisdetta({ azione: "stato" }, UTENTE, db, null, ORA)).corpo, {
    configurato: false, abbonato: true, come: "fine_periodo", disdettaDal: null, periodoFine: FINE, offerta: false,
  });
  // In prova, senza abbonamento su Stripe: niente da disdire.
  const prova = archivioFinto(null);
  assertEquals((await gestisciDisdetta({ azione: "stato" }, UTENTE, prova.db, stripe, ORA)).corpo.abbonato, false);
});

Deno.test("senza la chiave di Stripe le azioni rispondono 503 e non scrivono nulla", async () => {
  const { db, stato } = archivioFinto(riga());
  const esito = await gestisciDisdetta({ azione: "motivo", motivo: "costa_troppo", dettaglio: "" }, UTENTE, db, null, ORA);
  assertEquals(esito.status, 503);
  assertEquals(esito.corpo.codice, "non_configurato");
  assertEquals(stato.scritture, []);
});

Deno.test("prima volta: motivo, offerta, mese accettato → coupon sull'abbonamento e niente disdetta", async () => {
  const { db, stato } = archivioFinto(riga());
  const { stripe, chiamate } = stripeFinto({ [`GET coupons/${COUPON_MESE_REGALO.id}`]: { status: 404, corpo: { error: { code: "resource_missing" } } } });
  const motivo = await gestisciDisdetta({ azione: "motivo", motivo: "la_uso_poco", dettaglio: "" }, UTENTE, db, stripe, ORA);
  assertEquals(motivo.corpo, { richiesta: RICHIESTA, offerta: true, come: "fine_periodo", periodoFine: FINE });
  assertEquals(chiamate.length, 0); // rispondere alla domanda non tocca Stripe

  const esito = await gestisciDisdetta({ azione: "accetta_mese", richiesta: RICHIESTA }, UTENTE, db, stripe, ORA);
  assertEquals(esito.status, 200);
  assertEquals(esito.corpo, { ok: true, esito: "mese_regalato", prossimoRinnovo: FINE });
  assertEquals(chiamate.map((c) => `${c.metodo} ${c.url.replace("https://api.stripe.com/v1/", "")}`), [
    `GET subscriptions/${SUB}`,
    `GET coupons/${COUPON_MESE_REGALO.id}`,
    "POST coupons",
    `POST subscriptions/${SUB}`,
  ]);
  const coupon = new URLSearchParams(chiamate[2].body);
  assertEquals(coupon.get("percent_off"), "100");
  assertEquals(coupon.get("duration"), "once");
  assertEquals(coupon.get("id"), COUPON_MESE_REGALO.id);
  assert(COUPON_MESE_REGALO.nome.length <= 40);
  assertEquals(new URLSearchParams(chiamate[3].body).get("discounts[0][coupon]"), COUPON_MESE_REGALO.id);
  assertEquals(chiamate[3].headers["Idempotency-Key"], `smmai-mese-regalo-${SUB}`);
  assertEquals(chiamate[3].headers.Authorization, "Bearer sk_test_finta");
  // Nessuna disdetta su Stripe.
  assert(!chiamate.some((c) => (c.body ?? "").includes("cancel_at_period_end")));
  assertEquals(stato.riga?.mese_regalato_il, new Date(ORA).toISOString());
  assertEquals(stato.riga?.disdetta_dal, null);
  assertEquals(stato.richieste[0].esito, "mese_regalato");

  // La seconda volta l'offerta non c'è più.
  const dopo = await gestisciDisdetta({ azione: "stato" }, UTENTE, db, stripe, ORA);
  assertEquals(dopo.corpo.offerta, false);
});

Deno.test("mese in regalo: se l'abbonamento su Stripe ha già uno sconto, niente regalo e niente scritture", async () => {
  const { db, stato } = archivioFinto(riga(), [{ id: RICHIESTA, esito: "in_sospeso", offerta_mostrata: true, user_id: UTENTE }]);
  const { stripe, chiamate } = stripeFinto({ [`GET subscriptions/${SUB}`]: { status: 200, corpo: { id: SUB, status: "active", discounts: ["di_cliente"] } } });
  const esito = await gestisciDisdetta({ azione: "accetta_mese", richiesta: RICHIESTA }, UTENTE, db, stripe, ORA);
  assertEquals(esito.status, 409);
  assertEquals(esito.corpo.codice, "offerta_non_disponibile");
  assertEquals(chiamate.length, 1);
  assertEquals(stato.scritture, []);
});

Deno.test("mese in regalo: se Stripe non risponde si torna indietro e l'offerta resta", async () => {
  const { db, stato } = archivioFinto(riga(), [{ id: RICHIESTA, esito: "in_sospeso", offerta_mostrata: true, user_id: UTENTE }]);
  const { stripe } = stripeFinto({ [`POST subscriptions/${SUB}`]: { status: 500, corpo: { error: { message: "guasto" } } } });
  await assertRejects(() => gestisciDisdetta({ azione: "accetta_mese", richiesta: RICHIESTA }, UTENTE, db, stripe, ORA), ErroreStripe);
  assertEquals(stato.riga?.mese_regalato_il, null);
  assertEquals(stato.richieste[0].esito, "in_sospeso");
});

Deno.test("mese in regalo: non si accetta senza che sia stato offerto, né con la richiesta di un altro", async () => {
  const senzaOfferta = archivioFinto(riga(), [{ id: RICHIESTA, esito: "in_sospeso", offerta_mostrata: false, user_id: UTENTE }]);
  const { stripe, chiamate } = stripeFinto();
  assertEquals((await gestisciDisdetta({ azione: "accetta_mese", richiesta: RICHIESTA }, UTENTE, senzaOfferta.db, stripe, ORA)).corpo.codice, "offerta_non_disponibile");
  const diUnAltro = archivioFinto(riga(), [{ id: RICHIESTA, esito: "in_sospeso", offerta_mostrata: true, user_id: "99999999-2222-3333-4444-555555555555" }]);
  assertEquals((await gestisciDisdetta({ azione: "accetta_mese", richiesta: RICHIESTA }, UTENTE, diUnAltro.db, stripe, ORA)).corpo.codice, "richiesta_non_valida");
  assertEquals((await gestisciDisdetta({ azione: "disdici", richiesta: RICHIESTA }, UTENTE, diUnAltro.db, stripe, ORA)).corpo.codice, "richiesta_non_valida");
  assertEquals(chiamate.length, 0);
});

Deno.test("disdetta di un abbonamento attivo: resta fino alla fine del periodo pagato", async () => {
  const { db, stato } = archivioFinto(riga(), [{ id: RICHIESTA, esito: "in_sospeso", offerta_mostrata: true, user_id: UTENTE }]);
  const { stripe, chiamate } = stripeFinto({
    [`POST subscriptions/${SUB}`]: { status: 200, corpo: { id: SUB, status: "active", cancel_at_period_end: true, cancel_at: FINE_SEC } },
  });
  const esito = await gestisciDisdetta({ azione: "disdici", richiesta: RICHIESTA }, UTENTE, db, stripe, ORA);
  assertEquals(esito.corpo, { ok: true, esito: "disdetta", come: "fine_periodo", finoAl: FINE });
  assertEquals(chiamate.length, 1);
  assertEquals(chiamate[0].metodo, "POST");
  assertEquals(new URLSearchParams(chiamate[0].body).get("cancel_at_period_end"), "true");
  assertEquals(stato.riga?.disdetta_dal, FINE);
  assertEquals(stato.richieste[0].esito, "disdetta");
  // Disdetto: non si disdice due volte, e l'offerta rifiutata non torna.
  assertEquals((await gestisciDisdetta({ azione: "motivo", motivo: "altro", dettaglio: "" }, UTENTE, db, stripe, ORA)).corpo.codice, "gia_disdetto");
  const dopo = await gestisciDisdetta({ azione: "stato" }, UTENTE, db, stripe, ORA);
  assertEquals(dopo.corpo.disdettaDal, FINE);
  assertEquals(dopo.corpo.offerta, false);
});

Deno.test("disdetta con il pagamento fermo: si chiude subito", async () => {
  const { db, stato } = archivioFinto(riga({ stripe_stato: "past_due" }), [{ id: RICHIESTA, esito: "in_sospeso", offerta_mostrata: false, user_id: UTENTE }]);
  const { stripe, chiamate } = stripeFinto();
  const esito = await gestisciDisdetta({ azione: "disdici", richiesta: RICHIESTA }, UTENTE, db, stripe, ORA);
  assertEquals(esito.corpo, { ok: true, esito: "disdetta", come: "subito", finoAl: new Date(ORA).toISOString() });
  assertEquals(chiamate.map((c) => `${c.metodo} ${c.url}`), [`DELETE https://api.stripe.com/v1/subscriptions/${SUB}`]);
  assertEquals(stato.richieste[0].esito, "disdetta");
});

Deno.test("chi ha già ricevuto il mese disdice senza offerta: motivo e via", async () => {
  const { db } = archivioFinto(riga({ mese_regalato_il: "2026-10-01T00:00:00Z" }));
  const { stripe } = stripeFinto({ [`POST subscriptions/${SUB}`]: { status: 200, corpo: { id: SUB, status: "active", cancel_at_period_end: true, items: { data: [{ current_period_end: FINE_SEC }] } } } });
  const motivo = await gestisciDisdetta({ azione: "motivo", motivo: "costa_troppo", dettaglio: "" }, UTENTE, db, stripe, ORA);
  assertEquals(motivo.corpo.offerta, false);
  const esito = await gestisciDisdetta({ azione: "disdici", richiesta: RICHIESTA }, UTENTE, db, stripe, ORA);
  // Senza cancel_at nella risposta vale la fine del periodo delle righe.
  assertEquals(esito.corpo.finoAl, FINE);
});

Deno.test("ripensamento: la disdetta in corso si annulla e l'abbonamento continua", async () => {
  const { db, stato } = archivioFinto(riga({ disdetta_dal: FINE }));
  const { stripe, chiamate } = stripeFinto();
  const esito = await gestisciDisdetta({ azione: "annulla" }, UTENTE, db, stripe, ORA);
  assertEquals(esito.corpo, { ok: true, esito: "annullata", periodoFine: FINE });
  assertEquals(new URLSearchParams(chiamate[0].body).get("cancel_at_period_end"), "false");
  assertEquals(stato.riga?.disdetta_dal, null);
  // Senza una disdetta in corso non c'è niente da annullare.
  assertEquals((await gestisciDisdetta({ azione: "annulla" }, UTENTE, db, stripe, ORA)).corpo.codice, "niente_da_annullare");
});

Deno.test("senza abbonamento su Stripe non si disdice niente", async () => {
  const { db } = archivioFinto(riga({ stripe_subscription_id: null, stripe_stato: null }));
  const { stripe, chiamate } = stripeFinto();
  assertEquals((await gestisciDisdetta({ azione: "motivo", motivo: "altro", dettaglio: "" }, UTENTE, db, stripe, ORA)).corpo.codice, "nessun_abbonamento");
  assertEquals(chiamate.length, 0);
});

Deno.test("il coupon esiste già: non si ricrea; creato da un altro nello stesso istante: va bene lo stesso", async () => {
  const esiste = stripeFinto();
  await esiste.stripe.assicuraCoupon();
  assertEquals(esiste.chiamate.map((c) => c.metodo), ["GET"]);
  const insieme = stripeFinto({
    [`GET coupons/${COUPON_MESE_REGALO.id}`]: { status: 404, corpo: { error: { code: "resource_missing" } } },
    "POST coupons": { status: 400, corpo: { error: { code: "resource_already_exists" } } },
  });
  await insieme.stripe.assicuraCoupon();
  assertEquals(insieme.chiamate.map((c) => c.metodo), ["GET", "POST"]);
  const guasto = stripeFinto({ [`GET coupons/${COUPON_MESE_REGALO.id}`]: { status: 401, corpo: { error: { code: "api_key_invalid", message: "chiave" } } } });
  await assertRejects(() => guasto.stripe.assicuraCoupon(), ErroreStripe);
});
