// «Ricomincia da capo» in Impostazioni (note revisione v6, 04/12/2026): chi
// cambia studio o vuole ripartire svuota contenuti, storico e ricerche del
// brand attivo. Il Brand Kit, la Galleria e i collegamenti ai social restano.
//
// Si usano solo le cancellazioni che il sito può già fare oggi (policy RLS
// DELETE «solo le proprie righe» su tutte le tabelle qui sotto): nessuna
// migrazione. Quello che non si riesce a svuotare si dice, tabella per
// tabella.
//
// Righe senza brand (fatte prima del multi-brand) e tabelle che il brand non
// lo segnano (Analisi post, temi dei Trend): si cancellano solo se l'utente
// ha uno studio solo, perché altrimenti non si sa di quale studio sono.
// Restano, e il riepilogo lo dice.
//
// Il client è passato da fuori: i test usano un finto client che registra
// le chiamate.

import { RIGA_ULTIMA_RICERCA } from '@/lib/brand/ideeSicure';

/** Cosa si svuota, detto al terapista nella conferma. */
export const COSA_SI_SVUOTA: readonly string[] = [
  'L\'Archivio: post, caroselli, reel e copioni salvati',
  'Lo storico delle storie',
  'Le slide dei caroselli',
  'Le analisi dei post e dei competitor',
  'Le ricerche dei Trend',
  'Lo Storico delle generazioni',
];

/** Cosa resta, detto nella conferma. */
export const COSA_RESTA: readonly string[] = [
  'Il Brand Kit: logo, colori, testi e grafica delle slide',
  'La Galleria delle foto',
  'I collegamenti ai social e i post già programmati',
];

/** Chiavi del browser da togliere (copie locali di quello che si svuota). */
export function chiaviLocali(brandId: string): string[] {
  return [`trend:ultima:${brandId}`, 'fisioaccordo:last_archive_id', 'fisioacordo_content_cache'];
}

type Risposta = { data?: unknown; error?: { message?: string } | null; count?: number | null };
type Filtro = PromiseLike<Risposta> & {
  eq: (k: string, v: string) => Filtro;
  is: (k: string, v: null) => Filtro;
  select: (c: string, o?: { count?: 'exact'; head?: boolean }) => Filtro;
};
export type ClientePulizia = {
  from: (t: string) => {
    delete: () => Filtro;
    select: (c: string, o?: { count?: 'exact'; head?: boolean }) => Filtro;
  };
  storage?: { from: (b: string) => { remove: (p: string[]) => PromiseLike<{ error?: unknown }> } };
};

type Parte = {
  tabella: string;
  /** Come si dice nel riepilogo: «12 contenuti dell'Archivio», «1 contenuto dell'Archivio». */
  molti: string;
  uno: string;
  /** Come si dice quando non si svuota: «non sono riuscito a svuotare l'Archivio». */
  nome: string;
  /** La tabella ha la colonna brand_id? */
  conBrand: boolean;
};

const PARTI: readonly Parte[] = [
  { tabella: 'generated_contents', molti: 'contenuti dell\'Archivio', uno: 'contenuto dell\'Archivio', nome: 'l\'Archivio', conBrand: true },
  { tabella: 'generated_story_batches', molti: 'lotti di storie', uno: 'lotto di storie', nome: 'lo storico delle storie', conBrand: true },
  { tabella: 'produced_carousels', molti: 'caroselli con le slide', uno: 'carosello con le slide', nome: 'le slide dei caroselli', conBrand: true },
  { tabella: 'virali_copioni', molti: 'copioni', uno: 'copione', nome: 'i copioni', conBrand: true },
  { tabella: 'competitor_analysis', molti: 'analisi dei competitor', uno: 'analisi dei competitor', nome: 'le analisi dei competitor', conBrand: true },
  { tabella: 'generation_history', molti: 'righe dello Storico', uno: 'riga dello Storico', nome: 'lo Storico', conBrand: true },
  { tabella: 'viral_analysis', molti: 'analisi dei post', uno: 'analisi di un post', nome: 'le analisi dei post', conBrand: false },
  { tabella: 'trending_topics', molti: 'ricerche dei Trend', uno: 'ricerca dei Trend', nome: 'le ricerche dei Trend', conBrand: false },
];

export type Conteggio = { molti: string; uno: string; quante: number };
export type EsitoPulizia = {
  /** Cosa è stato tolto (solo le voci con almeno una riga). */
  tolte: Conteggio[];
  /** Cosa è rimasto perché non si sa di quale studio è (più studi). */
  rimaste: Conteggio[];
  /** Cosa non si è riuscito a svuotare. */
  nonRiuscite: string[];
  /** File delle slide che lo spazio dei file non ha tolto (le righe sì). */
  fileRimasti: number;
};

const quanteRighe = (r: Risposta): number => (Array.isArray(r.data) ? r.data.length : 0);

type Slide = { path?: unknown };
type Carosello = { storage_bucket?: unknown; slides?: unknown };

/** I file delle slide dei caroselli, divisi per spazio dei file. */
export function fileDeiCaroselli(righe: unknown): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (!Array.isArray(righe)) return out;
  for (const r of righe as Carosello[]) {
    const bucket = typeof r?.storage_bucket === 'string' && r.storage_bucket ? r.storage_bucket : 'carousel-images';
    const slides = Array.isArray(r?.slides) ? (r.slides as Slide[]) : [];
    for (const s of slides) {
      if (typeof s?.path === 'string' && s.path) out.set(bucket, [...(out.get(bucket) || []), s.path]);
    }
  }
  return out;
}

/**
 * Svuota il brand attivo. `unSoloStudio`: l'utente ha un solo brand, quindi
 * anche le righe senza brand sono sue.
 */
export async function svuotaBrand(
  db: ClientePulizia,
  o: { userId: string; brandId: string; unSoloStudio: boolean },
): Promise<EsitoPulizia> {
  const esito: EsitoPulizia = { tolte: [], rimaste: [], nonRiuscite: [], fileRimasti: 0 };
  const { userId, brandId, unSoloStudio } = o;

  for (const p of PARTI) {
    try {
      // Le slide si leggono prima: dopo, le righe non ci sono più.
      let file = new Map<string, string[]>();
      if (p.tabella === 'produced_carousels') {
        const delBrand = await db.from(p.tabella).select('storage_bucket, slides').eq('user_id', userId).eq('brand_id', brandId);
        const senza = unSoloStudio ? await db.from(p.tabella).select('storage_bucket, slides').eq('user_id', userId).is('brand_id', null) : { data: [] };
        file = fileDeiCaroselli([...(Array.isArray(delBrand.data) ? delBrand.data : []), ...(Array.isArray(senza.data) ? senza.data : [])]);
      }

      let tolte = 0;
      let rimaste = 0;
      let errore = false;
      if (p.conBrand) {
        const r = await db.from(p.tabella).delete().eq('user_id', userId).eq('brand_id', brandId).select('id');
        if (r.error) errore = true; else tolte += quanteRighe(r);
        if (unSoloStudio) {
          const s = await db.from(p.tabella).delete().eq('user_id', userId).is('brand_id', null).select('id');
          if (s.error) errore = true; else tolte += quanteRighe(s);
        } else {
          const c = await db.from(p.tabella).select('id', { count: 'exact', head: true }).eq('user_id', userId).is('brand_id', null);
          rimaste = Number(c.count) || 0;
        }
      } else if (unSoloStudio) {
        const r = await db.from(p.tabella).delete().eq('user_id', userId).select('id');
        if (r.error) errore = true; else tolte += quanteRighe(r);
      } else {
        // Più studi: dei Trend si toglie solo il riepilogo di questo brand.
        if (p.tabella === 'trending_topics') {
          const r = await db.from(p.tabella).delete().eq('user_id', userId).eq('topic', RIGA_ULTIMA_RICERCA).eq('source', brandId).select('id');
          if (r.error) errore = true; else tolte += quanteRighe(r);
        }
        const c = await db.from(p.tabella).select('id', { count: 'exact', head: true }).eq('user_id', userId);
        rimaste = Number(c.count) || 0;
      }

      if (errore) esito.nonRiuscite.push(p.nome);
      if (tolte > 0) esito.tolte.push({ molti: p.molti, uno: p.uno, quante: tolte });
      if (rimaste > 0) esito.rimaste.push({ molti: p.molti, uno: p.uno, quante: rimaste });

      // Pulizia dei file a righe tolte: se non riesce, le slide restano solo nello spazio dei file.
      if (!errore && file.size && db.storage) {
        for (const [bucket, percorsi] of file) {
          for (let i = 0; i < percorsi.length; i += 100) {
            const pezzo = percorsi.slice(i, i + 100);
            try {
              const { error } = await db.storage.from(bucket).remove(pezzo);
              if (error) esito.fileRimasti += pezzo.length;
            } catch {
              esito.fileRimasti += pezzo.length;
            }
          }
        }
      }
    } catch {
      esito.nonRiuscite.push(p.nome);
    }
  }
  return esito;
}

/** «a, b e c». */
function e1(l: string[]): string {
  return l.length <= 1 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1];
}

/** Il messaggio finale, in italiano semplice. */
export function riepilogoPulizia(e: EsitoPulizia): { titolo: string; testo: string; tuttoBene: boolean } {
  const elenco = (l: Conteggio[]) => e1(l.map((c) => `${c.quante} ${c.quante === 1 ? c.uno : c.molti}`));
  const parti: string[] = [];
  if (e.tolte.length) parti.push('Ho tolto ' + elenco(e.tolte) + '.');
  else if (!e.nonRiuscite.length) parti.push('Non c\'era niente da togliere.');
  if (e.rimaste.length) {
    parti.push('Non ho toccato ' + elenco(e.rimaste) + ': non dicono di quale studio sono e tu hai più studi. Si tolgono a mano dalle loro pagine.');
  }
  if (e.nonRiuscite.length) parti.push('Non sono riuscito a svuotare ' + e1(e.nonRiuscite) + '. Riprova tra poco.');
  if (e.fileRimasti > 0) parti.push('Le immagini di alcune slide non si sono cancellate, ma non le vede più nessuno.');
  const tuttoBene = e.nonRiuscite.length === 0;
  return {
    titolo: tuttoBene ? 'Fatto: lo studio riparte da capo' : 'Fatto solo in parte',
    testo: parti.join(' ') + ' Il Brand Kit e la Galleria sono rimasti.',
    tuttoBene,
  };
}
