// Prova delle 10 generazioni di fila (08/12/2026): i difetti trovati sul
// brand di prova, un test per ognuno. Studi, persone, numeri e indirizzi sono
// di fantasia («Studio Prova», «Via delle Prove 1, Cittàfinta»): il repo è
// pubblico.
import { describe, it, expect } from 'vitest';
import { correggiForme, jsonDaTesto } from '../parlato';
import { azionePerIlPaziente, cautelaSoloSeServe, numeroNonMantenuto, sistemaAngoli } from '../copioneReel';
import { claimSanitari } from '../metodoCopy';
import { fattiSulloStudio, haAzionePerIlPaziente, linguaggioCheAllarma, smentisceUltimi } from '../semaforo';
import { parolaCoerente, pluraleConIo } from '../postCaroselli';

const CAUTELA = 'Se il sintomo è nuovo, forte o peggiora, fatti vedere prima da un medico.';

describe('angoli del lotto: il modello risponde con un array senza chiave', () => {
  const GANCI = ['Ti svegli con il collo rigido?', 'Lavori al computer otto ore al giorno?', 'Il cuscino alto non è il colpevole.'];
  const AZIONI = ['Prima di alzarti gira piano la testa a destra e a sinistra.', 'Ogni ora alza lo schermo all\'altezza degli occhi.', 'Stasera appoggia la schiena al muro per un minuto.'];
  const angolo = (i: number) => ({ tipo_gancio: 'domanda', titolo: `Angolo ${i}`, idea: `Idea ${i}`, gancio: GANCI[i - 1], errore: '', azione: AZIONI[i - 1], parola_cta: `PAROLA${i}` });

  it('jsonDaTesto mette l\'array sotto la chiave chiesta', () => {
    const testo = JSON.stringify([angolo(1), angolo(2)]);
    const j = jsonDaTesto(testo, 'angoli');
    expect(j).not.toBeNull();
    expect(Array.isArray(j?.angoli)).toBe(true);
    expect((j?.angoli as unknown[]).length).toBe(2);
  });

  it('anche con testo intorno o dentro un blocco di codice', () => {
    const testo = 'Ecco gli angoli:\n```json\n' + JSON.stringify([angolo(1), angolo(2), angolo(3)]) + '\n```';
    const j = jsonDaTesto(testo, 'angoli');
    expect((j?.angoli as unknown[]).length).toBe(3);
  });

  it('sistemaAngoli li legge tutti, diversi', () => {
    const j = jsonDaTesto(JSON.stringify([angolo(1), angolo(2), angolo(3)]), 'angoli');
    const a = sistemaAngoli(j, 3);
    expect(a.length).toBe(3);
    expect(new Set(a.map((x) => x.gancio)).size).toBe(3);
  });

  it('l\'oggetto con la chiave resta com\'era', () => {
    const j = jsonDaTesto(JSON.stringify({ angoli: [angolo(1)] }), 'angoli');
    expect((j?.angoli as unknown[]).length).toBe(1);
  });

  it('un array di stringhe non diventa una lista di angoli', () => {
    expect(jsonDaTesto('["uno", "due"]', 'angoli')).toBeNull();
  });
});

describe('esiti dati per certi nei caroselli', () => {
  const segnati = (t: string) => claimSanitari(t).length > 0;

  it('«ti insegna a muoverti senza fatica» e simili', () => {
    expect(segnati('Il percorso ti insegna a muoverti senza fatica.')).toBe(true);
    expect(segnati('Con questo metodo impari a camminare senza dolore.')).toBe(true);
  });

  it('«così ritrovi…», «lascia spazio a…», «la terapia manuale scioglie…»', () => {
    expect(segnati('Così ritrovi la leggerezza nei movimenti di tutti i giorni.')).toBe(true);
    expect(segnati('La rigidità lascia spazio a movimenti più fluidi.')).toBe(true);
    expect(segnati('La terapia manuale scioglie le tensioni accumulate.')).toBe(true);
  });

  it('non segna chi dice «può», «aiuta», o racconta una credenza', () => {
    expect(segnati('Il movimento mirato può aiutare a ridurre la rigidità.')).toBe(false);
    expect(segnati('Il percorso aiuta a muoverti con meno fatica.')).toBe(false);
    expect(segnati('Molti pensano che la dieta drastica sia l\'unica strada per stare meglio.')).toBe(false);
  });
});

describe('linguaggio che allarma: conseguenze date per certe', () => {
  const allarma = (t: string) => linguaggioCheAllarma(t).length > 0;

  it('segni nuovi trovati nella prova', () => {
    expect(allarma('Se resti fermo, i muscoli iniziano a inviare segnali di dolore.')).toBe(true);
    expect(allarma('Stare seduti tutto il giorno schiaccia i dischi della schiena.')).toBe(true);
    expect(allarma('Se non fai niente, la spalla continua a bloccarsi.')).toBe(true);
  });

  it('una frase che informa senza minacciare resta verde', () => {
    expect(allarma('Il movimento quotidiano tiene attivi i muscoli della schiena.')).toBe(false);
  });
});

describe('due contenuti opposti: niente falsi allarmi', () => {
  const ultimi = [{ titolo: 'Meno massaggi, più movimento', tesi: 'Meno massaggi, più movimento ogni giorno.', quando: '1 dicembre' }];

  it('chi dice anche lui il limite della cosa è coerente', () => {
    expect(smentisceUltimi('Fai massaggi ma la schiena fa ancora male? Il massaggio da solo non basta.', ultimi)).toEqual([]);
  });

  it('chi la sconsiglia anche lui è coerente', () => {
    expect(smentisceUltimi('Meno massaggi passivi e più esercizi a casa.', ultimi)).toEqual([]);
  });

  it('nominarla non vuol dire proporla', () => {
    const sedia = [{ titolo: 'Meno sedia, più passi', tesi: 'Meno sedia e più passi durante la giornata.', quando: '2 dicembre' }];
    expect(smentisceUltimi('La sedia è una maratona che dura otto ore.', sedia)).toEqual([]);
  });

  it('chi la propone davvero resta segnato', () => {
    const stretching = [{ titolo: 'Meno stretching al mattino', tesi: 'Meno stretching appena alzato.', quando: '3 dicembre' }];
    expect(smentisceUltimi('Oggi facciamo stretching: prova a farlo ogni mattina appena alzato.', stretching).length).toBe(1);
  });
});

describe('fatti sullo studio: numeri in lettere e lo scopo in coda', () => {
  const kit = 'Studio Prova, Via delle Prove 1, Cittàfinta. La prima visita dura 50 minuti e comprende la valutazione del movimento.';

  it('«cinquanta minuti» è il «50 minuti» del Kit', () => {
    expect(fattiSulloStudio('Nel mio studio la prima visita dura cinquanta minuti, per capire da dove nasce il problema.', kit)).toEqual([]);
  });

  it('in cifre, con lo scopo in coda', () => {
    expect(fattiSulloStudio('Nel mio studio la prima visita dura 50 minuti, proprio per capire l\'origine del problema.', kit)).toEqual([]);
  });

  it('un numero diverso dal Kit resta segnato', () => {
    expect(fattiSulloStudio('Nel mio studio la prima visita dura novanta minuti.', kit).length).toBeGreaterThan(0);
  });
});

describe('persona «io»: il «noi» che vuol dire «io e te»', () => {
  it('«Capiamo insieme…» e la domanda «Valutiamo la tua schiena?» passano', () => {
    expect(pluraleConIo('Capiamo insieme da dove nasce il fastidio.')).toEqual([]);
    expect(pluraleConIo('Valutiamo la tua schiena?')).toEqual([]);
  });

  it('lo studio al plurale resta segnato', () => {
    expect(pluraleConIo('Nel mio studio valutiamo ogni caso.').length).toBe(1);
    expect(pluraleConIo('Poi inseriamo movimenti mirati.').length).toBe(1);
    expect(pluraleConIo('Ti spiego come lavoriamo.').length).toBe(1);
  });

  it('«noi», «abbiamo» e «siamo» restano segnati anche con «insieme»', () => {
    expect(pluraleConIo('Insieme abbiamo trovato la causa.').length).toBe(1);
  });
});

describe('la parola della CTA resta se il contenuto ne parla', () => {
  it('SCHIENA resta anche se titolo e copertina nominano il massaggio', () => {
    const c = {
      titolo_carosello: 'Il massaggio non basta',
      slides: [
        { hook: 'Il massaggio da solo non basta', testo: '' },
        { titolo: 'La schiena ha bisogno di movimento', testo: 'Una schiena che si muove ogni giorno regge meglio il carico.' },
        { titolo: 'Cosa fare', testo: 'Alzati ogni ora e cammina due minuti.' },
      ],
      caption_instagram: 'La schiena si allena con il movimento.\n\nCommenta SCHIENA e ti rispondo.',
    };
    expect(parolaCoerente('SCHIENA', c)).toBe('SCHIENA');
  });
});

describe('cautela solo dopo un gesto col corpo', () => {
  it('«annotando ogni pasto» non è un gesto', () => {
    const t = 'Prova a iniziare la giornata annotando ogni pasto e ogni movimento.';
    expect(haAzionePerIlPaziente(t)).toBe(false);
    expect(azionePerIlPaziente(t)).toBe(false);
    expect(cautelaSoloSeServe([{ nome: 'AZIONE', testo: `${t} ${CAUTELA}` }])[0].testo).not.toContain(CAUTELA);
  });

  it('«prova a iniziare la giornata girando piano la testa» lo è', () => {
    expect(haAzionePerIlPaziente('Prova a iniziare la giornata girando piano la testa a destra e a sinistra.')).toBe(true);
  });

  it('un gesto vero tiene la cautela', () => {
    const t = 'Prova a girare piano la testa da un lato all\'altro.';
    expect(azionePerIlPaziente(t)).toBe(true);
    expect(cautelaSoloSeServe([{ nome: 'AZIONE', testo: t }])[0].testo).toContain(CAUTELA);
  });
});

describe('reel: refuso a schermo e gancio con un numero', () => {
  it('«Prenota telefoni» → «Prenota al telefono»', () => {
    expect(correggiForme('Prenota telefoni o su WhatsApp')).toBe('Prenota al telefono o su WhatsApp');
    expect(correggiForme('Chiamami telefono o scrivi')).toBe('Chiamami al telefono o scrivi');
    expect(correggiForme('Le prenotazioni telefoniche sono aperte')).toBe('Le prenotazioni telefoniche sono aperte');
  });

  it('«Due abitudini serali» con una sola abitudine', () => {
    const sezioni = [
      { nome: 'GANCIO', testo: 'Due abitudini serali che ti fanno svegliare con il collo rigido.' },
      { nome: 'RISPOSTA', testo: 'Guardare il telefono a letto con la testa piegata.' },
      { nome: 'SPIEGAZIONE', testo: 'Il collo resta piegato per mezz\'ora e al mattino è rigido.' },
      { nome: 'AZIONE', testo: 'Stasera tieni il telefono all\'altezza degli occhi.' },
      { nome: 'CTA', testo: 'Scrivimi COLLO nei commenti.' },
    ];
    expect(numeroNonMantenuto(sezioni)).toBe('Due abitudini');
  });

  it('se lo script arriva alla seconda, va bene', () => {
    const sezioni = [
      { nome: 'GANCIO', testo: 'Due abitudini serali che ti fanno svegliare con il collo rigido.' },
      { nome: 'RISPOSTA', testo: 'La prima: il telefono a letto con la testa piegata. La seconda: il cuscino troppo alto.' },
      { nome: 'AZIONE', testo: 'Stasera tieni il telefono all\'altezza degli occhi.' },
      { nome: 'CTA', testo: 'Scrivimi COLLO nei commenti.' },
    ];
    expect(numeroNonMantenuto(sezioni)).toBe('');
  });

  it('un gancio senza numero non conta', () => {
    expect(numeroNonMantenuto([{ nome: 'GANCIO', testo: 'Ti svegli con il collo rigido?' }, { nome: 'RISPOSTA', testo: 'Succede spesso.' }])).toBe('');
  });
});
