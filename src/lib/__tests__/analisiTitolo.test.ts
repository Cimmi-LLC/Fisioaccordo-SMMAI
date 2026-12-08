import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { punteggioDelRisultato, titoloAnalisi } from '../analisiPost';

describe('titolo dell\'analisi secondo il punteggio (note revisione v6)', () => {
  it('«Perché funziona» solo quando il reel va bene', () => {
    expect(titoloAnalisi(85)).toBe('Perché funziona');
    expect(titoloAnalisi(75)).toBe('Perché funziona');
    expect(titoloAnalisi(74)).toBe('Cosa funziona e cosa no');
    expect(titoloAnalisi(50)).toBe('Cosa funziona e cosa no');
    expect(titoloAnalisi(30)).toBe('Perché funziona poco');
    expect(titoloAnalisi(null)).toBe('Com\'è fatto il reel');
  });

  it('il punteggio è la somma delle voci, se ci sono', () => {
    expect(punteggioDelRisultato({ score: 99, punteggio_voci: [{ chiave: 'gancio', punti: 10 }] })).not.toBe(99);
    expect(punteggioDelRisultato({ score: 40 })).toBe(40);
    expect(punteggioDelRisultato({})).toBeNull();
  });

  it('il titolo della pagina è uguale alla voce del menu', () => {
    const pagina = readFileSync(resolve(__dirname, '../../pages/ViralePage.tsx'), 'utf8');
    const menu = readFileSync(resolve(__dirname, '../../components/Sidebar.tsx'), 'utf8');
    expect(pagina).toContain('Analisi post');
    expect(pagina).not.toContain('Analisi Post Virali');
    expect(menu).toContain('Analisi post');
  });
});
