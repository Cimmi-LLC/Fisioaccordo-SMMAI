import { describe, it, expect } from 'vitest';
import { motiviPromessa, propostaSenzaPromessa, frasiDaRiscrivere, kitSenzaPromesse } from '../kitPulito';

// Revisione v6 (03/12/2026): dal sito passavano «recensioni verificate» e
// «senza dolore». Esempi inventati.

describe('kitPulito, revisione v6', () => {
  it('«recensioni verificate» è un vanto da riscrivere, anche nei vantaggi', () => {
    expect(motiviPromessa('Oltre 150 recensioni verificate su Google', 'vantaggi_competitivi').join(' ')).toMatch(/vanto/);
    expect(propostaSenzaPromessa('Oltre 150 recensioni verificate su Google', 'vantaggi_competitivi')).toBe('Oltre 150 recensioni su Google');
  });

  it('«senza dolore» e «indolore» sono promesse', () => {
    expect(motiviPromessa('Ti aiutiamo a tornare a camminare senza dolore.', 'descrizione').join(' ')).toMatch(/non farà male|dolore passa/);
    expect(motiviPromessa('Trattamenti indolori per la schiena', 'servizi').length).toBeGreaterThan(0);
    expect(motiviPromessa('Valutazione del dolore cervicale', 'servizi')).toEqual([]);
  });

  it('la proposta toglie «senza dolore» e tiene il resto della frase', () => {
    expect(propostaSenzaPromessa('Lo studio segue chi vuole tornare a camminare senza dolore.', 'descrizione'))
      .toBe('Lo studio segue chi vuole tornare a camminare.');
    expect(propostaSenzaPromessa('Riabilitazione senza dolore', 'servizi')).toBe('Riabilitazione');
  });

  it('anche i servizi passano dal controllo', () => {
    const voci = frasiDaRiscrivere({ servizi: ['Visita fisiatrica', 'Onde d\'urto senza dolore'] }, { sanitario: true });
    expect(voci.map((v) => `${v.campo}|${v.indice}`)).toEqual(['servizi|1']);
  });

  it('kitSenzaPromesse dice campo, frase e proposta di ogni riscrittura', () => {
    const { profilo, riscritte } = kitSenzaPromesse({
      descrizione: 'Studio di fisioterapia in centro. Ti aiutiamo a muoverti senza dolore.',
      vantaggi_competitivi: ['Parcheggio interno', 'Oltre 150 recensioni verificate su Google'],
      servizi: ['Tecarterapia'],
    }, { sanitario: true });
    expect(profilo.vantaggi_competitivi).toEqual(['Parcheggio interno', 'Oltre 150 recensioni su Google']);
    expect(profilo.servizi).toEqual(['Tecarterapia']);
    expect(riscritte.map((r) => r.campo)).toEqual(['descrizione', 'vantaggi_competitivi']);
    expect(riscritte[1]).toMatchObject({ frase: 'Oltre 150 recensioni verificate su Google', proposta: 'Oltre 150 recensioni su Google' });
    expect(riscritte[0].motivi.length).toBeGreaterThan(0);
  });

  it('fuori dalla sanità non cambia niente', () => {
    const r = kitSenzaPromesse({ servizi: ['Massaggio senza dolore'] }, { sanitario: false });
    expect(r.riscritte).toEqual([]);
    expect(r.profilo.servizi).toEqual(['Massaggio senza dolore']);
  });
});
