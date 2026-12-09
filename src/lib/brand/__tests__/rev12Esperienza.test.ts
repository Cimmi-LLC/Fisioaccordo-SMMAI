// Prova dal vivo del 09/12/2026 (lotto di 5 reel sul brand di prova): il
// gancio «Spesso vedo persone che arrivano in visita…» raccontava l'esperienza
// dello studio come un fatto e passava senza avviso. Studio e frasi di
// fantasia («Studio Prova»): il repo è pubblico.
import { describe, it, expect } from 'vitest';
import { fattiNonNelKit } from '../semaforo';
import { TIPI_GANCIO } from '../copioneReel';

const KIT = 'Studio Prova, Via delle Prove 1, Cittàfinta. La prima visita dura 50 minuti.';
const segnata = (t: string, kit = KIT) => fattiNonNelKit(t, kit).some((v) => v.perche.includes('esperienza dello studio'));

describe('esperienza dello studio detta come fatto', () => {
  it('la frequenza prima del verbo: «Spesso vedo persone…»', () => {
    expect(segnata('Spesso vedo persone che arrivano in visita con il collo bloccato appena sveglie.')).toBe(true);
    expect(segnata('Sempre più spesso vedo ragazzi con la schiena rigida.')).toBe(true);
    expect(segnata('Di frequente in studio tratto persone con questo fastidio.')).toBe(true);
  });

  it('«valuto spesso» e «sempre più» dopo il verbo', () => {
    expect(segnata('Nel mio studio valuto spesso persone con il collo bloccato.')).toBe(true);
    expect(segnata('Vedo sempre più persone con questo problema.')).toBe(true);
  });

  it('chi «arriva in studio» detto come abitudine', () => {
    expect(segnata('Molti pazienti arrivano in visita convinti che sia colpa del cuscino.')).toBe(true);
    expect(segnata('Spesso vengono da me persone che hanno già provato di tutto.')).toBe(true);
  });

  it('restano segnate le forme di prima', () => {
    expect(segnata('Ogni settimana in studio vedo persone con mal di testa.')).toBe(true);
    expect(segnata('Vedo spesso pazienti che dormono a pancia in giù.')).toBe(true);
  });

  it('non segna chi non parla dello studio', () => {
    expect(segnata('Molte persone pensano che il cuscino sia il problema.')).toBe(false);
    expect(segnata('Spesso il collo si irrigidisce durante la notte.')).toBe(false);
    expect(segnata('Quando arrivi in studio, la prima visita dura 50 minuti.')).toBe(false);
    expect(segnata('In visita controllo come muovi il collo e le spalle.')).toBe(false);
  });

  it('se è scritto nei Fatti dello studio non si segna', () => {
    expect(segnata('Spesso vedo sportivi con dolore alla spalla.', `${KIT}\nFatti dello studio: spesso vedo sportivi con dolore alla spalla.`)).toBe(false);
  });
});

describe('il gancio «Esperienza» non chiede più la frase vietata', () => {
  const esperienza = TIPI_GANCIO.find((t) => t.id === 'autorita')!;

  it('l\'esempio da seguire passa il semaforo', () => {
    const esempio = esperienza.istruzione.match(/es\.\s*«([^»]+)»/u)?.[1] || '';
    expect(esempio.length).toBeGreaterThan(10);
    expect(segnata(esempio)).toBe(false);
  });

  it('dice di non dire quante persone né quanto spesso', () => {
    expect(esperienza.istruzione).toMatch(/mai quante persone vede né quanto spesso/u);
    expect(esperienza.istruzione).not.toMatch(/es\.\s*«Ogni settimana/u);
  });
});
