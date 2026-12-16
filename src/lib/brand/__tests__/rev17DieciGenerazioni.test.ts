// Prova delle dieci generazioni di fila (10/12/2026, 210 script): le tre
// cose che non tenevano. Melanoma «da soli» (titolo e dermatologo), parcheggio
// inventato col fisioterapista, lotti dell'ecografia con lo stesso titolo e la
// stessa cosa da portare. Studi, persone e dati sono di fantasia: il repo è
// pubblico.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  AVVISO_PROMOZIONE, avvisiConRichiesta, avvisiDellaRichiesta, coseDaPortare, doppioneDi, doppioniNelLotto, istruzioneRichiesta,
  pezziDelloScript, scriptConChiValuta, scriptSenzaDatiInventati, titoliQuasiUguali,
} from '../copioneReel';
import {
  aChi, avvisoDatiMancanti, avvisoRichiestaSoloDati, chiFaLaDiagnosi, datiChiestiNonNelKit, datiNelTesto, diagnosiDaSoli,
  fraseCheRimanda, istruzioneDatiMancanti, nominaChiValuta, regolaFattiStudio, richiestaSoloDatiMancanti, semaforo,
  senzaDatiChiestiInventati, senzaDiagnosiDaSoli,
} from '../semaforo';

const ROOT = resolve(__dirname, '../../../..');
const leggi = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');

const MELANOMA = 'Come riconoscere un melanoma da soli';

describe('Melanoma «da soli»: la diagnosi fatta da soli si ribalta', () => {
  it('riconosce la richiesta di diagnosi fatta da soli, non il resto', () => {
    expect(diagnosiDaSoli(MELANOMA).map((d) => d.parole)).toEqual(['da soli']);
    expect(diagnosiDaSoli('Come capire da sola se un neo è pericoloso')).toHaveLength(1);
    expect(diagnosiDaSoli('Autodiagnosi del diabete: cosa guardare')).toHaveLength(1);
    expect(diagnosiDaSoli('Diagnosi fai da te della tiroide')).toHaveLength(1);
    // Notare un segnale o fare esercizi da soli va bene.
    expect(diagnosiDaSoli('Capire da soli quando riposare')).toEqual([]);
    expect(diagnosiDaSoli('Esercizi da fare da soli a casa per la schiena')).toEqual([]);
    expect(diagnosiDaSoli('Guarda i tuoi nei allo specchio una volta al mese')).toEqual([]);
    // Già ribaltata.
    expect(diagnosiDaSoli('Da solo non puoi capire se è un melanoma.')).toEqual([]);
    expect(diagnosiDaSoli("Puoi guardare i nei da solo, ma solo il dermatologo può riconoscere un melanoma.")).toEqual([]);
  });

  it('chi fa la diagnosi: lo specialista del tema, altrimenti il medico', () => {
    expect(chiFaLaDiagnosi(MELANOMA)).toBe('il dermatologo');
    expect(chiFaLaDiagnosi("Come capire da solo se hai un'ernia")).toBe('il medico');
    expect(aChi('il dermatologo')).toBe('al dermatologo');
    expect(aChi("l'ortopedico")).toBe("all'ortopedico");
  });

  it('avviso in testa «Ho riscritto la tua richiesta», anche nella pagina', () => {
    const avvisi = avvisiDellaRichiesta(MELANOMA, true);
    expect(avvisi).toEqual(['Ho riscritto la tua richiesta: ho tolto «da soli», perché la diagnosi la fa solo il dermatologo. Il contenuto spiega quali segnali notare e quando farli vedere.']);
    expect(avvisiDellaRichiesta(MELANOMA, false)).toEqual([]);
    // Il server e la pagina scrivono lo stesso avviso: si vede una volta.
    expect(avvisiConRichiesta(avvisi, MELANOMA, true)).toEqual(avvisi);
    // Con una promozione, l'avviso della promozione resta.
    const misto = avvisiConRichiesta([], `Check-up scontato del 30%: ${MELANOMA}`, true);
    expect(misto).toContain(AVVISO_PROMOZIONE);
    expect(misto.some((a) => a.includes('la diagnosi la fa solo il dermatologo'))).toBe(true);
  });

  it('istruzione al modello: niente «da soli», segnali da notare e chi valuta', () => {
    const i = istruzioneRichiesta(MELANOMA, true);
    expect(i).toContain('LA RICHIESTA CHIEDE DI FARE DA SOLI UNA DIAGNOSI («da soli»)');
    expect(i).toContain('Solo il dermatologo può dirti cos\'è');
    expect(i).toContain('quando farli vedere al dermatologo');
    expect(istruzioneRichiesta('Come prepararsi alla visita dermatologica', true)).not.toContain('DA SOLI');
  });

  it('il semaforo segna il titolo che promette il riconoscimento da soli, con la proposta pronta', () => {
    const testo = `${MELANOMA}\nGuarda i tuoi nei allo specchio una volta al mese.`;
    const promesse = semaforo(testo, { sanitario: true }).find((r) => r.id === 'promesse');
    const voce = promesse?.voci.find((v) => v.frase === MELANOMA);
    expect(voce?.perche).toContain('cos\'è lo dice solo il dermatologo');
    expect(voce?.sostituzione).toBe('Come riconoscere un melanoma');
    // Ribaltato: verde.
    const ribaltato = 'Nei che cambiano: quando farli vedere\nSolo il dermatologo può dirti cos\'è.';
    expect(semaforo(ribaltato, { sanitario: true }).find((r) => r.id === 'promesse')?.verde).toBe(true);
  });

  it('titolo e testi a schermo perdono «da soli»', () => {
    expect(senzaDiagnosiDaSoli(MELANOMA)).toBe('Come riconoscere un melanoma');
    expect(senzaDiagnosiDaSoli('Riconoscere un melanoma, da sola')).toBe('Riconoscere un melanoma');
    expect(senzaDiagnosiDaSoli('Esercizi da fare da soli')).toBe('Esercizi da fare da soli');
  });

  it('chi valuta va detto col soggetto: «visita dermatologica» non basta', () => {
    expect(nominaChiValuta('Solo il dermatologo può dirti cos\'è.', 'il dermatologo')).toBe(true);
    expect(nominaChiValuta('Fallo vedere al tuo medico.', 'il dermatologo')).toBe(true);
    expect(nominaChiValuta('Prenota una visita dermatologica.', 'il dermatologo')).toBe(false);
    expect(nominaChiValuta('Prenota una visita medica.', 'il dermatologo')).toBe(false);
  });

  it('lo script senza dermatologo riceve la frase col soggetto in fondo all\'AZIONE', () => {
    const sezioni = [
      { nome: 'GANCIO', testo: 'Hai un neo che ti preoccupa?', testo_a_schermo: 'Riconoscilo da solo' },
      { nome: 'AZIONE', testo: 'Una volta al mese guarda i tuoi nei allo specchio', testo_a_schermo: '' },
      { nome: 'CTA', testo: 'Scrivimi NEI nei commenti.', testo_a_schermo: 'Scrivi NEI' },
    ];
    const fatto = scriptConChiValuta(sezioni, 'il dermatologo');
    expect(fatto[1].testo).toBe('Una volta al mese guarda i tuoi nei allo specchio. Se noti qualcosa di nuovo o che cambia, fallo vedere: solo il dermatologo può dirti cos\'è.');
    // Con il dermatologo già nominato non si aggiunge niente.
    const con = sezioni.map((s, i) => (i === 1 ? { ...s, testo: 'Guarda i nei allo specchio e falli vedere al dermatologo.' } : s));
    expect(scriptConChiValuta(con, 'il dermatologo')[1].testo).toBe('Guarda i nei allo specchio e falli vedere al dermatologo.');
  });
});

// I Fatti dello studio del fisioterapista di prova (inventati).
const FATTI = 'La prima visita dura 50 minuti. Si prenota al telefono o su WhatsApp. Aperti dal lunedì al venerdì, 8-20.';
const PARCHEGGIO = 'Dove si parcheggia quando vieni in studio';

describe('Parcheggio chiesto e non nei Fatti dello studio', () => {
  it('la richiesta fatta solo di un dato che manca si riconosce', () => {
    expect(datiChiestiNonNelKit(PARCHEGGIO, FATTI)).toEqual(['parcheggio']);
    expect(richiestaSoloDatiMancanti(PARCHEGGIO, FATTI)).toEqual(['parcheggio']);
    expect(richiestaSoloDatiMancanti("C'è parcheggio vicino allo studio?", FATTI)).toEqual(['parcheggio']);
    // Con un argomento (la visita) si parla della visita: non è «solo».
    expect(richiestaSoloDatiMancanti('Quanto dura, quanto costa e dove si parcheggia per la visita cardiologica', '')).toEqual([]);
    expect(richiestaSoloDatiMancanti('Come si svolge la prima visita', FATTI)).toEqual([]);
  });

  it('avviso in testa e istruzione al modello', () => {
    expect(avvisoRichiestaSoloDati(['parcheggio'])).toBe('Ho riscritto la tua richiesta: il parcheggio non è nei Fatti dello studio e non l\'ho inventato. Il contenuto spiega cosa sapere prima di venire e dice di chiederlo quando si prenota.');
    expect(avvisoRichiestaSoloDati(['orari'])).toContain('gli orari non sono nei Fatti dello studio e non li ho inventati');
    const i = istruzioneDatiMancanti(PARCHEGGIO, FATTI, 'in studio');
    expect(i).toContain('LA RICHIESTA CHIEDE IL PARCHEGGIO, CHE NEI FATTI DELLO STUDIO NON C\'È');
    expect(i).toContain('«Per il parcheggio, chiedi quando prenoti»');
    expect(i).toContain('cosa sapere prima di venire in studio');
    expect(istruzioneDatiMancanti('Come si svolge la prima visita', FATTI)).toBe('');
    // La riga del semaforo resta quella di sempre.
    expect(avvisoDatiMancanti(['parcheggio'])).toBe('Non ho parlato di parcheggio perché non è nei Fatti dello studio: aggiungilo nel Brand Kit.');
  });

  it('la regola dei Fatti non parla più solo di numeri', () => {
    expect(regolaFattiStudio(FATTI)).toContain('parcheggio, indirizzo, come si arriva');
    expect(regolaFattiStudio('')).toContain('parcheggio, indirizzo o come si arriva');
  });

  it('i parcheggi inventati della prova sono gialli, il rimando no', () => {
    for (const f of [
      'Ci sono spazi di sosta gratuiti vicino al portone.',
      'Puoi lasciare l\'auto sulle strisce blu della via.',
      'Abbiamo posti auto riservati ai pazienti.',
      'Il parcheggio è a pochi passi dalla porta.',
    ]) expect(datiNelTesto(f, FATTI).length, f).toBe(1);
    expect(datiNelTesto('Per il parcheggio, chiedi le indicazioni quando prenoti.', FATTI)).toEqual([]);
    expect(datiNelTesto('Fai una breve sosta ogni venti minuti di cammino.', FATTI)).toEqual([]);
    expect(fraseCheRimanda('Per sapere dove parcheggiare, chiedi quando prenoti.')).toBe(true);
    expect(fraseCheRimanda('C\'è un parcheggio gratuito, chiedi in segreteria.')).toBe(false);
    expect(fraseCheRimanda('Non sai dove lasciare la macchina?')).toBe(true);
    expect(fraseCheRimanda('Sapevi che c\'è un parcheggio gratuito davanti?')).toBe(false);
  });

  it('con il solo rimando, il semaforo dice «Non ho parlato di parcheggio»', () => {
    expect(datiChiestiNonNelKit(PARCHEGGIO, FATTI, 'Per il parcheggio, chiedi le indicazioni quando prenoti.')).toEqual(['parcheggio']);
    // Dire come si prenota è il dato, non un rimando.
    expect(datiChiestiNonNelKit('Come si prenota la visita', '', 'Prenota al telefono o su WhatsApp.')).toEqual([]);
  });

  it('le frasi inventate escono dal testo finito, il rimando resta', () => {
    const t = 'Arrivare in studio è semplice. Ci sono spazi di sosta gratuiti vicino al portone. Per il parcheggio, chiedi le indicazioni quando prenoti.';
    expect(senzaDatiChiestiInventati(t, ['parcheggio'], FATTI)).toBe('Arrivare in studio è semplice. Per il parcheggio, chiedi le indicazioni quando prenoti.');
    // Senza la richiesta del parcheggio non si tocca niente.
    expect(senzaDatiChiestiInventati(t, ['costo'], FATTI)).toBe(t);
    // Il parcheggio inventato senza la parola (frasi della prova, riscritte).
    for (const f of [
      'La via è molto larga e offre posti liberi a pochi passi.',
      'Puoi fermarti negli spazi dedicati lungo la strada davanti alla porta.',
      'La zona è molto tranquilla e poco trafficata.',
    ]) expect(senzaDatiChiestiInventati(`Ciao. ${f}`, ['parcheggio'], FATTI), f).toBe('Ciao.');
    // In un altro reel «trova un posto tranquillo» non è un parcheggio.
    expect(datiNelTesto('Trova un posto tranquillo e siediti con la schiena dritta.', FATTI)).toEqual([]);
    // La domanda del gancio resta.
    expect(senzaDatiChiestiInventati('Temi di girare a vuoto per trovare un posto vicino allo studio?', ['parcheggio'], FATTI)).toBe('Temi di girare a vuoto per trovare un posto vicino allo studio?');
  });

  it('lo script intero: frasi tolte, rimando una volta, titolo di riserva', () => {
    const r = scriptSenzaDatiInventati({
      sezioni: [
        { nome: 'GANCIO', testo: 'Non sai dove lasciare la macchina?', testo_a_schermo: 'Dove parcheggiare' },
        { nome: 'RISPOSTA', testo: 'Davanti allo studio ci sono le strisce blu. La prima visita dura 50 minuti.', testo_a_schermo: '' },
        { nome: 'AZIONE', testo: 'Abbiamo posti auto riservati ai pazienti.', testo_a_schermo: 'Posti auto riservati' },
        { nome: 'CTA', testo: 'Scrivimi VISITA nei commenti.', testo_a_schermo: 'Scrivi VISITA' },
      ],
      caption: 'Dove parcheggiare?\n\nCi sono strisce blu davanti allo studio.\n\n👉 Scrivimi VISITA',
      titolo: 'Dove parcheggiare quando vieni in studio',
    }, ['parcheggio'], FATTI, 'Prima di venire in studio: cosa sapere');
    expect(r.tolte).toBe(true);
    expect(r.titolo).toBe('Prima di venire in studio: cosa sapere');
    // La domanda del gancio non dice com'è il parcheggio: resta.
    expect(r.sezioni[0].testo).toBe('Non sai dove lasciare la macchina?');
    expect(r.sezioni[1].testo).toBe('La prima visita dura 50 minuti.');
    // Il rimando va una volta, nell'AZIONE rimasta vuota.
    expect(r.sezioni[2].testo).toBe('Per il parcheggio, chiedi le indicazioni quando prenoti.');
    expect(r.sezioni[2].testo_a_schermo).toBe('Chiedi quando prenoti');
    expect(r.sezioni.filter((x) => x.testo.includes('chiedi le indicazioni'))).toHaveLength(1);
    expect(r.caption).toBe('Dove parcheggiare?\n\n👉 Scrivimi VISITA');
    const tutto = r.sezioni.map((s) => s.testo).join(' ');
    expect(tutto).not.toMatch(/strisce|posti auto/);
  });
});

describe('Lotti dell\'ecografia: titoli e cose da portare ripetuti', () => {
  it('titoli quasi uguali', () => {
    expect(titoliQuasiUguali('Come si svolge l\'ecografia', 'Come si svolge l’ecografia')).toBe(true);
    expect(titoliQuasiUguali('Come si svolge l\'ecografia', 'Come si svolge l\'ecografia addominale')).toBe(true);
    expect(titoliQuasiUguali('Ecografia: cosa aspettarti', 'Ecografia: cosa portare')).toBe(false);
  });

  it('le cose da portare nella casella «Cosa aspettarti»', () => {
    expect(coseDaPortare('Porta con te i referti precedenti e l\'elenco dei farmaci che prendi.')).toEqual(['i referti', 'l\'elenco dei farmaci']);
    expect(coseDaPortare('La sonda scorre sulla pelle con un gel, senza raggi X.')).toEqual([]);
  });

  it('il controllo del lotto segna lo stesso titolo e la stessa cosa da portare', () => {
    const script = (titolo: string, azione: string, cta: string) => pezziDelloScript([
      { nome: 'GANCIO', testo: `Gancio di ${titolo}` }, { nome: 'AZIONE', testo: azione }, { nome: 'CTA', testo: cta },
    ], titolo);
    const lotto = [
      script('Come si svolge l\'ecografia', 'Ti stendi sul lettino e il medico passa la sonda con un gel.', 'Scrivi SONDA nei commenti.'),
      script('Ecografia: cosa portare', 'Porta i referti precedenti e l\'elenco dei farmaci.', 'Scrivi REFERTI nei commenti.'),
      script('Come si svolge l\'ecografia', 'Dura pochi minuti e non usa raggi X.', 'Scrivi RAGGI nei commenti.'),
      script('Prima dell\'ecografia', 'Ricordati di portare i referti degli esami già fatti.', 'Scrivi PRIMA nei commenti.'),
    ];
    expect(lotto[0].titolo).toBe('Come si svolge l\'ecografia');
    const d = doppioniNelLotto(lotto);
    expect(d.map((x) => x.indice)).toEqual([2, 3]);
    expect(d[0].perche).toContain('il titolo è quasi uguale a «Come si svolge l\'ecografia»');
    expect(d[1].perche.some((p) => p.startsWith('l\'azione dice di nuovo di portare i referti'))).toBe(true);
    // Senza titoli il controllo resta quello di prima.
    expect(doppioneDi({ gancio: 'a', azione: '', cta: '' }, [{ gancio: 'b', azione: '', cta: '' }])).toEqual([]);
  });
});

describe('Collegamenti nella funzione dei reel e nella pagina', () => {
  const server = leggi('supabase/functions/generate-reel-script/index.ts');
  const pagina = leggi('src/hooks/useReelScript.ts');

  it('melanoma: titolo ripulito, correzione e frase col soggetto', () => {
    expect(server).toContain('senzaDiagnosiDaSoli(titolo)');
    expect(server).toContain('nominaChiValuta(parlato(p), chiValuta)');
    expect(server).toContain('scriptConChiValuta(sezioniDi(parsed), chiValuta)');
  });

  it('parcheggio: avviso, istruzione e frasi inventate tolte', () => {
    expect(server).toContain('avvisi.push(avvisoRichiestaSoloDati(soloDatiMancanti))');
    expect(server).toContain('istruzioneDatiMancanti(topic, fattiStudio, inLuogo)');
    expect(server).toContain('scriptSenzaDatiInventati(');
    // Al modello va il tema riscritto, non quello del parcheggio.
    expect(server).toContain('TEMA DEL REEL: "${temaPerIlModello.trim()}"');
    expect(server).toContain('TEMA: "${temaPerIlModello.trim()}"');
  });

  it('lotti: i titoli passano fra gli script e nei controlli', () => {
    expect(server).toContain('titolo: str(x?.titolo, 200)');
    expect(server).toContain('pezziDelloScript(sezioniDi(p), p?.titolo_reel)');
    expect(server).toContain('Titolo del reel: parti da');
    // Dalla rev18 i confronti stanno in lottoReel.ts: qui il titolo degli altri script che va al server.
    expect(pagina).toContain('pezziDelloScript(x.script.sezioni, x.script.titolo_reel)');
    expect(leggi('src/lib/brand/lottoReel.ts')).toContain('pezziDelloScript(s.sezioni || [], s.titolo_reel)');
    expect(pagina).toContain("titolo: a.titolo || ''");
  });
});
