// Azioni senza ritorno con 10 secondi per ripensarci (note revisione v4,
// 27/11/2026: «Elimina» in Archivio e «Elimina foto» in Galleria cancellavano
// con un clic). L'azione vera parte dopo l'attesa; «Annulla» la ferma.
// Se la pagina si chiude prima, le azioni in attesa partono subito: chi ha
// premuto Elimina si aspetta che sia eliminato.

export const SECONDI_ANNULLA = 10;

interface Attesa {
  esegui: () => unknown;
  timer: ReturnType<typeof setTimeout> | null;
  chiusa: boolean;
}

const inAttesa = new Set<Attesa>();

export interface AzioneRinviata {
  /** Ferma l'azione; false se era già partita. */
  annulla: () => boolean;
  /** Fa partire l'azione adesso. */
  subito: () => void;
  /** Vero finché l'azione non è partita né annullata. */
  inAttesa: () => boolean;
}

function parti(a: Attesa): void {
  if (a.chiusa) return;
  a.chiusa = true;
  if (a.timer) clearTimeout(a.timer);
  inAttesa.delete(a);
  try {
    Promise.resolve(a.esegui()).catch((e) => console.warn('[conAnnulla] azione non riuscita:', e));
  } catch (e) {
    console.warn('[conAnnulla] azione non riuscita:', e);
  }
}

/** Rimanda `esegui` di `ms` (10 secondi di base). */
export function rinviaConAnnulla(esegui: () => unknown, ms: number = SECONDI_ANNULLA * 1000): AzioneRinviata {
  const a: Attesa = { esegui, timer: null, chiusa: false };
  a.timer = setTimeout(() => parti(a), ms);
  inAttesa.add(a);
  return {
    annulla: () => {
      if (a.chiusa) return false;
      a.chiusa = true;
      if (a.timer) clearTimeout(a.timer);
      inAttesa.delete(a);
      return true;
    },
    subito: () => parti(a),
    inAttesa: () => !a.chiusa,
  };
}

/** Fa partire subito tutte le azioni in attesa (pagina che si chiude). */
export function eseguiAzioniInAttesa(): void {
  for (const a of [...inAttesa]) parti(a);
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', eseguiAzioniInAttesa);
