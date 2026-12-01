// Messaggio «Fatto. Annulla» per 10 secondi sulle azioni senza ritorno
// (eliminare un contenuto o una foto): l'azione vera parte dopo l'attesa.
import React, { useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { rinviaConAnnulla, SECONDI_ANNULLA, type AzioneRinviata } from '@/lib/conAnnulla';

export interface OpzioniAnnulla {
  titolo: string;
  descrizione?: string;
  /** L'azione vera (eliminare dal database), dopo 10 secondi. */
  esegui: () => unknown;
  /** Rimette a posto l'interfaccia se si preme «Annulla». */
  ripristina: () => void;
}

export function useAzioneConAnnulla() {
  const { toast } = useToast();
  return useCallback(({ titolo, descrizione, esegui, ripristina }: OpzioniAnnulla): AzioneRinviata => {
    const azione = rinviaConAnnulla(esegui);
    toast({
      title: titolo,
      description: descrizione ?? `Hai ${SECONDI_ANNULLA} secondi per annullare.`,
      duration: SECONDI_ANNULLA * 1000,
      action: (
        <ToastAction
          altText="Annulla"
          onClick={() => {
            if (azione.annulla()) {
              ripristina();
              toast({ title: 'Annullato', description: 'Non è stato eliminato niente.' });
            }
          }}
        >
          Annulla
        </ToastAction>
      ),
    });
    return azione;
  }, [toast]);
}
