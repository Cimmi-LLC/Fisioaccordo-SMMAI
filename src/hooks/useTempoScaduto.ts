import { useEffect, useState } from 'react';

/** Tempo massimo del caricamento iniziale di una pagina (note revisione v4, 27/11/2026). */
export const TEMPO_CARICAMENTO_PAGINA_MS = 10_000;

/**
 * Vero se `attivo` resta vero per più di `ms`: la pagina sta ancora
 * caricando e conviene dirlo invece di lasciare la rotella da sola.
 * Torna falso appena `attivo` diventa falso o cambia `tentativo` (Riprova).
 */
export function useTempoScaduto(attivo: boolean, tentativo: unknown = 0, ms: number = TEMPO_CARICAMENTO_PAGINA_MS): boolean {
  const [scaduto, setScaduto] = useState(false);
  useEffect(() => {
    setScaduto(false);
    if (!attivo) return;
    const t = setTimeout(() => setScaduto(true), ms);
    return () => clearTimeout(t);
  }, [attivo, tentativo, ms]);
  return scaduto;
}
