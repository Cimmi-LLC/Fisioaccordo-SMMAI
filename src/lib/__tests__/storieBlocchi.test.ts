import { describe, expect, it, vi } from 'vitest';
import {
  contaContenuti, creaCercaFoto, dividiInBlocchi, etichettaTipo, generaABlocchi, leggiArrayStorie,
  limitaEsclamativi, pianoFotoStorie, stimaTempo, tipiValidi, titoloConPromessa,
} from '../storie';
import { ALTEZZA_ADESIVO_QUIZ, impaginaStoria, ritaglioCover } from '../storieDisegno';

describe('blocchi da 6 (revisione v4: oltre 12 storie non usciva niente)', () => {
  it('divide il numero chiesto in blocchi da 6', () => {
    expect(dividiInBlocchi(1)).toEqual([1]);
    expect(dividiInBlocchi(6)).toEqual([6]);
    expect(dividiInBlocchi(14)).toEqual([6, 6, 2]);
    expect(dividiInBlocchi(30)).toEqual([6, 6, 6, 6, 6]);
    expect(dividiInBlocchi(99)).toEqual([6, 6, 6, 6, 6]);
    expect(dividiInBlocchi(0)).toEqual([1]);
  });

  it('tutti i blocchi partono insieme', async () => {
    let attivi = 0;
    let massimo = 0;
    const genera = vi.fn(async (n: number) => {
      attivi++;
      massimo = Math.max(massimo, attivi);
      await new Promise((r) => setTimeout(r, 5));
      attivi--;
      return Array.from({ length: n }, (_, i) => i);
    });
    const esito = await generaABlocchi(30, genera, { pausaMs: 0 });
    expect(massimo).toBe(5);
    expect(esito.storie).toHaveLength(30);
    expect(esito.mancanti).toBe(0);
  });

  it('un blocco che fallisce si ritenta da solo; gli altri non si rifanno', async () => {
    const chiamate: number[] = [];
    let primoGiro = true;
    const genera = vi.fn(async (n: number, k: number) => {
      chiamate.push(k);
      if (k === 1 && primoGiro) { primoGiro = false; throw new Error('No JSON array'); }
      return Array.from({ length: n }, () => `b${k}`);
    });
    const esito = await generaABlocchi(18, genera, { pausaMs: 0 });
    expect(chiamate.filter((k) => k === 1)).toHaveLength(2);
    expect(chiamate.filter((k) => k === 0)).toHaveLength(1);
    expect(chiamate.filter((k) => k === 2)).toHaveLength(1);
    expect(esito.storie).toHaveLength(18);
    expect(esito.storie.slice(6, 12).every((x) => x === 'b1')).toBe(true);
  });

  it('se un blocco fallisce anche al nuovo tentativo, i riusciti restano e si dice quante mancano', async () => {
    const genera = async (n: number, k: number) => {
      if (k === 2) throw new Error('timeout');
      return Array.from({ length: n }, () => k);
    };
    const esito = await generaABlocchi(14, genera, { pausaMs: 0 });
    expect(esito.storie).toHaveLength(12);
    expect(esito.mancanti).toBe(2);
    expect(esito.blocchi[2]).toBeNull();
    expect(esito.errori).toHaveLength(1);
  });

  it('un blocco vuoto conta come fallito', async () => {
    const genera = vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce(['a']);
    const esito = await generaABlocchi(1, genera, { pausaMs: 0 });
    expect(genera).toHaveBeenCalledTimes(2);
    expect(esito.storie).toEqual(['a']);
  });

  it('avvisa a ogni blocco arrivato', async () => {
    const visti: string[] = [];
    await generaABlocchi(12, async (n) => Array(n).fill(0), { pausaMs: 0, avanzamento: (p, t) => visti.push(`${p}/${t}`) });
    expect(visti).toEqual(['1/2', '2/2']);
  });

  it('un quiz (domanda + risposta) vale un contenuto', () => {
    expect(contaContenuti([{ cardType: 'quiz_domanda' }, { cardType: 'quiz_risposta' }, { cardType: 'normal' }])).toBe(2);
  });
});

describe('stima dei tempi sul numero chiesto (non più «20-60 secondi» per tutto)', () => {
  it('cresce con il numero di storie e resta ragionevole a 30', () => {
    const una = stimaTempo(1);
    const sei = stimaTempo(6);
    const trenta = stimaTempo(30);
    expect(una.max).toBeLessThan(sei.max);
    expect(sei.max).toBeLessThan(trenta.max);
    expect(trenta.max).toBeLessThanOrEqual(90);
    expect(sei.testo).toMatch(/secondi/);
  });

  it('revisione v7: 6 e 18 storie arrivano in circa 5 secondi', () => {
    expect(stimaTempo(6).testo).toBe('5-15 secondi');
    expect(stimaTempo(18).testo).toBe('5-20 secondi');
    expect(stimaTempo(1).testo).toBe('5-10 secondi');
  });
});

describe('risposta del modello', () => {
  it('legge l\'array anche con i backtick', () => {
    expect(leggiArrayStorie('```json\n[{"a":1}]\n```')).toEqual([{ a: 1 }]);
  });
  it('risposta arrivata a metà: tiene le storie complete', () => {
    const raw = '[{"headline":"Uno","text":"a"},{"headline":"Due","text":"b"},{"headline":"Tre","te';
    expect(leggiArrayStorie(raw)).toEqual([{ headline: 'Uno', text: 'a' }, { headline: 'Due', text: 'b' }]);
  });
  it('niente array: errore', () => {
    expect(() => leggiArrayStorie('Mi dispiace')).toThrow(/No JSON array/);
  });
});

describe('titoli', () => {
  it('al massimo un punto esclamativo per lotto', () => {
    const lotto = limitaEsclamativi([
      { headline: 'Proteggi la tua spalla!' },
      { headline: 'Il collo al mattino!' },
      { headline: 'Respira!! Piano' },
      { headline: 'Senza esclamativo' },
    ]);
    const conto = lotto.map((s) => (s.headline.match(/!/g) || []).length).reduce((a, b) => a + b, 0);
    expect(conto).toBe(1);
    expect(lotto[1].headline).toBe('Il collo al mattino');
    expect(lotto[3].headline).toBe('Senza esclamativo');
  });

  it('riconosce i titoli che promettono un esito', () => {
    expect(titoloConPromessa('Sollievo rapido per il collo!')).toBe(true);
    expect(titoloConPromessa('Addio al mal di schiena')).toBe(true);
    expect(titoloConPromessa('Il collo rigido al mattino')).toBe(false);
    expect(titoloConPromessa('Cosa guardo nella prima visita')).toBe(false);
  });
});

describe('tipologie', () => {
  it('«Prima e Dopo» non c\'è più: diventa «Cosa succede in visita»', () => {
    expect(tipiValidi(['quiz', 'prima_dopo', 'inventata'])).toEqual(['quiz', 'cosa_succede_visita']);
  });
  it('l\'etichetta non è mai vuota (revisione v4: pallino senza scritta in «Solo testo»)', () => {
    expect(etichettaTipo({ type: 'consiglio', typeLabel: '' })).toBe('Consiglio');
    expect(etichettaTipo({ type: 'quiz', cardType: 'quiz_domanda' })).toBe('Quiz');
    expect(etichettaTipo({ type: 'boh' })).toBe('Storia');
    expect(etichettaTipo({ type: 'quiz' })).toBe('Quiz');
  });
});

describe('piano delle foto con il testo della storia', () => {
  it('il piano porta titolo e ricerca, tagliati a 120 caratteri', () => {
    const piano = pianoFotoStorie(
      [{ photoQuery: 'shoulder exercise', headline: 'Proteggi la tua spalla' }],
      () => true,
      'g',
      (s) => `${s.headline} · ${s.photoQuery}`,
    );
    expect(piano[0]?.query).toEqual(['Proteggi la tua spalla · shoulder exercise']);
  });
});

describe('ricerca foto: la richiesta si chiude davvero allo scadere', () => {
  it('il segnale passato a chi chiama si chiude quando scade il tempo', async () => {
    let segnale: AbortSignal | undefined;
    const chiama = vi.fn((_q: string, _b: string | null, _p?: unknown, s?: AbortSignal) => {
      segnale = s;
      return new Promise<{ url: string }>((r) => setTimeout(() => r({ url: 'x' }), 50));
    });
    const { cerca } = creaCercaFoto({ chiama, tempoMassimoMs: 5 });
    expect((await cerca('neck', 'b')).motivo).toBe('tempo');
    expect(segnale?.aborted).toBe(true);
  });
});

describe('volto non tagliato (revisione v4)', () => {
  it('ritratto verticale: il ritaglio sta in alto, non al centro', () => {
    // Foto 3:4 in un riquadro largo: prima si tagliava fra il 27% e il 73%.
    const r = ritaglioCover(900, 1200, 713, 442);
    expect(r.sy / 1200).toBeLessThan(0.1);
    expect((r.sy + r.sh) / 1200).toBeGreaterThan(0.45);
  });
  it('con un fuoco (volto trovato) il ritaglio ci si centra, senza uscire dalla foto', () => {
    const r = ritaglioCover(900, 1200, 713, 442, { x: 0.5, y: 0.95 });
    expect(r.sy + r.sh).toBeCloseTo(1200);
    const alto = ritaglioCover(900, 1200, 713, 442, { x: 0.5, y: 0 });
    expect(alto.sy).toBe(0);
  });
  it('foto orizzontale: resta centrata', () => {
    const r = ritaglioCover(1600, 900, 713, 442);
    expect(r.sy).toBe(0);
    expect(r.sx).toBeCloseTo((1600 - r.sw) / 2);
  });
});

describe('quiz come adesivo (revisione v4)', () => {
  const base = { W: 1080, H: 1920, conTemplate: false, font: 'sans-serif', primary: '#554697', secondary: '#e6007e', conFoto: false, misura: (t: string) => t.length * 20 };
  const quiz = { typeLabel: 'Quiz', cardType: 'quiz_domanda', headline: 'Le vertigini vengono dal collo?', text: 'A. Sempre\nB. A volte\nC. Mai' };
  const testi = (el: ReturnType<typeof impaginaStoria>['elementi']) => el.filter((e) => e.tipo === 'testo').map((e) => (e as { testo: string }).testo);

  it('le opzioni A, B, C non vanno in grafica; c\'è lo spazio per l\'adesivo con la guida', () => {
    const { elementi } = impaginaStoria(quiz, base);
    expect(testi(elementi).some((t) => /^[ABC]\./.test(t))).toBe(false);
    const riquadro = elementi.find((e) => e.tipo === 'riquadro') as { h: number } | undefined;
    expect(riquadro?.h).toBe(ALTEZZA_ADESIVO_QUIZ);
    expect(testi(elementi).join(' ')).toMatch(/adesivo quiz/);
  });
  it('nel file da scaricare lo spazio resta vuoto, senza guida', () => {
    const { elementi } = impaginaStoria(quiz, { ...base, adesivoQuiz: 'vuoto' });
    expect(elementi.some((e) => e.tipo === 'riquadro')).toBe(false);
    expect(testi(elementi).join(' ')).not.toMatch(/adesivo/);
  });
  it('etichetta vuota: niente pillola vuota', () => {
    const { elementi } = impaginaStoria({ ...quiz, cardType: 'normal', typeLabel: '' }, base);
    expect(elementi.some((e) => e.tipo === 'pillola')).toBe(false);
  });
});
