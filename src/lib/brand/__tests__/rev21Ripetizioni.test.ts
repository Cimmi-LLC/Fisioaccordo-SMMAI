// Prova dal vivo del 16/12/2026, PR #61, 30 script: stesse spiegazioni fra un
// lotto e l'altro, la frase già detta segnalata e non riscritta, paragoni che
// non reggono, il paziente trattato come chi fa l'esame, script troppo corti.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { righeDelloScript } from '@/components/reel/semaforoReel';
import type { ReelScript } from '@/types/reel';
import { contaParole, doppioneDi, sistemaAngoli, type AngoloReel } from '../copioneReel';
import { scriptUsabile, oggettoConElenco } from '../jsonModello';
import { angoliNuovi, giaRaccontato, paragoneCorto, paragoniDi, paragoniGiaUsati, reelInArchivio, regolaReelGiaFatti, stessoParagone } from '../ripetizioniReel';
import { pazienteComeOperatore, richiestaRevisore, ritocchiLetti, schermiDelPaziente, scriptRitoccato } from '../ritocchiReel';

const salvato = (title: string, gancio: string, risposta: string, spiegazione: string, topic = "Come si svolge l'ecografia") => ({
  title, topic, created_at: '2026-12-16T10:00:00Z',
  content_text: `GANCIO (Primo piano)\n${gancio}\nA schermo: ${gancio}\n\nRISPOSTA (Mezzo busto)\n${risposta}\n\nSPIEGAZIONE (Dettaglio)\n${spiegazione}\n\nAZIONE (Mezzo busto)\nChiedi quando prenoti.\n\nCTA (Primo piano)\nScrivi GEL nei commenti.\n\nCAPTION\nUna didascalia.\n\n#salute`,
});
const archivio = reelInArchivio([
  salvato('Perché spegniamo le luci', 'Ti sei chiesto perché la stanza è al buio?', 'Le luci spente tolgono i riflessi dal monitor.', 'Sullo schermo ci sono tante sfumature di grigio. È come al cinema: con la sala accesa vedresti la metà.'),
  salvato('Il gel sulla pelle', 'Il gel ti sembra freddo?', "Serve a togliere l'aria fra la pelle e la sonda.", "Il suono passa male nell'aria e bene nel gel, quindi l'immagine arriva pulita."),
  salvato('Come si muove la sonda', 'La sonda non sta mai ferma.', 'Il medico la sposta per vedere la stessa parte da più lati.', 'Ogni passaggio aggiunge un pezzo, proprio come sfogliare le pagine di un libro.'),
  salvato('Quanto parla il medico', 'Il medico sta zitto e ti preoccupi?', 'Sta misurando e scrivendo i numeri.', 'Ogni misura si confronta con quelle di prima, e per farlo serve attenzione.'),
  salvato('Cosa mettere addosso', 'Che vestiti scelgo?', 'Due pezzi comodi, così scopri solo la parte da vedere.', 'Un vestito intero ti obbliga a toglierti tutto, una maglia si alza e basta.'),
  salvato('Il referto in mano', 'Esci con un foglio pieno di sigle?', 'Le sigle sono le misure prese durante il controllo.', 'Chi ti segue le legge insieme alla tua storia.'),
]);
const TEMA = "Come si svolge l'ecografia";

describe('i paragoni', () => {
  it('trova quello che è un paragone e lascia stare il resto', () => {
    expect(paragoniDi('Ogni passaggio aggiunge un pezzo, proprio come sfogliare le pagine di un libro.')).toEqual(['sfogliare le pagine di un libro']);
    expect(paragoniDi('Funziona come una torcia: illumina una parte per volta.')).toHaveLength(1);
    for (const t of ["Ecco come si svolge l'ecografia.", 'Ti diciamo come prepararti.', 'Non è come si dice in giro.', 'Strumenti come la sonda e il monitor.']) expect(paragoniDi(t), t).toEqual([]);
  });
  it('riconosce lo stesso anche con altre parole', () => {
    expect(stessoParagone('sfogliare le pagine di un libro', 'le pagine di un libro che leggi piano')).toBe(true);
    expect(stessoParagone('una torcia che illumina una stanza', 'un ponte fra due rive')).toBe(false);
  });
  it('dice in quale reel era', () => {
    const [x] = paragoniGiaUsati('Il medico va avanti come se sfogliasse le pagine di un libro.', archivio);
    expect(x.dove).toBe('nel reel «Come si muove la sonda» del 16/12/2026');
    expect(paragoneCorto('sfogliare le pagine di un libro, una dopo l\'altra')).toBe('sfogliare le pagine di un libro');
  });
});

describe('la stessa cosa di un reel già in Archivio', () => {
  const gia = (titolo: string, racconto: string, tema = TEMA) => giaRaccontato({ titolo, racconto }, archivio, { tema }).map((x) => x.titolo);
  it('la trova con altre parole e un altro titolo', () => {
    expect(gia('Il motivo del buio in sala', 'La stanza è al buio. Con le luci accese il monitor ha i riflessi e le sfumature di grigio sullo schermo si vedono meno.')).toEqual(['Perché spegniamo le luci']);
    expect(gia('Perché si spengono le luci in sala', 'Lo facciamo per te.')).toEqual(['Perché spegniamo le luci']);
  });
  it('un altro momento dello stesso esame va bene', () => {
    expect(gia('Puoi respirare normalmente?', 'Ogni tanto il medico ti chiede di trattenere il fiato: il polmone si ferma e il fegato scende di qualche centimetro.')).toEqual([]);
  });
  it('non confronta reel di un altro tema', () => {
    expect(gia('Il motivo del buio in sala', 'La stanza è al buio. Con le luci accese il monitor ha i riflessi e le sfumature di grigio sullo schermo si vedono meno.', 'Macchie sulla pelle in estate')).toEqual([]);
  });
  it('senza archivio non dice niente', () => {
    expect(giaRaccontato({ titolo: 'x', racconto: 'y' }, [], { tema: TEMA })).toEqual([]);
    expect(reelInArchivio(null)).toEqual([]);
    expect(regolaReelGiaFatti([], TEMA)).toBe('');
  });
  it('il prompt elenca i reel fatti e i paragoni usati', () => {
    const r = regolaReelGiaFatti(archivio, TEMA);
    expect(r).toContain('- Perché spegniamo le luci');
    expect(r).toContain('«sfogliare le pagine di un libro»');
  });
});

describe('gli angoli del lotto', () => {
  const proposti = [
    { tipo_gancio: 'domanda', titolo: 'Il buio in sala', idea: 'Le luci spente tolgono i riflessi', perche: 'Con la stanza accesa le sfumature di grigio sul monitor si vedono meno', gancio: 'Perché la stanza è al buio?', azione: 'Chiedi', parola_cta: 'LUCE' },
    { tipo_gancio: 'curiosita', titolo: 'Quando trattenere il fiato', idea: 'Il fegato scende quando respiri', perche: 'Il polmone lo spinge in basso', immagine: 'sfogliare un libro pagina per pagina', gancio: 'Ti chiede di non respirare?', azione: 'Segui la voce', parola_cta: 'FIATO' },
    { tipo_gancio: 'domanda', titolo: 'Vescica piena', idea: "L'acqua sposta l'intestino", perche: 'La vescica piena fa da finestra', immagine: 'è come una finestra pulita', gancio: 'Perché devi bere prima?', azione: 'Bevi se te lo dicono', parola_cta: 'ACQUA' },
  ];
  it('chi ripete un reel finisce in fondo, il paragone usato si toglie', () => {
    const r = angoliNuovi(proposti, 2, archivio, { tema: TEMA });
    expect(r.angoli.map((a) => a.titolo)).toEqual(['Quando trattenere il fiato', 'Vescica piena', 'Il buio in sala']);
    expect(r.angoli[0].immagine).toBe('');
    expect(r.ripetuti).toBe(0);
  });
  it("l'angolo tiene il suo paragone, senza «è come»", () => {
    expect(sistemaAngoli(angoliNuovi(proposti, 2, archivio, { tema: TEMA }).angoli, 2).map((a) => a.immagine)).toEqual([undefined, 'una finestra pulita']);
  });
  it('un paragone usato da due script del lotto è un doppione', () => {
    const uno = { gancio: 'Ti chiede di non respirare?', azione: 'Segui la voce.', cta: 'Scrivi FIATO nei commenti', tesi: 'Il fegato scende, funziona come una finestra pulita.', titolo: 'Il fiato' };
    const due = { gancio: 'Devi bere prima?', azione: 'Bevi se te lo dicono.', cta: 'Scrivi ACQUA nei commenti', tesi: 'La vescica piena sposta l\'intestino.', titolo: 'La vescica', paragone: 'una finestra pulita' };
    expect(doppioneDi(uno, [due]).join(' ')).toContain('usa lo stesso paragone di «La vescica»');
    expect(doppioneDi({ ...uno, tesi: 'Il fegato scende.' }, [due])).toEqual([]);
  });
  it('tipo: il paragone resta facoltativo', () => {
    const a: AngoloReel | undefined = sistemaAngoli([proposti[0]], 1)[0];
    expect(a?.immagine).toBeUndefined();
  });
});

describe("chi ascolta è il paziente, non chi fa l'esame", () => {
  it.each([
    'Non tieni mai lo strumento fermo nello stesso punto.',
    'Se pensi che basti premere forte la sonda, commetti un errore.',
    'Regoli i parametri prima di iniziare.',
    'Non premere troppo la sonda.',
    'Muovi sempre lentamente il trasduttore.',
  ])('trova «%s»', (f) => expect(pazienteComeOperatore(f)).toEqual([f]));
  it.each([
    'Il medico preme la sonda con decisione.',
    'Tieni presente che lo strumento è freddo.',
    'Se senti premere la sonda, è normale.',
    'Tieni il braccio vicino al corpo mentre il medico muove la sonda.',
    'Lo specialista regola i parametri per te.',
    'Non muoverti mentre il medico appoggia la sonda.',
  ])('lascia stare «%s»', (f) => expect(pazienteComeOperatore(f)).toEqual([]));
  it('il testo a schermo da operatore si toglie', () => {
    expect(schermiDelPaziente([{ nome: 'GANCIO', testo: 'x', testo_a_schermo: 'Non premere troppo la sonda' }, { nome: 'CTA', testo: 'y', testo_a_schermo: 'Scrivi GEL' }]).map((x) => x.testo_a_schermo)).toEqual(['', 'Scrivi GEL']);
  });
});

describe('il revisore', () => {
  const s = {
    sezioni: [
      { nome: 'GANCIO', testo: 'Il gel ti sembra freddo?' },
      { nome: 'RISPOSTA', testo: "Serve a togliere l'aria. Funziona come la colla che fa passare la luce." },
      { nome: 'SPIEGAZIONE', testo: "Il suono passa male nell'aria." },
      { nome: 'AZIONE', testo: 'Chiedi se puoi mangiare prima.' },
      { nome: 'CTA', testo: 'Scrivi GEL nei commenti.' },
    ],
    caption: 'Il gel ti sembra freddo?\n\nFunziona come la colla che fa passare la luce.\n\n👉 Scrivi GEL nei commenti.',
  };
  const cambio = { frase: 'Funziona come la colla che fa passare la luce', nuova: "Senza gel resterebbe un velo d'aria, e il suono tornerebbe indietro.", difetto: 'paragone che non regge' };

  it('cambia la frase nel parlato e nella didascalia, anche copiata senza il punto', () => {
    const r = scriptRitoccato(s, ritocchiLetti({ cambia: [cambio], aggiungi: null }), { parole: 0 });
    expect(r.sezioni[1].testo).toBe(`Serve a togliere l'aria. ${cambio.nuova}`);
    expect(r.caption).toContain(cambio.nuova);
    expect(r.caption).not.toContain('colla');
    expect(r.cambiate).toHaveLength(1);
  });
  it('non tocca mai la CTA né la sua riga nella didascalia', () => {
    const r = scriptRitoccato(s, ritocchiLetti({ cambia: [{ frase: 'Scrivi GEL nei commenti.', nuova: 'Scrivi SONDA nei commenti adesso.', difetto: 'x' }] }), { parole: 0 });
    expect(r.cambiate).toEqual([]);
    expect(r.caption).toBe(s.caption);
  });
  it('aggiunge le parole che mancano, a frasi intere e senza ripetere', () => {
    const aggiungi = { sezione: 'SPIEGAZIONE', testo: "Il suono passa male nell'aria. Il gel riempie ogni piega della pelle, così l'immagine arriva completa. Poi si toglie con un po' di carta in pochi secondi." };
    const r = scriptRitoccato(s, ritocchiLetti({ cambia: [], aggiungi }), { parole: 14 });
    expect(r.aggiunta).toBe("Il gel riempie ogni piega della pelle, così l'immagine arriva completa.");
    expect(contaParole(r.aggiunta)).toBeLessThanOrEqual(14);
    expect(r.sezioni[2].testo).toBe(`Il suono passa male nell'aria. ${r.aggiunta}`);
    expect(scriptRitoccato(s, ritocchiLetti({ cambia: [], aggiungi }), { parole: 0 }).aggiunta).toBe('');
  });
  it('una risposta senza senso lascia lo script com\'è', () => {
    for (const v of [null, 'ciao', [], {}, { cambia: 'no' }, { cambia: [{ frase: 'inesistente qui dentro', nuova: 'una frase nuova qualunque' }] }, { cambia: [{ frase: cambio.frase, nuova: 'Sì.' }] }]) {
      expect(scriptRitoccato(s, ritocchiLetti(v), { parole: 20 })).toMatchObject({ sezioni: s.sezioni, caption: s.caption, cambiate: [], aggiunta: '' });
    }
  });
  it('la richiesta dice quali frasi cambiare per forza e quante parole mancano', () => {
    const r = richiestaRevisore({ tema: TEMA, ...s, daCambiare: [{ frase: cambio.frase, perche: "c'è già nel reel «X»" }], mancano: 18, visita: true, paragoni: ['una torcia'] });
    for (const t of ['PER FORZA', cambio.frase, 'circa 18 parole', 'chi ascolta è il paziente', '«una torcia»']) expect(r).toContain(t);
    const pulita = richiestaRevisore({ tema: TEMA, ...s, daCambiare: [], mancano: 0, visita: false, paragoni: [] });
    for (const t of ['PER FORZA', 'mancano circa', 'chi ascolta è il paziente', 'Paragoni già usati']) expect(pulita).not.toContain(t);
  });
});

describe('uno script riparato si usa solo se è intero', () => {
  const sez = (n: string) => ({ nome: n, testo: 'una frase detta' });
  const intero = { sezioni: ['GANCIO', 'RISPOSTA', 'SPIEGAZIONE', 'AZIONE', 'CTA'].map(sez), caption_instagram: 'didascalia' };
  it('riparato e intero sì, riparato e a metà no', () => {
    expect(scriptUsabile(oggettoConElenco(JSON.stringify(intero).slice(0, -1), 'sezioni'))).toBe(true);
    expect(scriptUsabile(oggettoConElenco(JSON.stringify(intero).slice(0, 90), 'sezioni'))).toBe(false);
    expect(scriptUsabile(oggettoConElenco(`Ecco lo script:\n${JSON.stringify(intero)}`, 'sezioni'))).toBe(true);
    expect(scriptUsabile(oggettoConElenco('niente', 'sezioni'))).toBe(false);
  });
});

describe('la pagina lo dice anche dopo una modifica', () => {
  const script = (spiegazione: string, schermo = 'Il suono passa'): ReelScript => ({
    titolo_reel: 'Trattenere il fiato', durata_stimata: '', script_completo: '', caption_instagram: 'Una didascalia.', hashtag_suggeriti: [],
    sezioni: [
      { nome: 'GANCIO', testo: 'Ti chiede di non respirare?', testo_a_schermo: schermo, inquadratura: '' },
      { nome: 'RISPOSTA', testo: 'Il fegato sta sotto le costole.', inquadratura: '' },
      { nome: 'SPIEGAZIONE', testo: spiegazione, inquadratura: '' },
      { nome: 'AZIONE', testo: 'Segui la voce del medico.', inquadratura: '' },
      { nome: 'CTA', testo: 'Scrivi FIATO nei commenti.', inquadratura: '' },
    ],
    reel_fatti: archivio,
  } as unknown as ReelScript);
  const riga = (s: ReelScript, id: string, tema = TEMA) => righeDelloScript(s, null, { tema, ultimi: [], durata: 45 }).find((r) => r.id === id);
  it('il paragone già usato va in «Già detto»', () => {
    const r = riga(script('Il polmone lo spinge giù, proprio come sfogliare le pagine di un libro.'), 'gia_detto');
    expect(r?.verde).toBe(false);
    expect(r?.voci.map((v) => v.perche).join(' ')).toContain('«Come si muove la sonda» del 16/12/2026');
    expect(riga(script('Il polmone lo spinge giù di qualche centimetro.'), 'gia_detto')?.verde).toBe(true);
  });
  it('il paziente come operatore va in «Durata e forma», solo su visite ed esami', () => {
    const s = script('Il polmone lo spinge giù.', 'Non premere troppo la sonda');
    const dice = (tema: string) => riga(s, 'forma', tema)?.voci.some((v) => v.perche.includes("come se facesse lui l'esame"));
    expect(dice(TEMA)).toBe(true);
    expect(dice('Mal di schiena in ufficio')).toBe(false);
  });
});

describe('la funzione e la pagina usano i controlli nuovi', () => {
  const leggi = (f: string) => readFileSync(resolve(process.cwd(), f), 'utf8');
  it('angoli, regole, revisore e avvisi sono collegati', () => {
    const f = leggi('supabase/functions/generate-reel-script/index.ts');
    for (const t of ['leggiArchivioPerReel(supabase', 'angoliNuovi(', 'regolaReelGiaFatti(reelFatti, topic)', 'REGOLA_VERO', 'visitaEsame ? REGOLA_PAZIENTE', 'richiestaRevisore({', 'scriptRitoccato(', 'schermiDelPaziente(', 'parsed.reel_fatti']) expect(f, t).toContain(t);
    expect(leggi('src/hooks/useReelScript.ts')).toContain("paragone: a.immagine || ''");
  });
  it("l'archivio dei reel legge il tema e 40 righe, quello di confronto 12 come prima", () => {
    const f = leggi('supabase/functions/_shared/leggiArchivio.ts');
    expect(f).toContain('title, topic, content_text, created_at');
    expect(f).toContain('leggiTutto(supabase, opz, 12)');
    expect(f).toContain('primo: "reel" }, 40)');
  });
});
