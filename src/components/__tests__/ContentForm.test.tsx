// Pagina Post: Invio durante la scrittura e frase del costo (revisione dei
// revisori, 03/12/2026).
import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() }, from: vi.fn() } }));
const brandAttivo = vi.hoisted(() => ({ valore: null as Record<string, unknown> | null }));
vi.mock('@/hooks/useActiveBrand', () => ({ useActiveBrand: () => ({ activeBrand: brandAttivo.valore }) }));

import ContentForm from '../ContentForm';
import { TIPI_DI_POST, invioAvviaGenerazione, prendiIlTurno, sceltaAttuale } from '@/lib/carouselText';

const formData = {
  description: 'Collo rigido al mattino', audience: '', length: '', tone: '', platform: 'instagram',
  postType: 'carosello', numSlides: '6', numImages: '1', numVariations: '1', visualTemplate: '',
};
const pagina = (dati: Partial<typeof formData> = {}) => renderToStaticMarkup(
  <ContentForm formData={{ ...formData, ...dati }} onInputChange={() => {}} isGenerating={false} onGenerate={() => {}} basePhoto={null} onPhotoUpload={() => {}} onPhotoRemove={() => {}} />,
);

describe('Invio durante la scrittura', () => {
  it('Invio avvia solo se non sta già scrivendo', () => {
    expect(invioAvviaGenerazione({ key: 'Enter' }, 'collo', false)).toBe(true);
    expect(invioAvviaGenerazione({ key: 'Enter' }, 'collo', true)).toBe(false);
    expect(invioAvviaGenerazione({ key: 'Enter', shiftKey: true }, 'collo', false)).toBe(false);
    expect(invioAvviaGenerazione({ key: 'Enter' }, '   ', false)).toBe(false);
    expect(invioAvviaGenerazione({ key: 'a' }, 'collo', false)).toBe(false);
  });

  it('la generazione tiene il turno: un secondo avvio mentre scrive non parte', () => {
    const turno = prendiIlTurno();
    expect(turno.prendi()).toBe(true);
    expect(turno.prendi()).toBe(false);
    expect(turno.occupato()).toBe(true);
    turno.lascia();
    expect(turno.prendi()).toBe(true);
  });

  it('useContentGeneration prende il turno prima di partire e lo lascia alla fine', async () => {
    const { readFileSync } = await import('node:fs');
    const path = await import('node:path');
    const f = readFileSync(path.resolve(__dirname, '../../hooks/useContentGeneration.ts'), 'utf8');
    expect(f).toMatch(/if \(!turno\.current\.prendi\(\)\) \{/);
    expect(f).toMatch(/\} finally \{\n\s+turno\.current\.lascia\(\);/);
  });
});

describe('frase del costo sotto «Genera»', () => {
  it('si paga la sola immagine di copertina: un carosello costa come un post singolo', () => {
    brandAttivo.valore = { image_model: 'nano-2', genome: { layout: 'foto_editoriale' } };
    const frase = 'Costo stimato: 1 immagine × 0,10 € = 0,10 € (1 credito), per l&#x27;immagine di copertina. Il saldo dei crediti non è ancora disponibile.';
    expect(pagina()).toContain(frase);
    expect(pagina({ postType: 'post-singolo', numSlides: '1' })).toContain(frase);
    expect(pagina({ numSlides: '10' })).toContain(frase);
    expect(pagina()).not.toContain('gratis');
  });

  it('più post: una copertina a testa; con Nano Banana Pro 3 crediti l\'una', () => {
    brandAttivo.valore = { image_model: 'nano-2' };
    expect(pagina({ numVariations: '3' })).toContain('Costo stimato: 3 immagini × 0,10 € = 0,30 € (3 crediti), per le immagini di copertina.');
    brandAttivo.valore = { image_model: 'nano-pro' };
    expect(pagina()).toContain('Costo stimato: 1 immagine × 0,30 € = 0,30 € (3 crediti), per l&#x27;immagine di copertina.');
  });

  it('GPT Image 2 e foto di repertorio non fanno la copertina: la fa Nano Banana 2, a 1 credito', () => {
    for (const motore of ['gpt-2', 'stock']) {
      brandAttivo.valore = { image_model: motore };
      expect(pagina()).toContain('Costo stimato: 1 immagine × 0,10 € = 0,10 € (1 credito)');
    }
  });
});

describe('«Personalizza» (Attilio, 24/12/2026: «deve vedersi un po\' meglio»)', () => {
  it('è un pulsante vero, col bordo, e dice cosa esce adesso e che lì si sceglie il carosello', () => {
    brandAttivo.valore = { image_model: 'nano-2' };
    const html = pagina({ postType: 'post-singolo', numSlides: '1' });
    const pulsante = /<button[^>]*data-testid="personalizza"[^>]*>.*?<\/button>/s.exec(html)?.[0] || '';
    expect(pulsante).toContain('Personalizza');
    expect(pulsante).toContain('Adesso: post singolo. Tocca per fare un carosello.');
    expect(pulsante).toMatch(/border:1px solid/);
    // Non più la riga grigia di 11 px «Personalizza (n. slide, tipo post)».
    expect(html).not.toContain('Personalizza (n. slide, tipo post)');
    expect(pulsante).toContain('text-[13px] font-bold');
  });

  it('col carosello dice quante slide', () => {
    expect(sceltaAttuale('carosello', '7')).toBe('Adesso: carosello da 7 slide. Tocca per cambiare.');
    // «1» non è una scelta del carosello: si legge come 5.
    expect(sceltaAttuale('carosello', '1')).toBe('Adesso: carosello da 5 slide. Tocca per cambiare.');
    expect(sceltaAttuale('post-singolo', '1')).toBe('Adesso: post singolo. Tocca per fare un carosello.');
    expect(sceltaAttuale('reel', '1')).toMatch(/post singolo/);
  });

  it('il post singolo è la prima scelta, il carosello la seconda', () => {
    expect(TIPI_DI_POST.map((x) => x.valore)).toEqual(['post-singolo', 'carosello']);
  });

  it('la pagina dei post parte dal post singolo, e un link col tipo porta anche le slide giuste', async () => {
    const { readFileSync } = await import('node:fs');
    const path = await import('node:path');
    const f = readFileSync(path.resolve(__dirname, '../MainContent.tsx'), 'utf8');
    expect(f).toMatch(/postType: 'post-singolo',\n\s+numSlides: '1',/);
    expect(f).not.toMatch(/postType: 'carosello',\n\s+numSlides: '5',/);
    expect(f).toContain("numSlides: !type ? prev.numSlides : type === 'carosello' ? numSlideCarosello(prev.numSlides) : '1',");
  });
});
