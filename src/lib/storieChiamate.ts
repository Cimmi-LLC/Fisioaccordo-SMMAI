// Storie: chiamate alle funzioni del server con una durata massima vera.
//
// Note revisione v4 del reparto social (27/11/2026): dopo tre generazioni
// lunghe fallite la piattaforma intera è rimasta bianca per 25 minuti.
// Ipotesi: chiamate appese che tenevano occupate le connessioni del browser.
// supabase.functions.invoke (functions-js 2.4) non accetta un AbortSignal:
// qui si usa lo stesso fetch del client (aggiunge da solo chiave e sessione)
// con un AbortController, così allo scadere la richiesta si chiude davvero.

import { supabase } from '@/integrations/supabase/client';
import { signedUrls } from '@/lib/storage';
import { eGenerazioneLunga } from '@/lib/codaGenerazioni';
import { codaGenerazioni } from '@/lib/invocaFunzione';
import type { FotoPool } from '@/lib/brand/fotoBrand';

/** Errore di tempo scaduto: messaggioErrore lo traduce in «non ha risposto in tempo». */
export class TempoScaduto extends Error {
  secondi: number;
  constructor(secondi: number) {
    super(`timeout: nessuna risposta dopo ${secondi} secondi`);
    this.name = 'TimeoutError';
    this.secondi = secondi;
  }
}

type ClientFunzioni = { url: string; fetch: typeof fetch };

/** Tutte le chiamate lunghe delle storie sono una generazione sola nella coda. */
const GRUPPO_STORIE = 'storie';

/**
 * Chiama una funzione del server e la chiude allo scadere di `tempoMassimoMs`.
 * Un `segnale` esterno (es. la pagina che si chiude) la chiude prima.
 *
 * Le generazioni lunghe passano dalla coda della scheda (src/lib/codaGenerazioni.ts,
 * tenuta sotto sforzo): i blocchi delle storie partono insieme, una generazione
 * di un'altra pagina aspetta che finiscano. Il tempo massimo parte quando la
 * chiamata parte davvero, non quando entra in coda.
 */
export async function invocaConTempo<T = unknown>(
  nome: string,
  body: unknown,
  tempoMassimoMs: number,
  segnale?: AbortSignal,
): Promise<T> {
  const chiama = () => chiamataConTempo<T>(nome, body, tempoMassimoMs, segnale);
  if (!eGenerazioneLunga(nome, body)) return chiama();
  return codaGenerazioni.esegui(chiama, { gruppo: GRUPPO_STORIE, nome: 'Storie', segnale });
}

async function chiamataConTempo<T>(
  nome: string,
  body: unknown,
  tempoMassimoMs: number,
  segnale?: AbortSignal,
): Promise<T> {
  const fc = supabase.functions as unknown as ClientFunzioni;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), tempoMassimoMs);
  const chiudi = () => ctrl.abort();
  if (segnale) {
    if (segnale.aborted) ctrl.abort();
    else segnale.addEventListener('abort', chiudi, { once: true });
  }
  try {
    const res = await fc.fetch(`${fc.url}/${nome}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
      signal: ctrl.signal,
    });
    const testo = await res.text();
    let dati: unknown = null;
    try { dati = testo ? JSON.parse(testo) : null; } catch { dati = null; }
    if (!res.ok) {
      const d = dati as { error?: unknown; message?: unknown } | null;
      throw new Error(String(d?.error || d?.message || `Edge Function returned a non-2xx status code (${res.status})`));
    }
    return dati as T;
  } catch (e) {
    if (ctrl.signal.aborted && !segnale?.aborted) throw new TempoScaduto(Math.round(tempoMassimoMs / 1000));
    throw e;
  } finally {
    clearTimeout(timer);
    segnale?.removeEventListener('abort', chiudi);
  }
}

/**
 * Foto del brand con tag e didascalia, nell'ordine in cui sono state caricate,
 * per sceglierle qui (assegnaFotoStorie) guardando il testo di ogni storia.
 * null se non si riesce a leggerle: allora sceglie il server come prima.
 */
export async function caricaFotoBrand(brandId: string | null | undefined): Promise<FotoPool[] | null> {
  if (!brandId) return null;
  try {
    // brand_photos non è nei tipi generati: tipo minimo per questa lettura.
    type Lettura = {
      select: (c: string) => Lettura;
      eq: (k: string, v: string) => Lettura;
      order: (k: string, o: { ascending: boolean }) => Promise<{ data: unknown; error: unknown }>;
    };
    const db = supabase as unknown as { from: (t: string) => Lettura };
    const { data, error } = await db
      .from('brand_photos')
      .select('url, storage_path, tags, caption')
      .eq('brand_id', brandId)
      .order('created_at', { ascending: true });
    if (error || !Array.isArray(data)) return null;
    const righe = data as Array<{ url: string | null; storage_path: string | null; tags: string[] | null; caption: string | null }>;
    const daFirmare = righe.filter((r) => !r.url && r.storage_path).map((r) => r.storage_path as string);
    const firmate = daFirmare.length ? await signedUrls('user-photos', daFirmare) : [];
    const perPercorso = new Map(daFirmare.map((p, i) => [p, firmate[i] || '']));
    return righe
      .map((r) => ({
        url: r.url || (r.storage_path ? perPercorso.get(r.storage_path) || '' : ''),
        tags: Array.isArray(r.tags) ? r.tags : [],
        caption: r.caption || null,
      }))
      .filter((p) => p.url);
  } catch {
    return null;
  }
}
