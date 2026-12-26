import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { LAYOUT_IDS, coloriLayout, contrasto } from '@/lib/brand/layouts';
import { SFONDO_COME_I_POST, anteprimaComeIPost, stileStoriaDaPost } from '../storieComeIPost';
import { impaginaStoria, type Misura } from '../storieDisegno';

const ROOT = resolve(__dirname, '../../..');
const sorgente = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');
const misura: Misura = (t, f) => t.length * (parseInt(/(\d+)px/.exec(f)?.[1] || '40', 10) * 0.55);

// Colori inventati: chiari, scuri, accesi.
const KIT = ['#2a9d8f', '#ffd6e8', '#0b132b', '#f4d35e', '#e63946', '#6d3cf0'];

describe('storie «Come i post» (note revisione v6)', () => {
  it('per ogni layout e ogni colore, titolo e testo si leggono sul fondo', () => {
    for (const p of KIT) {
      const c = coloriLayout(p, '#f4a261', null);
      for (const l of LAYOUT_IDS) {
        const s = stileStoriaDaPost(l, c);
        const fondoTesto = l === 'brand_pieno' ? c.a_medio : s.fondo;
        expect(contrasto(s.titolo, fondoTesto), `${l} ${p} titolo`).toBeGreaterThanOrEqual(3);
        expect(contrasto(s.testo, fondoTesto), `${l} ${p} testo`).toBeGreaterThanOrEqual(3);
        expect(contrasto(s.accento, fondoTesto), `${l} ${p} etichetta`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('stessa famiglia dei post: A fondo scuro del brand, B fondo scuro con la luce del brand, C carta clinica coi titoli con grazie', () => {
    const c = coloriLayout('#2a9d8f', null, null);
    expect(stileStoriaDaPost('brand_pieno', c)).toMatchObject({ fondo: c.a_fondo, titolo: '#ffffff', fontTitolo: null });
    // Dal 24/12/2026 il layout B dei post è scuro: le storie lo seguono (prima erano color carta).
    expect(stileStoriaDaPost('foto_editoriale', c)).toMatchObject({ fondo: c.notte, titolo: '#ffffff', fontTitolo: null });
    expect(anteprimaComeIPost(stileStoriaDaPost('foto_editoriale', c)).background).toContain(c.notte);
    expect(anteprimaComeIPost(stileStoriaDaPost('foto_editoriale', c)).background).toContain(c.primario);
    // Brand nero e giallo: fondo il suo nero, etichetta gialla.
    const giallo = coloriLayout('#ffd700', '#111111', null);
    expect(stileStoriaDaPost('foto_editoriale', giallo)).toMatchObject({ fondo: '#111111', accento: '#ffd700' });
    expect(stileStoriaDaPost('carta_clinica', c)).toMatchObject({ fondo: c.carta_clinica, fontTitolo: { famiglia: 'Fraunces' } });
    expect(anteprimaComeIPost(stileStoriaDaPost('brand_pieno', c)).background).toContain(c.a_luce);
  });

  it('l\'impaginazione usa etichetta e carattere del titolo dello stile, e di serie resta com\'era', () => {
    const storia = { type: 'consiglio', cardType: 'normal', typeLabel: 'Consiglio', emoji: '🌿', headline: 'Il collo al mattino', text: 'Muovi piano la testa.' };
    const base = { W: 1080, H: 1920, conTemplate: false, font: "'Inter', sans-serif", primary: '#111111', secondary: '#222222', conFoto: false, misura };
    const prima = impaginaStoria(storia, base).elementi;
    const etichetta = prima.find((e) => e.tipo === 'testo' && (e as { testo: string }).testo === 'CONSIGLIO') as { colore: string };
    expect(etichetta.colore).toBe('#111111');
    const dopo = impaginaStoria(storia, { ...base, accento: '#abcdef', fontTitolo: { famiglia: 'Fraunces', peso: 700 } }).elementi;
    const e2 = dopo.find((e) => e.tipo === 'testo' && (e as { testo: string }).testo === 'CONSIGLIO') as { colore: string };
    expect(e2.colore).toBe('#abcdef');
    const titolo = dopo.find((e) => e.tipo === 'testo' && (e as { testo: string }).testo.includes('collo')) as { font: string };
    expect(titolo.font).toBe("700 72px 'Fraunces', serif");
  });

  it('di serie le storie escono «Come i post», e chi aveva scelto uno sfondo lo ritrova', () => {
    const app = sorgente('src/components/stories/StoriesApp.jsx');
    expect(app).toContain('localStorage.getItem("smm_default_bg_"+(genClient?.id||""))||SFONDO_COME_I_POST');
    expect(app).toContain('client.defaultBg===SFONDO_COME_I_POST&&client.stilePost');
    expect(SFONDO_COME_I_POST).toBe('come_i_post');
    const pagina = sorgente('src/pages/StoriesGenerator.tsx');
    expect(pagina).toContain('stileStoriaDaPost(layoutPost.layout, layoutPost.colori)');
  });
});
