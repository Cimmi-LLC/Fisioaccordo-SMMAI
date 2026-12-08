import { describe, it, expect, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));

import { rigaSopraIlCampo } from '@/services/trendUltima';

// Revisione v7 (08/12/2026), Trend: «Sopra il campo c'è ancora "Già scritto
// dal tuo Brand Kit" anche quando il testo è quello dell'ultima ricerca».

describe('la riga sopra il campo dei Trend dice da dove viene il testo', () => {
  it('ultima ricerca fatta sul tema del Kit: è l\'ultima ricerca, non il Kit', () => {
    expect(rigaSopraIlCampo('mal di schiena e cervicale', 'ultima', 'mal di schiena e cervicale')).toBe('ultima');
  });

  it('prima apertura senza ricerche: il testo lo mette il Kit', () => {
    expect(rigaSopraIlCampo('mal di schiena e cervicale', 'kit', '')).toBe('kit');
  });

  it('testo scritto a mano: niente riga, anche se è uguale a quello del Kit', () => {
    expect(rigaSopraIlCampo('mal di schiena e cervicale', 'scritto', '')).toBeNull();
    expect(rigaSopraIlCampo('vertigini', 'scritto', 'mal di schiena e cervicale')).toBeNull();
  });

  it('riscritto uguale all\'ultima ricerca: torna la riga dell\'ultima ricerca', () => {
    expect(rigaSopraIlCampo(' mal di schiena e cervicale ', 'scritto', 'mal di schiena e cervicale')).toBe('ultima');
  });

  it('campo vuoto: niente riga', () => {
    expect(rigaSopraIlCampo('  ', 'kit', '')).toBeNull();
  });
});
