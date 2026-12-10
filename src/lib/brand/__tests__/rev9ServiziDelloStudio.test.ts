// Revisione v7 (08/12/2026): il nutrizionista dello studio non si manda
// fuori, i servizi dello studio non sono l'errore, frase del medico
// nell'ultima slide, parola della CTA sul contenuto finito.
import { describe, it, expect } from 'vitest';
import { delloStudio, fraseAlloStudio, frasiAlloStudio, regolaServiziDelloStudio } from '../serviziDelloStudio.ts';
import { professionistaDiFuori, FRASE_MEDICO_CON_SOGGETTO, FRASE_MEDICO_FARMACI } from '../semaforo.ts';
import { parolaCoerente, rifinisci, ultimaSlideConFraseMedico, regolaFarmaci } from '../postCaroselli.ts';

const SERVIZI = ['fisioterapia clinica e sportiva', 'nutrizione clinica e sportiva', 'massoterapia clinica e sportiva'];
const NOI = delloStudio('studio', false);

describe('il nutrizionista dello studio non si manda fuori', () => {
  it('le due frasi delle prove', () => {
    expect(fraseAlloStudio('Affidati a un nutrizionista.', NOI)).toBe('Affidati al nutrizionista del nostro studio.');
    expect(fraseAlloStudio('Per la dieta serve il nutrizionista.', NOI)).toBe('Per la dieta serve il nutrizionista del nostro studio.');
  });

  it('altre forme: specialista, dietista, psicologo, maiuscola', () => {
    expect(fraseAlloStudio('Rivolgiti a uno specialista della nutrizione.', NOI)).toBe('Rivolgiti al nutrizionista del nostro studio.');
    expect(fraseAlloStudio('Vai da una dietista.', NOI)).toBe('Vai dalla dietista del nostro studio.');
    expect(fraseAlloStudio('Senti uno psicologo.', NOI)).toBe('Senti lo psicologo del nostro studio.');
    expect(fraseAlloStudio('Un nutrizionista ti segue.', NOI)).toBe('Il nutrizionista del nostro studio ti segue.');
    expect(fraseAlloStudio('Col dietologo si parte.', NOI)).toBe('Con il dietologo del nostro studio si parte.');
  });

  it('non tocca quello che è già dentro o un mestiere in generale', () => {
    expect(fraseAlloStudio('Chiedi al nutrizionista del nostro studio.', NOI)).toBe('Chiedi al nutrizionista del nostro studio.');
    expect(fraseAlloStudio('Parlane con il nutrizionista che lavora con noi.', NOI)).toBe('Parlane con il nutrizionista che lavora con noi.');
    expect(fraseAlloStudio('Non sono un nutrizionista.', NOI)).toBe('Non sono un nutrizionista.');
  });

  it('persona «io» e luogo', () => {
    expect(delloStudio('studio', true)).toBe('dello studio');
    expect(delloStudio('centro', false)).toBe('del nostro centro');
    expect(delloStudio('centro', true)).toBe('del centro');
    expect(delloStudio('palestra', false)).toBe('della nostra palestra');
    expect(fraseAlloStudio('Affidati a un nutrizionista.', delloStudio('studio', true))).toBe('Affidati al nutrizionista dello studio.');
  });

  it('si corregge solo quello che il semaforo segnala (servizio nel Kit)', () => {
    const testo = 'Il carico conta. Per la dieta serve il nutrizionista. Affidati a un nutrizionista per il piano.';
    const voci = professionistaDiFuori(testo, '', SERVIZI);
    const r = frasiAlloStudio(testo, voci.map((v) => v.frase), NOI);
    expect(r.testo).toBe('Il carico conta. Per la dieta serve il nutrizionista del nostro studio. Affidati al nutrizionista del nostro studio per il piano.');
    expect(r.cambi).toHaveLength(2);
    // Senza la nutrizione fra i servizi il semaforo non segnala niente: il testo resta.
    const senza = professionistaDiFuori(testo, '', ['fisioterapia']);
    expect(frasiAlloStudio(testo, senza.map((v) => v.frase), NOI).testo).toBe(testo);
  });
});

describe('i servizi dello studio non sono mai l\'errore', () => {
  it('la regola elenca i servizi del Kit', () => {
    const r = regolaServiziDelloStudio(SERVIZI);
    expect(r).toContain('massoterapia clinica e sportiva');
    expect(r).toContain('mai un servizio dello studio');
    expect(regolaServiziDelloStudio([])).toBe('');
    expect(regolaServiziDelloStudio(undefined)).toBe('');
  });
});

describe('farmaci: la frase del medico anche nell\'ultima slide', () => {
  const carosello = () => ({
    titolo_carosello: 'Antinfiammatori e mal di schiena: cosa sapere',
    slides: [
      { numero: 1, tipo: 'cover', hook: 'Antinfiammatori e mal di schiena', sottotitolo: 'Cosa sapere' },
      { numero: 2, tipo: 'content', titolo: 'La spia', testo: 'Spegnere la spia non ripara il motore.' },
      { numero: 3, tipo: 'cta', testo_cta: 'Raccontaci il tuo caso.', bottone_cta: 'Commenta SCHIENA' },
    ],
    caption_instagram: 'Il mal di schiena è comune.\n\nCommenta SCHIENA e ti rispondiamo sul tuo caso.',
  });

  it('si aggiunge sopra il pulsante e si dice', () => {
    const { copia, correzioni } = rifinisci(carosello(), { sanitario: true, avviso: false, tema: 'Antinfiammatori per il mal di schiena' });
    // Revisione 16 (note v9): la chiusura e la didascalia non nominano il
    // farmaco, quindi la frase prende il soggetto («una terapia»).
    expect(copia.slides[2].testo_cta).toBe(`Raccontaci il tuo caso.\n${FRASE_MEDICO_CON_SOGGETTO}`);
    expect(copia.caption_instagram).toContain(FRASE_MEDICO_CON_SOGGETTO);
    expect(copia.caption_instagram).not.toContain(FRASE_MEDICO_FARMACI);
    expect(correzioni).toContain(`Il post parla di farmaci o presidi: ho aggiunto nell'ultima slide «${FRASE_MEDICO_CON_SOGGETTO}»`);
  });

  it('una volta sola, e niente con una slide sola o senza farmaci', () => {
    const una = ultimaSlideConFraseMedico(carosello(), 'antinfiammatori');
    expect(ultimaSlideConFraseMedico(una, 'antinfiammatori')).toBe(una);
    const singolo = { slides: [{ hook: 'Antinfiammatori' }], caption_instagram: '' };
    expect(ultimaSlideConFraseMedico(singolo, 'antinfiammatori')).toBe(singolo);
    const collo = carosello();
    expect(ultimaSlideConFraseMedico(collo, 'Collo rigido al mattino')).toBe(collo);
  });

  it('la regola del prompt lo chiede', () => {
    expect(regolaFarmaci('antinfiammatori')).toContain("nell'ultima slide");
  });
});

describe('parola della CTA sul contenuto finito', () => {
  const post = (titolo: string, hook: string) => ({ titolo_carosello: titolo, slides: [{ hook, sottotitolo: '' }], caption_instagram: '' });

  it('«Commenta DIETA» su un post che parla di carico cambia', () => {
    const p = parolaCoerente('DIETA', post('Carico e muscoli dopo i 50 anni', 'Perché il carico protegge le ginocchia'));
    expect(p).not.toBe('DIETA');
    expect(p).toBe('GINOCCHIO');
  });

  it('resta se il contenuto ne parla, o se titolo e copertina non danno di meglio', () => {
    expect(parolaCoerente('DIETA', post('La dieta che non pesa', 'Mangiare bene senza contare'))).toBe('DIETA');
    expect(parolaCoerente('COLLO', post('Collo rigido al mattino', 'Tre cose da sapere'))).toBe('COLLO');
    expect(parolaCoerente('SCHIENA', { slides: [] })).toBe('SCHIENA');
  });
});

describe('Trend: il nutrizionista dello studio solo se è nel Kit', () => {
  it('«curato dal nutrizionista dello studio» si toglie senza la nutrizione fra i servizi', async () => {
    const { ideaDaScartare, professionistaInventato } = await import('../ideeSicure.ts');
    const idea = 'Un carosello curato dal nutrizionista dello studio su cosa mangiare dopo l\'allenamento';
    expect(professionistaInventato(idea, 'fisioterapista', ['fisioterapia', 'massoterapia'])).not.toBeNull();
    expect(professionistaInventato(idea, 'fisioterapista', SERVIZI)).toBeNull();
    expect(ideaDaScartare(idea, { sanitario: true, kit: 'fisioterapista', servizi: ['fisioterapia'] })).toMatch(/nel tuo Brand Kit non c'è/);
    expect(ideaDaScartare(idea, { sanitario: true, kit: 'fisioterapista', servizi: SERVIZI })).toBeNull();
    // Senza il Kit il controllo non si fa (come prima).
    expect(ideaDaScartare(idea, { sanitario: true })).toBeNull();
  });
});
