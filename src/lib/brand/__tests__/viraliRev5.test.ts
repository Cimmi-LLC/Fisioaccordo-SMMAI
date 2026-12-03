// Note revisione v5 del reparto social (02/12/2026): sezioni 5 (Video virali),
// 6 (Trend), 7 (Competitor) e i refusi della sezione 8. Nomi e profili di
// fantasia: il repo è pubblico.
import { describe, it, expect } from 'vitest';
import {
  applicaAlCopione,
  casoDiUnPaziente,
  conVociInPiu,
  fraseDaDire,
  fuoriNicchia,
  inserzioneNonUsabile,
  letturaLibreria,
  materialeNelKit,
  prossimaLettura,
  ripulisciCopione,
  senzaIntercalari,
  senzaSeguiIlProfilo,
  testoPerSemaforo,
  videoFuoriNicchia,
  vociDelCopione,
  zoneNominate,
  type Copione,
} from '../virali';
import { avvisoDopoRisultati, avvisoTema, fraseTolte, ideaDaScartare, filtraIdee, type KitPerIdee } from '../ideeSicure';
import { competitorFuoriNicchia, pulisciAnalisiCompetitor } from '../analisiCompetitor';
import { semaforo, quantiGialli } from '../semaforo';

const KIT: KitPerIdee = {
  servizi: ['Fisioterapia per cervicalgia', 'Trattamento delle vertigini di origine cervicale'],
  categorie: ['cervicale', 'vertigini'],
  temi_chiave: ['cervicalgia e vertigini'],
  descrizione: 'Studio di fisioterapia per collo e vertigini.',
  target_pazienti: 'Adulti con dolore al collo e capogiri',
} as KitPerIdee;

function copione(frasi: string[], extra: Partial<Copione> = {}): Copione {
  return {
    titolo: 'Vertigini al risveglio',
    tipo: 'vicina',
    mattoncini_cambiati: ['topic'],
    testo_in_alto: 'Ti gira la testa appena sveglio?',
    hook_parlato: frasi[0],
    hook_visivo: 'Primo piano, persona seduta sul letto',
    frasi,
    cta: frasi[frasi.length - 1],
    parola_chiave: 'COLLO',
    lead_magnet: '',
    testi_a_schermo: [],
    come_girarlo: ['Telefono in verticale. Durata circa 40 secondi.'],
    didascalia: 'Ti gira la testa appena sveglio?\nSegui per altri video su questo tema.\n#vertigini #cervicale',
    durata_stimata_s: null,
    semplice: true,
    cosa_serve: [],
    ...extra,
  };
}

// ── 5. Video virali ─────────────────────────────────────────────────────

describe('v5 · copione: sintassi parlata dell\'originale', () => {
  it('«Quindi ancora una volta, le zone sollecitate saranno…» perde gli intercalari', () => {
    expect(senzaIntercalari('Quindi ancora una volta, le zone sollecitate saranno collo e spalle.'))
      .toBe('Le zone sollecitate saranno collo e spalle.');
  });

  it('«Il primo passo, quindi, per…» perde l\'inciso ma resta una promessa per il semaforo', () => {
    const f = fraseDaDire('Il primo passo, quindi, per eliminare quei sintomi di vertigini è capire da dove vengono.');
    expect(f).toBe('Il primo passo per eliminare quei sintomi di vertigini è capire da dove vengono.');
    expect(quantiGialli(semaforo(f, { sanitario: true }))).toBeGreaterThan(0);
  });

  it('«Ecco perché» e «Ora alza il braccio» restano (non sono intercalari)', () => {
    expect(senzaIntercalari('Ecco perché succede.')).toBe('Ecco perché succede.');
    expect(senzaIntercalari('Ora alza il braccio piano.')).toBe('Ora alza il braccio piano.');
  });

  it('la chiusura «se seguirai questo profilo» sparisce, il resto della frase resta', () => {
    expect(senzaSeguiIlProfilo('E se seguirai questo profilo, troverai altri esercizi per il collo.'))
      .toBe('Troverai altri esercizi per il collo.');
    const c = ripulisciCopione(copione([
      'Ti gira la testa appena sveglio?',
      'Quindi ancora una volta, le zone sollecitate saranno collo e spalle.',
      'Se seguirai questo profilo, ne parleremo ancora.',
    ]));
    expect(c.frasi.join(' ')).not.toMatch(/quindi|seguirai|ancora una volta/i);
    expect(c.durata_stimata_s).toBeGreaterThan(0);
    expect(c.come_girarlo[0]).toContain(`circa ${c.durata_stimata_s} secondi`);
  });
});

describe('v5 · copione: esercizio rimasto da un\'altra parte del corpo', () => {
  const frasi = [
    'Ti gira la testa appena sveglio?',
    'Sdraiati a pancia in su con le mani dietro la testa e respira gonfiando la zona lombare.',
    'Ripeti dieci volte e commenta COLLO.',
  ];
  it('respirazione per la zona lombare in un video sulle vertigini → cautela', () => {
    const voci = vociDelCopione({ ...copione(frasi), argomento: 'vertigini al risveglio', tema_originale: 'mal di schiena lombare' });
    const cautele = voci.filter((v) => v.riga === 'cautele');
    expect(cautele).toHaveLength(1);
    expect(cautele[0].voce.frase).toBe(frasi[1]);
    expect(cautele[0].voce.perche).toContain('zona lombare');
    // Nessuna sostituzione: il pannello offre «Riscrivi con un clic».
    expect(cautele[0].voce.sostituzione).toBeUndefined();
  });

  it('esercizio per il collo in un video sulle vertigini → nessuna voce (il collo è vicino)', () => {
    const voci = vociDelCopione({
      ...copione(['Ti gira la testa?', 'Ruota piano il collo a destra e a sinistra, cinque volte.', 'Commenta COLLO.']),
      argomento: 'vertigini al risveglio',
      tema_originale: 'mal di schiena lombare',
    });
    expect(voci.filter((v) => v.riga === 'cautele')).toHaveLength(0);
  });

  it('le zone si riconoscono anche con parole diverse', () => {
    expect(zoneNominate('capogiri e sbandamenti')).toContain('testa');
    expect(zoneNominate('dolore alla bassa schiena')).toContain('lombare');
    expect(zoneNominate('riabilitazione del pavimento pelvico dopo il parto')).toContain('pelvi');
  });

  it('la voce entra nella riga «cautele» del semaforo comune, una volta sola', () => {
    const c = { ...copione(frasi), argomento: 'vertigini al risveglio', tema_originale: 'mal di schiena lombare' };
    const extra = vociDelCopione(c);
    const righe = conVociInPiu(semaforo(testoPerSemaforo(c), { sanitario: true }), [...extra, ...extra]);
    const cautele = righe.find((r) => r.id === 'cautele')!;
    expect(cautele.verde).toBe(false);
    // Una volta sola la voce del copione (zona sbagliata); la stessa frase ha
    // anche la voce comune «manca la frase di cautela», che è un'altra cosa.
    expect(cautele.voci.filter((v) => v.frase === frasi[1] && v.perche.includes('zona lombare'))).toHaveLength(1);
    expect(cautele.voci.some((v) => v.frase === frasi[0])).toBe(false);
  });
});

describe('v5 · copione: promesse e materiale che il Kit non ha', () => {
  it('«Seguimi e starai meglio» → promessa', () => {
    const voci = vociDelCopione(copione(['Ti gira la testa?', 'Seguimi e in due settimane starai meglio.', 'Commenta COLLO.']));
    expect(voci.some((v) => v.riga === 'promesse')).toBe(true);
  });

  it('guida gratuita promessa a uno studio che non ce l\'ha → fatto, con la frase sostitutiva', () => {
    const c = copione(['Ti gira la testa?', 'Commenta COLLO e ti mando la mia guida gratuita.'], { lead_magnet: 'Guida gratuita sulle vertigini' });
    const voci = vociDelCopione(c, { kit: 'Fisioterapia per collo e vertigini' });
    const fatto = voci.find((v) => v.riga === 'fatti');
    expect(fatto?.voce.sostituzione).toBe('Commenta COLLO e ti rispondo sul tuo caso.');
    expect(materialeNelKit('Guida gratuita', 'Nel Kit: guida per chi soffre di vertigini')).toBe(true);
    expect(materialeNelKit('Ti rispondo sul tuo caso', '')).toBe(true);
  });
});

describe('v5 · copione: le correzioni del semaforo tornano nei campi giusti', () => {
  const frasi = ['Ti gira la testa appena sveglio?', 'Seguimi e starai meglio.', 'Commenta COLLO e ti rispondo.'];
  it('sostituire una frase cambia solo quella; hook e invito finale restano', () => {
    const c = copione(frasi);
    const nuovo = testoPerSemaforo(c).replace('Seguimi e starai meglio.', 'Ti spiego da dove può venire.');
    const d = applicaAlCopione(c, nuovo);
    expect(d.frasi).toEqual([frasi[0], 'Ti spiego da dove può venire.', frasi[2]]);
    expect(d.hook_parlato).toBe(frasi[0]);
    expect(d.cta).toBe(frasi[2]);
    expect(d.testo_in_alto).toBe(c.testo_in_alto);
    expect(d.didascalia).toBe(c.didascalia);
  });

  it('togliere una frase la toglie dal copione e ricalcola la durata', () => {
    const c = ripulisciCopione(copione(frasi));
    const nuovo = testoPerSemaforo(c).replace('Seguimi e starai meglio.\n', '');
    const d = applicaAlCopione(c, nuovo);
    expect(d.frasi).toEqual([frasi[0], frasi[2]]);
    expect(d.durata_stimata_s).toBeLessThan(c.durata_stimata_s!);
  });

  it('un testo uguale lascia il copione com\'era', () => {
    const c = copione(frasi);
    expect(applicaAlCopione(c, testoPerSemaforo(c))).toBe(c);
  });
});

describe('v5 · libreria ferma', () => {
  it('ultima lettura il 2/11, oggi 2/12 → ferma, prossima lunedì 7/12 alle 3 UTC', () => {
    const oggi = new Date('2026-12-02T10:00:00Z');
    const l = letturaLibreria(['2026-11-02T03:05:00Z', '2026-11-01T03:04:00Z', null], oggi);
    expect(l.ultima?.toISOString()).toBe('2026-11-02T03:05:00.000Z');
    expect(l.giorniFa).toBe(30);
    expect(l.ferma).toBe(true);
    expect(l.prossima.toISOString()).toBe('2026-12-07T03:00:00.000Z');
  });

  it('letta lunedì scorso → non ferma', () => {
    const l = letturaLibreria(['2026-11-30T03:02:00Z'], new Date('2026-12-02T10:00:00Z'));
    expect(l.ferma).toBe(false);
  });

  it('di lunedì dopo le 3 la prossima è il lunedì dopo; prima delle 3 è oggi', () => {
    expect(prossimaLettura(new Date('2026-12-07T04:00:00Z')).toISOString()).toBe('2026-12-14T03:00:00.000Z');
    expect(prossimaLettura(new Date('2026-12-07T02:00:00Z')).toISOString()).toBe('2026-12-07T03:00:00.000Z');
  });

  it('mai letta → ferma', () => {
    expect(letturaLibreria([], new Date('2026-12-02T10:00:00Z')).ferma).toBe(true);
  });
});

describe('v5 · profilo fuori nicchia e video motivazionale in classifica', () => {
  const corsa = [
    'Every mile is a promise you keep to yourself. Keep going.',
    'Sunday long run done, coffee and good vibes with the crew.',
    'New running shoes unboxing: which ones should I race in?',
    'Marathon training week 12, mindset is everything.',
    'Morning routine that changed my life: wake up at 5am.',
  ];
  it('il profilo di corsa e lifestyle è fuori nicchia per un fisioterapista (0 su 5)', () => {
    const r = fuoriNicchia({ nome: 'Runner di fantasia', bio: 'Run. Travel. Repeat.', didascalie: corsa }, 'fisioterapista');
    expect(r).toMatch(/^Fuori nicchia: nessuno dei 5 video parla/);
  });

  it('un fisioterapista con nome nel profilo resta in nicchia', () => {
    expect(fuoriNicchia({ nome: 'Fisioterapista di fantasia', didascalie: corsa }, 'fisioterapista')).toBeNull();
  });

  it('il video motivazionale in inglese esce dalla classifica anche senza segno sull\'account', () => {
    expect(videoFuoriNicchia({ didascalia: corsa[0] + ' ' + corsa[3] }, 'fisioterapista')).toBe(true);
    expect(videoFuoriNicchia({ didascalia: 'Tre cose da sapere sulle vertigini che arrivano dal collo.' }, 'fisioterapista')).toBe(false);
    // Senza testo non si giudica.
    expect(videoFuoriNicchia({ didascalia: 'Keep going' }, 'fisioterapista')).toBe(false);
  });
});

describe('v5 · inserzioni: il caso di un paziente resta fuori', () => {
  it('«La storia di [Nome]… tutto è cambiato» è una testimonianza', () => {
    const testo = 'La storia di Marta: frattura complessa del polso, mesi di fatica. Tutto è cambiato quando è arrivata nel nostro studio.';
    expect(casoDiUnPaziente(testo)).toBe(true);
    expect(inserzioneNonUsabile({ pagina: 'Studio di fisioterapia di fantasia', testo }))
      .toBe('racconta il caso di un paziente (testimonianza)');
  });

  it('una persona con nome ed età e il suo esito è una testimonianza', () => {
    expect(casoDiUnPaziente('Giulia, 42 anni, è arrivata da noi con il mal di schiena. Oggi corre di nuovo.')).toBe(true);
  });

  it('un\'inserzione che spiega cosa succede in visita resta', () => {
    const testo = 'In prima visita valutiamo come si muove il collo e ti spieghiamo da dove può venire il fastidio.';
    expect(casoDiUnPaziente(testo)).toBe(false);
    expect(inserzioneNonUsabile({ pagina: 'Studio di fisioterapia di fantasia', testo })).toBeNull();
  });
});

// ── 6. Trend ────────────────────────────────────────────────────────────

describe('v5 · Trend: refuso nel singolare', () => {
  it('«Ne ho tolto 1», «Ne ho tolti 3», al femminile «Ne ho tolta 1»', () => {
    expect(fraseTolte(1)).toBe('Ne ho tolto 1');
    expect(fraseTolte(3)).toBe('Ne ho tolti 3');
    expect(fraseTolte(1, 'f')).toBe('Ne ho tolta 1');
    expect(fraseTolte(2, 'f')).toBe('Ne ho tolte 2');
  });
});

describe('v5 · Trend: avviso coerente con la lista', () => {
  const tema = 'riabilitazione del pavimento pelvico dopo il parto';
  const dalKit = [
    'Perché le vertigini al risveglio possono venire dal collo',
    'Tre domande da fare a chi ha cervicalgia',
    'Cosa succede in una prima visita per il collo',
  ];
  it('prima della ricerca l\'avviso dice «le idee sono in tema»', () => {
    expect(avvisoTema(tema, KIT, 'fisioterapista')).toContain('le idee sono in tema');
  });

  it('se le idee arrivate sono tutte sul Kit, l\'avviso lo dice', () => {
    const a = avvisoDopoRisultati(tema, KIT, 'fisioterapista', dalKit);
    expect(a).toContain('le idee qui sotto sono prese dal tuo Brand Kit');
    expect(a).not.toContain('le idee sono in tema');
  });

  it('se le idee parlano del tema, l\'avviso dice di pubblicarle solo se lo tratti', () => {
    const inTema = ['Pavimento pelvico dopo il parto: cosa valutare', 'Esercizi per il pavimento pelvico: quando iniziare'];
    expect(avvisoDopoRisultati(tema, KIT, 'fisioterapista', inTema)).toContain('parlano di «riabilitazione del pavimento pelvico dopo il parto»');
  });

  it('criptovalute: fuori mestiere, temi dal Kit', () => {
    expect(avvisoDopoRisultati('investire in criptovalute', KIT, 'fisioterapista', dalKit)).toContain('non c\'entra con il tuo lavoro');
  });
});

describe('v5 · Trend e Competitor: la parola vietata del Kit', () => {
  it('«Il ruolo della postura della testa in avanti» esce se il Kit dice di non dire «postura»', () => {
    const motivo = ideaDaScartare('Il ruolo della postura della testa in avanti', { sanitario: true, coseDaNonDire: ['postura'] });
    expect(motivo).toMatch(/nel tuo Brand Kit hai scritto di non dire/);
    expect(ideaDaScartare('Il ruolo della testa in avanti', { sanitario: true, coseDaNonDire: ['postura'] })).toBeNull();
  });

  it('vale anche per chi non è sanitario', () => {
    const { tolte } = filtraIdee(['Tre segnali posturali quotidiani'], (x) => x, { sanitario: false, coseDaNonDire: ['postura'] });
    expect(tolte).toHaveLength(1);
  });
});

// ── 7. Competitor ───────────────────────────────────────────────────────

describe('v5 · Competitor: consigli filtrati col motivo', () => {
  it('«Tre segnali posturali quotidiani» e #postura escono, col motivo', () => {
    const r = pulisciAnalisiCompetitor({
      opportunities: ['Tre segnali posturali quotidiani', 'Spiegare cosa succede in prima visita'],
      content_ideas: [{ idea: 'Storia di successo di una paziente', why: 'fa fiducia' }, { idea: 'Tre domande sulle vertigini', why: 'chiare' }],
      hashtag_analysis: { suggested: ['#postura', '#vertigini'] },
    }, { sanitario: true, coseDaNonDire: ['postura'] });
    expect(r.opportunities).toEqual(['Spiegare cosa succede in prima visita']);
    expect(r.content_ideas.map((i) => i.idea)).toEqual(['Tre domande sulle vertigini']);
    expect(r.hashtag_analysis.suggested).toEqual(['#vertigini']);
    expect(r.tolte).toBe(3);
    expect(r.tolte_dettaglio?.map((t) => t.testo)).toEqual(['Tre segnali posturali quotidiani', 'Storia di successo di una paziente', '#postura']);
    expect(r.tolte_dettaglio?.every((t) => t.motivo.length > 0)).toBe(true);
  });
});

describe('v5 · Competitor: profilo fuori nicchia analizzato come collega', () => {
  it('il profilo di corsa riceve l\'avviso, senza doppio punto e con «post»', () => {
    const a = competitorFuoriNicchia({
      handle: 'runner.di.fantasia',
      nome: 'Runner',
      bio: 'Run. Travel. Repeat.',
      didascalie: [
        'Every mile is a promise you keep to yourself. Keep going.',
        'Sunday long run done, coffee and good vibes with the crew.',
        'New running shoes unboxing: which ones should I race in?',
        'Marathon training week 12, mindset is everything.',
      ],
      temi: ['maratone', 'scarpe da corsa'],
    }, KIT, 'fisioterapista');
    expect(a).toMatch(/^@runner\.di\.fantasia parla d'altro rispetto al tuo lavoro: nessuno dei 4 post parla/);
    expect(a).not.toMatch(/\.\./);
  });

  it('senza didascalie bastano gli argomenti letti fuori dai servizi del Kit', () => {
    const a = competitorFuoriNicchia({ handle: 'x', didascalie: [], temi: ['maratone', 'scarpe da corsa'] }, KIT, 'fisioterapista');
    expect(a).toContain('parla d\'altro rispetto al tuo Brand Kit');
  });

  it('un collega che parla di collo e vertigini non riceve avvisi', () => {
    const a = competitorFuoriNicchia({
      handle: 'collega',
      nome: 'Fisioterapista di fantasia',
      didascalie: ['Vertigini e collo: cosa sapere', 'Cervicalgia al mattino', 'Il collo rigido dopo il lavoro', 'Capogiri quando ti alzi'],
      temi: ['vertigini', 'cervicale'],
    }, KIT, 'fisioterapista');
    expect(a).toBeNull();
  });
});
