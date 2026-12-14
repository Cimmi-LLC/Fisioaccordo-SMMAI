// Stato dell'abbonamento di chi è collegato (11/12/2026): prova, abbonamento
// attivo, pagamento fallito. Lo dà accesso_mio() nel database; finché la
// migrazione non c'è lo stato è «non disponibile» e il sito non mostra nulla.
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { ACCESSO_IN_CARICAMENTO, ACCESSO_NON_DISPONIBILE, leggiRispostaAccesso, type StatoAccesso } from '@/lib/abbonamento';

type ClientAccesso = { rpc: (nome: string) => PromiseLike<{ data?: unknown; error?: unknown }> };

export function useAccesso(): StatoAccesso & { ricarica: () => void } {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ['accesso', user?.id ?? null],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      try {
        return leggiRispostaAccesso(await (supabase as unknown as ClientAccesso).rpc('accesso_mio'));
      } catch {
        return ACCESSO_NON_DISPONIBILE;
      }
    },
  });
  const stato: StatoAccesso = q.data ?? ACCESSO_IN_CARICAMENTO;
  return { ...stato, ricarica: () => { void q.refetch(); } };
}
