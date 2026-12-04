import { describe, it, expect } from 'vitest';
import { brandDaRiga, payloadDaSalvare, haDatiDelSito, senzaDatiDelSito, stessoSito, CAMPI_PRESI_DAL_SITO } from '../brandKit';
import { SNAPSHOT_FIELDS, pickSnapshot, diffSnapshot } from '../brandSnapshot';
import { EMPTY_BRAND, type BrandProfile } from '@/types/brand';

// Revisione v6: un campo svuotato e salvato deve tornare vuoto.

const pieno: BrandProfile = {
  ...EMPTY_BRAND,
  id: 'b1', user_id: 'u1', website_url: 'https://studio-prova.example',
  nome_business: 'Studio Prova', descrizione: 'Fisioterapia in centro.', mission: 'Seguire ogni paziente da vicino.',
  identita_core: 'Lavoriamo con le mani e con l\'esercizio.', target_pazienti: 'Adulti sportivi', citta: 'Collinara',
  servizi: ['Tecarterapia'], categorie: ['Fisioterapia'], vantaggi_competitivi: ['Parcheggio'], temi_chiave: ['Postura'],
  cta_suggerite: ['Prenota una visita'], parole_da_evitare: ['low cost'], frasi_pazienti: ['Mi fa male la schiena'],
  convinzione_da_ribaltare: 'Il riposo basta', profilo_detestato: 'Chi promette miracoli', fatti_studio: 'Orari: 9-19.',
  logo_url: 'data:image/png;base64,AAAA', avatar_url: 'data:image/png;base64,BBBB', professione_custom: '',
};

/** Il database: salva il payload e lo rilegge (null resta null, il resto com'è). */
const salvaERileggi = (b: BrandProfile) => brandDaRiga(JSON.parse(JSON.stringify({ ...payloadDaSalvare(b), id: b.id })));

describe('brandKit: i campi vuoti restano vuoti', () => {
  const testo = ['nome_business', 'descrizione', 'mission', 'identita_core', 'target_pazienti', 'citta',
    'convinzione_da_ribaltare', 'profilo_detestato', 'fatti_studio', 'logo_url', 'avatar_url'] as const;
  const liste = ['servizi', 'categorie', 'vantaggi_competitivi', 'temi_chiave', 'cta_suggerite', 'parole_da_evitare', 'frasi_pazienti'] as const;

  it.each(testo)('%s svuotato e salvato torna vuoto', (campo) => {
    const dopo = salvaERileggi({ ...pieno, [campo]: '' });
    expect(dopo[campo]).toBe('');
    // Gli altri campi non cambiano.
    expect(dopo.descrizione).toBe(campo === 'descrizione' ? '' : pieno.descrizione);
  });

  it.each(liste)('%s svuotato e salvato torna vuoto', (campo) => {
    expect(salvaERileggi({ ...pieno, [campo]: [] })[campo]).toEqual([]);
  });

  it('la Mission vuota non viene riempita dall\'Identità core, né il contrario', () => {
    const dopo = salvaERileggi({ ...pieno, mission: '', identita_core: '' });
    expect(dopo.mission).toBe('');
    expect(dopo.identita_core).toBe('');
  });

  it('la verifica dopo il salvataggio non vede differenze', () => {
    const tutto = { ...pieno };
    for (const c of [...testo]) (tutto as unknown as Record<string, unknown>)[c] = '';
    for (const c of [...liste]) (tutto as unknown as Record<string, unknown>)[c] = [];
    const payload = payloadDaSalvare(tutto);
    const riletto = salvaERileggi(tutto);
    expect(diffSnapshot(pickSnapshot(riletto as unknown as Record<string, unknown>), pickSnapshot(payload))).toEqual([]);
    for (const c of SNAPSHOT_FIELDS) expect(c in payload || c === 'post_template_id' || c === 'professione').toBe(true);
  });

  it('il sito si salva pulito e vuoto diventa null', () => {
    expect(payloadDaSalvare({ ...pieno, website_url: '' }).website_url).toBeNull();
    expect(payloadDaSalvare({ ...pieno, website_url: 'studio-prova.example/?utm_source=ig' }).website_url).toBe('https://studio-prova.example/');
    expect('raw_analysis' in payloadDaSalvare({ ...pieno, raw_analysis: { x: 1 } })).toBe(false);
  });
});

describe('brandKit: dati presi dal sito', () => {
  it('senzaDatiDelSito toglie logo e testi e tiene il resto', () => {
    const v = senzaDatiDelSito(pieno);
    for (const c of CAMPI_PRESI_DAL_SITO) expect(v[c]).toEqual(Array.isArray(EMPTY_BRAND[c]) ? [] : '');
    expect(v.colore_primario).toBe(pieno.colore_primario);
    expect(v.parole_da_evitare).toEqual(pieno.parole_da_evitare);
    expect(v.avatar_url).toBe(pieno.avatar_url);
    expect(v.persona_scrittura).toBe(pieno.persona_scrittura);
    expect(haDatiDelSito(v)).toBe(false);
    expect(haDatiDelSito(pieno)).toBe(true);
    expect(haDatiDelSito({ ...EMPTY_BRAND, logo_url: 'x' })).toBe(true);
  });

  it('stessoSito ignora https, www e barra finale', () => {
    expect(stessoSito('https://www.studio-prova.example/', 'studio-prova.example')).toBe(true);
    expect(stessoSito('https://studio-prova.example', 'https://altro-studio.example')).toBe(false);
    expect(stessoSito('', null)).toBe(true);
  });
});
