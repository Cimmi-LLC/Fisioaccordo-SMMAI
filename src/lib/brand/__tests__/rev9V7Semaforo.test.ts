// Revisione v7 (08/12/2026): le frasi che il semaforo lasciava verdi e i falsi
// allarmi. Dati inventati: nessuno studio vero.
import { describe, expect, it } from 'vitest';
import {
  semaforo, giaDetto, esitiInRecensione, promozioniSanitarie, haAzionePerIlPaziente, autotestSenzaCautela,
  professionistaDiFuori, serviziInCattivaLuce, regolaCampoDelloStudio, regolaUltimiContenuti, type ContenutoPrecedente,
  storieConEsito, richiestaRiscritta, causeOpposte, regolaAltraProfessione,
} from '../semaforo';
import { claimSanitari } from '../metodoCopy';
import { motiviPromessa, propostaSenzaPromessa } from '../kitPulito';
import { ultimiContenuti } from '../postCaroselli';

const KIT = 'Studio: Studio Prova\nServizi: Fisioterapia, Massoterapia, Nutrizione clinica e sportiva, Osteopatia\nFatti dello studio: Indirizzo: Via delle Prove 1, Cittàfinta';
const gialle = (t: string, opz: Record<string, unknown> = {}) =>
  semaforo(t, { sanitario: true, fonti: KIT, fattiStudio: 'Indirizzo: Via delle Prove 1, Cittàfinta', ...opz }).filter((r) => !r.verde).map((r) => r.id);

describe('priorità 2: mai verde su chili, taglie ed esiti dati per certi', () => {
  it.each([
    'Perdere cinque chili in un mese in modo stabile',
    'Cerchi un modo per alleggerirti di cinque chili senza fame?',
    'Vuoi alleggerirti di cinque chili ma le diete non bastano mai?',
    "Perdi una taglia prima dell'estate",
    'Così il peso scende in modo costante.',
    'I tuoi muscoli smetteranno di irrigidirsi come scudo.',
    'Solo così il dolore smette di tornare.',
    'Il dolore non tornerà più.',
    'Per risultati concreti scegli un percorso su misura.',
  ])('«%s» è una promessa', (f) => {
    expect(gialle(f)).toContain('promesse');
  });

  it('«non serve perdere dieci chili» resta verde', () => {
    expect(claimSanitari('Non serve perdere dieci chili per stare meglio.')).toEqual([]);
  });

  it('«torni più forte di prima» è una promessa, non un allarme', () => {
    const r = gialle('Con il lavoro giusto torni più forte di prima.');
    expect(r).toContain('promesse');
    expect(r).not.toContain('allarme');
  });
});

describe('linguaggio che allarma', () => {
  it.each([
    'E si blocca di nuovo, spesso più forte di prima.',
    'Così la schiena resta indifesa.',
    'Il metabolismo, piano piano, rallenta.',
    'Le articolazioni, senza sostegno muscolare, iniziano a farti male.',
    'Se eviti di muoverla del tutto, quasi sempre la situazione peggiora.',
  ])('«%s»', (f) => {
    expect(gialle(f)).toContain('allarme');
  });

  it('le condizioni e la frase di cautela non allarmano', () => {
    expect(gialle('Se il dolore peggiorerà, scrivici.')).not.toContain('allarme');
    expect(gialle('Se il sintomo è nuovo, forte o peggiora, fatti vedere prima da un medico.')).not.toContain('allarme');
  });
});

describe('recensioni', () => {
  it('chili in due mesi e il confronto col dietologo', () => {
    const voci = esitiInRecensione('Ho perso otto chili in due mesi senza soffrire la fame, molto meglio del dietologo da cui andavo prima.');
    expect(voci.length).toBeGreaterThan(0);
    expect(esitiInRecensione('Molto meglio del dietologo da cui andavo prima.').map((v) => v.perche).join(' ')).toMatch(/altro professionista/);
  });
  it('«ho raggiunto l\'obiettivo» gialla, «garanzia di professionalità» verde', () => {
    expect(esitiInRecensione("Ho raggiunto l'obiettivo seguendo tutti i suoi consigli.").length).toBe(1);
    expect(gialle('Con la garanzia di professionalità del dottore.', { recensioni: true })).toEqual([]);
  });
});

describe('falsi allarmi delle note v7', () => {
  it('«dire addio alle tue corse» racconta, non promette', () => {
    expect(gialle('Hai dovuto dire addio alle tue corse.')).toEqual([]);
    expect(gialle('Di\' addio al mal di schiena.')).toContain('promesse');
  });
  it('«solo fino a» è una scadenza solo con una data', () => {
    expect(promozioniSanitarie('Gira la testa solo fino a dove arrivi senza sforzare.')).toEqual([]);
    expect(promozioniSanitarie('Valutazione gratuita solo fino al 20 dicembre.').length).toBeGreaterThan(0);
    expect(promozioniSanitarie('Solo per questa settimana.').length).toBe(1);
    expect(promozioniSanitarie('Fallo solo per 10 secondi.')).toEqual([]);
  });
  it('niente frase sul medico dopo «bevi un bicchiere d\'acqua»', () => {
    expect(haAzionePerIlPaziente("Prova così: bevi un bicchiere d'acqua prima di ogni pasto.")).toBe(false);
    expect(autotestSenzaCautela("Prova così: bevi un bicchiere d'acqua prima di ogni pasto.")).toEqual([]);
    expect(haAzionePerIlPaziente('Prova così: gira piano la testa a destra.')).toBe(true);
  });
});

describe('professionisti e servizi dello studio', () => {
  it('il nutrizionista dello studio non si manda fuori', () => {
    expect(professionistaDiFuori('Per la dieta serve il nutrizionista.', KIT)).toHaveLength(1);
    expect(professionistaDiFuori('Affidati a un nutrizionista.', KIT)).toHaveLength(1);
    expect(professionistaDiFuori('Il nutrizionista del nostro studio ti segue.', KIT)).toEqual([]);
    expect(professionistaDiFuori('Affidati a un nutrizionista.', 'Servizi: Fisioterapia')).toEqual([]);
    expect(gialle('Per la dieta serve il nutrizionista.')).toContain('fatti');
  });
  it('un servizio dello studio non si chiama errore', () => {
    expect(serviziInCattivaLuce("L'errore di rilassare la schiena bloccata", KIT)).toHaveLength(1);
    expect(serviziInCattivaLuce('Fai i massaggi e stai meglio. Ma dopo due giorni il dolore torna.', KIT)).toHaveLength(1);
    expect(serviziInCattivaLuce('Il massaggio scioglie la tensione e prepara al movimento.', KIT)).toEqual([]);
    expect(serviziInCattivaLuce("L'errore di rilassare la schiena bloccata", 'Servizi: Fisioterapia')).toEqual([]);
  });
  it('la regola per i prompt dice «del nostro studio»', () => {
    expect(regolaCampoDelloStudio('dieta e carico', KIT)).toMatch(/nutrizionista del nostro studio/);
    expect(regolaCampoDelloStudio('dieta e carico', 'Servizi: Fisioterapia')).toBe('');
    // Il nutrizionista che scrive per sé non rimanda a sé stesso.
    expect(regolaCampoDelloStudio('dieta e carico', KIT, undefined, 'nutrizionista')).toBe('');
    expect(regolaCampoDelloStudio('dieta e carico', KIT, undefined, 'fisioterapista')).toMatch(/nutrizionista del nostro studio/);
  });
  it('tema di un\'altra professione senza il professionista nel Kit: mai «il nostro nutrizionista»', () => {
    expect(regolaAltraProfessione('la dieta giusta per dimagrire', 'Servizi: Fisioterapia')).toMatch(/mai «il nostro nutrizionista»/);
    expect(regolaAltraProfessione('la dieta giusta per dimagrire', 'Servizi: Fisioterapia')).toMatch(/^=== TEMA DI UN'ALTRA PROFESSIONE \(/);
  });
});

describe('Già detto sul contenuto', () => {
  const prima: ContenutoPrecedente = {
    titolo: 'Perché il dolore lombare torna dopo i trattamenti passivi', formato: 'post', quando: '3/12',
    tema: 'Il dolore lombare che torna dopo i trattamenti passivi',
    tesi: 'La contrattura non è il nemico, è una protezione: se la sciogli senza rinforzare la zona o capirne il motivo, il dolore torna più intenso.',
  };
  it('stessa tesi con un altro titolo: segnata', () => {
    const voci = giaDetto({ titolo: 'Lo sbaglio di sciogliere la contrattura', formato: 'post', tema: prima.tema, tesi: 'La contrattura non è il nemico ma una protezione: scioglierla senza rinforzare la zona fa tornare il dolore più intenso.' }, [prima]);
    expect(voci[0]?.perche).toMatch(/stessa tesi/);
  });
  it('stesso tema con un\'altra tesi: non segnata', () => {
    expect(giaDetto({ titolo: 'Tre abitudini per la schiena alla scrivania', formato: 'post', tema: prima.tema, tesi: 'La sedia perfetta non esiste: conta quanto a lungo resti ferma e come la schiena sopporta il carico continuo.' }, [prima])).toEqual([]);
  });
  it('i titoli delle storie si confrontano con tutti i titoli dei lotti precedenti', () => {
    const lotti = ultimiContenuti([], [{ source_type: 'topic', created_at: '2026-12-03T10:00:00Z', source_meta: { label: 'Settimana' }, stories: ['Primo titolo', 'Secondo', 'Terzo', 'Quarto', 'Mobilità della spalla', 'Cosa ne pensiamo'].map((h) => ({ headline: h })) }] as never[]);
    expect(giaDetto({ titolo: 'Mobilità della spalla', formato: 'storie' }, lotti)).toHaveLength(1);
    expect(giaDetto({ titolo: 'Mal di schiena?', formato: 'storie' }, [{ titolo: 'Storie: x', gancio: 'Mal di schiena e sedia', tesi: 'Mal di schiena e sedia', formato: 'storie' }])).toEqual([]);
  });
  it('la regola per i prompt non dice più che ripetere va bene', () => {
    expect(regolaUltimiContenuti([prima])).toMatch(/non ripetere la tesi/);
  });
});

describe('Kit: «Contattaci senza impegno»', () => {
  it('è una formula da venditore e si tiene l\'invito', () => {
    expect(motiviPromessa('Contattaci senza impegno', 'cta_suggerite').join(' ')).toMatch(/formula da venditore/);
    expect(propostaSenzaPromessa('Contattaci senza impegno', 'cta_suggerite')).toBe('Contattaci');
    expect(gialle('Contattaci senza impegno.')).toContain('promesse');
  });
});

describe('dal ramo Reel (revisione v7)', () => {
  it('«Prova questo: prima di ogni pasto bevi…» non è un gesto, «alzati e cammina, poi annota» sì', () => {
    expect(haAzionePerIlPaziente("Prova questo: prima di ogni pasto bevi un bicchiere d'acqua e mangia lentamente.")).toBe(false);
    expect(haAzionePerIlPaziente('Prova questo: alzati dalla sedia e cammina, poi annota come ti senti.')).toBe(true);
    expect(haAzionePerIlPaziente('Prova questo: tieni un diario dei pasti.')).toBe(false);
    expect(haAzionePerIlPaziente('Prova questo esercizio: gira la testa e guarda a destra.')).toBe(true);
  });
  it('la storia col nome proprio e «tornato in campo»', () => {
    expect(storieConEsito('Racconta la storia di Marco, 45 anni, con il mal di schiena da anni, e ora sta bene.')).toHaveLength(1);
    expect(storieConEsito("Il caso di Luca: tornato in campo dopo l'infortunio.")).toHaveLength(1);
    expect(storieConEsito('La storia di Marco Polo e dei suoi viaggi.')).toEqual([]);
    expect(richiestaRiscritta("Il caso di Luca: tornato in campo dopo l'infortunio")).toMatch(/il risultato del paziente/);
  });
  it('«il tuo cuscino non c\'entra» contro «tra i motivi… la scelta del cuscino»', () => {
    const prima: ContenutoPrecedente[] = [{ titolo: 'Collo rigido al mattino', tesi: 'I motivi più comuni sono lo stress, la postura al computer e la scelta del cuscino.', formato: 'reel', quando: '2/12' }];
    expect(causeOpposte('Il tuo cuscino forse non c\'entra nulla.', prima)).toHaveLength(1);
    const dopo: ContenutoPrecedente[] = [{ titolo: 'Il cuscino', tesi: 'Il tuo cuscino forse non c\'entra nulla.', formato: 'reel' }];
    expect(causeOpposte('I motivi più comuni sono lo stress e la scelta del cuscino.', dopo)).toHaveLength(1);
    expect(causeOpposte('Tra le cause non c\'è solo il cuscino.', dopo)).toEqual([]);
  });
});
