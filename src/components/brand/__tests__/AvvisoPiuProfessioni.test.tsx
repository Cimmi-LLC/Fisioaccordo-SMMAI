import { describe, expect, it, afterEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import AvvisoPiuProfessioni from '../AvvisoPiuProfessioni';
import { piuProfessioni } from '@/lib/piuProfessioni';

// Note revisione v6, priorità 3: l'avviso si vede una volta, si chiude, non blocca.

const misto = piuProfessioni([{ servizi: ['Fisioterapia', 'Consulenza nutrizionale', 'Visita fisiatrica'] }]);
const solo = piuProfessioni([{ servizi: ['Fisioterapia', 'Tecarterapia'] }]);

describe('AvvisoPiuProfessioni', () => {
  afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; });

  it('con più professioni c\'è la riga, con il pulsante per chiuderla', () => {
    const html = renderToStaticMarkup(<AvvisoPiuProfessioni esito={misto} professione="fisioterapista" chiave="b1" />);
    expect(html).toContain('data-testid="avviso-piu-professioni"');
    expect(html).toContain('Il tuo studio sembra avere più professioni');
    expect(html).toContain('quella scelta nel Brand Kit: Fisioterapista.');
    expect(html).toContain('Ho capito');
    expect(html).toContain('aria-label="Chiudi l&#x27;avviso"');
  });

  it('con una professione sola non c\'è', () => {
    expect(renderToStaticMarkup(<AvvisoPiuProfessioni esito={solo} professione="fisioterapista" chiave="b1" />)).toBe('');
    expect(renderToStaticMarkup(<AvvisoPiuProfessioni esito={null} professione="fisioterapista" chiave="b1" />)).toBe('');
  });

  it('già chiuso per questo brand non torna', () => {
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => (k === 'smm:avviso-piu-professioni:b1' ? '1' : null) };
    expect(renderToStaticMarkup(<AvvisoPiuProfessioni esito={misto} professione="fisioterapista" chiave="b1" />)).toBe('');
    expect(renderToStaticMarkup(<AvvisoPiuProfessioni esito={misto} professione="fisioterapista" chiave="b2" />)).toContain('avviso-piu-professioni');
  });
});
