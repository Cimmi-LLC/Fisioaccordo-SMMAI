// Pagina Post: Invio durante la scrittura e frase del costo (revisione dei
// revisori, 03/12/2026).
import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() }, from: vi.fn() } }));
const brandAttivo = vi.hoisted(() => ({ valore: null as Record<string, unknown> | null }));
vi.mock('@/hooks/useActiveBrand', () => ({ useActiveBrand: () => ({ activeBrand: brandAttivo.valore }) }));

import ContentForm from '../ContentForm';
import { invioAvviaGenerazione, prendiIlTurno } from '@/lib/carouselText';

const formData = {
  description: 'Collo rigido al mattino', audience: '', length: '', tone: '', platform: 'instagram',
  postType: 'carosello', numSlides: '6', numImages: '1', numVariations: '1', visualTemplate: '',
};
const pagina = () => renderToStaticMarkup(
  <ContentForm formData={formData} onInputChange={() => {}} isGenerating={false} onGenerate={() => {}} basePhoto={null} onPhotoUpload={() => {}} onPhotoRemove={() => {}} />,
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
  it('fuori dal pilota: una frase sola, in italiano naturale', () => {
    brandAttivo.valore = { image_model: 'nano-2', genome: { layout: 'foto_editoriale' } };
    const html = pagina();
    expect(html).toContain('Costo stimato: gratis, perché le slide le disegna lo strumento con le foto dello studio, senza immagini generate.');
    expect(html).not.toContain('Gratis:');
  });

  it('brand del pilota: immagini, euro e crediti', () => {
    brandAttivo.valore = { image_model: 'nano-2', genome: { stile_pilota: 'x' } };
    expect(pagina()).toContain('Costo stimato: 6 immagini × 0,10 € = 0,60 € (6 crediti). Il saldo dei crediti non è ancora disponibile.');
  });
});
