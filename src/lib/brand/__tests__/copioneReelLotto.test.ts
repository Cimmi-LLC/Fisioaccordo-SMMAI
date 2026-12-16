import { describe, it, expect } from 'vitest';
import {
  captionConCautela, cautelaNellAzione, eSezione, citazioniNelParlato, doppioneDi, doppioniNelLotto, elencoNicchia,
  erroreDettoSubito, hashtagDiNicchia, parolaDellaCta, paroleSezioni, pezziDelloScript, sistemaAngoli,
  stimaTempoLotto, temaChiedeFattiStudio, testoReelPerArchivio, ultimiDaArchivio,
} from '../copioneReel';
import { FRASE_CAUTELA } from '../semaforo';

// Note revisione v4 del reparto social (27/11/2026), sezione Script reel.

const sez = (gancio: string, azione: string, cta: string, risposta = 'Il problema non nasce dove senti male.', spiegazione = 'I muscoli alla base del cranio irritano i nervi che salgono verso le tempie.') => [
  { nome: 'GANCIO', testo: gancio },
  { nome: 'RISPOSTA', testo: risposta },
  { nome: 'SPIEGAZIONE', testo: spiegazione },
  { nome: 'AZIONE', testo: azione },
  { nome: 'CTA', testo: cta },
];

describe('angoli del lotto', () => {
  it('tipi di gancio diversi, niente doppioni, parola della CTA diversa per ognuno', () => {
    const a = sistemaAngoli({
      angoli: [
        { tipo_gancio: 'domanda', titolo: 'Antidolorifici', gancio: 'Mal di testa dal collo e la pastiglia non basta?', azione: 'Gira piano la testa a destra e a sinistra prima di alzarti', parola_cta: 'collo' },
        { tipo_gancio: 'domanda', titolo: 'Errore del mattino', gancio: 'Fai un errore comune ogni mattina', errore: 'guardare il telefono a letto col collo piegato', azione: 'Tieni il telefono all\'altezza degli occhi per una settimana', parola_cta: 'COLLO' },
        { tipo_gancio: 'lista', titolo: 'Copia', gancio: 'Mal di testa dal collo e la pastiglia non basta mai?', azione: 'Altro gesto', parola_cta: 'TESTA' },
        { tipo_gancio: 'lista', titolo: 'Tre segnali', gancio: 'Tre segnali che il mal di testa parte dal collo', elenco: ['il collo rigido al mattino', 'il fastidio dopo ore al computer', 'la testa pesante la sera'], azione: 'Nota se peggiora dopo ore al computer', parola_cta: 'SEGNALI' },
      ],
    }, 3);
    expect(a).toHaveLength(3);
    expect(new Set(a.map((x) => x.tipo_gancio)).size).toBe(3);
    // Il secondo chiedeva di nuovo «domanda»: passa al primo tipo libero.
    expect(a[1].tipo_gancio).toBe('negativo');
    expect(a[1].errore).toContain('telefono');
    // COLLO ripetuto: resta vuota e lo script ne sceglie una sua.
    expect(a[0].parola_cta).toBe('COLLO');
    expect(a[1].parola_cta).toBe('');
    expect(a[2].titolo).toBe('Tre segnali');
  });

  it('oltre i cinque tipi si ricomincia il giro', () => {
    const raw = Array.from({ length: 7 }, (_, i) => ({ gancio: `Gancio numero ${i} su ${['schiena', 'collo', 'spalla', 'anca', 'piede', 'mano', 'gomito'][i]}`, azione: `Azione ${['cammina', 'respira', 'siediti', 'alzati', 'piega', 'ruota', 'stendi'][i]} piano`, parola_cta: `P${i}X` }));
    const a = sistemaAngoli(raw, 7);
    expect(a).toHaveLength(7);
    expect(new Set(a.slice(0, 5).map((x) => x.tipo_gancio)).size).toBe(5);
  });
});

describe('doppioni nel lotto', () => {
  const uno = pezziDelloScript(sez('Mal di testa che parte dal collo?', 'Domattina, prima di alzarti, gira piano la testa a destra e a sinistra.', 'Se ti riconosci, scrivimi COLLO nei commenti.'));
  const copia = pezziDelloScript(sez('Mal di testa che parte dal collo? Ascolta.', 'Prima di alzarti domattina gira la testa piano a destra e sinistra.', 'Scrivimi COLLO nei commenti e ti rispondo.'));
  const diverso = pezziDelloScript(sez('Tre segnali che il tuo mal di testa nasce dalla scrivania', 'Stasera alza lo schermo del computer all\'altezza degli occhi.', 'Scrivimi SCHERMO e ti mando come sistemarlo.',
    // PR #61: la spiegazione era quella degli altri due, e ora anche questo è un doppione.
    'Conta quanto resti fermo davanti al computer.', 'Con lo sguardo basso le spalle si chiudono e il collo lavora tutto il pomeriggio.'));

  it('la parola della CTA si legge in maiuscolo o dopo «scrivi»', () => {
    expect(parolaDellaCta('Se ti riconosci, scrivimi COLLO nei commenti')).toBe('COLLO');
    expect(parolaDellaCta('Scrivimi «spalla» nei commenti')).toBe('SPALLA');
  });

  it('cinque script uguali: dal secondo in poi sono doppioni', () => {
    const d = doppioniNelLotto([uno, copia, diverso, copia, uno]);
    expect(d.map((x) => x.indice)).toEqual([1, 3, 4]);
    expect(d[0].perche.join(' ')).toMatch(/gancio|azione|chiusura/);
  });

  it('uno script diverso passa', () => {
    expect(doppioneDi(diverso, [uno])).toEqual([]);
  });
});

describe('controlli sul testo', () => {
  it('le sezioni si riconoscono per parola intera: SPIEGAZIONE non è AZIONE', () => {
    expect(eSezione('SPIEGAZIONE', 'AZIONE')).toBe(false);
    expect(eSezione('AZIONE', 'AZIONE')).toBe(true);
    expect(eSezione('CHIUSURA + CTA', 'CTA')).toBe(true);
    expect(pezziDelloScript(sez('g', 'il gesto', 'c')).azione).toBe('il gesto');
  });

  it('«Errore da evitare» deve dire l\'errore entro la frase dopo', () => {
    const errore = 'girare il collo di scatto appena sveglio';
    expect(erroreDettoSubito(sez('Fai un errore comune ogni mattina.', 'x', 'y', 'Ti alzi e giri il collo di scatto appena sveglio.'), errore)).toBe(true);
    expect(erroreDettoSubito(sez('Fai un errore comune ogni mattina.', 'x', 'y', 'È una cosa che fanno tutti e non ci pensano.'), errore)).toBe(false);
    expect(erroreDettoSubito(sez('Gancio.', 'x', 'y'), '')).toBe(true);
  });

  it('trova le frasi dei pazienti incollate tra virgolette', () => {
    const c = citazioniNelParlato(sez('Ti svegli col collo bloccato?', 'Quando mi dici «mi si blocca il collo ogni mattina», io guardo le spalle.', 'Scrivimi COLLO'));
    expect(c).toHaveLength(1);
    expect(c[0].sezione).toBe('AZIONE');
    expect(citazioniNelParlato(sez('È un «falso allarme».', 'x', 'y'))).toEqual([]);
  });

  it('autotest a chi ha vertigini: la cautela finisce nella sezione AZIONE', () => {
    const s = sez('Vertigini quando ti alzi dal letto?', 'Prova da seduto: gira piano la testa a destra e nota cosa senti.', 'Scrivimi GIRO');
    const c = cautelaNellAzione(s);
    expect(c[3].testo.endsWith(FRASE_CAUTELA)).toBe(true);
    expect(c[0]).toEqual(s[0]);
    // Già con la cautela: non si tocca.
    expect(cautelaNellAzione(c)).toEqual(c);
    // v5: anche senza sintomi importanti un'azione per il paziente vuole la cautela
    // (mancava nel reel col tono Tecnico, che aveva lo stesso esercizio dell'Empatico).
    const tranquillo = sez('Collo rigido la mattina?', 'Gira piano la testa a destra.', 'Scrivimi COLLO');
    expect(cautelaNellAzione(tranquillo)[3].testo.endsWith(FRASE_CAUTELA)).toBe(true);
    // Niente azione per il paziente: non si tocca.
    const senzaAzione = sez('Collo rigido la mattina?', 'Spesso dipende dalle ore al computer.', 'Scrivimi COLLO');
    expect(cautelaNellAzione(senzaAzione)).toEqual(senzaAzione);
  });

  it('la cautela nella caption va prima della CTA', () => {
    const c = captionConCautela('Vertigini quando ti alzi?\n\nProva da seduto a girare piano la testa.\n\n👉 Scrivimi GIRO');
    const righe = c.split('\n');
    expect(righe.indexOf(FRASE_CAUTELA)).toBeLessThan(righe.findIndex((r) => r.startsWith('👉')));
  });

  it('riconosce i temi che chiedono fatti dello studio', () => {
    expect(temaChiedeFattiStudio('Cosa succede e quanto dura la prima visita')).toBe(true);
    expect(temaChiedeFattiStudio('Come si prenota una seduta')).toBe(true);
    expect(temaChiedeFattiStudio('Mal di testa che parte dal collo')).toBe(false);
  });

  it('parole per sezione: sommano l\'obiettivo e il gancio resta entro il quinto secondo', () => {
    for (const o of [75, 112, 150]) {
      const b = paroleSezioni(o);
      expect(b.gancio + b.risposta + b.spiegazione + b.azione + b.cta).toBe(o);
      expect(b.gancio).toBeLessThanOrEqual(13);
    }
  });
});

describe('hashtag di nicchia', () => {
  const kit = ['Fisioterapista', 'fisioterapia e riabilitazione', 'Terapia manuale', 'Cervicale', 'Riabilitazione sportiva'];

  it('niente parole del titolo né generici; #postura fuori se il brand non la dice', () => {
    const { hashtag, tolti } = hashtagDiNicchia(
      ['#peggiorano', '#perfetta', '#salute', '#benessere', '#postura', '#cervicale', '#malditesta', '#terapiamanuale', '#fisioterapia'],
      { kit, tema: 'Perché i mal di testa peggiorano la mattina', coseDaNonDire: ['postura'], sanitario: true },
    );
    // I quattro buoni restano nell'ordine; v5: sotto i cinque si riempie dal Kit.
    expect(hashtag.slice(0, 4)).toEqual(['cervicale', 'malditesta', 'terapiamanuale', 'fisioterapia']);
    expect(hashtag).toHaveLength(5);
    expect(tolti).toEqual(expect.arrayContaining(['peggiorano', 'perfetta', 'salute', 'benessere', 'postura']));
  });

  it('revisione v5: #salute esce anche se il Kit la nomina, il composto del Kit resta', () => {
    const { hashtag, tolti } = hashtagDiNicchia(['#salute', '#salutedelladonna', '#cervicale', '#fisioterapia'], { kit: [...kit, 'Salute della donna'], tema: 'collo' });
    expect(hashtag).not.toContain('salute');
    expect(hashtag).toContain('salutedelladonna');
    expect(tolti).toContain('salute');
  });

  it('con meno di tre hashtag si riempie dall\'elenco di nicchia', () => {
    const { hashtag } = hashtagDiNicchia(['#carbonara'], { kit, tema: 'Mal di schiena da scrivania' });
    expect(hashtag.length).toBeGreaterThanOrEqual(3);
    expect(hashtag.slice(0, 2)).toEqual(['maldischiena', 'schiena']);
    expect(hashtag).not.toContain('carbonara');
    expect(elencoNicchia(kit, 'Mal di schiena')).toEqual(expect.arrayContaining(['maldischiena', 'fisioterapista', 'cervicale']));
  });

  it('tema fuori mestiere confermato: le sue parole valgono', () => {
    const { hashtag } = hashtagDiNicchia(['#carbonara'], { kit, tema: 'La ricetta della carbonara perfetta', paroleDelTema: true });
    expect(hashtag).toContain('carbonara');
  });
});

describe('archivio e tempi', () => {
  it('lo script salvato si rilegge: gancio e chiusura per non ripetersi', () => {
    const testo = testoReelPerArchivio({
      titolo_reel: 'Collo e mal di testa',
      sezioni: sez('Mal di testa dal collo?', 'Gira piano la testa.', 'Scrivimi COLLO').map((x, i) => ({ ...x, timing: `${i}-${i + 1} s`, testo_a_schermo: 'a schermo' })),
      caption_instagram: 'Gancio\\n\\n👉 Scrivimi COLLO',
      hashtag_suggeriti: ['cervicale', '#malditesta'],
    });
    expect(testo).toContain('GANCIO (0-1 s)\nMal di testa dal collo?\nA schermo: a schermo');
    expect(testo).toContain('#cervicale #malditesta');
    const [u] = ultimiDaArchivio([{ title: 'Collo e mal di testa', content_text: testo, created_at: '2026-11-27T10:00:00Z' }]);
    expect(u.gancio).toBe('Mal di testa dal collo?');
    expect(u.cta).toBe('Scrivimi COLLO');
    expect(u.quando).toBe('reel del 27/11/2026');
  });

  it('la stima dei tempi cresce col numero di script', () => {
    expect(stimaTempoLotto(1)).toBe('da 20 secondi a un minuto');
    expect(stimaTempoLotto(10)).toBe('da 50 secondi a 2 minuti');
  });
});
