import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { coloriLayout } from '../layouts';
import { coloreDelKit, coloriDelKit, genomaConLayout, layoutDelleSlide, layoutDelleSlideConMotivo, layoutSceltoDi } from '../layoutScelto';

const ROOT = resolve(__dirname, '../../../..');
const sorgente = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');

describe('layout delle slide scelto in Impostazioni (note revisione v6)', () => {
  it('senza scelta: il template approvato, poi il layout di partenza, che dal 24/12/2026 è la foto editoriale', () => {
    expect(layoutDelleSlideConMotivo({ genoma: { layout: 'carta_clinica' }, variante: 'carta_clinica', haFoto: false })).toEqual({ layout: 'carta_clinica', motivo: 'template' });
    expect(layoutDelleSlideConMotivo({ genoma: null, variante: null, haFoto: false })).toEqual({ layout: 'foto_editoriale', motivo: 'base' });
    expect(layoutDelleSlideConMotivo({ genoma: null, variante: null })).toEqual({ layout: 'foto_editoriale', motivo: 'base' });
    expect(layoutDelleSlide({ genoma: { layout: 'foto_editoriale' }, variante: null, haFoto: true })).toBe('foto_editoriale');
    // Le foto dello studio non decidono più il layout: la copertina ha un'immagine comunque.
    expect(layoutDelleSlide({ genoma: { layout: 'foto_editoriale' }, variante: null, haFoto: false })).toBe('foto_editoriale');
  });

  it('il layout scritto nel genoma dal wizard, senza template approvato, non è una scelta', () => {
    // Era il caso di chi apriva il wizard e non sceglieva: restava sul fondo di solo colore.
    expect(layoutDelleSlideConMotivo({ genoma: { layout: 'brand_pieno' }, variante: null, haFoto: false })).toEqual({ layout: 'foto_editoriale', motivo: 'base' });
    // Un template vecchio (disegnato dal modello) non ha un layout: vale la partenza.
    expect(layoutDelleSlideConMotivo({ genoma: { archetype: 'diagonal_band' }, variante: undefined, haFoto: false })).toEqual({ layout: 'foto_editoriale', motivo: 'base' });
  });

  it('la scelta in Impostazioni vince sul template approvato', () => {
    const genoma = { layout: 'brand_pieno', layout_scelto: 'carta_clinica' };
    expect(layoutDelleSlideConMotivo({ genoma, variante: 'brand_pieno', haFoto: false })).toEqual({ layout: 'carta_clinica', motivo: 'scelto' });
  });

  it('B scelto vale anche senza foto dello studio (prima si ripiegava sul template o sul colore)', () => {
    const genoma = { layout_scelto: 'foto_editoriale' };
    expect(layoutDelleSlideConMotivo({ genoma, variante: 'carta_clinica', haFoto: false })).toEqual({ layout: 'foto_editoriale', motivo: 'scelto' });
    expect(layoutDelleSlideConMotivo({ genoma, variante: null, haFoto: false })).toEqual({ layout: 'foto_editoriale', motivo: 'scelto' });
    expect(layoutDelleSlideConMotivo({ genoma, variante: null, haFoto: true })).toEqual({ layout: 'foto_editoriale', motivo: 'scelto' });
  });

  it('chi ha scelto A o C, o ha un template approvato A o C, resta col suo stile', () => {
    expect(layoutDelleSlide({ genoma: { layout_scelto: 'brand_pieno' }, variante: null, haFoto: false })).toBe('brand_pieno');
    expect(layoutDelleSlide({ genoma: { layout: 'brand_pieno' }, variante: 'brand_pieno', haFoto: false })).toBe('brand_pieno');
    expect(layoutDelleSlide({ genoma: null, variante: 'carta_clinica', haFoto: true })).toBe('carta_clinica');
  });

  it('valori strani non diventano un layout', () => {
    expect(layoutSceltoDi({ layout_scelto: 'neon' })).toBeNull();
    expect(layoutSceltoDi('carta_clinica')).toBeNull();
    expect(layoutDelleSlide({ genoma: { layout_scelto: 'neon' }, variante: 'x', haFoto: true })).toBe('foto_editoriale');
  });

  it('salvare la scelta tiene il resto del genoma; togliere la scelta lo rimette com\'era', () => {
    const genoma = { archetype: 'text_heavy_left', layout: 'brand_pieno', palette: { accent: '#123456' } };
    const scelto = genomaConLayout(genoma, 'carta_clinica');
    expect(scelto).toEqual({ ...genoma, layout_scelto: 'carta_clinica' });
    expect(genomaConLayout(scelto, null)).toEqual(genoma);
    // Il genoma di partenza non si tocca.
    expect(genoma).not.toHaveProperty('layout_scelto');
  });

  it('un brand senza genoma riceve quello di base del layout, non un genoma vuoto', () => {
    const g = genomaConLayout(null, 'carta_clinica');
    expect(g.layout_scelto).toBe('carta_clinica');
    expect(g.layout).toBe('carta_clinica');
    expect(g.archetype).toBeTruthy();
    expect(genomaConLayout(null, null)).toEqual({});
  });

  it('il server sceglie il layout con la stessa funzione', () => {
    const s = sorgente('supabase/functions/generate-carousel-slides/index.ts');
    expect(s).toContain('from "../_shared/brand/layoutScelto.ts"');
    expect(s).toContain('layoutDelleSlide({ genoma: b.genome, variante: v?.genome?.layout, haFoto: tutte.length > 0 })');
  });
});

describe('colori del Kit come sulle slide', () => {
  it('i colori di serie non contano come scelti (come coloriDelBrand sul server)', () => {
    expect(coloreDelKit('#554697')).toBeNull();
    expect(coloreDelKit('#E6007E')).toBeNull();
    expect(coloreDelKit(' #2A9D8F ')).toBe('#2a9d8f');
    expect(coloreDelKit('rosso')).toBeNull();
    const server = sorgente('supabase/functions/_shared/layoutRender.ts');
    expect(server).toContain('const DEFAULT_KIT_COLORS = new Set(["#554697", "#e6007e", "#1a1a2e"]);');
  });

  it('Kit, poi accento della palette, poi viola', () => {
    expect(coloriDelKit({ colore_primario: '#2a9d8f', colore_secondario: '#f4a261' })).toEqual(coloriLayout('#2a9d8f', '#f4a261', null));
    expect(coloriDelKit({ colore_primario: '#554697', genome: { palette: { accent: '#0b6e4f' } } })).toEqual(coloriLayout('#0b6e4f', null, null));
    expect(coloriDelKit(null)).toEqual(coloriLayout('#554697', null, null));
  });
});
