// Prova dal vivo del 16/12/2026, PR #61: 12 risposte del modello su 51 «non
// lette», finite con STOP e lunghe come quelle buone.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { comeEraRotta, leggiJsonDelModello, oggettoConElenco, scriptIntero } from '../jsonModello';
import { jsonDaTesto } from '../parlato';

const script = {
  titolo_reel: 'Perché il gel è freddo',
  sezioni: [
    { nome: 'GANCIO', testo: 'Il gel ti sembra freddo?', testo_a_schermo: 'Il gel è freddo?', inquadratura: 'Primo piano' },
    { nome: 'RISPOSTA', testo: 'Serve a togliere l\'aria, che ferma il suono.', testo_a_schermo: 'Toglie l\'aria', inquadratura: 'Mezzo busto' },
    { nome: 'SPIEGAZIONE', testo: 'Tra la pelle e lo strumento resta dell\'aria, e il suono non passa.', testo_a_schermo: 'Il suono passa meglio', inquadratura: 'Dettaglio' },
    { nome: 'AZIONE', testo: 'Quando prenoti, chiedi se serve una preparazione.', testo_a_schermo: 'Chiedi come prepararti', inquadratura: 'Mezzo busto' },
    { nome: 'CTA', testo: 'Scrivi GEL nei commenti e ti spieghiamo il resto.', testo_a_schermo: 'Scrivi GEL', inquadratura: 'Primo piano' },
  ],
  caption_instagram: 'Il gel è freddo, ma serve.\n\n👉 Scrivi GEL nei commenti',
  hashtag_suggeriti: ['ecografia', 'prevenzione'],
};
const buono = JSON.stringify(script, null, 2);
const letto = (t: string) => oggettoConElenco(t, 'sezioni');

describe('una risposta rotta si legge lo stesso', () => {
  it('quella buona non cambia e non segna niente', () => {
    expect(letto(buono)).toEqual({ valore: script, riparazioni: [], oggetto: script });
  });

  const rotture: [string, string, string][] = [
    ['virgolette dentro una frase', buono.replace('Il gel ti sembra freddo?', 'Lo chiamano "gel", ma è freddo?'), 'virgolette dentro una frase'],
    ['virgolette in fondo alla frase', buono.replace('Serve a togliere l\'aria, che ferma il suono.', 'Serve a togliere quella che chiamiamo "aria"'), 'virgolette dentro una frase'],
    ['a capo vero nella didascalia', buono.replace('serve.\\n\\n👉', 'serve.\n\n👉'), 'a capo vero dentro una frase'],
    ['elenco delle sezioni non chiuso', buono.replace(/\}\s*\],\s*"caption/, '},\n  "caption'), 'parentesi ] mancante'],
    ['sezione non chiusa', buono.replace(/"Mezzo busto"\s*\},\s*\{\s*"nome": "SPIEGAZIONE"/, '"Mezzo busto",\n    { "nome": "SPIEGAZIONE"'), 'parentesi } mancante'],
    ['graffa in più dopo l\'ultima sezione', buono.replace(/\}\s*\],\s*"caption/, '}}],\n  "caption'), 'parentesi } di troppo'],
    ['graffa in più in fondo', `${buono}\n}`, 'testo in più dopo il JSON'],
    ['senza la graffa finale', buono.slice(0, buono.lastIndexOf('}')), 'parentesi } mancante in fondo'],
    ['virgola in più', buono.replace('"prevenzione"\n  ]', '"prevenzione",\n  ]'), 'virgola di troppo'],
    ['virgola dimenticata', buono.replace('"Il gel è freddo?",', '"Il gel è freddo?"'), 'virgola mancante'],
    ['barra fuori posto', buono.replace("l'aria, che", "l\\'aria, che"), 'barra \\ fuori posto'],
    ['virgolette di chiusura mancanti', buono.replace('"Toglie l\'aria",', '"Toglie l\'aria,'), 'virgolette di chiusura mancanti'],
  ];
  it.each(rotture)('%s', (_nome, testo, riparazione) => {
    expect(() => JSON.parse(testo)).toThrow();
    const l = letto(testo);
    expect(l.riparazioni).toContain(riparazione);
    expect(scriptIntero(l.oggetto)).toBe(true);
    const s = l.oggetto as typeof script;
    expect(s.sezioni.map((x) => x.nome)).toEqual(['GANCIO', 'RISPOSTA', 'SPIEGAZIONE', 'AZIONE', 'CTA']);
    expect(s.caption_instagram).toContain('👉 Scrivi GEL nei commenti');
    expect(s.hashtag_suggeriti).toEqual(['ecografia', 'prevenzione']);
    expect(s.sezioni[4].testo).toBe(script.sezioni[4].testo);
  });

  it('le virgolette dentro restano nel testo', () => {
    const s = letto(rotture[0][1]).oggetto as typeof script;
    expect(s.sezioni[0].testo).toBe('Lo chiamano "gel", ma è freddo?');
    const f = letto(rotture[1][1]).oggetto as typeof script;
    expect(f.sezioni[1].testo).toBe('Serve a togliere quella che chiamiamo "aria"');
  });

  it('le sezioni scritte per nome diventano un elenco', () => {
    const perNome = Object.fromEntries(script.sezioni.map(({ nome, ...x }) => [nome, x]));
    const l = letto(JSON.stringify({ ...script, sezioni: perNome }));
    expect((l.oggetto as typeof script).sezioni.map((x) => x.nome)).toEqual(['GANCIO', 'RISPOSTA', 'SPIEGAZIONE', 'AZIONE', 'CTA']);
    expect(scriptIntero(l.oggetto)).toBe(true);
  });

  it('una risposta troncata non passa per intera', () => {
    const l = letto(buono.slice(0, buono.indexOf('"SPIEGAZIONE"') + 40));
    expect(l.riparazioni.length).toBeGreaterThan(0);
    expect(scriptIntero(l.oggetto)).toBe(false);
    expect(scriptIntero(letto(buono.slice(0, buono.indexOf('"caption'))).oggetto)).toBe(false);
  });

  it('nei log dice perché e dove, senza tutto il testo', () => {
    const l = letto(rotture[0][1]);
    const log = comeEraRotta(l);
    expect(log.riparazioni).toEqual(['virgolette dentro una frase']);
    expect(log.punto).toContain('⟦qui⟧');
    expect(log.punto!.length).toBeLessThan(90);
    expect(comeEraRotta(letto('{"copione":"niente"}')).chiavi).toEqual(['copione']);
  });

  it('testo senza JSON, vuoto o assurdo: null, senza bloccarsi', () => {
    for (const t of ['', 'Non posso scrivere questo script.', '{', '[', '{{{{', '"', '{"sezioni":', '[[[[[[[[[[[[[[[[[[[[', '{"a" "b" "c"}', '}{', ']['])
      expect(jsonDaTesto(t)).toBeNull();
    const lungo = `{"sezioni":[${'{"nome":"GANCIO","testo":"a "b" c"},'.repeat(400)}`;
    const t0 = performance.now();
    leggiJsonDelModello(lungo);
    expect(performance.now() - t0).toBeLessThan(200);
  });
});

describe('la funzione reel usa la lettura nuova', () => {
  const f = readFileSync(resolve(__dirname, '../../../../supabase/functions/generate-reel-script/index.ts'), 'utf8');
  it('ripara, controlla che lo script sia intero e scrive nei log dov\'era rotta', () => {
    expect(f).toContain('oggettoConElenco(l.testo, "sezioni")');
    expect(f).toContain('scriptUsabile(j)');
    expect(f).toContain('comeEraRotta(');
  });
});
