import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));

import { SemaforoPannello } from '../Semaforo';
import { semaforo } from '@/lib/brand/semaforo';
import { opzioniDalBrand, brandSanitario } from '@/lib/semaforoBrand';

describe('SemaforoPannello', () => {
  it('mostra le cinque righe e le voci gialle con la proposta', () => {
    const testo = 'Offerta di Natale: prima visita gratis. Gira piano la testa a destra.';
    const righe = semaforo(testo, { sanitario: true });
    const html = renderToStaticMarkup(<SemaforoPannello righe={righe} testo={testo} onCambiaTesto={() => {}} />);
    for (const nome of ['Promesse e promozioni', 'Fatti', 'Cautele', 'Foto', 'Già detto']) expect(html).toContain(nome);
    expect(html).toContain('da rivedere');
    expect(html).toContain('Usa la proposta');
    expect(html).toContain('Riscrivi con un clic');
  });
  it('tutto verde su un testo pulito', () => {
    const righe = semaforo('Le vertigini al risveglio possono avere più cause.', { sanitario: true });
    expect(renderToStaticMarkup(<SemaforoPannello righe={righe} />)).toContain('tutto verde');
  });
});

describe('opzioni dal Brand Kit', () => {
  it('sanitario tranne «altro», cose da non dire e fatti dal Kit', () => {
    expect(brandSanitario({ professione: 'fisioterapista' } as never)).toBe(true);
    expect(brandSanitario({ professione: 'altro' } as never)).toBe(false);
    const o = opzioniDalBrand({ professione: 'fisioterapista', parole_da_evitare: ['postura'], fatti_studio: 'La prima visita dura 45 minuti.' } as never);
    expect(o.coseDaNonDire).toEqual(['postura']);
    expect(o.fonti).toContain('45 minuti');
    expect(o.fattiStudio).toContain('45 minuti');
  });
});
