// Storie: letture e scritture nel database che servono alle regole nuove
// (revisione v4 righe 4 e 5). Separate da storieChiamate.ts per non toccare
// la coda delle generazioni (tenuta sotto sforzo).
//
// - le foto del brand con id e punto focale (ritaglio sul volto);
// - il punto focale scelto a mano, salvato nei tag della foto;
// - gli ultimi contenuti del brand (caroselli, post, reel), per non ripeterli
//   e non smentirli.

import { supabase } from '@/integrations/supabase/client';
import { signedUrls } from '@/lib/storage';
import { creaConBrand, filtroDelBrand } from '@/lib/brand/archivioBrand';
import { tagConFuocoAMano, type FotoPool } from '@/lib/brand/fotoBrand';

export type FotoDelBrand = FotoPool & { id: string };

// brand_photos e generated_contents non sono tutti nei tipi generati: tipo minimo per queste letture.
type Lettura = {
  select: (c: string) => Lettura;
  eq: (k: string, v: string) => Lettura;
  in: (k: string, v: string[]) => Lettura;
  or: (f: string) => Lettura;
  order: (k: string, o: { ascending: boolean }) => Lettura & PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
  limit: (n: number) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
  update: (v: Record<string, unknown>) => { eq: (k: string, v: string) => PromiseLike<{ error: { message?: string } | null }> };
};
const db = () => supabase as unknown as { from: (t: string) => Lettura };

/**
 * Le foto del brand con id, tag e didascalia, nell'ordine in cui sono state
 * caricate. null se non si riescono a leggere: allora sceglie il server.
 */
export async function caricaFotoDelBrand(brandId: string | null | undefined): Promise<FotoDelBrand[] | null> {
  if (!brandId) return null;
  try {
    const { data, error } = await db()
      .from('brand_photos')
      .select('id, url, storage_path, tags, caption')
      .eq('brand_id', brandId)
      .order('created_at', { ascending: true });
    if (error || !Array.isArray(data)) return null;
    const righe = data as Array<{ id: string; url: string | null; storage_path: string | null; tags: string[] | null; caption: string | null }>;
    const daFirmare = righe.filter((r) => !r.url && r.storage_path).map((r) => r.storage_path as string);
    const firmate = daFirmare.length ? await signedUrls('user-photos', daFirmare) : [];
    const perPercorso = new Map(daFirmare.map((p, i) => [p, firmate[i] || '']));
    return righe
      .map((r) => ({
        id: r.id,
        url: r.url || (r.storage_path ? perPercorso.get(r.storage_path) || '' : ''),
        tags: Array.isArray(r.tags) ? r.tags : [],
        caption: r.caption || null,
      }))
      .filter((p) => p.url);
  } catch {
    return null;
  }
}

/**
 * Quante foto ci sono nella Galleria del brand (note revisione v6: con la
 * Galleria vuota le storie «Con foto» uscivano con immagini inventate).
 * Conta soltanto, senza firmare i link. null se non si riesce a leggere:
 * allora la pagina non dice niente e lascia la scelta com'è.
 */
export async function contaFotoDelBrand(brandId: string | null | undefined): Promise<number | null> {
  if (!brandId) return null;
  try {
    const conteggio = supabase as unknown as {
      from: (t: string) => {
        select: (c: string, o: { count: 'exact'; head: true }) => {
          eq: (k: string, v: string) => PromiseLike<{ count: number | null; error: unknown }>;
        };
      };
    };
    const { count, error } = await conteggio.from('brand_photos').select('id', { count: 'exact', head: true }).eq('brand_id', brandId);
    return error || typeof count !== 'number' ? null : count;
  } catch {
    return null;
  }
}

/** Salva il punto focale scelto a mano (vince su quello calcolato). Torna i tag nuovi, o null se non è riuscito. */
export async function salvaFuocoFoto(id: string, tags: string[] | null | undefined, punto: { x: number; y: number }): Promise<string[] | null> {
  const nuovi = tagConFuocoAMano(tags, punto);
  try {
    const { error } = await db().from('brand_photos').update({ tags: nuovi }).eq('id', id);
    return error ? null : nuovi;
  } catch {
    return null;
  }
}

const conBrand = creaConBrand();

/** Le righe grezze da cui si fanno gli ultimi contenuti (unisciUltimi, src/lib/storieUltimi.ts). */
export type ArchivioBrand = { storico: unknown[]; reel: unknown[]; copioni?: unknown[]; storie?: unknown[] };

/**
 * Caroselli e post dallo storico, reel dall'archivio: le storie li leggono
 * per non ripeterli e non smentirli (i lotti di storie li ha già la pagina).
 * Se una lettura non riesce si va avanti con l'altra: le storie si generano
 * lo stesso.
 */
export async function caricaArchivioBrand(brandId: string | null | undefined, opz: { conStorie?: boolean } = {}): Promise<ArchivioBrand> {
  if (!brandId) return { storico: [], reel: [], copioni: [], storie: [] };
  const [storico, reel, copioni, storie] = await Promise.all([
    (async () => {
      try {
        const { data, error } = await db()
          .from('generation_history')
          .select('title, topic, created_at, preview, metadata, generation_type')
          .eq('brand_id', brandId)
          .in('generation_type', ['carousel', 'post'])
          .eq('status', 'success')
          .order('created_at', { ascending: false })
          .limit(12);
        return error || !Array.isArray(data) ? [] : data;
      } catch { return []; }
    })(),
    (async () => {
      try {
        const { data, error } = await conBrand(brandId, (brand) => {
          let q = db().from('generated_contents').select('title, content_text, created_at').eq('post_type', 'reel');
          if (brand) q = q.or(filtroDelBrand(brand));
          return q.order('created_at', { ascending: false }).limit(8);
        });
        return error || !Array.isArray(data) ? [] : data;
      } catch { return []; }
    })(),
    // Rev8 (note revisione v6): anche i copioni dei Video virali, così «Già
    // detto» confronta tutti i formati con lo stesso archivio.
    (async () => {
      try {
        const { data, error } = await db()
          .from('virali_copioni')
          .select('copione, creato_il')
          .eq('brand_id', brandId)
          .order('creato_il', { ascending: false })
          .limit(4);
        return error || !Array.isArray(data) ? [] : data;
      } catch { return []; }
    })(),
    // I lotti di storie, per chi non li ha già (Video virali): la pagina
    // Storie li legge da sé.
    (async () => {
      if (!opz.conStorie) return [];
      try {
        const { data, error } = await db()
          .from('generated_story_batches')
          .select('id, created_at, source_type, source_meta, stories')
          .eq('brand_id', brandId)
          .order('created_at', { ascending: false })
          .limit(4);
        return error || !Array.isArray(data) ? [] : data;
      } catch { return []; }
    })(),
  ]);
  return { storico, reel, copioni, storie };
}
