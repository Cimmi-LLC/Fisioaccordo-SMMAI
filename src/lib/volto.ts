// Il volto nella foto: dove centrare il ritaglio.
//
// Revisione v4 e v5: nelle storie il volto usciva tagliato sotto gli occhi o
// alla bocca. Il riconoscimento del browser (FaceDetector) quasi nessun
// browser ce l'ha, quindi le foto senza punto focale salvato (repertorio,
// generate, foto del brand caricate prima del 02/12/2026) finivano sempre sul
// «terzo alto» dei ritratti. Ora c'è un riconoscitore nostro (MediaPipe,
// src/lib/voltoMediapipe.ts), caricato solo quando serve.
//
// Ordine, dal più sicuro:
// 1. punto scelto a mano in Galleria («__fuoco_mano»);
// 2. punto calcolato al caricamento e salvato sulla foto («__fuoco»);
// 3. volto trovato dal riconoscitore nostro;
// 4. FaceDetector del browser, se c'è;
// 5. fuoco di serie (storieDisegno.fuocoDiSerie).
// 3 e 4 insieme hanno un tempo massimo: scaduto, si va avanti col fuoco di
// serie. Nessun errore arriva a schermo.

import { fuocoDaTag } from './brand/fotoBrand';
import type { Fuoco } from './storieDisegno';

/** Da dove viene il punto focale usato. */
export type FonteFuoco = 'mano' | 'salvato' | 'riconoscitore' | 'browser' | 'serie';

/** Un volto trovato, in pixel della foto. */
export type Riquadro = { x: number; y: number; w: number; h: number; punteggio?: number };

/** Trova i volti di una foto (in pixel della foto); null o [] se non ne trova. */
export type Rilevatore = (img: ImmagineVolto, scadenza: number) => Promise<Riquadro[] | null>;

export type ImmagineVolto = CanvasImageSource & { width: number; height: number; naturalWidth?: number; naturalHeight?: number };

/** Tempo massimo per cercare il volto (riconoscitore e browser insieme). */
export const TEMPO_MASSIMO_VOLTO_MS = 1500;

const tra01 = (v: number) => Math.min(1, Math.max(0, v));

/** Misure vere della foto (naturalWidth per le <img>). */
export function misureFoto(img: { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number } | null | undefined): { w: number; h: number } {
  return { w: Number(img?.naturalWidth || img?.width) || 0, h: Number(img?.naturalHeight || img?.height) || 0 };
}

/**
 * Riquadro del volto → punto focale: il centro del volto (0-1) e la sua
 * altezza (0-1 dell'altezza della foto). Null se il riquadro non è buono.
 */
export function fuocoDaRiquadro(r: Riquadro | null | undefined, fw: number, fh: number): Fuoco | null {
  if (!r || !(fw > 0) || !(fh > 0)) return null;
  const { x, y, w, h } = r;
  if (![x, y, w, h].every(Number.isFinite) || !(w > 0) || !(h > 0)) return null;
  // Il riquadro può uscire un po' dalla foto (volto sul bordo): si tiene la parte dentro.
  const x0 = Math.max(0, x), y0 = Math.max(0, y);
  const x1 = Math.min(fw, x + w), y1 = Math.min(fh, y + h);
  if (x1 <= x0 || y1 <= y0) return null;
  return { x: tra01((x0 + x1) / 2 / fw), y: tra01((y0 + y1) / 2 / fh), h: tra01((y1 - y0) / fh) };
}

/** Scarto di sicurezza ammesso rispetto al volto più sicuro. */
const SCARTO_PUNTEGGIO = 0.15;

/**
 * Il volto principale: fra quelli quasi sicuri come il più sicuro, il più
 * grande (quelli piccoli stanno di solito sullo sfondo). Un riquadro grande ma
 * incerto (un pezzo di volto al bordo di un tassello, una macchia) non vince
 * su un volto sicuro. Senza punteggio (FaceDetector del browser) vale 1.
 */
export function voltoPrincipale(riquadri: Riquadro[] | null | undefined): Riquadro | null {
  const buoni = (riquadri || []).filter((r) => r && r.w > 0 && r.h > 0);
  if (!buoni.length) return null;
  const punti = (r: Riquadro) => (Number.isFinite(r.punteggio) ? Number(r.punteggio) : 1);
  const migliore = Math.max(...buoni.map(punti));
  return buoni.filter((r) => punti(r) >= migliore - SCARTO_PUNTEGGIO).reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
}

/**
 * Riquadri da passare al riconoscitore, in pixel della foto. Livello 1: la
 * foto intera. Livello n: quadrati di lato min(fw,fh)/n che si sovrappongono
 * a metà, così un volto piccolo (persona in piedi, foto da lontano) diventa
 * abbastanza grande per il modello, che guarda l'immagine a 128 px.
 */
export function tasselli(fw: number, fh: number, livello: number): Array<{ x: number; y: number; lato: number; latoY: number }> {
  if (!(fw > 0) || !(fh > 0) || !(livello >= 1)) return [];
  if (livello === 1) return [{ x: 0, y: 0, lato: fw, latoY: fh }];
  const lato = Math.min(fw, fh) / livello;
  const passo = lato / 2;
  const posizioni = (tot: number) => {
    const n = Math.max(1, Math.ceil((tot - lato) / passo) + 1);
    return [...Array(n).keys()].map((i) => Math.min(i * passo, tot - lato));
  };
  const out: Array<{ x: number; y: number; lato: number; latoY: number }> = [];
  // Dall'alto in basso: i volti stanno quasi sempre nella parte alta.
  for (const y of posizioni(fh)) for (const x of posizioni(fw)) out.push({ x: Math.round(x), y: Math.round(y), lato: Math.round(lato), latoY: Math.round(lato) });
  return out;
}

/** Il punto salvato sulla foto (passi 1 e 2), con la sua fonte. */
export function fuocoSalvato(tags: string[] | null | undefined): { fuoco: Fuoco; fonte: FonteFuoco } | null {
  const f = fuocoDaTag(tags);
  if (!f) return null;
  return { fuoco: { x: f.x, y: f.y, h: f.h }, fonte: f.aMano ? 'mano' : 'salvato' };
}

/** La promessa, oppure null se non arriva entro `ms` (o va in errore). */
export function entroIl<T>(p: Promise<T>, ms: number): Promise<T | null> {
  if (!(ms > 0)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, () => { clearTimeout(t); resolve(null); });
  });
}

// ── Rilevatori ──────────────────────────────────────────────────────────

type Modulo = typeof import('./voltoMediapipe');
let modulo: Promise<Modulo | null> | null = null;
const caricaModulo = (): Promise<Modulo | null> => {
  if (!modulo) modulo = import('./voltoMediapipe').catch(() => { modulo = null; return null; });
  return modulo;
};

/**
 * Comincia a caricare il riconoscitore (libreria e modello, qualche MB la
 * prima volta, poi resta nella cache del browser). Si chiama quando parte una
 * generazione con le foto: mentre si scrivono i testi il riconoscitore si
 * prepara, e quando arriva la prima foto è pronto. Non dà mai errori.
 */
export function preparaRiconoscitore(): void {
  if (typeof window === 'undefined') return;
  void caricaModulo().then((m) => m?.preparaRiconoscitore()).catch(() => undefined);
}

/** Passo 3: il riconoscitore nostro (MediaPipe, caricato solo quando serve). */
export const riconoscitoreLibreria: Rilevatore = async (img, scadenza) => {
  if (typeof window === 'undefined') return null;
  const m = await caricaModulo();
  return m ? m.riconosciVolti(img, scadenza) : null;
};

type VoltoBrowser = { boundingBox: { x: number; y: number; width: number; height: number } };
type FaceDetectorBrowser = new (o: { fastMode: boolean; maxDetectedFaces: number }) => { detect: (img: ImmagineVolto) => Promise<VoltoBrowser[]> };

/** Passo 4: FaceDetector del browser (Chrome con un'opzione sperimentale, pochi altri). */
export const rilevatoreBrowser: Rilevatore = async (img) => {
  const FD = typeof window !== 'undefined' ? (window as unknown as { FaceDetector?: FaceDetectorBrowser }).FaceDetector : undefined;
  if (!FD) return null;
  const facce = await new FD({ fastMode: true, maxDetectedFaces: 3 }).detect(img);
  return (facce || []).map((f) => ({ x: f.boundingBox.x, y: f.boundingBox.y, w: f.boundingBox.width, h: f.boundingBox.height }));
};

export type OpzioniTrovaFuoco = {
  /** Tag della foto del brand (punto a mano o salvato). */
  tags?: string[] | null;
  tempoMassimoMs?: number;
  riconoscitore?: Rilevatore | null;
  browser?: Rilevatore | null;
  adesso?: () => number;
};

/**
 * Il punto focale di una foto, nell'ordine scritto in cima al file. Torna
 * `fuoco: null` con fonte «serie» quando nessuno lo trova: il ritaglio usa
 * allora il fuoco di serie. Non lancia mai errori e non aspetta più di
 * `tempoMassimoMs` (1,5 s).
 */
export async function trovaFuoco(img: ImmagineVolto | null | undefined, opz: OpzioniTrovaFuoco = {}): Promise<{ fuoco: Fuoco | null; fonte: FonteFuoco }> {
  const salvato = fuocoSalvato(opz.tags);
  if (salvato) return salvato;
  const { w, h } = misureFoto(img);
  if (!img || !w || !h) return { fuoco: null, fonte: 'serie' };
  const adesso = opz.adesso || (() => Date.now());
  const scadenza = adesso() + (opz.tempoMassimoMs ?? TEMPO_MASSIMO_VOLTO_MS);
  const passi: Array<[FonteFuoco, Rilevatore | null | undefined]> = [
    ['riconoscitore', opz.riconoscitore === undefined ? riconoscitoreLibreria : opz.riconoscitore],
    ['browser', opz.browser === undefined ? rilevatoreBrowser : opz.browser],
  ];
  for (const [fonte, rileva] of passi) {
    if (!rileva) continue;
    const resta = scadenza - adesso();
    if (resta <= 0) break;
    let riquadri: Riquadro[] | null = null;
    try {
      riquadri = await entroIl(Promise.resolve().then(() => rileva(img, scadenza)), resta);
    } catch {
      riquadri = null;
    }
    const fuoco = fuocoDaRiquadro(voltoPrincipale(riquadri), w, h);
    if (fuoco) return { fuoco, fonte };
  }
  return { fuoco: null, fonte: 'serie' };
}
