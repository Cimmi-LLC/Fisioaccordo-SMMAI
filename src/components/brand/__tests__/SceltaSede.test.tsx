import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import SceltaSede from '../SceltaSede';

// Catene e centri con più sedi (19/12/2026). Sedi inventate.
const sedi = [
  { citta: 'Modena', indirizzo: 'Via Roma 20, 41121 Modena', telefono: '059 000001', orari: '' },
  { citta: 'Parma', indirizzo: 'Corso Prova 7, 43121 Parma', telefono: '0521 000003', orari: '' },
];

describe('SceltaSede', () => {
  it('con più sedi chiede qual è la tua, con una voce per sede e «Nessuna di queste»', () => {
    const html = renderToStaticMarkup(<SceltaSede sedi={sedi} scelta={null} onScelta={() => {}} />);
    expect(html).toContain('Il sito ha 2 sedi. Qual è la tua?');
    expect(html).toContain('Modena · Via Roma 20, 41121 Modena');
    expect(html).toContain('Parma · Corso Prova 7, 43121 Parma');
    expect(html).toContain('Nessuna di queste');
    expect(html.match(/type="radio"/g)).toHaveLength(3);
    // Finché non si sceglie è in evidenza, e nessuna voce è già segnata.
    expect(html).toContain('data-da-scegliere="si"');
    expect(html).not.toContain('checked');
  });

  it('con la sede scelta segna quella e spegne l\'evidenza', () => {
    const html = renderToStaticMarkup(<SceltaSede sedi={sedi} scelta={1} onScelta={() => {}} />);
    expect(html).toContain('data-da-scegliere="no"');
    expect(html.match(/checked/g)).toHaveLength(1);
  });

  it('con una sede sola, o nessuna, non compare', () => {
    expect(renderToStaticMarkup(<SceltaSede sedi={sedi.slice(0, 1)} scelta={null} onScelta={() => {}} />)).toBe('');
    expect(renderToStaticMarkup(<SceltaSede sedi={null} scelta={null} onScelta={() => {}} />)).toBe('');
  });
});
