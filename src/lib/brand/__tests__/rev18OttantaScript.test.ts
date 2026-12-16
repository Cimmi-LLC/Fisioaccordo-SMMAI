// Prova degli 80 script letti uno per uno (16/12/2026): apostrofi e accenti
// mancanti, la frase sui farmaci fuori posto, un consiglio contrario a quello
// che chiede il medico, cose del centro inventate, doppioni rimasti nei lotti.
// Centri, persone e testi sono di fantasia: il repo è pubblico.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  coseDaPortare, daRiscrivereNelLotto, parolaDellaCta, pezziDelloScript, rimandoMedicoNelloScript, captionConRimandoMedico, type AngoloReel,
} from '../copioneReel';
import {
  angoliSenzaRipetizioni, avvisiRipetizioni, lottoRiscritto, lottoSenzaRipetizioni, parolaLibera, riscritturaMigliore, siSistemaDaSolo,
} from '../lottoReel';
import {
  controChiVisita, coseSconsigliate, farmaciDaRimandare, farmaciSenzaMedico, fattiSulloStudio, refusiDelTesto, semaforo, senzaRefusi,
  senzaRimandoFuoriPosto, FRASE_MEDICO_CON_SOGGETTO, FRASE_MEDICO_FARMACI,
} from '../semaforo';
import { chiPubblica, resolveProfession } from '../profession';

const ROOT = resolve(__dirname, '../../../..');
const leggi = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');
const CENTRO = chiPubblica(resolveProfession({ nome_business: 'Centro Prova', professione: 'poliambulatorio' } as never));
const STUDIO = chiPubblica(resolveProfession({ nome_business: 'Studio Prova', professione: 'fisioterapista' } as never));

it('il centro di prova è un centro', () => {
  expect([CENTRO.luogo, STUDIO.luogo]).toEqual(['centro', 'studio']);
});

describe('Apostrofi e accenti mancanti', () => {
  it('rimette quelli sicuri', () => {
    expect(senzaRefusi('Le fasi dell ecografia')).toBe("Le fasi dell'ecografia");
    expect(senzaRefusi('Durante l ecografia, l analisi è lenta.')).toBe("Durante l'ecografia, l'analisi è lenta.");
    expect(senzaRefusi('I dati gia emersi')).toBe('I dati già emersi');
    expect(senzaRefusi('Puo capitare, perche il corpo cambia.')).toBe('Può capitare, perché il corpo cambia.');
  });
  it('non tocca quello che è scritto bene', () => {
    for (const t of ["Le fasi dell'ecografia", 'Bevi 2 l al giorno', 'Un muscolo giallo', 'La meta del percorso', 'Pero e mela a merenda', '#gia #attivita', 'www.esempio.it/gia', 'VITAMINA C E SALUTE']) {
      expect(senzaRefusi(t)).toBe(t);
    }
  });
  it('nel semaforo si vede la parola vicina, così il clic non cambia «giallo»', () => {
    const [v] = refusiDelTesto('Un filo giallo e i dati gia emersi.');
    expect(v.frase).toContain('gia');
    expect('Un filo giallo e i dati gia emersi.'.replace(v.frase, v.sostituzione || '')).toBe('Un filo giallo e i dati già emersi.');
  });
  it('vale anche per il titolo del reel', () => {
    expect(leggi('supabase/functions/generate-reel-script/index.ts')).toContain('const titolo = corretto(String(detto.titolo');
  });
});

describe("La frase sui farmaci non segue l'elenco da portare", () => {
  const ELENCO = "Porta i referti e l'elenco dei farmaci che prendi.";
  it("l'elenco da portare non la chiede", () => {
    expect(farmaciDaRimandare(ELENCO)).toBe(false);
    expect(farmaciDaRimandare('Comunica al medico quali farmaci prendi.')).toBe(false);
    expect(farmaciSenzaMedico(ELENCO)).toEqual([]);
    expect(senzaRimandoFuoriPosto(`${ELENCO} ${FRASE_MEDICO_FARMACI}`)).toBe(ELENCO);
  });
  it('un consiglio sui farmaci la chiede ancora', () => {
    expect(farmaciDaRimandare('Non prendere i farmaci che prendi di solito prima della visita.')).toBe(true);
    expect(farmaciDaRimandare('Puoi ridurre gli antidolorifici.')).toBe(true);
    const t = `Puoi ridurre gli antidolorifici. ${FRASE_MEDICO_FARMACI}`;
    expect(senzaRimandoFuoriPosto(t)).toBe(t);
  });
  it('script e didascalia la perdono insieme', () => {
    const sez = rimandoMedicoNelloScript([
      { nome: 'GANCIO', testo: 'Hai prenotato una visita?' },
      { nome: 'AZIONE', testo: `${ELENCO} ${FRASE_MEDICO_FARMACI}` },
      { nome: 'CTA', testo: 'Scrivi VISITA nei commenti.' },
    ]);
    expect(sez.map((x) => x.testo).join(' ')).not.toContain(FRASE_MEDICO_FARMACI);
    expect(captionConRimandoMedico(`Prima riga.\n\n${ELENCO}\n\n${FRASE_MEDICO_FARMACI}\n\n👉 Scrivi VISITA nei commenti.`)).toBe(`Prima riga.\n\n${ELENCO}\n\n👉 Scrivi VISITA nei commenti.`);
  });
  it('se si parla dei farmaci in generale la frase ha il suo soggetto', () => {
    const t = captionConRimandoMedico('Per la gestione dei farmaci prima di un esame, chiedi quando prenoti.');
    if (farmaciDaRimandare('Per la gestione dei farmaci prima di un esame, chiedi quando prenoti.')) expect(t).toContain(FRASE_MEDICO_CON_SOGGETTO);
    expect(t).not.toContain(FRASE_MEDICO_FARMACI);
  });
});

describe('Mai dire che non serve quello che chiede il medico', () => {
  it('lo segna', () => {
    for (const t of [
      "Durante l'ecografia non serve a nulla trattenere il respiro su comando del medico.",
      'Non serve sdraiarsi di lato come ti chiede il medico.',
    ]) expect(controChiVisita(t), t).toHaveLength(1);
  });
  it('lascia stare le frasi giuste', () => {
    for (const t of [
      'Trattieni il respiro quando te lo chiede il medico.',
      'Non serve preoccuparsi quando il medico ti chiede di girarti.',
      'Non serve forzare il movimento se il fisioterapista ti chiede di fermarti.',
      'Per questa visita non serve una preparazione particolare.',
    ]) expect(controChiVisita(t), t).toEqual([]);
  });
  it('vale anche per post e caroselli', () => {
    expect(leggi('supabase/functions/generate-content/index.ts')).toContain('...controChiVisita(t)');
  });
});

describe('Cose del centro che il Brand Kit non ha', () => {
  const KIT = 'Centro Prova\nServizi: ecografia, cardiologia';
  it('le segna dovunque stiano nella frase', () => {
    for (const t of [
      'Puoi leggere le indicazioni sulla nostra bacheca digitale.',
      'I nostri specialisti utilizzano strumenti dedicati per guardare meglio la pelle.',
      'Vedi tutto sullo schermo posizionato proprio davanti a te, qui nel centro.',
      'Gli ultimi minuti servono per la stesura immediata del referto.',
      'Il medico ti consegna un quadro completo prima che tu vada via.',
      'I nostri medici guardano sempre lo schermo durante la visita.',
      "Non iniziamo mai l'esame senza aver letto la tua storia clinica.",
    ]) expect(fattiSulloStudio(t, KIT, CENTRO), t).toHaveLength(1);
  });
  it('non segna inviti, consigli e quello che vale per ogni visita', () => {
    for (const t of [
      'Nel nostro centro puoi chiedere in segreteria come prenotare.',
      'Nel nostro centro ti consigliamo sempre di arrivare con la pelle pulita.',
      "La visita si conclude con la stesura del referto.",
      'Porta subito alla visita i vecchi referti.',
      'Il nostro corpo ha bisogno di qualche minuto per rallentare.',
      'I nostri specialisti ti spiegano sempre ogni passaggio.',
      'Siamo sempre a tua disposizione.',
      'Lo specialista usa strumenti dedicati a ogni tipo di pelle.',
    ]) expect(fattiSulloStudio(t, KIT, CENTRO), t).toEqual([]);
  });
  it('se il Kit o la richiesta ne parlano va bene', () => {
    expect(fattiSulloStudio('Scarica la nostra app.', `${KIT}\nFatti: abbiamo un'app per i referti`, CENTRO)).toEqual([]);
    expect(fattiSulloStudio('Leggi la nostra newsletter.', KIT, CENTRO, 'lancio della newsletter')).toEqual([]);
    expect(fattiSulloStudio('Ti diamo il referto subito dopo.', `${KIT}\nIl referto è pronto in giornata`, CENTRO)).toEqual([]);
  });
  it('le abitudini dette con «sempre» valgono solo per un centro', () => {
    expect(fattiSulloStudio("Non iniziamo mai l'esame senza aver letto la tua storia clinica.", KIT, STUDIO)).toEqual([]);
  });
  it("quello che lo script si inventa nell'AZIONE non conta come scritto nel Kit", () => {
    const azione = 'Puoi leggere le indicazioni sulla nostra bacheca digitale.';
    const fatti = (o: object) => semaforo(azione, { sanitario: true, coseDaNonDire: [], chi: CENTRO, ...o }).find((r) => r.id === 'fatti')?.voci || [];
    expect(fatti({ fonti: KIT, dosi: azione }).some((v) => v.frase === azione)).toBe(true);
    // Una dose del gesto resta una dose: non è un numero sullo studio.
    const dose = 'Mantieni la posizione per 20 secondi.';
    expect(semaforo(dose, { sanitario: true, coseDaNonDire: [], chi: CENTRO, fonti: KIT, dosi: dose }).find((r) => r.id === 'fatti')?.voci || []).toEqual([]);
    expect(leggi('src/components/reel/semaforoReel.ts')).toContain('dosi: pezzi.azione');
    expect(leggi('supabase/functions/generate-reel-script/index.ts')).toContain('dosi: pezzi.azione');
  });
});

describe('«Già detto»: il gel che non serve a scivolare non sconsiglia l\'ecografia', () => {
  it('legge chi è il soggetto', () => {
    expect(coseSconsigliate("Il gel usato per l'ecografia non serve a far scivolare la sonda.")).not.toContain('ecografia');
    expect(coseSconsigliate('Per conoscere i costi basta chiedere in segreteria.')).not.toContain('chiedere');
    expect(coseSconsigliate('La panca piana non serve.').length).toBeGreaterThan(0);
  });
});

// ── I lotti ──
// Le chiusure sono diverse: dalla prova del 16/12/2026 sera la stessa frase
// con un'altra parola è un doppione (rev19ProvaDalVivo.test.ts).

const script = (titolo: string, gancio: string, azione: string, parola: string, schermo = 'Prima di venire', chiusura = 'Se vuoi saperne di più, scrivici PAROLA nei commenti.') => ({
  titolo_reel: titolo,
  sezioni: [
    { nome: 'GANCIO', testo: gancio, testo_a_schermo: gancio, timing: '0-4 s', inquadratura: 'Primo piano' },
    { nome: 'RISPOSTA', testo: `La risposta su ${titolo.toLowerCase()} arriva qui.`, testo_a_schermo: 'La risposta', timing: '4-9 s', inquadratura: 'Primo piano' },
    { nome: 'AZIONE', testo: azione, testo_a_schermo: schermo, timing: '9-20 s', inquadratura: 'Mezzo busto' },
    { nome: 'CTA', testo: chiusura.replace('PAROLA', parola), testo_a_schermo: `Scrivi ${parola} nei commenti`, timing: '20-25 s', inquadratura: 'Primo piano' },
  ],
  caption_instagram: `${gancio}\n\n${azione}\n\n👉 Scrivici ${parola} nei commenti.`,
  script_completo: '',
  durata_stimata: '25 secondi detti (60 parole)',
  hashtag_suggeriti: ['ecografia'],
  da_rivedere: [] as string[],
});
const problemi = (l: ReturnType<typeof script>[]) =>
  daRiscrivereNelLotto(l.map((s) => pezziDelloScript(s.sezioni, s.titolo_reel)), l.map((s) => s.sezioni.map((x) => x.testo).join(' ')));
const parola = (s: ReturnType<typeof script>) => parolaDellaCta(pezziDelloScript(s.sezioni).cta);

const GEL = script('A cosa serve il gel', 'Il gel freddo sulla pancia ti dà fastidio?', 'Chiedi al medico di scaldarlo un momento prima di iniziare la scansione.', 'SONDA');
const SONDA = script('Come si muove la sonda', 'Perché la sonda cambia sempre posizione?', 'Resta fermo e lascia lavorare il medico con i suoi tempi, senza fretta.', 'SONDA', undefined, 'Hai una domanda? Scrivici PAROLA nei commenti.');
const REFERTI = script('Cosa portare con te', 'Stai lasciando a casa i vecchi referti?', 'Porta con te tutti i referti precedenti in una cartellina ordinata.', 'REFERTI', 'Porta i vecchi referti', 'Vuoi la lista completa? Scrivici PAROLA nei commenti.');
const LUCI = script('Perché si abbassano le luci', 'Ti sei mai chiesto il motivo della stanza buia?', 'Indossa abiti comodi e porta con te i referti precedenti.', 'LUCI', 'Porta i vecchi referti');

describe('Lotti: parola da commentare e cosa da portare una volta sola', () => {
  it('la seconda parola uguale cambia in parlato, schermo e didascalia', () => {
    const lotto = [GEL, SONDA];
    expect(problemi(lotto)).toHaveLength(1);
    const out = lottoSenzaRipetizioni(lotto, { visita: true });
    expect(problemi(out)).toEqual([]);
    expect(out[0]).toBe(GEL);
    const nuova = parola(out[1]);
    expect(nuova).not.toBe('SONDA');
    expect(out[1].sezioni[3].testo_a_schermo).toBe(`Scrivi ${nuova} nei commenti`);
    expect(out[1].caption_instagram).toContain(`Scrivici ${nuova} nei commenti`);
    expect(out[1].caption_instagram).not.toContain('SONDA');
    expect(out[1].script_completo).toContain(nuova);
  });
  it("usa la parola scelta con l'angolo, se è libera", () => {
    expect(parola(lottoSenzaRipetizioni([GEL, SONDA], { visita: true, parole: ['SONDA', 'MOVIMENTO'] })[1])).toBe('MOVIMENTO');
  });
  it('i referti restano nello script che ne parla, anche se viene dopo', () => {
    for (const lotto of [[REFERTI, LUCI], [LUCI, REFERTI]]) {
      const out = lottoSenzaRipetizioni(lotto, { visita: true });
      const luci = out[lotto.indexOf(LUCI)];
      expect(out[lotto.indexOf(REFERTI)]).toBe(REFERTI);
      expect(coseDaPortare(pezziDelloScript(luci.sezioni).azione)).toEqual([]);
      expect(luci.sezioni[2].testo).toContain('Indossa abiti comodi');
      expect(luci.sezioni[2].testo_a_schermo).not.toMatch(/porta/i);
      expect(luci.caption_instagram).not.toContain('referti');
      expect(problemi(out)).toEqual([]);
    }
  });
  it('se ne parlano tutti e due non tocca niente e lo dice', () => {
    const altro = script('I vecchi referti servono', 'I vecchi referti ti sembrano inutili?', 'Porta i referti anche se sono di molti anni fa, il medico li confronta.', 'CONFRONTO', undefined, 'Hai una domanda? Scrivici PAROLA nei commenti.');
    const out = lottoSenzaRipetizioni([REFERTI, altro], { visita: true });
    expect(out[1]).toBe(altro);
    expect(avvisiRipetizioni(out)[0]).toContain('Lo script 2 ripete');
  });
  it('fuori da una visita non aggiunge frasi sulla visita', () => {
    const a = script('Mal di schiena al mattino', 'Ti alzi piegato in due?', 'Porta con te i referti precedenti quando vieni.', 'MATTINO');
    const b = script('Schiena e scrivania', 'Otto ore seduto e la schiena tira?', 'Porta i referti precedenti. Ogni ora alzati e cammina per la stanza, poi torna a sedere con calma.', 'SCRIVANIA');
    const [, out] = lottoSenzaRipetizioni([a, b], { visita: false });
    expect(out.sezioni[2].testo).toBe('Ogni ora alzati e cammina per la stanza, poi torna a sedere con calma.');
  });
  it('un lotto senza doppioni resta identico', () => {
    const lotto = [GEL, REFERTI];
    lottoSenzaRipetizioni(lotto, { visita: true }).forEach((s, i) => expect(s).toBe(lotto[i]));
    expect(avvisiRipetizioni(lotto)).toEqual([]);
  });
});

describe('La parola libera', () => {
  it('prende il tema dal titolo e dal gancio, mai un pezzo di parola, una malattia o un mestiere', () => {
    expect(parolaLibera(['Come si muove la sonda'], [])).toBe('SONDA');
    expect(parolaLibera(["Come lavora l'ecografista sui tessuti"], [])).toBe('TESSUTI');
    expect(parolaLibera(['Come riconoscere il melanoma'], [], { visita: true })).toBe('VISITA');
    expect(parolaLibera(["Come si usa l'ecografo"], ['ECO'], { visita: true })).toBe('VISITA');
    expect(parolaLibera(['Niente di utile'], [], { elenco: false })).toBe('');
  });
});

describe('Due giri di riscrittura', () => {
  it('una versione migliore ma non perfetta si tiene', () => {
    const prima = script('A cosa serve il gel', 'Il gel freddo sulla pancia ti dà fastidio?', GEL.sezioni[2].testo, 'SONDA');
    const meglio = script('Come si muove la sonda', SONDA.sezioni[0].testo, SONDA.sezioni[2].testo, 'SONDA');
    expect(riscritturaMigliore(meglio, prima, [GEL])).toBe(true);
    expect(riscritturaMigliore(prima, meglio, [GEL])).toBe(false);
    expect(riscritturaMigliore({ sezioni: [] }, prima, [GEL])).toBe(false);
  });
  it('sa cosa si sistema senza il modello', () => {
    expect(siSistemaDaSolo("l'azione dice di nuovo di portare i referti")).toBe(true);
    expect(siSistemaDaSolo('la chiusura è la stessa di «Scrivi ECO nei commenti» (parola ECO)')).toBe(true);
    expect(siSistemaDaSolo('il gancio è quasi uguale a «Il gel è freddo?»')).toBe(false);
  });
  it('due riscritture uguali partite insieme: se ne tiene una, poi un secondo giro', async () => {
    const copia = () => script(GEL.titolo_reel, GEL.sezioni[0].testo, GEL.sezioni[2].testo, 'SONDA');
    const risposte = [LUCI, LUCI, SONDA];
    const riscrivi = vi.fn(async () => risposte.shift()!);
    const suInizio = vi.fn();
    const out = await lottoRiscritto([GEL, copia(), copia()], { riscrivi, restano: () => 10, suInizio });
    expect(riscrivi).toHaveBeenCalledTimes(3);
    expect(out[0]).toBe(GEL);
    expect(out[1]).toBe(LUCI);
    expect(out[2]).toBe(SONDA);
    expect(problemi(lottoSenzaRipetizioni(out, { visita: true }))).toEqual([]);
  });
  it('si ferma alle chiamate rimaste e non si rompe se una non arriva', async () => {
    const copia = () => script(GEL.titolo_reel, GEL.sezioni[0].testo, GEL.sezioni[2].testo, 'SONDA');
    const riscrivi = vi.fn(async () => { throw new Error('tempo scaduto'); });
    const zitto = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let restano = 1;
    const out = await lottoRiscritto([GEL, copia(), copia()], { riscrivi, restano: () => restano-- });
    expect(riscrivi).toHaveBeenCalledTimes(1);
    expect(out).toHaveLength(3);
    zitto.mockRestore();
    const mai = vi.fn();
    await lottoRiscritto([GEL, REFERTI], { riscrivi: mai, restano: () => 10 });
    expect(mai).not.toHaveBeenCalled();
  });
  it("l'app conta le chiamate sotto il limite del server", () => {
    expect(leggi('src/hooks/useReelScript.ts')).toContain('const CHIAMATE_PER_LOTTO = 24;');
    expect(leggi('supabase/functions/generate-reel-script/index.ts')).toContain('"generate-reel-script", 25, 60');
  });
});

describe('Gli angoli partono già diversi', () => {
  const angolo = (titolo: string, azione: string, parola_cta: string): AngoloReel =>
    ({ tipo_gancio: 'domanda', titolo, idea: titolo, perche: '', gancio: titolo, errore: '', azione, parola_cta }) as AngoloReel;
  it('riempie le parole vuote e lascia i referti in uno solo', () => {
    const a = angoliSenzaRipetizioni([
      angolo('Come si muove la sonda', 'Porta i referti precedenti.', 'SONDA'),
      angolo('Perché si abbassano le luci', 'Porta i vecchi referti.', ''),
      angolo('La sonda e il gel', 'Chiedi se il gel è freddo.', ''),
    ], { visita: true });
    expect(new Set(a.map((x) => x.parola_cta)).size).toBe(3);
    expect(a.every((x) => x.parola_cta)).toBe(true);
    expect(a.filter((x) => /referti/.test(x.azione))).toHaveLength(1);
  });
  it('fuori da una visita non cambia le azioni', () => {
    const l = [angolo('Il collo rigido', 'Ruota piano la testa.', 'COLLO'), angolo('La spalla alta', 'Abbassa le spalle.', 'SPALLA')];
    angoliSenzaRipetizioni(l).forEach((x, i) => expect(x).toBe(l[i]));
  });
});
