import { describe, expect, it, vi } from 'vitest';
import { entroIl, fuocoDaRiquadro, fuocoSalvato, tasselli, trovaFuoco, voltoPrincipale, type ImmagineVolto, type Riquadro } from '../volto';
import { ritaglioCover, riquadroFotoStoria, voltoTagliato } from '../storieDisegno';

// Una foto finta: al riconoscitore basta la misura.
const foto = (w: number, h: number) => ({ width: w, height: h, naturalWidth: w, naturalHeight: h }) as unknown as ImmagineVolto;
const trova = (riquadri: Riquadro[] | null) => vi.fn(async () => riquadri);

describe('fuocoDaRiquadro: dal riquadro del volto al punto focale', () => {
  it('centro del volto e altezza, in proporzione alla foto', () => {
    // Persona in piedi in una foto quadrata: volto piccolo in alto.
    expect(fuocoDaRiquadro({ x: 481, y: 151, w: 98, h: 98 }, 1080, 1080)).toEqual({ x: 530 / 1080, y: 200 / 1080, h: 98 / 1080 });
  });
  it('un riquadro che esce dalla foto si tiene solo per la parte dentro', () => {
    const f = fuocoDaRiquadro({ x: -50, y: -20, w: 150, h: 120 }, 1000, 1000)!;
    expect(f.x).toBeCloseTo(0.05);
    expect(f.y).toBeCloseTo(0.05);
    expect(f.h).toBeCloseTo(0.1);
  });
  it('riquadri vuoti, fuori dalla foto o con numeri rotti non danno un punto', () => {
    expect(fuocoDaRiquadro(null, 100, 100)).toBeNull();
    expect(fuocoDaRiquadro({ x: 10, y: 10, w: 0, h: 10 }, 100, 100)).toBeNull();
    expect(fuocoDaRiquadro({ x: 200, y: 10, w: 10, h: 10 }, 100, 100)).toBeNull();
    expect(fuocoDaRiquadro({ x: Number.NaN, y: 10, w: 10, h: 10 }, 100, 100)).toBeNull();
    expect(fuocoDaRiquadro({ x: 10, y: 10, w: 10, h: 10 }, 0, 100)).toBeNull();
  });
  it('col punto trovato il volto sta dentro il riquadro della storia; col fuoco di serie no', () => {
    // Foto quadrata 1080×1080 con il volto in alto (y 151-249): il centro di
    // serie tagliava a metà viso (prova nel browser del 03/12/2026).
    const box = riquadroFotoStoria(1080);
    const fuoco = fuocoDaRiquadro({ x: 481, y: 151, w: 98, h: 98 }, 1080, 1080)!;
    const serie = ritaglioCover(1080, 1080, box.w, box.h, null);
    const nuovo = ritaglioCover(1080, 1080, box.w, box.h, fuoco);
    expect(serie.sy).toBeGreaterThan(151);
    expect(nuovo.sy).toBeLessThanOrEqual(151);
    expect(nuovo.sy + nuovo.sh).toBeGreaterThanOrEqual(249);
    expect(voltoTagliato(1080, 1080, box.w, box.h, fuoco)).toBe(false);
  });
});

describe('voltoPrincipale', () => {
  it('il più grande fra quelli sicuri', () => {
    const piccolo = { x: 0, y: 0, w: 40, h: 40, punteggio: 0.95 };
    const grande = { x: 100, y: 0, w: 90, h: 90, punteggio: 0.9 };
    expect(voltoPrincipale([piccolo, grande])).toBe(grande);
  });
  it('un riquadro grande ma incerto non vince su un volto sicuro', () => {
    const sicuro = { x: 0, y: 0, w: 60, h: 60, punteggio: 0.95 };
    const incerto = { x: 100, y: 0, w: 200, h: 200, punteggio: 0.62 };
    expect(voltoPrincipale([incerto, sicuro])).toBe(sicuro);
  });
  it('senza punteggio (FaceDetector del browser) vince il più grande; lista vuota → null', () => {
    expect(voltoPrincipale([{ x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 0, w: 30, h: 30 }])?.w).toBe(30);
    expect(voltoPrincipale([])).toBeNull();
    expect(voltoPrincipale(null)).toBeNull();
  });
});

describe('tasselli: pezzi della foto per i volti piccoli', () => {
  it('livello 1 è la foto intera', () => {
    expect(tasselli(1200, 1600, 1)).toEqual([{ x: 0, y: 0, lato: 1200, latoY: 1600 }]);
  });
  it('livello 2 e 3: quadrati dentro la foto che la coprono tutta, dall\'alto', () => {
    for (const [fw, fh] of [[1080, 1080], [1200, 1600], [1920, 1080]]) {
      for (const livello of [2, 3]) {
        const t = tasselli(fw, fh, livello);
        const lato = Math.round(Math.min(fw, fh) / livello);
        for (const q of t) {
          expect(q.lato).toBe(lato);
          expect(q.x).toBeGreaterThanOrEqual(0);
          expect(q.y).toBeGreaterThanOrEqual(0);
          expect(q.x + q.lato).toBeLessThanOrEqual(fw + 1);
          expect(q.y + q.latoY).toBeLessThanOrEqual(fh + 1);
        }
        expect(Math.max(...t.map((q) => q.x + q.lato))).toBeGreaterThanOrEqual(fw - 1);
        expect(Math.max(...t.map((q) => q.y + q.latoY))).toBeGreaterThanOrEqual(fh - 1);
        expect(t[0].y).toBe(0);
      }
    }
    expect(tasselli(1080, 1080, 2)).toHaveLength(9);
    expect(tasselli(1080, 1080, 3)).toHaveLength(25);
  });
  it('misure rotte → nessun pezzo', () => {
    expect(tasselli(0, 100, 2)).toEqual([]);
  });
});

describe('trovaFuoco: ordine di precedenza', () => {
  const volto = [{ x: 400, y: 100, w: 200, h: 200, punteggio: 0.9 }];

  it('1. il punto scelto a mano vince su tutto (anche sul punto calcolato)', async () => {
    const riconoscitore = trova(volto);
    const browser = trova(volto);
    const r = await trovaFuoco(foto(1000, 1000), { tags: ['__fuoco:0.3,0.4,0.12', '__fuoco_mano:0.2,0.8'], riconoscitore, browser });
    expect(r.fonte).toBe('mano');
    expect(r.fuoco).toEqual({ x: 0.2, y: 0.8, h: 0.12 });
    expect(riconoscitore).not.toHaveBeenCalled();
    expect(browser).not.toHaveBeenCalled();
  });

  it('2. poi il punto calcolato al caricamento e salvato sulla foto', async () => {
    const riconoscitore = trova(volto);
    const r = await trovaFuoco(foto(1000, 1000), { tags: ['__vista', '__fuoco:0.3,0.4,0.12'], riconoscitore, browser: null });
    expect(r).toEqual({ fuoco: { x: 0.3, y: 0.4, h: 0.12 }, fonte: 'salvato' });
    expect(riconoscitore).not.toHaveBeenCalled();
  });

  it('3. poi il riconoscitore nostro (anche con «__fuoco:-», guardata senza punto)', async () => {
    const browser = trova([{ x: 0, y: 0, w: 50, h: 50 }]);
    const r = await trovaFuoco(foto(1000, 1000), { tags: ['__vista', '__fuoco:-'], riconoscitore: trova(volto), browser });
    expect(r).toEqual({ fuoco: { x: 0.5, y: 0.2, h: 0.2 }, fonte: 'riconoscitore' });
    expect(browser).not.toHaveBeenCalled();
  });

  it('4. poi FaceDetector del browser, se il riconoscitore non trova niente', async () => {
    const r = await trovaFuoco(foto(1000, 500), { riconoscitore: trova([]), browser: trova([{ x: 100, y: 50, w: 100, h: 100 }]) });
    expect(r).toEqual({ fuoco: { x: 0.15, y: 0.2, h: 0.2 }, fonte: 'browser' });
  });

  it('5. solo alla fine il fuoco di serie (fuoco null)', async () => {
    expect(await trovaFuoco(foto(800, 1200), { riconoscitore: trova(null), browser: trova(null) })).toEqual({ fuoco: null, fonte: 'serie' });
    expect(await trovaFuoco(foto(800, 1200), { riconoscitore: null, browser: null })).toEqual({ fuoco: null, fonte: 'serie' });
  });

  it('senza foto o senza misure: fuoco di serie, nessun riconoscitore chiamato', async () => {
    const riconoscitore = trova(volto);
    expect(await trovaFuoco(null, { riconoscitore })).toEqual({ fuoco: null, fonte: 'serie' });
    expect(await trovaFuoco(foto(0, 0), { riconoscitore })).toEqual({ fuoco: null, fonte: 'serie' });
    expect(riconoscitore).not.toHaveBeenCalled();
  });

  it('una libreria che non si carica o va in errore non ferma niente: si passa al passo dopo', async () => {
    const rotto = vi.fn(async () => { throw new Error('wasm non caricato'); });
    const subitoRotto = vi.fn(() => { throw new Error('nessun canvas'); }) as unknown as typeof rotto;
    const r1 = await trovaFuoco(foto(1000, 1000), { riconoscitore: rotto, browser: trova(volto) });
    expect(r1.fonte).toBe('browser');
    const r2 = await trovaFuoco(foto(1000, 1000), { riconoscitore: subitoRotto, browser: rotto });
    expect(r2).toEqual({ fuoco: null, fonte: 'serie' });
  });

  it('tempo massimo: un riconoscitore lento non blocca, si va al fuoco di serie', async () => {
    const lento = vi.fn(() => new Promise<Riquadro[]>((ok) => setTimeout(() => ok(volto), 300)));
    const browser = trova(volto);
    const t0 = Date.now();
    const r = await trovaFuoco(foto(1000, 1000), { riconoscitore: lento, browser, tempoMassimoMs: 30 });
    expect(Date.now() - t0).toBeLessThan(250);
    expect(r).toEqual({ fuoco: null, fonte: 'serie' });
    // Il tempo è uno solo per riconoscitore e browser insieme.
    expect(browser).not.toHaveBeenCalled();
  });

  it('il riconoscitore riceve la scadenza (adesso + tempo massimo, 1,5 s di serie)', async () => {
    const riconoscitore = trova(volto);
    await trovaFuoco(foto(1000, 1000), { riconoscitore, browser: null, adesso: () => 10_000 });
    expect(riconoscitore).toHaveBeenCalledWith(expect.anything(), 11_500);
  });
});

describe('fuocoSalvato ed entroIl', () => {
  it('senza tag di punto focale non c\'è punto salvato', () => {
    expect(fuocoSalvato(['__vista', 'spalla'])).toBeNull();
    expect(fuocoSalvato(null)).toBeNull();
  });
  it('entroIl: il valore se arriva in tempo, altrimenti null; un errore diventa null', async () => {
    expect(await entroIl(Promise.resolve(5), 50)).toBe(5);
    expect(await entroIl(new Promise((ok) => setTimeout(() => ok(5), 100)), 10)).toBeNull();
    expect(await entroIl(Promise.reject(new Error('x')), 50)).toBeNull();
    expect(await entroIl(Promise.resolve(5), 0)).toBeNull();
  });
});
