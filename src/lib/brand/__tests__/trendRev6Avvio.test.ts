import { describe, it, expect, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));

import { esempiPerTema, esempiInTema, rigaUltimaRicerca, leggiUltimaRicerca } from '../ideeSicure';
import { ricercaDelSito, sitoDellaRicerca } from '@/services/trendUltima';

// Revisione v6 (03/12/2026), Trend. Video e siti inventati.

const libreria = [
  { id: 'capelli', handle: 'a', piattaforma: 'instagram', url: 'u1', views: 90000, outlier: 6, didascalia: 'Perdita di capelli dopo il parto: cosa sapere #capelli' },
  { id: 'ernia', handle: 'b', piattaforma: 'instagram', url: 'u2', views: 50000, outlier: 4, didascalia: 'Ernia lombare e postura dopo il parto' },
  { id: 'pelvico', handle: 'c', piattaforma: 'tiktok', url: 'u3', views: 3000, outlier: 1.1, didascalia: 'Pavimento pelvico: tre esercizi dopo il parto' },
];

describe('«Ne parlano nella libreria Video virali» solo se il video è in tema', () => {
  it('con la nicchia cercata restano solo i video che ne parlano', () => {
    const tema = 'Postura e pavimento pelvico dopo il parto';
    expect(esempiPerTema(tema, libreria, 2).map((e) => e.id)).toContain('ernia');
    expect(esempiPerTema(tema, libreria, 2, 'pavimento pelvico').map((e) => e.id)).toEqual(['pelvico']);
  });

  it('se la libreria non ha la nicchia, nessun video', () => {
    expect(esempiPerTema('Pavimento pelvico e corsa', libreria.slice(0, 2), 2, 'pavimento pelvico')).toEqual([]);
  });

  it('una nicchia generica non toglie niente', () => {
    expect(esempiPerTema('Ernia lombare', libreria, 2, 'fisioterapia e riabilitazione').map((e) => e.id)).toEqual(['ernia']);
  });

  it('gli esempi già salvati si rileggono con la stessa regola', () => {
    const esempi = [{ id: '1', argomento: 'Perdita di capelli dopo il parto' }, { id: '2', argomento: 'Pavimento pelvico: tre esercizi' }];
    expect(esempiInTema(esempi, 'pavimento pelvico').map((e) => e.id)).toEqual(['2']);
    expect(esempiInTema(esempi, '').map((e) => e.id)).toEqual(['1', '2']);
    expect(esempiInTema(undefined, 'pavimento pelvico')).toEqual([]);
  });
});

describe('la ricerca salvata è dello studio di quel sito', () => {
  it('il sito si salva e si rilegge con la ricerca', () => {
    const riga = rigaUltimaRicerca('u1', { brand_id: 'b1', niche: 'cervicale', platform: 'instagram', avviso: null, quando: '2026-12-03T10:00:00.000Z', tolte: [], trends: [{ topic: 'x' }], sito: 'studio-uno.example' });
    const letta = leggiUltimaRicerca([{ ...riga, created_at: '2026-12-03T10:00:00.000Z' }], 'b1');
    expect(letta?.sito).toBe('studio-uno.example');
    const senza = rigaUltimaRicerca('u1', { brand_id: 'b1', niche: 'cervicale', platform: 'instagram', avviso: null, quando: '2026-12-03T10:00:00.000Z', tolte: [], trends: [] });
    expect('sito' in (leggiUltimaRicerca([{ ...senza, created_at: '2026-12-03T10:00:00.000Z' }], 'b1') || {})).toBe(false);
  });

  it('cambiato il sito principale, la ricerca di prima non vale', () => {
    expect(sitoDellaRicerca('https://www.Studio-Uno.example/')).toBe('studio-uno.example');
    expect(ricercaDelSito({ sito: 'studio-uno.example' }, 'https://studio-uno.example')).toBe(true);
    expect(ricercaDelSito({ sito: 'studio-uno.example' }, 'https://studio-due.example')).toBe(false);
    // Ricerche salvate prima della revisione v6: senza sito valgono come prima.
    expect(ricercaDelSito({}, 'https://studio-due.example')).toBe(true);
    expect(ricercaDelSito(null, 'x')).toBe(true);
  });
});
