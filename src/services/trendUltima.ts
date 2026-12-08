// L'ultima ricerca dei Trend di un brand, nel browser e nel database.
//
// Revisione v6 (03/12/2026): «Dopo il cambio di studio la pagina si apre con
// la ricerca e le idee dello studio di prima, e sopra il campo c'è scritto
// "Già scritto dal tuo Brand Kit", che non è vero. Quando cambia il sito
// principale la ricerca salvata si azzera e il campo riparte dai temi del Kit.»
import { supabase } from '@/integrations/supabase/client';
import { RIGA_ULTIMA_RICERCA, rigaUltimaRicerca } from '@/lib/brand/ideeSicure';
import { cleanWebsiteUrl } from '@/utils/url';

/** Chiave del browser con l'ultima ricerca del brand. */
export const chiaveUltima = (brandId: string) => `trend:ultima:${brandId}`;

/** Il sito come si salva con la ricerca: senza https, www e barra finale. */
export function sitoDellaRicerca(url: string | null | undefined): string {
  return (cleanWebsiteUrl(url || '') || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
}

/**
 * Vero se la ricerca salvata è dello studio di adesso. Le ricerche salvate
 * prima della revisione v6 non hanno il sito: valgono come prima.
 */
export function ricercaDelSito(salvata: { sito?: unknown } | null | undefined, sitoAdesso: string | null | undefined): boolean {
  if (!salvata || typeof salvata.sito !== 'string') return true;
  return salvata.sito === sitoDellaRicerca(sitoAdesso);
}

/**
 * Azzera l'ultima ricerca del brand: nel browser si toglie, nel database si
 * lascia un riepilogo vuoto col sito nuovo, così la pagina dei Trend non
 * riprende nemmeno i temi vecchi senza brand. Non blocca mai chi la chiama.
 */
export async function azzeraUltimaRicercaTrend(brandId: string, userId: string, sitoNuovo: string | null | undefined): Promise<void> {
  try { window.localStorage.removeItem(chiaveUltima(brandId)); } catch { /* navigazione privata */ }
  try {
    const { error: errCanc } = await supabase
      .from('trending_topics')
      .delete()
      .eq('user_id', userId)
      .eq('topic', RIGA_ULTIMA_RICERCA)
      .eq('source', brandId);
    if (errCanc) throw errCanc;
    const { error } = await supabase.from('trending_topics').insert(rigaUltimaRicerca(userId, {
      brand_id: brandId, niche: '', platform: 'instagram', avviso: null, quando: new Date().toISOString(),
      tolte: [], trends: [], sito: sitoDellaRicerca(sitoNuovo),
    }) as never);
    if (error) throw error;
  } catch (err) {
    console.warn('Ricerca dei trend non azzerata in database:', err);
  }
}
