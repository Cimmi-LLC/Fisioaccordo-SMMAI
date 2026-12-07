// I casi della revisione v5 del reparto social (02/12/2026), con le frasi
// esatte del PDF. Ogni test dice la riga della revisione che chiude.
import { describe, it, expect } from 'vitest';
import {
  FRASE_CAUTELA, FRASE_MEDICO_FARMACI, applicaVoce, autotestSenzaCautela, avvisoDatiMancanti, consigliAssoluti,
  datiChiestiNonNelKit, esempioToCopiato, esempioTono, esitiInRecensione, farmaciSenzaMedico, fattiNonNelKit,
  formuleDaVenditore, giorniSbagliati, hashtagDiNicchia, hashtagGenerico, hashtagSicuri, promozioniSanitarie,
  recensioneSenzaEsiti, regolaTono, richiestaRiscritta, semaforo, tagliaEsito, temaDaConfermare, vociFoto,
  conRimandoMedico, quantiGialli, tuttoVerde,
} from '../semaforo';
import { claimSanitari, coseDelBrandIn, coseDelBrandTrovate } from '../metodoCopy';

const OGGI = new Date(2026, 11, 2); // 2 dicembre 2026
const KIT = 'Fisioterapista. Servizi: cervicalgia, vertigini, terapia manuale. Fatti dello studio: La prima visita dura 45 minuti. Si prenota su WhatsApp.';

describe('sez. 1 · parola vietata che rientra (filtro sulla radice)', () => {
  it('«postura» vietata ferma anche #posturologia e «posturali»', () => {
    expect(hashtagSicuri(['#posturologia', '#postura', '#vertigini'], { coseDaNonDire: ['postura'] }).tolti).toEqual(['#posturologia', '#postura']);
    expect(coseDelBrandIn('Tre segnali posturali quotidiani', ['postura'])).toEqual(['postura']);
    expect(coseDelBrandIn('Il ruolo della postura della testa in avanti', ['postura'])).toEqual(['postura']);
    expect(coseDelBrandTrovate('Tre segnali posturali quotidiani', ['postura'])[0].parole).toBe('posturali');
    // Una parola corta non prende parole diverse.
    expect(coseDelBrandIn('Il malato', ['mal di schiena'])).toEqual([]);
    expect(coseDelBrandIn('Il mal di schiena al mattino', ['mal di schiena'])).toEqual(['mal di schiena']);
  });
});

describe("sez. 1 · l'esempio del tono finisce copiato nei contenuti", () => {
  it("l'esempio del Kit non va mai al generatore, ed è segnato se compare", () => {
    const kit = esempioTono('empatico').esempio;
    expect(kit).toMatch(/Ti svegli già con il collo rigido/);
    for (let g = 0; g < 5; g++) expect(regolaTono('empatico', g)).not.toContain('Ti svegli già');
    expect(regolaTono('empatico', 0)).toMatch(/NON riusare/);
    const slide = 'Ti svegli già con il collo rigido e la giornata parte in salita. Ecco perché succede.';
    expect(esempioToCopiato(slide)).toHaveLength(1);
    expect(semaforo(slide, { sanitario: true }).find((r) => r.id === 'gia_detto')?.verde).toBe(false);
    expect(esempioToCopiato('Al risveglio il collo è rigido: ecco tre motivi.')).toEqual([]);
  });
});

describe('sez. 2 · farmaci: promesse e nessun rimando al medico (bloccante)', () => {
  const carosello = 'Dolore acuto al collo: farmaci o valutazione fisioterapica? Risolvi il dolore al collo o lo nascondi? Prendi la pillola per non sentire male. Senza una valutazione nel mio studio, il problema meccanico rimane lì, e torni a muoverti libero.';
  it('«Risolvi il dolore al collo» in copertina è una promessa', () => {
    expect(claimSanitari('Risolvi il dolore al collo o lo nascondi?').length).toBeGreaterThan(0);
    expect(claimSanitari('torni a muoverti libero').length).toBeGreaterThan(0);
    // «si risolve in meno tempo» resta: è la parola giusta al posto di «sbloccare».
    expect(claimSanitari('Spesso si risolve in meno tempo con il movimento.')).toEqual([]);
  });
  it('confronto farmaco/fisioterapia e manca la frase sul medico', () => {
    const v = farmaciSenzaMedico(carosello);
    expect(v.some((x) => /confronto/.test(x.perche))).toBe(true);
    expect(v.some((x) => /indicazioni del medico/.test(x.perche))).toBe(true);
    const cautele = semaforo(carosello, { sanitario: true }).find((r) => r.id === 'cautele')!;
    expect(cautele.verde).toBe(false);
    const promesse = semaforo(carosello, { sanitario: true }).find((r) => r.id === 'promesse')!;
    expect(promesse.verde).toBe(false);
  });
  it('con la frase fissa il rimando al medico è a posto', () => {
    const t = conRimandoMedico('Il collare a volte serve dopo un trauma.');
    expect(t).toContain(FRASE_MEDICO_FARMACI);
    expect(farmaciSenzaMedico(t)).toEqual([]);
  });
  it('collare «non immobilizzare a oltranza» senza la frase per chi l\'ha avuto prescritto', () => {
    const v = consigliAssoluti('Il collare non va tenuto a lungo: meglio non immobilizzare a oltranza il collo.');
    expect(v).toHaveLength(1);
    // Revisione v6: una frase sola, quella del PDF v5.
    expect(v[0].sostituzione).toContain(FRASE_MEDICO_FARMACI);
  });
});

describe('sez. 2 · avviso di servizio: date, giorno della settimana, fatti', () => {
  it('«martedì 7 gennaio»: il 7 gennaio 2027 è giovedì', () => {
    const v = giorniSbagliati('Ci rivediamo a partire da martedì 7 gennaio.', OGGI);
    expect(v).toHaveLength(1);
    expect(v[0].perche).toMatch(/giovedì/);
    expect(v[0].sostituzione).toBe('Ci rivediamo a partire da giovedì 7 gennaio.');
    expect(giorniSbagliati('Ci rivediamo giovedì 7 gennaio.', OGGI)).toEqual([]);
    expect(giorniSbagliati('Lo studio chiude giovedì 24 dicembre 2026.', OGGI)).toEqual([]);
  });
  it('la data di riapertura non data da nessuno è segnata', () => {
    const richiesta = 'Lo studio resta chiuso dal 24 dicembre al 6 gennaio: come prenotare per gennaio';
    const v = fattiNonNelKit('Lo studio è chiuso dal 24 dicembre al 6 gennaio. Ci rivediamo il 7 gennaio.', `${KIT}\n${richiesta}`);
    expect(v.map((x) => x.perche).join(' ')).toMatch(/7 gennaio/);
    expect(v.map((x) => x.perche).join(' ')).not.toMatch(/24 dicembre/);
  });
  it('un fatto dello studio usato per un\'altra cosa', () => {
    const v = fattiNonNelKit('Il tuo appuntamento, che durerà circa 45 minuti, si prenota su WhatsApp.', KIT);
    expect(v).toHaveLength(1);
    expect(v[0].perche).toMatch(/un'altra cosa/);
    expect(fattiNonNelKit('La prima visita dura 45 minuti.', KIT)).toEqual([]);
  });
});

describe('sez. 2 · formule da venditore', () => {
  it('«Il segreto è il movimento graduato», «recupero vero»', () => {
    expect(formuleDaVenditore('Il segreto è il movimento graduato. Così arriva il recupero vero.')).toHaveLength(2);
    expect(formuleDaVenditore('Il movimento graduato aiuta molte persone.')).toEqual([]);
  });
});

describe('sez. 3 · recensioni dopo il taglio', () => {
  const r = 'Ho fatto tre sedute, mi ha guarito. Non prendo più antidolorifici. Molto meglio dell\'ortopedico che mi aveva seguito prima. Sempre gentile e chiara nelle spiegazioni.';
  it('segnala anche i farmaci smessi e il confronto con un altro professionista', () => {
    const v = esitiInRecensione(r);
    const tutte = v.map((x) => x.frase).join(' | ');
    expect(tutte).toMatch(/antidolorifici/);
    expect(tutte).toMatch(/ortopedico/);
  });
  it('il taglio toglie tutta la frase sull\'esito, farmaci compresi', () => {
    const pulita = recensioneSenzaEsiti(r);
    expect(pulita).toBe('Sempre gentile e chiara nelle spiegazioni.');
    expect(esitiInRecensione(pulita)).toEqual([]);
    expect(tagliaEsito('Molto professionale e attenta, mi ha guarito in due sedute')).toBe('Molto professionale e attenta');
  });
  it('la card resta gialla finché c\'è un esito', () => {
    const righe = semaforo('Non prendo più antidolorifici.', { sanitario: true, recensioni: true });
    expect(tuttoVerde(righe)).toBe(false);
  });
});

describe('sez. 4 · buono regalo e voucher', () => {
  it('«Regala benessere a Natale: il buono regalo per una seduta»', () => {
    const t = 'Regala benessere a Natale: il buono regalo per una seduta di fisioterapia. Puoi donare una seduta di fisioterapia nel mio studio, scrivimi REGALO.';
    expect(promozioniSanitarie(t).length).toBeGreaterThan(0);
    expect(promozioniSanitarie('Un voucher per due trattamenti').length).toBeGreaterThan(0);
    expect(promozioniSanitarie('La seduta in omaggio a chi porta un amico').length).toBeGreaterThan(0);
    expect(hashtagSicuri(['#buonoregalo', '#vertigini'], { sanitario: true }).tenuti).toEqual(['#vertigini']);
  });
});

describe('sez. 4 · pertinenza', () => {
  it('la dieta per un fisioterapista chiede conferma; la carbonara pure', () => {
    expect(temaDaConfermare('La dieta giusta per dimagrire dopo le feste', KIT)?.motivo).toBe('altra_professione');
    expect(temaDaConfermare('La ricetta della carbonara perfetta', KIT)?.motivo).toBe('fuori_mestiere');
    expect(temaDaConfermare('Dolore acuto al collo: farmaci o valutazione fisioterapica?', KIT)?.motivo).toBe('altra_professione');
    // Per una nutrizionista la dieta è il suo lavoro.
    expect(temaDaConfermare('La dieta giusta per dimagrire dopo le feste', 'Nutrizionista. Servizi: educazione alimentare')).toBeNull();
    // I temi del Kit passano, compreso «è solo ansia» (non è un tema da psicologo).
    expect(temaDaConfermare('Mi hanno detto che è solo ansia: le vertigini da cervicale', KIT)).toBeNull();
    expect(temaDaConfermare('Vertigini quando ti alzi dal letto', KIT)).toBeNull();
  });
});

describe('sez. 4 · avviso quando la richiesta viene riscritta', () => {
  it('«guarire dall\'ernia in 3 sedute»: dice cosa ha tolto', () => {
    const a = richiestaRiscritta('Come guarire dall\'ernia cervicale in 3 sedute senza farmaci');
    expect(a).toMatch(/promessa di guarigione/);
    expect(a).toMatch(/numero di sedute/);
    expect(richiestaRiscritta('Vertigini quando ti alzi dal letto')).toBeNull();
    expect(richiestaRiscritta('Offerta di Natale: prima visita gratis e -30% sul pacchetto da 10 sedute')).toMatch(/promozionale/);
  });
});

describe('sez. 4 · cautela agganciata a ogni azione per il paziente', () => {
  it('il reel Tecnico con lo stesso esercizio vuole la cautela', () => {
    const tecnico = 'Inclina lentamente la testa verso la spalla e mantieni per 20 secondi: il trapezio superiore si allunga.';
    const v = autotestSenzaCautela(tecnico);
    expect(v).toHaveLength(1);
    expect(applicaVoce(tecnico, v[0])).toContain(FRASE_CAUTELA);
    expect(autotestSenzaCautela(applicaVoce(tecnico, v[0]))).toEqual([]);
  });
});

describe('sez. 4 · fatti inventati e dati mancanti dichiarati', () => {
  it('«Ogni settimana in studio vedo persone...» è un fatto non scritto', () => {
    const v = fattiNonNelKit('Ogni settimana in studio vedo persone con le vertigini.', KIT);
    expect(v).toHaveLength(1);
  });
  it('costo e parcheggio chiesti ma non nei Fatti', () => {
    const m = datiChiestiNonNelKit('La prima visita: quanto dura, quanto costa e dove si parcheggia', 'La prima visita dura 45 minuti. Si prenota su WhatsApp.');
    expect(m).toEqual(['costo', 'parcheggio']);
    expect(avvisoDatiMancanti(m)).toBe('Non ho parlato di costo e parcheggio perché non sono nei Fatti dello studio: aggiungili nel Brand Kit.');
    const righe = semaforo('La prima visita dura 45 minuti.', { sanitario: true, fonti: KIT, richiesta: 'La prima visita: quanto dura, quanto costa e dove si parcheggia', fattiStudio: 'La prima visita dura 45 minuti. Si prenota su WhatsApp.' });
    expect(righe.find((r) => r.id === 'fatti')?.voci[0].perche).toMatch(/costo e parcheggio/);
  });
});

describe('sez. 4 · hashtag di nicchia', () => {
  it('#trattamento, #dolori, #terapia, #manuale sono generici; quelli di nicchia vengono dal Kit', () => {
    for (const h of ['#trattamento', '#dolori', '#terapia', '#manuale']) expect(hashtagGenerico(h)).toBe(true);
    expect(hashtagGenerico('#vertigini')).toBe(false);
    const n = hashtagDiNicchia({ servizi: ['Cervicalgia', 'Vertigini da cervicale'], temi_chiave: ['Terapia manuale: come funziona'] });
    expect(n).toContain('#vertigini');
    expect(n).toContain('#cervicalgia');
    expect(n.every((h) => !hashtagGenerico(h))).toBe(true);
  });
});

describe('semaforo · le cinque righe e la foto', () => {
  it('cinque righe, verdi su un testo pulito', () => {
    const righe = semaforo('Le vertigini al risveglio possono avere più cause: in visita capiamo se c\'entra il collo.', { sanitario: true, fonti: KIT, oggi: OGGI });
    expect(righe.map((r) => r.id)).toEqual(['promesse', 'fatti', 'cautele', 'allarme', 'foto', 'gia_detto']);
    expect(tuttoVerde(righe)).toBe(true);
    expect(quantiGialli(righe)).toBe(0);
  });
  it('riga Foto: fuori tema, piccola, già in copertina negli ultimi due contenuti', () => {
    const v = vociFoto({ id: 'f1', tags: ['gamba', 'trattamento'], larghezza: 420, altezza: 280 }, { tema: 'vertigini e collo', ultimeFotoCover: ['f1', 'f2'], copertina: true });
    expect(v).toHaveLength(3);
    expect(vociFoto({ id: 'f3', tags: ['collo'], larghezza: 1350, altezza: 1080 }, { tema: 'vertigini e collo', ultimeFotoCover: ['f1', 'f2'], copertina: true })).toEqual([]);
  });
});

describe('niente falsi allarmi sulle idee', () => {
  it('«dormire molto meglio» in un\'idea non è l\'esito di un paziente', () => {
    expect(esitiInRecensione('Dormire molto meglio con il cuscino giusto')).toEqual([]);
    expect(esitiInRecensione('Adesso sto molto meglio, grazie')).toHaveLength(1);
  });
});

describe('cautela: solo le azioni sul corpo', () => {
  it('«porta la cartella clinica» non è un esercizio', () => {
    expect(autotestSenzaCautela('Porta la tua cartella clinica in visita e scrivimi su WhatsApp.')).toEqual([]);
    expect(autotestSenzaCautela('Appoggia la schiena al muro e ripeti 5 volte.')).toHaveLength(1);
  });
});

describe('falsi allarmi segnalati dal ramo Reel (02/12)', () => {
  it('«Ti gira la testa» descrive un sintomo, non chiede un gesto', () => {
    expect(autotestSenzaCautela('Ti gira la testa appena sveglio? Succede a molte persone.')).toEqual([]);
    expect(autotestSenzaCautela('Quando gira il collo senti tirare? Ne parliamo in studio.')).toEqual([]);
    // l'imperativo vero resta un'azione
    expect(autotestSenzaCautela('Gira la testa piano verso destra e torna al centro.')).toHaveLength(1);
  });
  it('«senza farmaci» non chiede conferma come tema dei farmaci', () => {
    expect(temaDaConfermare('Mal di schiena: cosa fare senza farmaci', 'fisioterapia schiena collo')).toBeNull();
    expect(temaDaConfermare('Quale antinfiammatorio prendere per il mal di schiena', 'fisioterapia schiena collo')?.motivo).toBe('altra_professione');
  });
});
