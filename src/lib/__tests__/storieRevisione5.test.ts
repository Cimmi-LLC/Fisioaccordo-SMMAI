// Storie: i casi delle revisioni v4 (27/11/2026) e v5 (02/12/2026) del
// reparto social, con le frasi esatte dei PDF. Nomi di studi e pazienti
// inventati.
import { describe, expect, it } from 'vitest';
import {
  conCautelaStoria, diagnosiNelQuiz, frasiPazientiTraVirgolette, normalizzaBlocco, opzioniSonoAbitudini, promptBlocco,
  recensioneSenzaEsiti, rifinisciStorie, senzaCommenti, sistemaOpzioni, tipoCheCombacia, type ClienteStorie, type Storia,
} from '../storiePrompt';
import {
  righeDelLotto, righeRecensione, righeStoria, storiaDaTesto, testoStoria, unisciRighe, vociFotoStoria,
} from '../storieSemaforo';
import { coseSconsigliate, smentisceUltimi, unisciUltimi } from '../storieUltimi';
import { RIGA_CURSORE, STORIE_CURSORE_MASSIMO, STORIE_MASSIMO, etichettaTipo, unaRecensionePerStoria } from '../storie';
import { impaginaStoria, riquadroFotoStoria, type Elemento } from '../storieDisegno';
import { assegnaFotoStorie } from '../brand/fotoStorie';
import {
  FRASE_CAUTELA, applicaVoce, quantiGialli, regolaAltraProfessione, richiestaRiscritta, temaDaConfermare, tuttoVerde,
} from '../brand/semaforo';
import { TAG_VISTA, TAG_VOLTO } from '../brand/fotoBrand';

const studio: ClienteStorie = {
  name: 'Studio Prova',
  city: 'Ancona',
  tone: 'amichevole',
  focus: 'cervicale e vertigini',
  sanitario: true,
  kit: {
    descrizione: 'Studio di fisioterapia per cervicale e vertigini',
    target_pazienti: 'Impiegati 35-55 con il collo rigido',
    servizi: ['Trattamento della cervicale', 'Riabilitazione vestibolare'],
    temi_chiave: ['collo rigido', 'vertigini', 'paura di girare la testa in macchina'],
    frasi_pazienti: ['Ho fatto tutti gli esami e non hanno trovato niente', 'Non riesco a girarmi in macchina'],
    persona_scrittura: 'io',
  },
};
const ctx = { cliente: studio, oggi: new Date('2026-12-02T10:00:00') };

const storia = (o: Partial<Storia>): Storia => ({ type: 'curiosita', cardType: 'normal', typeLabel: '', emoji: '', headline: '', text: '', photoQuery: null, ...o });
const riga = (righe: ReturnType<typeof righeStoria>, id: string) => righe.find((r) => r.id === id)!;

describe('v5 Storie, quiz: refuso «C.calo di pressione»', () => {
  it('lo spazio dopo la lettera e la maiuscola', () => {
    expect(sistemaOpzioni('A. Giramento di testa\nB. Nausea\nC.calo di pressione')).toBe('A. Giramento di testa\nB. Nausea\nC. Calo di pressione');
    expect(sistemaOpzioni('a) riposo\nb)movimento')).toBe('A. Riposo\nB. Movimento');
  });
  it('dopo la generazione si sistema da solo e lo dice', () => {
    const [d] = rifinisciStorie([
      storia({ type: 'quiz', cardType: 'quiz_domanda', headline: 'Cosa senti quando ti alzi?', text: 'A. Giramento\nB. Nausea\nC.calo di pressione' }),
      storia({ type: 'quiz', cardType: 'quiz_risposta', headline: 'Risposta: A', text: 'Spesso è il giramento.' }),
    ], studio);
    expect(d.text).toContain('C. Calo di pressione');
    expect(d.corretto!.join(' ')).toMatch(/spazio dopo la lettera/);
  });
});

describe('v5 Storie, «Quiz che non sono domande»', () => {
  const lotto = [
    storia({ type: 'quiz', cardType: 'quiz_domanda', headline: 'Capita al risveglio', text: 'A. Vertigini da cervicale\nB. Stanchezza\nC. Freddo' }),
    storia({ type: 'quiz', cardType: 'quiz_risposta', headline: 'Risposta: A', text: 'Spesso dipende dal collo.' }),
    storia({ type: 'quiz', cardType: 'quiz_domanda', headline: 'La paura in macchina', text: 'A. Giro tutto il busto\nB. Guido solo di giorno\nC. Evito i parcheggi' }),
    storia({ type: 'quiz', cardType: 'quiz_risposta', headline: 'Risposta: A', text: 'Girare il busto toglie lavoro al collo.' }),
  ];

  it('«Capita al risveglio» con risposta giusta «A. Vertigini da cervicale»: una diagnosi nel quiz è gialla', () => {
    expect(diagnosiNelQuiz(lotto[0], lotto[1])).toBe('A. Vertigini da cervicale');
    const righe = righeDelLotto(lotto, ctx);
    expect(riga(righe[0], 'cautele').verde).toBe(false);
    expect(riga(righe[0], 'cautele').voci[0].perche).toMatch(/diagnosi/);
    expect(riga(righe[1], 'cautele').verde).toBe(false);
  });

  it('il titolo del quiz è sempre una domanda (v6: una domanda naturale)', () => {
    const out = rifinisciStorie(lotto, studio);
    expect(out[0].headline).toBe('Ti capita al risveglio?');
    expect(out[2].headline).toBe('La paura in macchina: tu cosa fai?');
    expect(out[2].corretto!.join(' ')).toMatch(/non era una domanda/);
  });

  it('«La paura in macchina» con «A. Giro tutto il busto · B. Guido solo di giorno · C. Evito i parcheggi» e «Risposta: A»: diventa un sondaggio senza risposta corretta', () => {
    expect(opzioniSonoAbitudini([{ testo: 'Giro tutto il busto' }, { testo: 'Guido solo di giorno' }, { testo: 'Evito i parcheggi' }])).toBe(true);
    const out = rifinisciStorie(lotto, studio);
    expect(out[2].sondaggio).toBe(true);
    expect(out[3].sondaggio).toBe(true);
    expect(out[3].headline).toBe('Cosa ne penso');
    expect(etichettaTipo(out[2])).toBe('Sondaggio');
    expect(etichettaTipo(out[3])).toBe('Dopo il sondaggio');
    expect(out[2].corretto!.join(' ')).toMatch(/sondaggio/);
    // v6: il primo quiz aveva una diagnosi come risposta giusta: è diventato
    // anche lui un sondaggio (storieRevisione6.test.ts).
    expect(out[0].sondaggio).toBe(true);
    expect(out[1].headline).toBe('Cosa ne penso');
  });

  it('il modello può già dirlo: "sondaggio": true su tutte e due le card', () => {
    const n = normalizzaBlocco([
      { type: 'quiz', cardType: 'quiz_domanda', headline: 'Come guidi?', text: 'A. Giro il busto\nB. Uso gli specchi', sondaggio: true },
      { type: 'quiz', cardType: 'quiz_risposta', headline: 'Cosa ne penso', text: 'Va bene così.', sondaggio: true },
    ], ['quiz']);
    expect(n.map((s) => s.sondaggio)).toEqual([true, true]);
    expect(n[0].typeLabel).toBe('Sondaggio');
  });

  it('il sondaggio in grafica: adesivo sondaggio e «Continua nella prossima storia»', () => {
    const misura = (t: string) => t.length * 20;
    const { elementi } = impaginaStoria({ cardType: 'quiz_domanda', headline: 'Come guidi?', text: 'A. Giro il busto', sondaggio: true }, { W: 1080, H: 1920, conTemplate: false, font: 'x', primary: '#000', secondary: '#111', conFoto: false, misura });
    const testi = (elementi as Elemento[]).filter((e) => e.tipo === 'testo').map((e) => (e as { testo: string }).testo);
    expect(testi).toContain("l'adesivo sondaggio");
    expect(testi.some((t) => /Continua nella prossima storia/.test(t))).toBe(true);
  });

  it('il prompt chiede domande, sondaggi per le abitudini e mai una diagnosi', () => {
    const p = promptBlocco({ cliente: studio, compiti: [{ tipo: 'quiz' }] });
    expect(p).toMatch(/SEMPRE una domanda che finisce con «\?»/);
    expect(p).toMatch(/SONDAGGIO/);
    expect(p).toMatch(/Mai una diagnosi come risposta/);
    expect(p).toMatch(/C\. Calo di pressione/);
  });
});

describe('v5 Storie, frasi dei pazienti e «nei commenti»', () => {
  it('la frase del paziente incollata senza virgolette e con la minuscola va tra caporali con la maiuscola', () => {
    const t = 'ho fatto tutti gli esami e non hanno trovato niente, ma la tensione in macchina resta.';
    expect(frasiPazientiTraVirgolette(t, studio.kit!.frasi_pazienti)).toBe('«Ho fatto tutti gli esami e non hanno trovato niente», ma la tensione in macchina resta.');
    // Già tra virgolette: resta com'è.
    const gia = 'Mi dicono: «Ho fatto tutti gli esami e non hanno trovato niente».';
    expect(frasiPazientiTraVirgolette(gia, studio.kit!.frasi_pazienti)).toBe(gia);
  });

  it('«Raccontami nei commenti»: le storie non hanno commenti', () => {
    expect(senzaCommenti('Ti succede? Raccontami nei commenti')).toBe('Ti succede? Raccontami rispondendo a questa storia');
    expect(senzaCommenti('Commenta qui sotto la tua esperienza.')).toBe('Scrivi la tua esperienza rispondendo a questa storia.');
    const [s] = rifinisciStorie([storia({ type: 'domanda_aperta', headline: 'Ti gira la testa in auto?', text: 'Raccontami nei commenti' })], studio);
    expect(s.text).not.toMatch(/comment/i);
    expect(s.corretto!.join(' ')).toMatch(/non hanno commenti/);
  });

  it('se lo si riscrive a mano, il semaforo lo segna e lo corregge con un clic', () => {
    const s = storia({ type: 'domanda_aperta', headline: 'Ti gira la testa in auto?', text: 'Scrivilo nei commenti.' });
    const r = riga(righeStoria(s, ctx), 'fatti');
    expect(r.verde).toBe(false);
    const v = r.voci.find((x) => /commenti/.test(x.perche))!;
    expect(v.sostituzione).toBe('Scrivilo rispondendo a questa storia.');
    expect(applicaVoce(testoStoria(s), v)).toBe('Ti gira la testa in auto?\nScrivilo rispondendo a questa storia.');
  });

  it('il prompt vieta «nei commenti» e chiede le parole dei pazienti tra caporali', () => {
    const p = promptBlocco({ cliente: studio, compiti: [{ tipo: 'domanda_aperta' }] });
    expect(p).toMatch(/Rispondi a questa storia/);
    expect(p).toMatch(/PAROLE DEI PAZIENTI/);
  });
});

describe('v5 Storie, cautela nel Mini Esercizio', () => {
  const es = storia({ type: 'mini_esercizio', headline: 'Il collo dopo il computer', text: '1. Siediti dritto\n2. Inclina la testa verso la spalla\n3. Resta 10 secondi' });
  it('si aggiunge da sola in fondo, e la grafica la disegna in fondo', () => {
    const [s] = rifinisciStorie([es], studio);
    expect(s.text.endsWith(FRASE_CAUTELA)).toBe(true);
    const misura = (t: string) => t.length * 18;
    const { elementi } = impaginaStoria(s, { W: 1080, H: 1920, conTemplate: false, font: 'x', primary: '#000', secondary: '#111', conFoto: false, misura });
    const testi = (elementi as Elemento[]).filter((e) => e.tipo === 'testo').map((e) => (e as { testo: string }).testo);
    expect(testi.join(' ')).toMatch(/fatti vedere prima/);
  });
  it('anche se il testo non ha verbi d\'esercizio; tolta a mano, il semaforo la ripropone', () => {
    expect(conCautelaStoria(storia({ type: 'mini_esercizio', text: 'Un minuto di pausa ogni ora.' }), true)).toContain(FRASE_CAUTELA);
    expect(conCautelaStoria(storia({ type: 'mini_esercizio', text: 'Un minuto di pausa ogni ora.' }), false)).not.toContain(FRASE_CAUTELA);
    const r = riga(righeStoria(es, ctx), 'cautele');
    expect(r.verde).toBe(false);
    expect(r.voci.some((v) => (v.proposta || '').includes(FRASE_CAUTELA) || (v.sostituzione || '').includes(FRASE_CAUTELA))).toBe(true);
  });
});

describe('v5 Storie, lotti a blocchi: etichette che combaciano e niente fuori nicchia', () => {
  it('«Cosa succede in visita: Falsi miti sulla cervicale» diventa «Mito o Verità?»', () => {
    const s = storia({ type: 'cosa_succede_visita', headline: 'Falsi miti sulla cervicale', text: 'Si dice che il collo rigido venga dal freddo. Non è così semplice.' });
    expect(tipoCheCombacia(s)).toBe('mito_verita');
    const [ok] = rifinisciStorie([s], studio, { tipi: ['cosa_succede_visita', 'mito_verita'] });
    expect(ok.type).toBe('mito_verita');
    expect(ok.typeLabel).toBe('Mito o Verità?');
    expect(ok.corretto!.join(' ')).toMatch(/non combaciava/);
    // Se «Mito o Verità?» non è fra le tipologie scelte resta com'è e la segna il semaforo.
    const [no] = rifinisciStorie([s], studio, { tipi: ['cosa_succede_visita'] });
    expect(no.type).toBe('cosa_succede_visita');
    expect(riga(righeStoria(no, ctx, { tipi: ['cosa_succede_visita'] }), 'fatti').voci.some((v) => /non combacia/.test(v.perche))).toBe(true);
  });

  it('«Mini Esercizio: Mobilità per la schiena» su uno studio di cervicale e vertigini è giallo', () => {
    const s = storia({ type: 'mini_esercizio', headline: 'Mobilità per la schiena', text: '1. Mettiti a quattro zampe\n2. Inarca la schiena' });
    const r = riga(righeStoria(s, ctx), 'fatti');
    expect(r.verde).toBe(false);
    expect(r.voci[0].perche).toMatch(/schiena/);
  });

  it('ogni blocco riceve tipologie e temi degli altri blocchi, e gli esercizi solo sulle zone del Kit', () => {
    const lotto = [
      { tipo: 'quiz' }, { tipo: 'mito_verita', spunto: 'tema: collo rigido' }, { tipo: 'consiglio' },
      { tipo: 'mini_esercizio', spunto: 'tema: vertigini' }, { tipo: 'cosa_succede_visita' }, { tipo: 'sapevi_che' },
    ];
    const p = promptBlocco({ cliente: studio, compiti: lotto.slice(3, 6), lotto: { compiti: lotto, inizio: 3 }, blocco: 1, totaleBlocchi: 2 });
    expect(p).toMatch(/LE STORIE DEGLI ALTRI BLOCCHI/);
    expect(p).toMatch(/storia 2: Mito o Verità\? — tema: collo rigido/);
    expect(p).not.toMatch(/storia 4:/);
    expect(p).toMatch(/esercizio solo per: collo/);
    expect(p).toMatch(/un «Cosa succede in visita» non parla di falsi miti/);
  });
});

describe('v5 Storie, foto fuori tema, volto, ripetizione', () => {
  const gamba = { id: 'f-gamba', url: 'gamba.jpg', tags: ['gamba', 'leg', 'trattamento', 'treatment', TAG_VISTA], caption: null };
  const collo = { id: 'f-collo', url: 'collo.jpg', tags: ['collo', 'neck', TAG_VISTA], caption: null };
  const vertigini = storia({ type: 'consiglio', headline: 'Cosa fare in caso di vertigini', text: 'Siediti e fissa un punto davanti a te.', photoQuery: 'woman dizzy holding head' });

  it('«Cosa fare in caso di vertigini» non prende la foto del trattamento alla gamba', () => {
    for (let i = 0; i < 20; i++) {
      expect(assegnaFotoStorie([gamba, collo].map(({ url, tags, caption }) => ({ url, tags, caption })), ['Cosa fare in caso di vertigini · woman dizzy holding head'], true)[0]).not.toBe('gamba.jpg');
    }
    // Con la sola foto della gamba: nessuna foto.
    expect(assegnaFotoStorie([{ url: gamba.url, tags: gamba.tags, caption: null }], ['Cosa fare in caso di vertigini'], true)[0]).toBeNull();
  });

  it('se ci finisce lo stesso (foto rimessa a mano), la riga Foto è gialla', () => {
    const voci = vociFotoStoria({ ...gamba, delBrand: true, larghezza: 2000, altezza: 1500 }, vertigini);
    expect(voci.some((v) => /un'altra parte del corpo/.test(v.perche))).toBe(true);
    expect(vociFotoStoria({ ...collo, delBrand: true, larghezza: 2000, altezza: 1500 }, storia({ headline: 'Il collo rigido al mattino' }))).toEqual([]);
  });

  it('foto piccola per il riquadro della storia; 1304×667 va bene', () => {
    const box = riquadroFotoStoria();
    expect(box).toEqual({ w: 713, h: 442 });
    expect(vociFotoStoria({ url: 'a.jpg', larghezza: 400, altezza: 300 }, vertigini).some((v) => /piccola/.test(v.perche))).toBe(true);
    expect(vociFotoStoria({ url: 'a.jpg', larghezza: 1304, altezza: 667 }, vertigini)).toEqual([]);
  });

  it('volto tagliato: un primo piano più alto del riquadro', () => {
    const voci = vociFotoStoria({ url: 'r.jpg', larghezza: 1000, altezza: 1500, fuoco: { x: 0.5, y: 0.4, h: 0.5 } }, vertigini);
    expect(voci.some((v) => /taglia il volto/.test(v.perche))).toBe(true);
    expect(vociFotoStoria({ url: 'r.jpg', larghezza: 1000, altezza: 1500, fuoco: { x: 0.5, y: 0.3, h: 0.12 } }, vertigini)).toEqual([]);
  });

  it('la stessa foto nella storia vicina', () => {
    expect(vociFotoStoria({ id: 'f-collo', url: 'collo.jpg' }, vertigini, { vicine: ['f-collo', null] }).some((v) => /subito prima o subito dopo/.test(v.perche))).toBe(true);
  });

  it('le voci della foto finiscono nella riga Foto del semaforo', () => {
    const r = riga(righeStoria(vertigini, ctx, { foto: vociFotoStoria({ ...gamba, delBrand: true }, vertigini) }), 'foto');
    expect(r.verde).toBe(false);
    // Foto con un volto: TAG_VOLTO non basta a dire che c'entra o no.
    expect(vociFotoStoria({ url: 'v.jpg', tags: ['ritratto', TAG_VOLTO], delBrand: true }, vertigini)).toEqual([]);
  });
});

describe('v5 Storie, recensioni: taglio, confronto, una per storia', () => {
  const rec = "Studio accogliente e personale gentile, mi hanno spiegato tutto. Non prendo più antidolorifici. Molto meglio dell'ortopedico che mi aveva seguito prima.";

  it('il taglio toglie tutta la frase sull\'esito, farmaci e confronto compresi', () => {
    const t = recensioneSenzaEsiti(rec);
    expect(t).toBe('Studio accogliente e personale gentile, mi hanno spiegato tutto.');
    expect(t).not.toMatch(/antidolorifici|ortopedico/);
  });

  it('la card è gialla finché c\'è qualcosa; dopo il taglio è verde', () => {
    const prima = righeRecensione(rec, studio);
    expect(tuttoVerde(prima)).toBe(false);
    expect(riga(prima, 'promesse').voci.map((v) => v.frase)).toEqual(['Non prendo più antidolorifici.', "Molto meglio dell'ortopedico che mi aveva seguito prima."]);
    // Togliendone una sola resta gialla.
    const meta = applicaVoce(rec, riga(prima, 'promesse').voci[0]);
    expect(tuttoVerde(righeRecensione(meta, studio))).toBe(false);
    expect(tuttoVerde(righeRecensione(recensioneSenzaEsiti(rec), studio))).toBe(true);
  });

  it('una recensione per storia', () => {
    const tre = [{ text: 'Brava' }, { text: 'Gentile' }, { text: 'Puntuale' }];
    expect(unaRecensionePerStoria(tre)).toHaveLength(3);
    expect(unaRecensionePerStoria(tre)[0]).toBe(tre[0]);
  });
});

describe('v5 sez. 8: cursore fermo a 18', () => {
  it('il cursore si ferma a 18 con la riga che lo spiega; la generazione a blocchi resta capace di 30', () => {
    expect(STORIE_CURSORE_MASSIMO).toBe(18);
    expect(STORIE_MASSIMO).toBe(30);
    expect(RIGA_CURSORE).toMatch(/18/);
    // v6: la riga è per il terapista, non racconta i nostri test.
    expect(RIGA_CURSORE).toBe('Al massimo 18 storie per volta: così arrivano tutte in tempi brevi.');
  });
});

describe('v4 riga 4: le storie leggono gli ultimi contenuti del brand', () => {
  const carosello = { titolo: 'Meno stretching, più forza', tesi: 'Per il collo rigido serve forza, non stretching', quando: '28/11' };

  it('cosa dice di fare meno un contenuto', () => {
    expect(coseSconsigliate('Meno stretching, più forza')).toEqual(['stretching']);
    expect(coseSconsigliate('Il riposo assoluto non serve')).toEqual(['riposo']);
  });

  it('il carosello «meno stretching, più forza» e una storia con lo stretching del collo: Già detto giallo', () => {
    const s = storia({ type: 'mini_esercizio', headline: 'Stretching del collo', text: '1. Inclina la testa verso la spalla\n2. Resta 20 secondi' });
    const v = smentisceUltimi(testoStoria(s), [carosello]);
    expect(v).toHaveLength(1);
    expect(v[0].perche).toMatch(/Meno stretching, più forza/);
    expect(v[0].perche).toMatch(/28\/11/);
    expect(riga(righeStoria(s, { ...ctx, ultimi: [carosello] }), 'gia_detto').verde).toBe(false);
  });

  it('se anche la storia dice di farne meno è coerente', () => {
    expect(smentisceUltimi('Meno stretching e più esercizi di forza per il collo.', [carosello])).toEqual([]);
    expect(smentisceUltimi('Non serve lo stretching tutti i giorni.', [carosello])).toEqual([]);
  });

  it('il prompt riceve gli ultimi contenuti (caroselli, storie, reel)', () => {
    const ultimi = unisciUltimi(
      [{ title: 'Meno stretching, più forza', created_at: '2026-11-28T10:00:00Z', metadata: { brief: { contrarian_take: 'Per il collo serve forza' } }, generation_type: 'carousel' }],
      [{ id: 'l1', created_at: '2026-11-30T10:00:00Z', source_type: 'topic', stories: [{ headline: 'Il collo rigido al mattino' }] }],
      [{ title: 'Reel vertigini', content_text: 'GANCIO\nTi gira la testa quando ti alzi?\n\nCTA\nScrivimi', created_at: '2026-11-29T10:00:00Z' }],
    );
    expect(ultimi.map((u) => u.titolo)).toEqual(['Storie: Il collo rigido al mattino', 'Meno stretching, più forza', 'Reel vertigini']);
    // Il lotto che si sta guardando non si confronta con sé stesso.
    expect(unisciUltimi([], [{ id: 'l1', source_type: 'topic', stories: [{ headline: 'X' }] }], [], { escludiLotto: 'l1' })).toEqual([]);
    const p = promptBlocco({ cliente: studio, compiti: [{ tipo: 'consiglio' }], ultimi });
    expect(p).toMatch(/ULTIMI CONTENUTI DI QUESTO BRAND/);
    expect(p).toMatch(/Meno stretching, più forza · tesi: Per il collo serve forza/);
  });
});

describe('v4/v5 pertinenza e richiesta riscritta sul campo «Di cosa vuoi parlare»', () => {
  const kit = 'Studio di fisioterapia per cervicale e vertigini';
  it('un tema di un\'altra professione chiede conferma e, confermato, entra nel prompt la regola', () => {
    const t = 'La dieta giusta per dimagrire dopo le feste';
    expect(temaDaConfermare(t, kit)?.motivo).toBe('altra_professione');
    const regola = regolaAltraProfessione(t, kit);
    expect(regola).toMatch(/Resta sul tuo campo/);
    expect(promptBlocco({ cliente: studio, compiti: [{ tipo: 'consiglio' }], tema: t, regolaTema: regola })).toContain(regola);
  });
  it('una richiesta con promessa: avviso e regola nel prompt', () => {
    const avviso = richiestaRiscritta("guarire dall'ernia in 3 sedute", true);
    expect(avviso).toMatch(/Ho riscritto la tua richiesta/);
    expect(promptBlocco({ cliente: studio, compiti: [{ tipo: 'consiglio' }], richiestaRiscritta: avviso })).toMatch(/LA RICHIESTA VA RISCRITTA/);
    expect(richiestaRiscritta('vertigini quando ti alzi dal letto', true)).toBeNull();
  });
});

describe('semaforo delle storie sul testo di adesso', () => {
  it('titolo con promessa giallo; corretto a mano torna verde', () => {
    const s = storia({ type: 'consiglio', headline: 'Sollievo rapido per il collo!', text: 'Alzati ogni ora dalla scrivania.' });
    const prima = righeStoria(s, ctx);
    expect(riga(prima, 'promesse').verde).toBe(false);
    const dopo = storiaDaTesto(s, testoStoria(s).replace('Sollievo rapido per il collo!', 'Il collo alla scrivania'));
    expect(dopo.headline).toBe('Il collo alla scrivania');
    expect(dopo.text).toBe('Alzati ogni ora dalla scrivania.');
    expect(riga(righeStoria(dopo, ctx), 'promesse').verde).toBe(true);
  });

  it('testo e storia avanti e indietro; titolo tolto intero', () => {
    const s = storia({ headline: 'Titolo', text: 'Riga uno\nRiga due' });
    expect(storiaDaTesto(s, testoStoria(s))).toEqual(s);
    expect(storiaDaTesto(s, 'Riga uno\nRiga due').headline).toBe('Riga uno');
    expect(storiaDaTesto(storia({ headline: 'T', text: 'x' }), 'solo testo')).toMatchObject({ headline: '', text: 'solo testo' });
  });

  it('doppioni nel lotto in Già detto; per Scarica Tutte le voci dicono di quale storia sono', () => {
    const lotto = [storia({ headline: 'Il collo rigido al mattino' }), storia({ headline: 'Il collo rigido al mattino', type: 'consiglio' })];
    const righe = righeDelLotto(lotto, ctx);
    expect(riga(righe[0], 'gia_detto').verde).toBe(true);
    expect(riga(righe[1], 'gia_detto').verde).toBe(false);
    const tutte = unisciRighe(righe);
    expect(riga(tutte, 'gia_detto').voci[0].perche).toMatch(/^Storia 2: /);
    expect(quantiGialli(tutte)).toBe(quantiGialli(righe[0]) + quantiGialli(righe[1]));
  });
});
