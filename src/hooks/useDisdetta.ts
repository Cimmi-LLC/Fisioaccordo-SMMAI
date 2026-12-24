// Disdetta dell'abbonamento dall'app (20/12/2026): lo stato e le chiamate alla
// funzione del server disdetta-abbonamento. Se la funzione non c'è ancora o non
// ha la chiave dei pagamenti, lo stato è «non disponibile» e le Impostazioni
// mostrano l'email di prima.
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { invocaFunzione } from '@/lib/invocaFunzione';
import {
  DISDETTA_NON_DISPONIBILE, ERRORE_DISDETTA, leggiStatoDisdetta, messaggioDisdetta,
  type CodiceMotivo, type StatoDisdetta,
} from '@/lib/disdetta';

export const FUNZIONE_DISDETTA = 'disdetta-abbonamento';

export type CorpoDisdetta =
  | { azione: 'stato' }
  | { azione: 'motivo'; motivo: CodiceMotivo; dettaglio: string }
  | { azione: 'accetta_mese'; richiesta: string }
  | { azione: 'disdici'; richiesta: string }
  | { azione: 'annulla' };

/** Se `ok` è falso, `messaggio` è la frase da mostrare e `codice` il motivo del server. */
export interface RispostaDisdetta {
  ok: boolean;
  corpo: unknown;
  messaggio: string;
  codice: string | null;
}

/** Il corpo di una risposta andata in errore: il motivo vero (in italiano) sta lì. */
async function corpoErrore(error: unknown): Promise<unknown> {
  const ctx = (error as { context?: Response } | null)?.context;
  if (!ctx || typeof ctx.clone !== 'function') return null;
  try {
    return await ctx.clone().json();
  } catch {
    return null;
  }
}

export async function chiamaDisdetta(body: CorpoDisdetta): Promise<RispostaDisdetta> {
  try {
    const { data, error } = await invocaFunzione(FUNZIONE_DISDETTA, { body }, { tempoMassimoMs: 30_000, messaggioTempo: ERRORE_DISDETTA });
    if (!error) return { ok: true, corpo: data, messaggio: '', codice: null };
    const corpo = await corpoErrore(error);
    const codice = corpo && typeof corpo === 'object' ? (corpo as { codice?: unknown }).codice : null;
    return { ok: false, corpo, messaggio: messaggioDisdetta(corpo), codice: typeof codice === 'string' ? codice : null };
  } catch {
    return { ok: false, corpo: null, messaggio: ERRORE_DISDETTA, codice: null };
  }
}

export function useDisdetta(attivo = true): StatoDisdetta & { caricato: boolean; ricarica: () => void } {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ['disdetta', user?.id ?? null],
    enabled: attivo && Boolean(user?.id),
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      const r = await chiamaDisdetta({ azione: 'stato' });
      return r.ok ? leggiStatoDisdetta(r.corpo) : DISDETTA_NON_DISPONIBILE;
    },
  });
  return { ...(q.data ?? DISDETTA_NON_DISPONIBILE), caricato: q.data !== undefined, ricarica: () => { void q.refetch(); } };
}
