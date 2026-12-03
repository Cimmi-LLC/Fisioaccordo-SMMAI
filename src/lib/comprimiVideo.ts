// Compressione del video nel browser, prima di caricarlo per l'Analisi post
// (note revisione v5, 02/12/2026: il reel da 35 MB uscito dal telefono veniva
// rifiutato con «Max 20 MB», entrava solo la copia già compressa da 4,2 MB).
//
// Senza librerie: il video gira in un elemento nascosto, ogni fotogramma si
// ridisegna su un canvas a 720p e MediaRecorder registra canvas + audio a un
// bitrate scelto per stare sotto il limite. Va alla velocità del video (un
// reel da 60 secondi si comprime in circa 60 secondi).

import { MAX_VIDEO_BYTES, formatiRegistrazione, sceltaCompressione, scegliFormatoRegistrazione } from './analisiPost';

export interface InfoVideo {
  durata: number;
  larghezza: number;
  altezza: number;
}

export class ErroreVideo extends Error {
  constructor(public titolo: string, messaggio: string) {
    super(messaggio);
    this.name = 'ErroreVideo';
  }
}

function caricaElemento(file: File): Promise<{ video: HTMLVideoElement; url: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.playsInline = true;
    video.src = url;
    const fine = () => { video.onloadedmetadata = null; video.onerror = null; };
    const timer = window.setTimeout(() => {
      fine();
      URL.revokeObjectURL(url);
      reject(new ErroreVideo('Video non leggibile', 'Il browser non riesce ad aprire questo file. Esportalo di nuovo in MP4 dal telefono e riprova.'));
    }, 15000);
    video.onloadedmetadata = () => { window.clearTimeout(timer); fine(); resolve({ video, url }); };
    video.onerror = () => {
      window.clearTimeout(timer);
      fine();
      URL.revokeObjectURL(url);
      reject(new ErroreVideo('Video non leggibile', 'Questo file non sembra un video che riesco ad aprire: forse è rovinato o in un formato che il browser non conosce. Esportalo di nuovo in MP4 dal telefono e riprova.'));
    };
  });
}

/** Durata e misura del video; errore in italiano se il file non si apre. */
export async function ispezionaVideo(file: File): Promise<InfoVideo> {
  const { video, url } = await caricaElemento(file);
  const info = { durata: video.duration, larghezza: video.videoWidth, altezza: video.videoHeight };
  video.removeAttribute('src');
  video.load();
  URL.revokeObjectURL(url);
  return info;
}

/** Il browser ha quello che serve per comprimere? */
export function puoComprimere(): boolean {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return false;
  const canvas = document.createElement('canvas') as HTMLCanvasElement & { captureStream?: unknown };
  if (typeof canvas.captureStream !== 'function') return false;
  return scegliFormatoRegistrazione((m) => MediaRecorder.isTypeSupported(m)) !== null;
}

/** Errore del codificatore del browser: si riprova con il formato dopo. */
class ErroreCodificatore extends Error {}

/**
 * Comprime il video sotto il limite. `avanzamento` riceve da 0 a 1.
 * Errore in italiano se il browser non può o se il risultato resta grande.
 * Se il codificatore di un formato non parte (Chrome: «Encoder initialization
 * failed» su MP4) si riprova con il successivo. Se la scheda va in secondo
 * piano la registrazione si mette in pausa e riprende al ritorno, così non
 * restano fotogrammi fermi nel video.
 */
export async function comprimiVideo(file: File, avanzamento: (quota: number) => void = () => {}): Promise<File> {
  if (!puoComprimere()) {
    throw new ErroreVideo(
      'Questo browser non sa comprimere il video',
      'Il file supera 20 MB e questo browser non può ridurlo. Prova da Chrome o Safari aggiornati, oppure esporta il reel dal telefono in qualità più bassa (720p).',
    );
  }
  const formati = formatiRegistrazione((m) => MediaRecorder.isTypeSupported(m));
  const { video, url } = await caricaElemento(file);
  const scelta = sceltaCompressione(video.duration, video.videoWidth, video.videoHeight);
  if ('errore' in scelta) {
    URL.revokeObjectURL(url);
    throw new ErroreVideo(video.videoWidth ? 'Video troppo lungo' : 'Serve il video, non solo l\'audio', scelta.errore);
  }

  const canvas = document.createElement('canvas');
  canvas.width = scelta.larghezza;
  canvas.height = scelta.altezza;
  const ctx2d = canvas.getContext('2d');
  if (!ctx2d) {
    URL.revokeObjectURL(url);
    throw new ErroreVideo('Questo browser non sa comprimere il video', 'Il file supera 20 MB e questo browser non può ridurlo. Esporta il reel dal telefono in qualità più bassa (720p) e riprova.');
  }
  const flusso = (canvas as HTMLCanvasElement & { captureStream: (fps?: number) => MediaStream }).captureStream(30);

  // Audio dal video senza farlo sentire: passa dal grafo audio e non va alle casse.
  let audioCtx: AudioContext | null = null;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) {
      audioCtx = new AC();
      // Un contesto audio fermo blocca anche il video: si avvia esplicitamente
      // (il clic su «Analizza video» dà il permesso).
      if (audioCtx.state === 'suspended') await audioCtx.resume().catch(() => {});
      const sorgente = audioCtx.createMediaElementSource(video);
      const destinazione = audioCtx.createMediaStreamDestination();
      sorgente.connect(destinazione);
      for (const traccia of destinazione.stream.getAudioTracks()) flusso.addTrack(traccia);
    }
  } catch {
    // Senza audio l'analisi del parlato perde valore: meglio dirlo che caricare un video muto.
    audioCtx?.close().catch(() => {});
    URL.revokeObjectURL(url);
    throw new ErroreVideo('Questo browser non sa comprimere il video', 'Non riesco a tenere l\'audio mentre comprimo. Prova da Chrome o Safari aggiornati, oppure esporta il reel dal telefono in qualità più bassa (720p).');
  }

  const chiudi = () => {
    audioCtx?.close().catch(() => {});
    URL.revokeObjectURL(url);
  };

  try {
    for (const formato of formati) {
      try {
        const blob = await registra(video, canvas, ctx2d, flusso, formato.mime, scelta, avanzamento);
        avanzamento(1);
        if (!blob.size) {
          throw new ErroreVideo('Compressione non riuscita', 'Il video compresso è vuoto. Riprova tenendo aperta questa scheda mentre comprimo.');
        }
        if (blob.size > MAX_VIDEO_BYTES) {
          throw new ErroreVideo('Video ancora troppo grande', `Anche compresso il video pesa ${(blob.size / 1024 / 1024).toFixed(1)} MB, oltre i 20 MB. Taglia il reel o esportalo dal telefono in 720p e riprova.`);
        }
        const base = file.name.replace(/\.[^.]+$/, '') || 'reel';
        return new File([blob], `${base}-compresso.${formato.estensione}`, { type: formato.tipoFile });
      } catch (e) {
        if (e instanceof ErroreCodificatore) continue;
        throw e;
      }
    }
    throw new ErroreVideo('Questo browser non sa comprimere il video', 'Il codificatore video del browser non parte. Prova da Chrome o Safari aggiornati, oppure esporta il reel dal telefono in qualità più bassa (720p).');
  } finally {
    chiudi();
  }
}

/** Una registrazione dall'inizio alla fine del video in un formato. */
async function registra(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  ctx2d: CanvasRenderingContext2D,
  flusso: MediaStream,
  mime: string,
  scelta: { videoBitsPerSecond: number; audioBitsPerSecond: number },
  avanzamento: (quota: number) => void,
): Promise<Blob> {
  const pezzi: Blob[] = [];
  const registratore = new MediaRecorder(flusso, {
    mimeType: mime,
    videoBitsPerSecond: scelta.videoBitsPerSecond,
    audioBitsPerSecond: scelta.audioBitsPerSecond,
  });
  registratore.ondataavailable = (e) => { if (e.data && e.data.size) pezzi.push(e.data); };

  type ConFotogrammi = HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
  const v = video as ConFotogrammi;
  let attivo = true;
  let ricevutiDati = false;
  const disegna = () => {
    if (!attivo) return;
    ctx2d.drawImage(video, 0, 0, canvas.width, canvas.height);
    avanzamento(Math.min(0.99, video.currentTime / video.duration));
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(disegna);
    else requestAnimationFrame(disegna);
  };

  // Scheda in secondo piano: il browser smette di dare i fotogrammi, quindi
  // video e registrazione si fermano insieme e ripartono al ritorno.
  const cambioScheda = () => {
    if (!attivo) return;
    if (document.hidden) {
      video.pause();
      if (registratore.state === 'recording') registratore.pause();
    } else {
      if (registratore.state === 'paused') registratore.resume();
      video.play().catch(() => {});
    }
  };
  document.addEventListener('visibilitychange', cambioScheda);

  let guardia = 0;
  const fine = () => {
    attivo = false;
    window.clearInterval(guardia);
    document.removeEventListener('visibilitychange', cambioScheda);
  };

  const fermato = new Promise<void>((resolve) => { registratore.onstop = () => resolve(); });
  try {
    video.pause();
    video.currentTime = 0;
    // Torna all'inizio; se l'evento non arriva (già all'inizio) si va avanti dopo 3 secondi.
    await new Promise<void>((r) => {
      if (video.readyState >= 2 && video.currentTime === 0) return r();
      const t = window.setTimeout(r, 3000);
      video.onseeked = () => { window.clearTimeout(t); r(); };
    });
    ctx2d.drawImage(video, 0, 0, canvas.width, canvas.height);
    await new Promise<void>((resolve, reject) => {
      registratore.ondataavailable = (e) => { if (e.data && e.data.size) { pezzi.push(e.data); ricevutiDati = true; } };
      registratore.onerror = (ev) => {
        const nome = (ev as unknown as { error?: DOMException }).error?.name || '';
        // Il codificatore non parte (succede subito, prima di ogni dato): si prova il formato dopo.
        if (!ricevutiDati || /Encoding|NotSupported/i.test(nome)) reject(new ErroreCodificatore(nome));
        else reject(new ErroreVideo('Compressione non riuscita', 'Qualcosa si è fermato mentre comprimevo. Riprova tenendo aperta questa scheda.'));
      };
      // Se il video non va avanti per 15 secondi con la scheda aperta ci si
      // ferma con un messaggio invece di restare appesi.
      let ultimo = -1;
      let fermo = 0;
      guardia = window.setInterval(() => {
        if (document.hidden) return;
        if (video.currentTime > ultimo + 0.01) { ultimo = video.currentTime; fermo = 0; return; }
        fermo += 1;
        if (fermo >= 15) reject(new ErroreVideo('Compressione ferma', 'La compressione si è fermata: tieni questa scheda aperta e in primo piano, poi premi di nuovo «Analizza video».'));
      }, 1000);
      video.onended = () => resolve();
      video.onerror = () => reject(new ErroreVideo('Compressione non riuscita', 'Il video si è interrotto mentre lo comprimevo. Esportalo di nuovo dal telefono e riprova.'));
      registratore.start(1000);
      video.play().then(() => { disegna(); if (document.hidden) cambioScheda(); }).catch(() => reject(new ErroreVideo(
        'Compressione non riuscita',
        'Il browser ha bloccato la riproduzione del video per comprimerlo. Premi di nuovo «Analizza video» e tieni aperta questa scheda.',
      )));
    });
  } catch (e) {
    fine();
    video.pause();
    if (registratore.state !== 'inactive') registratore.stop();
    throw e;
  }
  fine();
  registratore.stop();
  await fermato;
  const tipo = mime.split(';')[0];
  return new Blob(pezzi, { type: tipo });
}
