// Prova dal vivo del 16/12/2026 sulla PR #60 (29 script su 30) e calcolo della
// funzione dei reel: 17 chiamate su 67 finite col limite di calcolo. I testi
// sono inventati sul modello di quelli usciti.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  azioneDiceCosaFare, cautelaSoloSeServe, contraddizioniCon, doppioneDi, frasiGiaDette, numeroSulloSchermo,
  parlatoDelloScript, pezziDelloScript, raccontaLaStessaCosa, soloAncheNelTitolo, ultimiDaArchivio, RACCONTA_LA_STESSA_COSA,
} from '../copioneReel';
import { lottoRiscritto, avvisiRipetizioni, siSistemaDaSolo } from '../lottoReel';
import { FRASE_CAUTELA, autotestSenzaCautela, fattiSulloStudio } from '../semaforo';

const script = (gancio: string, risposta: string, spiegazione: string, azione = 'Chiedi in segreteria come prepararti.', cta = 'Scrivi ECO nei commenti.') => [
  { nome: 'GANCIO', testo: gancio, testo_a_schermo: 'Gancio' },
  { nome: 'RISPOSTA', testo: risposta, testo_a_schermo: 'Risposta' },
  { nome: 'SPIEGAZIONE', testo: spiegazione, testo_a_schermo: 'Spiegazione' },
  { nome: 'AZIONE', testo: azione, testo_a_schermo: 'Azione' },
  { nome: 'CTA', testo: cta, testo_a_schermo: 'Scrivi ECO' },
];

describe('Regole leggere da preparare', () => {
  // `\p{L}` senza differenza fra maiuscole e minuscole costa al primo uso circa
  // un millisecondo a regola: con duemila regole la funzione dei reel arrivava
  // al limite di calcolo. Le lettere si scrivono a-zA-ZÀ-ÖØ-öø-ɏ.
  const cartella = join(process.cwd(), 'src/lib/brand');
  const pesanti = ['semaforo', 'copioneReel', 'lottoReel', 'chiusuraReel', 'parlato', 'profession', 'specialisti', 'metodoCopy', 'serviziDelloStudio', 'postCaroselli'];
  it('i file delle regole usati dai reel non hanno \\p{L}', () => {
    const presenti = readdirSync(cartella);
    for (const f of pesanti) {
      expect(presenti).toContain(`${f}.ts`);
      const codice = readFileSync(join(cartella, `${f}.ts`), 'utf8').split('\n').filter((r) => !/^\s*(?:\/\/|\*|\/\*)/.test(r)).join('\n');
      expect(codice.match(/\\p\{L\}/g) || [], f).toEqual([]);
    }
  });
});

describe('Due script dello stesso lotto che raccontano la stessa cosa', () => {
  const parametri1 = pezziDelloScript(script(
    'Due momenti decidono la qualità della tua ecografia.',
    'Prima il tecnico configura i parametri, poi calibra la frequenza e la profondità della sonda.',
    'Ogni corpo è diverso: con la calibrazione giusta il fascio raggiunge i tessuti adatti e le immagini risultano nitide.',
  ), 'Due momenti chiave');
  const parametri2 = pezziDelloScript(script(
    'Sai cosa controlliamo prima di cominciare la scansione?',
    'Impostiamo i parametri dello strumento in base alla zona che dobbiamo guardare.',
    'La frequenza cambia con la profondità dei tessuti, e una configurazione sbagliata darebbe immagini confuse.',
  ), 'Cosa controlliamo prima');
  const referti = pezziDelloScript(script(
    'Hai lasciato i vecchi referti in un cassetto?',
    'Il confronto con gli esami passati aiuta lo specialista a capire cosa è cambiato.',
    'Un nodulo visto due anni fa e rimasto uguale racconta una storia diversa da uno comparso ieri, e senza carte non si può sapere.',
  ), 'I vecchi referti');

  it('lo vede anche con titoli e parole diversi, e non confonde due argomenti', () => {
    expect(raccontaLaStessaCosa(parametri2, [parametri1]).map((x) => x.titolo)).toEqual(['Due momenti chiave']);
    expect(raccontaLaStessaCosa(referti, [parametri1, parametri2])).toEqual([]);
    expect(doppioneDi(parametri2, [parametri1, referti]).some((p) => p.startsWith(RACCONTA_LA_STESSA_COSA))).toBe(true);
  });

  it('lo stare fermi è lo stesso argomento, detto in qualunque modo', () => {
    const a = pezziDelloScript(script('Due regole per la tua ecografia.', 'La prima regola è mantenere la posizione durante la scansione.', 'Una postura stabile dà dettagli nitidi: il team ha bisogno di stabilità per osservare i tessuti interni con precisione.'), 'Due regole');
    const b = pezziDelloScript(script('Pensi che conti solo lo strumento?', 'Gran parte della riuscita dipende da come rispondi alle richieste.', 'Quando respiri o cambi postura la scansione si sposta. Fermare un attimo il respiro permette agli ultrasuoni di arrivare dritti.'), 'Cosa serve davvero');
    expect(raccontaLaStessaCosa(b, [a])).toHaveLength(1);
  });

  it('un angolo, che è una frase sola, non si confronta', () => {
    const angolo = { gancio: 'Sai cosa controlliamo prima?', azione: 'Chiedi come prepararti', cta: '', tesi: 'I parametri della sonda si regolano prima', titolo: 'I parametri' };
    expect(raccontaLaStessaCosa(parametri1, [angolo])).toEqual([]);
  });

  it('due fasi in uno script e tre momenti in un altro sono in contrasto', () => {
    const tre = 'Tre momenti fondamentali compongono la tua ecografia.';
    const due = 'Ecco le due fasi della tua ecografia.';
    expect(contraddizioniCon(due, [{ testo: tre, nome: 'lo script 1' }])).toEqual(['conta due fasi, ma lo script 1 ne conta tre']);
    expect(contraddizioniCon(tre, [{ testo: 'Tre passaggi semplici.' }])).toEqual([]);
    expect(contraddizioniCon('La visita ha due domande importanti.', [{ testo: tre }])).toEqual([]);
  });

  it('la riscrittura sa il motivo, e quello che resta si dice a chi registra', async () => {
    const lotto = [
      { titolo_reel: 'Due momenti chiave', sezioni: script('Due momenti decidono la tua ecografia.', 'Il tecnico configura i parametri e calibra la frequenza della sonda per la zona da esaminare.', 'Con la calibrazione giusta il fascio raggiunge i tessuti adatti e le immagini risultano nitide, senza ombre o disturbi.') },
      { titolo_reel: 'Cosa controlliamo prima', sezioni: script('Sai cosa controlliamo prima di cominciare?', 'Impostiamo i parametri dello strumento in base alla zona che dobbiamo guardare oggi.', 'La frequenza cambia con la profondità dei tessuti, e una configurazione sbagliata darebbe immagini confuse da leggere.', 'Vieni con abiti comodi.', 'Scrivi SONDA nei commenti.') },
    ];
    const motivi: string[][] = [];
    const out = await lottoRiscritto(lotto, { restano: () => 5, riscrivi: async (i, _altri, perche) => { motivi.push(perche); return lotto[i]; } });
    expect(motivi[0].some((p) => p.startsWith(RACCONTA_LA_STESSA_COSA))).toBe(true);
    expect(siSistemaDaSolo(motivi[0].find((p) => p.startsWith(RACCONTA_LA_STESSA_COSA))!)).toBe(false);
    expect(avvisiRipetizioni(out)[0]).toContain('racconta la stessa cosa di «Due momenti chiave»');
  });
});

describe('La stessa spiegazione in un reel di prima', () => {
  const frase = 'Il nostro medico valuta con attenzione la tua storia clinica e adatta i controlli alle tue esigenze di salute.';
  const archivio = ultimiDaArchivio([{
    title: 'I dettagli della tua visita', created_at: '2026-12-16T10:00:00Z',
    content_text: `GANCIO (0-4 s)\nPrima della visita vuoi sapere tutto?\n\nRISPOSTA (4-9 s)\nLa durata cambia da persona a persona.\n\nSPIEGAZIONE (9-20 s)\n${frase}\n\nCTA (20-25 s)\nScrivi VISITA nei commenti.`,
  }]);
  it('si riconosce anche con una parola cambiata, e un\'altra spiegazione no', () => {
    expect(frasiGiaDette(script('Ciao.', 'Dipende.', frase.replace('medico', 'cardiologo')), archivio)).toEqual([{ frase: frase.replace('medico', 'cardiologo'), titolo: 'I dettagli della tua visita' }]);
    expect(frasiGiaDette(script('Ciao.', 'Dipende.', 'Si parte dalle domande: quali disturbi hai avuto, da quanto tempo, e quali medicine prendi.'), archivio)).toEqual([]);
  });
  it('le frasi che ci devono essere in ogni script non contano', () => {
    const sempre = 'Solo il dermatologo può dirti che cosa sia davvero questa macchia sulla pelle.';
    const prima = [{ titolo: 'Le macchie', tesi: `${sempre} Per il costo della visita chiedi sempre alla nostra segreteria.`, formato: 'reel' as const }];
    expect(frasiGiaDette(script('Ciao.', 'Per il costo della visita chiedi sempre alla nostra segreteria.', sempre), prima)).toEqual([]);
    expect(frasiGiaDette(script('Ciao.', frase, ''), [{ titolo: 'Post', tesi: frase, formato: 'post' }])).toEqual([]);
  });
});

describe('Il numero sullo schermo', () => {
  const conNumero = script('Hai un dubbio?', 'Succede a molti.', 'Si risolve con una domanda.', 'Trovi il numero sullo schermo per qualsiasi domanda. Arriva con qualche minuto di anticipo.');
  it('senza telefono nel Brand Kit la frase rimanda a quando si prenota', () => {
    const r = numeroSulloSchermo(conNumero, 'Centro Prova, via delle Prove 12');
    expect(r.numero).toBe('');
    expect(r.sezioni[3].testo).toBe('Per qualsiasi domanda, chiedi quando prenoti. Arriva con qualche minuto di anticipo.');
  });
  it('col telefono nel Brand Kit il numero va a schermo', () => {
    const r = numeroSulloSchermo(conNumero, 'Centro Prova, tel. 012 345 6789');
    expect(r.sezioni[3].testo).toBe(conNumero[3].testo);
    expect(r.sezioni[3].testo_a_schermo).toBe('Azione · Tel. 012 345 6789');
  });
  it('se a schermo c\'è già, o la frase non c\'è, non cambia niente', () => {
    const gia = conNumero.map((x, i) => (i === 3 ? { ...x, testo_a_schermo: 'Chiama 012 345 6789' } : x));
    expect(numeroSulloSchermo(gia, '').sezioni).toBe(gia);
    const senza = script('Ciao.', 'Guarda lo schermo: i numeri cambiano.', 'Sì.');
    expect(numeroSulloSchermo(senza, '').sezioni).toBe(senza);
  });
  it('vale anche nella didascalia, dentro la pulizia di ogni script', () => {
    const r = parlatoDelloScript({ sezioni: conNumero, caption: 'Arriva con calma. Trovi il numero sullo schermo.', titolo: 'Dubbi' }, { plurale: true, kit: '' });
    expect(`${r.sezioni.map((x) => x.testo).join(' ')} ${r.caption}`).not.toMatch(/numero sullo schermo/);
  });
});

describe('«Non serve solo a…» detto, «non serve a…» nel titolo', () => {
  const detto = script('Il gel freddo.', 'Il gel non serve solo a far scorrere la sonda.', 'Toglie l\'aria.').map((x, i) => (i === 1 ? { ...x, testo_a_schermo: 'Il gel non serve a scorrere' } : x));
  it('il titolo e il testo a schermo dicono la stessa cosa del parlato', () => {
    const r = soloAncheNelTitolo(detto, 'Il gel non serve a far scorrere la sonda');
    expect(r.titolo).toBe('Il gel non serve solo a far scorrere la sonda');
    expect(r.sezioni[1].testo_a_schermo).toBe('Il gel non serve solo a scorrere');
  });
  it('un\'altra negazione resta com\'è', () => {
    expect(soloAncheNelTitolo(detto, 'Il digiuno non serve a niente').titolo).toBe('Il digiuno non serve a niente');
    expect(soloAncheNelTitolo(script('A.', 'Il gel non serve a niente.', 'B.'), 'Il gel non serve a niente').titolo).toBe('Il gel non serve a niente');
  });
});

describe('Il gesto di chi visita non è un esercizio', () => {
  it('niente avviso e niente cautela quando il gesto lo fa il medico', () => {
    for (const t of ['Perché il medico inclina la sonda durante l\'ecografia.', 'Il medico appoggia il gel sulla pelle.', 'Il nostro specialista preme leggermente la sonda.', 'Lo specialista ti solleva la gamba.']) expect(autotestSenzaCautela(t), t).toEqual([]);
    const s = script('Ecco l\'esame.', 'La pelle si prepara.', 'Il medico appoggia il gel e muove lo strumento.', `Porta con te i referti precedenti. ${FRASE_CAUTELA}`);
    expect(cautelaSoloSeServe(s)[3].testo).toBe('Porta con te i referti precedenti.');
  });
  it('il gesto di chi ascolta vuole ancora la cautela', () => {
    expect(autotestSenzaCautela('Siediti e inclina la testa verso la spalla.').length).toBeGreaterThan(0);
    expect(autotestSenzaCautela('Appoggia la schiena al muro e solleva le braccia.').length).toBeGreaterThan(0);
    const s = script('Collo rigido?', 'Capita.', 'I muscoli si contraggono.', `Inclina la testa di lato per dieci secondi. ${FRASE_CAUTELA}`);
    expect(cautelaSoloSeServe(s)[3].testo).toContain(FRASE_CAUTELA);
  });
});

describe('«Ricorda che…» non dice cosa fare', () => {
  it('racconta una cosa: serve un\'indicazione', () => {
    expect(azioneDiceCosaFare('Ricorda che ogni fase della visita serve a completare il quadro.')).toBe(false);
    expect(azioneDiceCosaFare('Ricordati sempre che la visita dura il tempo giusto.')).toBe(false);
    expect(azioneDiceCosaFare('Ricordati di portare i referti.')).toBe(true);
    expect(azioneDiceCosaFare('Ricorda i referti precedenti.')).toBe(true);
  });
});

describe('Fatti del centro scritti dal modello', () => {
  it('si segnalano anche detti con «quando esegui» e «dedicando il tempo»', () => {
    for (const t of [
      'Quando esegui l\'ecografia nel nostro centro, valutiamo ogni fotogramma con attenzione.',
      'Ogni esame viene eseguito dedicando tutto il tempo necessario a ogni fase.',
      'Quando arrivi nel nostro centro per l\'esame, vedi subito applicare il gel.',
    ]) expect(fattiSulloStudio(t, '').length, t).toBeGreaterThan(0);
  });
  it('un consiglio a chi ascolta no', () => {
    for (const t of ['Dedica il tempo che serve al riposo.', 'Quando fai l\'esame resta fermo.']) expect(fattiSulloStudio(t, ''), t).toEqual([]);
  });
});
