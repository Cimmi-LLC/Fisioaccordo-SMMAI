import { describe, expect, it } from 'vitest';
import {
  ETICHETTE, MAX_VIDEO_BYTES, OBIETTIVO_COMPRESSO_BYTES, VOCI_PUNTEGGIO, controllaFile, cosaMigliorare, inItaliano,
  formatiRegistrazione, linkScriptDaAnalisi, messaggioErroreAnalisi, sceltaCompressione, scegliFormatoRegistrazione, spiegazionePunteggio,
  tipoDelFile,
} from '../analisiPost';

describe('inItaliano: niente gergo inglese nel risultato (v5)', () => {
  it('traduce le parole viste nella v5', () => {
    expect(inItaliano('Hook visivo forte')).toBe('Gancio visivo forte');
    expect(inItaliano('Takeaway: usa un trigger di curiosità')).toBe('Consiglio: usa un richiamo di curiosità');
    expect(inItaliano('una call to action diretta')).toBe("una chiamata all'azione diretta");
    expect(inItaliano("l'hook dura 2 secondi")).toBe('il gancio dura 2 secondi');
    expect(inItaliano('visual stopper nei primi secondi')).toBe('gancio visivo nei primi secondi');
    expect(inItaliano('testo on-screen')).toBe('testo a schermo');
  });
  it('aggettivi e articoli restano giusti (stesso genere, plurale visto dalle parole intorno)', () => {
    // Nel controllo a schermo del 02/12 usciva «La voce fuori campo è calmo».
    expect(inItaliano('Il voiceover è calmo')).toBe('Il parlato fuori campo è calmo');
    expect(inItaliano('Voiceover calmo, musica bassa.')).toBe('Parlato fuori campo calmo, musica bassa.');
    expect(inItaliano('i trigger emotivi')).toBe('i richiami emotivi');
    expect(inItaliano('trigger emotivi forti')).toBe('richiami emotivi forti');
    expect(inItaliano('un trigger emotivo')).toBe('un richiamo emotivo');
    expect(inItaliano('gli hook visivi')).toBe('i ganci visivi');
    expect(inItaliano('3 hook diversi')).toBe('3 ganci diversi');
    expect(inItaliano("Lo storytelling dell'hook")).toBe('Il racconto del gancio');
    expect(inItaliano('nell’engagement')).toBe('nel coinvolgimento');
    expect(inItaliano('le caption lunghe')).toBe('le didascalie lunghe');
    expect(inItaliano('il b-roll del macchinario')).toBe('il materiale di copertura del macchinario');
    expect(inItaliano('gli overlay')).toBe('i testi sovrapposti');
  });
  it('tiene il plurale e la maiuscola', () => {
    // In italiano la maiuscola va solo a inizio frase (03/12: «Il Materiale di copertura»).
    expect(inItaliano('Hooks e Triggers')).toBe('Ganci e richiami');
    expect(inItaliano('Il B-roll è curato. B-roll lento.')).toBe('Il materiale di copertura è curato. Materiale di copertura lento.');
    expect(inItaliano('due voice-overs')).toBe('due parlati fuori campo');
  });
  it('lascia stare CTA e hashtag, e le parole italiane che contengono le inglesi', () => {
    expect(inItaliano('CTA chiara, tre hashtag')).toBe('CTA chiara, tre hashtag');
    expect(inItaliano('uncino')).toBe('uncino');
    expect(inItaliano(null)).toBe('');
  });
  it('le etichette a schermo sono in italiano', () => {
    const tutte = Object.values(ETICHETTE).join(' ');
    expect(tutte).not.toMatch(/\b(hook|takeaway|trigger|voiceover|pattern)\b/i);
  });
});

describe('spiegazionePunteggio: il numero è la somma delle voci', () => {
  const voci = [
    { chiave: 'gancio', punti: 22, motivo: 'Domanda diretta nei primi 2 secondi.' },
    { chiave: 'chiarezza', punti: 18, motivo: 'Si capisce subito.' },
    { chiave: 'ritmo', punti: 14, motivo: 'Tre secondi fermi a metà.' },
    { chiave: 'testi_audio', punti: 15, motivo: 'Sottotitoli sempre.' },
    { chiave: 'chiusura', punti: 6, motivo: 'Due inviti insieme.' },
    { chiave: 'credibilita', punti: 10, motivo: 'Esempio concreto.' },
  ];
  it('i massimi fanno 100', () => {
    expect(VOCI_PUNTEGGIO.reduce((s, v) => s + v.max, 0)).toBe(100);
  });
  it('ricalcola il totale e dice cosa ha tolto punti, dal più grande', () => {
    const s = spiegazionePunteggio({ score: 99, punteggio_voci: voci })!;
    expect(s.totale).toBe(85);
    expect(s.voci).toHaveLength(6);
    expect(s.tolti.map((v) => v.voce)).toEqual(['Ritmo e montaggio', 'Chiusura', 'Gancio', 'Chiarezza del messaggio']);
    expect(s.voci[0].misura).toMatch(/primi 3 secondi/);
  });
  it('taglia i punti oltre il massimo e accetta il nome della voce al posto della chiave', () => {
    const s = spiegazionePunteggio({ punteggio_voci: [{ voce: 'Gancio', punti: 40, motivo: 'Hook ottimo' }, { voce: 'Chiusura', punti: '7' }] })!;
    expect(s.voci.map((v) => [v.voce, v.punti])).toEqual([['Gancio', 25], ['Chiusura', 7]]);
    expect(s.voci[0].motivo).toBe('Gancio ottimo');
    expect(s.totale).toBe(32);
  });
  it('null per le analisi salvate prima (senza voci)', () => {
    expect(spiegazionePunteggio({ score: 85 })).toBeNull();
    expect(spiegazionePunteggio(null)).toBeNull();
    expect(spiegazionePunteggio({ punteggio_voci: [{ voce: 'Altro', punti: 5 }] })).toBeNull();
  });
});

describe('cosaMigliorare', () => {
  it('da 2 a 3 voci, in italiano, senza vuote', () => {
    expect(cosaMigliorare({ cosa_migliorare: ['Accorcia l\'hook a 2 secondi', '', 'Una sola CTA', 'Quarta', 'Quinta'] }))
      .toEqual(['Accorcia il gancio a 2 secondi', 'Una sola CTA', 'Quarta']);
    expect(cosaMigliorare({})).toEqual([]);
  });
});

describe('linkScriptDaAnalisi: dal risultato a un nuovo script', () => {
  it('porta argomento e struttura nella pagina Reel, senza generare da solo', () => {
    const link = linkScriptDaAnalisi({
      argomento: 'tre esercizi per il collo rigido al mattino.',
      patterns: { structure: ['**Gancio:** domanda sul risveglio', 'Problema: collo bloccato', 'Esercizi: tre movimenti', 'Chiusura: commenta COLLO'] },
    });
    expect(link.startsWith('/reel?')).toBe(true);
    const p = new URLSearchParams(link.split('?')[1]);
    expect(p.get('auto')).toBeNull();
    expect(p.get('topic')).toBe('tre esercizi per il collo rigido al mattino, con la stessa struttura: Gancio → Problema → Esercizi → Chiusura');
  });
  it('senza argomento né struttura apre la pagina vuota', () => {
    expect(linkScriptDaAnalisi({})).toBe('/reel');
  });
  it('argomento lunghissimo tagliato a 300 caratteri', () => {
    const p = new URLSearchParams(linkScriptDaAnalisi({ argomento: 'parola '.repeat(80) }).split('?')[1]);
    expect(p.get('topic')!.length).toBeLessThanOrEqual(300);
  });
});

describe('sceltaCompressione: bitrate e misura sotto il limite', () => {
  it('reel verticale da 60 s: 720x1280 e bitrate pieno', () => {
    const s = sceltaCompressione(60, 1080, 1920);
    expect(s).toMatchObject({ larghezza: 720, altezza: 1280, audioBitsPerSecond: 96_000 });
    expect((s as any).videoBitsPerSecond).toBe(2_043_095);
  });
  it('il file stimato sta sotto l\'obiettivo e sotto il limite', () => {
    for (const durata of [15, 30, 60, 90, 180, 300]) {
      const s = sceltaCompressione(durata, 1080, 1920);
      if ('errore' in s) throw new Error(s.errore);
      const stimati = ((s.videoBitsPerSecond + s.audioBitsPerSecond) * durata) / 8;
      expect(stimati).toBeLessThan(OBIETTIVO_COMPRESSO_BYTES);
      expect(stimati).toBeLessThan(MAX_VIDEO_BYTES);
    }
  });
  it('un 35 MB da 45 s (il caso della v5) si comprime', () => {
    const s = sceltaCompressione(45, 1080, 1920);
    expect('errore' in s).toBe(false);
  });
  it('non ingrandisce i video piccoli e tiene le misure pari', () => {
    expect(sceltaCompressione(30, 541, 961)).toMatchObject({ larghezza: 542, altezza: 962 });
  });
  it('video troppo lungo, durata illeggibile, solo audio: errore in italiano', () => {
    expect(sceltaCompressione(60 * 20, 1080, 1920)).toMatchObject({ errore: expect.stringMatching(/troppo lungo.*minuti/) });
    expect(sceltaCompressione(NaN, 1080, 1920)).toMatchObject({ errore: expect.stringMatching(/quanto dura/) });
    expect(sceltaCompressione(30, 0, 0)).toMatchObject({ errore: expect.stringMatching(/solo audio/) });
  });
});

describe('formati di registrazione', () => {
  it('WebM prima (Chrome), MP4 per Safari, niente se il browser non registra', () => {
    expect(scegliFormatoRegistrazione(() => true)).toMatchObject({ mime: 'video/webm;codecs=vp9,opus', tipoFile: 'video/webm', estensione: 'webm' });
    expect(scegliFormatoRegistrazione((m) => m.startsWith('video/mp4'))).toMatchObject({ tipoFile: 'video/mp4', estensione: 'mp4' });
    expect(scegliFormatoRegistrazione((m) => m === 'video/webm;codecs=vp8,opus')).toMatchObject({ mime: 'video/webm;codecs=vp8,opus' });
    expect(scegliFormatoRegistrazione(() => false)).toBeNull();
    expect(scegliFormatoRegistrazione(() => { throw new Error('x'); })).toBeNull();
  });
  it('elenco completo per riprovare col formato dopo se il codificatore non parte', () => {
    const tutti = formatiRegistrazione(() => true).map((f) => f.mime);
    expect(tutti[0]).toBe('video/webm;codecs=vp9,opus');
    expect(tutti).toContain('video/mp4;codecs=avc1,mp4a.40.2');
    expect(formatiRegistrazione((m) => m.includes('vp8') || m === 'video/mp4').map((f) => f.mime)).toEqual(['video/webm;codecs=vp8,opus', 'video/mp4']);
  });
});

describe('controllaFile: prima di caricare', () => {
  it('il reel da 35 MB del telefono entra, da comprimere', () => {
    expect(controllaFile('reel.mp4', 'video/mp4', 35 * 1024 * 1024)).toEqual({ ok: true, daComprimere: true });
    expect(controllaFile('reel.mp4', 'video/mp4', 4.2 * 1024 * 1024)).toEqual({ ok: true, daComprimere: false });
  });
  it('il file solo audio ha un messaggio chiaro', () => {
    const e = controllaFile('voce.m4a', 'audio/mp4', 2_000_000);
    expect(e).toMatchObject({ ok: false, titolo: expect.stringMatching(/video/), messaggio: expect.stringMatching(/solo audio/) });
    expect(controllaFile('voce.mp3', '', 2_000_000)).toMatchObject({ ok: false, messaggio: expect.stringMatching(/solo audio/) });
  });
  it('altri formati e file vuoti', () => {
    expect(controllaFile('finto.txt', 'text/plain', 100)).toMatchObject({ ok: false, titolo: 'Formato non valido' });
    expect(controllaFile('vuoto.mp4', 'video/mp4', 0)).toMatchObject({ ok: false, titolo: 'File vuoto' });
  });
  it('tipo dall\'estensione quando il browser non lo dà, senza parametri', () => {
    expect(tipoDelFile('IMG_1234.MOV', '')).toBe('video/quicktime');
    expect(tipoDelFile('x.webm', 'video/webm;codecs=vp9,opus')).toBe('video/webm');
  });
});

describe('messaggioErroreAnalisi: mai il messaggio tecnico', () => {
  it('usa la frase del server con cosa fare', () => {
    expect(messaggioErroreAnalisi({ error: 'Non riesco a leggere questo video.', cosa_fare: 'Esportalo di nuovo in MP4.' }, 422))
      .toBe('Non riesco a leggere questo video. Esportalo di nuovo in MP4.');
  });
  it('scarta i messaggi tecnici e usa lo stato', () => {
    expect(messaggioErroreAnalisi({ error: 'Gemini API error: 400' }, 500)).not.toMatch(/Gemini|API|error/);
    expect(messaggioErroreAnalisi({ error: 'Edge Function returned a non-2xx status code' }, 429)).toMatch(/Aspetta un minuto/);
    expect(messaggioErroreAnalisi(null, 401)).toMatch(/sessione è scaduta/);
    expect(messaggioErroreAnalisi(null, null)).toMatch(/Riprova/);
  });
});
