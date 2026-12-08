// Riconoscitore di volti nel browser: MediaPipe Face Detector (BlazeFace
// «short range»). Solo browser. Questo file si carica a parte, con import()
// da src/lib/volto.ts, e la libreria vera (il codice e il file .wasm) solo
// quando serve: nel caricamento iniziale del sito non c'è.
//
// Versioni fisse:
// - libreria e .wasm: @mediapipe/tasks-vision alla versione esatta di
//   package.json; Vite copia i file in dist/assets con il nome che cambia a
//   ogni versione (cache lunga, nessun CDN esterno);
// - modello: blaze_face_short_range float16 versione 1, dal deposito pubblico
//   di MediaPipe; si controlla l'impronta SHA-256 prima di usarlo.

import caricatoreWasm from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import binarioWasm from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import type { FaceDetector } from '@mediapipe/tasks-vision';
import { tasselli, type ImmagineVolto, type Riquadro } from './volto';

export const MODELLO_VOLTO_URL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
/** Impronta del modello (229.746 byte): se il file cambia, il riconoscitore non parte. */
export const MODELLO_VOLTO_SHA256 = 'b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f';

/** Confidenza minima: sotto, un ginocchio o un'ombra possono sembrare un volto. */
const CONFIDENZA_MINIMA = 0.6;
/** Lato massimo dell'immagine data al modello (lui la riduce comunque a 128 px). */
const LATO_MASSIMO = 640;
/** Livelli di tasselli: foto intera, metà, terzo (vedi tasselli in volto.ts). */
const LIVELLI = [1, 2, 3];
/** Dopo un caricamento fallito si riprova solo dopo un minuto. */
const ATTESA_DOPO_ERRORE_MS = 60_000;

let pronto: Promise<FaceDetector | null> | null = null;
let falliteAlle = 0;

async function impronta(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function crea(): Promise<FaceDetector | null> {
  const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision');
  // Il .wasm è quello con le istruzioni SIMD (tutti i browser dal 2023): dove
  // mancano, niente riconoscitore e si passa al fuoco di serie.
  if (!(await FilesetResolver.isSimdSupported())) return null;
  const risposta = await fetch(MODELLO_VOLTO_URL);
  if (!risposta.ok) throw new Error('modello volto: ' + risposta.status);
  const buf = await risposta.arrayBuffer();
  if ((await impronta(buf)) !== MODELLO_VOLTO_SHA256) throw new Error('modello volto: impronta diversa');
  return FaceDetector.createFromOptions(
    { wasmLoaderPath: caricatoreWasm, wasmBinaryPath: binarioWasm },
    {
      baseOptions: { modelAssetBuffer: new Uint8Array(buf), delegate: 'CPU' },
      runningMode: 'IMAGE',
      minDetectionConfidence: CONFIDENZA_MINIMA,
    },
  );
}

/** Carica il riconoscitore una volta sola; null se non si può (mai errori). */
export function preparaRiconoscitore(): Promise<FaceDetector | null> {
  if (!pronto) {
    if (falliteAlle && Date.now() - falliteAlle < ATTESA_DOPO_ERRORE_MS) return Promise.resolve(null);
    pronto = crea().catch((e) => {
      console.warn('[volto] riconoscitore non disponibile:', e);
      falliteAlle = Date.now();
      pronto = null;
      return null;
    });
  }
  return pronto;
}

/** Un pezzo della foto su un canvas a fondo bianco (le foto scontornate hanno il fondo trasparente). */
function pezzo(img: ImmagineVolto, x: number, y: number, w: number, h: number): { canvas: HTMLCanvasElement; scala: number } | null {
  const scala = Math.min(1, LATO_MASSIMO / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scala));
  canvas.height = Math.max(1, Math.round(h * scala));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height);
  return { canvas, scala: canvas.width / w };
}

/**
 * I volti della foto, in pixel della foto. Prima la foto intera; se non trova
 * niente, pezzi sempre più piccoli (volti piccoli). Si ferma al primo livello
 * che trova qualcosa o alla scadenza.
 */
export async function riconosciVolti(img: ImmagineVolto, scadenza: number): Promise<Riquadro[] | null> {
  const det = await preparaRiconoscitore();
  if (!det || Date.now() >= scadenza) return null;
  const fw = Number(img.naturalWidth || img.width) || 0;
  const fh = Number(img.naturalHeight || img.height) || 0;
  if (!fw || !fh) return null;
  for (const livello of LIVELLI) {
    const trovati: Riquadro[] = [];
    for (const t of tasselli(fw, fh, livello)) {
      if (Date.now() >= scadenza) return trovati.length ? trovati : null;
      const p = pezzo(img, t.x, t.y, t.lato, t.latoY);
      if (!p) continue;
      const { detections } = det.detect(p.canvas);
      for (const d of detections || []) {
        const b = d.boundingBox;
        if (!b) continue;
        trovati.push({
          x: t.x + b.originX / p.scala,
          y: t.y + b.originY / p.scala,
          w: b.width / p.scala,
          h: b.height / p.scala,
          punteggio: d.categories?.[0]?.score,
        });
      }
      // Ridà fiato alla pagina fra un pezzo e l'altro.
      await new Promise((r) => setTimeout(r, 0));
    }
    if (trovati.length) return trovati;
  }
  return null;
}
