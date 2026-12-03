import { describe, it, expect } from 'vitest';
import {
  motiviPromessa, propostaSenzaPromessa, frasiDaRiscrivere, applicaRiscrittura, kitSenzaPromesse,
  CTA_DI_RISERVA, TEMA_AL_POSTO_DEGLI_ESITI,
} from '../kitPulito.ts';

// Le frasi vere trovate dal reparto social nel Kit il 27/11/2026.
const kitDelTest = {
  descrizione: 'Studio di fisioterapia a Milano. Trattamenti manuali per una risoluzione efficace e duratura del problema.',
  vantaggi_competitivi: ['Riduzione del numero di sedute', 'Risoluzione duratura dei problemi', 'Specializzato in cervicale e vertigini'],
  cta_suggerite: ['Risolvi i tuoi dolori cervicali: prenota una visita', 'Chiamaci per una valutazione'],
  temi_chiave: ['Storie di successo dei pazienti', 'Postura al lavoro'],
};

describe('kitPulito', () => {
  it('trova le promesse prese dal sito, campo per campo', () => {
    const voci = frasiDaRiscrivere(kitDelTest, { sanitario: true });
    const frasi = voci.map((v) => `${v.campo}|${v.frase}`);
    expect(frasi).toContain('descrizione|Trattamenti manuali per una risoluzione efficace e duratura del problema.');
    expect(frasi).toContain('vantaggi_competitivi|Riduzione del numero di sedute');
    expect(frasi).toContain('vantaggi_competitivi|Risoluzione duratura dei problemi');
    expect(frasi).toContain('cta_suggerite|Risolvi i tuoi dolori cervicali: prenota una visita');
    expect(frasi).toContain('temi_chiave|Storie di successo dei pazienti');
    expect(frasi).not.toContain('vantaggi_competitivi|Specializzato in cervicale e vertigini');
    expect(frasi.some((f) => f.startsWith('descrizione|Studio di fisioterapia'))).toBe(false);
  });

  it('per chi non è sanitario non segna niente', () => {
    expect(frasiDaRiscrivere(kitDelTest, { sanitario: false })).toEqual([]);
  });

  it('propone la frase senza la promessa', () => {
    expect(propostaSenzaPromessa('Risolvi i tuoi dolori cervicali: prenota una visita', 'cta_suggerite')).toBe('Prenota una visita');
    expect(propostaSenzaPromessa('Trattamenti manuali per una risoluzione efficace e duratura del problema.', 'descrizione')).toBe('Trattamenti manuali.');
    expect(propostaSenzaPromessa('Riduzione del numero di sedute', 'vantaggi_competitivi')).toBe('');
    expect(propostaSenzaPromessa('Storie di successo dei pazienti', 'temi_chiave')).toBe(TEMA_AL_POSTO_DEGLI_ESITI);
  });

  it('una CTA che è solo promessa diventa una CTA di riserva, al singolare con persona Io', () => {
    expect(propostaSenzaPromessa('Guarisci per sempre', 'cta_suggerite')).toBe(CTA_DI_RISERVA[0]);
    expect(propostaSenzaPromessa('Risolvi il tuo mal di schiena, chiamaci', 'cta_suggerite', { persona: 'io' })).toBe('Chiamami');
  });

  it('ferma anche le promozioni', () => {
    expect(motiviPromessa('Prima visita gratis fino a domenica').length).toBeGreaterThan(0);
  });

  it('applica la proposta o toglie la voce', () => {
    const [cta] = frasiDaRiscrivere({ cta_suggerite: kitDelTest.cta_suggerite }, { sanitario: true });
    expect(applicaRiscrittura(kitDelTest.cta_suggerite, cta)).toEqual(['Prenota una visita', 'Chiamaci per una valutazione']);
    const [vantaggio] = frasiDaRiscrivere({ vantaggi_competitivi: kitDelTest.vantaggi_competitivi }, { sanitario: true });
    expect(applicaRiscrittura(kitDelTest.vantaggi_competitivi, vantaggio)).toEqual(['Risoluzione duratura dei problemi', 'Specializzato in cervicale e vertigini']);
    const [desc] = frasiDaRiscrivere({ descrizione: kitDelTest.descrizione }, { sanitario: true });
    expect(applicaRiscrittura(kitDelTest.descrizione, desc)).toBe('Studio di fisioterapia a Milano. Trattamenti manuali.');
  });

  it('una proposta già nella lista non si duplica', () => {
    const lista = ['Risolvi i tuoi dolori: prenota una visita', 'Prenota una visita'];
    const [v] = frasiDaRiscrivere({ cta_suggerite: lista }, { sanitario: true });
    expect(applicaRiscrittura(lista, v)).toEqual(['Prenota una visita']);
  });

  it('pulisce il profilo letto dal sito e mette le CTA al singolare per Io', () => {
    const { profilo, cambiate } = kitSenzaPromesse({ ...kitDelTest, persona_scrittura: 'io' }, { sanitario: true });
    expect(profilo.vantaggi_competitivi).toEqual(['Specializzato in cervicale e vertigini']);
    expect(profilo.cta_suggerite).toEqual(['Prenota una visita', 'Chiamami per una valutazione']);
    expect(profilo.temi_chiave).toEqual([TEMA_AL_POSTO_DEGLI_ESITI, 'Postura al lavoro']);
    expect(profilo.descrizione).toBe('Studio di fisioterapia a Milano. Trattamenti manuali.');
    expect(cambiate.length).toBe(5);
  });

  it('senza CTA rimaste mette quelle di riserva', () => {
    const { profilo } = kitSenzaPromesse({ cta_suggerite: ['Guarisci per sempre'] }, { sanitario: true });
    expect(profilo.cta_suggerite).toEqual([CTA_DI_RISERVA[0]]);
    const vuote = kitSenzaPromesse({ cta_suggerite: [] as string[] }, { sanitario: true });
    expect(vuote.profilo.cta_suggerite).toEqual(CTA_DI_RISERVA);
  });
});

// Revisione v5 (02/12/2026): la proposta tagliava senza ricucire, e due voci
// passavano senza giallo.
describe('kitPulito, revisione v5', () => {
  const mission = 'Offrire una fisioterapia altamente specializzata e aggiornata, mirata alla risoluzione definitiva della cervicalgia, le vertigini e problematiche correlate, migliorando la qualità della vita dei pazienti.';

  it('la proposta veloce ricuce la frase e tiene la nicchia (03/12: senza modello si perdevano cervicalgia e vertigini)', () => {
    const p = propostaSenzaPromessa(mission, 'mission');
    expect(p).toBe('Offrire una fisioterapia altamente specializzata e aggiornata, per chi soffre di cervicalgia, vertigini e problematiche correlate.');
    expect(p).not.toMatch(/risoluzione|definitiva|le vertigini/);
    expect(propostaSenzaPromessa('Trattamenti mirati alla risoluzione rapida del mal di schiena.', 'descrizione')).toBe('Trattamenti per chi soffre di mal di schiena.');
  });

  it('senza una ricucitura fissa il taglio non lascia pezzi di elenco', () => {
    expect(propostaSenzaPromessa('Offrire una fisioterapia aggiornata, che ti fa guarire per sempre, le vertigini e problematiche correlate.', 'mission'))
      .not.toMatch(/le vertigini e problematiche correlate/);
  });

  it('dopo due punti la frase che segue resta, se è pulita', () => {
    expect(propostaSenzaPromessa('Il tuo dolore sparirà per sempre: lavoriamo con esercizi e terapia manuale.', 'descrizione'))
      .toBe('Lavoriamo con esercizi e terapia manuale.');
  });

  it('segna i vanti che il paziente non può verificare', () => {
    expect(motiviPromessa('Elevato numero di recensioni positive', 'vantaggi_competitivi').join(' ')).toMatch(/vanto/);
    expect(motiviPromessa('Pazienti sempre soddisfatti', 'vantaggi_competitivi').length).toBeGreaterThan(0);
    expect(motiviPromessa('Il miglior centro della zona', 'descrizione').length).toBeGreaterThan(0);
    // Un fatto con numero e fonte va bene; «miglioramento» non è «il migliore».
    expect(motiviPromessa('120 recensioni su Google', 'vantaggi_competitivi')).toEqual([]);
    expect(motiviPromessa('Esercizi per il miglioramento della postura', 'temi_chiave')).toEqual([]);
    expect(propostaSenzaPromessa('Elevato numero di recensioni positive', 'vantaggi_competitivi')).toBe('');
  });

  it('segna l\'efficacia promessa e ricuce il tema invece di tagliarlo', () => {
    const tema = 'Terapia manuale: come funziona e perché è efficace per il tuo benessere';
    expect(motiviPromessa(tema, 'temi_chiave').join(' ')).toMatch(/efficacia/);
    expect(propostaSenzaPromessa(tema, 'temi_chiave')).toBe('Terapia manuale: come funziona e quando si usa');
  });

  it('il Kit del test v5 ha le tre voci gialle e la pulizia le sistema', () => {
    const kit = {
      mission,
      vantaggi_competitivi: ['Specializzazione in cervicale e vertigini', 'Elevato numero di recensioni positive'],
      temi_chiave: ['Terapia manuale: come funziona e perché è efficace per il tuo benessere', 'Postura al lavoro'],
    };
    const voci = frasiDaRiscrivere(kit, { sanitario: true }).map((v) => `${v.campo}|${v.frase}`);
    expect(voci).toEqual([
      `mission|${mission}`,
      'vantaggi_competitivi|Elevato numero di recensioni positive',
      'temi_chiave|Terapia manuale: come funziona e perché è efficace per il tuo benessere',
    ]);
    const { profilo } = kitSenzaPromesse(kit, { sanitario: true });
    expect(profilo.mission).toBe('Offrire una fisioterapia altamente specializzata e aggiornata, per chi soffre di cervicalgia, vertigini e problematiche correlate.');
    expect(profilo.vantaggi_competitivi).toEqual(['Specializzazione in cervicale e vertigini']);
    expect(profilo.temi_chiave).toEqual(['Terapia manuale: come funziona e quando si usa', 'Postura al lavoro']);
  });
});
