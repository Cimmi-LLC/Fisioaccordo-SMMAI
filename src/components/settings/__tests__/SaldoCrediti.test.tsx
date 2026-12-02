import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() }, from: vi.fn() } }));
vi.mock('@/hooks/useActiveBrand', () => ({ useActiveBrand: () => ({ activeBrand: { image_model: 'nano-pro' } }) }));

import SaldoCrediti, { SaldoCreditiVista } from '../SaldoCrediti';

describe('Crediti in cima alle Impostazioni (revisione v5)', () => {
  it('dice che il saldo arriverà, senza inventare un numero, e mostra il costo per tipo', () => {
    const html = renderToStaticMarkup(<SaldoCreditiVista motore="nano-2" />);
    expect(html).toContain('Saldo crediti: arriverà con il conteggio dei crediti');
    expect(html).toContain('Un post con un&#x27;immagine: <strong class="whitespace-nowrap">1 immagine × 0,10 € = 0,10 €</strong>');
    expect(html).toContain('Un carosello da 6 slide: <strong class="whitespace-nowrap">6 immagini × 0,10 € = 0,60 €</strong>');
    expect(html).toContain('5 storie con immagine: <strong class="whitespace-nowrap">5 immagini × 0,10 € = 0,50 €</strong>');
  });

  it('usa il motore dello studio attivo', () => {
    const html = renderToStaticMarkup(<SaldoCrediti />);
    expect(html).toContain('Nano Banana Pro');
    expect(html).toContain('6 immagini × 0,30 € = 1,80 €');
  });
});
