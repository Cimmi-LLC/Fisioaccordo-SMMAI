// Prova dal vivo del 09/12/2026: con un target misto due script dicevano
// «Quando ti svegli bloccata» e «Quando passi ore seduta». Frasi di
// fantasia: il repo è pubblico.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { femminileATu, parlaDiDonne, regolaGenereDiChiAscolta } from '../parlato';
import { vociDurataEForma, vociPersona } from '../copioneReel';

const MISTO = 'Pazienti con cervicalgia, mal di schiena e dolori al collo.';
const DONNE = 'Donne tra 30 e 55 anni con dolore alla spalla.';

describe('femminile a chi ascolta', () => {
  it('le frasi della prova e le loro sorelle', () => {
    expect(femminileATu('Quando ti svegli bloccata, i muscoli della nuca compensano.')).toEqual(['ti svegli bloccata']);
    expect(femminileATu('Quando passi ore seduta senza muoverti, le articolazioni si irrigidiscono.')).toEqual(['passi ore seduta']);
    expect(femminileATu('Sei stanca di svegliarti col collo rigido?')).toEqual(['Sei stanca']);
    expect(femminileATu('Ti sei mai chiesta perché succede?')).toEqual(['Ti sei mai chiesta']);
    expect(femminileATu('Quando torni a casa stanca la sera, il collo tira.')).toEqual(['torni a casa stanca']);
    expect(femminileATu('Mentre sei seduta, ruota piano le spalle.')).toEqual(['sei seduta']);
  });

  it('non segna una cosa al femminile, i nomi, il maschile e le frasi senza genere', () => {
    expect(femminileATu('Ti svegli con la schiena bloccata?')).toEqual([]);
    expect(femminileATu('Se senti la spalla bloccata, fermati.')).toEqual([]);
    expect(femminileATu('Passi la giornata davanti al computer.')).toEqual([]);
    expect(femminileATu('Prenoti una seduta e ne parliamo.')).toEqual([]);
    expect(femminileATu('Sei in salita e ti manca il fiato.')).toEqual([]);
    expect(femminileATu('Ti svegli bloccato e fai fatica a girare la testa?')).toEqual([]);
    expect(femminileATu('Ti svegli col collo bloccato?')).toEqual([]);
    expect(femminileATu('Una paziente mi ha detto: «sono sempre stanca».')).toEqual([]);
  });

  it('quando il testo parla di donne il femminile è giusto', () => {
    expect(femminileATu('Se sei incinta e ti senti stanca, parlane con il tuo medico.')).toEqual([]);
    expect(femminileATu('In menopausa ti svegli spesso bloccata.')).toEqual([]);
  });

  it('il target: misto, vuoto o solo di donne', () => {
    expect(parlaDiDonne(MISTO)).toBe(false);
    expect(parlaDiDonne('')).toBe(false);
    expect(parlaDiDonne(DONNE)).toBe(true);
    expect(parlaDiDonne('Mamme dopo il parto')).toBe(true);
    expect(parlaDiDonne('Parto sempre dal collo')).toBe(false);
    expect(regolaGenereDiChiAscolta(MISTO)).toContain('«ti svegli bloccata»');
    expect(regolaGenereDiChiAscolta(DONNE)).toBe('');
  });
});

describe('nel semaforo dei reel, nella correzione e nei prompt', () => {
  const s = { sezioni: [{ nome: 'GANCIO', testo: 'Ti svegli col collo rigido?' }, { nome: 'RISPOSTA', testo: 'Quando ti svegli bloccata, i muscoli della nuca compensano.' }] };

  it('riga «Durata e forma» solo con un target che non è di sole donne', () => {
    const fem = (o: Parameters<typeof vociDurataEForma>[1]) => vociDurataEForma(s, o).some((v) => v.perche.includes('al femminile'));
    expect(fem({ target: MISTO })).toBe(true);
    expect(fem({ target: '' })).toBe(true);
    expect(fem({ target: DONNE })).toBe(false);
    expect(fem({ target: MISTO, tema: 'Dolore al collo in gravidanza' })).toBe(false);
    expect(fem({})).toBe(false);
  });

  it('sul testo di adesso: corretta la frase, l\'avviso sparisce', () => {
    expect(vociPersona('Quando ti svegli bloccato, i muscoli della nuca compensano.', 'io', { target: MISTO })).toEqual([]);
  });

  it('la pagina passa target e tema, il server corregge e avvisa, i prompt lo dicono', () => {
    const pagina = readFileSync(resolve(__dirname, '../../../components/reel/semaforoReel.ts'), 'utf8');
    expect(pagina).toContain("target: brand ? (brand.target_pazienti ?? '') : undefined, tema: opz.tema");
    const reel = readFileSync(resolve(__dirname, '../../../../supabase/functions/generate-reel-script/index.ts'), 'utf8');
    expect(reel).toContain('${regolaGenereDiChiAscolta(brand.target_pazienti, Ek.senzaGenere)}');
    expect(reel).toContain('femminileATu(parlato(p))');
    expect(reel).toContain('{ target: targetPazienti, tema: topic, senzaGenere: E.senzaGenere, luogo }');
    const post = readFileSync(resolve(__dirname, '../../../../supabase/functions/generate-content/index.ts'), 'utf8');
    expect(post).toContain('${regolaGenereDiChiAscolta(brand.target_pazienti, E.senzaGenere)}');
    expect(post).toContain('femminileATu(t)');
    expect(post).toContain('femminileATu(testoFinale)');
  });
});
