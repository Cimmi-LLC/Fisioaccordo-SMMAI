import { describe, it, expect, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import { abbinaCaroselli, percorsiSlide, titoloLotto } from '@/services/archiveService';

describe('archivio', () => {
  it('un lotto di storie porta il nome dello studio, non «FisioAccordo»', () => {
    expect(titoloLotto('FisioAccordo — 5 storie', { recensioni: false, quante: 5, nomeStudio: 'Studio Rossi' })).toBe('Studio Rossi — 5 storie');
    expect(titoloLotto(' — 3 storie', { recensioni: false, quante: 3, nomeStudio: 'Studio Rossi' })).toBe('Studio Rossi — 3 storie');
    expect(titoloLotto('Studio Rossi — 3 storie', { recensioni: false, quante: 3, nomeStudio: 'Studio Rossi' })).toBe('Studio Rossi — 3 storie');
    expect(titoloLotto('', { recensioni: false, quante: 4, nomeStudio: 'Studio Rossi' })).toBe('Studio Rossi — 4 storie');
    expect(titoloLotto('12 recensioni da Google Maps', { recensioni: true, quante: 12, nomeStudio: 'Studio Rossi' })).toBe('12 recensioni da Google Maps');
    expect(titoloLotto('', { recensioni: true, quante: 2 })).toBe('2 recensioni');
  });

  it('abbina ogni carosello alle sue slide prodotte (stesso titolo, il più recente)', () => {
    const rows = [
      { id: 'a', title: 'Collo rigido al mattino', post_type: 'carosello' },
      { id: 'b', title: 'Un post', post_type: 'post' },
      { id: 'c', title: 'Senza slide', post_type: 'carosello' },
    ];
    const prodotti = [
      { id: 'p1', title: 'Collo rigido al mattino', created_at: '2026-11-20', storage_bucket: 'carousel-images', slides: [{ index: 1, path: 'x/2.png' }, { index: 0, path: 'x/1.png' }] },
      { id: 'p2', title: 'collo rigido  al mattino', created_at: '2026-11-25', storage_bucket: 'carousel-images', slides: [{ index: 0, path: 'y/1.png' }] },
      { id: 'p3', title: 'Senza slide', created_at: '2026-11-25', storage_bucket: null, slides: [{ index: 0, path: null }] },
    ];
    const m = abbinaCaroselli(rows, prodotti);
    expect(Object.keys(m)).toEqual(['a']);
    expect(m.a.id).toBe('p2');
    expect(percorsiSlide(prodotti[0])).toEqual(['x/1.png', 'x/2.png']);
  });
});
