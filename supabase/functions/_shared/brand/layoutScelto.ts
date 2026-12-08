// Il layout delle slide scelto in Impostazioni (note revisione v6, 04/12/2026).
//
// In Impostazioni la scheda «Template delle slide» offriva quattro stili
// (Fotografico, Notturno neon, Referto, Copertina piena) salvati in
// brands.slide_style, ma le slide non li guardavano: le disegnano i 3 layout
// di layouts.ts, e lo stile cambiava solo il tipo di immagine dell'AI.
// Risultato: «Fotografico» selezionato e slide nere (layout A). Ora la
// scheda sceglie uno dei 3 layout veri e la scelta sta nel genoma del brand,
// campo `layout_scelto`: vince sul template approvato, tranne B senza foto
// vere (copertina e chiusura resterebbero vuote). Approvare un template
// nuovo riscrive il genoma: da lì vale di nuovo il template.
//
// Qui anche i colori del Kit come li usano le slide (coloriDelKit): le
// storie «Come i post» li prendono da qui, uguali al server
// (supabase/functions/_shared/layoutRender.ts, coloriDelBrand).
//
// File PURO: zero API di piattaforma. Specchiato byte-identico in
// supabase/functions/_shared/brand/layoutScelto.ts (vedi test mirrorSync).

import { coloriLayout, isLayoutId, layoutDiBase, type ColoriLayout, type LayoutId } from './layouts.ts';
import { genomaPerLayout } from './genome.ts';

/** Il layout scelto a mano in Impostazioni, se c'è. */
export function layoutSceltoDi(genoma: unknown): LayoutId | null {
  if (!genoma || typeof genoma !== 'object') return null;
  const v = (genoma as { layout_scelto?: unknown }).layout_scelto;
  return isLayoutId(v) ? v : null;
}

/**
 * Da dove viene il layout delle slide:
 * - «scelto»: scelto in Impostazioni;
 * - «scelto_senza_foto»: scelto B, ma senza foto vere escono con A;
 * - «template»: dal template approvato;
 * - «base»: nessun template, il layout di base (layoutDiBase).
 */
export type MotivoLayout = 'scelto' | 'scelto_senza_foto' | 'template' | 'base';

export type SceltaLayout = {
  /** Il genoma del brand (brands.genome). */
  genoma?: unknown;
  /** Il layout del template approvato (template_variants.genome.layout del ruolo). */
  variante?: unknown;
  /** Lo studio ha foto vere (Galleria o foto del sito)? */
  haFoto: boolean;
};

export function layoutDelleSlideConMotivo(o: SceltaLayout): { layout: LayoutId; motivo: MotivoLayout } {
  const scelto = layoutSceltoDi(o.genoma);
  if (scelto && (scelto !== 'foto_editoriale' || o.haFoto)) return { layout: scelto, motivo: 'scelto' };
  if (isLayoutId(o.variante)) return { layout: o.variante, motivo: scelto ? 'scelto_senza_foto' : 'template' };
  const genomaLayout = o.genoma && typeof o.genoma === 'object' ? (o.genoma as { layout?: unknown }).layout : null;
  return { layout: layoutDiBase(genomaLayout, o.haFoto), motivo: scelto ? 'scelto_senza_foto' : 'base' };
}

/** Il layout con cui escono le slide (server e pagina usano questa). */
export function layoutDelleSlide(o: SceltaLayout): LayoutId {
  return layoutDelleSlideConMotivo(o).layout;
}

/**
 * Il genoma da salvare con la scelta fatta in Impostazioni. null toglie la
 * scelta (torna a valere il template). Un brand senza genoma riceve quello
 * di base del layout: un genoma con il solo `layout_scelto` sembrerebbe un
 * template vecchio a chi legge l'archetipo.
 */
export function genomaConLayout(genoma: unknown, layout: LayoutId | null): Record<string, unknown> {
  const valido = genoma && typeof genoma === 'object' && !Array.isArray(genoma);
  const base: Record<string, unknown> = valido
    ? { ...(genoma as Record<string, unknown>) }
    : layout ? { ...genomaPerLayout(layout, '') } : {};
  if (layout) base.layout_scelto = layout;
  else delete base.layout_scelto;
  return base;
}

// Colori del Kit di serie, che non contano come scelti (uguali al server).
const COLORI_KIT_DI_SERIE = new Set(['#554697', '#e6007e', '#1a1a2e']);

/** Un colore scelto davvero nel Kit (non quello di serie), o null. */
export function coloreDelKit(v: unknown): string | null {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return /^#[0-9a-f]{6}$/.test(s) && !COLORI_KIT_DI_SERIE.has(s) ? s : null;
}

export type BrandColori = {
  colore_primario?: unknown;
  colore_secondario?: unknown;
  colore_terziario?: unknown;
  genome?: unknown;
};

/** I colori dei layout per un brand: Kit, poi l'accento della palette, poi viola. */
export function coloriDelKit(brand: BrandColori | null | undefined): ColoriLayout {
  const b = brand || {};
  const accento = b.genome && typeof b.genome === 'object'
    ? (b.genome as { palette?: { accent?: unknown } }).palette?.accent
    : null;
  const primario = coloreDelKit(b.colore_primario) || coloreDelKit(accento) || '#554697';
  return coloriLayout(primario, coloreDelKit(b.colore_secondario), coloreDelKit(b.colore_terziario));
}
