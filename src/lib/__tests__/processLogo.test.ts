// Revisione v6 (07/12/2026): il logo ripulito dal fondo bianco non deve più
// finire nel Brand Kit come link firmato che scade dopo un'ora.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const fondoBianco = vi.fn();
const togliFondo = vi.fn();
const invoca = vi.fn();

vi.mock('@/utils/removeWhiteBackground', () => ({
  hasWhiteBackground: (...a: unknown[]) => fondoBianco(...a),
  removeWhiteBackground: (...a: unknown[]) => togliFondo(...a),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...a: unknown[]) => invoca(...a) } },
}));

import { processLogoIfNeeded, LATO_MASSIMO_LOGO } from '@/utils/processLogo';

const PULITO = 'data:image/png;base64,AAAA';

describe('processLogoIfNeeded', () => {
  beforeEach(() => {
    fondoBianco.mockReset();
    togliFondo.mockReset();
    invoca.mockReset();
  });

  it('logo con fondo bianco: restituisce il PNG pulito come data URL, senza caricarlo', async () => {
    fondoBianco.mockResolvedValue(true);
    togliFondo.mockResolvedValue(PULITO);
    const r = await processLogoIfNeeded('data:image/jpeg;base64,BBBB', 'utente');
    expect(r).toBe(PULITO);
    expect(r.startsWith('data:image/')).toBe(true);
    expect(invoca).not.toHaveBeenCalled();
    expect(togliFondo).toHaveBeenCalledWith('data:image/jpeg;base64,BBBB', { maxLato: LATO_MASSIMO_LOGO });
  });

  it('logo già senza fondo bianco: resta com\'è', async () => {
    fondoBianco.mockResolvedValue(false);
    const r = await processLogoIfNeeded('data:image/png;base64,CCCC');
    expect(r).toBe('data:image/png;base64,CCCC');
    expect(togliFondo).not.toHaveBeenCalled();
  });

  it('se la pulizia fallisce resta il logo originale', async () => {
    fondoBianco.mockResolvedValue(true);
    togliFondo.mockRejectedValue(new Error('canvas'));
    const r = await processLogoIfNeeded('data:image/png;base64,DDDD');
    expect(r).toBe('data:image/png;base64,DDDD');
  });

  it('nessun logo: stringa vuota', async () => {
    expect(await processLogoIfNeeded('')).toBe('');
  });
});
