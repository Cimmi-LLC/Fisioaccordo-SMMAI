import { describe, it, expect, vi, beforeEach } from 'vitest';

const invoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } } }));

import { analisiDaRiusare, improntaDelSito, ricordaAnalisi, somiglianza, stessaSostanza, VERSIONE_ANALISI } from '../analisiStabile';
import { risultatoAnalisi, vociDelConfronto, vociSoloRiformulate } from '@/lib/analisiSito';
import { analizzaIlBrand } from '@/services/siteAnalysis';
import { EMPTY_BRAND, type BrandProfile } from '@/types/brand';

// Revisione v7 (08/12/2026): «due analisi dello stesso sito danno testi
// diversi (mission e descrizione riscritte da capo)». Sito e testi inventati.

const sito = {
  title: 'Studio Prova Fisioterapia',
  bodyText: 'Studio di fisioterapia a Collinara. Ci occupiamo di cervicale e vertigini.',
  contattiTesto: 'Via delle Prove 3, 65100 Collinara. Orari: dal lunedì al venerdì 9-19.',
  cssColors: ['#1a5fb4', '#26a269'],
  logoUrl: 'https://studio-prova.example/logo.png',
  pagine: [{ titolo: 'Servizi', testo: 'Tecarterapia, massoterapia, esercizio terapeutico.' }],
};

describe('improntaDelSito', () => {
  it('stessa lettura, stessa impronta, anche con spazi e maiuscole diversi', () => {
    const a = improntaDelSito(sito);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(improntaDelSito({ ...sito, bodyText: `  ${sito.bodyText.toUpperCase()}\n` })).toBe(a);
  });

  it('cambia se cambia il testo, una pagina, i colori o il logo', () => {
    const a = improntaDelSito(sito);
    expect(improntaDelSito({ ...sito, bodyText: `${sito.bodyText} Anche pavimento pelvico.` })).not.toBe(a);
    expect(improntaDelSito({ ...sito, pagine: [{ titolo: 'Servizi', testo: 'Tecarterapia.' }] })).not.toBe(a);
    expect(improntaDelSito({ ...sito, cssColors: ['#000000'] })).not.toBe(a);
    expect(improntaDelSito({ ...sito, logoUrl: 'https://studio-prova.example/logo-nuovo.png' })).not.toBe(a);
  });

  it('i campi che non vanno al modello non contano', () => {
    expect(improntaDelSito({ ...sito, logoDataUrl: 'data:image/png;base64,AAAA', success: true })).toBe(improntaDelSito(sito));
    expect(improntaDelSito(null)).toBe('');
  });
});

describe('analisiDaRiusare', () => {
  const adesso = new Date('2026-12-08T10:00:00Z');
  const risposta = { brandProfile: { mission: 'Seguire ogni paziente da vicino.' } };
  const ricordata = ricordaAnalisi('abc', risposta, new Date('2026-12-03T10:00:00Z'));

  it('stessa impronta e versione, entro 30 giorni: la risposta di prima', () => {
    expect(ricordata.versione).toBe(VERSIONE_ANALISI);
    expect(analisiDaRiusare(ricordata, 'abc', adesso)).toEqual(risposta);
  });

  it('sito cambiato, versione vecchia, troppo vecchia o rovinata: null', () => {
    expect(analisiDaRiusare(ricordata, 'def', adesso)).toBeNull();
    expect(analisiDaRiusare({ ...ricordata, versione: VERSIONE_ANALISI - 1 }, 'abc', adesso)).toBeNull();
    expect(analisiDaRiusare(ricordata, 'abc', new Date('2027-01-10T10:00:00Z'))).toBeNull();
    expect(analisiDaRiusare({ ...ricordata, quando: 'ieri' }, 'abc', adesso)).toBeNull();
    expect(analisiDaRiusare('niente', 'abc', adesso)).toBeNull();
    expect(analisiDaRiusare(ricordata, '', adesso)).toBeNull();
  });
});

describe('stessaSostanza', () => {
  it('lo stesso testo con poche parole cambiate è la stessa cosa', () => {
    const prima = 'Studio di fisioterapia a Collinara specializzato in cervicale e vertigini, con percorsi personalizzati.';
    const dopo = 'Studio di fisioterapia specializzato nel trattamento di cervicale e vertigini a Collinara, con percorsi personalizzati.';
    expect(somiglianza(prima, dopo)).toBeGreaterThanOrEqual(0.7);
    expect(stessaSostanza(dopo, prima)).toBe(true);
  });

  it('un testo che dice altro no', () => {
    expect(stessaSostanza('Studio di fisioterapia a Collinara per cervicale e vertigini.', 'Palestra di pilates e postura per gli sportivi della zona.')).toBe(false);
    expect(stessaSostanza('Studio di fisioterapia a Collinara.', 'Studio di fisioterapia a Collinara. Ora anche pavimento pelvico, nutrizione e psicologia dello sport.')).toBe(false);
  });

  it('elenchi con le stesse voci scritte in modo diverso sono la stessa cosa', () => {
    expect(stessaSostanza(['Tecar terapia', 'Massoterapia', 'Esercizio terapeutico'], ['Esercizio terapeutico', 'Tecarterapia', 'Massoterapia'])).toBe(true);
  });

  it('una voce in più o in meno è una differenza vera', () => {
    expect(stessaSostanza(['Tecarterapia', 'Massoterapia', 'Onde d\'urto'], ['Tecarterapia', 'Massoterapia'])).toBe(false);
    expect(stessaSostanza(['Tecarterapia'], ['Tecarterapia', 'Massoterapia'])).toBe(false);
  });

  it('un valore vuoto non è mai la stessa cosa', () => {
    expect(stessaSostanza('', 'Studio')).toBe(false);
    expect(stessaSostanza([], ['Tecarterapia'])).toBe(false);
  });
});

describe('la finestra del Kit propone solo le differenze vere', () => {
  const current: BrandProfile = {
    ...EMPTY_BRAND,
    nome_business: 'Studio Prova',
    descrizione: 'Studio di fisioterapia a Collinara specializzato in cervicale e vertigini, con percorsi personalizzati.',
    mission: 'Seguire ogni paziente da vicino, con percorsi costruiti sulla sua storia.',
    servizi: ['Tecarterapia', 'Massoterapia'],
  } as BrandProfile;
  const r = risultatoAnalisi({
    url: 'https://studio-prova.example',
    scrape: sito,
    brandProfile: {
      nome_business: 'Studio Prova',
      professione: 'fisioterapista',
      descrizione: 'Studio di fisioterapia specializzato nel trattamento di cervicale e vertigini a Collinara, con percorsi personalizzati.',
      mission: 'Offrire a chi soffre di vertigini un luogo dove ritrovare equilibrio e fiducia nel movimento quotidiano.',
      servizi: ['Tecar terapia', 'Massoterapia', 'Esercizio terapeutico'],
    },
  });

  it('descrizione solo riformulata: non si propone, e la finestra lo dice', () => {
    const chiavi = vociDelConfronto(r, current).map((v) => v.chiave);
    expect(chiavi).not.toContain('descrizione');
    expect(vociSoloRiformulate(r, current)).toEqual(['Descrizione']);
  });

  it('mission che dice altro e servizio nuovo: si propongono', () => {
    const chiavi = vociDelConfronto(r, current).map((v) => v.chiave);
    expect(chiavi).toContain('mission');
    expect(chiavi).toContain('servizi');
  });

  it('città e fatti dello studio (revisione v6, #47) restano fra le voci', () => {
    const chiavi = vociDelConfronto(r, current).map((v) => v.chiave);
    expect(chiavi).toContain('citta');
    expect(chiavi).toContain('fatti_studio');
  });
});

describe('analizzaIlBrand: lo stesso sito non si rianalizza', () => {
  const memoria = new Map<string, string>();
  beforeEach(() => {
    memoria.clear();
    invoke.mockReset();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => memoria.get(k) ?? null,
        setItem: (k: string, v: string) => { memoria.set(k, v); },
        removeItem: (k: string) => { memoria.delete(k); },
      },
    });
  });

  it('la seconda analisi dello stesso sito dà la stessa risposta, senza chiamare il modello', async () => {
    invoke.mockResolvedValueOnce({ data: { success: true, brandProfile: { mission: 'Prima versione.' } }, error: null });
    invoke.mockResolvedValueOnce({ data: { success: true, brandProfile: { mission: 'Seconda versione, diversa.' } }, error: null });
    const a = await analizzaIlBrand(sito);
    const b = await analizzaIlBrand({ ...sito });
    expect(a.riusata).toBe(false);
    expect(b.riusata).toBe(true);
    expect(b.data?.brandProfile?.mission).toBe('Prima versione.');
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('se il sito è cambiato si analizza di nuovo', async () => {
    invoke.mockResolvedValue({ data: { success: true, brandProfile: { mission: 'Una versione.' } }, error: null });
    await analizzaIlBrand(sito);
    const b = await analizzaIlBrand({ ...sito, bodyText: `${sito.bodyText} Nuovo: pavimento pelvico.` });
    expect(b.riusata).toBe(false);
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it('un errore non si ricorda', async () => {
    invoke.mockResolvedValueOnce({ data: { error: 'Errore' }, error: null });
    invoke.mockResolvedValueOnce({ data: { success: true, brandProfile: { mission: 'Ok.' } }, error: null });
    await analizzaIlBrand(sito);
    const b = await analizzaIlBrand(sito);
    expect(b.riusata).toBe(false);
    expect(b.data?.brandProfile?.mission).toBe('Ok.');
  });
});
