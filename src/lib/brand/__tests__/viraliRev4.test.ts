// Note revisione v4 del reparto social (27/11/2026), sezione Video virali.
import { describe, it, expect } from 'vitest';
import {
  argomentoVideo,
  senzaDoppioni,
  stessoVideo,
  durataComeLeFrasi,
  durataDalleFrasi,
  eFuoriNicchia,
  fuoriNicchia,
  inserzioneNonUsabile,
  leggiAnalisi,
  leggiCopione,
  linguaDelTesto,
  paeseDalProfilo,
  promptCopione,
  senzaNomiDiCampo,
  videoAdatto,
  ETICHETTA_SOLDI,
  type AnalisiVideo,
} from '../virali';

const BASE: AnalisiVideo = {
  lingua: 'it', durata_s: 11, trascrizione: [], testi_a_schermo: [], format: 'Challenge', topic: '', seed: '',
  contrarian_take: '', hook: { parlato: '', testo: '', visivo: '', tipo_parlato: '' }, struttura: ['passo'],
  cta: { testo: '', tipo: 'nessuna' }, layout: '', inquadratura: '', elementi: [], perche_funziona: [], semplice: false, cosa_serve: [],
};

describe('video adatto a essere rifatto', () => {
  it('un ballo senza parlato non è adatto, e lo dice', () => {
    const ballo = { ...BASE, elementi: ['coreografia a tempo di musica', 'transizione di outfit'], perche_funziona: ['La transizione di outfit sorprende'] };
    const r = videoAdatto(ballo);
    expect(r.adatto).toBe(false);
    expect(r.motivo).toMatch(/non si parla|ballo/);
  });

  it('pochi secondi di parlato su un ballo restano non adatti', () => {
    const ballo = {
      ...BASE,
      trascrizione: [{ t: '0:00', testo: 'Quando il fisio ti dice di stare fermo', it: '' }],
      elementi: ['ballo di gruppo', 'audio di tendenza'],
    };
    expect(videoAdatto(ballo).adatto).toBe(false);
  });

  it('il giudizio del modello vale', () => {
    expect(videoAdatto({ ...BASE, adatto: false, motivo_non_adatto: 'È un lip sync.' })).toEqual({ adatto: false, motivo: 'È un lip sync.' });
  });

  it('un video parlato è adatto', () => {
    const parlato = {
      ...BASE,
      trascrizione: [{ t: '0:00', testo: 'Se ti fa male il collo quando guidi, prova a fare questo movimento lento per dieci volte prima di partire', it: '' }],
    };
    expect(videoAdatto(parlato).adatto).toBe(true);
    expect(videoAdatto(null).adatto).toBe(true);
  });

  it("legge «adatto» dall'analisi del modello", () => {
    const a = leggiAnalisi(JSON.stringify({ ...BASE, trascrizione: [], hook: { parlato: 'x' }, adatto: false, motivo_non_adatto: 'Solo musica.' }));
    expect(a.adatto).toBe(false);
    expect(a.motivo_non_adatto).toBe('Solo musica.');
  });
});

describe('copione: durata ed etichette', () => {
  const dieciFrasi = [
    'Hai mal di testa che parte dal collo?', 'Succede spesso a chi lavora seduto.', 'Il problema sono i muscoli alla base del cranio.',
    'Siediti dritto con le spalle basse.', 'Porta il mento indietro piano.', 'Mantieni la posizione per dieci secondi.',
    'Ripeti cinque volte.', 'Fallo due volte al giorno.', 'Se il dolore è forte, fatti vedere.', 'Commenta COLLO e ti rispondo.',
  ];

  it('la durata si calcola dalle parole, non dall\'originale', () => {
    const c = leggiCopione(JSON.stringify({ frasi: dieciFrasi, durata_stimata_s: 11 }), 'vicina');
    // ~66 parole a 2,5 al secondo
    expect(c.durata_stimata_s).toBeGreaterThan(20);
    expect(c.durata_stimata_s).toBe(durataDalleFrasi(c.frasi));
  });

  it('i nomi di campo non arrivano a schermo', () => {
    expect(senzaNomiDiCampo("Ripeti l'hook_parlato a fine video")).toBe("Ripeti la frase d'apertura a fine video");
    expect(senzaNomiDiCampo('Scrivi il testo_in_alto grande')).toBe('Scrivi il testo in alto grande');
    expect(senzaNomiDiCampo('hook_parlato')).toBe("la frase d'apertura");
    expect(senzaNomiDiCampo('La parola chiave è COLLO')).toBe('La parola chiave è COLLO');
    expect(senzaNomiDiCampo('#mal_di_schiena e @dr_rossi restano')).toBe('#mal_di_schiena e @dr_rossi restano');
    expect(senzaNomiDiCampo('campo_strano qui')).toBe('campo strano qui');
    const c = leggiCopione(JSON.stringify({ frasi: ['Uno due tre.', 'Quattro cinque.', 'Sei sette.'], testi_a_schermo: [{ quando: '0-3 s', testo: 'hook_parlato' }] }), 'esatta');
    expect(c.testi_a_schermo[0].testo).not.toContain('_');
  });

  it("il prompt chiede la lunghezza in parole e, da un'inserzione, niente slogan", () => {
    const analisi = { ...BASE, trascrizione: [{ t: '0:00', testo: 'Questa è una frase detta nel video originale che conta parole utili per la lunghezza', it: '' }] };
    const p = promptCopione({ analisi, tipo: 'esatta', brand: {}, bloccoProfessione: '', origine: { piattaforma: 'inserzione Meta', handle: 'x', paese: 'IT', views: null } });
    expect(p).toContain('circa 15 parole');
    expect(p).toContain('non gli slogan');
    expect(p).toContain('mai i nomi dei campi');
    expect(p).not.toContain('"durata_stimata_s"');
  });
});

describe('argomento sulla card', () => {
  it("usa l'idea dell'analisi, poi la didascalia pulita, poi la trascrizione", () => {
    expect(argomentoVideo({ analisi: { ...BASE, seed: 'Il collo rigido viene dal modo in cui dormi' } })).toBe('Il collo rigido viene dal modo in cui dormi');
    expect(argomentoVideo({ didascalia: '🔥 Tre esercizi per la spalla che fa male #fisioterapia @studio https://x.it' })).toBe('Tre esercizi per la spalla che fa male');
    expect(argomentoVideo({ didascalia: '#fyp', trascrizione: 'Oggi ti spiego perché il ginocchio scricchiola' })).toBe('Oggi ti spiego perché il ginocchio scricchiola');
    expect(argomentoVideo({ didascalia: '' })).toBe('');
    expect(argomentoVideo({ didascalia: 'parola '.repeat(40) }, 30).endsWith('…')).toBe(true);
  });
});

describe('account fuori nicchia', () => {
  const running = [
    'Long run di 18 km stamattina, che fatica ragazzi', 'Il mio outfit preferito per correre in inverno',
    'Colazione prima della mezza maratona, cosa mangio', 'Vlog: una settimana con me tra lavoro e corsa',
    'Le mie scarpe nuove per la maratona di Roma', 'Tramonto sul lungomare dopo il ripetute',
  ];
  it('un profilo di running non è da fisioterapista', () => {
    const r = fuoriNicchia({ nome: 'Giulia Runs', bio: 'Runner · lifestyle · Roma', didascalie: running }, 'fisioterapista');
    expect(r).toMatch(/^Fuori nicchia: nessuno dei 6 video parla/);
    expect(eFuoriNicchia(r)).toBe(true);
    expect(eFuoriNicchia('Profilo non trovato o privato')).toBe(false);
  });

  it('un fisioterapista in tema resta, anche con qualche video personale', () => {
    const fisio = [
      'Dolore alla spalla quando alzi il braccio? Ecco perché', 'Tre esercizi per il mal di schiena da scrivania',
      'Il mio cane in studio oggi', 'Ginocchio che fa male scendendo le scale', 'Buon Natale a tutti i pazienti',
    ];
    expect(fuoriNicchia({ didascalie: fisio }, 'fisioterapista')).toBeNull();
  });

  it('nome o bio con la professione bastano; poche didascalie non decidono', () => {
    expect(fuoriNicchia({ bio: 'Fisioterapista sportivo', didascalie: running }, 'fisioterapista')).toBeNull();
    expect(fuoriNicchia({ didascalie: running.slice(0, 3) }, 'fisioterapista')).toBeNull();
  });
});

describe('lingua e paese del profilo', () => {
  it('riconosce italiano e inglese', () => {
    expect(linguaDelTesto('Ti spiego perché il dolore al collo non passa con lo stretching')).toBe('it');
    expect(linguaDelTesto('This is how you fix your posture when you work from home with the laptop')).toBe('en');
    expect(linguaDelTesto('ok')).toBeNull();
  });

  it('un profilo inglese non risulta Italia', () => {
    expect(paeseDalProfilo({ lingua: 'en', scelto: 'IT' })).toBe('ALTRO');
    expect(paeseDalProfilo({ lingua: 'en', scelto: 'US' })).toBe('US');
    expect(paeseDalProfilo({ regione: 'us', lingua: 'en', scelto: 'IT' })).toBe('US');
    expect(paeseDalProfilo({ regione: 'GB', scelto: 'IT' })).toBe('ALTRO');
    expect(paeseDalProfilo({ lingua: 'it', scelto: 'US' })).toBe('IT');
    expect(paeseDalProfilo({ lingua: null, scelto: 'US' })).toBe('US');
  });
});

describe('inserzioni che un sanitario può prendere a modello', () => {
  it('fuori la palestra che promette e garantisce', () => {
    expect(inserzioneNonUsabile({ pagina: 'FitLab Palestra', testo: 'Goditi la vita senza dolori. Soddisfatti o rimborsati.' })).toBe('promette un risultato');
    expect(inserzioneNonUsabile({ pagina: 'Body Gym', testo: 'Allenati con noi per stare bene' })).toMatch(/palestra/);
  });

  it('fuori le promozioni e le promesse in inglese', () => {
    expect(inserzioneNonUsabile({ pagina: 'Studio di Fisioterapia Rossi', testo: 'Prima visita gratis solo fino a domenica' })).toMatch(/promozione/);
    expect(inserzioneNonUsabile({ pagina: 'Move PT Clinic', testo: 'Get rid of back pain in 3 sessions' })).toBe('promette un risultato');
  });

  it('dentro lo studio che spiega cosa fa', () => {
    expect(inserzioneNonUsabile({ pagina: 'Studio di Fisioterapia Rossi', testo: 'In visita capiamo da dove nasce il dolore al collo e ti spieghiamo cosa fare.' })).toBeNull();
    expect(inserzioneNonUsabile({ pagina: 'Coach Marco', testo: 'Allenamento di forza per la schiena' }, 'personal_trainer')).toBeNull();
  });

  it('il titolo della scheda non promette soldi', () => {
    expect(Object.values(ETICHETTA_SOLDI).join(' ')).not.toMatch(/soldi/i);
  });
});

describe('libreria: stesso video su Instagram e TikTok (prova dal vivo del 01/12/2026)', () => {
  const ig = { id: 'a', handle: 'dr.lucatapparo', didascalia: '🫨 Oggi: Sbandamenti, Vertigini, Acufeni, Nausea e… #cervicale', durata_s: 41 };
  const tt = { id: 'b', handle: 'dr.lucatapparo', didascalia: 'Oggi: sbandamenti, vertigini, acufeni, nausea e #cervicale #fyp', durata_s: 42 };

  it('la stessa didascalia dello stesso autore è un doppione, si tiene la prima copia', () => {
    expect(senzaDoppioni([ig, tt]).map((v) => v.id)).toEqual(['a']);
  });

  it('il doppione su una pagina dopo sparisce anche se la prima copia era già in lista', () => {
    expect(senzaDoppioni([tt], [ig])).toEqual([]);
  });

  it('autori diversi, didascalie corte o durate diverse restano', () => {
    expect(senzaDoppioni([ig, { ...tt, handle: 'altro.autore' }])).toHaveLength(2);
    expect(senzaDoppioni([{ ...ig, didascalia: 'Ogni volta così' }, { ...tt, didascalia: 'Ogni volta così' }])).toHaveLength(2);
    expect(senzaDoppioni([ig, { ...tt, durata_s: 90 }])).toHaveLength(2);
    expect(senzaDoppioni([ig, { ...tt, durata_s: null }])).toHaveLength(1);
  });

  it('emoji, accenti, maiuscole, punteggiatura e hashtag in fondo non contano', () => {
    expect(stessoVideo(
      { handle: 'X', didascalia: 'Perché la città è così? Ecco cosa fare!!' },
      { handle: 'x', didascalia: '👉 perche la citta e cosi ecco cosa fare #fyp #perte' },
    )).toBe(true);
  });
});

describe('copione: la durata in «Come girarlo» è quella delle frasi (prova del 01/12/2026)', () => {
  it('sostituisce la durata scritta dal modello, non i tempi degli esercizi', () => {
    expect(durataComeLeFrasi([
      'Durata totale circa 40-45 secondi, mantenendo un ritmo rapido simile all\'originale.',
      'Il video dura circa 50 s.',
      'Tieni la posizione 10 secondi e mostrala una volta.',
      'Inquadratura fissa a mezzo busto.',
    ], 36)).toEqual([
      'Durata totale circa 36 secondi, mantenendo un ritmo rapido simile all\'originale.',
      'Il video dura circa 36 secondi.',
      'Tieni la posizione 10 secondi e mostrala una volta.',
      'Inquadratura fissa a mezzo busto.',
    ]);
  });

  it('senza durata calcolata non tocca niente', () => {
    expect(durataComeLeFrasi(['Durata 40 secondi'], null)).toEqual(['Durata 40 secondi']);
  });
});
