// Note revisione v4 del reparto social (27/11/2026): Trend e Competitor.
import { describe, it, expect } from 'vitest';
import { avvisoTema, esempiPerTema, filtraIdee, ideaDaScartare, nicchiaDelKit, temaFuoriDaiServizi, testoDelKit } from '../ideeSicure';

const KIT = {
  nome_business: 'Studio Collo Sano',
  descrizione: 'Fisioterapia per cervicale e vertigini',
  servizi: ['Trattamento della cervicale', 'Riabilitazione vestibolare per le vertigini'],
  temi_chiave: ['cervicale', 'vertigini'],
  categorie: ['Fisioterapia', 'Salute e Benessere'],
  fatti_studio: 'La prima visita dura 50 minuti.',
};

describe('Brand Kit come testo e come nicchia', () => {
  it('il testo del Kit tiene servizi e fatti dello studio', () => {
    const t = testoDelKit(KIT);
    expect(t).toContain('Servizi: Trattamento della cervicale');
    expect(t).toContain('Fatti dello studio: La prima visita dura 50 minuti.');
    expect(testoDelKit(null)).toBe('');
  });

  it('il campo dei Trend parte dalla nicchia del Kit, non dal settore generico', () => {
    expect(nicchiaDelKit(KIT, 'fisioterapia e riabilitazione')).toBe('cervicale e vertigini');
    expect(nicchiaDelKit({ servizi: ['Tecar'] }, 'x')).toBe('tecar');
    expect(nicchiaDelKit({ categorie: ['Salute e Benessere'] }, 'fisioterapia e riabilitazione')).toBe('fisioterapia e riabilitazione');
  });

  // Prova dal vivo del 01/12/2026: con temi lunghi il campo diceva «storie di
  // successo: come i nostri e strategie di posizionamento: costruire».
  it('temi lunghi: la parte che dice il tema, mai tagliata a metà frase', () => {
    expect(nicchiaDelKit({ temi_chiave: [
      'Storie di successo: come i clienti hanno aumentato il fatturato',
      'Strategie di posizionamento: costruire autorevolezza nel settore',
    ] }, 'x')).toBe('storie di successo e strategie di posizionamento');
    expect(nicchiaDelKit({ temi_chiave: [
      'Cause e sintomi della cervicalgia',
      'Esercizi e consigli per prevenire il mal di testa da scrivania',
    ] }, 'x')).toBe('cause e sintomi della cervicalgia, esercizi e consigli');
    expect(nicchiaDelKit({ temi_chiave: ['Come gestire il dolore cervicale quando si lavora al computer tutto il giorno'] }, 'x'))
      .toBe('come gestire il dolore cervicale');
    expect(nicchiaDelKit({ servizi: ['Riabilitazione del ginocchio dopo la ricostruzione del legamento crociato'] }, 'x'))
      .toBe('riabilitazione del ginocchio');
    expect(nicchiaDelKit({ temi_chiave: ['Valutazione posturale globale computerizzata tridimensionale'] }, 'x'))
      .toBe('valutazione posturale globale computerizzata');
  });

  // Prova sui Kit veri del 01/12/2026: a 40 caratteri anche temi di una riga
  // perdevano la parola che li completa.
  it('un tema di una riga resta intero; due temi lunghi insieme lasciano il primo', () => {
    expect(nicchiaDelKit({ temi_chiave: ['Esercizi e consigli per prevenire il dolore al collo'] }, 'x'))
      .toBe('esercizi e consigli per prevenire il dolore al collo');
    expect(nicchiaDelKit({ temi_chiave: [
      'Esercizi di mobilità per il collo da fare in ufficio',
      'Come scegliere il cuscino giusto per la cervicale',
    ] }, 'x')).toBe('esercizi di mobilità per il collo da fare in ufficio');
    expect(nicchiaDelKit({ temi_chiave: ['Postura e lavoro al computer', 'Come scegliere il cuscino giusto per la cervicale'] }, 'x'))
      .toBe('postura e lavoro al computer, come scegliere il cuscino giusto per la cervicale');
  });

  it('etichette prima dei due punti, sigle, doppioni ed «ed»', () => {
    expect(nicchiaDelKit({ temi_chiave: ['Novità: tecarterapia per la spalla dolorosa'] }, 'x')).toBe('tecarterapia per la spalla dolorosa');
    expect(nicchiaDelKit({ servizi: ['ATM e bruxismo'] }, 'x')).toBe('ATM e bruxismo');
    expect(nicchiaDelKit({ temi_chiave: ['Cervicale: le cause', 'Cervicale: gli esercizi', 'Vertigini'] }, 'x')).toBe('cervicale e vertigini');
    expect(nicchiaDelKit({ temi_chiave: ['Cervicale', 'Emicrania'] }, 'x')).toBe('cervicale ed emicrania');
  });

  it('la nicchia non finisce mai con un articolo, una preposizione o una «e»', () => {
    const temi = [
      'Esercizi e consigli per prevenire il mal di testa',
      'Il mal di schiena cronico negli sportivi amatoriali over quaranta',
      'Postura corretta e benessere della colonna vertebrale per chi lavora seduto',
      'Dolore al collo e alle spalle di chi passa la giornata al telefono',
    ];
    for (const t of temi) {
      const n = nicchiaDelKit({ temi_chiave: [t] }, 'x');
      expect(n.length).toBeLessThanOrEqual(55);
      expect(n).not.toMatch(/\s(?:il|lo|la|i|gli|le|un|una|di|del|della|dei|delle|a|al|alla|alle|da|in|nel|con|per|e|ed|o|che|chi|come)$/i);
    }
  });
});

describe('tema fuori dai servizi o fuori mestiere', () => {
  it('pavimento pelvico non è fra i servizi di un Kit su cervicale e vertigini', () => {
    expect(temaFuoriDaiServizi('pavimento pelvico', KIT)).toBe(true);
    expect(avvisoTema('pavimento pelvico', KIT, 'fisioterapista')).toMatch(/non è fra i servizi/);
  });

  it('criptovalute non c\'entra col mestiere', () => {
    expect(avvisoTema('criptovalute', KIT, 'fisioterapista')).toMatch(/non c'entra con il tuo lavoro/);
  });

  it('i temi del Kit e quelli generici non hanno avvisi', () => {
    expect(avvisoTema('vertigine quando ti alzi', KIT)).toBeNull();
    expect(avvisoTema('fisioterapia e riabilitazione', KIT)).toBeNull();
    expect(avvisoTema('', KIT)).toBeNull();
  });
});

describe('idee che un sanitario non può pubblicare', () => {
  it('scarta le idee del test v4', () => {
    expect(ideaDaScartare('Storie di successo: "Ho ritrovato il sonno grazie alla fisioterapia"', { sanitario: true })).toMatch(/esito/);
    expect(ideaDaScartare('Regala benessere a Natale: il voucher fisioterapia', { sanitario: true })).toBe('è una promozione');
    expect(ideaDaScartare('Un sollievo rapido ed efficace per il collo', { sanitario: true })).toBe('promette un risultato');
    expect(ideaDaScartare('Il viaggio di un paziente dalla difficoltà al recupero', { sanitario: true })).toMatch(/esito/);
    expect(ideaDaScartare('Sviluppare un metodo proprietario', { sanitario: true })).toMatch(/metodo/);
    expect(ideaDaScartare('Collaborazioni con marchi di cuscini cervicali', { sanitario: true })).toMatch(/marchi/);
  });

  it('i casi dei pazienti anche quando si chiamano «casi studio» o «casi clinici» (prova del 01/12/2026)', () => {
    expect(ideaDaScartare('Approfondire casi studio reali (anonimizzati) dei pazienti', { sanitario: true })).toMatch(/esito/);
    expect(ideaDaScartare('Un caso clinico al mese: lombalgia in un runner', { sanitario: true })).toMatch(/esito/);
    expect(ideaDaScartare('Patient case study: back pain', { sanitario: true })).toMatch(/esito/);
    expect(ideaDaScartare('Nel caso di dolore notturno, quando chiamare il medico', { sanitario: true })).toBeNull();
  });

  it('tiene le idee informative e non tocca chi non è sanitario', () => {
    expect(ideaDaScartare('Perché il collo si irrigidisce davanti al computer', { sanitario: true })).toBeNull();
    expect(ideaDaScartare('Il voucher di Natale', { sanitario: false })).toBeNull();
  });

  it('filtraIdee divide e spiega', () => {
    const r = filtraIdee([{ idea: 'Cosa succede in visita' }, { idea: 'Prima visita gratis' }], (v) => v.idea, { sanitario: true });
    expect(r.tenute).toHaveLength(1);
    expect(r.tolte[0].motivo).toBe('è una promozione');
  });
});

describe('video di esempio per un tema', () => {
  const video = [
    { id: '1', handle: 'a', piattaforma: 'instagram', url: 'u1', views: 1000, outlier: 2, didascalia: 'Vertigini quando ti giri nel letto: cosa fare' },
    { id: '2', handle: 'b', piattaforma: 'tiktok', url: 'u2', views: 50000, outlier: 12, didascalia: 'Cervicale e mal di testa da scrivania' },
    { id: '3', handle: 'c', piattaforma: 'tiktok', url: 'u3', views: 90000, outlier: 30, didascalia: 'Ginocchio che scricchiola' },
  ];
  it('collega il tema ai video con parole in comune', () => {
    const e = esempiPerTema('Vertigini al risveglio', video);
    expect(e.map((x) => x.id)).toEqual(['1']);
    expect(e[0].argomento).toBe('Vertigini quando ti giri nel letto: cosa fare');
    expect(esempiPerTema('Pavimento pelvico', video)).toEqual([]);
    expect(esempiPerTema('cervicale e vertigini', video).map((x) => x.id)).toEqual(['2', '1']);
  });

  // Prova dal vivo del 01/12/2026 sui 300 video di fisioterapia della libreria.
  it('«Vertigini posizionali» porta ai video sulle vertigini, non a quelli che dicono «posizione» o «meglio»', () => {
    const libreria = [
      { id: 'dormire', handle: 'a', piattaforma: 'instagram', url: 'u1', views: 500000, outlier: 7.2, didascalia: 'La posizione migliore per dormire? Quella che ti fa riposare meglio #cuscino #sonno' },
      { id: 'ernia', handle: 'b', piattaforma: 'instagram', url: 'u2', views: 260000, outlier: 9.1, didascalia: 'Ernia lombare: come gestirla meglio tutti i giorni' },
      { id: 'vertigini', handle: 'c', piattaforma: 'tiktok', url: 'u3', views: 30000, outlier: 1.2, didascalia: 'Sintomi cervicali: vertigini, sbandamenti e nausea' },
    ];
    expect(esempiPerTema('Vertigini posizionali: capirle per gestirle meglio', libreria).map((x) => x.id)).toEqual(['vertigini']);
  });

  it('conta dove il video dice di cosa parla: una parola in fondo a una storia lunga non basta, gli hashtag sì', () => {
    const storia = 'Tre anni fa ho lasciato il lavoro in banca per seguire la mia passione, e ogni mattina mi chiedo ancora se ho fatto bene a cambiare strada. '
      + 'Poi mi ricordo il viaggio in treno di quel giorno e sorrido.';
    const conTag = 'Oggi vi mostro la routine che seguo ogni mattina appena sveglio, prima del caffè, da più di dieci anni, anche quando sono di corsa. '
      + 'Provatela e ditemi. #cervicale #viaggio';
    const libreria = [
      { id: 'storia', handle: 'x', piattaforma: 'instagram', url: 'u1', views: 900000, outlier: 40, didascalia: storia },
      { id: 'tag', handle: 'y', piattaforma: 'tiktok', url: 'u2', views: 1000, outlier: 1, didascalia: conTag },
    ];
    expect(esempiPerTema('Prevenire la cervicalgia durante i viaggi', libreria).map((x) => x.id)).toEqual(['tag']);
  });

  it('lo stesso video su Instagram e TikTok compare una volta', () => {
    const d = 'Collo rigido la mattina? Tre movimenti lenti da fare prima di alzarti dal letto';
    const libreria = [
      { id: 'ig', handle: 'studio.postura', piattaforma: 'instagram', url: 'u1', views: 40000, outlier: 1.8, durata_s: 35.4, didascalia: d },
      { id: 'tt', handle: 'studio.postura', piattaforma: 'tiktok', url: 'u2', views: 30000, outlier: 1.7, durata_s: 35, didascalia: d },
      { id: 'altro', handle: 'z', piattaforma: 'instagram', url: 'u3', views: 1000, outlier: 1, didascalia: 'Esercizio veloce per collo e spalle' },
    ];
    expect(esempiPerTema('Il freddo e il tuo collo', libreria).map((x) => x.id)).toEqual(['ig', 'altro']);
  });
});
