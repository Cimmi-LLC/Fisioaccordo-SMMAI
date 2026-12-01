import { creaConBrand } from '@/lib/brand/archivioBrand';

// Archivio per brand: una sola prova della colonna brand_id per tutto il sito
// (archivio, post salvati, reel). Vedi src/lib/brand/archivioBrand.ts.
export const conBrand = creaConBrand();

/** Il brand attivo scelto dal menu (stessa chiave di useActiveBrand). */
export function brandAttivoSalvato(): string | null {
  try {
    return typeof window !== 'undefined' ? localStorage.getItem('fisioaccordo:active_brand_id') : null;
  } catch {
    return null;
  }
}

/** Il brand con cui salvare: quello passato, o il brand attivo se non è stato passato. */
export function brandDaSalvare(brandId: string | null | undefined): string | null {
  return brandId === undefined ? brandAttivoSalvato() : brandId;
}
