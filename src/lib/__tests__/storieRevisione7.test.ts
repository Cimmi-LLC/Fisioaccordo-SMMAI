// Revisione v7 (08/12/2026), sezione «Storie»: titoli dei lotti precedenti da
// non ripetere, titolo uguale all'etichetta, nutrizionista e servizi dello
// studio come nei post.
import { describe, it, expect } from 'vitest';
import { promptBlocco, regoleDelloStudio, rifinisciStorie, titoliDeiLotti, titoloSenzaEtichetta, type ClienteStorie, type Storia } from '../storiePrompt';
import { righeStoria } from '../storieSemaforo';

const cliente: ClienteStorie = {
  name: 'Studio Prova',
  kit: { servizi: ['fisioterapia', 'nutrizione clinica', 'massoterapia'], persona_scrittura: 'noi' } as ClienteStorie['kit'],
};

describe('titoli dei lotti precedenti', () => {
  const lotti = [
    { source_type: 'topic', created_at: '2026-12-01T10:00:00Z', stories: [
      { headline: 'Mobilità della spalla', cardType: 'normal' },
      { headline: 'Dove avverti più tensione posturale?', cardType: 'quiz_domanda' },
      { headline: 'Cosa ne pensiamo', cardType: 'quiz_risposta' },
    ] },
    { source_type: 'topic', created_at: '2026-12-08T10:00:00Z', stories: [
      { headline: 'Il collo al mattino', cardType: 'normal' },
      { headline: 'Mobilità della spalla!', cardType: 'normal' },
    ] },
    { source_type: 'reviews', created_at: '2026-12-09T10:00:00Z', stories: [{ headline: 'Recensione', cardType: 'normal' }] },
  ];

  it('dal più recente, senza doppioni, senza le seconde card dei quiz né i lotti di recensioni', () => {
    expect(titoliDeiLotti(lotti)).toEqual(['Il collo al mattino', 'Mobilità della spalla!', 'Dove avverti più tensione posturale?']);
    expect(titoliDeiLotti(lotti, 1)).toEqual(['Il collo al mattino', 'Mobilità della spalla!']);
    expect(titoliDeiLotti(null)).toEqual([]);
  });

  it('entrano nel prompt con la regola di non riusarli', () => {
    const p = promptBlocco({ cliente, compiti: [{ tipo: 'curiosita' }], titoliUsati: ['Mobilità della spalla'] });
    expect(p).toContain('TITOLI GIÀ USATI NELLE STORIE DI QUESTO BRAND');
    expect(p).toContain('- Mobilità della spalla');
    expect(promptBlocco({ cliente, compiti: [{ tipo: 'curiosita' }] })).not.toContain('TITOLI GIÀ USATI');
  });
});

describe('il titolo non ripete l\'etichetta', () => {
  it('i due casi delle prove', () => {
    expect(titoloSenzaEtichetta({ type: 'sapevi_che', headline: 'Lo sapevi che...', text: 'Il collo regge circa cinque chili di testa.' }))
      .toBe('Il collo regge circa cinque chili di testa');
    expect(titoloSenzaEtichetta({ type: 'mito_verita', headline: 'Mito o Verità sulla cervicale', text: 'Si dice che il freddo blocchi il collo.' }))
      .toBe('Si dice che il freddo blocchi il collo');
  });

  it('con abbastanza testo dopo l\'etichetta tiene quello', () => {
    expect(titoloSenzaEtichetta({ type: 'sapevi_che', headline: 'Lo sapevi che il collo pesa cinque chili?', text: '' })).toBe('Il collo pesa cinque chili');
    expect(titoloSenzaEtichetta({ type: 'mito_verita', headline: 'Mito o verità: il freddo blocca il collo?', text: '' })).toBe('Il freddo blocca il collo?');
    expect(titoloSenzaEtichetta({ type: 'curiosita', headline: 'Curiosità: perché il collo scrocchia', text: '' })).toBe('Perché il collo scrocchia');
  });

  it('non tocca i titoli buoni né i quiz', () => {
    expect(titoloSenzaEtichetta({ type: 'sapevi_che', headline: 'Il collo regge cinque chili', text: '' })).toBeNull();
    expect(titoloSenzaEtichetta({ type: 'consiglio', headline: 'Consiglio per la schiena in auto', text: '' })).toBeNull();
    expect(titoloSenzaEtichetta({ type: 'quiz', cardType: 'quiz_domanda', headline: 'Lo sapevi che?', text: '' })).toBeNull();
  });

  it('se non c\'è niente con cui sostituirlo dà stringa vuota (lo segnala il semaforo)', () => {
    expect(titoloSenzaEtichetta({ type: 'mito_verita', headline: 'Mito o Verità?', text: 'Sì.' })).toBe('');
  });

  it('rifinisciStorie lo corregge e lo dice; il semaforo segnala quello scritto a mano', () => {
    const prima: Storia & { corretto?: string[] } = { type: 'sapevi_che', cardType: 'normal', typeLabel: 'Lo sapevi che', emoji: '', photoQuery: null, headline: 'Lo sapevi che...', text: 'Il collo regge circa cinque chili di testa.' };
    const [s] = rifinisciStorie([prima], cliente);
    expect(s.headline).toBe('Il collo regge circa cinque chili di testa');
    expect(s.corretto?.some((x) => x.includes('ripeteva l\'etichetta'))).toBe(true);
    const righe = righeStoria({ type: 'mito_verita', cardType: 'normal', headline: 'Mito o Verità sulla cervicale', text: 'Si dice che il freddo blocchi il collo.' }, { cliente });
    const fatti = righe.find((r) => r.id === 'fatti');
    expect(fatti?.voci.some((v) => v.perche.includes('ripete l\'etichetta'))).toBe(true);
  });
});

describe('professionisti e servizi dello studio nelle storie', () => {
  it('nutrizione e massoterapia fra i servizi: tutte e due le regole', () => {
    const r = regoleDelloStudio(cliente);
    expect(r).toContain('nutrizionista del nostro studio');
    expect(r).toContain("I SERVIZI DELLO STUDIO NON SONO MAI L'ERRORE");
    expect(promptBlocco({ cliente, compiti: [{ tipo: 'consiglio' }] })).toContain("I SERVIZI DELLO STUDIO NON SONO MAI L'ERRORE");
  });

  it('il nutrizionista che scrive per sé non rimanda a sé stesso; senza servizi niente', () => {
    const nutrizionista: ClienteStorie = { ...cliente, profession: { label: 'Nutrizionista', settore: 'nutrizione', clientePlurale: 'pazienti' } };
    expect(regoleDelloStudio(nutrizionista)).not.toContain('nutrizionista del nostro studio');
    expect(regoleDelloStudio({ name: 'Vuoto' })).toBe('');
  });
});
