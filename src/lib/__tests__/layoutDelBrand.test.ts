import { describe, expect, it } from 'vitest';
import { fraseLayoutAttuale, haFotoVere, nomeLayout } from '../layoutDelBrand';

describe('scheda «Grafica delle slide» (note revisione v6)', () => {
  it('foto vere: la Galleria, o le foto del sito se la Galleria è vuota', () => {
    expect(haFotoVere(3, null)).toBe(true);
    expect(haFotoVere(0, { location_photos: ['https://esempio.test/sala.jpg'] })).toBe(true);
    expect(haFotoVere(0, { gallery_photos: [''] })).toBe(false);
    expect(haFotoVere(null, {})).toBe(false);
  });

  it('dice con quale grafica escono davvero le slide, e perché', () => {
    expect(nomeLayout('brand_pieno')).toBe('A · Colore del brand');
    expect(fraseLayoutAttuale('carta_clinica', 'scelto')).toBe('Adesso le slide escono con C · Carta clinica, la grafica che hai scelto.');
    expect(fraseLayoutAttuale('brand_pieno', 'template')).toContain('dal template che hai approvato');
    expect(fraseLayoutAttuale('brand_pieno', 'base')).toContain('stile di base');
    expect(fraseLayoutAttuale('brand_pieno', 'scelto_senza_foto')).toBe('Hai scelto Foto editoriale, ma nella Galleria non ci sono foto. Finché non ne carichi, le slide escono con A · Colore del brand.');
  });
});
