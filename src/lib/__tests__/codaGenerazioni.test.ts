import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CodaGenerazioni,
  FUNZIONI_LUNGHE,
  MESSAGGIO_IN_CODA,
  eGenerazioneLunga,
  nuovoGruppo,
} from '../codaGenerazioni';
import {
  DURATA_MASSIMA_MS,
  MARGINE_MINIMO_MS,
  TempoScaduto,
  eTempoScaduto,
  msRestanti,
  scadenzaDa,
  tempoPerChiamata,
} from '../../../supabase/functions/_shared/durata.ts';

/** Una chiamata finta che finisce quando lo dice il test. */
function chiamataFinta<T = string>() {
  let risolvi!: (v: T) => void;
  let rifiuta!: (e: unknown) => void;
  let partita = false;
  const promessa = new Promise<T>((r, j) => { risolvi = r; rifiuta = j; });
  const lavoro = () => { partita = true; return promessa; };
  return { lavoro, risolvi, rifiuta, partita: () => partita };
}

/** Lascia girare le promesse già risolte (then/finally della coda). */
async function svuota() {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

describe('coda delle generazioni lunghe', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('fa partire subito la prima e mette in coda la seconda, con l\'avviso', async () => {
    const chiudi = vi.fn();
    const avvisa = vi.fn(() => chiudi);
    const coda = new CodaGenerazioni({ avvisa, pausaDopoMs: 1_500 });
    const a = chiamataFinta();
    const b = chiamataFinta();

    const pa = coda.esegui(a.lavoro, { nome: 'Storie' });
    const pb = coda.esegui(b.lavoro, { nome: 'Post' });
    expect(a.partita()).toBe(true);
    expect(b.partita()).toBe(false);
    expect(avvisa).toHaveBeenCalledTimes(1);
    expect(avvisa).toHaveBeenCalledWith({ nome: 'Post', inCorso: 'Storie' });
    expect(coda.stato()).toEqual({ inCorso: 'Storie', inAttesa: ['Post'], chiamateAttive: 1 });

    a.risolvi('fatto A');
    await expect(pa).resolves.toBe('fatto A');
    await svuota();
    // Il posto resta alla prima per la pausa: la seconda non è ancora partita.
    expect(b.partita()).toBe(false);
    await vi.advanceTimersByTimeAsync(1_500);
    expect(b.partita()).toBe(true);
    expect(chiudi).toHaveBeenCalledTimes(1);
    expect(coda.stato().inCorso).toBe('Post');

    b.risolvi('fatto B');
    await expect(pb).resolves.toBe('fatto B');
  });

  it('le chiamate della stessa generazione partono insieme', () => {
    const avvisa = vi.fn();
    const coda = new CodaGenerazioni({ avvisa });
    const gruppo = nuovoGruppo('storie');
    const blocchi = [chiamataFinta(), chiamataFinta(), chiamataFinta()];
    blocchi.forEach((c) => { void coda.esegui(c.lavoro, { gruppo, nome: 'Storie' }); });
    expect(blocchi.every((c) => c.partita())).toBe(true);
    expect(avvisa).not.toHaveBeenCalled();
    expect(coda.stato().chiamateAttive).toBe(3);
  });

  it('rispetta l\'ordine di arrivo fra generazioni diverse', async () => {
    const coda = new CodaGenerazioni({ pausaDopoMs: 0 });
    const a = chiamataFinta();
    const b = chiamataFinta();
    const c = chiamataFinta();
    void coda.esegui(a.lavoro, { nome: 'A' });
    void coda.esegui(b.lavoro, { nome: 'B' });
    void coda.esegui(c.lavoro, { nome: 'C' });
    expect(coda.stato().inAttesa).toEqual(['B', 'C']);

    a.risolvi('ok');
    await svuota();
    await vi.advanceTimersByTimeAsync(0);
    expect(b.partita()).toBe(true);
    expect(c.partita()).toBe(false);

    b.risolvi('ok');
    await svuota();
    await vi.advanceTimersByTimeAsync(0);
    expect(c.partita()).toBe(true);
  });

  it('non supera il tetto di chiamate insieme, nemmeno nella stessa generazione', async () => {
    const avvisa = vi.fn();
    const coda = new CodaGenerazioni({ tetto: 6, avvisa });
    const gruppo = nuovoGruppo('immagini');
    const tutte = Array.from({ length: 8 }, () => chiamataFinta());
    tutte.forEach((c) => { void coda.esegui(c.lavoro, { gruppo, nome: 'Immagini' }); });
    expect(tutte.filter((c) => c.partita()).length).toBe(6);
    // Aspetta il tetto della sua stessa generazione: nessun avviso «in coda».
    expect(avvisa).not.toHaveBeenCalled();

    tutte[0].risolvi('ok');
    await svuota();
    expect(tutte.filter((c) => c.partita()).length).toBe(7);
  });

  it('dentro la pausa il passo dopo della stessa generazione non perde il turno', async () => {
    const coda = new CodaGenerazioni({ pausaDopoMs: 1_500 });
    const gruppo = nuovoGruppo('carosello');
    const testo = chiamataFinta();
    const altra = chiamataFinta();
    void coda.esegui(testo.lavoro, { gruppo, nome: 'Carosello' });
    void coda.esegui(altra.lavoro, { nome: 'Reel' });

    testo.risolvi('ok');
    await svuota();
    await vi.advanceTimersByTimeAsync(1_000);
    const immagini = chiamataFinta();
    void coda.esegui(immagini.lavoro, { gruppo, nome: 'Carosello' });
    expect(immagini.partita()).toBe(true);
    expect(altra.partita()).toBe(false);

    immagini.risolvi('ok');
    await svuota();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(altra.partita()).toBe(true);
  });

  it('una chiamata ferma non blocca la coda', async () => {
    const coda = new CodaGenerazioni({ pausaDopoMs: 1_500, fermaDopoMs: 200_000 });
    const appesa = chiamataFinta();
    const dopo = chiamataFinta();
    void coda.esegui(appesa.lavoro, { nome: 'Storie' });
    void coda.esegui(dopo.lavoro, { nome: 'Post' });

    await vi.advanceTimersByTimeAsync(199_000);
    expect(dopo.partita()).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000 + 1_500);
    expect(dopo.partita()).toBe(true);
    expect(coda.stato().chiamateAttive).toBe(1);

    // Quando la ferma finalmente risponde, i conti restano giusti.
    appesa.risolvi('tardi');
    await svuota();
    expect(coda.stato().chiamateAttive).toBe(1);
  });

  it('un errore libera il posto e arriva a chi ha chiamato', async () => {
    const coda = new CodaGenerazioni({ pausaDopoMs: 0 });
    const rotta = chiamataFinta();
    const dopo = chiamataFinta();
    const p = coda.esegui(rotta.lavoro, { nome: 'Tendenze' });
    void coda.esegui(dopo.lavoro, { nome: 'Post' });
    rotta.rifiuta(new Error('server giù'));
    await expect(p).rejects.toThrow('server giù');
    await svuota();
    await vi.advanceTimersByTimeAsync(0);
    expect(dopo.partita()).toBe(true);
  });

  it('una chiamata annullata mentre aspetta esce dalla coda senza partire', async () => {
    const chiudi = vi.fn();
    const coda = new CodaGenerazioni({ avvisa: () => chiudi, pausaDopoMs: 0 });
    const prima = chiamataFinta();
    const annullata = chiamataFinta();
    const ctrl = new AbortController();
    void coda.esegui(prima.lavoro, { nome: 'Storie' });
    const p = coda.esegui(annullata.lavoro, { nome: 'Post', segnale: ctrl.signal });
    ctrl.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    expect(chiudi).toHaveBeenCalledTimes(1);
    expect(coda.stato().inAttesa).toEqual([]);

    prima.risolvi('ok');
    await svuota();
    await vi.advanceTimersByTimeAsync(0);
    expect(annullata.partita()).toBe(false);
    expect(coda.stato().inCorso).toBeNull();
  });

  it('avvisa chi è iscritto a ogni cambio', async () => {
    const coda = new CodaGenerazioni({ pausaDopoMs: 0 });
    const visti: Array<string | null> = [];
    const smetti = coda.iscriviti((s) => visti.push(s.inCorso));
    const a = chiamataFinta();
    void coda.esegui(a.lavoro, { nome: 'Storie' });
    a.risolvi('ok');
    await svuota();
    await vi.advanceTimersByTimeAsync(0);
    smetti();
    expect(visti[0]).toBe('Storie');
    expect(visti[visti.length - 1]).toBeNull();
  });

  it('il messaggio della coda è quello chiesto', () => {
    expect(MESSAGGIO_IN_CODA).toBe('In coda: parte appena finisce quella in corso');
  });
});

describe('quali chiamate passano dalla coda', () => {
  it('le nove funzioni che generano sì, le altre no', () => {
    expect(Object.keys(FUNZIONI_LUNGHE).sort()).toEqual([
      'analyze-competitors', 'duplica-video', 'expand-topic', 'find-trends', 'generate-carousel-images',
      'generate-carousel-slides', 'generate-content', 'generate-reel-script', 'generate-stories',
    ]);
    expect(eGenerazioneLunga('generate-stories', { messages: [] })).toBe(true);
    expect(eGenerazioneLunga('scrape-reviews', { url: 'x' })).toBe(false);
  });

  it('le idee dei post (expand-topic) passano dalla coda, nello stesso gruppo dei post', () => {
    expect(eGenerazioneLunga('expand-topic', { topic: 'collo', count: 3 })).toBe(true);
  });

  it('l\'etichettatura delle foto del brand resta fuori', () => {
    expect(eGenerazioneLunga('generate-carousel-images', { action: 'etichetta', brandId: 'b' })).toBe(false);
    expect(eGenerazioneLunga('generate-carousel-images', { slides: [] })).toBe(true);
  });
});

describe('durata massima sul server (supabase/functions/_shared/durata.ts)', () => {
  it('la scadenza resta sotto i 150 s del gateway', () => {
    expect(DURATA_MASSIMA_MS).toBeLessThan(150_000);
    expect(scadenzaDa(1_000)).toBe(1_000 + DURATA_MASSIMA_MS);
  });

  it('ogni chiamata dura il minimo fra il suo tetto e il tempo che resta', () => {
    expect(tempoPerChiamata(undefined, 90_000)).toBe(90_000);
    expect(tempoPerChiamata(100_000, 90_000, 0)).toBe(90_000);
    expect(tempoPerChiamata(100_000, 90_000, 60_000)).toBe(40_000);
    expect(tempoPerChiamata(100_000, 90_000, 100_000 - MARGINE_MINIMO_MS + 1)).toBeNull();
    expect(msRestanti(100, 200)).toBe(0);
  });

  it('riconosce i tempi scaduti', () => {
    expect(eTempoScaduto(new TempoScaduto())).toBe(true);
    expect(eTempoScaduto(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe(true);
    expect(eTempoScaduto(Object.assign(new Error('x'), { name: 'TimeoutError' }))).toBe(true);
    expect(eTempoScaduto(new Error('altro'))).toBe(false);
    expect(new TempoScaduto().message).toMatch(/due minuti/);
  });
});

describe('avvisi della coda', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('niente avviso se la generazione prima sta solo finendo la pausa', async () => {
    const avvisa = vi.fn();
    const coda = new CodaGenerazioni({ avvisa, pausaDopoMs: 1_500 });
    const testo = chiamataFinta();
    void coda.esegui(testo.lavoro, { nome: 'Post' });
    testo.risolvi('ok');
    await svuota();
    const slide = chiamataFinta();
    void coda.esegui(slide.lavoro, { nome: 'Carosello' });
    expect(slide.partita()).toBe(false);
    expect(avvisa).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(slide.partita()).toBe(true);
    expect(avvisa).not.toHaveBeenCalled();
  });

  it('avvisa chi resta indietro quando il posto passa a un\'altra generazione', async () => {
    const avvisa = vi.fn();
    const coda = new CodaGenerazioni({ avvisa, pausaDopoMs: 1_500 });
    const a = chiamataFinta();
    void coda.esegui(a.lavoro, { nome: 'A' });
    a.risolvi('ok');
    await svuota();
    const b = chiamataFinta();
    const c = chiamataFinta();
    void coda.esegui(b.lavoro, { nome: 'B' });
    void coda.esegui(c.lavoro, { nome: 'C' });
    expect(avvisa).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(b.partita()).toBe(true);
    expect(avvisa).toHaveBeenCalledTimes(1);
    expect(avvisa).toHaveBeenCalledWith({ nome: 'C', inCorso: 'B' });
  });
});
