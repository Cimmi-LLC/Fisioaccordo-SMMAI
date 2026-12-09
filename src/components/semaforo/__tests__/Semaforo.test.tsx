import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));

import { SemaforoPannello } from '../Semaforo';
import { semaforo } from '@/lib/brand/semaforo';
import { opzioniDalBrand, brandSanitario, semaforoDelBrand } from '@/lib/semaforoBrand';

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
    // Revisione 16 (note v9): il verde dice «nessuna regola violata», non «tutto verde».
    const html = renderToStaticMarkup(<SemaforoPannello righe={righe} />);
    expect(html).toContain('nessuna regola violata');
    expect(html).not.toContain('tutto verde');
    expect(html).toContain('non che il contenuto è corretto');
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

// Revisione v6 (03/12/2026).
describe('SemaforoPannello, revisione v6', () => {
  it('l\'esempio del tono copiato si corregge con un clic: la voce porta la frase del testo', () => {
    const testo = 'Ti svegli già con il collo rigido e la giornata parte in salita. In visita capiamo perché.';
    const righe = semaforo(testo, { sanitario: true });
    const gia = righe.find((r) => r.id === 'gia_detto')!;
    expect(gia.verde).toBe(false);
    expect(testo.includes(gia.voci[0].frase)).toBe(true);
    const html = renderToStaticMarkup(<SemaforoPannello righe={righe} testo={testo} onCambiaTesto={() => {}} />);
    expect(html).toContain('Riscrivi con un clic');
    expect(html).not.toContain('altri contenuti');
  });
  it('una voce sola: «1 cosa da rivedere»', () => {
    const testo = 'Gira piano la testa a destra.';
    const righe = semaforo(testo, { sanitario: true });
    const html = renderToStaticMarkup(<SemaforoPannello righe={righe} testo={testo} />);
    expect(html).toContain('1 cosa da rivedere');
    expect(html).not.toContain('1 cose');
  });
  it('senzaRichiesta passa dal Brand Kit al semaforo (Archivio, Contenuti salvati, Programma)', () => {
    const brand = { professione: 'fisioterapista', fatti_studio: 'La prima visita dura 45 minuti.' } as never;
    const testo = 'Lo studio resta chiuso dal 24 dicembre al 6 gennaio.';
    const oggi = new Date(2026, 11, 3);
    expect(semaforoDelBrand(testo, brand, { oggi }).find((r) => r.id === 'fatti')!.verde).toBe(false);
    expect(semaforoDelBrand(testo, brand, { oggi, senzaRichiesta: true }).find((r) => r.id === 'fatti')!.verde).toBe(true);
  });
});
