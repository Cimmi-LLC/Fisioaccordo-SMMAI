// Revisione v7 del reparto social (08/12/2026): Script reel e Video virali.
// Un test per ogni regola nuova che si controlla senza modello. Studi,
// persone, numeri e indirizzi sono di fantasia: il repo è pubblico.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  AVVISO_TELEFONO, alPluraleDelloStudio, alTu, cifreDaParola, correggiForme, formeSbagliate, jsonDaTesto, letturaGemini,
  primaPersonaSingolare, senzaTelefonoDetto, telefoniDetti, telefoniInCifre, telefonoDalKit, vociAlVoi,
} from '../parlato';
import {
  AVVISO_PROMOZIONE, avvisiConRichiesta, avvisiDellaRichiesta, azionePerIlPaziente, captionCautelaSoloSeServe, cautelaSoloSeServe,
  contraddizioniCon, contraddizioniNelLotto, coseNegate, daRiscrivereNelLotto, hashtagDiNicchia, parlatoDelloScript, pezziDelloScript,
  scriptDaRiprovare,
} from '../copioneReel';
import {
  gancioNonHook, parlatoDelCopione, regolaPersona, senzaNomiDiCampo, vociParlatoDelCopione, type Copione,
} from '../virali';
import { FRASE_CAUTELA } from '../semaforo';

const ROOT = resolve(__dirname, '../../../..');
const leggi = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');

// Kit di fantasia: numero inventato.
const KIT = 'Studio Fisio Prova\nFisioterapia\nTel. 0123 456 7890';

// ── 1. «Tu» e «voi» ────────────────────────────────────────────────────

describe('v7 · 1. chi ascolta è sempre «tu»', () => {
  it('porta al «tu» verbi, imperativi, clitici e aggettivi', () => {
    expect(alTu('Provate questo. Da seduti, fate scendere le spalle e tenete la posizione.'))
      .toBe('Prova questo. Da seduto, fai scendere le spalle e tieni la posizione.');
    expect(alTu('Vi svegliate col collo rigido e appena cercate di girarvi sentite tirare.'))
      .toBe('Ti svegli col collo rigido e appena cerchi di girarti senti tirare.');
    expect(alTu('Se volete prenotare, scrivete VISITA.')).toBe('Se vuoi prenotare, scrivi VISITA.');
    expect(alTu('Fermatevi e respirate.')).toBe('Fermati e respira.');
    expect(alTu('Non girate la testa di scatto.')).toBe('Non girare la testa di scatto.');
    expect(alTu('Ci trovate in centro.')).toBe('Ci trovi in centro.');
  });

  it('non tocca le parole fra virgolette né i nomi che sembrano verbi', () => {
    expect(alTu('Le camminate lunghe aiutano.')).toBe('Le camminate lunghe aiutano.');
    expect(alTu('Molti dicono «non ce la fate più».')).toBe('Molti dicono «non ce la fate più».');
  });

  it('vociAlVoi trova il «voi» rimasto', () => {
    expect(vociAlVoi('Provate a girare la testa.').length).toBeGreaterThan(0);
    expect(vociAlVoi('Prova a girare la testa.')).toEqual([]);
  });

  it('corregge «scrivite» e le forme sbagliate', () => {
    expect(formeSbagliate('Scrivite VISITA qui sotto.')).toEqual([{ sbagliata: 'Scrivite', giusta: 'Scrivete' }]);
    expect(correggiForme('Qual\'è il motivo? Un pò di calma, perchè serve.')).toBe('Qual è il motivo? Un po\' di calma, perché serve.');
    // Nel parlato finito diventa «scrivi».
    expect(correggiForme(alTu('Se vi riconoscete, scrivite COLLO.'))).toBe('Se ti riconosci, scrivi COLLO.');
  });

  it('lo studio parla come dice il Kit: «noi» se il Kit è al plurale', () => {
    expect(alPluraleDelloStudio('Voglio che inizi da qui. Posso dirti una cosa: scrivimi e ti rispondo.'))
      .toBe('Vogliamo che inizi da qui. Possiamo dirti una cosa: scrivici e ti rispondiamo.');
    expect(alPluraleDelloStudio('Nel mio studio valuto come ti muovi.')).toBe('Nel nostro studio valutiamo come ti muovi.');
    expect(primaPersonaSingolare('Io valuto, nel mio studio.')).toEqual(expect.arrayContaining(['Io', 'valuto', 'mio']));
    expect(primaPersonaSingolare('Lo diciamo nel nostro studio, «il mio collo» lo dicono i pazienti.')).toEqual([]);
    expect(primaPersonaSingolare('Noi valutiamo, nel nostro studio.')).toEqual([]);
  });

  it('parlatoDelloScript: al «tu», persona del Kit e forme giuste su tutto lo script', () => {
    const out = parlatoDelloScript({
      sezioni: [
        { nome: 'GANCIO', testo: 'Vi svegliate col collo bloccato?', testo_a_schermo: 'Collo bloccato?' },
        { nome: 'CTA', testo: 'Se vi riconoscete, scrivite COLLO e vi rispondo.', testo_a_schermo: 'Scrivete COLLO' },
      ],
      caption: 'Provate domattina.',
      titolo: 'Collo al mattino',
    }, { plurale: true, kit: KIT });
    expect(out.sezioni[0].testo).toBe('Ti svegli col collo bloccato?');
    expect(out.sezioni[1].testo).toBe('Se ti riconosci, scrivi COLLO e ti rispondiamo.');
    expect(out.sezioni[1].testo_a_schermo).toBe('Scrivi COLLO');
    expect(out.caption).toBe('Prova domattina.');
    expect(vociAlVoi(out.sezioni.map((s) => s.testo).join(' '))).toEqual([]);
  });

  it('il prompt del reel separa chi parla (Kit) da chi ascolta («tu»)', () => {
    const f = leggi('supabase/functions/generate-reel-script/index.ts');
    expect(f).toContain('REGOLA DI PERSONA (revisione v7)');
    expect(f).toContain('Chi ascolta è sempre UNA persona');
    expect(f).toContain('parlatoDelloScript(');
    expect(f).toContain('vociAlVoi(parlato(p))');
  });
});

// ── 2. Il telefono non si dice ─────────────────────────────────────────

describe('v7 · 2. il numero di telefono va a schermo, non a voce', () => {
  it('legge i numeri in lettere', () => {
    expect(cifreDaParola('quattrocentocinquantasei')).toBe('456');
    expect(cifreDaParola('zero')).toBe('0');
    expect(cifreDaParola('trecentodieci')).toBe('310');
    expect(cifreDaParola('centotto')).toBe('108');
    expect(cifreDaParola('una')).toBeNull();
    expect(cifreDaParola('collo')).toBeNull();
  });

  it('trova il telefono in cifre e in lettere, non un conto fino a cinque', () => {
    expect(telefoniDetti('Chiamaci allo 0123 456 7890.').length).toBe(1);
    expect(telefoniDetti('Chiamaci allo zero uno due tre quattrocentocinquantasei settantotto novanta.').length).toBe(1);
    expect(telefoniDetti('Conta uno, due, tre, quattro, cinque e rilascia.')).toEqual([]);
    expect(telefoniDetti('Tieni per 30 secondi, 3 volte.')).toEqual([]);
  });

  it('toglie il numero dal parlato e dice dove trovarlo', () => {
    const r = senzaTelefonoDetto('Per prenotare chiamaci allo zero uno due tre quattrocentocinquantasei settantotto novanta.', { kit: KIT });
    expect(r.numero).toBe('0123 456 7890');
    expect(r.testo).not.toMatch(/\d|quattrocento|settantotto/);
    expect(r.testo).toMatch(/numero che vedi sullo schermo/);
    expect(telefonoDalKit(KIT)).toBe('0123 456 7890');
  });

  it('nello script il numero passa al testo a schermo, con la nota per chi registra', () => {
    const out = parlatoDelloScript({
      sezioni: [{ nome: 'CTA', testo: 'Chiamaci allo 0123 456 7890 per prenotare.', testo_a_schermo: 'Prenota la visita', inquadratura: 'Primo piano' }],
    }, { kit: KIT });
    expect(out.numero).toBe('0123 456 7890');
    expect(telefoniDetti(out.sezioni[0].testo)).toEqual([]);
    expect(out.sezioni[0].testo_a_schermo).toContain('Tel. 0123 456 7890');
    expect(out.sezioni[0].inquadratura).toMatch(/non dirlo a voce/);
  });

  it('nella caption il numero scritto in lettere torna in cifre', () => {
    expect(telefoniInCifre('Chiama lo zero uno due tre quattrocentocinquantasei settantotto novanta.', { kit: KIT }))
      .toContain('0123 456 7890');
  });

  it('il server avvisa chi registra', () => {
    expect(AVVISO_TELEFONO).toMatch(/non si dice a voce/);
    expect(leggi('supabase/functions/generate-reel-script/index.ts')).toContain('avvisi.push(AVVISO_TELEFONO)');
  });
});

// ── 3. Lo script che non arriva ────────────────────────────────────────

describe('v7 · 3. risposta del modello letta per intero e script chiesto di nuovo', () => {
  it('letturaGemini unisce tutte le parti e dice perché si è fermato', () => {
    const l = letturaGemini({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'pensiero', thought: true }, { text: '{"sezioni":[{"nome":"GAN' }, { text: 'CIO","testo":"Ciao"}]}' }] } }],
    });
    expect(l.testo).toBe('{"sezioni":[{"nome":"GANCIO","testo":"Ciao"}]}');
    expect(l.motivo).toBe('STOP');
    const vuota = letturaGemini({ candidates: [{ finishReason: 'RECITATION' }], promptFeedback: { blockReason: '' } });
    expect(vuota).toEqual({ testo: '', motivo: 'RECITATION', blocco: '' });
    expect(letturaGemini({ promptFeedback: { blockReason: 'SAFETY' } }).blocco).toBe('SAFETY');
  });

  it('jsonDaTesto legge il JSON anche fra ``` o dopo una frase', () => {
    expect(jsonDaTesto('```json\n{"sezioni":[{"testo":"a"}]}\n```')).toEqual({ sezioni: [{ testo: 'a' }] });
    expect(jsonDaTesto('Ecco lo script: {"sezioni":[{"testo":"a"}]} fine')).toEqual({ sezioni: [{ testo: 'a' }] });
    expect(jsonDaTesto('[{"sezioni":[{"testo":"a"}]}]')).toEqual({ sezioni: [{ testo: 'a' }] });
    expect(jsonDaTesto('{"sezioni":[]}')).toBeNull();
    expect(jsonDaTesto('')).toBeNull();
    expect(jsonDaTesto('{"angoli":[{"titolo":"x"}]}', 'angoli')).toEqual({ angoli: [{ titolo: 'x' }] });
  });

  it('si riprova una risposta vuota o illeggibile, non le troppe richieste o il tempo scaduto', () => {
    expect(scriptDaRiprovare(null)).toBe(true);
    expect(scriptDaRiprovare(new Error('Lo script è arrivato incompleto e non sono riuscito a leggerlo.'))).toBe(true);
    expect(scriptDaRiprovare(new Error('Il servizio di scrittura è sovraccarico in questo momento. Riprova tra 30 secondi.'))).toBe(true);
    expect(scriptDaRiprovare(new Error('Il servizio di scrittura ha ricevuto troppe richieste. Riprova tra qualche minuto.'))).toBe(false);
    expect(scriptDaRiprovare(new Error("La generazione ha superato i due minuti e l'ho fermata."))).toBe(false);
    expect(scriptDaRiprovare(Object.assign(new Error('Edge Function returned a non-2xx status code'), { context: { status: 429 } }))).toBe(false);
    expect(scriptDaRiprovare(new Error("Il servizio di scrittura non è configurato: avvisa l'assistenza."))).toBe(false);
  });

  it('il server logga il motivo e chiede di nuovo; il client riprova da solo e lo dice', () => {
    const f = leggi('supabase/functions/generate-reel-script/index.ts');
    expect(f).toContain('letturaGemini(r.data)');
    expect(f).toContain('motivo: l.motivo, blocco: l.blocco');
    expect(f).toMatch(/for \(let prova = 1; !parsed && prova <= 2; prova\+\+\)/);
    const h = leggi('src/hooks/useReelScript.ts');
    expect(h).toContain('scriptDaRiprovare(e)');
    expect(h).toContain("count === 1 ? 1 : 2");
    const p = leggi('src/pages/ReelPage.tsx');
    expect(p).toContain('Lo script non è arrivato: lo chiedo di nuovo…');
  });
});

// ── 4. Medicina estetica ───────────────────────────────────────────────

describe('v7 · 4. medicina estetica: conferma e hashtag sul tema', () => {
  it('il server chiede conferma col motivo «fuori_regole» e la pagina ha il suo titolo', () => {
    const f = leggi('supabase/functions/generate-reel-script/index.ts');
    expect(f).toContain('temaFuoriRegole(topic, chi, serviziKit)');
    expect(f).toContain('motivo: "fuori_regole"');
    expect(leggi('src/pages/ReelPage.tsx')).toContain("'Il tema è di medicina estetica'");
    expect(leggi('src/types/reel.ts')).toContain("'fuori_regole'");
  });

  it('niente #fisioterapia o #osteopatia su un tema di medicina estetica', () => {
    const { hashtag, tolti } = hashtagDiNicchia(
      ['fisioterapia', 'osteopatia', 'medicinadellosport', 'peeling', 'fili', 'pelle'],
      { kit: ['Fisioterapia', 'Osteopatia', 'Medicina dello sport', 'Medicina estetica'], tema: 'Fili biostimolanti e peeling per la pelle del viso', sanitario: true, fuoriRegole: true, citta: 'Borgoprova' },
    );
    expect(hashtag).not.toEqual(expect.arrayContaining(['fisioterapia']));
    expect(hashtag).not.toContain('osteopatia');
    expect(hashtag).not.toContain('medicinadellosport');
    expect(hashtag).toContain('peeling');
    expect(hashtag).toContain('borgoprova');
    // Niente pezzi di frase come «filibiostimolantie».
    expect(hashtag.every((h) => !/(?:e|per|la|il)$/.test(h) || h === 'pelle')).toBe(true);
    expect(tolti).toEqual(expect.arrayContaining(['fisioterapia', 'osteopatia']));
  });

  it('come nei post: tema e città, al massimo due voci del Kit', () => {
    const { hashtag } = hashtagDiNicchia(
      ['fisioterapia', 'osteopatia', 'riabilitazione', 'massoterapia', 'cervicale', 'collo'],
      { kit: ['Fisioterapista', 'Fisioterapia', 'Osteopatia', 'Riabilitazione', 'Massoterapia'], tema: 'Cervicale al mattino', sanitario: true, citta: 'Borgoprova' },
    );
    expect(hashtag).toEqual(expect.arrayContaining(['cervicale', 'borgoprova']));
    const delKit = hashtag.filter((h) => ['fisioterapia', 'osteopatia', 'riabilitazione', 'massoterapia'].includes(h));
    expect(delKit.length).toBeLessThanOrEqual(2);
  });

  it('la città entra anche quando la lista del modello è piena', () => {
    const { hashtag } = hashtagDiNicchia(
      ['cervicale', 'fisioterapia', 'osteopatia', 'cervicalgia', 'collo', 'mobilita', 'rigidita', 'sonno'],
      { kit: ['Fisioterapista', 'Fisioterapia', 'Osteopatia'], tema: 'Cervicale e collo rigido: cervicalgia, mobilità, rigidità e sonno', sanitario: true, citta: 'Borgoprova' },
    );
    expect(hashtag.length).toBeLessThanOrEqual(8);
    expect(hashtag).toContain('borgoprova');
    expect(hashtag).toContain('cervicale');
  });
});

// ── 5. Lotto da cinque ─────────────────────────────────────────────────

describe('v7 · 5. lotto: tesi che non si contraddicono, script falliti, durata', () => {
  const A = 'Il collo rigido al mattino dipende anche dalla scelta del cuscino e da come dormi.';
  const B = 'Il tuo cuscino forse non c\'entra nulla: conta come muovi il collo appena sveglio.';

  it('trova le cose che uno script dice che non c\'entrano', () => {
    expect(coseNegate(B)).toContain('cuscin');
    expect(coseNegate('Non è colpa del materasso.')).toContain('materass');
    expect(coseNegate('Non è il problema principale.')).toEqual([]);
  });

  it('il cuscino fra le cause e «il cuscino non c\'entra» sono in contrasto', () => {
    expect(contraddizioniCon(B, [{ testo: A, nome: 'lo script 1' }])[0]).toMatch(/cusci.*lo script 1/);
    expect(contraddizioniNelLotto([A, B]).map((x) => x.indice)).toEqual([1]);
    expect(contraddizioniNelLotto([A, 'Gira piano la testa prima di alzarti.'])).toEqual([]);
  });

  it('doppioni e contrasti si riscrivono insieme, una volta per script', () => {
    const s = (gancio: string, risposta: string) => pezziDelloScript([
      { nome: 'GANCIO', testo: gancio }, { nome: 'RISPOSTA', testo: risposta }, { nome: 'AZIONE', testo: 'Gira piano la testa.' }, { nome: 'CTA', testo: 'Scrivi COLLO.' },
    ]);
    const lotto = [s('Ti svegli col collo rigido?', A), s('Il collo ti tira appena alzato?', B)];
    const out = daRiscrivereNelLotto(lotto, [A, B]);
    expect(out.length).toBe(1);
    expect(out[0].indice).toBe(1);
    expect(out[0].perche.some((p) => /cusci/.test(p))).toBe(true);
  });

  it('ogni script riceve le tesi degli altri; i falliti si chiedono di nuovo; la durata resta nel 10%', () => {
    const f = leggi('supabase/functions/generate-reel-script/index.ts');
    expect(f).toContain('NON le contraddice');
    expect(f).toContain('contraddizioniCon(parlato(p), tesiAltri)');
    expect(f).toContain('secondi > durata * 1.1');
    expect(f).toMatch(/for \(let giro = 1; giro <= 2/);
    const h = leggi('src/hooks/useReelScript.ts');
    expect(h).toContain("tesi: a.idea || a.titolo || ''");
    expect(h).toContain('await lottoRiscritto(');
    expect(leggi('src/lib/brand/lottoReel.ts')).toContain('daRiscrivereNelLotto(');
  });
});

// ── 6. Richiesta riscritta ─────────────────────────────────────────────

describe('v7 · 6. «Ho riscritto la tua richiesta: …»', () => {
  const STORIA = 'La storia di un nostro paziente che dopo tre mesi è tornato a correre';

  it('la storia di un paziente col risultato dice di aver cambiato la richiesta, non «promozionale»', () => {
    const a = avvisiDellaRichiesta(STORIA, true);
    expect(a.length).toBe(1);
    expect(a[0]).toMatch(/^Ho riscritto la tua richiesta: ho tolto il risultato del paziente/);
    expect(a).not.toContain(AVVISO_PROMOZIONE);
  });

  it('la sola promozione tiene il suo avviso', () => {
    expect(avvisiDellaRichiesta('Prima visita gratuita fino a fine mese', true)).toEqual([AVVISO_PROMOZIONE]);
  });

  it('la pagina aggiunge la frase anche se il server non l\'ha mandata, senza doppioni', () => {
    const a = avvisiConRichiesta([AVVISO_PROMOZIONE, 'Altro avviso'], STORIA, true);
    expect(a[0]).toMatch(/^Ho riscritto la tua richiesta/);
    expect(a).not.toContain(AVVISO_PROMOZIONE);
    expect(a).toContain('Altro avviso');
    expect(avvisiConRichiesta(a, STORIA, true)).toEqual(a);
    expect(avvisiConRichiesta(['Uno'], 'Cervicale al mattino', true)).toEqual(['Uno']);
  });
});

// ── 7. Frase di cautela solo dove serve ────────────────────────────────

describe('v7 · 7. niente cautela dopo «bevi un bicchiere d\'acqua»', () => {
  const ACQUA = 'Prima di ogni pasto bevi un bicchiere d\'acqua e annota come ti senti.';

  it('la frase di cautela stessa non rende «per il paziente» un\'azione che non tocca il corpo', () => {
    // «sintomo» sta dentro la frase di cautela: prima bastava a farla restare.
    expect(azionePerIlPaziente(`${ACQUA} ${FRASE_CAUTELA}`)).toBe(azionePerIlPaziente(ACQUA));
  });

  it('cautelaSoloSeServe toglie la cautela dopo un\'azione senza gesti e la lascia dopo un gesto', () => {
    expect(azionePerIlPaziente(ACQUA)).toBe(false);
    const [senza] = cautelaSoloSeServe([{ nome: 'AZIONE', testo: `${ACQUA} ${FRASE_CAUTELA}` }]);
    expect(senza.testo).not.toContain(FRASE_CAUTELA);
    const [con] = cautelaSoloSeServe([{ nome: 'AZIONE', testo: 'Domattina, prima di alzarti, gira piano la testa a destra e a sinistra.' }]);
    expect(con.testo).toContain(FRASE_CAUTELA);
  });

  it('la caption non forza la cautela quando l\'azione non tocca il corpo', () => {
    const caption = `Gancio\n\n${ACQUA} ${FRASE_CAUTELA}\n\n👉 Scrivi ACQUA`;
    expect(captionCautelaSoloSeServe(caption, { conAzione: false })).not.toContain(FRASE_CAUTELA);
    expect(captionCautelaSoloSeServe('Gancio\n\nGira piano la testa.\n\n👉 Scrivi COLLO', { conAzione: true })).toContain(FRASE_CAUTELA);
  });

  it('il server usa la regola nuova, non più la cautela fissa', () => {
    const f = leggi('supabase/functions/generate-reel-script/index.ts');
    expect(f).toContain('cautelaSoloSeServe(sezioni)');
    expect(f).toContain('captionCautelaSoloSeServe(caption, { conAzione })');
    expect(f).not.toMatch(/\bcautelaNellAzione\(/);
  });
});

// ── 8. Video virali: passi, fatti, «Gancio» ────────────────────────────

function copione(frasi: string[], extra: Partial<Copione> = {}): Copione {
  return {
    titolo: 'Spalla rigida',
    tipo: 'vicina',
    mattoncini_cambiati: [],
    testo_in_alto: 'Spalla rigida?',
    hook_parlato: frasi[0] || '',
    hook_visivo: 'Mano sulla spalla',
    frasi,
    cta: 'Scrivi SPALLA nei commenti.',
    parola_chiave: 'SPALLA',
    lead_magnet: '',
    testi_a_schermo: [],
    come_girarlo: ['Primo piano'],
    didascalia: 'Spalla rigida al mattino.',
    durata_stimata_s: null,
    semplice: true,
    cosa_serve: [],
    ...extra,
  };
}

describe('v7 · 8. copione dei Video virali', () => {
  it('«Hook» diventa «Gancio», anche con l\'articolo', () => {
    expect(gancioNonHook("L'hook ferma chi scorre.")).toBe('Il gancio ferma chi scorre.');
    expect(gancioNonHook("Nell'hook c'è la domanda; gli hook funzionano.")).toBe("Nel gancio c'è la domanda; i ganci funzionano.");
    expect(gancioNonHook('#hook resta un hashtag')).toBe('#hook resta un hashtag');
    expect(senzaNomiDiCampo("Funziona perché l'hook è una domanda.")).toBe('Funziona perché il gancio è una domanda.');
  });

  it('la pagina dei Video virali non dice più «Hook»', () => {
    const p = leggi('src/components/virali/DuplicaPanel.tsx');
    expect(p).not.toMatch(/>\s*Hook:/);
    expect(p).not.toMatch(/stesso hook/);
    expect(leggi('src/pages/ViraliPage.tsx')).not.toMatch(/format, hook|angolo e hook/);
  });

  it('regolaPersona: lo studio segue il Kit, chi guarda è «tu»', () => {
    expect(regolaPersona('noi')).toMatch(/plurale/);
    expect(regolaPersona('io')).toMatch(/singolare/);
    expect(regolaPersona('noi')).toMatch(/«tu»/);
  });

  it('parlatoDelCopione: «voglio che inizi» col Kit al plurale, «voi» al «tu», telefono a schermo', () => {
    const c = parlatoDelCopione(copione([
      'Vi svegliate con la spalla rigida?',
      'Voglio che inizi da un gesto semplice: alza piano il braccio davanti a te.',
      'Posso dirti una cosa: chiamaci allo 0123 456 7890.',
    ]), { persona: 'noi', kit: KIT });
    expect(c.frasi[0]).toBe('Ti svegli con la spalla rigida?');
    expect(c.frasi[1]).toMatch(/^Vogliamo che inizi/);
    expect(c.frasi[2]).toMatch(/^Possiamo dirti/);
    expect(telefoniDetti(c.frasi.join(' '))).toEqual([]);
    expect(c.testi_a_schermo.some((t) => t.testo.includes('0123 456 7890'))).toBe(true);
  });

  it('vociParlatoDelCopione: sequenza annunciata senza i passi, «voi» e persona sbagliata', () => {
    const voci = vociParlatoDelCopione(copione([
      'Hai la spalla rigida?',
      'Prova questa sequenza: alza il braccio davanti a te.',
      'Poi segui il resto della sequenza.',
    ]));
    expect(voci.some((v) => v.frase === 'Poi segui il resto della sequenza.' && /sequenza di passi/.test(v.perche))).toBe(true);
    expect(vociParlatoDelCopione(copione(['Provate ad alzare il braccio.'])).some((v) => /«tu»/.test(v.perche))).toBe(true);
    expect(vociParlatoDelCopione(copione(['Voglio che inizi da qui.']), { persona: 'noi' }).some((v) => /plurale/.test(v.perche))).toBe(true);
    expect(vociParlatoDelCopione(copione(['Voglio che inizi da qui.']), { persona: 'io' }).some((v) => /plurale/.test(v.perche))).toBe(false);
    // I passi scritti uno per frase vanno bene.
    expect(vociParlatoDelCopione(copione([
      'Prova questa sequenza.',
      'Alza piano il braccio davanti a te.',
      'Portalo di lato fino a dove arrivi.',
      'Abbassalo lentamente e respira.',
    ])).some((v) => /sequenza di passi/.test(v.perche))).toBe(false);
  });

  it('il prompt chiede i passi per intero e i fatti dello studio solo dal Kit', () => {
    const v = leggi('src/lib/brand/virali.ts');
    expect(v).toContain('regolaPersona(brand.persona_scrittura)');
    const f = leggi('supabase/functions/duplica-video/index.ts');
    expect(f).toContain('parlatoDelCopione(grezzo, { persona, kit: fonti })');
    expect(f).toContain('vociParlatoDelCopione(c, { persona })');
  });
});
