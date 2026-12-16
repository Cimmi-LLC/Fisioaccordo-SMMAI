// La chiusura di un reel (l'invito a scrivere una parola nei commenti).
//
// Prova dal vivo del 16/12/2026: 20 script su 25 chiudevano con la stessa
// frase («Se vuoi conoscere ogni dettaglio del percorso, scrivi X nei commenti
// e ti spieghiamo tutto»), e nessun controllo lo vedeva perché cambiava solo la
// parola. Era cresciuta lotto dopo lotto, da 0 su 5 a 5 su 5: il modello la
// copiava dall'elenco degli ultimi contenuti. Qui ci sono le chiusure da cui
// partire, a rotazione, il confronto senza la parola e la correzione di quella
// che si ripete.

import { eSezione, parolaDellaCta } from './copioneReel.ts';

const P = '{PAROLA}';

interface Chiusura { noi: string; io: string; soloVisita?: boolean }

// Promettono solo una risposta nei commenti: niente guide da mandare, sconti o
// servizi che il Brand Kit non ha.
const CHIUSURE: Chiusura[] = [
  { noi: `Hai una domanda su questo? Scrivici ${P} nei commenti e ti rispondiamo.`, io: `Hai una domanda su questo? Scrivimi ${P} nei commenti e ti rispondo.` },
  { noi: `Ti è rimasto un dubbio? Scrivi ${P} qui sotto e ti aiutiamo a chiarirlo.`, io: `Ti è rimasto un dubbio? Scrivi ${P} qui sotto e ti aiuto a chiarirlo.` },
  { noi: `Commenta con ${P} e ti diciamo da dove cominciare.`, io: `Commenta con ${P} e ti dico da dove cominciare.` },
  { noi: `C'è ancora qualcosa di utile da sapere: scrivi ${P} e te lo raccontiamo nei commenti.`, io: `C'è ancora qualcosa di utile da sapere: scrivi ${P} e te lo racconto nei commenti.` },
  { noi: `Scrivi ${P} nei commenti e ti diciamo quali domande fare quando prenoti.`, io: `Scrivi ${P} nei commenti e ti dico quali domande fare quando prenoti.`, soloVisita: true },
  { noi: `Vuoi un altro video su questo tema? Chiedicelo nei commenti con la parola ${P}.`, io: `Vuoi un altro video su questo tema? Chiedimelo nei commenti con la parola ${P}.` },
  { noi: `Per saperne di più basta una parola: scrivici ${P} qui sotto.`, io: `Per saperne di più basta una parola: scrivimi ${P} qui sotto.` },
  { noi: `Se qualcosa non ti è chiaro, commenta ${P} e ne parliamo insieme.`, io: `Se qualcosa non ti è chiaro, commenta ${P} e te lo spiego meglio.` },
  { noi: `Cosa vorresti sapere ancora? Scrivilo nei commenti dopo la parola ${P}.`, io: `Cosa vorresti sapere ancora? Scrivilo nei commenti dopo la parola ${P}.` },
  { noi: `Vuoi capire meglio come funziona? Scrivi ${P} nei commenti: ti rispondiamo con parole semplici.`, io: `Vuoi capire meglio come funziona? Scrivi ${P} nei commenti: ti rispondo con parole semplici.` },
];

const piana = (s: unknown): string => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/[’`]/g, "'").toLocaleLowerCase('it');

// Le parole che hanno tutte le chiusure («scrivi X nei commenti e ti…») non
// dicono se due frasi sono la stessa.
const DI_OGNI_CHIUSURA = /^(?:scriv[a-zA-ZÀ-ÖØ-öø-ɏ]*|comment[a-zA-ZÀ-ÖØ-öø-ɏ]*|lasci[a-zA-ZÀ-ÖØ-öø-ɏ]*|nei|qui|sotto|e|ti|parola|la|con|a)$/u;

/** La frase senza la parola da commentare: radici delle parole che la distinguono. */
function impronta(cta: unknown): Set<string> {
  const parola = piana(parolaDellaCta(cta));
  return new Set(piana(cta).split(/[^a-zA-ZÀ-ÖØ-öø-ɏ]+/u).filter((w) => w && w !== parola && !DI_OGNI_CHIUSURA.test(w)).map((w) => w.slice(0, 4)));
}

/** Due chiusure sono la stessa frase con una parola diversa? */
export function stessaChiusura(a: unknown, b: unknown): boolean {
  const A = impronta(a);
  const B = impronta(b);
  const meno = Math.min(A.size, B.size);
  if (meno === 0) return false;
  const comuni = [...A].filter((w) => B.has(w)).length;
  return meno < 3 ? comuni === meno && A.size === B.size : comuni / meno >= 0.6;
}

export interface OpzioniChiusura {
  /** Il numero dello script nel lotto: ognuno parte da una chiusura diversa. */
  variante?: number;
  /** Le chiusure già usate, dalla più recente. */
  ultime?: Array<string | null | undefined>;
  /** Le chiusure degli altri script dello stesso lotto. */
  altre?: Array<string | null | undefined>;
  /** Chi parla dice «io» («ti rispondo»). */
  io?: boolean;
  /** Il tema è una visita o un esame. */
  visita?: boolean;
}

const testi = (v?: Array<string | null | undefined>): string[] => (Array.isArray(v) ? v : []).map((x) => String(x ?? '')).filter(Boolean);

/** La chiusura da cui parte uno script: una mai usata, altrimenti quella usata da più tempo. */
export function chiusuraPer(parola: string, opz: OpzioniChiusura = {}): string {
  const ultime = testi(opz.ultime);
  const altre = testi(opz.altre);
  const quando = (c: string) => { const i = ultime.findIndex((u) => stessaChiusura(u, c)); return i < 0 ? ultime.length : i; };
  const inFila = CHIUSURE.filter((c) => opz.visita || !c.soloVisita)
    .map((c) => (opz.io ? c.io : c.noi))
    .map((frase, i) => ({ frase, i, quando: quando(frase) }))
    .sort((a, b) => b.quando - a.quando || a.i - b.i)
    .map((x) => x.frase);
  const da = Math.max(0, Math.trunc(Number(opz.variante) || 0)) % inFila.length;
  const girate = [...inFila.slice(da), ...inFila.slice(0, da)];
  return (girate.find((c) => !altre.some((a) => stessaChiusura(a, c))) || girate[0]).split(P).join(parola);
}

const frasi = (t: string): string[] => (t.match(/[^.!?\n]+[.!?…]*/gu) || []).map((f) => f.trim()).filter(Boolean);

/** Il testo con l'invito nuovo al posto di quello vecchio; quello che c'era prima (un consiglio, una cautela) resta. */
function conInvito(testo: string, parola: string, nuova: string): string {
  const ha = (f: string) => [...f.matchAll(/(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])([A-ZÀÈÉÌÒÙ]{3,})(?![a-zA-ZÀ-ÖØ-öø-ɏ])/gu)].some((m) => piana(m[1]) === piana(parola));
  const lista = frasi(testo);
  const i = lista.findIndex(ha);
  if (i < 0) return testo;
  let da = i;
  let a = i + 1;
  if (da > 0 && lista[da - 1].endsWith('?')) da--;
  while (a < lista.length && /^(?:ti|te\s+l[oae]|così|e\s+ti|ci\s+vediamo|risponder[a-zA-ZÀ-ÖØ-öø-ɏ]*|rispondiamo|rispondo)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu.test(lista[a])) a++;
  return [...lista.slice(0, da), nuova, ...lista.slice(a)].join(' ');
}

/**
 * La chiusura che ripete quella di un contenuto recente, o di un altro script
 * del lotto, diventa quella prevista per questo script (parlato e didascalia).
 * La parola da commentare non cambia. Lo stesso script se non si ripete niente.
 */
export function scriptConChiusuraNuova<T extends { nome: string; testo: string; testo_a_schermo?: string }>(
  script: { sezioni: T[]; caption: string },
  opz: OpzioniChiusura = {},
): { sezioni: T[]; caption: string; cambiata: boolean } {
  const i = script.sezioni.findIndex((x) => eSezione(x.nome, 'CTA'));
  const cta = i < 0 ? '' : String(script.sezioni[i].testo || '');
  const parola = cta.match(/(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])([A-ZÀÈÉÌÒÙ]{3,})(?![a-zA-ZÀ-ÖØ-öø-ɏ])/u) ? parolaDellaCta(cta) : '';
  const uguale = { ...script, cambiata: false };
  if (!parola) return uguale;
  const altre = testi(opz.altre);
  const nuova = chiusuraPer(parola, opz);
  const nelLotto = altre.some((a) => stessaChiusura(a, cta));
  // Quella prevista va bene anche se è già uscita tempo fa: il giro è finito.
  if (!nelLotto && (stessaChiusura(nuova, cta) || !testi(opz.ultime).some((u) => stessaChiusura(u, cta)))) return uguale;
  const testo = conInvito(cta, parola, nuova);
  if (testo === cta) return uguale;
  return {
    sezioni: script.sezioni.map((x, k) => (k === i ? { ...x, testo } : x)),
    caption: String(script.caption || '').split('\n').map((riga) => {
      const davanti = riga.match(/^[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}«"“]*/u)?.[0] || '';
      return `${davanti}${conInvito(riga.slice(davanti.length), parola, nuova)}`;
    }).join('\n'),
    cambiata: true,
  };
}
