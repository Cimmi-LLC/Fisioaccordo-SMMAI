// Archivio separato per brand. Prova dal vivo del 01/12/2026: i reel del
// brand di prova finivano nell'Archivio e tra i salvati di FisioAccordo,
// perché generated_contents non sapeva di quale brand fosse un contenuto.
// La colonna brand_id arriva con la migrazione 20261201160000_archivio_per_brand:
// finché non è applicata, il sito fa come prima (salva senza brand e mostra
// tutto). I contenuti senza brand si vedono in tutti i brand.
//
// File specchio: identico in src/lib/brand e supabase/functions/_shared/brand.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** L'id del brand solo se è un uuid vero: finisce dentro un filtro di PostgREST. */
export function brandValido(id: unknown): string | null {
  if (typeof id !== 'string') return null;
  const pulito = id.trim();
  return UUID.test(pulito) ? pulito.toLowerCase() : null;
}

/** Filtro per .or(): i contenuti del brand più quelli senza brand. */
export function filtroDelBrand(brandId: string): string {
  return `brand_id.eq.${brandId},brand_id.is.null`;
}

export interface ErroreDb {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
}

/** L'errore dice che la colonna brand_id non c'è ancora (migrazione non applicata). */
export function mancaColonnaBrand(err: ErroreDb | null | undefined): boolean {
  if (!err) return false;
  const testo = [err.message, err.details, err.hint].filter(Boolean).join(' ');
  return (err.code === '42703' || err.code === 'PGRST204') && /brand_id/.test(testo);
}

/**
 * Prova la richiesta col brand; se la colonna non c'è ancora la rifà senza,
 * e da lì in poi non la prova più (fino al ricaricamento della pagina).
 * Senza un brand valido la richiesta parte subito senza brand.
 */
export function creaConBrand() {
  let colonna = true;
  return async function conBrand<R extends { error: ErroreDb | null }>(
    brandId: unknown,
    richiesta: (brand: string | null) => PromiseLike<R>,
  ): Promise<R> {
    const brand = colonna ? brandValido(brandId) : null;
    if (!brand) return await richiesta(null);
    const risposta = await richiesta(brand);
    if (!mancaColonnaBrand(risposta.error)) return risposta;
    colonna = false;
    return await richiesta(null);
  };
}
