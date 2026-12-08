import { describe, it, expect } from 'vitest';
import { risultatoAnalisi, vociDelConfronto, modificheDalleVoci, testiScelteDaRiscrivere } from '../analisiSito';
import { EMPTY_BRAND, type BrandProfile } from '@/types/brand';

// Un poliambulatorio inventato: sito al plurale, più professionisti, contatti nel piè di pagina.
const scrape = {
  title: 'Poliambulatorio Prova a Collinara',
  bodyText: 'Siamo un poliambulatorio con un team di professionisti. Il nostro team: Dott. Mario Rossini, Dott.ssa Anna Bianchetti, Dr. Luca Verdoni. Ci occupiamo di riabilitazione e visite specialistiche. Contattaci.',
  contattiTesto: 'Via delle Prove 12, 65100 Collinara. Orari: dal lunedì al venerdì 8:30-19:30.',
  phone: 'tel:0851234567',
  whatsapp: '3331234567',
  logoUrl: 'https://studio-prova.example/logo.png',
  cssColors: ['#1a5fb4', '#26a269'],
  pagine: [{ titolo: 'Servizi', testo: 'Visita fisiatrica, visita ortopedica, tecarterapia.' }],
};

const brandProfile = {
  nome_business: 'Poliambulatorio Prova',
  professione: 'fisioterapista',
  descrizione: 'Poliambulatorio a Collinara. Ti aiutiamo a tornare a muoverti senza dolore.',
  mission: 'Seguire ogni paziente da vicino.',
  servizi: ['Visita fisiatrica', 'Visita ortopedica', 'Tecarterapia'],
  vantaggi_competitivi: ['Parcheggio interno', 'Oltre 150 recensioni verificate su Google'],
  cta_suggerite: ['Chiamami per una visita'],
  temi_chiave: ['Postura in ufficio'],
  categorie: ['Fisioterapia'],
  target_pazienti: 'Adulti con dolore muscolare',
  persona_scrittura: 'io',
  colore_primario: '#1a5fb4', colore_secondario: '#26a269', colore_terziario: '#222222',
};

const r = risultatoAnalisi({ url: 'https://studio-prova.example', scrape, brandProfile });

describe('risultatoAnalisi', () => {
  it('persona dal sito al plurale: «Noi», con il motivo, e CTA al plurale', () => {
    expect(r.persona?.valore).toBe('noi');
    expect(r.persona?.motivo).toMatch(/Il sito scrive/);
    expect(r.profile.cta_suggerite).toEqual(['Chiamaci per una visita']);
  });

  it('contatti e fatti dello studio letti dal sito', () => {
    expect(r.contatti.citta).toBe('Collinara');
    expect(r.profile.citta).toBe('Collinara');
    expect(r.fatti).toContain('Indirizzo: Via delle Prove 12, 65100 Collinara.');
    expect(r.fatti).toContain('Si prenota al telefono (085 1234567) o su WhatsApp (333 123 4567).');
    expect(r.fatti).toContain('Orari: dal lunedì al venerdì 8:30-19:30.');
  });

  it('i vantaggi passano dalle regole del Kit, con la nota di cosa è cambiato', () => {
    expect(r.profile.vantaggi_competitivi).toEqual(['Parcheggio interno', 'Oltre 150 recensioni su Google']);
    expect(r.note.vantaggi_competitivi?.[0]).toMatch(/recensioni verificate.*Riscritta/);
  });

  it('la frase del testo resta quella del sito e viene segnata', () => {
    expect(r.profile.descrizione).toBe(brandProfile.descrizione);
    expect(r.testiDaRiscrivere).toEqual(['descrizione']);
    expect(r.note.descrizione?.[0]).toMatch(/Da riscrivere: «Ti aiutiamo a tornare a muoverti senza dolore\.»/);
  });

  it('logo dalla lettura del sito se il profilo non lo ha', () => {
    expect(r.profile.logo_url).toBe('https://studio-prova.example/logo.png');
  });

  it('i testi originali mandati dalla funzione di analisi valgono sul profilo già ripulito', () => {
    const r2 = risultatoAnalisi({ url: 'x', scrape, brandProfile: { ...brandProfile, mission: 'Seguire ogni paziente.' }, testiDalSito: { mission: 'Seguire ogni paziente fino alla guarigione definitiva.' } });
    expect(r2.profile.mission).toBe('Seguire ogni paziente fino alla guarigione definitiva.');
    expect(r2.testiDaRiscrivere).toContain('mission');
  });

  it('con un sito al singolare la persona è «Io» e le CTA al singolare', () => {
    const r3 = risultatoAnalisi({
      url: 'x',
      scrape: { bodyText: 'Mi chiamo Giulia, sono la fisioterapista dello studio. Mi occupo di schiena. Contattami.' },
      brandProfile: { ...brandProfile, persona_scrittura: 'noi', cta_suggerite: ['Chiamaci per una visita'] },
    });
    expect(r3.persona?.valore).toBe('io');
    expect(r3.profile.cta_suggerite).toEqual(['Chiamami per una visita']);
  });
});

describe('vociDelConfronto e modificheDalleVoci', () => {
  const current: BrandProfile = { ...EMPTY_BRAND, nome_business: 'Poliambulatorio Prova', persona_scrittura: 'io', fatti_studio: 'Parcheggio gratuito.' };
  const voci = vociDelConfronto(r, current);
  const chiavi = voci.map((v) => v.chiave);

  it('propone logo, persona, città e fatti insieme alle altre voci, nell\'ordine', () => {
    expect(chiavi.slice(0, 5)).toEqual(['logo', 'colori', 'persona', 'citta', 'fatti_studio']);
    expect(chiavi).not.toContain('nome_business'); // uguale a quello di adesso
    expect(chiavi).toContain('vantaggi_competitivi');
  });

  it('i valori sono interi, senza puntini', () => {
    const desc = voci.find((v) => v.chiave === 'descrizione')!;
    expect(desc.dalSito).toBe(brandProfile.descrizione);
    expect(voci.find((v) => v.chiave === 'servizi')!.dalSito).toEqual(['Visita fisiatrica', 'Visita ortopedica', 'Tecarterapia']);
  });

  it('i fatti si aggiungono a quelli già scritti', () => {
    const fatti = voci.find((v) => v.chiave === 'fatti_studio')!;
    expect(String(fatti.dalSito).startsWith('Parcheggio gratuito.\nIndirizzo:')).toBe(true);
    expect(fatti.note[0]).toMatch(/resta/);
  });

  it('le modifiche portano nel modulo solo le voci spuntate', () => {
    const patch = modificheDalleVoci(r, current, ['logo', 'persona', 'citta', 'fatti_studio', 'cta_suggerite']);
    expect(patch).toEqual({
      logo_url: 'https://studio-prova.example/logo.png',
      persona_scrittura: 'noi',
      citta: 'Collinara',
      fatti_studio: String(voci.find((v) => v.chiave === 'fatti_studio')!.dalSito),
      cta_suggerite: ['Chiamaci per una visita'],
    });
  });

  it('avvisa quando un testo scelto ha frasi da riscrivere', () => {
    expect(testiScelteDaRiscrivere(r, ['descrizione', 'servizi'])).toEqual(['Descrizione']);
    expect(testiScelteDaRiscrivere(r, ['servizi'])).toEqual([]);
  });

  it('senza risultato niente voci', () => {
    expect(vociDelConfronto(null, current)).toEqual([]);
  });
});
