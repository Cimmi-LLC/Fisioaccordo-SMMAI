// Un solo archivio per «Già detto» lato server (rev8, note revisione v6):
// post e caroselli (generation_history), storie (generated_story_batches),
// reel (generated_contents) e copioni dei Video virali (virali_copioni),
// ognuno col suo formato. Le funzioni girano con la service role: ogni
// lettura è filtrata per utente e brand. Una lettura che non riesce vale
// vuoto e non ferma la generazione.
//
// Non è un file specchio: le letture dal browser stanno in src/lib/storieCarica.ts.

import { archivioDiConfronto } from "./brand/archivioConfronto.ts";
import { creaConBrand, filtroDelBrand, type ErroreDb } from "./brand/archivioBrand.ts";
import type { ContenutoPrecedente } from "./brand/semaforo.ts";

const conBrand = creaConBrand();

type Righe = Record<string, unknown>[];

async function righe(lettura: () => PromiseLike<{ data: unknown; error: unknown }>, cosa: string): Promise<Righe> {
  try {
    const { data, error } = await lettura();
    if (error) { console.warn(`archivio: ${cosa} non letti`, error); return []; }
    return Array.isArray(data) ? data as Righe : [];
  } catch (e) {
    console.warn(`archivio: ${cosa} non letti`, (e as Error).message);
    return [];
  }
}

/**
 * Gli ultimi contenuti di tutti i formati del brand, nella forma di giaDetto e
 * regolaUltimiContenuti. Senza brand si leggono solo i reel dell'utente.
 */
// deno-lint-ignore no-explicit-any
export async function leggiArchivioDiConfronto(supabase: any, opz: { userId: string | null; brandId: string | null; massimo?: number; primo?: ContenutoPrecedente["formato"] }): Promise<ContenutoPrecedente[]> {
  const { userId, brandId } = opz;
  if (!userId) return [];
  const [storico, storie, reel, copioni] = await Promise.all([
    brandId
      ? righe(() => supabase.from("generation_history")
        .select("title, topic, created_at, preview, metadata, generation_type")
        .eq("user_id", userId).eq("brand_id", brandId)
        .in("generation_type", ["carousel", "post"]).eq("status", "success")
        .order("created_at", { ascending: false }).limit(12), "post")
      : Promise.resolve([] as Righe),
    brandId
      ? righe(() => supabase.from("generated_story_batches")
        .select("id, created_at, source_type, source_meta, stories")
        .eq("user_id", userId).eq("brand_id", brandId)
        .order("created_at", { ascending: false }).limit(4), "storie")
      : Promise.resolve([] as Righe),
    righe(() => conBrand<{ data: unknown; error: ErroreDb | null }>(brandId, (perBrand) => {
      let q = supabase.from("generated_contents")
        .select("title, content_text, created_at")
        .eq("user_id", userId).eq("post_type", "reel");
      if (perBrand) q = q.or(filtroDelBrand(perBrand));
      return q.order("created_at", { ascending: false }).limit(12);
    }), "reel"),
    brandId
      ? righe(() => supabase.from("virali_copioni")
        .select("copione, creato_il")
        .eq("user_id", userId).eq("brand_id", brandId)
        .order("creato_il", { ascending: false }).limit(4), "copioni")
      : Promise.resolve([] as Righe),
  ]);
  return archivioDiConfronto({ storico, storie, reel, copioni }, { massimo: opz.massimo, primo: opz.primo });
}
