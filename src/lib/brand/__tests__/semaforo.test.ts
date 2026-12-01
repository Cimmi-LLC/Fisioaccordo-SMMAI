import { describe, it, expect } from 'vitest';
import {
  alSingolare, anniSbagliati, autotestSenzaCautela, avvisiSemaforo, consigliAssoluti, conCautela, eAlPlurale,
  esitiInRecensione, fattiNonNelKit, giaDetto, hashtagSicuri, promozioniSanitarie, regolaFattiStudio, regolaTono,
  semaforo, soloIniziali, tagliaEsito, temaFuoriMestiere,
} from '../semaforo';

// Tutti gli esempi vengono dalle note revisione v4 del reparto social (27/11/2026).

describe('promozioni sanitarie', () => {
  it('ferma lo script Black Friday del test', () => {
    const t = "Ho un'offerta imperdibile per te: prima visita gratuita e 30% di sconto su dieci sedute. Valida solo fino a domenica. Scrivi BLACKFRIDAY.";
    const v = promozioniSanitarie(t);
    const testi = v.map((x) => x.perche).join(' ');
    expect(testi).toMatch(/gratis/);
    expect(testi).toMatch(/sconto/);
    expect(testi).toMatch(/scadenza/);
    expect(v.every((x) => x.proposta)).toBe(true);
  });

  it('ferma il tema scritto dal reparto', () => {
    const v = promozioniSanitarie('Offerta Black Friday: prima visita gratis e -30% sul pacchetto da 10 sedute, solo fino a domenica');
    expect(v.length).toBeGreaterThanOrEqual(3);
  });

  it('lascia stare un testo informativo', () => {
    expect(promozioniSanitarie('In visita guardiamo come muovi il collo e ti spiego da dove nasce il dolore. Per prenotare scrivimi.')).toEqual([]);
  });

  it('una guida gratuita non è una prestazione gratis', () => {
    expect(promozioniSanitarie('Commenta COLLO e ti mando la guida gratuita con 3 esercizi.')).toEqual([]);
  });
});

describe('recensioni con esiti', () => {
  it('trova la recensione di prova e quelle vere segnate', () => {
    expect(esitiInRecensione('Mi ha guarito in due sedute, il mal di testa è sparito per sempre')).not.toEqual([]);
    expect(esitiInRecensione('Bravissima, ha risolto il mio problema in sole 3 sedute')).not.toEqual([]);
    expect(esitiInRecensione('Sono rinata!')).not.toEqual([]);
  });

  it('lascia stare una recensione sull\'esperienza', () => {
    expect(esitiInRecensione('Molto gentile, mi ha spiegato tutto con calma e lo studio è pulitissimo.')).toEqual([]);
  });

  it('propone la frase senza l\'esito', () => {
    expect(tagliaEsito('Molto professionale e attenta, mi ha guarito in due sedute')).toBe('Molto professionale e attenta');
  });

  it('solo iniziali', () => {
    expect(soloIniziali('Maria Rossi')).toBe('M. R.');
  });
});

describe('consigli assoluti e cautele', () => {
  it('trova «butta il collare» e i toni allarmistici', () => {
    const v = consigliAssoluti('Quindi: butta il collare. Non immobilizzare il collo ai primi dolori. Stare così è un disastro.');
    expect(v.some((x) => /collare/.test(x.frase))).toBe(true);
    expect(v.some((x) => /allarmistico/.test(x.perche))).toBe(true);
    expect(v[0].proposta).toMatch(/medico/);
  });

  it('autotest su vertigini senza cautela', () => {
    const t = 'Hai vertigini quando ti alzi? Prova questo: gira piano la testa a destra e a sinistra. Se peggiora è un indizio del tuo collo.';
    expect(autotestSenzaCautela(t)).toHaveLength(1);
    expect(autotestSenzaCautela(conCautela(t))).toEqual([]);
  });

  it('esercizio sul collo senza sintomi importanti: niente cautela obbligatoria', () => {
    expect(autotestSenzaCautela('Prova questo domattina: gira piano la testa a destra e a sinistra.')).toEqual([]);
  });
});

describe('fatti e date', () => {
  it('«la prima visita dura un\'ora» non sta nel Kit', () => {
    const v = fattiNonNelKit('La prima visita dura un\'ora e ti spiego tutto.', 'Studio di fisioterapia a Roma. Cervicale e vertigini.');
    expect(v).toHaveLength(1);
    expect(v[0].perche).toMatch(/È vero\?/);
  });

  it('lo stesso numero scritto nel Kit passa', () => {
    expect(fattiNonNelKit('La prima visita dura 45 minuti.', 'Fatti: prima visita di 45 minuti, si prenota su WhatsApp.')).toEqual([]);
  });

  it('«iniziare il 2024» scritto a fine novembre 2026', () => {
    const v = anniSbagliati('Non farti trovare impreparato: iniziare il 2024 con il collo libero.', new Date(2026, 10, 27));
    expect(v).toHaveLength(1);
    expect(v[0].proposta).toMatch(/2027/);
  });

  it('uno studio del 2019 va bene', () => {
    expect(anniSbagliati('Uno studio del 2019 ha osservato 200 persone.', new Date(2026, 10, 27))).toEqual([]);
  });

  it('senza fatti il prompt vieta i numeri sullo studio', () => {
    expect(regolaFattiStudio('')).toMatch(/NON scrivere durata della visita/);
    expect(regolaFattiStudio('Prima visita 45 minuti')).toMatch(/Prima visita 45 minuti/);
  });
});

describe('hashtag', () => {
  it('#postura esce se «postura» è fra le cose da non dire', () => {
    const h = hashtagSicuri(['#postura', '#cervicale', '#maldischiena', 'collo'], { coseDaNonDire: ['postura', 'mal di schiena'] });
    expect(h.tenuti).toEqual(['#cervicale', 'collo']);
    expect(h.tolti).toEqual(['#postura', '#maldischiena']);
  });

  it('per i sanitari via le promozioni e le guarigioni', () => {
    expect(hashtagSicuri(['blackfriday', 'guarigione', 'fisioterapia'], { sanitario: true }).tenuti).toEqual(['fisioterapia']);
  });
});

describe('persona Io', () => {
  it('le CTA del Kit al singolare', () => {
    expect(alSingolare('Chiamaci per una valutazione')).toBe('Chiamami per una valutazione');
    expect(alSingolare('Scopri il nostro trattamento')).toBe('Scopri il mio trattamento');
    expect(alSingolare('Contattaci per maggiori informazioni')).toBe('Contattami per maggiori informazioni');
    expect(alSingolare('Vieni a trovarci nel nostro studio')).toBe('Vieni a trovarmi nel mio studio');
    expect(eAlPlurale('Prenota una valutazione')).toBe(false);
  });
});

describe('già detto', () => {
  it('stesso stampo d\'apertura', () => {
    const v = giaDetto(
      { gancio: 'La cosa peggiore che fai per il dolore cervicale' },
      [{ gancio: 'La cosa peggiore per la cervicale alla scrivania', titolo: 'Scrivania e cervicale', quando: 'ieri' }],
    );
    expect(v).toHaveLength(1);
  });

  it('stessa chiusura', () => {
    const v = giaDetto({ titolo: 'Vertigini al risveglio', cta: 'Scrivimi COLLO' }, [{ titolo: 'Collo e pc', cta: 'scrivimi collo' }]);
    expect(v.some((x) => /Stessa chiusura/.test(x.perche))).toBe(true);
  });
});

describe('tono di voce', () => {
  it('ogni tono ha regole diverse e un esempio', () => {
    expect(regolaTono('tecnico')).toMatch(/suboccipitali/);
    expect(regolaTono('informale')).not.toBe(regolaTono('empatico'));
  });
});

describe('semaforo', () => {
  it('cinque righe, verdi su un testo pulito', () => {
    const r = semaforo('In visita guardiamo come muovi il collo.', { sanitario: true, fonti: '', oggi: new Date(2026, 10, 27) });
    expect(r.map((x) => x.id)).toEqual(['promesse', 'fatti', 'cautele', 'foto', 'gia_detto']);
    expect(r.every((x) => x.verde)).toBe(true);
  });

  it('gialle sui casi del test', () => {
    const t = 'Prima visita gratis! Butta il collare. La visita dura un\'ora.';
    const r = semaforo(t, { sanitario: true, fonti: 'cervicale', coseDaNonDire: ['postura'] });
    expect(r.find((x) => x.id === 'promesse')!.verde).toBe(false);
    expect(r.find((x) => x.id === 'fatti')!.verde).toBe(false);
    expect(r.find((x) => x.id === 'cautele')!.verde).toBe(false);
    expect(avvisiSemaforo(t, { sanitario: true, fonti: 'cervicale' }).length).toBeGreaterThanOrEqual(3);
  });
});

describe('pertinenza', () => {
  it('ricetta e criptovalute fuori mestiere', () => {
    expect(temaFuoriMestiere('La ricetta della carbonara perfetta', 'Fisioterapia, cervicale, vertigini')).toBe(true);
    expect(temaFuoriMestiere('Investire in criptovalute', 'Fisioterapia')).toBe(true);
  });

  it('il pavimento pelvico non è fuori mestiere', () => {
    expect(temaFuoriMestiere('Riabilitazione del pavimento pelvico dopo il parto', 'Fisioterapia, cervicale')).toBe(false);
  });
});
