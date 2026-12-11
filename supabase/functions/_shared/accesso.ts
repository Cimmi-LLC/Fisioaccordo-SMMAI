// Chi può generare e pubblicare (11/12/2026): prova gratuita di 14 giorni,
// poi abbonamento attivo su Stripe. Se il pagamento non va a buon fine l'app
// si ferma. Gli admin passano sempre.
//
// La regola sta nel database (accesso_app e crediti_conti, migrazione
// 20261211100000): qui si chiede e si traduce in un messaggio per chi usa
// l'app. Se il database non ha ancora le funzioni (migrazione non applicata)
// si lascia passare, come prima.

// deno-lint-ignore no-explicit-any
type ClientRpc = { rpc: (nome: string, args?: Record<string, unknown>) => PromiseLike<{ data: any; error: any }> };

export type EsitoAccesso = { ok: true } | { ok: false; status: 402; error: string; motivo: string };

export const MESSAGGI_ACCESSO: Readonly<Record<string, string>> = {
  prova_finita:
    "La prova gratuita di 14 giorni è finita. Attiva l'abbonamento dalle Impostazioni per continuare a generare e pubblicare.",
  pagamento_fallito:
    "Il pagamento dell'abbonamento non è andato a buon fine. Aggiornalo dalle Impostazioni per tornare a generare e pubblicare.",
  abbonamento_chiuso:
    "L'abbonamento non è più attivo. Riattivalo dalle Impostazioni per continuare a generare e pubblicare.",
};

/** Crediti per immagine del motore (stessa regola di src/lib/crediti.ts e di crediti_per_immagine nel database). */
export function creditiPerImmagine(motore: string): number {
  switch (motore) {
    case "nano-pro": return 3;
    case "gpt-2": return 5;
    case "stock": return 0;
    default: return 1; // nano-2 e motori sconosciuti
  }
}

export const MESSAGGIO_CREDITI_FINITI =
  "Non hai abbastanza crediti per generare queste immagini. Comprane altri dalle Impostazioni.";

function funzioneMancante(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "PGRST202" || error.code === "42883" || /could not find the function|does not exist/i.test(error.message ?? "");
}

/** L'utente può generare e pubblicare? */
export async function controllaAccesso(supabaseAdmin: ClientRpc, userId: string): Promise<EsitoAccesso> {
  try {
    const { data, error } = await supabaseAdmin.rpc("accesso_app", { p_user: userId });
    if (error) {
      if (!funzioneMancante(error)) console.warn("controllaAccesso: database non ha risposto:", error.message ?? error);
      return { ok: true };
    }
    const riga = Array.isArray(data) ? data[0] : data;
    if (!riga || riga.consentito !== false) return { ok: true };
    const motivo = String(riga.motivo ?? "prova_finita");
    return { ok: false, status: 402, motivo, error: MESSAGGI_ACCESSO[motivo] ?? MESSAGGI_ACCESSO.prova_finita };
  } catch (e) {
    console.warn("controllaAccesso:", e instanceof Error ? e.message : String(e));
    return { ok: true };
  }
}

/**
 * Restano abbastanza crediti per una spesa di `costo`? Senza limite (admin
 * senza tetto) o col database senza le funzioni, sì.
 */
export async function controllaCrediti(supabaseAdmin: ClientRpc, userId: string, costo: number): Promise<EsitoAccesso> {
  if (!(costo > 0)) return { ok: true };
  try {
    const { data, error } = await supabaseAdmin.rpc("crediti_conti", { p_user: userId });
    if (error) {
      if (!funzioneMancante(error)) console.warn("controllaCrediti: database non ha risposto:", error.message ?? error);
      return { ok: true };
    }
    const riga = Array.isArray(data) ? data[0] : data;
    if (!riga || riga.rimasti === null || riga.rimasti === undefined) return { ok: true };
    const rimasti = Number(riga.rimasti);
    if (!Number.isFinite(rimasti) || rimasti >= costo) return { ok: true };
    return { ok: false, status: 402, motivo: "crediti_finiti", error: MESSAGGIO_CREDITI_FINITI };
  } catch (e) {
    console.warn("controllaCrediti:", e instanceof Error ? e.message : String(e));
    return { ok: true };
  }
}
