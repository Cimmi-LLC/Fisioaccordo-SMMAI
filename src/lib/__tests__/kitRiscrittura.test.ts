import { beforeEach, describe, expect, it, vi } from 'vitest';

// La funzione riscrivi-frase finta: risponde con quello che il test decide.
const riscriviFrase = vi.fn();
vi.mock('@/lib/semaforoBrand', () => ({ riscriviFrase: (...a: unknown[]) => riscriviFrase(...a) }));

import { propostaIntera, propostaGiaPronta, rilettura, serveFraseIntera } from '../kitRiscrittura';
import { frasiDaRiscrivere } from '@/lib/brand/kitPulito';

// Revisione v5 (02/12/2026): la Mission proposta era tagliata e non ricucita.
const mission = 'Offrire una fisioterapia altamente specializzata e aggiornata, mirata alla risoluzione definitiva della cervicalgia, le vertigini e problematiche correlate, migliorando la qualità della vita dei pazienti.';
const [voce] = frasiDaRiscrivere({ mission }, { sanitario: true });

// sessionStorage finto (l'ambiente dei test è node).
const memoria = new Map<string, string>();
beforeEach(() => {
  riscriviFrase.mockReset();
  memoria.clear();
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: (k: string) => memoria.get(k) ?? null,
    setItem: (k: string, v: string) => { memoria.set(k, v); },
  };
});

describe('proposta del Kit come frase intera', () => {
  it('vale per i testi del Kit, non per le liste', () => {
    expect(serveFraseIntera(voce)).toBe(true);
    const [cta] = frasiDaRiscrivere({ cta_suggerite: ['Risolvi i tuoi dolori: prenota una visita'] }, { sanitario: true });
    expect(serveFraseIntera(cta)).toBe(false);
  });

  it('chiede la frase intera, la rilegge e la tiene per la sessione', async () => {
    const nuova = 'Offrire una fisioterapia specializzata e aggiornata per chi ha cervicalgia, vertigini e disturbi collegati, con visite e esercizi su misura';
    riscriviFrase.mockResolvedValue({ frase: nuova, avviso: null });
    const r = await propostaIntera(voce, { brandId: 'b1', testo: mission });
    expect(r.frase).toBe(nuova + '.');
    // Alla riscrittura arrivano la frase, i motivi e il testo intorno.
    const [v, opz] = riscriviFrase.mock.calls[0];
    expect(v.frase).toBe(mission);
    expect(v.perche).toMatch(/Mission/);
    expect(opz).toEqual({ brandId: 'b1', contesto: mission });
    expect(propostaGiaPronta(voce, 'b1')).toBe(nuova + '.');
    // La seconda volta non si richiama il server.
    await propostaIntera(voce, { brandId: 'b1', testo: mission });
    expect(riscriviFrase).toHaveBeenCalledTimes(1);
  });

  it('scarta una riscrittura che promette ancora o che il server segnala', async () => {
    riscriviFrase.mockResolvedValue({ frase: 'Offrire una fisioterapia efficace che risolve per sempre il dolore.', avviso: null });
    expect((await propostaIntera(voce, { brandId: 'b2' })).frase).toBe('');
    riscriviFrase.mockResolvedValue({ frase: 'Offrire una fisioterapia specializzata.', avviso: 'La frase riscritta ha ancora qualcosa da rivedere.' });
    expect((await propostaIntera(voce, { brandId: 'b3' })).frase).toBe('');
    expect(propostaGiaPronta(voce, 'b3')).toBe('');
  });

  it('se il server non risponde resta la proposta veloce, con il motivo', async () => {
    riscriviFrase.mockResolvedValue({ errore: 'La riscrittura non è disponibile adesso. Correggi la frase a mano o riprova tra poco.' });
    const r = await propostaIntera(voce, { brandId: 'b4' });
    expect(r.frase).toBe('');
    expect(r.errore).toMatch(/non è disponibile/);
  });

  it('la rilettura rifiuta frasi vuote o uguali', () => {
    expect(rilettura('', voce)).not.toEqual([]);
    expect(rilettura(mission, voce)).not.toEqual([]);
    expect(rilettura('Offrire fisioterapia specializzata per chi ha vertigini.', voce)).toEqual([]);
  });
});
