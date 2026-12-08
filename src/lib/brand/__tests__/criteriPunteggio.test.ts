import { describe, it, expect } from 'vitest';
import { LIVELLI, VOCI_DEL_PUNTEGGIO, criteriPerIlPrompt, livelloDa, puntiDellaVoce, voceDelPunteggio } from '../criteriPunteggio';
import { VOCI_PUNTEGGIO, spiegazionePunteggio } from '@/lib/analisiPost';

// Revisione v7 (08/12/2026), Analisi post: «lo stesso video di prova ha preso
// 9 il 3/12 e 6 l'8/12». Livelli fissi per voce, punti messi dal codice.

describe('criteri fissi del punteggio', () => {
  it('i massimi fanno 100, il livello A è il massimo, i livelli scendono', () => {
    expect(VOCI_DEL_PUNTEGGIO.reduce((s, v) => s + v.max, 0)).toBe(100);
    for (const v of VOCI_DEL_PUNTEGGIO) {
      expect(v.livelli.A.punti).toBe(v.max);
      const punti = LIVELLI.map((l) => v.livelli[l].punti);
      expect([...punti].sort((a, b) => b - a)).toEqual(punti);
      expect(new Set(punti).size).toBe(4);
    }
  });

  it('un reel medio (tutto B) fa 70', () => {
    expect(VOCI_DEL_PUNTEGGIO.reduce((s, v) => s + v.livelli.B.punti, 0)).toBe(70);
  });

  it('la pagina usa le stesse voci della funzione', () => {
    expect(VOCI_PUNTEGGIO.map((v) => v.chiave)).toEqual(VOCI_DEL_PUNTEGGIO.map((v) => v.chiave));
  });

  it('il prompt elenca ogni voce con i quattro livelli', () => {
    const p = criteriPerIlPrompt();
    for (const v of VOCI_DEL_PUNTEGGIO) {
      expect(p).toContain(`chiave "${v.chiave}"`);
      for (const l of LIVELLI) expect(p).toContain(`  ${l} = ${v.livelli[l].quando}.`);
    }
    expect(p).toMatch(/Se sei fra due livelli, scegli quello più basso/);
  });
});

describe('punti dal livello', () => {
  const gancio = voceDelPunteggio('gancio')!;

  it('il livello decide i punti, qualunque numero scriva il modello', () => {
    expect(puntiDellaVoce(gancio, { livello: 'B', punti: 24 })).toBe(18);
    expect(puntiDellaVoce(gancio, { livello: 'livello c' })).toBe(10);
  });

  it('senza livello vale il numero, dentro il massimo (analisi di prima)', () => {
    expect(puntiDellaVoce(gancio, { punti: 40 })).toBe(25);
    expect(puntiDellaVoce(gancio, { punti: '12' })).toBe(12);
    expect(puntiDellaVoce(gancio, { punti: '' })).toBeNull();
    expect(puntiDellaVoce(gancio, null)).toBeNull();
  });

  it('livelloDa e voceDelPunteggio', () => {
    expect(livelloDa(' a ')).toBe('A');
    expect(livelloDa('Discreto')).toBeNull();
    expect(livelloDa('E')).toBeNull();
    expect(voceDelPunteggio('Ritmo e montaggio')?.chiave).toBe('ritmo');
    expect(voceDelPunteggio('Credibilità')?.chiave).toBe('credibilita');
    expect(voceDelPunteggio('')).toBeNull();
  });

  it('lo stesso reel con gli stessi livelli prende lo stesso punteggio anche se il modello scrive numeri diversi', () => {
    const livelli = { gancio: 'B', chiarezza: 'A', ritmo: 'B', testi_audio: 'C', chiusura: 'B', credibilita: 'B' } as Record<string, string>;
    const giro = (rumore: number) => ({
      punteggio_voci: VOCI_DEL_PUNTEGGIO.map((v) => ({ chiave: v.chiave, livello: livelli[v.chiave], punti: Math.max(0, v.max - rumore), motivo: 'x' })),
    });
    const a = spiegazionePunteggio(giro(1));
    const b = spiegazionePunteggio(giro(7));
    expect(a?.totale).toBe(18 + 20 + 14 + 5 + 7 + 7);
    expect(b?.totale).toBe(a?.totale);
  });
});
