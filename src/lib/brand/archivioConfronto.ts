// Un solo archivio per «Già detto» (rev8, note revisione v6): prima i post
// guardavano post e storie, le storie anche i reel, i reel solo i reel e i
// copioni dei Video virali niente. Ora tutti i formati si confrontano con
// tutti: post e caroselli, storie, reel, copioni. Titoli e aperture simili
// contano nello stesso formato (giaDetto guarda `formato`); le contraddizioni
// contano fra tutti.
//
// File PURO, specchiato in supabase/functions/_shared/brand/archivioConfronto.ts
// (vedi mirrorSync.test).

import type { ContenutoPrecedente } from './semaforo.ts';
import { ultimiContenuti } from './postCaroselli.ts';
import { ultimiDaArchivio } from './copioneReel.ts';

type Riga = Record<string, unknown>;

function testo(v: unknown): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
}

function quandoDi(v: unknown): string {
  const d = new Date(String(v || ''));
  return Number.isFinite(d.getTime()) ? `${d.getDate()}/${d.getMonth() + 1}` : '';
}

/** I copioni dei Video virali salvati, nella forma di giaDetto e regolaUltimiContenuti. */
export function ultimiDaCopioni(righe: Riga[] | null | undefined): ContenutoPrecedente[] {
  const out: ContenutoPrecedente[] = [];
  for (const r of Array.isArray(righe) ? righe : []) {
    const c = (r?.copione && typeof r.copione === 'object' ? r.copione : {}) as Riga;
    const frasi = (Array.isArray(c.frasi) ? c.frasi : []).map(testo).filter(Boolean);
    const titolo = testo(c.argomento) || testo(c.titolo);
    const gancio = testo(c.hook_parlato) || frasi[0] || '';
    if (!titolo && !gancio) continue;
    out.push({
      titolo: titolo || gancio,
      gancio: gancio || null,
      tesi: frasi.slice(0, 4).join(' ').slice(0, 300) || null,
      cta: testo(c.cta) || null,
      quando: (() => { const q = quandoDi(r?.creato_il); return q ? `copione del ${q}` : 'copione recente'; })(),
      formato: 'copione',
    });
  }
  return out;
}

export interface ArchivioGrezzo {
  /** generation_history (post e caroselli). */
  storico?: Riga[] | null;
  /** generated_story_batches (lotti di storie). */
  storie?: Riga[] | null;
  /** generated_contents con post_type reel. */
  reel?: Riga[] | null;
  /** virali_copioni. */
  copioni?: Riga[] | null;
}

/**
 * Gli ultimi contenuti di tutti i formati, col formato segnato. `escludiLotto`
 * toglie il lotto di storie che si sta guardando (non si confronta con sé
 * stesso). `primo` è il formato che si sta scrivendo: i suoi vengono prima e
 * sono di più (per un reel contano soprattutto i reel). Al massimo `massimo`
 * (16 di partenza).
 */
export function archivioDiConfronto(
  a: ArchivioGrezzo,
  opz: { escludiLotto?: string | null; massimo?: number; primo?: ContenutoPrecedente['formato'] } = {},
): ContenutoPrecedente[] {
  const lotti = (Array.isArray(a.storie) ? a.storie : []).filter((b) => !opz.escludiLotto || b?.id !== opz.escludiLotto).slice(0, 4);
  const base = ultimiContenuti((a.storico || []) as never[], lotti as never[], 10);
  const reel = ultimiDaArchivio((a.reel || []) as never[]).slice(0, opz.primo === 'reel' ? 8 : 4);
  const copioni = ultimiDaCopioni(a.copioni).slice(0, opz.primo === 'copione' ? 4 : 3);
  const tutti = [...base, ...reel, ...copioni];
  const ordinati = opz.primo
    ? [...tutti.filter((c) => c.formato === opz.primo), ...tutti.filter((c) => c.formato !== opz.primo)]
    : tutti;
  return ordinati.slice(0, opz.massimo ?? 16);
}
