// Saldo dei crediti di chi è collegato, uno solo per tutta la scheda: la barra
// in alto, le Impostazioni e i pulsanti «Genera» leggono la stessa risposta
// (revisione v7, 03/12/2026).
//
// Lo dà la funzione del database crediti_saldo() (migrazione
// 20261203120000_crediti_registro.sql). Finché la migrazione non c'è, o se il
// database non risponde, lo stato è «non_disponibile» e le pagine tornano ai
// messaggi di prima, senza errori a schermo.
import { useSyncExternalStore } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { SALDO_IN_CARICAMENTO, SALDO_NON_DISPONIBILE, leggiRispostaSaldo, type StatoSaldo } from '@/lib/crediti';

/** Ogni quanto si rilegge il saldo mentre una pagina lo mostra. */
export const RILETTURA_MS = 60_000;

type ClientSaldo = {
  rpc: (nome: string) => PromiseLike<{ data?: unknown; error?: unknown }>;
  auth?: { onAuthStateChange?: (cb: (evento: string, sessione: { user?: { id?: string } } | null) => void) => { data?: { subscription?: { unsubscribe?: () => void } } } };
};

let stato: StatoSaldo = SALDO_IN_CARICAMENTO;
let utenteLetto: string | null = null;
let inCorso: Promise<void> | null = null;
let ultimaLettura = 0;
const ascoltatori = new Set<() => void>();
let fermaGiri: (() => void) | null = null;

function imposta(nuovo: StatoSaldo) {
  stato = nuovo;
  ascoltatori.forEach((f) => f());
}

/**
 * Rilegge il saldo. Un errore dopo una lettura riuscita tiene l'ultimo numero
 * (un attimo senza rete non deve far sparire il saldo); un errore alla prima
 * lettura vuol dire «non disponibile».
 */
export function ricaricaSaldoCrediti(client: ClientSaldo = supabase as unknown as ClientSaldo): Promise<void> {
  if (inCorso) return inCorso;
  inCorso = (async () => {
    try {
      const risposta = await client.rpc('crediti_saldo');
      const nuovo = leggiRispostaSaldo(risposta);
      if (nuovo.stato === 'pronto' || stato.stato !== 'pronto') imposta(nuovo);
      if (nuovo.stato !== 'pronto') console.info('[crediti] saldo non disponibile:', risposta?.error ?? risposta?.data);
    } catch (e) {
      if (stato.stato !== 'pronto') imposta(SALDO_NON_DISPONIBILE);
      console.info('[crediti] saldo non letto:', e);
    } finally {
      ultimaLettura = Date.now();
      inCorso = null;
    }
  })();
  return inCorso;
}

function avviaGiri() {
  const client = supabase as unknown as ClientSaldo;
  if (Date.now() - ultimaLettura > RILETTURA_MS / 2 || stato.stato === 'caricamento') void ricaricaSaldoCrediti();
  const giro = setInterval(() => { void ricaricaSaldoCrediti(); }, RILETTURA_MS);
  const alRitorno = () => {
    if (document.visibilityState === 'visible' && Date.now() - ultimaLettura > RILETTURA_MS / 4) void ricaricaSaldoCrediti();
  };
  document.addEventListener('visibilitychange', alRitorno);
  // Un altro utente sulla stessa scheda: niente numeri del precedente.
  const sub = client.auth?.onAuthStateChange?.((_evento, sessione) => {
    const id = sessione?.user?.id ?? null;
    if (id === utenteLetto) return;
    utenteLetto = id;
    imposta(SALDO_IN_CARICAMENTO);
    if (id) void ricaricaSaldoCrediti();
  });
  return () => {
    clearInterval(giro);
    document.removeEventListener('visibilitychange', alRitorno);
    sub?.data?.subscription?.unsubscribe?.();
  };
}

function iscrivi(f: () => void) {
  ascoltatori.add(f);
  if (ascoltatori.size === 1 && typeof document !== 'undefined') fermaGiri = avviaGiri();
  return () => {
    ascoltatori.delete(f);
    if (ascoltatori.size === 0 && fermaGiri) {
      fermaGiri();
      fermaGiri = null;
    }
  };
}

const leggi = () => stato;

/** Lo stato del saldo: «caricamento», «non_disponibile» o «pronto» con speso e tetto. */
export function useSaldoCrediti(): StatoSaldo {
  return useSyncExternalStore(iscrivi, leggi, leggi);
}

/** Solo per le prove: riporta il saldo all'inizio. */
export function azzeraSaldoPerProve() {
  stato = SALDO_IN_CARICAMENTO;
  utenteLetto = null;
  inCorso = null;
  ultimaLettura = 0;
}

/** Solo per le prove: lo stato attuale, fuori da React. */
export function saldoAttuale(): StatoSaldo {
  return stato;
}
