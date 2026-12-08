// Revisione v7 (08/12/2026), semaforo dei caroselli, riga «Foto»: era sempre
// «a posto», anche con le persone generate. Ora dice cosa c'è nelle slide
// (solo testo, foto dello studio, immagini create dall'AI) e, dove le slide
// le crea il modello (brand del pilota), una persona trovata nella slide
// diventa una voce gialla. Studi e testi di fantasia: il repository è pubblico.
import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let brandDiProva: Record<string, unknown> | null = null;
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(), functions: { invoke: vi.fn() }, storage: { from: vi.fn() } } }));
vi.mock('@/hooks/useActiveBrand', () => ({ useActiveBrand: () => ({ activeBrand: brandDiProva, brands: brandDiProva ? [brandDiProva] : [], activeBrandId: brandDiProva?.id ?? null, loading: false }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null, session: null, loading: false }) }));

import { notaRigaFoto, vociVoltiGenerati, voltiNelleSlide } from '@/lib/fotoCarosello';
import { SemaforoPannello } from '@/components/semaforo/Semaforo';
import Nb2CarouselPreview from '@/components/carousel/Nb2CarouselPreview';
import { semaforo } from '@/lib/brand/semaforo';
import { caroselloDaRisposta } from '@/lib/carouselText';
import type { Nb2Slide } from '@/hooks/useNb2Carousel';

const slide = (index: number, role: Nb2Slide['role'], extra: Partial<Nb2Slide> = {}): Nb2Slide => ({
  index, role, title: `Titolo ${index + 1}`, body: 'Testo di prova.', number: String(index + 1), illustration: '', path: null, imageUrl: null, error: null, ...extra,
});

const SOLO_TESTO = [
  slide(0, 'cover', { path: 'p/0.png', imageUrl: 'https://esempio.test/0.png' }),
  slide(1, 'content', { path: 'p/1.png', imageUrl: 'https://esempio.test/1.png' }),
  slide(2, 'cta', { path: 'p/2.png', imageUrl: 'https://esempio.test/2.png' }),
];
const CON_FOTO = [
  slide(0, 'cover', { path: 'p/0.png', imageUrl: 'https://esempio.test/0.png', foto: { chiave: 'galleria-1' } }),
  slide(1, 'content', { path: 'p/1.png', imageUrl: 'https://esempio.test/1.png' }),
  slide(2, 'cta', { path: 'p/2.png', imageUrl: 'https://esempio.test/2.png', foto: { chiave: 'galleria-2' } }),
];

describe('nota della riga Foto quando è verde', () => {
  it('layout senza foto: «slide solo testo»', () => {
    expect(notaRigaFoto(SOLO_TESTO, false)).toBe('slide solo testo, nessuna foto');
  });
  it('layout con le foto dello studio: quante e che non ci sono immagini create dall\'AI', () => {
    expect(notaRigaFoto(CON_FOTO, false)).toBe('2 foto dello studio, nessuna immagine creata dall\'AI');
    expect(notaRigaFoto([CON_FOTO[0], CON_FOTO[1]], false)).toBe('una foto dello studio, nessuna immagine creata dall\'AI');
  });
  it('slide create dal modello (brand del pilota): lo dice, e solo quando sono pronte', () => {
    expect(notaRigaFoto(SOLO_TESTO, true)).toBe('immagini create dall\'AI, nessun volto trovato');
    expect(notaRigaFoto(SOLO_TESTO.map((s) => ({ ...s, path: null, imageUrl: null })), true)).toBe('');
  });
});

describe('persone nelle slide create dal modello', () => {
  it('una voce gialla per ogni slide con un volto, col numero della slide', () => {
    const voci = vociVoltiGenerati(SOLO_TESTO, { 1: true, 2: false }, true);
    expect(voci).toHaveLength(1);
    expect(voci[0].tipo).toBe('foto');
    expect(voci[0].perche).toMatch(/^Slide 2: .*persona che non è del tuo studio/);
    expect(voci[0].proposta).toMatch(/Galleria/);
  });
  it('sui layout non si segna niente (le foto sono dello studio)', () => {
    expect(vociVoltiGenerati(SOLO_TESTO, { 1: true }, false)).toEqual([]);
  });
  it('si guardano solo le slide con l\'immagine e senza foto dello studio', async () => {
    const guardate: string[] = [];
    const carica = async (url: string) => { guardate.push(url); return { width: 100, height: 100 } as never; };
    const trova = async () => ({ fonte: 'riconoscitore' as const });
    const volti = await voltiNelleSlide([...CON_FOTO, slide(3, 'content')], carica, trova);
    expect(guardate).toEqual(['https://esempio.test/1.png']);
    expect(volti).toEqual({ 1: true });
  });
  it('fuoco di serie o immagine che non si carica: nessun volto', async () => {
    const volti = await voltiNelleSlide(SOLO_TESTO, async (url) => (url.endsWith('0.png') ? null : ({ width: 1, height: 1 } as never)), async () => ({ fonte: 'serie' as const }));
    expect(volti).toEqual({ 0: false, 1: false, 2: false });
  });
});

describe('la riga Foto nel pannello', () => {
  it('verde con la nota: «a posto: slide solo testo, nessuna foto»', () => {
    const righe = semaforo('Le vertigini al risveglio possono avere più cause.', { sanitario: true });
    const html = renderToStaticMarkup(<SemaforoPannello righe={righe} noteVerdi={{ foto: 'slide solo testo, nessuna foto' }} />);
    expect(html).toContain('a posto: slide solo testo, nessuna foto');
  });
  it('gialla con le persone generate', () => {
    const righe = semaforo('Le vertigini al risveglio possono avere più cause.', { sanitario: true, foto: vociVoltiGenerati(SOLO_TESTO, { 0: true }, true) });
    const html = renderToStaticMarkup(<SemaforoPannello righe={righe} noteVerdi={{ foto: 'non si vede' }} />);
    expect(html).toContain('Slide 1: Nella foto c');
    expect(html).not.toContain('non si vede');
  });
  it('nell\'anteprima del carosello a layout senza foto la riga lo dice', () => {
    brandDiProva = { id: 'b1', professione: 'fisioterapista' };
    const carosello = caroselloDaRisposta({
      titolo_carosello: 'Vertigini al risveglio',
      slides: [{ numero: 1, titolo: 'Vertigini al risveglio: le cause possibili', testo: '' }],
      caption_instagram: 'Caption di prova',
      hashtag_suggeriti: [],
    }, 'riserva');
    const html = renderToStaticMarkup(
      <Nb2CarouselPreview carousel={carosello} format="4:5" slides={SOLO_TESTO} producing={false} regenerating={null} onRegenerate={async () => true} tema="vertigini al risveglio" />,
    );
    expect(html).toContain('a posto: slide solo testo, nessuna foto');
  });
});
