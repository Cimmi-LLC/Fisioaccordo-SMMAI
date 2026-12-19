// Prova dal vivo del 17/12/2026, PR #62, 30 script: cinque risposte riparate,
// sempre per lo stesso errore (il campo «inquadratura» senza le virgolette), e
// in una il pezzo di codice è finito a schermo. In altri due script il
// revisore aveva cambiato la frase detta e non il testo a schermo.
import { describe, it, expect } from 'vitest';
import { conCodice, oggettoConElenco, scriptIntero, scriptUsabile } from '../jsonModello';
import { richiestaRevisore, ritocchiLetti, scriptRitoccato } from '../ritocchiReel';
import { schermiPieni } from '../copioneReel';

const script = {
  titolo_reel: 'Prima della visita',
  sezioni: [
    { nome: 'GANCIO', testo: 'Ti domandi quanto dura la visita?', testo_a_schermo: 'Quanto dura la visita?', inquadratura: 'Primo piano' },
    { nome: 'RISPOSTA', testo: 'Per ogni dettaglio pratico, chiedi in segreteria quando prenoti.', testo_a_schermo: 'Chiedi tutto quando prenoti', inquadratura: 'Primo piano, tono chiaro' },
    { nome: 'SPIEGAZIONE', testo: 'Il medico misura la pressione e ascolta il ritmo del cuore.', testo_a_schermo: 'Misuriamo pressione e ritmo', inquadratura: 'Dettaglio' },
    { nome: 'AZIONE', testo: 'Porta con te i referti e l\'elenco dei farmaci.', testo_a_schermo: 'Porta referti e farmaci', inquadratura: 'Mezzo busto' },
    { nome: 'CTA', testo: 'Scrivi VISITA nei commenti.', testo_a_schermo: 'Scrivi VISITA nei commenti', inquadratura: 'Primo piano' },
  ],
  caption_instagram: 'Cosa sapere prima.\n\n👉 Scrivi VISITA nei commenti',
  hashtag_suggeriti: ['visita'],
};
const buono = JSON.stringify(script, null, 2);
const CAMPO = '"inquadratura": "Primo piano, tono chiaro"';

describe('il nome di un campo senza virgolette', () => {
  const casi: [string, string][] = [
    ['senza tutte e due', buono.replace(CAMPO, CAMPO.replace('"inquadratura"', 'inquadratura'))],
    ['senza la prima', buono.replace(CAMPO, CAMPO.replace('"inquadratura"', 'inquadratura"'))],
    ['senza la seconda', buono.replace(CAMPO, CAMPO.replace('"inquadratura"', '"inquadratura'))],
    ['in tutte le sezioni', buono.split('"inquadratura"').join('inquadratura"')],
    ['tutto su una riga', JSON.stringify(script).split('"inquadratura"').join('inquadratura')],
    ['dentro la frase di prima', buono.replace('"Chiedi tutto quando prenoti",\n      "inquadratura"', '"Chiedi tutto quando prenoti, inquadratura"')],
    ['un campo che non conosciamo, scritto bene altrove', buono.split('inquadratura').join('ripresa').replace('"ripresa": "Primo piano, tono chiaro"', 'ripresa": "Primo piano, tono chiaro"')],
  ];
  it.each(casi)('%s: si legge tutto e niente codice nelle frasi', (_nome, testo) => {
    expect(() => JSON.parse(testo)).toThrow();
    const l = oggettoConElenco(testo, 'sezioni');
    expect(scriptUsabile(l)).toBe(true);
    const s = JSON.parse(JSON.stringify(l.oggetto).split('ripresa').join('inquadratura'));
    expect(s).toEqual(script);
    expect(l.riparazioni).not.toContain('virgolette dentro una frase');
  });

  it('due punti e virgolette dette davvero restano nella frase', () => {
    const l = oggettoConElenco(buono.replace('Il medico misura la pressione', 'Lo chiamano "cuore matto", una cosa: "il ritmo" che salta, e il medico misura la pressione'), 'sezioni');
    expect((l.oggetto as typeof script).sezioni[2].testo).toBe('Lo chiamano "cuore matto", una cosa: "il ritmo" che salta, e il medico misura la pressione e ascolta il ritmo del cuore.');
    expect(scriptUsabile(l)).toBe(true);
  });

  it('se un pezzo di codice resta in una frase, la risposta non si usa', () => {
    const sporco = { ...script, sezioni: script.sezioni.map((x, i) => (i === 1 ? { ...x, testo_a_schermo: 'Chiedi tutto quando prenoti",\n      inquadratura": "Primo piano' } : x)) };
    expect(scriptIntero(sporco)).toBe(false);
    expect(scriptIntero(script)).toBe(true);
    for (const t of ['Chiedi la durata della visita: te la dicono al telefono', 'Il testo: breve', 'La frase giusta: «sto bene»', 'Azione: porta i referti']) expect(conCodice(t), t).toBe(false);
  });
});

describe('il testo a schermo segue la frase cambiata', () => {
  const s = { sezioni: script.sezioni, caption: script.caption_instagram };
  const frase = 'Il medico misura la pressione e ascolta il ritmo del cuore.';
  const nuova = 'Lo specialista annota ogni sintomo che racconti durante il colloquio.';
  const cambia = (x: Record<string, unknown>) => scriptRitoccato(s, ritocchiLetti({ cambia: [{ frase, nuova, difetto: 'già detta', ...x }], aggiungi: null }), { parole: 0 }).sezioni;

  it('prende quello del revisore', () => {
    const dopo = cambia({ schermo: 'Raccontaci ogni sintomo' });
    expect(dopo[2]).toMatchObject({ testo: nuova, testo_a_schermo: 'Raccontaci ogni sintomo' });
    expect(dopo.filter((_, i) => i !== 2)).toEqual(s.sezioni.filter((_, i) => i !== 2));
  });

  it.each([[{}], [{ schermo: 'Misuriamo la pressione' }], [{ schermo: 'Una frase troppo lunga per stare sullo schermo di un telefono in verticale' }]])('senza uno che va bene si vuota e si riempie col parlato: %o', (x) => {
    const dopo = cambia(x);
    expect(dopo[2].testo_a_schermo).toBe('');
    expect(schermiPieni(dopo, script.titolo_reel)[2].testo_a_schermo).toBeTruthy();
    expect(schermiPieni(dopo, script.titolo_reel)[2].testo_a_schermo).not.toContain('pressione');
  });

  it('resta se parla ancora di quello che si dice', () => {
    const dopo = scriptRitoccato(s, ritocchiLetti({ cambia: [{ frase, nuova: 'Il cardiologo controlla la pressione e sente il ritmo del cuore.', schermo: 'Il controllo del cuore', difetto: 'x' }] }), { parole: 0 }).sezioni;
    expect(dopo[2].testo_a_schermo).toBe('Misuriamo pressione e ritmo');
  });

  it('una frase aggiunta non tocca lo schermo, e la richiesta chiede il testo nuovo', () => {
    const r = scriptRitoccato(s, ritocchiLetti({ cambia: [], aggiungi: { sezione: 'SPIEGAZIONE', testo: 'Dopo ti spiega i valori con calma e risponde alle tue domande.' } }), { parole: 20 });
    expect(r.sezioni[2].testo_a_schermo).toBe('Misuriamo pressione e ritmo');
    expect(richiestaRevisore({ tema: 'Visita', ...s, daCambiare: [], mancano: 0, visita: true, paragoni: [] })).toContain('"schermo"');
  });
});
