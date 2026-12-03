import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Revisione v4 del reparto social, Galleria: «"Le tue immagini (6)" e "Foto
// del brand (5)" sono due elenchi con numeri diversi e nessuna spiegazione»
// → «un solo elenco». Foto e immagini per lo stile stanno nello stesso
// elenco, con un numero solo.

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/hooks/useAzioneConAnnulla', () => ({ useAzioneConAnnulla: () => vi.fn() }));
const foto = (id: string) => ({ id, url: `https://esempio.test/${id}.jpg`, caption: null, tags: [], storage_path: `x/${id}.jpg` });
let fotoCaricate: ReturnType<typeof foto>[] = [];
vi.mock('@/hooks/useBrandPhotos', () => ({
  useBrandPhotos: () => ({
    photos: fotoCaricate, loading: false, busy: false,
    addFromFile: vi.fn(), remove: vi.fn(), updateMeta: vi.fn(), setFuoco: vi.fn(),
  }),
}));

import BrandPhotoGallery from '../BrandPhotoGallery';
import { titoloElencoFoto } from '@/lib/elencoFoto';

describe('Galleria: un elenco solo (revisione v4)', () => {
  it('foto e immagini per lo stile hanno un titolo e un numero solo', () => {
    fotoCaricate = [foto('a'), foto('b'), foto('c'), foto('d'), foto('e')];
    const stile = ['https://esempio.test/sito-1.jpg', 'data:image/png;base64,AAAA'];
    const html = renderToStaticMarkup(<BrandPhotoGallery brandId="b1" immaginiStile={stile} onImmaginiStile={() => {}} />);
    expect(html).toContain('Le tue foto (7)');
    expect(html).not.toContain('Foto per post e storie');
    expect(html.match(/<h2/g)?.length).toBe(1);
    expect(html.match(/data-testid="immagine-stile"/g)?.length).toBe(2);
    expect(html).toContain('Solo per lo stile');
    expect(html).toContain('Usala nei post');
    expect(html).toContain('nei post entrano solo se non hai altre foto');
  });

  it('senza immagini per lo stile non compare la spiegazione', () => {
    fotoCaricate = [foto('a')];
    const html = renderToStaticMarkup(<BrandPhotoGallery brandId="b1" />);
    expect(html).toContain('Le tue foto (1)');
    expect(html).not.toContain('Solo per lo stile');
  });

  it('solo immagini per lo stile: l\'elenco non è vuoto', () => {
    fotoCaricate = [];
    const html = renderToStaticMarkup(<BrandPhotoGallery brandId="b1" immaginiStile={['https://esempio.test/s.jpg']} onImmaginiStile={() => {}} />);
    expect(html).toContain('Le tue foto (1)');
    expect(html).not.toContain('Nessuna foto.');
  });

  it('titolo', () => {
    expect(titoloElencoFoto(0)).toBe('Le tue foto');
    expect(titoloElencoFoto(1)).toBe('Le tue foto (1)');
    expect(titoloElencoFoto(11)).toBe('Le tue foto (11)');
  });
});
