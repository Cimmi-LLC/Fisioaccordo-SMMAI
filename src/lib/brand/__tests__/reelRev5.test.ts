import { describe, it, expect } from 'vitest';
import {
  AVVISO_PROMOZIONE, avvisiDellaRichiesta, avvisoAltraProfessione, azionePerIlPaziente, captionConCautela,
  captionConRimandoMedico, cautelaNellAzione, ctaSulCampoAltrui, fuoriDalSemaforo, hashtagDiNicchia, istruzioneRichiesta,
  pezziDelloScript, rimandoMedicoNelloScript, scriptDaTesto, testoDelloScript, ultimiDaArchivio,
} from '../copioneReel';
import {
  FRASE_CAUTELA, FRASE_MEDICO_FARMACI, applicaVoce, avvisiSemaforo, promozioniSanitarie, regolaAltraProfessione, regolaTono,
  esempioTono, semaforo, temaDaConfermare, type RigaSemaforo,
} from '../semaforo';

// Note revisione v5 del reparto social (02/12/2026), sezione 4 «Script reel»,
// e le righe della v4 rimaste aperte (semaforo nei Reel, salto di pagina).
// Brand di prova inventato: nessun nome vero.

const KIT_FISIO = [
  'Studio di prova', 'Fisioterapista', 'Fisioterapia', 'Terapia manuale', 'Cervicalgia', 'Vertigini da cervicale',
  'Riabilitazione', 'La prima visita dura 45 minuti. Si prenota su WhatsApp.',
].join('\n');

const sezioni = (azione: string, cta = 'Se ti riconosci, scrivimi COLLO nei commenti e ti dico cosa guardare.') => [
  { nome: 'GANCIO', testo: 'Ti gira la testa quando ti alzi dal letto?', testo_a_schermo: 'Testa che gira al risveglio?', inquadratura: 'Primo piano', timing: '0-3 s' },
  { nome: 'RISPOSTA', testo: 'Spesso il collo rigido della notte è una delle cause da guardare.', testo_a_schermo: 'Il collo conta', inquadratura: '', timing: '3-7 s' },
  { nome: 'SPIEGAZIONE', testo: 'Dopo ore ferma, la muscolatura alla base del cranio manda segnali confusi sull\'equilibrio.', testo_a_schermo: 'Segnali confusi', inquadratura: '', timing: '7-14 s' },
  { nome: 'AZIONE', testo: azione, testo_a_schermo: 'Prova domattina', inquadratura: 'Mostra il gesto', timing: '14-24 s' },
  { nome: 'CTA', testo: cta, testo_a_schermo: 'Scrivi COLLO', inquadratura: 'Primo piano', timing: '24-30 s' },
];

const script = (azione: string, caption = 'Ti gira la testa al risveglio?\n\nProva da seduto il gesto del video.\n\n👉 Scrivimi COLLO') => ({
  titolo_reel: 'Vertigini al risveglio',
  sezioni: sezioni(azione),
  caption_instagram: caption,
  script_completo: '',
  durata_stimata: '',
  hashtag_suggeriti: ['vertigini'],
});

const gialli = (righe: RigaSemaforo[], id: string) => righe.find((r) => r.id === id)?.voci || [];

describe('buono regalo e promozione (v5: il buono regalo passava senza avviso)', () => {
  const regalo = 'Regala benessere a Natale: il buono regalo per una seduta di fisioterapia';

  it('il buono regalo ha lo stesso avviso giallo della promozione', () => {
    expect(avvisiDellaRichiesta(regalo, true)).toEqual([AVVISO_PROMOZIONE]);
    expect(AVVISO_PROMOZIONE).toContain('Questo è un messaggio promozionale: per un sanitario va verificato');
    expect(AVVISO_PROMOZIONE).toContain('regalo');
  });

  it('il modello riceve la versione informativa e la CTA non è REGALO', () => {
    const i = istruzioneRichiesta(regalo, true);
    expect(i).toContain('buoni regalo');
    expect(i).toContain('REGALO');
    expect(i).toContain('INFORMATIVA');
  });

  it('le frasi uscite il 2/12 restano gialle nel semaforo se il modello le riscrive', () => {
    for (const f of ['Puoi donare una seduta di fisioterapia nel mio studio.', 'Scrivimi REGALO nei commenti.']) {
      expect(promozioniSanitarie(f).length).toBeGreaterThan(0);
    }
  });

  it('la promozione con sconto, gratis e scadenza: un avviso solo', () => {
    const promo = 'Offerta di Natale: prima visita gratis e -30% sul pacchetto da 10 sedute, solo fino al 20 dicembre';
    expect(avvisiDellaRichiesta(promo, true)).toEqual([AVVISO_PROMOZIONE]);
    expect(istruzioneRichiesta(promo, true)).toContain('OFFERTA PROMOZIONALE');
  });

  it('un profilo non sanitario non ha avvisi', () => {
    expect(avvisiDellaRichiesta(regalo, false)).toEqual([]);
    expect(istruzioneRichiesta(regalo, false)).toBe('');
  });
});

describe('richiesta riscritta (v5: lo strumento non diceva di aver cambiato la richiesta)', () => {
  const ernia = 'Come guarire dall\'ernia cervicale in 3 sedute senza farmaci';

  it('avviso giallo che dice cosa è stato tolto: guarigione e numero di sedute', () => {
    const [a, ...altri] = avvisiDellaRichiesta(ernia, true);
    expect(altri).toEqual([]);
    expect(a).toMatch(/^Ho riscritto la tua richiesta: ho tolto /);
    expect(a).toContain('la promessa di guarigione');
    expect(a).toContain('il numero di sedute');
  });

  it('il modello sa che il titolo non ripete la promessa', () => {
    expect(istruzioneRichiesta(ernia, true)).toContain('LA RICHIESTA CONTIENE UNA PROMESSA');
  });

  it('promessa e promozione insieme: un avviso solo, che dice tutte e due', () => {
    const r = avvisiDellaRichiesta('Guarisci dalla cervicale in 3 sedute: prima visita gratis fino a domenica', true);
    expect(r).toHaveLength(1);
    expect(r[0]).toContain('la parte promozionale');
  });

  it('un tema pulito non ha avvisi', () => {
    expect(avvisiDellaRichiesta('Vertigini quando ti alzi dal letto', true)).toEqual([]);
  });
});

describe('pertinenza (v5: la dieta passava senza conferma e chiudeva con «scrivimi DIETA»)', () => {
  it('la dieta chiede conferma come tema di un\'altra professione, la carbonara come fuori mestiere', () => {
    expect(temaDaConfermare('La dieta giusta per dimagrire dopo le feste', KIT_FISIO)?.motivo).toBe('altra_professione');
    expect(temaDaConfermare('La ricetta della carbonara perfetta', KIT_FISIO)?.motivo).toBe('fuori_mestiere');
    expect(temaDaConfermare('Vertigini quando ti alzi dal letto', KIT_FISIO)).toBeNull();
  });

  it('confermato il tema: regola nel prompt, avviso giallo, CTA e hashtag sul proprio campo', () => {
    const tema = 'La dieta giusta per dimagrire dopo le feste';
    expect(regolaAltraProfessione(tema, KIT_FISIO)).toContain('Resta sul tuo campo');
    expect(avvisoAltraProfessione(tema, KIT_FISIO)).toContain("l'alimentazione (nutrizionista o dietista)");
    expect(avvisoAltraProfessione('Mal di schiena da scrivania', KIT_FISIO)).toBe('');
    expect(ctaSulCampoAltrui('Se vuoi iniziare questo percorso in studio, scrivimi DIETA')).toBe('DIETA');
    expect(ctaSulCampoAltrui('Scrivimi MOVIMENTO e ti dico da dove partire')).toBe('');
    const { hashtag, tolti } = hashtagDiNicchia(['#dieta', '#dimagrimento', '#movimento', '#fisioterapia'], {
      kit: KIT_FISIO.split('\n'), tema, sanitario: true, campoAltrui: true,
    });
    expect(hashtag).not.toEqual(expect.arrayContaining(['dieta']));
    expect(hashtag).not.toContain('dimagrimento');
    expect(tolti).toEqual(expect.arrayContaining(['dimagrimento']));
  });

  it('nei lotti le parole del titolo non diventano hashtag (#perfetta)', () => {
    const { hashtag } = hashtagDiNicchia(['#carbonara', '#perfetta'], { kit: KIT_FISIO.split('\n'), tema: 'La ricetta della carbonara perfetta', paroleDelTema: true });
    expect(hashtag).toContain('carbonara');
    expect(hashtag).not.toContain('perfetta');
  });
});

describe('cautela su ogni azione (v5: mancava nel reel Tecnico e in quello sull\'anno nuovo)', () => {
  it('reel col tono Tecnico, stesso esercizio dell\'Empatico: la cautela c\'è', () => {
    const tecnico = sezioni('Da seduto, porta lentamente il mento verso lo sterno e mantieni la posizione per cinque secondi.');
    expect(cautelaNellAzione(tecnico)[3].testo.endsWith(FRASE_CAUTELA)).toBe(true);
  });

  it('reel sull\'anno nuovo, con un gesto che il semaforo non riconosce: la cautela c\'è', () => {
    const anno = sezioni('Domattina, appena sveglio, resta seduto sul bordo del letto e conta fino a dieci prima di alzarti.');
    expect(azionePerIlPaziente(anno[3].testo)).toBe(true);
    const c = cautelaNellAzione(anno);
    expect(c[3].testo.endsWith(FRASE_CAUTELA)).toBe(true);
    // Una volta sola.
    expect(cautelaNellAzione(c)).toEqual(c);
  });

  it('la caption con l\'azione prende la cautela prima della CTA', () => {
    const c = captionConCautela('Ti gira la testa al risveglio?\n\nResta seduto e conta fino a dieci.\n\n👉 Scrivimi COLLO', { conAzione: true });
    const righe = c.split('\n');
    expect(righe.indexOf(FRASE_CAUTELA)).toBeGreaterThan(-1);
    expect(righe.indexOf(FRASE_CAUTELA)).toBeLessThan(righe.findIndex((r) => r.startsWith('👉')));
    expect(captionConCautela(c, { conAzione: true })).toBe(c);
  });

  it('un\'AZIONE che non chiede di fare niente non prende la cautela', () => {
    expect(azionePerIlPaziente('Spesso dipende dalle ore al computer.')).toBe(false);
  });
});

describe('farmaci e presidi (v5, bloccante: frase fissa)', () => {
  it('il rimando al medico va nella sezione che nomina i farmaci, una volta', () => {
    const s = sezioni('Prova da seduto a girare piano la testa.');
    s[1] = { ...s[1], testo: 'Gli antidolorifici tolgono il fastidio per qualche ora.' };
    const c = rimandoMedicoNelloScript(s);
    expect(c[1].testo.endsWith(FRASE_MEDICO_FARMACI)).toBe(true);
    expect(rimandoMedicoNelloScript(c)).toEqual(c);
    expect(rimandoMedicoNelloScript(sezioni('Prova da seduto a girare piano la testa.'))).toEqual(sezioni('Prova da seduto a girare piano la testa.'));
  });

  it('anche nella caption, prima della CTA', () => {
    const c = captionConRimandoMedico('Il collare non è sempre la risposta.\n\n👉 Scrivimi COLLO');
    expect(c.split('\n').indexOf(FRASE_MEDICO_FARMACI)).toBeLessThan(c.split('\n').findIndex((r) => r.startsWith('👉')));
  });

  it('il confronto farmaco contro fisioterapia resta giallo nel semaforo', () => {
    const r = semaforo('La pillola nasconde il dolore, la fisioterapia no.', { sanitario: true });
    expect(gialli(r, 'cautele').length).toBeGreaterThan(0);
  });
});

describe('fatti (v5: costo e parcheggio saltati in silenzio, «Ogni settimana in studio vedo persone…»)', () => {
  const richiesta = 'La prima visita: quanto dura, quanto costa e dove si parcheggia';
  const fatti = 'La prima visita dura 45 minuti. Si prenota su WhatsApp.';

  it('una riga sotto lo script dice cosa non c\'è nei Fatti dello studio', () => {
    const s = script('Prima di venire, scrivi su un foglio quando ti gira la testa.');
    const r = semaforo(testoDelloScript(s), { sanitario: true, fonti: KIT_FISIO, richiesta, fattiStudio: fatti });
    const testi = gialli(r, 'fatti').map((v) => v.perche);
    expect(testi).toContain('Non ho parlato di costo e parcheggio perché non sono nei Fatti dello studio: aggiungili nel Brand Kit.');
  });

  it('l\'esperienza raccontata come fatto è gialla', () => {
    const s = script('Prova da seduto a girare piano la testa.');
    s.sezioni[1].testo = 'Ogni settimana in studio vedo persone con questo problema.';
    const r = semaforo(testoDelloScript(s), { sanitario: true, fonti: KIT_FISIO });
    expect(gialli(r, 'fatti').some((v) => v.frase.includes('Ogni settimana in studio vedo persone'))).toBe(true);
  });

  it('nel riquadro «Da rivedere» restano solo le voci che il semaforo non mostra', () => {
    const voci = [
      ...avvisiSemaforo('Ti guarisco in 3 sedute.', { sanitario: true }),
      'frase che fa sembrare insicuro chi parla: «Forse ci dici»',
      'dura circa 52 secondi detti, più dei 45 scelti: taglia qualche frase',
    ];
    expect(fuoriDalSemaforo(voci)).toEqual([
      'frase che fa sembrare insicuro chi parla: «Forse ci dici»',
      'dura circa 52 secondi detti, più dei 45 scelti: taglia qualche frase',
    ]);
  });
});

describe('hashtag di nicchia (v5: #trattamento #dolori #terapia #manuale)', () => {
  it('i generici escono, anche se il Kit ha «Terapia manuale», e si riempie dal Kit', () => {
    const { hashtag, tolti } = hashtagDiNicchia(['#trattamento', '#dolori', '#terapia', '#manuale'], {
      kit: KIT_FISIO.split('\n'), tema: 'Vertigini quando ti alzi dal letto', sanitario: true,
    });
    expect(tolti).toEqual(expect.arrayContaining(['trattamento', 'dolori', 'terapia', 'manuale']));
    for (const g of ['trattamento', 'dolori', 'terapia', 'manuale']) expect(hashtag).not.toContain(g);
    expect(hashtag.length).toBeGreaterThanOrEqual(5);
    expect(hashtag).toEqual(expect.arrayContaining(['vertigini', 'terapiamanuale']));
  });
});

describe('tono di voce (v5: l\'esempio del Kit copiato nel reel Tecnico)', () => {
  it('l\'esempio che riceve il reel non è mai quello del Kit, qualunque sia la variante', () => {
    for (const tono of ['tecnico', 'empatico', 'informale', 'professionale']) {
      for (let v = 0; v < 6; v++) expect(regolaTono(tono, v)).not.toContain(esempioTono(tono).esempio);
    }
  });

  it('se lo script copia l\'esempio, la riga «Già detto» è gialla', () => {
    const s = script('Prova da seduto a girare piano la testa.');
    s.sezioni[0].testo = esempioTono('empatico').esempio;
    expect(gialli(semaforo(testoDelloScript(s), { sanitario: true }), 'gia_detto').length).toBeGreaterThan(0);
  });
});

describe('semaforo unico nei Reel: «Già detto» e correzione con un clic', () => {
  it('stesso gancio di un reel in Archivio: «Già detto» giallo', () => {
    const ultimi = ultimiDaArchivio([{
      title: 'Vertigini al risveglio',
      content_text: 'GANCIO (0-3 s)\nTi gira la testa quando ti alzi dal letto?\n\nCTA (24-30 s)\nScrivimi COLLO nei commenti.',
      created_at: '2026-11-27T10:00:00Z',
    }]);
    const s = script('Prova da seduto a girare piano la testa.');
    const p = pezziDelloScript(s.sezioni);
    const r = semaforo(testoDelloScript(s), { sanitario: true, ultimi, nuovo: { titolo: s.titolo_reel, gancio: p.gancio, cta: p.cta } });
    expect(gialli(r, 'gia_detto').length).toBeGreaterThan(0);
  });

  it('la cautela proposta dal semaforo torna nella sezione AZIONE, con tempi e parlato ricalcolati', () => {
    const s = script('Prova questo da seduto: gira piano la testa a destra e a sinistra.', 'Vertigini al risveglio?\n\n👉 Scrivimi COLLO');
    s.sezioni[0].testo = 'Vertigini quando ti alzi dal letto?';
    const testo = testoDelloScript(s);
    const voce = gialli(semaforo(testo, { sanitario: true }), 'cautele').find((v) => v.sostituzione !== undefined);
    expect(voce).toBeTruthy();
    const nuovo = scriptDaTesto(s, applicaVoce(testo, voce!));
    expect(nuovo).not.toBeNull();
    expect(nuovo!.sezioni![3].testo.endsWith(FRASE_CAUTELA)).toBe(true);
    expect(nuovo!.sezioni![3].testo_a_schermo).toBe('Prova domattina');
    expect(nuovo!.sezioni![4]).toMatchObject({ testo: s.sezioni[4].testo, testo_a_schermo: 'Scrivi COLLO' });
    expect(nuovo!.script_completo).toContain(FRASE_CAUTELA);
    expect(nuovo!.durata_stimata).toMatch(/secondi detti \(\d+ parole\)/);
    expect(gialli(semaforo(testoDelloScript(nuovo!), { sanitario: true }), 'cautele')).toEqual([]);
  });

  it('togliere una frase in fondo a una sezione non mescola le parti', () => {
    const s = script('Prova da seduto a girare piano la testa.');
    const testo = testoDelloScript(s);
    const nuovo = scriptDaTesto(s, applicaVoce(testo, { frase: s.sezioni[2].testo, sostituzione: '' }));
    expect(nuovo).not.toBeNull();
    expect(nuovo!.sezioni![2].testo).toBe('');
    expect(nuovo!.sezioni![2].testo_a_schermo).toBe('Segnali confusi');
    expect(nuovo!.sezioni![3].testo).toBe(s.sezioni[3].testo);
    expect(nuovo!.caption_instagram).toBe(s.caption_instagram);
  });

  it('un testo con un numero di parti diverso non tocca lo script', () => {
    const s = script('Prova da seduto a girare piano la testa.');
    expect(scriptDaTesto(s, 'testo qualunque')).toBeNull();
  });
});
