import { describe, expect, it } from 'vitest';
import type { CarouselData } from '@/types/carousel';
import { caroselloDaTesto, conTempoMassimo, daRiprendere, numSlideCarosello, righeSlide, testoCarosello } from '../carouselText';

const carosello: CarouselData = {
  titolo_carosello: 'Mal di schiena da scrivania',
  hook_principale: 'Stai seduto 8 ore?',
  slides: [
    { numero: 1, tipo: 'cover', hook: 'Stai seduto 8 ore?', titolo: 'Stai seduto 8 ore?', testo: '' },
    { numero: 2, tipo: 'content', titolo: 'Alzati ogni 30 minuti', testo: 'Due minuti in piedi bastano.' },
    { numero: 3, tipo: 'cta', titolo: 'Ti aiutiamo noi', testo: '', testo_cta: 'Prenota la valutazione', bottone_cta: 'Prenota' },
  ],
  cta_finale: '',
  caption_instagram: 'La schiena ringrazia.\n\n#schiena',
  hashtag_suggeriti: ['schiena', 'postura'],
};

describe('righeSlide', () => {
  it('toglie i campi vuoti e quelli ripetuti', () => {
    expect(righeSlide(carosello.slides[0])).toEqual(['Stai seduto 8 ore?']);
    expect(righeSlide(carosello.slides[2])).toEqual(['Ti aiutiamo noi', 'Prenota la valutazione', 'Prenota']);
  });
});

describe('testoCarosello', () => {
  it('mette titolo, slide numerate e caption con un solo blocco di hashtag', () => {
    expect(testoCarosello(carosello)).toBe(
      'Mal di schiena da scrivania\n\n' +
      'Slide 1\nStai seduto 8 ore?\n\n' +
      'Slide 2\nAlzati ogni 30 minuti\nDue minuti in piedi bastano.\n\n' +
      'Slide 3\nTi aiutiamo noi\nPrenota la valutazione\nPrenota\n\n' +
      'Didascalia\nLa schiena ringrazia.\n\n#schiena #postura',
    );
  });

  it('funziona anche col post singolo senza caption', () => {
    const singolo: CarouselData = { ...carosello, slides: [carosello.slides[1]], caption_instagram: '', hashtag_suggeriti: [] };
    expect(testoCarosello(singolo)).toBe('Mal di schiena da scrivania\n\nSlide 2\nAlzati ogni 30 minuti\nDue minuti in piedi bastano.');
  });
});

describe('caroselloDaTesto', () => {
  it('ricostruisce slide, ruoli, pulsante e caption dal testo salvato', () => {
    const c = caroselloDaTesto(testoCarosello(carosello), 'riserva')!;
    expect(c.titolo_carosello).toBe('Mal di schiena da scrivania');
    expect(c.slides.map((s) => s.tipo)).toEqual(['cover', 'content', 'cta']);
    expect(c.slides[0].hook).toBe('Stai seduto 8 ore?');
    expect(c.slides[1]).toMatchObject({ titolo: 'Alzati ogni 30 minuti', testo: 'Due minuti in piedi bastano.' });
    expect(c.slides[2]).toMatchObject({ titolo: 'Ti aiutiamo noi', testo_cta: 'Prenota la valutazione', bottone_cta: 'Prenota' });
    expect(c.caption_instagram).toBe('La schiena ringrazia.');
    expect(c.hashtag_suggeriti).toEqual(['#schiena', '#postura']);
  });

  it('un testo libero, senza «Slide N», non diventa un carosello', () => {
    expect(caroselloDaTesto('Solo una caption qualunque', 'x')).toBeNull();
  });

  it('una sola slide resta una copertina', () => {
    const c = caroselloDaTesto('Titolo\n\nSlide 1\nUn titolo\nUna riga', 'x')!;
    expect(c.slides).toHaveLength(1);
    expect(c.slides[0]).toMatchObject({ tipo: 'cover', hook: 'Un titolo', sottotitolo: 'Una riga' });
  });
});

describe('numSlideCarosello', () => {
  it('tornando al carosello da «Post singolo» rimette 5', () => {
    expect(numSlideCarosello('1')).toBe('5');
    expect(numSlideCarosello('7')).toBe('7');
    expect(numSlideCarosello(undefined)).toBe('5');
  });
});

describe('conTempoMassimo', () => {
  it('risolve se arriva in tempo, altrimenti errore col messaggio', async () => {
    await expect(conTempoMassimo(Promise.resolve(3), 50, 'tardi')).resolves.toBe(3);
    await expect(conTempoMassimo(new Promise(() => {}), 10, 'Troppo lento')).rejects.toThrow('Troppo lento');
  });
});

describe('daRiprendere', () => {
  const ora = Date.parse('2026-12-01T10:00:00Z');
  it('slide mancanti a produzione chiusa: sì', () => {
    expect(daRiprendere({ status: 'partial', ok_count: 3, total: 5 }, ora)).toBe(true);
    expect(daRiprendere({ status: 'failed', ok_count: 0, total: 5 }, ora)).toBe(true);
  });
  it('tutte pronte: no', () => {
    expect(daRiprendere({ status: 'ready', ok_count: 5, total: 5 }, ora)).toBe(false);
  });
  it('in produzione: solo se ferma da più di 3 minuti', () => {
    expect(daRiprendere({ status: 'producing', ok_count: 1, total: 5, updated_at: '2026-12-01T09:59:00Z' }, ora)).toBe(false);
    expect(daRiprendere({ status: 'producing', ok_count: 1, total: 5, updated_at: '2026-12-01T09:50:00Z' }, ora)).toBe(true);
  });
});
