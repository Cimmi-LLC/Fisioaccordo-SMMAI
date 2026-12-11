// Landing pubblica /inizia (11/12/2026): pulsanti, fatti decisi dal titolare
// l'11/12/2026 e regole di scrittura. Stesso stile degli altri test: render
// statico dentro un MemoryRouter, ambiente node.
import { describe, expect, it } from 'vitest';
import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { PROFESSION_IDS } from '@/lib/brand/profession';
import Inizia, { LINK_ACCEDI, LINK_PROVA, TITOLO_PAGINA } from '../Inizia';

const html = renderToStaticMarkup(<MemoryRouter initialEntries={['/inizia']}><Inizia /></MemoryRouter>);
const sorgente = readFileSync(path.resolve(__dirname, '../Inizia.tsx'), 'utf8');

const decodifica = (s: string) =>
  s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** Il testo che si legge, senza tag, con gli spazi normalizzati. */
const testo = decodifica(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');

/** I link verso un indirizzo, con il loro testo. */
const linkVerso = (href: string) => {
  const esc = href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<a[^>]*href="${esc}"[^>]*>([\\s\\S]*?)</a>`, 'g');
  return [...html.matchAll(re)].map((m) => decodifica(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim());
};

describe('landing /inizia: pulsanti', () => {
  it('il pulsante principale porta a /auth?registrati=1 e dice prova gratis senza carta, in alto e in fondo', () => {
    expect(LINK_PROVA).toBe('/auth?registrati=1');
    const prova = linkVerso('/auth?registrati=1');
    expect(prova.length).toBeGreaterThanOrEqual(2);
    for (const t of prova) {
      expect(t).toMatch(/Prova gratis/);
      expect(t).toMatch(/14 giorni/);
      expect(t).toMatch(/senza carta/);
    }
    // Il primo link alla prova viene prima della sezione prezzi, l'ultimo dopo le domande.
    const primo = html.indexOf(`href="${LINK_PROVA}"`);
    const ultimo = html.lastIndexOf(`href="${LINK_PROVA}"`);
    expect(primo).toBeLessThan(html.indexOf('id="prezzi"'));
    expect(ultimo).toBeGreaterThan(html.indexOf('id="domande"'));
  });

  it('«Accedi» porta a /auth', () => {
    expect(LINK_ACCEDI).toBe('/auth');
    const accedi = linkVerso('/auth');
    expect(accedi.length).toBeGreaterThanOrEqual(1);
    expect(accedi.every((t) => t === 'Accedi')).toBe(true);
  });
});

describe('landing /inizia: i fatti', () => {
  it('prova di 14 giorni senza carta, 49 € al mese e 200 crediti', () => {
    expect(testo).toContain('14 giorni');
    expect(testo).toContain('senza carta');
    expect(testo).toContain('Non serve la carta di credito');
    expect(testo).toContain('49 € al mese');
    expect(testo).toContain('200 crediti al mese compresi');
    expect(testo).toContain('200 crediti compresi');
  });

  it('crediti: valore, cosa costa e pacchetti in più', () => {
    expect(testo).toContain('1 credito vale 0,10 €');
    expect(testo).toContain('I testi sono gratis');
    expect(testo).toContain('Prima di generare vedi quanti crediti spendi');
    expect(testo).toMatch(/100 crediti 10 €/);
    expect(testo).toMatch(/500 crediti 45 €/);
    expect(testo).toMatch(/1\.000 crediti 80 €/);
  });

  it('clienti Fisioaccordo: abbonamento base compreso, col codice dall\'app (il codice non è scritto)', () => {
    expect(testo).toContain("l'abbonamento base è compreso");
    expect(testo).toContain('con il codice che ti diamo noi');
  });

  it('nessun altro numero oltre a quelli decisi', () => {
    const ammessi = new Set(['14', '49', '200', '1', '0,10', '100', '10', '500', '45', '1.000', '80']);
    const trovati = testo.match(/\d+(?:[.,]\d+)*/g) || [];
    expect(trovati.filter((n) => !ammessi.has(n))).toEqual([]);
  });
});

describe('landing /inizia: regole di scrittura', () => {
  it('niente trattini lunghi, emoji, «sbloccare» né promesse vietate', () => {
    expect(testo).not.toMatch(/[\u2014\u2013]/);
    expect(testo).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(testo).not.toMatch(/sblocc/i);
    expect(testo).not.toMatch(/disdic|quando vuoi|garantit|recensioni? a \d|clienti soddisfatti/i);
  });

  it('tutte le professioni del codice sono nella pagina', () => {
    // L'elenco della pagina si legge dal sorgente (non \u00e8 esportato, per il fast refresh).
    const professioni = [...sorgente.matchAll(/\{ id: "([a-z_]+)", nome: "([^"]+)" \}/g)].map((m) => ({ id: m[1], nome: m[2] }));
    expect(professioni.length).toBeGreaterThan(0);
    const inPagina = new Set(professioni.map((p) => p.id));
    expect(PROFESSION_IDS.filter((id) => !inPagina.has(id))).toEqual([]);
    for (const p of professioni) expect(testo).toContain(p.nome);
  });

  it('titolo della scheda impostato in un useEffect', () => {
    expect(TITOLO_PAGINA).toContain('14 giorni');
    expect(TITOLO_PAGINA).toContain('Social Manager AI');
    expect(TITOLO_PAGINA).not.toMatch(/[\u2014\u2013]/);
    expect(sorgente).toMatch(/useEffect\(\(\) => \{[\s\S]*?document\.title = TITOLO_PAGINA;/);
  });
});
