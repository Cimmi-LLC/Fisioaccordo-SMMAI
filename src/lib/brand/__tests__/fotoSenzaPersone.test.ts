import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { SENZA_PERSONE_EN, SENZA_PERSONE_IT, paroleSenzaPersone, soggettoSenzaPersone } from '../fotoSenzaPersone';

const ROOT = resolve(__dirname, '../../../..');
const sorgente = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');

describe('foto generate senza persone (note revisione v6)', () => {
  it('la regola vieta persone, volti e mani, in italiano e in inglese', () => {
    expect(SENZA_PERSONE_IT).toMatch(/NESSUNA PERSONA/);
    expect(SENZA_PERSONE_IT).toMatch(/volti/);
    expect(SENZA_PERSONE_IT).toMatch(/mani/);
    expect(SENZA_PERSONE_IT).toMatch(/pazienti/);
    expect(SENZA_PERSONE_EN).toMatch(/No people at all/);
    expect(SENZA_PERSONE_EN).toMatch(/no patients and no staff/);
  });

  it('il soggetto è un ambiente o un oggetto, mai il trattamento su una persona', () => {
    const s = soggettoSenzaPersone('collo rigido al mattino', 'fisioterapia');
    expect(s).toContain('collo rigido al mattino');
    expect(s).toMatch(/ambiente o degli oggetti/);
    expect(s).toMatch(/modello anatomico/);
    expect(s).not.toMatch(/trattamento/);
    expect(soggettoSenzaPersone('', '')).toMatch(/senza persone/);
  });

  it('toglie dalle parole della foto quelle che chiamano una persona', () => {
    expect(paroleSenzaPersone('woman dizzy holding head')).toBe('dizzy head');
    expect(paroleSenzaPersone('neck physiotherapy treatment, stiff neck at desk')).toBe('neck physiotherapy treatment, stiff neck at desk');
    expect(paroleSenzaPersone('patient, therapist hands, cervical pillow')).toBe('cervical pillow');
    expect(paroleSenzaPersone('')).toBe('');
  });

  it('il prompt delle immagini (storie e caroselli) usa la regola e non chiede più persone', () => {
    const ai = sorgente('supabase/functions/generate-carousel-images/aiImages.ts');
    expect(ai).toContain('from "../_shared/brand/fotoSenzaPersone.ts"');
    expect(ai).not.toMatch(/Persone: adulti europei/);
    expect(ai).not.toMatch(/Mani e volti anatomicamente corretti/);
    expect(ai).not.toContain('prof.imageSubject');
    expect(ai).toContain('soggettoSenzaPersone(tema, prof.settore)');
    expect(ai).toContain('paroleSenzaPersone(');
    // Nella fotografia la regola c'è due volte: in apertura e fra i divieti.
    const ramoFoto = ai.slice(ai.indexOf('"Fotografia editoriale professionale per "'));
    expect(ramoFoto.split('SENZA_PERSONE_IT').length - 1).toBe(2);
  });

  it('la foto del layout B nel wizard non ammette più persone «di spalle o sfocate»', () => {
    const tpl = sorgente('supabase/functions/generate-template/index.ts');
    expect(tpl).not.toMatch(/seen from behind or out of focus/);
    expect(tpl).toContain('SENZA_PERSONE_EN');
    expect(tpl).toContain('from "../_shared/brand/fotoSenzaPersone.ts"');
  });
});
