// Riga «Foto» del semaforo quando la copertina ha l'immagine creata dal
// modello (24/12/2026). Sta in un file .ts perché in src/lib vitest legge solo
// quelli. Studi e testi di fantasia: il repository è pubblico.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(), functions: { invoke: vi.fn() }, storage: { from: vi.fn() } } }));

import { conImmagineAi, notaRigaFoto, slideDelModello, vociCopertinaSenzaImmagine, vociVoltiGenerati } from '@/lib/fotoCarosello';
import type { Nb2Slide } from '@/hooks/useNb2Carousel';

const slide = (index: number, role: Nb2Slide['role'], extra: Partial<Nb2Slide> = {}): Nb2Slide => ({
  index, role, title: `Titolo ${index + 1}`, body: 'Testo di prova.', number: String(index + 1), illustration: '', path: null, imageUrl: null, error: null, ...extra,
});

// Dal 24/12/2026 la copertina ha sempre un'immagine: la foto dello studio in
// tema, oppure una foto realistica creata dal modello.
describe('copertina con l\'immagine creata dal modello (24/12/2026)', () => {
  const disegnata = (index: number, role: Nb2Slide['role'], extra: Partial<Nb2Slide> = {}) =>
    slide(index, role, { path: `p/${index}.png`, imageUrl: `https://esempio.test/${index}.png`, disegno: 'layout', ...extra });
  const CON_AI = [disegnata(0, 'cover', { fotoAi: 'nuova' }), disegnata(1, 'content'), disegnata(2, 'cta')];

  it('la riga Foto dice che in copertina c\'è un\'immagine creata dall\'AI', () => {
    expect(notaRigaFoto(CON_AI, false)).toBe('un\'immagine creata dall\'AI, nessun volto trovato');
    expect(notaRigaFoto([disegnata(0, 'cover', { fotoAi: 'riusata' }), disegnata(1, 'cta', { foto: { chiave: 'galleria-1' } })], false))
      .toBe('una foto dello studio, un\'immagine creata dall\'AI, nessun volto trovato');
  });

  it('finché nessuna slide è pronta la riga non dice «solo testo»: la copertina sta ancora arrivando', () => {
    expect(notaRigaFoto([slide(0, 'cover'), slide(1, 'cta')], false)).toBe('');
    expect(notaRigaFoto([slide(0, 'cover'), slide(1, 'cta')], true)).toBe('');
    expect(notaRigaFoto([disegnata(0, 'cover'), disegnata(1, 'cta')], false)).toBe('slide solo testo, nessuna foto');
  });

  it('se in copertina c\'è la foto dello studio non è un\'immagine dell\'AI', () => {
    expect(conImmagineAi(disegnata(0, 'cover', { foto: { chiave: 'galleria-1' }, fotoAi: 'nuova' }), false)).toBe(false);
    expect(conImmagineAi(disegnata(0, 'cover', { fotoAi: 'nuova' }), false)).toBe(true);
    expect(conImmagineAi(disegnata(0, 'cover', { fotoAi: 'riusata' }), false)).toBe(true);
    expect(conImmagineAi(disegnata(0, 'cover', { fotoAi: 'senza_crediti' }), false)).toBe(false);
    expect(conImmagineAi(disegnata(1, 'content'), false)).toBe(false);
  });

  it('una slide disegnata dallo strumento non è mai «del modello», nemmeno nel brand del pilota', () => {
    expect(slideDelModello(disegnata(1, 'content'), true)).toBe(false);
    // I caroselli vecchi del pilota, senza il segno del disegno, restano immagini del modello.
    expect(slideDelModello(slide(1, 'content', { path: 'p/1.png' }), true)).toBe(true);
    expect(notaRigaFoto([disegnata(0, 'cover', { fotoAi: 'nuova' }), disegnata(1, 'cta')], true)).toBe('un\'immagine creata dall\'AI, nessun volto trovato');
  });

  it('un volto nella foto di copertina generata diventa una voce gialla, e la proposta porta alla Galleria', () => {
    const voci = vociVoltiGenerati(CON_AI, { 0: true, 1: true }, false);
    expect(voci).toHaveLength(1);
    expect(voci[0].perche).toMatch(/^Slide 1: /);
    expect(voci[0].proposta).toContain('Carica le tue foto in Galleria');
    expect(voci[0].proposta).not.toContain('Rigenera la slide');
  });

  it('crediti finiti: voce gialla che lo dice e manda alle Impostazioni', () => {
    const voci = vociCopertinaSenzaImmagine([disegnata(0, 'cover', { fotoAi: 'senza_crediti' }), disegnata(1, 'cta')]);
    expect(voci).toEqual([{
      tipo: 'foto', frase: '',
      perche: 'Copertina: è uscita senza immagine perché i crediti sono finiti.',
      proposta: 'Aggiungi crediti dalle Impostazioni, poi rifai la copertina con «Rigenera».',
    }]);
  });

  it('immagine non arrivata: voce gialla che dice di rifare la copertina', () => {
    const voci = vociCopertinaSenzaImmagine([disegnata(0, 'cover', { fotoAi: 'non_arrivata' })]);
    expect(voci).toHaveLength(1);
    expect(voci[0].perche).toContain('non è arrivata in tempo');
    expect(voci[0].proposta).toContain('«Rigenera»');
  });

  it('copertina con immagine, o con la foto dello studio: nessuna voce', () => {
    expect(vociCopertinaSenzaImmagine(CON_AI)).toEqual([]);
    expect(vociCopertinaSenzaImmagine([disegnata(0, 'cover', { foto: { chiave: 'galleria-1' }, fotoAi: 'senza_crediti' })])).toEqual([]);
    // Solo la copertina: una chiusura senza foto è normale.
    expect(vociCopertinaSenzaImmagine([disegnata(2, 'cta', { fotoAi: 'non_arrivata' })])).toEqual([]);
    expect(vociCopertinaSenzaImmagine(null as unknown as Nb2Slide[])).toEqual([]);
  });

  it('l\'anteprima mette la voce nel semaforo e legge dal server com\'è andata l\'immagine', () => {
    const anteprima = readFileSync(path.resolve(__dirname, '../../components/carousel/Nb2CarouselPreview.tsx'), 'utf8');
    expect(anteprima).toContain('...vociCopertinaSenzaImmagine(slides)');
    const hook = readFileSync(path.resolve(__dirname, '../../hooks/useNb2Carousel.ts'), 'utf8');
    expect(hook).toContain('foto_ai');
    expect(hook).toContain('fotoAi');
  });
});
