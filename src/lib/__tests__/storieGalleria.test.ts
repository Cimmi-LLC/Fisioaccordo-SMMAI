import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { avvisoGalleriaVuota, conFotoDiPartenza, fonteConVolto, vociPersoneInFoto } from '../storieGalleria';

const ROOT = resolve(__dirname, '../../..');
const sorgente = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');

describe('storie con la Galleria vuota (note revisione v6)', () => {
  it('con la Galleria vuota si parte da «Solo testo»', () => {
    expect(conFotoDiPartenza(0, false, true)).toBe(false);
  });

  it('la scelta della persona vince sempre, e senza conteggio non si cambia niente', () => {
    expect(conFotoDiPartenza(0, true, true)).toBe(true);
    expect(conFotoDiPartenza(null, false, true)).toBe(true);
    expect(conFotoDiPartenza(4, false, true)).toBe(true);
    expect(conFotoDiPartenza(4, false, false)).toBe(false);
  });

  it('l\'avviso prima di generare dice che le immagini dell\'AI non sono lo studio e non hanno persone', () => {
    expect(avvisoGalleriaVuota(3, true)).toBeNull();
    expect(avvisoGalleriaVuota(null, true)).toBeNull();
    const conFoto = avvisoGalleriaVuota(0, true)!;
    expect(conFoto).toMatch(/Galleria è vuota/);
    expect(conFoto).toMatch(/mai persone/);
    expect(conFoto).toMatch(/non sono il tuo studio/);
    expect(avvisoGalleriaVuota(0, false)).toMatch(/partiamo da «Solo testo»/);
  });

  it('il semaforo segna una persona in una foto che non è dello studio', () => {
    expect(fonteConVolto('riconoscitore')).toBe(true);
    expect(fonteConVolto('browser')).toBe(true);
    expect(fonteConVolto('salvato')).toBe(false);
    expect(fonteConVolto('serie')).toBe(false);
    expect(vociPersoneInFoto({ delBrand: false, conVolto: true })).toHaveLength(1);
    expect(vociPersoneInFoto({ delBrand: false, conVolto: true })[0]).toMatchObject({ tipo: 'foto', frase: '' });
    // Le persone delle foto vere dello studio vanno bene.
    expect(vociPersoneInFoto({ delBrand: true, conVolto: true })).toEqual([]);
    expect(vociPersoneInFoto({ delBrand: false, conVolto: false })).toEqual([]);
    expect(vociPersoneInFoto(null)).toEqual([]);
  });

  it('la pagina delle storie conta la Galleria, mostra l\'avviso e passa il volto al semaforo', () => {
    const app = sorgente('src/components/stories/StoriesApp.jsx');
    expect(app).toContain('contaFotoDelBrand(genClient.id)');
    expect(app).toContain('conFotoDiPartenza(fotoGalleria,sceltaFotoToccata.current,v)');
    expect(app).toContain('{avvisoGalleria&&');
    expect(app).toContain('to="/brand?tab=galleria"');
    expect(app).toContain('conVolto:!rec&&conVolto');
    expect(app).toContain('...vociPersoneInFoto(fotoMeta[i])');
    // I due pulsanti segnano la scelta come fatta dalla persona.
    expect(app).toContain('onClick={()=>scegliFoto(true)}');
    expect(app).toContain('onClick={()=>scegliFoto(false)}');
    const brand = sorgente('src/pages/BrandPage.tsx');
    expect(brand).toContain("tab === 'galleria' ? 'gallery'");
  });
});
