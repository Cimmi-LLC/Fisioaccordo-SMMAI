// Prova dal vivo del 09/12/2026 dopo la #51 (lotto di 5 reel sul brand di
// prova): tre difetti. Studio e frasi di fantasia («Studio Prova»): il repo è
// pubblico.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { fattiNonNelKit } from '../semaforo';
import { contraddizioniCon, contraddizioniNelLotto, coseNegate, vociDurataEForma, vociPersona } from '../copioneReel';

const KIT = 'Studio Prova, Via delle Prove 1, Cittàfinta. La prima visita dura 50 minuti.';
const segnata = (t: string, kit = KIT) => fattiNonNelKit(t, kit).some((v) => v.perche.includes('esperienza dello studio'));

describe('1. esperienza dello studio: si guarda la frase intera', () => {
  it('le frasi della prova e le loro sorelle', () => {
    expect(segnata('Questo schema si presenta spesso nei pazienti che arrivano in studio con il collo bloccato.')).toBe(true);
    expect(segnata('È un quadro frequente nei pazienti che vedo in studio.')).toBe(true);
    expect(segnata('Molti dei pazienti che arrivano in studio hanno questo problema.')).toBe(true);
    expect(segnata('I pazienti che seguo spesso hanno già provato di tutto.')).toBe(true);
    expect(segnata('Nel mio studio molte persone mi raccontano la stessa cosa.')).toBe(true);
    expect(segnata('La maggior parte dei casi che valuto da me parte dal collo.')).toBe(true);
  });

  it('non segna il metodo, chi ascolta o le frasi senza lo studio', () => {
    expect(segnata('Se ti succede spesso, scrivimi COLLO e ti spiego come valuto in studio questo blocco.')).toBe(false);
    expect(segnata('Ai pazienti che vedo in studio dico sempre di muoversi piano.')).toBe(false);
    expect(segnata('Molte persone pensano che serva andare in studio per ogni fastidio.')).toBe(false);
    expect(segnata('Molte persone arrivano a fine giornata stanche.')).toBe(false);
    expect(segnata('Spesso il collo si irrigidisce durante la notte.')).toBe(false);
    expect(segnata('Quando il mal di testa parte dal collo, la prima cosa che controllo in visita è come ruoti la testa.')).toBe(false);
  });

  it('se è scritto nei Fatti dello studio non si segna', () => {
    const kit = `${KIT}\nFatti dello studio: molti dei pazienti che arrivano in studio sono sportivi.`;
    expect(segnata('Molti dei pazienti che arrivano in studio sono sportivi.', kit)).toBe(false);
  });

  it('il prompt degli script lo dice prima', () => {
    const f = readFileSync(resolve(__dirname, '../../../../supabase/functions/generate-reel-script/index.ts'), 'utf8');
    expect(f).toContain('«si presenta spesso nei pazienti che arrivano in studio»');
    expect(f).toContain('Spiega il meccanismo, non quante volte lo vedi.');
  });
});

describe('2. contraddizioni nel lotto: parole intere, non 5 lettere', () => {
  const cuscino = 'Il tuo collo rigido al mattino non dipende dalla forma del cuscino che usi.';
  const corazza = 'Per proteggere la zona, le fasce più esterne si irrigidiscono formando una vera corazza.';

  it('«forma» del cuscino non è «formando» una corazza', () => {
    expect(contraddizioniCon(cuscino, [{ testo: corazza, nome: 'lo script 3' }])).toEqual([]);
    expect(contraddizioniNelLotto([corazza, cuscino])).toEqual([]);
  });

  it('restano in contrasto le stesse cose, anche al plurale', () => {
    const negato = 'Il tuo cuscino forse non c\'entra nulla: conta come muovi il collo.';
    expect(contraddizioniCon(negato, [{ testo: 'Dipende anche dalla scelta del cuscino.', nome: 'lo script 1' }])[0]).toMatch(/«cuscino».*lo script 1/);
    expect(contraddizioniCon(negato, [{ testo: 'Cambiare spesso i cuscini aiuta.', nome: 'lo script 2' }])).toHaveLength(1);
    expect(contraddizioniCon('Il fianco non c\'entra.', [{ testo: 'Dormire sui fianchi irrigidisce il collo.' }])).toHaveLength(1);
    expect(coseNegate('Non è colpa della forma del cuscino.')).toEqual(['form']);
  });

  it('il messaggio dice la parola intera, non un pezzo', () => {
    const p = contraddizioniCon('Non dipende dalla posizione in cui dormi.', [{ testo: 'La posizione conta molto.', nome: 'lo script 2' }]);
    expect(p[0]).toContain('«posizione»');
    expect(p[0]).not.toContain('…');
  });
});

describe('3. persona sbagliata: arriva al semaforo della pagina', () => {
  const lavoriamo = 'Se vuoi capire da dove nasce, scrivimi VISITA nei commenti e ti spiego come lavoriamo in studio.';

  it('«lavoriamo» con la persona «io»', () => {
    const v = vociPersona(lavoriamo, 'io');
    expect(v).toHaveLength(1);
    expect(v[0].frase).toContain('lavoriamo');
    expect(v[0].perche).toContain('«io»');
    expect(vociPersona(lavoriamo, 'noi').some((x) => x.perche.includes('«io»'))).toBe(false);
    expect(vociPersona('Scrivimi VISITA e ti spiego come lavoro.', 'io')).toEqual([]);
  });

  it('l\'«io» quando lo studio parla al plurale, e il «voi»', () => {
    expect(vociPersona('Scrivimi VISITA e ti spiego come valuto il collo.', 'noi')[0].perche).toContain('«noi»');
    expect(vociPersona('Se avete il collo rigido, scrivetemi nei commenti.', 'io').some((x) => x.perche.includes('«voi»'))).toBe(true);
  });

  it('nella riga «Durata e forma», sul testo di adesso', () => {
    const s = { sezioni: [{ nome: 'GANCIO', testo: 'Ti svegli con il collo rigido?' }, { nome: 'CTA', testo: lavoriamo }] };
    expect(vociDurataEForma(s, { persona: 'io' }).some((v) => v.frase.includes('lavoriamo'))).toBe(true);
    expect(vociDurataEForma(s, {}).some((v) => v.frase.includes('lavoriamo'))).toBe(false);
    const corretto = { sezioni: [s.sezioni[0], { nome: 'CTA', testo: lavoriamo.replace('lavoriamo', 'lavoro') }] };
    expect(vociDurataEForma(corretto, { persona: 'io' })).toEqual([]);
  });

  it('la pagina passa la persona del Brand Kit, il server la scrive fra le cose da rivedere', () => {
    const pagina = readFileSync(resolve(__dirname, '../../../components/reel/semaforoReel.ts'), 'utf8');
    expect(pagina).toContain('persona: brand?.persona_scrittura');
    const server = readFileSync(resolve(__dirname, '../../../../supabase/functions/generate-reel-script/index.ts'), 'utf8');
    expect(server).toContain('...vociPersona(parlato(parsed), personaIo ? "io" : isPlural ? "noi" : "")');
  });
});
