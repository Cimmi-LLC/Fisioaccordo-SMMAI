// Revisione v5 (02/12/2026), «Post e caroselli»: i casi esatti del PDF.
import { describe, expect, it } from 'vitest';
import {
  captionConFraseMedico,
  chiaveFoto,
  conDateSullImmagine,
  conGiorniGiusti,
  copertinaSenzaPromesse,
  dateDellAvviso,
  fotoCopertinaEChiusura,
  regolaAvvisoServizio,
  regolaFarmaci,
  senzaFormule,
  testoDaArchiviare,
} from '../postCaroselli.ts';
import { FRASE_MEDICO_FARMACI, formuleDaVenditore, giorniSbagliati, semaforo } from '../semaforo.ts';
import { testoCarosello } from '../../carouselText';

const DIC_2026 = new Date(2026, 11, 2);
const AVVISO = 'Lo studio resta chiuso dal 24 dicembre al 6 gennaio: come prenotare per gennaio';

describe('avviso di servizio: date sull\'immagine', () => {
  it('prende le date della richiesta', () => {
    expect(dateDellAvviso(AVVISO)).toBe('dal 24 dicembre al 6 gennaio');
    expect(dateDellAvviso("Chiusi dall'8 al 15 agosto")).toBe("dall'8 al 15 agosto");
    expect(dateDellAvviso('Studio chiuso il 2 giugno')).toBe('il 2 giugno');
    expect(dateDellAvviso('Nuovi orari del sabato')).toBe('');
  });

  it('se titolo e sottotitolo non hanno le date, il sottotitolo diventa le date', () => {
    const c = { slides: [{ numero: 1, hook: 'Lo studio chiude per le feste', sottotitolo: 'Come prenotare per gennaio' }] };
    const fuori = conDateSullImmagine(c, AVVISO);
    expect(fuori.slides[0].sottotitolo).toBe('Dal 24 dicembre al 6 gennaio');
    expect(c.slides[0].sottotitolo).toBe('Come prenotare per gennaio');
  });

  it('se le date ci sono già non cambia niente', () => {
    const c = { slides: [{ numero: 1, hook: 'Chiusi dal 24 dicembre al 6 gennaio', sottotitolo: 'Come prenotare' }] };
    expect(conDateSullImmagine(c, AVVISO)).toBe(c);
  });

  it('il giorno della settimana sbagliato si corregge col calendario', () => {
    const frase = 'Ci rivediamo a partire da martedì 7 gennaio';
    expect(giorniSbagliati(frase, DIC_2026)).toHaveLength(1);
    expect(conGiorniGiusti(frase, DIC_2026)).toBe('Ci rivediamo a partire da giovedì 7 gennaio');
    expect(conGiorniGiusti('Riapriamo giovedì 7 gennaio', DIC_2026)).toBe('Riapriamo giovedì 7 gennaio');
  });

  it('la data di riapertura che la richiesta non dà è segnata', () => {
    const righe = semaforo('Ci rivediamo a partire da giovedì 7 gennaio.', { sanitario: true, fonti: '', richiesta: AVVISO, oggi: DIC_2026 });
    const fatti = righe.find((r) => r.id === 'fatti')!;
    expect(fatti.verde).toBe(false);
    expect(fatti.voci.some((v) => v.frase.includes('7 gennaio'))).toBe(true);
  });

  it('il fatto della prima visita non vale per ogni appuntamento', () => {
    const righe = semaforo('Il tuo appuntamento, che durerà circa 45 minuti, si prenota al telefono.', {
      sanitario: true, fonti: 'Prima visita: 60 minuti', richiesta: AVVISO, oggi: DIC_2026,
    });
    expect(righe.find((r) => r.id === 'fatti')!.verde).toBe(false);
  });

  it('il prompt dell\'avviso chiede date sull\'immagine, calendario e niente date inventate', () => {
    const r = regolaAvvisoServizio(DIC_2026);
    expect(r).toMatch(/SULL'IMMAGINE/);
    expect(r).toMatch(/Nessuna data che la richiesta non dà/);
    expect(r).toMatch(/giovedì 7 gennaio 2027/);
    expect(r).toMatch(/prima visita non è la durata di ogni appuntamento/);
    expect(regolaAvvisoServizio()).not.toMatch(/Calendario/);
  });
});

describe('copertina senza promesse', () => {
  const copia = {
    titolo_carosello: 'Dolore al collo: cosa guardiamo alla prima visita',
    hook_principale: 'Risolvi il dolore al collo o lo nascondi?',
    slides: [{ numero: 1, hook: 'Risolvi il dolore al collo o lo nascondi?', sottotitolo: 'Cosa guardiamo' }, { numero: 2, titolo: 'Seconda' }],
    brief: { copertine_alternative: ['Elimina il dolore al collo per sempre', 'Collo rigido al mattino: da dove partire'] },
  };

  it('«Risolvi il dolore al collo o lo nascondi?» non esce mai', () => {
    const { copia: fuori, tolta } = copertinaSenzaPromesse(copia, true);
    expect(tolta).toBe('Risolvi il dolore al collo o lo nascondi?');
    expect(fuori.slides[0].hook).toBe('Collo rigido al mattino: da dove partire');
    expect(fuori.hook_principale).toBe('Collo rigido al mattino: da dove partire');
    expect(fuori.slides[1]).toBe(copia.slides[1]);
  });

  it('senza alternative pulite usa il titolo del carosello', () => {
    const { copia: fuori } = copertinaSenzaPromesse({ ...copia, brief: {} }, true);
    expect(fuori.slides[0].hook).toBe('Dolore al collo: cosa guardiamo alla prima visita');
  });

  it('una copertina pulita resta', () => {
    const pulita = { ...copia, slides: [{ numero: 1, hook: 'Stretching o rinforzo: cosa serve al tuo collo?' }] };
    expect(copertinaSenzaPromesse(pulita, true).tolta).toBeNull();
  });
});

describe('formule da venditore', () => {
  it('«Il segreto è il movimento graduato» e «recupero vero» escono', () => {
    const t = senzaFormule('Il segreto è il movimento graduato. Serve un recupero vero, passo dopo passo.');
    expect(t).toBe('Il punto è il movimento graduato. Serve un recupero, passo dopo passo.');
    expect(formuleDaVenditore(t)).toHaveLength(0);
  });
});

describe('farmaci e presidi', () => {
  it('il tema «farmaci o valutazione» porta la regola e la frase fissa', () => {
    const r = regolaFarmaci('Dolore acuto al collo: farmaci o valutazione fisioterapica?');
    expect(r).toMatch(/Mai mettere a confronto farmaco e fisioterapia/);
    expect(r).toContain(FRASE_MEDICO_FARMACI);
    expect(regolaFarmaci('Stretching o rinforzo per il collo')).toBe('');
  });

  it('la caption riceve la frase fissa prima della chiusura', () => {
    const caption = 'Prendi la pillola per non sentire male? Parliamone.\n\nScrivici in DM.';
    const fuori = captionConFraseMedico(caption, caption);
    expect(fuori).toBe(`Prendi la pillola per non sentire male? Parliamone.\n\n${FRASE_MEDICO_FARMACI}\n\nScrivici in DM.`);
    expect(captionConFraseMedico(fuori, fuori)).toBe(fuori);
    expect(captionConFraseMedico('Muoviti piano.', 'Muoviti piano.')).toBe('Muoviti piano.');
  });
});

describe('foto di copertina che non si ripete', () => {
  const a = { path: 'brand/a.jpg' };
  const b = { path: 'brand/b.jpg' };
  const c = { url: 'https://esempio.test/c.jpg' };

  it('non riusa le copertine degli ultimi due contenuti', () => {
    expect(fotoCopertinaEChiusura([a, b, c], ['brand/a.jpg', 'brand/b.jpg']).copertina).toBe(c);
    expect(fotoCopertinaEChiusura([a, b, c], ['brand/a.jpg']).copertina).toBe(b);
    // La terza copertina indietro non conta più.
    expect(fotoCopertinaEChiusura([a, b], ['brand/x.jpg', 'brand/y.jpg', 'brand/a.jpg']).copertina).toBe(a);
  });

  it('con una sola foto in tema la copertina va senza foto', () => {
    expect(fotoCopertinaEChiusura([a], [])).toEqual({ copertina: null, chiusura: null });
  });

  it('se sono già state usate tutte, copertina senza foto; la chiusura è un\'altra foto', () => {
    const r = fotoCopertinaEChiusura([a, b], ['brand/a.jpg', 'brand/b.jpg']);
    expect(r.copertina).toBeNull();
    expect(r.chiusura).toBe(a);
    const s = fotoCopertinaEChiusura([a, b, c], []);
    expect(s.chiusura).not.toBe(s.copertina);
  });

  it('chiave della foto', () => {
    expect(chiaveFoto(a)).toBe('brand/a.jpg');
    expect(chiaveFoto(c)).toBe('https://esempio.test/c.jpg');
    expect(chiaveFoto(null)).toBeNull();
  });
});

describe('testo salvato in Archivio dal server', () => {
  it('è lo stesso della pagina', () => {
    const c = {
      titolo_carosello: 'Collo rigido al mattino',
      slides: [
        { numero: 1, hook: 'Collo rigido al mattino: da dove partire', sottotitolo: 'Tre cose da sapere' },
        { numero: 2, titolo: 'Il cuscino', testo: 'Non è sempre lui il problema.' },
        { numero: 3, testo_cta: 'Scrivici COLLO', bottone_cta: 'Scrivici' },
      ],
      caption_instagram: 'Il collo rigido al mattino è comune.\n\n#collo',
      hashtag_suggeriti: ['collo', '#fisioterapia'],
    };
    expect(testoDaArchiviare(c)).toBe(testoCarosello(c as never));
    expect(testoDaArchiviare(c)).toContain('Slide 2\nIl cuscino\nNon è sempre lui il problema.');
  });
});
