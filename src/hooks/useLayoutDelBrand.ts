// Il layout con cui escono davvero le slide del brand attivo, letto come lo
// legge il server: scelta in Impostazioni, template approvato, foto vere
// (note revisione v6, 04/12/2026: in Impostazioni c'era «Fotografico» e le
// slide uscivano nere). Serve alla scheda delle Impostazioni e alle storie
// «Come i post».

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { genomaDelPilota, isLayoutId, type ColoriLayout, type LayoutId } from '@/lib/brand/layouts';
import { coloriDelKit, layoutDelleSlideConMotivo, layoutSceltoDi, type BrandColori, type MotivoLayout } from '@/lib/brand/layoutScelto';
import { contaFotoDelBrand } from '@/lib/storieCarica';
import { haFotoVere } from '@/lib/layoutDelBrand';

export type BrandPerLayout = (BrandColori & {
  id?: string | null;
  location_photos?: unknown;
  gallery_photos?: unknown;
}) | null | undefined;

export type LayoutDelBrand = {
  layout: LayoutId;
  motivo: MotivoLayout;
  /** Scelto a mano in Impostazioni (anche se ora non vale, B senza foto). */
  scelto: LayoutId | null;
  /** Il layout del template approvato, se c'è. */
  variante: LayoutId | null;
  haFoto: boolean;
  /** Brand del pilota: ha una produzione sua, la scelta non si applica. */
  pilota: boolean;
  colori: ColoriLayout;
  /** false finché non sono arrivate variante e foto (si mostra il calcolo provvisorio). */
  pronto: boolean;
  ricarica: () => void;
};

type Variante = { genome?: { layout?: unknown } | null } | null;

export function useLayoutDelBrand(brand: BrandPerLayout): LayoutDelBrand {
  const brandId = brand?.id && brand.id !== 'active-brand' ? brand.id : null;
  const [variante, setVariante] = useState<LayoutId | null>(null);
  const [fotoInGalleria, setFotoInGalleria] = useState<number | null>(null);
  const [pronto, setPronto] = useState(false);
  const [giro, setGiro] = useState(0);
  const ricarica = useCallback(() => setGiro((g) => g + 1), []);

  useEffect(() => {
    let vivo = true;
    setPronto(false);
    if (!brandId) { setVariante(null); setFotoInGalleria(null); return; }
    (async () => {
      const [riga, quante] = await Promise.all([
        (async () => {
          try {
            const { data } = await (supabase as unknown as {
              from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { maybeSingle: () => PromiseLike<{ data: unknown }> } } } };
            }).from('template_variants').select('genome').eq('brand_id', brandId).eq('slide_role', 'content').maybeSingle();
            return data as Variante;
          } catch { return null; }
        })(),
        contaFotoDelBrand(brandId),
      ]);
      if (!vivo) return;
      const l = riga?.genome?.layout;
      setVariante(isLayoutId(l) ? l : null);
      setFotoInGalleria(quante);
      setPronto(true);
    })();
    return () => { vivo = false; };
  }, [brandId, giro]);

  // Stabile finché non cambiano i colori: la pagina delle storie ridisegna a ogni oggetto nuovo.
  const primario = brand?.colore_primario, secondario = brand?.colore_secondario, terziario = brand?.colore_terziario, genoma = brand?.genome;
  const colori = useMemo(
    () => coloriDelKit({ colore_primario: primario, colore_secondario: secondario, colore_terziario: terziario, genome: genoma }),
    [primario, secondario, terziario, genoma],
  );
  const haFoto = haFotoVere(fotoInGalleria, brand);
  const { layout, motivo } = layoutDelleSlideConMotivo({ genoma: brand?.genome, variante, haFoto });
  return {
    layout,
    motivo,
    scelto: layoutSceltoDi(brand?.genome),
    variante,
    haFoto,
    pilota: genomaDelPilota(brand?.genome),
    colori,
    pronto,
    ricarica,
  };
}
