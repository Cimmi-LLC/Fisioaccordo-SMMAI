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
});
