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
import { reelInArchivio, type ReelInArchivio } from "./brand/ripetizioniReel.ts";
import type { ContenutoPrecedente } from "./brand/semaforo.ts";

// deno-lint-ignore no-explicit-any
type Banca = any;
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
export async function leggiArchivioDiConfronto(supabase: Banca, opz: OpzioniArchivio): Promise<ContenutoPrecedente[]> {
  return (await leggiTutto(supabase, opz, 12)).ultimi;
}

/**
 * Lo stesso archivio, più gli ultimi 40 reel con quello che raccontano. Prova
 * dal vivo del 16/12/2026, PR #61: con 12 reel letti e 8 confrontati, dal
 * terzo lotto sullo stesso tema il primo non si vedeva più, e le stesse
 * spiegazioni tornavano.
 */
export async function leggiArchivioPerReel(supabase: Banca, opz: OpzioniArchivio): Promise<{ ultimi: ContenutoPrecedente[]; reel: ReelInArchivio[] }> {
  const { ultimi, righeReel } = await leggiTutto(supabase, { ...opz, primo: "reel" }, 40);
  return { ultimi, reel: reelInArchivio(righeReel) };
}

interface OpzioniArchivio { userId: string | null; brandId: string | null; massimo?: number; primo?: ContenutoPrecedente["formato"] }

async function leggiTutto(supabase: Banca, opz: OpzioniArchivio, quantiReel: number): Promise<{ ultimi: ContenutoPrecedente[]; righeReel: Righe }> {
  const { userId, brandId } = opz;
  if (!userId) return { ultimi: [], righeReel: [] };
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
        .select("title, topic, content_text, created_at")
        .eq("user_id", userId).eq("post_type", "reel");
      if (perBrand) q = q.or(filtroDelBrand(perBrand));
      return q.order("created_at", { ascending: false }).limit(quantiReel);
    }), "reel"),
    brandId
      ? righe(() => supabase.from("virali_copioni")
        .select("copione, creato_il")
        .eq("user_id", userId).eq("brand_id", brandId)
        .order("creato_il", { ascending: false }).limit(4), "copioni")
      : Promise.resolve([] as Righe),
  ]);
  // `ultimi` guarda sempre i reel di prima (12), così post e storie non cambiano.
  const ultimi = archivioDiConfronto({ storico, storie, reel: reel.slice(0, 12), copioni }, { massimo: opz.massimo, primo: opz.primo });
  return { ultimi, righeReel: reel };
}
