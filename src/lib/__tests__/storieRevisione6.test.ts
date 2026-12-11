// Storie: i difetti trovati dai due revisori sulle correzioni v4/v5 (giro
// v6, 03/12/2026), ognuno sul caso esatto. Nomi di studi e pazienti inventati.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  OPZIONI_FREQUENZA, TESTO_DOPO_DIAGNOSI, commentoNeutro, commentoSondaggio, diagnosiNelQuiz, esitiDellaRecensione, frasiCheScelgono,
  letteraRisposta, nominaDiagnosi, opzioniDelQuiz, promptBlocco, recensioneSenzaEsiti, rifinisciStorie, senzaDiagnosiNelQuiz,
  titoloComeDomanda, type ClienteStorie, type Storia,
} from '../storiePrompt';
import { righeDelLotto, righeRecensione, testoStoria } from '../storieSemaforo';
import {
  RIGA_CURSORE, STORIE_CURSORE_MASSIMO, SERVIZIO_CARICO, conNumero, fraseStorieArrivate, messaggioErroreStorie, nRecensioni, nStorie,
} from '../storie';
import { esitoInvioStorie, messaggioLottoNonEliminato, messaggioTemplate } from '../storieMessaggi';
import { applicaVoce, esitiInRecensione, recensioneSenzaEsiti as recensioneSenzaEsitiNucleo, semaforo, tuttoVerde } from '../brand/semaforo';

const studio: ClienteStorie = {
  name: 'Studio Prova',
  city: 'Ancona',
  focus: 'cervicale e vertigini',
  sanitario: true,
  kit: {
    descrizione: 'Studio di fisioterapia per cervicale e vertigini',
    servizi: ['Trattamento della cervicale', 'Riabilitazione vestibolare'],
    temi_chiave: ['collo rigido', 'vertigini', 'paura di girare la testa in macchina'],
    persona_scrittura: 'io',
  },
};
const ctx = { cliente: studio, oggi: new Date('2026-12-03T10:00:00') };
const storia = (o: Partial<Storia>): Storia => ({ type: 'quiz', cardType: 'normal', typeLabel: '', emoji: '', headline: '', text: '', photoQuery: null, ...o });
const sorgente = (p: string) => readFileSync(resolve(__dirname, '../../..', p), 'utf8');

describe('v6 Storie, 1. quiz «Capita al risveglio»: mai una diagnosi come risposta', () => {
  // Il caso della revisione v5, com'era uscito.
  const risveglio = [
    storia({ cardType: 'quiz_domanda', headline: 'Capita al risveglio', text: 'A. Vertigini da cervicale\nB. Stanchezza\nC. Freddo' }),
    storia({ cardType: 'quiz_risposta', headline: 'Risposta: A', text: 'Spesso dipende dal collo.' }),
  ];

  it('la diagnosi «A. Vertigini da cervicale» non resta la risposta giusta: il quiz diventa un sondaggio', () => {
    const [d, r] = rifinisciStorie(risveglio, studio);
    expect(opzioniDelQuiz(d.text).some((o) => nominaDiagnosi(o.testo))).toBe(false);
    expect(d.text).toBe('A. Sì, spesso\nB. A volte\nC. Mai');
    expect(d.sondaggio).toBe(true);
    expect(r.sondaggio).toBe(true);
    expect(letteraRisposta(r.headline)).toBeNull();
    expect(r.headline).toBe('Cosa ne penso');
    // Anche la spiegazione della diagnosi («dipende dal collo») se ne va.
    expect(r.text).toBe(TESTO_DOPO_DIAGNOSI);
    expect(d.corretto!.join(' ')).toMatch(/Una diagnosi non può essere la risposta di un quiz: tolta «A\. Vertigini da cervicale»/);
    expect(diagnosiNelQuiz(d, r)).toBeNull();
  });

  it('il titolo è una domanda naturale: «Ti capita al risveglio?», mai «Capita al risveglio: qual è quella giusta?»', () => {
    const [d] = rifinisciStorie(risveglio, studio);
    expect(d.headline).toBe('Ti capita al risveglio?');
    expect(d.headline).not.toMatch(/qual è quella giusta/);
  });

  it('dopo la correzione la riga Cautele è verde (la voce gialla serviva solo finché la diagnosi c\'era)', () => {
    expect(righeDelLotto(risveglio, ctx)[0].find((x) => x.id === 'cautele')!.verde).toBe(false);
    const righe = righeDelLotto(rifinisciStorie(risveglio, studio), ctx);
    expect(righe.every((r) => r.find((x) => x.id === 'cautele')!.verde)).toBe(true);
    expect(righe.every((r) => tuttoVerde(r))).toBe(true);
  });

  it('una diagnosi che non era la risposta giusta si toglie e la lettera si rinumera', () => {
    const out = senzaDiagnosiNelQuiz(
      { headline: 'Da cosa dipende il collo rigido al mattino?', text: 'A. Ernia\nB. Cuscino troppo alto\nC. Freddo' },
      { headline: 'Risposta: B' },
    );
    expect(out).toEqual({
      domanda: { headline: 'Da cosa dipende il collo rigido al mattino?', text: 'A. Cuscino troppo alto\nB. Freddo' },
      sondaggio: false,
      lettera: 'A',
      tolte: '«A. Ernia»',
    });
    const [d, r] = rifinisciStorie([
      storia({ cardType: 'quiz_domanda', headline: 'Da cosa dipende il collo rigido al mattino?', text: 'A. Ernia\nB. Cuscino troppo alto\nC. Freddo' }),
      storia({ cardType: 'quiz_risposta', headline: 'Risposta: B', text: 'Spesso il cuscino tiene il collo storto tutta la notte.' }),
    ], studio);
    expect(d.text).toBe('A. Cuscino troppo alto\nB. Freddo');
    expect(r.headline).toBe('Risposta: A');
    expect(d.sondaggio).toBeUndefined();
  });

  it('una domanda sul perché con la diagnosi come risposta diventa un sondaggio sulle opzioni rimaste', () => {
    const out = senzaDiagnosiNelQuiz(
      { headline: 'Da cosa dipende il giramento al risveglio', text: 'A. Labirintite\nB. Stanchezza\nC. Poco sonno' },
      { headline: 'Risposta: A' },
    );
    expect(out).toMatchObject({
      domanda: { headline: 'Da cosa dipende il giramento al risveglio?', text: 'A. Stanchezza\nB. Poco sonno' },
      sondaggio: true,
      lettera: null,
    });
    expect(OPZIONI_FREQUENZA).toEqual(['Sì, spesso', 'A volte', 'Mai']);
  });

  it('i titoli dei quiz che non sono domande', () => {
    expect(titoloComeDomanda('Capita al risveglio', 'quiz')).toBe('Ti capita al risveglio?');
    expect(titoloComeDomanda('Succede in macchina', 'frequenza')).toBe('Ti succede in macchina?');
    expect(titoloComeDomanda('Vertigini al risveglio', 'frequenza')).toBe('Vertigini al risveglio: ti capita?');
    expect(titoloComeDomanda('La paura in macchina', 'sondaggio')).toBe('La paura in macchina: tu cosa fai?');
    expect(titoloComeDomanda('Il collo rigido al mattino', 'quiz')).toBe('Il collo rigido al mattino: secondo te?');
    expect(titoloComeDomanda('Da cosa dipende il collo rigido', 'quiz')).toBe('Da cosa dipende il collo rigido?');
    expect(titoloComeDomanda('Ti gira la testa quando ti alzi.', 'quiz')).toBe('Ti gira la testa quando ti alzi?');
    for (const modo of ['quiz', 'sondaggio', 'frequenza'] as const) {
      expect(titoloComeDomanda('Capita al risveglio', modo)).not.toMatch(/qual è quella giusta/);
    }
  });

  it('rifinire due volte non cambia più niente (lotto riaperto dallo Storico)', () => {
    const una = rifinisciStorie(risveglio, studio);
    const due = rifinisciStorie(una, studio);
    expect(due.map((s) => [s.headline, s.text, s.sondaggio])).toEqual(una.map((s) => [s.headline, s.text, s.sondaggio]));
  });
});

describe('v6 Storie, 1. sondaggio: il commento non dà ragione a nessuna opzione', () => {
  const macchina = (commento: string, headline = 'Risposta: A', sondaggio?: boolean) => [
    storia({ cardType: 'quiz_domanda', headline: 'La paura in macchina', text: 'A. Giro tutto il busto\nB. Guido solo di giorno\nC. Evito i parcheggi', sondaggio }),
    storia({ cardType: 'quiz_risposta', headline, text: commento, sondaggio }),
  ];
  const opzioni = opzioniDelQuiz('A. Giro tutto il busto\nB. Guido solo di giorno\nC. Evito i parcheggi');

  it('«Girare il busto protegge il collo.» dà ragione all\'opzione A: sparisce', () => {
    expect(frasiCheScelgono('Girare il busto protegge il collo.', opzioni)).toEqual(['Girare il busto protegge il collo.']);
    const [, r] = rifinisciStorie(macchina('Girare il busto protegge il collo.'), studio);
    expect(r.sondaggio).toBe(true);
    expect(r.headline).toBe('Cosa ne penso');
    expect(r.text).not.toMatch(/busto/i);
    expect(r.text).toBe(commentoSondaggio(true));
    expect(r.corretto!.join(' ')).toMatch(/dava ragione a una delle opzioni/);
  });

  it('anche se il modello ha già scritto «sondaggio»: un verdetto nel commento sparisce', () => {
    const [, r] = rifinisciStorie(macchina('È normale avere paura. Guidare solo di giorno è la scelta giusta.', 'Cosa ne penso', true), studio);
    expect(r.text).toBe('È normale avere paura.');
    expect(commentoNeutro('La A è quella che consiglio.', opzioni, false)).toBe(commentoSondaggio(false));
    expect(commentoSondaggio(false)).toMatch(/raccontaci la tua/);
  });

  it('un commento neutro resta com\'è', () => {
    const neutro = 'Ognuno trova il suo modo. Raccontami il tuo rispondendo a questa storia.';
    expect(commentoNeutro(neutro, opzioni, true)).toBe(neutro);
    expect(commentoNeutro(commentoSondaggio(true), opzioni, true)).toBe(commentoSondaggio(true));
  });

  it('riscritto a mano: il semaforo lo segna nella riga Fatti e lo toglie con un clic', () => {
    const lotto = [
      storia({ cardType: 'quiz_domanda', headline: 'Come guidi con il collo rigido?', text: 'A. Giro tutto il busto\nB. Guido solo di giorno', sondaggio: true }),
      storia({ cardType: 'quiz_risposta', headline: 'Cosa ne penso', text: 'Girare il busto protegge il collo. Raccontami il tuo modo rispondendo a questa storia.', sondaggio: true }),
    ];
    const fatti = righeDelLotto(lotto, ctx)[1].find((x) => x.id === 'fatti')!;
    expect(fatti.verde).toBe(false);
    const v = fatti.voci.find((x) => /Un sondaggio non ha una risposta giusta/.test(x.perche))!;
    expect(v.frase).toBe('Girare il busto protegge il collo.');
    expect(applicaVoce(testoStoria(lotto[1]), v)).toBe('Cosa ne penso\nRaccontami il tuo modo rispondendo a questa storia.');
  });

  it('il prompt chiede un commento che non sceglie', () => {
    const p = promptBlocco({ cliente: studio, compiti: [{ tipo: 'quiz' }] });
    expect(p).toMatch(/un commento che non dà ragione a nessuna opzione/);
    expect(p).toMatch(/Mai una diagnosi come risposta/);
  });
});

describe('v6 Storie, 2. il cursore non racconta i nostri test', () => {
  it('«Per ora al massimo 18: oltre, la prova con 30 storie non è ancora stata fatta.» diventa una frase per il terapista', () => {
    expect(STORIE_CURSORE_MASSIMO).toBe(18);
    expect(RIGA_CURSORE).toBe('Al massimo 18 storie per volta: così arrivano tutte in tempi brevi.');
    expect(RIGA_CURSORE).not.toMatch(/prova|30|per ora/i);
  });
});

describe('v6 Storie, 3. plurali con 1', () => {
  it('le parole col numero', () => {
    expect(nStorie(1)).toBe('1 storia');
    expect(nStorie(6)).toBe('6 storie');
    expect(nRecensioni(1)).toBe('1 recensione');
    expect(nRecensioni(3)).toBe('3 recensioni');
    expect(conNumero(1, 'storia scaricata!', 'storie scaricate!')).toBe('1 storia scaricata!');
    expect(conNumero(0, 'storia', 'storie')).toBe('0 storie');
  });

  it('«Sono arrivate 1 storie su 6» → «È arrivata 1 storia su 6.»', () => {
    expect(fraseStorieArrivate(1, 6, 5, 'Il server non ha risposto in tempo.'))
      .toBe('È arrivata 1 storia su 6. 5 non sono arrivate: Il server non ha risposto in tempo. Quella arrivata resta qui sotto.');
    expect(fraseStorieArrivate(5, 6, 1, 'Riprova fra un minuto.'))
      .toBe('Sono arrivate 5 storie su 6. 1 non è arrivata: Riprova fra un minuto. Quelle arrivate restano qui sotto.');
  });

  it('nelle pagine delle storie nessun numero è attaccato a «storie» o «recensioni» senza il singolare', () => {
    const app = sorgente('src/components/stories/StoriesApp.jsx');
    const dialogo = sorgente('src/components/schedule/ScheduleStoriesDialog.tsx');
    for (const vecchio of [
      'Scrivo {avanzamento?.quante||qty} storie',
      '"Sono arrivate "+arrivate+" storie su "',
      'stories.length+" storie scaricate!"',
      'groups.length+" storie scaricate!"',
      'aria-valuetext={qty+" storie"}',
      'r.length+" recensioni!"',
      '{reviews.length} recensioni',
      '{b.story_count} {isStories?"storie":"recensioni"}',
      'Genera le {mancanti} mancanti',
    ]) expect(app).not.toContain(vecchio);
    expect(dialogo).not.toMatch(/\$\{okCount\} storie/);
    // Regola generale: «<numero> + " storie"» senza ternario 1/molti.
    const numeroNudo = /(?:length|qty|quante|arrivate|mancanti|count|Count|okCount)\s*\+\s*["'`]\s*(?:storie|recensioni|immagini)\b/;
    expect(app).not.toMatch(numeroNudo);
    expect(dialogo).not.toMatch(numeroNudo);
  });
});

describe('v6 Storie, 4. Programma e Pubblica ora: singolare e niente «Controlla la console»', () => {
  it('«1 storie pubblicate!» → «1 storia pubblicata!»', () => {
    expect(esitoInvioStorie({ azione: 'pubblica', riuscite: 1, fallite: 0 })).toEqual({
      title: '1 storia pubblicata!', description: 'Resta online 24 ore.', variant: 'default', chiudi: true,
    });
    expect(esitoInvioStorie({ azione: 'pubblica', riuscite: 4, fallite: 0 }).title).toBe('4 storie pubblicate!');
    expect(esitoInvioStorie({ azione: 'programma', riuscite: 1, fallite: 0, quando: '5 dic 2026, 18:30' })).toMatchObject({
      title: '1 storia programmata!', description: 'Sarà pubblicata il 5 dic 2026, 18:30.',
    });
    expect(esitoInvioStorie({ azione: 'programma', riuscite: 3, fallite: 0, quando: '5 dic 2026, 18:30' }).description).toBe('Saranno pubblicate il 5 dic 2026, 18:30.');
  });

  it('se qualcuna non va: il motivo in italiano e cosa fare, mai «Controlla la console»', () => {
    const e = esitoInvioStorie({ azione: 'pubblica', riuscite: 2, fallite: 1, errore: new Error('Edge Function returned a non-2xx status code') });
    expect(e.title).toBe('Pubblicate 2 storie su 3');
    expect(e.description).toBe('1 non è stata pubblicata. Il server non è riuscito a finire il lavoro. Riprova tra un minuto; se succede ancora, scrivici. È rimasta selezionata: premi di nuovo «Pubblica ora».');
    expect(e.chiudi).toBe(false);
    const p = esitoInvioStorie({ azione: 'programma', riuscite: 1, fallite: 2, errore: { message: 'JWT expired' } });
    expect(p.title).toBe('Programmata 1 storia su 3');
    expect(p.description).toMatch(/^2 non sono state programmate\. La sessione è scaduta\..* Sono rimaste selezionate: premi di nuovo «Programma»\.$/);
    const nessuna = esitoInvioStorie({ azione: 'pubblica', riuscite: 0, fallite: 3, errore: new Error('') });
    expect(nessuna.title).toBe('Pubblicazione non riuscita');
    expect(nessuna.description).toBe("Nessuna storia è stata pubblicata. Instagram non ha accettato la storia. Controlla che l'account sia ancora collegato e riprova.");
    for (const x of [e, p, nessuna]) expect(`${x.title} ${x.description}`).not.toMatch(/console/i);
    expect(sorgente('src/components/schedule/ScheduleStoriesDialog.tsx')).not.toMatch(/Controlla la console|e stata pubblicata/);
  });

  it('template e Storico: niente err.message grezzo', () => {
    expect(messaggioTemplate(new Error('new row violates row-level security policy for table "brands"'), 'carica')).toEqual({
      title: 'Template non salvato', description: 'Non hai il permesso per questa operazione su questo brand.',
    });
    expect(messaggioTemplate(null, 'togli').description).toBe('Il template è ancora qui. Riprova tra poco.');
    expect(messaggioLottoNonEliminato({ message: 'Failed to fetch' }).description).toBe('Non riusciamo a collegarci. Controlla la connessione e riprova.');
    for (const f of ['src/hooks/useStoryTemplates.ts', 'src/hooks/useStoryBatches.ts']) {
      expect(sorgente(f)).not.toMatch(/err instanceof Error \? err\.message/);
    }
  });
});

describe('v6 Storie, 5. il nome del modello non si mostra', () => {
  const funzione = sorgente('supabase/functions/generate-stories/index.ts');

  it('la funzione generate-stories risponde con frasi senza nomi tecnici', () => {
    expect(funzione).toContain('carico: "Il servizio di scrittura è molto carico in questo momento. Riprova tra 30 secondi."');
    expect(funzione).not.toMatch(/"Gemini è temporaneamente sovraccarico|"Quota Gemini|AI API error|messages array is required|not configured" \}/);
    // Ogni errore che esce dalla funzione è uno dei messaggi scritti per le persone.
    const errori = [...funzione.matchAll(/JSON\.stringify\(\{\s*error:\s*([^}]+?)\s*\}/g)].map((m) => m[1]);
    expect(errori.length).toBeGreaterThanOrEqual(5);
    // Dall'11/12/2026 anche il blocco dell'abbonamento (frasi in _shared/accesso.ts, MESSAGGI_ACCESSO).
    for (const e of errori) expect(e).toMatch(/^(?:MESSAGGI\.\w+|userMsg|accesso\.error, motivo: accesso\.motivo)$/);
    const messaggi = funzione.slice(funzione.indexOf('const MESSAGGI = {'), funzione.indexOf('};', funzione.indexOf('const MESSAGGI = {')));
    const frasi = [...messaggi.matchAll(/["`]([^"`]+)["`]/g)].map((m) => m[1]);
    expect(frasi).toHaveLength(7);
    for (const f of frasi) expect(f).not.toMatch(/gemini|openai|claude|\bapi\b|quota|generate-stories|error/i);
  });

  it('nella pagina, anche con la funzione vecchia ancora pubblicata', () => {
    expect(messaggioErroreStorie(new Error('Gemini è temporaneamente sovraccarico. Riprova tra 30 secondi.'))).toBe(SERVIZIO_CARICO);
    expect(SERVIZIO_CARICO).toBe('Il servizio di scrittura è molto carico in questo momento. Riprova tra 30 secondi.');
  });
});

describe('v6 Storie, 6. recensioni: la card usa il filtro del nucleo', () => {
  const casi = [
    "Studio accogliente e personale gentile, mi hanno spiegato tutto. Non prendo più antidolorifici. Molto meglio dell'ortopedico che mi aveva seguito prima.",
    'Mi ha guarito in due sedute. Bravissimi.',
    'Personale gentile e studio pulito, ci torno volentieri.',
  ];

  it('esiti, taglio e semaforo della card sono quelli di src/lib/brand/semaforo.ts', () => {
    for (const t of casi) {
      expect(esitiDellaRecensione(t)).toEqual(esitiInRecensione(t).map((v) => v.frase));
      const nucleo = recensioneSenzaEsitiNucleo(t);
      expect(recensioneSenzaEsiti(t)).toBe(nucleo.split(/\s+/).filter(Boolean).length >= 4 ? nucleo : '');
      expect(righeRecensione(t, studio, ctx.oggi)).toEqual(semaforo(t, { sanitario: true, coseDaNonDire: [], oggi: ctx.oggi, recensioni: true }));
    }
    // La card della recensione (StoriesApp) chiama proprio queste.
    const app = sorgente('src/components/stories/StoriesApp.jsx');
    // Revisione 16 (note v9): la card non le chiama più da sola, le prende da
    // `taglioRecensione` di storieSemaforo.ts, che ripassa la proposta dal
    // controllo prima di mostrarla.
    expect(app).toMatch(/taglioRecensione\(testoRecensione\(r\?\.text\),genClient,\{esitoLetto:esitoLettoValido\(r\)\}\)/);
    const controllo = sorgente('src/lib/storieSemaforo.ts');
    expect(controllo).toMatch(/const frasi = esitiDellaRecensione\(t\);/);
    expect(controllo).toMatch(/recensioneSenzaEsiti\(t\)/);
    expect(app).toMatch(/righeRecensione\(testoRecensione\(r\?\.text\),genClient,new Date\(\),\{esitoLetto:esitoLettoValido\(r\)\}\)/);
  });

  // Il filtro delle recensioni del semaforo comune (fix/rev6-nucleo, 03/12)
  // si allarga ai confronti con «qualsiasi altro fisioterapista» e con i
  // professionisti visti prima «senza risultati».
  it('«Meglio di qualsiasi altro fisioterapista. Ora sto bene.» e «Ero stata da due osteopati senza risultati.»', () => {
    const uno = 'Personale gentile e studio pulito. Meglio di qualsiasi altro fisioterapista. Ora sto bene.';
    const due = 'Ero stata da due osteopati senza risultati. Qui mi hanno ascoltata con pazienza e spiegato tutto.';
    for (const [t, confronto] of [[uno, /qualsiasi altro fisioterapista/], [due, /osteopati senza risultati/]] as const) {
      // La card è gialla e dice cosa togliere…
      expect(tuttoVerde(righeRecensione(t, studio))).toBe(false);
      expect(esitiDellaRecensione(t).join(' ')).toMatch(confronto);
      // …e «Taglia l'esito» toglie la frase intera: dopo, la card è verde.
      const tagliata = recensioneSenzaEsiti(t);
      expect(tagliata).not.toMatch(confronto);
      if (tagliata) expect(tuttoVerde(righeRecensione(tagliata, studio))).toBe(true);
    }
    expect(recensioneSenzaEsiti(due)).toBe('Qui mi hanno ascoltata con pazienza e spiegato tutto.');
  });
});
