import { describe, expect, it } from 'vitest';
import {
  avvisiDoppioni, avvisiRecensione, avvisiStoria, briefStorie, compitiDelLotto, LATI_DEL_TEMA, esitiDellaRecensione, fuoriNicchia,
  normalizzaBlocco, promptBlocco, recensioneSenzaEsiti, rifinisciLotto, testoDelKit, type ClienteStorie,
} from '../storiePrompt';
import { REGOLA_SEMAFORO } from '../brand/semaforo';
import { REGOLA_CLAIM } from '../brand/metodoCopy';
import { soloIniziali } from '../brand/semaforo';

const studio: ClienteStorie = {
  name: 'Studio Cervicale',
  city: 'Ancona',
  tone: 'amichevole',
  focus: 'cervicale e vertigini',
  sanitario: true,
  coseDaNonDire: ['postura'],
  kit: {
    descrizione: 'Studio di fisioterapia per cervicale e vertigini',
    target_pazienti: 'Impiegati 35-55 con il collo rigido',
    servizi: ['Trattamento della cervicale', 'Riabilitazione vestibolare'],
    temi_chiave: ['collo rigido', 'vertigini'],
    frasi_pazienti: ['Mi gira la testa quando mi alzo', 'Ho il collo di legno', 'Non riesco a girarmi in macchina'],
    convinzione_da_ribaltare: 'Le vertigini vengono sempre dall\'orecchio',
    vantaggi_competitivi: ['Risolviamo definitivamente il dolore', 'Visita di un\'ora'],
    fatti_studio: 'La prima visita dura un\'ora.',
  },
};

describe('compiti del lotto (frasi dei pazienti e convinzione su tutto il lotto)', () => {
  it('le frasi dei pazienti sono sparse su tutto il lotto, non solo in un quiz', () => {
    const c = compitiDelLotto(18, ['quiz', 'consiglio', 'mito_verita'], studio);
    const conFrase = c.map((x, i) => (x.spunto?.includes('parole di un paziente') ? i : -1)).filter((i) => i >= 0);
    expect(conFrase).toHaveLength(3);
    expect(Math.max(...conFrase)).toBeGreaterThanOrEqual(6);
    expect(c.some((x) => x.spunto?.includes('ribalta la convinzione') && x.tipo === 'mito_verita')).toBe(true);
  });
  it('tipologie a rotazione; le storie senza spunto prendono un tema dello studio', () => {
    const c = compitiDelLotto(6, ['consiglio', 'curiosita'], { ...studio, kit: { ...studio.kit, frasi_pazienti: [], convinzione_da_ribaltare: '' } });
    expect(c.map((x) => x.tipo)).toEqual(['consiglio', 'curiosita', 'consiglio', 'curiosita', 'consiglio', 'curiosita']);
    expect(c.every((x) => x.spunto?.startsWith('tema:'))).toBe(true);
  });
  it('con un argomento scelto non si aggiungono temi diversi, ma ogni storia ne prende un lato', () => {
    const c = compitiDelLotto(3, ['consiglio'], { ...studio, kit: {} }, 'vertigini al risveglio');
    expect(c.some((x) => x.spunto?.includes('tema:'))).toBe(false);
    expect(new Set(c.map((x) => x.spunto)).size).toBe(3);
  });
  it('14 storie su un argomento: mai la stessa tipologia con lo stesso lato in due blocchi (prova dal vivo del 01/12/2026)', () => {
    const tipi = ['quiz', 'curiosita', 'mito_verita', 'consiglio', 'sapevi_che', 'domanda_aperta', 'mini_esercizio', 'cosa_succede_visita'];
    const c = compitiDelLotto(14, tipi, { ...studio, kit: {} }, 'mal di testa che parte dal collo');
    const miti = c.filter((x) => x.tipo === 'mito_verita');
    expect(miti).toHaveLength(2);
    expect(miti[0].spunto).not.toBe(miti[1].spunto);
    const coppie = c.map((x) => x.tipo + '|' + x.spunto);
    expect(new Set(coppie).size).toBe(c.length);
    expect(LATI_DEL_TEMA.length).toBeGreaterThanOrEqual(10);
  });
});

describe('doppioni nel lotto', () => {
  it('segna la seconda storia con lo stesso titolo, non le risposte dei quiz', () => {
    const a = avvisiDoppioni([
      { headline: 'Mal di testa: è solo stress?', cardType: 'normal' },
      { headline: 'Risposta: B', cardType: 'quiz_risposta' },
      { headline: 'Risposta: B', cardType: 'quiz_risposta' },
      { headline: 'Mal di testa: e solo stress', cardType: 'normal' },
    ]);
    expect(a[0]).toEqual([]);
    expect(a[2]).toEqual([]);
    expect(a[3][0]).toMatch(/storia 1/);
  });
});

describe('prompt di un blocco', () => {
  const p = promptBlocco({ cliente: studio, compiti: compitiDelLotto(6, ['quiz', 'consiglio'], studio), tema: '', blocco: 1, totaleBlocchi: 3, oggi: new Date(2026, 11, 1) });

  it('chiede esattamente le storie del blocco e dice quale blocco è', () => {
    expect(p).toMatch(/ESATTAMENTE 6 storie/);
    expect(p).toMatch(/blocco 2 di 3/);
  });
  it('porta le regole comuni: claim, semaforo, data, fatti dello studio', () => {
    expect(p).toContain(REGOLA_CLAIM);
    expect(p).toContain(REGOLA_SEMAFORO);
    expect(p).toMatch(/Oggi è il 1 dicembre 2026/);
    expect(p).toMatch(/La prima visita dura un'ora/);
  });
  it('titoli senza promessa e senza esclamativi, nicchia dello studio', () => {
    expect(p).toMatch(/Mai un esito o una promessa/);
    expect(p).toMatch(/Niente punti esclamativi/);
    expect(p).toMatch(/niente schiena per uno studio di cervicale/);
  });
  it('stessi campi del brief dei caroselli; le promesse del Kit non entrano come prove', () => {
    const b = briefStorie(studio);
    expect(b).toMatch(/Mi gira la testa quando mi alzo/);
    expect(b).toMatch(/Le vertigini vengono sempre dall'orecchio/);
    expect(b).toMatch(/Riabilitazione vestibolare/);
    expect(b).not.toMatch(/Risolviamo definitivamente/);
  });
  it('l\'argomento scelto orienta tutte le storie', () => {
    const conTema = promptBlocco({ cliente: studio, compiti: [{ tipo: 'consiglio' }], tema: 'vertigini al risveglio' });
    expect(conTema).toMatch(/ARGOMENTO SCELTO[\s\S]*vertigini al risveglio/);
  });
  it('«Cosa succede in visita» al posto di «Prima e Dopo»', () => {
    const v = promptBlocco({ cliente: studio, compiti: [{ tipo: 'cosa_succede_visita' }] });
    expect(v).toMatch(/cosa_succede_visita: cosa succede in visita/);
    expect(v).not.toMatch(/prima_dopo/);
  });
  it('senza fatti dello studio: niente numeri sullo studio', () => {
    const senza = promptBlocco({ cliente: { ...studio, kit: { ...studio.kit, fatti_studio: undefined } }, compiti: [{ tipo: 'consiglio' }] });
    expect(senza).toMatch(/NON scrivere durata della visita/);
  });
});

describe('normalizzaBlocco', () => {
  it('etichetta ed emoji dalla tipologia, tipologie non scelte fuori, quiz senza foto', () => {
    const out = normalizzaBlocco([
      { type: 'consiglio', headline: 'Il collo al mattino', text: 'a', photoQuery: 'stiff neck' },
      { type: 'quiz', cardType: 'quiz_domanda', typeLabel: '', headline: 'Domanda?', text: 'A. x\nB. y', photoQuery: 'neck' },
      { type: 'yoga', headline: 'x', text: 'y' },
    ], ['consiglio', 'quiz']);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ typeLabel: 'Consiglio', emoji: '🌿', photoQuery: 'stiff neck' });
    expect(out[1]).toMatchObject({ type: 'quiz', typeLabel: 'Quiz', photoQuery: null });
  });
  it('lotto: un solo esclamativo', () => {
    const l = rifinisciLotto([{ headline: 'A!' }, { headline: 'B!' }]);
    expect(l.map((s) => s.headline)).toEqual(['A!', 'B']);
  });
});

describe('semaforo sulle storie', () => {
  it('titolo con promessa e tema fuori nicchia finiscono fra le cose da rivedere', () => {
    const a = avvisiStoria({ headline: 'Sollievo rapido per il collo!', text: 'Un esercizio per la schiena: 10 ripetizioni.' }, studio);
    expect(a.some((x) => x.startsWith('Titolo:'))).toBe(true);
    expect(a.some((x) => /schiena/.test(x))).toBe(true);
  });
  it('promozioni e cose del brand passano dal semaforo comune', () => {
    const a = avvisiStoria({ headline: 'Il collo', text: 'Prima visita gratis solo fino a domenica. Cura la postura.' }, studio);
    expect(a.some((x) => /promozional/.test(x))).toBe(true);
    expect(a.some((x) => /postura/.test(x))).toBe(true);
  });
  it('un numero sullo studio che non è nel Kit si segnala; quello nel Kit no', () => {
    expect(avvisiStoria({ headline: 'La visita', text: 'La prima visita dura 45 minuti.' }, studio).some((x) => /Fatti/.test(x))).toBe(true);
    expect(avvisiStoria({ headline: 'La visita', text: 'La prima visita dura un\'ora.' }, studio).some((x) => /Fatti/.test(x))).toBe(false);
  });
  it('fuori nicchia: solo se il Kit nomina parti del corpo', () => {
    expect(fuoriNicchia('esercizio per la schiena', testoDelKit(studio))).toEqual(['schiena']);
    expect(fuoriNicchia('esercizio per la schiena', 'studio di nutrizione')).toEqual([]);
  });
  it('una parte del corpo usata come riferimento del gesto non è fuori nicchia (prova dal vivo del 01/12/2026)', () => {
    const kit = testoDelKit(studio);
    expect(fuoriNicchia('Esercizio per il collo\n1. Siedi dritto, spalle rilassate.\n2. Inclina lentamente la testa verso la spalla.', kit)).toEqual([]);
    expect(fuoriNicchia('Rilassa le spalle e porta il mento indietro.', kit)).toEqual([]);
    expect(fuoriNicchia('Rinforza le spalle con un elastico.', kit)).toEqual(['spalla']);
    expect(fuoriNicchia('Il dolore alla spalla quando alzi il braccio.', kit)).toEqual(['spalla', 'braccio']);
  });
});

describe('recensioni (revisione v4, bloccante)', () => {
  const prova = 'Mi ha guarito in due sedute, il mal di testa è sparito per sempre';
  it('la recensione di prova è gialla', () => {
    expect(esitiDellaRecensione(prova).length).toBeGreaterThan(0);
    expect(avvisiRecensione(prova, studio).some((x) => /esito/.test(x))).toBe(true);
  });
  it('il taglio toglie l\'esito e tiene l\'esperienza', () => {
    const t = recensioneSenzaEsiti('Dottoressa gentilissima e molto preparata. Ha risolto il mio problema in sole 3 sedute.');
    expect(t).toMatch(/gentilissima/);
    expect(t).not.toMatch(/sedute|risolto/);
  });
  it('se dopo il taglio non resta niente, stringa vuota', () => {
    expect(recensioneSenzaEsiti(prova)).toBe('');
  });
  it('solo iniziali', () => {
    expect(soloIniziali('Maria Rossi')).toBe('M. R.');
  });
});
