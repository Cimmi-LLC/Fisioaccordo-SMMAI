// Disdetta dell'abbonamento dall'app (20/12/2026): una domanda sul motivo, il
// mese in regalo la prima volta, poi la disdetta su Stripe. La regola sta in
// _shared/disdetta.ts; qui ci sono solo l'accesso, il database e Stripe.
//
// Si chiama dal sito, da chi è collegato (JWT). L'abbonamento su cui si agisce
// è sempre quello dell'utente collegato, letto dal database: dal sito non
// arriva mai un id di Stripe.
//
// Serve il secret STRIPE_SECRET_KEY (lo mette il titolare nei secret di
// Supabase: non va mai scritto nel codice o in chat). Meglio una chiave
// ristretta, con la sola scrittura su abbonamenti e coupon. Finché non c'è,
// «stato» risponde «configurato: false» e il sito mostra l'email di prima.

import { adminClient, requireAuth, requireWithinRateLimit } from "../_shared/auth.ts";
import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import {
  type Archivio,
  clientStripe,
  ErroreStripe,
  type Fetch,
  gestisciDisdetta,
  leggiRichiesta,
  MESSAGGI_DISDETTA,
  type RigaAbbonamento,
} from "../_shared/disdetta.ts";

const COLONNE = "stripe_subscription_id, stripe_stato, periodo_fine, coupon, disdetta_dal, mese_regalato_il";

// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function archivio(supabase: any): Archivio {
  const oppure = <T>(risposta: { data: T; error: { message?: string } | null }): T => {
    if (risposta.error) throw new Error(risposta.error.message ?? "errore del database");
    return risposta.data;
  };
  return {
    abbonamento: async (userId) =>
      oppure(await supabase.from("abbonamenti").select(COLONNE).eq("user_id", userId).maybeSingle()) as RigaAbbonamento | null,
    offertaGiaVista: async (userId) => {
      const righe = oppure(
        await supabase.from("abbonamento_disdette").select("id").eq("user_id", userId).eq("offerta_mostrata", true).neq("esito", "in_sospeso").limit(1),
      ) as unknown[] | null;
      return (righe?.length ?? 0) > 0;
    },
    nuovaRichiesta: async (userId, motivo, dettaglio, offerta) => {
      const riga = oppure(
        await supabase.from("abbonamento_disdette").insert({ user_id: userId, motivo, dettaglio, offerta_mostrata: offerta }).select("id").single(),
      ) as { id: string };
      return riga.id;
    },
    richiesta: async (userId, id) =>
      oppure(await supabase.from("abbonamento_disdette").select("id, esito, offerta_mostrata").eq("id", id).eq("user_id", userId).maybeSingle()),
    chiudiRichiesta: async (id, esito) => {
      oppure(await supabase.from("abbonamento_disdette").update({ esito, chiusa_il: new Date().toISOString() }).eq("id", id));
    },
    segnaAbbonamento: async (userId, cambi) => {
      oppure(await supabase.from("abbonamenti").update({ ...cambi, aggiornato_il: new Date().toISOString() }).eq("user_id", userId));
    },
  };
}

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return jsonResponse(req, { error: "Solo POST" }, 405);

  const auth = await requireAuth(req);
  if (!auth.ok) return jsonResponse(req, { error: auth.error }, auth.status);

  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return jsonResponse(req, { error: "Corpo della richiesta non valido." }, 400);
  }
  const richiesta = leggiRichiesta(corpo);
  if ("errore" in richiesta) return jsonResponse(req, { error: richiesta.errore }, 400);

  // Lo stesso cast delle altre funzioni: i tipi di SupabaseClient di esm.sh non combaciano fra loro.
  // deno-lint-ignore no-explicit-any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = adminClient() as any;
  if (richiesta.azione !== "stato") {
    const limite = await requireWithinRateLimit(supabase, auth.userId, "disdetta-abbonamento", 20, 3600);
    if (!limite.ok) return jsonResponse(req, { error: "Troppi tentativi in poco tempo: riprova tra un'ora.", codice: "troppi_tentativi" }, limite.status);
  }

  const chiave = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
  const stripe = chiave ? clientStripe(chiave, fetch as unknown as Fetch) : null;

  try {
    const esito = await gestisciDisdetta(richiesta, auth.userId, archivio(supabase), stripe);
    if (richiesta.azione !== "stato") {
      console.log(`disdetta-abbonamento: ${richiesta.azione} → ${esito.status} ${String(esito.corpo.esito ?? esito.corpo.codice ?? "")} (utente ${auth.userId})`);
    }
    return jsonResponse(req, esito.corpo, esito.status);
  } catch (e) {
    if (e instanceof ErroreStripe) {
      console.error(`disdetta-abbonamento: Stripe ${e.status} ${e.codice ?? ""}: ${e.message}`);
      return jsonResponse(req, { error: MESSAGGI_DISDETTA.pagamenti, codice: "pagamenti" }, 502);
    }
    console.error("disdetta-abbonamento: errore:", e instanceof Error ? e.message : String(e));
    // Lo stato non deve mai rompere la pagina: se il database non ha ancora le
    // colonne nuove (migrazione non applicata) il sito torna all'email.
    if (richiesta.azione === "stato") return jsonResponse(req, { configurato: false, abbonato: false, come: null, disdettaDal: null, periodoFine: null, offerta: false });
    return jsonResponse(req, { error: MESSAGGI_DISDETTA.non_configurato, codice: "non_configurato" }, 503);
  }
});
