import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));

import FrasiDaRiscrivere from '../FrasiDaRiscrivere';
import NomeStudioField from '../NomeStudioField';
import { frasiDaRiscrivere } from '@/lib/brand/kitPulito';

// Il Kit del test v5 (frasi inventate sullo stesso schema).
const kit = {
  mission: 'Offrire una fisioterapia altamente specializzata e aggiornata, mirata alla risoluzione definitiva della cervicalgia, le vertigini e problematiche correlate, migliorando la qualità della vita dei pazienti.',
  vantaggi_competitivi: ['Elevato numero di recensioni positive'],
  temi_chiave: ['Terapia manuale: come funziona e perché è efficace per il tuo benessere'],
};

describe('Frasi del Kit da riscrivere (revisione v5)', () => {
  const voci = frasiDaRiscrivere(kit, { sanitario: true });

  it('segna le tre voci del test v5', () => {
    const html = renderToStaticMarkup(<FrasiDaRiscrivere voci={voci} onApplica={() => {}} onIgnora={() => {}} brandId="b1" />);
    expect(html).toContain('3 frasi da riscrivere');
    expect(html).toContain('Elevato numero di recensioni positive');
    expect(html).toContain('vanto che il paziente non può verificare');
    expect(html).toContain('Terapia manuale: come funziona e quando si usa');
  });

  it('per la Mission non mostra la frase tagliata: la sta riscrivendo intera', () => {
    const html = renderToStaticMarkup(<FrasiDaRiscrivere voci={voci} onApplica={() => {}} onIgnora={() => {}} brandId="b1" />);
    expect(html).toContain('Sto riscrivendo la frase intera');
    expect(html).not.toContain('aggiornata, le vertigini e problematiche correlate');
    expect(html).toContain('Lascia così');
  });
});

describe('Nome dello studio a 390 px', () => {
  it('è un campo che va a capo, non una riga che si tronca', () => {
    const html = renderToStaticMarkup(<NomeStudioField id="nome" value="Studio di Fisioterapia Cervicale e Vertigini" onChange={() => {}} />);
    expect(html).toMatch(/^<textarea/);
    expect(html).toContain('rows="1"');
    expect(html).toContain('break-words');
    expect(html).toContain('Studio di Fisioterapia Cervicale e Vertigini');
  });
});
