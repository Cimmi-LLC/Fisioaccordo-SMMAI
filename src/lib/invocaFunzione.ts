// Punto unico di chiamata delle funzioni del server per hook e servizi
// (note revisione v4, riga 1 «Tenuta sotto sforzo»; v5, priorità 2).
//
// Fa la stessa cosa di supabase.functions.invoke e restituisce la stessa
// forma ({ data, error }), ma le generazioni lunghe (FUNZIONI_LUNGHE) passano
// dalla coda della scheda: una alla volta, le altre aspettano con il
// messaggio «In coda: parte appena finisce quella in corso».
//
// Il tempo massimo (`tempoMassimoMs`) parte quando la chiamata parte davvero,
// non quando entra in coda: l'attesa del turno non conta come lentezza.

import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import {
  CodaGenerazioni,
  FUNZIONI_LUNGHE,
  MESSAGGIO_IN_CODA,
  eGenerazioneLunga,
  type OpzioniLavoro,
} from '@/lib/codaGenerazioni';

/** La coda di questa scheda del browser. */
export const codaGenerazioni = new CodaGenerazioni({
  avvisa: ({ nome, inCorso }) => {
    const id = toast(MESSAGGIO_IN_CODA, {
      description: `Adesso: ${inCorso}. Dopo: ${nome}.`,
      duration: Infinity,
    });
    return () => { toast.dismiss(id); };
  },
});

export interface OpzioniInvoca extends Omit<OpzioniLavoro, 'alPartire'> {
  /** Tempo massimo dal momento in cui la chiamata parte (non dall'ingresso in coda). */
  tempoMassimoMs?: number;
  /** Messaggio dell'errore quando il tempo massimo scade. */
  messaggioTempo?: string;
}

type CorpoInvoca = {
  body?: unknown;
  headers?: Record<string, string>;
  method?: 'POST' | 'GET' | 'PUT' | 'PATCH' | 'DELETE';
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Risposta<T> = { data: T | null; error: any };

function entro<T>(p: Promise<T>, ms: number, messaggio?: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const scade = new Promise<never>((_, rifiuta) => {
    timer = setTimeout(() => {
      // Senza messaggio: «timeout», che messaggioErrore traduce in italiano.
      const e = new Error(messaggio || `timeout: nessuna risposta dopo ${Math.round(ms / 1000)} secondi`);
      if (!messaggio) e.name = 'TimeoutError';
      rifiuta(e);
    }, ms);
  });
  return Promise.race([p, scade]).finally(() => clearTimeout(timer));
}

/**
 * Chiama una funzione del server. Le generazioni lunghe aspettano il loro
 * turno nella coda; le altre partono subito come prima.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function invocaFunzione<T = any>(
  funzione: string,
  opzioni: CorpoInvoca = {},
  coda: OpzioniInvoca = {},
): Promise<Risposta<T>> {
  const chiama = () =>
    supabase.functions.invoke(funzione, opzioni as Parameters<typeof supabase.functions.invoke>[1]) as unknown as Promise<Risposta<T>>;

  if (!eGenerazioneLunga(funzione, opzioni.body)) {
    return coda.tempoMassimoMs ? entro(chiama(), coda.tempoMassimoMs, coda.messaggioTempo) : chiama();
  }

  let partita!: () => void;
  const partenza = new Promise<void>((r) => { partita = r; });
  const lavoro = codaGenerazioni.esegui(chiama, {
    gruppo: coda.gruppo,
    nome: coda.nome || FUNZIONI_LUNGHE[funzione],
    segnale: coda.segnale,
    alPartire: () => partita(),
  });
  if (!coda.tempoMassimoMs) return lavoro;
  const ms = coda.tempoMassimoMs;
  // Se la chiamata esce dalla coda senza partire (annullata), `lavoro`
  // rifiuta subito e la corsa finisce lì.
  return Promise.race([lavoro, partenza.then(() => entro(lavoro, ms, coda.messaggioTempo))]);
}
