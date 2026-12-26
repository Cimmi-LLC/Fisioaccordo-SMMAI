// Revisione v4 e v5 (02/12/2026), pagina Post e caroselli: semaforo sotto il
// contenuto calcolato sul testo di adesso, riga Foto, controllo prima di
// Copia, costo prima di generare, argomento visibile mentre si genera.
// Studi e testi di fantasia: il repository è pubblico.
import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let brandDiProva: Record<string, unknown> | null = null;
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(), functions: { invoke: vi.fn() }, storage: { from: vi.fn() } } }));
vi.mock('@/hooks/useActiveBrand', () => ({ useActiveBrand: () => ({ activeBrand: brandDiProva, brands: brandDiProva ? [brandDiProva] : [], activeBrandId: brandDiProva?.id ?? null, loading: false }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null, session: null, loading: false }) }));

import Nb2CarouselPreview, { partiDelCarosello, vociFotoCarosello } from '../Nb2CarouselPreview';
import CarouselCopyView from '../CarouselCopyView';
import ContentForm from '../../ContentForm';
import { etichetta } from '../../SavedContents';
import { caroselloDaRisposta } from '@/lib/carouselText';
import { semaforo } from '@/lib/brand/semaforo';
import type { Nb2Slide } from '@/hooks/useNb2Carousel';

const slide = (index: number, role: Nb2Slide['role'], title: string, body: string, extra: Partial<Nb2Slide> = {}): Nb2Slide => ({
  index, role, title, body, number: String(index + 1), illustration: '', path: null, imageUrl: null, error: null, ...extra,
});

const SLIDES: Nb2Slide[] = [
  slide(0, 'cover', 'Collo rigido al mattino: da dove partire', 'Scorri: ti spiego cosa cambia', {
    foto: { chiave: 'foto-a', tags: ['collo', 'cervicale'], larghezza: 1600, altezza: 2000 },
    fotoRecenti: ['foto-a', 'foto-b'],
  }),
  slide(1, 'content', 'Il segreto è il movimento graduato', 'Pochi minuti al giorno, senza forzare.'),
  slide(2, 'cta', 'Vuoi capire da dove parte?', 'Scrivici in direct.'),
];

describe('testo che il semaforo legge nel carosello', () => {
  it('titoli e testi di ogni slide, poi la caption; le modifiche a mano contano', () => {
    const parti = partiDelCarosello(SLIDES, 'Caption di prova', { 1: { title: 'Il punto è il movimento graduato' } });
    expect(parti.map((p) => p.chiave)).toEqual(['t0', 'b0', 't1', 'b1', 't2', 'b2', 'caption']);
    expect(parti.find((p) => p.chiave === 't1')?.testo).toBe('Il punto è il movimento graduato');
  });

  it('riga Foto: la copertina con la stessa foto degli ultimi caroselli è segnata', () => {
    const voci = vociFotoCarosello(SLIDES, 'collo rigido al mattino');
    expect(voci.some((v) => /^Copertina:/.test(v.perche))).toBe(true);
    // Le slide senza foto non danno voci.
    expect(vociFotoCarosello([SLIDES[1]], 'collo')).toEqual([]);
  });
});

describe('anteprima del carosello prodotto', () => {
  it('il semaforo sta sotto il contenuto e legge anche le slide (formula da venditore segnata)', () => {
    brandDiProva = { id: 'b1', professione: 'fisioterapista' };
    const carosello = caroselloDaRisposta({
      titolo_carosello: 'Collo rigido al mattino',
      slides: [{ numero: 1, titolo: 'Collo rigido al mattino: da dove partire', testo: '' }],
      caption_instagram: 'Caption di prova',
      hashtag_suggeriti: [],
    }, 'riserva');
    const html = renderToStaticMarkup(
      <Nb2CarouselPreview carousel={carosello} format="4:5" slides={SLIDES} producing={false} regenerating={null} onRegenerate={async () => true} tema="collo rigido al mattino" />,
    );
    expect(html).toContain('data-testid="semaforo"');
    expect(html).toContain('Il segreto è il movimento graduato');
    expect(html).toMatch(/da rivedere/);
  });
});

describe('vista dei testi senza slide grafiche', () => {
  it('con il semaforo, i tasti Copia restano e passano dal controllo', () => {
    const carosello = caroselloDaRisposta({
      titolo_carosello: 'Collo rigido',
      slides: [{ numero: 1, titolo: 'Risolvi il dolore al collo', testo: '' }],
      caption_instagram: 'Prova',
      hashtag_suggeriti: [],
    }, 'riserva');
    const html = renderToStaticMarkup(<CarouselCopyView carousel={carosello} righeSemaforo={() => semaforo('Risolvi il dolore al collo', { sanitario: true })} />);
    expect(html).toContain('Copia tutto il testo');
  });
});

describe('modulo Post', () => {
  const form = {
    description: 'Collo rigido al mattino', audience: '', length: '', tone: '', platform: 'instagram',
    postType: 'carosello', numSlides: '6', numImages: '1', numVariations: '1', visualTemplate: '',
  };
  const render = (isGenerating = false) => renderToStaticMarkup(
    <ContentForm formData={form} onInputChange={() => {}} isGenerating={isGenerating} onGenerate={() => {}} basePhoto={null} onPhotoUpload={() => {}} onPhotoRemove={() => {}} />,
  );

  it('costo prima di generare: una frase sola, e si paga la sola immagine di copertina', () => {
    brandDiProva = { id: 'b1', image_model: 'nano-2', genome: { layout: 'brand_pieno' } };
    const html = render();
    expect(html).toContain('data-testid="costo-post"');
    // Revisione dei revisori (03/12/2026): una frase sola, senza due volte i due punti.
    expect(html).toContain('Costo stimato: 1 immagine × 0,10 € = 0,10 € (1 credito), per l&#x27;immagine di copertina.');
    expect(html).not.toContain('senza immagini generate');
  });

  it('il brand del pilota non paga più sei immagini per un carosello da 6: una, e il saldo che non c\'è', () => {
    brandDiProva = { id: 'b1', image_model: 'nano-2', genome: { stile_pilota: 'x' } };
    const html = render();
    expect(html).not.toContain('6 immagini × 0,10 € = 0,60 €');
    expect(html).toContain('1 immagine × 0,10 € = 0,10 €');
    expect(html).toContain('1 credito');
    expect(html).toContain('Il saldo dei crediti non è ancora disponibile.');
  });

  it('mentre il post si scrive l\'argomento resta a vista (solo lettura)', () => {
    brandDiProva = null;
    const html = render(true);
    expect(html).toContain('Collo rigido al mattino');
    expect(html).toMatch(/readOnly=""|readonly=""/);
  });
});

describe('contenuti salvati', () => {
  it('etichette in italiano, anche per il post singolo', () => {
    expect(etichetta('post-singolo')).toBe('Post singolo');
    expect(etichetta('carosello')).toBe('Carosello');
    expect(etichetta('')).toBe('');
  });
});
