import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { COSA_RESTA, COSA_SI_SVUOTA, chiaviLocali, fileDeiCaroselli, riepilogoPulizia, svuotaBrand, type ClientePulizia } from '@/services/ricominciaDaCapo';

const ROOT = resolve(__dirname, '../../..');

type Chiamata = { tabella: string; azione: 'delete' | 'select'; filtri: string[]; colonne?: string; conteggio?: boolean };

/** Finto client: registra le chiamate e risponde con le righe date per tabella. */
function finto(o: { righe?: Record<string, number>; errore?: string[]; caroselli?: unknown[]; rimaste?: number; storageKo?: boolean } = {}) {
  const chiamate: Chiamata[] = [];
  const rimossi: string[][] = [];
  const db: ClientePulizia = {
    from: (tabella: string) => {
      const crea = (azione: Chiamata['azione'], colonne?: string, conteggio?: boolean) => {
        const c: Chiamata = { tabella, azione, filtri: [], colonne, conteggio };
        chiamate.push(c);
        const filtro: any = {
          eq: (k: string, v: string) => { c.filtri.push(`${k}=${v}`); return filtro; },
          is: (k: string) => { c.filtri.push(`${k} vuoto`); return filtro; },
          select: (col: string, opz?: { count?: string }) => { c.colonne = col; c.conteggio = !!opz?.count; return filtro; },
          then: (ok: (r: unknown) => unknown) => {
            if (o.errore?.includes(tabella) && azione === 'delete') return Promise.resolve(ok({ data: null, error: { message: 'no' } }));
            if (azione === 'select' && c.conteggio) return Promise.resolve(ok({ data: null, error: null, count: o.rimaste ?? 0 }));
            if (azione === 'select') return Promise.resolve(ok({ data: tabella === 'produced_carousels' ? (o.caroselli || []) : [], error: null }));
            const n = o.righe?.[tabella] ?? 0;
            return Promise.resolve(ok({ data: Array.from({ length: n }, (_, i) => ({ id: tabella + i })), error: null }));
          },
        };
        return filtro;
      };
      return { delete: () => crea('delete'), select: (col: string, opz?: { count?: 'exact'; head?: boolean }) => crea('select', col, !!opz?.count) };
    },
    storage: { from: () => ({ remove: (p: string[]) => { rimossi.push(p); return Promise.resolve({ error: o.storageKo ? { message: 'no' } : null }); } }) },
  };
  return { db, chiamate, rimossi };
}

describe('Ricomincia da capo (note revisione v6)', () => {
  it('la conferma dice cosa si svuota e che il Brand Kit resta', () => {
    expect(COSA_SI_SVUOTA.join(' ')).toMatch(/Archivio/);
    expect(COSA_SI_SVUOTA.join(' ')).toMatch(/storie/);
    expect(COSA_SI_SVUOTA.join(' ')).toMatch(/Trend/);
    expect(COSA_SI_SVUOTA.join(' ')).toMatch(/competitor/);
    expect(COSA_RESTA[0]).toMatch(/Brand Kit/);
    expect(COSA_RESTA.join(' ')).toMatch(/Galleria/);
  });

  it('cancella solo le righe dell\'utente e del brand attivo, mai il Brand Kit o la Galleria', async () => {
    const { db, chiamate } = finto({ righe: { generated_contents: 3, virali_copioni: 1 } });
    const esito = await svuotaBrand(db, { userId: 'u1', brandId: 'b1', unSoloStudio: false });
    const cancellate = chiamate.filter((c) => c.azione === 'delete');
    for (const c of cancellate) expect(c.filtri).toContain('user_id=u1');
    const tabelle = new Set(cancellate.map((c) => c.tabella));
    for (const t of ['generated_contents', 'generated_story_batches', 'produced_carousels', 'virali_copioni', 'competitor_analysis', 'generation_history']) {
      expect(cancellate.find((c) => c.tabella === t)?.filtri).toContain('brand_id=b1');
    }
    for (const vietata of ['brands', 'brand_photos', 'template_variants', 'social_connections', 'meta_connections']) expect(tabelle.has(vietata)).toBe(false);
    // Con più studi le righe senza brand non si toccano.
    expect(cancellate.some((c) => c.filtri.includes('brand_id vuoto'))).toBe(false);
    // Analisi post: niente brand, quindi non si cancellano; dei Trend solo il riepilogo di questo brand.
    expect(cancellate.some((c) => c.tabella === 'viral_analysis')).toBe(false);
    expect(cancellate.find((c) => c.tabella === 'trending_topics')?.filtri).toEqual(['user_id=u1', 'topic=__ultima_ricerca__', 'source=b1']);
    expect(esito.tolte).toEqual([
      { molti: 'contenuti dell\'Archivio', uno: 'contenuto dell\'Archivio', quante: 3 },
      { molti: 'copioni', uno: 'copione', quante: 1 },
    ]);
  });

  it('con uno studio solo toglie anche le righe vecchie senza brand e le tabelle senza brand', async () => {
    const { db, chiamate } = finto({ righe: { viral_analysis: 2 } });
    await svuotaBrand(db, { userId: 'u1', brandId: 'b1', unSoloStudio: true });
    const cancellate = chiamate.filter((c) => c.azione === 'delete');
    expect(cancellate.find((c) => c.tabella === 'generated_contents' && c.filtri.includes('brand_id vuoto'))).toBeTruthy();
    expect(cancellate.find((c) => c.tabella === 'viral_analysis')?.filtri).toEqual(['user_id=u1']);
    expect(cancellate.find((c) => c.tabella === 'trending_topics')?.filtri).toEqual(['user_id=u1']);
  });

  it('con più studi dice quante cose senza studio sono rimaste', async () => {
    const { db } = finto({ rimaste: 2 });
    const e = await svuotaBrand(db, { userId: 'u1', brandId: 'b1', unSoloStudio: false });
    expect(e.rimaste.find((r) => r.molti === 'analisi dei post')?.quante).toBe(2);
    expect(riepilogoPulizia(e).testo).toMatch(/Non ho toccato 2 contenuti dell'Archivio/);
  });

  it('i file delle slide si tolgono dopo le righe; se lo spazio dei file dice no, lo si dice', async () => {
    const caroselli = [{ storage_bucket: 'carousel-images', slides: [{ path: 'u1/c1/slide_1.png' }, { path: null }] }, { slides: [{ path: 'u1/c2/slide_1.png' }] }];
    expect([...fileDeiCaroselli(caroselli).entries()]).toEqual([['carousel-images', ['u1/c1/slide_1.png', 'u1/c2/slide_1.png']]]);
    const ok = finto({ righe: { produced_carousels: 2 }, caroselli });
    await svuotaBrand(ok.db, { userId: 'u1', brandId: 'b1', unSoloStudio: false });
    expect(ok.rimossi).toEqual([['u1/c1/slide_1.png', 'u1/c2/slide_1.png']]);
    const ko = finto({ righe: { produced_carousels: 2 }, caroselli, storageKo: true });
    const e = await svuotaBrand(ko.db, { userId: 'u1', brandId: 'b1', unSoloStudio: false });
    expect(e.fileRimasti).toBe(2);
    expect(riepilogoPulizia(e).testo).toMatch(/immagini di alcune slide/);
  });

  it('quello che non si riesce a svuotare si dice, e il resto va avanti', async () => {
    const { db } = finto({ righe: { generated_contents: 1 }, errore: ['generation_history'] });
    const e = await svuotaBrand(db, { userId: 'u1', brandId: 'b1', unSoloStudio: true });
    expect(e.nonRiuscite).toEqual(['lo Storico']);
    const r = riepilogoPulizia(e);
    expect(r.tuttoBene).toBe(false);
    expect(r.titolo).toBe('Fatto solo in parte');
    // Uno studio solo: righe del brand (1) più righe vecchie senza brand (1).
    expect(r.testo).toContain('Ho tolto 2 contenuti dell\'Archivio.');
    expect(r.testo).toContain('Non sono riuscito a svuotare lo Storico.');
    expect(r.testo).toContain('Il Brand Kit e la Galleria sono rimasti.');
  });

  it('una riga sola si dice al singolare', () => {
    expect(riepilogoPulizia({ tolte: [{ molti: 'copioni', uno: 'copione', quante: 1 }], rimaste: [], nonRiuscite: [], fileRimasti: 0 }).testo).toBe('Ho tolto 1 copione. Il Brand Kit e la Galleria sono rimasti.');
  });

  it('niente da togliere: lo dice', () => {
    expect(riepilogoPulizia({ tolte: [], rimaste: [], nonRiuscite: [], fileRimasti: 0 }).testo).toMatch(/^Non c'era niente da togliere\./);
  });

  it('toglie anche le copie nel browser e usa i 10 secondi per annullare', () => {
    expect(chiaviLocali('b1')).toEqual(['trend:ultima:b1', 'fisioaccordo:last_archive_id', 'fisioacordo_content_cache']);
    const card = readFileSync(resolve(ROOT, 'src/components/settings/RicominciaDaCapo.tsx'), 'utf8');
    expect(card).toContain('useAzioneConAnnulla');
    expect(card).toContain('Hai 10 secondi per annullare. Il Brand Kit resta.');
    const pref = readFileSync(resolve(ROOT, 'src/components/settings/AccountPreferences.tsx'), 'utf8');
    expect(pref).toContain('<RicominciaDaCapo />');
  });
});
