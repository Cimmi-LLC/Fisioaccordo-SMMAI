// Foto troppo piccole per le slide (note revisione v4, 27/11/2026: foto da
// 420×280 e 400×461 px su una slide da 1080×1350 escono sgranate).

/** Lato corto minimo perché una foto non si sgrani su una slide 1080×1350. */
export const LATO_CORTO_MINIMO = 1080;

export function fotoPiccola(larghezza: number, altezza: number): boolean {
  return larghezza > 0 && altezza > 0 && Math.min(larghezza, altezza) < LATO_CORTO_MINIMO;
}

/** Avviso da mostrare sotto la foto; null se la misura va bene o non si conosce. */
export function avvisoFotoPiccola(larghezza: number, altezza: number): string | null {
  if (!fotoPiccola(larghezza, altezza)) return null;
  // Revisione 16 (note v9): la foto piccola non entra più nei contenuti, e lo si dice.
  return `Piccola (${larghezza}×${altezza} px): sulle slide esce sgranata, quindi non la uso nei contenuti finché non la sostituisci. Meglio almeno ${LATO_CORTO_MINIMO} pixel sul lato corto.`;
}

/** Misura di un file immagine scelto dall'utente (nel browser); null se non si legge. */
export function misuraFile(file: Blob): Promise<{ larghezza: number; altezza: number } | null> {
  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { resolve({ larghezza: img.naturalWidth, altezza: img.naturalHeight }); URL.revokeObjectURL(url); };
      img.onerror = () => { resolve(null); URL.revokeObjectURL(url); };
      img.src = url;
    } catch {
      resolve(null);
    }
  });
}
