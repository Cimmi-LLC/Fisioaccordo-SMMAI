// Prova dal vivo del 16/12/2026, trenta script scritti dal modello vero: la
// stessa chiusura in 20 script su 25, «tre passaggi» mai detti, il centro
// raccontato con «Quando arrivi da noi…» senza avviso, sezioni senza testo a
// schermo. Centri, persone e testi sono di fantasia: il repo è pubblico.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  azioneDiceCosaFare, contaParole, numeroNonMantenuto, parolaDellaCta, quanteCose, rimandoMedicoNelloScript, schermiCoerenti, schermiPieni, schermoDalParlato,
  scriptConCosaFare, scriptSenzaDatiInventati, scriptSenzaNumeroPromesso, senzaDigiunoDiGiorni, senzaNumeroDiCose, sistemaAngoli,
} from '../copioneReel';
import { chiusuraPer, scriptConChiusuraNuova, stessaChiusura } from '../chiusuraReel';
import { avvisiRipetizioni, lottoSenzaRipetizioni } from '../lottoReel';
import { claimSanitari } from '../metodoCopy';
import { arrivareSenzaFemminile, femminileATu } from '../parlato';
import { fattiSulloStudio, refusiDelTesto, regolaUltimiContenuti, semaforo, senzaRefusi, FRASE_MEDICO_CON_SOGGETTO, FRASE_MEDICO_FARMACI } from '../semaforo';
import { chiPubblica, resolveProfession } from '../profession';

const ROOT = resolve(__dirname, '../../../..');
const leggi = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');
const CENTRO = chiPubblica(resolveProfession({ nome_business: 'Centro Prova', professione: 'poliambulatorio' } as never));
const FORMULA = (p: string) => `Se vuoi conoscere ogni dettaglio del percorso, scrivi ${p} nei commenti e ti spieghiamo tutto.`;
const script = (cta: string, altro: Record<string, unknown> = {}) => ({
  titolo_reel: 'Un titolo',
  sezioni: [
    { nome: 'GANCIO', testo: 'Durante il controllo la stanza resta in penombra.', testo_a_schermo: 'Perché la penombra?' },
    { nome: 'RISPOSTA', testo: 'Con meno luce si leggono meglio i grigi sullo schermo.', testo_a_schermo: 'Si legge meglio' },
    { nome: 'AZIONE', testo: 'Quando prenoti, chiedi se serve una preparazione.', testo_a_schermo: 'Chiedi come prepararti' },
    { nome: 'CTA', testo: cta, testo_a_schermo: `Scrivi ${parolaDellaCta(cta)} nei commenti` },
  ],
  caption_instagram: `Un titolo\n\nUna riga.\n\n👉 ${cta}`,
  ...altro,
});

describe('La chiusura non è sempre la stessa', () => {
  it('due chiusure con la parola diversa sono la stessa frase', () => {
    expect(stessaChiusura(FORMULA('GEL'), FORMULA('LUCE'))).toBe(true);
    expect(stessaChiusura(FORMULA('GEL'), 'Se vuoi conoscere tutti i dettagli dell\'esame, scrivi ORARIO nei commenti e ti spieghiamo tutto.')).toBe(true);
    expect(stessaChiusura(FORMULA('GEL'), 'Hai una domanda su questo? Scrivici GEL nei commenti e ti rispondiamo.')).toBe(false);
    expect(stessaChiusura('Scrivi GEL nei commenti.', 'Scrivi LUCE nei commenti.')).toBe(false);
  });
  it('le chiusure di partenza sono diverse fra loro, corte, con la parola, e il semaforo le accetta', () => {
    for (const io of [true, false]) {
      const tutte = Array.from({ length: 10 }, (_, i) => chiusuraPer('GEL', { variante: i, io, visita: true }));
      expect(new Set(tutte).size).toBe(10);
      tutte.forEach((a, i) => tutte.forEach((b, j) => { if (j > i) expect(stessaChiusura(a, b), `${a} | ${b}`).toBe(false); }));
      for (const c of tutte) {
        expect(parolaDellaCta(c)).toBe('GEL');
        expect(contaParole(c)).toBeLessThanOrEqual(16);
        if (io) expect(c).not.toMatch(/iamo(?![\p{L}])|scrivici|(?:^|\s)noi(?![\p{L}])/iu);
        const righe = semaforo(c, { sanitario: true, fonti: 'Centro Prova', chi: CENTRO } as never);
        expect(righe.flatMap((r) => r.voci), c).toEqual([]);
      }
    }
  });
  it('«quando prenoti» solo se il tema è una visita', () => {
    const senza = Array.from({ length: 9 }, (_, i) => chiusuraPer('COLLO', { variante: i }));
    expect(senza.some((c) => c.includes('prenoti'))).toBe(false);
  });
  it('parte da quella che il brand non usa da più tempo', () => {
    const ultime = [0, 1, 2].map((i) => chiusuraPer('SONDA', { variante: i }));
    expect(stessaChiusura(chiusuraPer('GEL', { ultime }), ultime[0])).toBe(false);
    const tutte = Array.from({ length: 9 }, (_, i) => chiusuraPer('SONDA', { variante: i }));
    expect(stessaChiusura(chiusuraPer('GEL', { ultime: tutte }), tutte[8])).toBe(true);
  });
  it('la formula già usata cambia nel parlato e nella didascalia, la parola resta', () => {
    const s = script(FORMULA('LUCE'));
    const r = scriptConChiusuraNuova({ sezioni: s.sezioni, caption: s.caption_instagram }, { ultime: [FORMULA('GEL')], variante: 1 });
    expect(r.cambiata).toBe(true);
    const cta = r.sezioni[3].testo;
    expect(cta).not.toContain('ogni dettaglio');
    expect(parolaDellaCta(cta)).toBe('LUCE');
    expect(r.caption).toBe(`Un titolo\n\nUna riga.\n\n👉 ${cta}`);
    expect(r.sezioni[3].testo_a_schermo).toBe('Scrivi LUCE nei commenti');
    expect(r.sezioni.slice(0, 3)).toEqual(s.sezioni.slice(0, 3));
  });
  it('una chiusura nuova, o senza parola in maiuscolo, non si tocca', () => {
    for (const cta of ['Vuoi la prossima puntata? Scrivici LUCE nei commenti.', 'Seguici per il prossimo video.']) {
      const s = script(cta);
      expect(scriptConChiusuraNuova({ sezioni: s.sezioni, caption: s.caption_instagram }, { ultime: [FORMULA('GEL')] }).cambiata).toBe(false);
    }
  });
  it('quello che sta prima dell\'invito resta', () => {
    const s = script(`Per il parcheggio chiedi quando prenoti. ${FORMULA('LUCE')}`);
    const r = scriptConChiusuraNuova({ sezioni: s.sezioni, caption: '' }, { ultime: [FORMULA('GEL')] });
    expect(r.sezioni[3].testo).toMatch(/^Per il parcheggio chiedi quando prenoti\. /u);
    expect(r.sezioni[3].testo).not.toContain('ogni dettaglio');
  });
  it('cinque script con la stessa frase diventano cinque chiusure', () => {
    const parole = ['GEL', 'LUCE', 'SONDA', 'ORARIO', 'PELLE'];
    const lotto = lottoSenzaRipetizioni(parole.map((p) => script(FORMULA(p))), { visita: true });
    const cta = lotto.map((s) => s.sezioni[3].testo);
    cta.forEach((a, i) => cta.forEach((b, j) => { if (j > i) expect(stessaChiusura(a, b)).toBe(false); }));
    expect(cta.map(parolaDellaCta)).toEqual(parole);
    expect(avvisiRipetizioni(lotto).some((a) => a.includes('chiusura'))).toBe(false);
  });
  it('al modello arriva solo la parola delle chiusure recenti, non la frase da copiare', () => {
    const ultimi = [{ titolo: 'La luce', gancio: 'Perché la penombra?', cta: FORMULA('LUCE'), formato: 'reel' as const }];
    const reel = regolaUltimiContenuti(ultimi, 12, { soloParolaCta: true });
    expect(reel).toContain('parola della chiusura: LUCE');
    expect(reel).not.toContain('ogni dettaglio');
    expect(regolaUltimiContenuti(ultimi)).toContain('ogni dettaglio');
    const f = leggi('supabase/functions/generate-reel-script/index.ts');
    expect(f).toContain('regolaUltimiContenuti(ultimi, 12, { soloParolaCta: true })');
    expect(f).not.toContain('chiusura «${a.cta}»');
  });
});

describe('Le cose promesse si dicono, o il numero esce', () => {
  const tre = (spiegazione: string) => [
    { nome: 'GANCIO', testo: 'Tre passaggi fondamentali compongono il tuo controllo.', testo_a_schermo: 'Tre passaggi del controllo' },
    { nome: 'SPIEGAZIONE', testo: spiegazione, testo_a_schermo: 'Ogni passaggio conta' },
    { nome: 'CTA', testo: FORMULA('FASI'), testo_a_schermo: 'Scrivi FASI nei commenti' },
  ];
  it('vede passaggi, momenti, fasi e parti, anche nel titolo', () => {
    expect(numeroNonMantenuto(tre('Ogni fase segue un ordine preciso.'))).toBe('Tre passaggi');
    expect(numeroNonMantenuto([{ nome: 'GANCIO', testo: 'Come si svolge il controllo?' }, { nome: 'SPIEGAZIONE', testo: 'Ha uno scopo.' }], 'Le tre parti del controllo')).toBe('tre parti');
    expect(quanteCose('due momenti della giornata')).toBe(2);
    expect(quanteCose('il mese di tre anni fa')).toBe(0);
  });
  it('non segna chi le dice davvero', () => {
    for (const t of [
      'La prima è il gel, la seconda è la sonda, la terza è la lettura.',
      "Il controllo unisce l'accoglienza iniziale, l'applicazione del gel e la lettura delle immagini.",
      'Il controllo inizia con la preparazione, continua con le immagini e si conclude con la lettura.',
      'La prima fase raccoglie le immagini, seguita dalla lettura finale.',
    ]) expect(numeroNonMantenuto(tre(t)), t).toBe('');
  });
  it('toglie il numero e la frase resta in italiano', () => {
    expect(senzaNumeroDiCose('Tre passaggi fondamentali compongono il controllo.')).toBe('I passaggi fondamentali compongono il controllo.');
    expect(senzaNumeroDiCose('Le tre parti del controllo')).toBe('Le parti del controllo');
    expect(senzaNumeroDiCose('Al mattino seguiamo tre momenti precisi.')).toBe('Al mattino seguiamo dei momenti precisi.');
    expect(senzaNumeroDiCose('Un percorso diviso in tre fasi')).toBe('Un percorso diviso in fasi');
    expect(senzaNumeroDiCose('Due errori da evitare')).toBe('Gli errori da evitare');
    expect(senzaNumeroDiCose('Aspetta tre minuti')).toBe('Aspetta tre minuti');
    const r = scriptSenzaNumeroPromesso({ sezioni: tre('Ogni fase segue un ordine.'), caption: 'Tre passaggi fondamentali.', titolo: 'Le tre fasi del controllo' });
    expect([r.tolto, r.titolo, r.caption, r.sezioni[0].testo_a_schermo]).toEqual(['Tre passaggi', 'Le fasi del controllo', 'I passaggi fondamentali.', 'I passaggi del controllo']);
  });
  it('l\'angolo «lista» porta con sé le cose da dire, altrimenti perde il numero', () => {
    const base = { titolo: 'Tre passaggi del controllo', gancio: 'Tre passaggi compongono il controllo.', idea: 'x', perche: 'y', azione: 'Chiedi come prepararti.', parola_cta: 'FASI', tipo_gancio: 'lista' };
    const [con] = sistemaAngoli([{ ...base, elenco: ['il gel sulla pelle', 'la sonda che scorre', 'la lettura delle immagini'] }], 1);
    expect(con.elenco).toHaveLength(3);
    expect(con.gancio).toContain('Tre passaggi');
    const [senza] = sistemaAngoli([base], 1);
    expect(senza.elenco).toBeUndefined();
    expect([senza.gancio, senza.titolo]).toEqual(['I passaggi compongono il controllo.', 'I passaggi del controllo']);
  });
});

describe('Il centro raccontato con «Quando arrivi da noi…»', () => {
  const fatti = (t: string) => fattiSulloStudio(t, 'Centro Prova\nEcografie', CENTRO).map((v) => v.frase);
  it('avvisa quando dice cosa succede lì', () => {
    for (const t of [
      'Quando arrivi da noi, ti fermi qualche minuto sul lettino prima di iniziare.',
      "Quando arrivi nel centro per un'ecografia, controlliamo subito i tuoi vecchi esami clinici.",
      "Prima di iniziare l'esame nel nostro centro, seguiamo tre momenti precisi.",
    ]) expect(fatti(t), t).toEqual([t]);
  });
  it('non segna i consigli, le domande, la cortesia e gli altri posti', () => {
    for (const t of [
      'Quando arrivi da noi, porta i referti e gli esami già fatti.',
      'Quando vieni nel nostro centro, indossa abiti comodi.',
      "Quando arrivi nel centro per un'ecografia, ti spieghiamo ogni passaggio.",
      'Prima di venire nel nostro centro, prepara le domande da fare.',
      'Quando arrivi da noi, sai già cosa portare?',
      'Quando arrivi nel centro storico, ti fermi qualche minuto sulla panchina.',
      'Quando ti siedi alla scrivania, resti fermo per ore.',
    ]) expect(fatti(t), t).toEqual([]);
  });
  it('se il Kit lo dice, va bene', () => {
    expect(fattiSulloStudio('Quando arrivi da noi, ti fermi qualche minuto sul lettino prima di iniziare.', 'Prima di iniziare il paziente si ferma qualche minuto sul lettino.', CENTRO)).toEqual([]);
  });
});

describe('Nessuna sezione senza testo a schermo', () => {
  it('lo prende dal parlato', () => {
    expect(schermoDalParlato('Vuoi sapere quanto dura la visita e dove puoi lasciare l\'auto prima di entrare?')).toBe('Vuoi sapere quanto dura la visita?');
    expect(schermoDalParlato('Arriva con calma.')).toBe('Arriva con calma');
    expect(schermoDalParlato('Organizzare con attenzione ogni singolo momento della giornata dedicata al controllo aiuta', 'Prima del controllo')).toBe('Prima del controllo');
  });
  it('riempie il gancio vuoto e la CTA vuota, lascia stare gli altri', () => {
    const r = schermiPieni([
      { nome: 'GANCIO', testo: 'Vuoi sapere quanto dura la visita e come prepararti bene?', testo_a_schermo: '' },
      { nome: 'RISPOSTA', testo: 'Dipende dalla visita.', testo_a_schermo: 'Dipende' },
      { nome: 'CTA', testo: 'Scrivi VISITA nei commenti.', testo_a_schermo: '' },
    ], 'La visita');
    expect(r.map((x) => x.testo_a_schermo)).toEqual(['Vuoi sapere quanto dura la visita?', 'Dipende', 'Scrivi VISITA nei commenti']);
  });
  it('togliendo il parcheggio inventato il gancio non resta muto', () => {
    const r = scriptSenzaDatiInventati({
      sezioni: [
        { nome: 'GANCIO', testo: 'Vuoi sapere come funziona la visita? Trovi posti auto riservati davanti al portone.', testo_a_schermo: 'Posti auto riservati' },
        { nome: 'AZIONE', testo: 'Per il parcheggio chiedi quando prenoti.', testo_a_schermo: 'Chiedi quando prenoti' },
      ],
      caption: '', titolo: 'La prima visita',
    }, ['parcheggio'], 'Centro Prova', 'Prima di venire al centro');
    expect(r.sezioni.every((x) => String(x.testo_a_schermo).trim().length > 0)).toBe(true);
    expect(r.sezioni[0].testo_a_schermo).not.toMatch(/auto/u);
  });
  it('non smentisce il parlato', () => {
    const [x] = schermiCoerenti([{ testo: 'Non serve affatto a farti rilassare.', testo_a_schermo: 'Non serve solo a farti rilassare' }]);
    expect(x.testo_a_schermo).toBe('Non serve a farti rilassare');
    const uguale = [{ testo: 'Non serve solo a farti rilassare.', testo_a_schermo: 'Non serve solo a rilassarti' }];
    expect(schermiCoerenti(uguale)).toEqual(uguale);
  });
});

describe("L'AZIONE di una visita dice cosa fare", () => {
  it('riconosce chi lo dice e chi no', () => {
    for (const t of [
      "Prima di iniziare l'esame porta con te i referti.", 'Quando prenoti nel nostro centro, chiedi come prepararti.', 'Puoi telefonare per sapere come prepararti.',
      'Contatta il centro per conoscere la preparazione.', 'Ricordati di indossare abiti comodi.', 'Per il costo, chiedi in segreteria.', '',
    ]) expect(azioneDiceCosaFare(t), t).toBe(true);
    expect(azioneDiceCosaFare('Il cardiologo esamina la tua storia clinica e guarda ogni esame precedente.')).toBe(false);
  });
  it('prende il testo a schermo, o una frase vera dovunque', () => {
    const testo = 'Il cardiologo guarda con attenzione ogni esame precedente.';
    const [a] = scriptConCosaFare([{ nome: 'AZIONE', testo, testo_a_schermo: 'Porta tutti i vecchi esami' }]);
    expect(a.testo).toBe(`${testo} Porta tutti i vecchi esami.`);
    const [b] = scriptConCosaFare([{ nome: 'AZIONE', testo, testo_a_schermo: 'Esami precedenti' }]);
    expect([b.testo.endsWith('chiedi se ti serve una preparazione particolare.'), b.testo_a_schermo]).toEqual([true, 'Chiedi quando prenoti']);
  });
});

describe('Errori singoli', () => {
  it('«spenge» diventa «spegne», «spengono» resta', () => {
    expect(senzaRefusi('Lo specialista spenge le luci')).toBe('Lo specialista spegne le luci');
    expect(senzaRefusi('Le luci si spengono. Io spengo.')).toBe('Le luci si spengono. Io spengo.');
    const [v] = refusiDelTesto('Lo specialista spenge le luci.');
    expect('Lo specialista spenge le luci.'.replace(v.frase, v.sostituzione || '')).toBe('Lo specialista spegne le luci.');
  });
  it('il digiuno è prima dell\'esame, non nei giorni prima', () => {
    expect(senzaDigiunoDiGiorni("Verifica le indicazioni sul digiuno da seguire nei giorni precedenti.", 'Ecografia')).toBe("Verifica le indicazioni sul digiuno da seguire prima dell'esame.");
    const giusto = "Nei giorni precedenti bevi come al solito. Resta a digiuno prima dell'esame.";
    expect(senzaDigiunoDiGiorni(giusto, 'Ecografia')).toBe(giusto);
  });
  it('nessun esame toglie ogni dubbio', () => {
    expect(claimSanitari('Permette di distinguere ogni struttura senza lasciare spazio a dubbi interpretativi.').map((c) => c.cosa)).toEqual(['certezza promessa']);
    expect(claimSanitari('Una diagnosi certa in pochi minuti.').map((c) => c.cosa)).toContain('certezza promessa');
    for (const t of ['È senza dubbio il momento giusto.', 'Se hai dubbi, chiedi.', "L'esame non dà una certezza assoluta."]) expect(claimSanitari(t), t).toEqual([]);
  });
  it('«arrivare preparata» con un target misto', () => {
    const t = 'Segui le indicazioni per arrivare preparata nel modo migliore.';
    expect(femminileATu(t)).toEqual(['arrivare preparata']);
    expect(arrivareSenzaFemminile(t)).toBe('Segui le indicazioni per arrivare preparato nel modo migliore.');
    expect(femminileATu('La pelle può essere preparata prima.')).toEqual([]);
  });
  it('la frase sui farmaci ha il soggetto quando si parla dei farmaci in generale', () => {
    const r = rimandoMedicoNelloScript([
      { nome: 'GANCIO', testo: "Prima di un'ecografia puoi evitare questo errore con i farmaci.", testo_a_schermo: '' },
      { nome: 'AZIONE', testo: `Prepara un elenco scritto con tutti i farmaci che assumi. ${FRASE_MEDICO_FARMACI}`, testo_a_schermo: '' },
    ]);
    const tutto = r.map((x) => x.testo).join(' ');
    expect(tutto).not.toContain(FRASE_MEDICO_FARMACI);
    expect(tutto).toContain(FRASE_MEDICO_CON_SOGGETTO);
  });
});
