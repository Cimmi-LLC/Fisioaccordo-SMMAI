// Testi e conti della scheda «Grafica delle slide» in Impostazioni (note
// revisione v6, 04/12/2026). La scelta vera la fa layoutDelleSlide
// (src/lib/brand/layoutScelto.ts), la stessa funzione del server: qui solo
// cosa dire al terapista e se lo studio ha foto vere.

import { LAYOUT_INFO, type LayoutId } from '@/lib/brand/layouts';
import type { MotivoLayout } from '@/lib/brand/layoutScelto';

/**
 * Lo studio ha foto vere per le slide? Le foto caricate in Galleria e, se
 * non ce ne sono, quelle prese dal sito nel Brand Kit (come fa il server,
 * fotoDelBrand in supabase/functions/_shared/layoutRender.ts).
 */
export function haFotoVere(fotoInGalleria: number | null | undefined, brand: { location_photos?: unknown; gallery_photos?: unknown } | null | undefined): boolean {
  if ((Number(fotoInGalleria) || 0) > 0) return true;
  const piene = (v: unknown) => Array.isArray(v) && v.some((u) => typeof u === 'string' && u);
  return piene(brand?.location_photos) || piene(brand?.gallery_photos);
}

/** Nome del layout per il terapista: «A · Colore del brand». */
export function nomeLayout(layout: LayoutId): string {
  return LAYOUT_INFO[layout].lettera + ' · ' + LAYOUT_INFO[layout].nome;
}

/** La riga «Adesso le slide escono così» sotto le tre scelte. */
export function fraseLayoutAttuale(layout: LayoutId, motivo: MotivoLayout): string {
  const nome = nomeLayout(layout);
  if (motivo === 'scelto') return 'Adesso le slide escono con ' + nome + ', la grafica che hai scelto.';
  if (motivo === 'scelto_senza_foto') {
    return 'Hai scelto Foto editoriale, ma nella Galleria non ci sono foto. Finché non ne carichi, le slide escono con ' + nome + '.';
  }
  if (motivo === 'template') return 'Adesso le slide escono con ' + nome + ', dal template che hai approvato.';
  return 'Adesso le slide escono con ' + nome + ', lo stile di base nei colori del tuo Brand Kit.';
}
