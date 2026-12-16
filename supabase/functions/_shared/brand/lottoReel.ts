// Gli script di un lotto non si ripetono: quello che si sistema senza il modello.
// File PURO, specchiato in supabase/functions/_shared/brand/lottoReel.ts
// (vedi mirrorSync.test): importa solo copioneReel.ts e chiusuraReel.ts.
//
// Prova degli 80 script (16/12/2026): in 5 lotti su 10 restavano due script
// con la stessa parola da commentare («ECO», «SONDA») o con «porta i referti»
// due volte. Il controllo li vedeva, ma la riscrittura si faceva una volta
// sola, tutte insieme (due riscritture potevano ripetersi fra loro), e una
// versione migliore ma non perfetta si buttava. Ora:
// - gli angoli partono già con una parola e una cosa da portare diverse;
// - una riscrittura si tiene se ripete meno cose di prima, e quello che chiede
//   il modello (gancio, gesto, tesi in contrasto) ha un secondo giro;
// - parola da commentare e cosa da portare, se sono ancora doppie, si
//   sistemano qui, senza chiedere niente a nessuno.

import {
  contaParole, contraddizioniCon, coseDaPortare, ctaSulCampoAltrui, daRiscrivereNelLotto, doppioneDi, doppioniNelLotto, eSezione, parolaDellaCta, pezziDelloScript, tempiDaParole,
  type AngoloReel, type PezziScript,
} from './copioneReel.ts';
import { scriptConChiusuraNuova, stessaChiusura } from './chiusuraReel.ts';

interface SezioneDelLotto { nome: string; testo: string; testo_a_schermo?: string; timing?: string; etichetta?: string }
interface ScriptDelLotto {
  titolo_reel?: string;
  sezioni?: SezioneDelLotto[];
  caption_instagram?: string;
  script_completo?: string;
  durata_stimata?: string;
  da_rivedere?: string[];
}

const piana = (s: unknown): string => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it');
const frasi = (s: unknown): string[] => (String(s ?? '').match(/[^.!?\n]+[.!?]*/gu) || []).map((f) => f.trim()).filter(Boolean);
const pezziDi = (s: ScriptDelLotto): PezziScript => pezziDelloScript(s.sezioni || [], s.titolo_reel);
const parlatoDi = (s: ScriptDelLotto): string => (s.sezioni || []).map((x) => String(x?.testo || '')).join(' ');

// ── Tenere la riscrittura migliore ──

/** Quante cose uno script ripete o smentisce degli altri del lotto. */
export function quantoSiRipete(s: ScriptDelLotto, altri: ScriptDelLotto[]): { doppioni: number; contraddizioni: number } {
  return {
    doppioni: doppioneDi(pezziDi(s), altri.map(pezziDi)).length,
    contraddizioni: contraddizioniCon(parlatoDi(s), altri.map((a) => ({ testo: parlatoDi(a) }))).length,
  };
}

/** La riscrittura si tiene se ripete meno cose della versione di prima e non smentisce di più gli altri. */
export function riscritturaMigliore(nuovo: ScriptDelLotto, prima: ScriptDelLotto, altri: ScriptDelLotto[]): boolean {
  if (!Array.isArray(nuovo?.sezioni) || nuovo.sezioni.length === 0) return false;
  const n = quantoSiRipete(nuovo, altri);
  const p = quantoSiRipete(prima, altri);
  return n.contraddizioni <= p.contraddizioni && n.doppioni + n.contraddizioni < p.doppioni + p.contraddizioni;
}

/** Il motivo si sistema senza il modello: titolo, parola da commentare, cosa da portare. */
export function siSistemaDaSolo(perche: string): boolean {
  return /^il titolo è quasi uguale|^l'azione dice di nuovo di portare|^la chiusura è la stessa.*\(parola [^)]+\)$/u.test(String(perche || ''));
}

/**
 * Il lotto con i doppioni riscritti dal modello, in due giri: nel secondo solo
 * quello che non si sistema da solo (gancio, gesto, tesi in contrasto).
 * `riscrivi` chiede la versione nuova di uno script, sapendo cosa dicono gli
 * altri; `restano` dice quante chiamate si possono ancora fare. Ogni versione
 * nuova si confronta col lotto com'è quando arriva: due riscritture partite
 * insieme potevano ripetersi fra loro.
 */
export async function lottoRiscritto<T extends ScriptDelLotto>(
  lotto: T[],
  opz: { riscrivi: (indice: number, altri: { script: T; indice: number }[], perche: string[]) => Promise<T>; restano: () => number; suInizio?: () => void },
): Promise<T[]> {
  const out = [...lotto];
  const altriDi = (i: number) => out.map((script, indice) => ({ script, indice })).filter((x) => x.indice !== i);
  for (let giro = 1; giro <= 2; giro++) {
    const daRifare = daRiscrivereNelLotto(out.map(pezziDi), out.map(parlatoDi))
      .filter((d) => giro === 1 || d.perche.some((p) => !siSistemaDaSolo(p)))
      .slice(0, Math.max(0, opz.restano()));
    if (daRifare.length === 0) break;
    opz.suInizio?.();
    await Promise.all(daRifare.map(async ({ indice, perche }) => {
      try {
        const nuovo = await opz.riscrivi(indice, altriDi(indice), perche);
        if (riscritturaMigliore(nuovo, out[indice], altriDi(indice).map((x) => x.script))) out[indice] = nuovo;
      } catch (e) {
        console.warn('[reel] riscrittura nel lotto non riuscita:', e);
      }
    }));
  }
  return out;
}

// ── La parola da commentare ──

// Un nome con l'articolo davanti («la sonda», «il gel», «le luci»): è il tema
// dello script. Fuori gli aggettivi («una tradizionale lastra»), le parole che
// non dicono niente e quelle di un sintomo o di una malattia: scriverle nei
// commenti dice a tutti cosa ha chi scrive.
const NOME_CON_ARTICOLO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:(?:il|lo|la|i|gli|le|un|uno|una|del|dello|della|dei|degli|delle|al|allo|alla|ai|agli|alle|sul|sullo|sulla|sui|sugli|sulle|nel|nello|nella|nei|negli|nelle)\s+|(?:l|un|dell|all|sull|nell)['’]\s*)([a-zA-ZÀ-ÖØ-öø-ɏ]{3,10})(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu;
const PARE_AGGETTIVO = /(?:al|il|iv|os|ic|bil|ent|ant|ogic)[oaei]$|mente$|(?:are|ere|ire|ando|endo)$/u;
const CHI_LAVORA = /(?:ist|olog|iatr|medic|dottor|infermier|tecnic|terapeut|collegh)[a-zA-ZÀ-ÖØ-öø-ɏ]{0,4}$/u;
const NON_DICE_IL_TEMA = new Set([
  'prima', 'prime', 'primo', 'primi', 'seconda', 'secondo', 'ultima', 'ultimo', 'ultimi', 'ultime', 'cosa', 'cose', 'motivo', 'motivi', 'modo', 'parte', 'parti',
  'volta', 'volte', 'tempo', 'stesso', 'stessa', 'stessi', 'stesse', 'vero', 'vera', 'giusto', 'giusta', 'tuo', 'tua', 'tuoi', 'tue', 'nostro', 'nostra', 'nostri',
  'nostre', 'mio', 'mia', 'altro', 'altra', 'altri', 'altre', 'errore', 'errori', 'momento', 'momenti', 'passaggio', 'passaggi', 'dettaglio', 'due', 'tre', 'quattro',
  'cinque', 'persone', 'persona', 'gente', 'centro', 'studio', 'palestra', 'tutto', 'tutti', 'tutte', 'solo', 'sola', 'singolo', 'singola', 'proprio', 'bene', 'male',
  'quale', 'quali', 'piu', 'cui', 'uso', 'fine', 'caso', 'casi', 'specialista', 'paziente', 'pazienti', 'dottore', 'segreti', 'segreto', 'verita', 'nuovo', 'nuova',
  'grande', 'piccolo', 'piccola', 'vecchi', 'vecchie', 'buona', 'buono', 'mani', 'qualita', 'svolge', 'posto',
]);
const DI_UNA_MALATTIA = /dolor|tumor|cancr|melanom|malatti|sintom|carcinom|infiamm|ansia|panic|depress|infezion|obes|incontinen|ernia|artros/u;
const PAROLE_PER_UNA_VISITA = ['VISITA', 'ESAME', 'CONTROLLO', 'DOMANDE', 'PREPARAZIONE', 'DETTAGLI', 'AGENDA', 'INFO', 'CONSIGLI', 'GUIDA'];
const PAROLE_PER_TUTTI = ['CONSIGLI', 'DOMANDE', 'GUIDA', 'DETTAGLI', 'INFO', 'SPIEGAMI', 'PERCORSO', 'ABITUDINI', 'PROVA', 'RISPOSTE'];

/** Una parola da commentare che nessuno script del lotto usa: dal titolo e dal gancio, altrimenti da un elenco che va sempre bene. */
export function parolaLibera(testi: unknown[], usate: Iterable<string>, opz: { visita?: boolean; elenco?: boolean } = {}): string {
  const prese = [...usate].map((w) => piana(w).toLocaleUpperCase('it')).filter(Boolean);
  // «ECO», «ECOGRAFO» ed «ECOGRAFIA» nello stesso lotto si confondono.
  const presa = (w: string) => prese.some((p) => p.startsWith(w) || w.startsWith(p) || (p.length >= 5 && p.slice(0, 5) === w.slice(0, 5)));
  for (const t of testi) {
    for (const m of piana(t).matchAll(NOME_CON_ARTICOLO)) {
      const w = m[1];
      if (NON_DICE_IL_TEMA.has(w) || PARE_AGGETTIVO.test(w) || CHI_LAVORA.test(w) || DI_UNA_MALATTIA.test(w) || ctaSulCampoAltrui(w)) continue;
      const su = w.toLocaleUpperCase('it');
      if (!presa(su)) return su;
    }
  }
  if (opz.elenco === false) return '';
  return (opz.visita ? PAROLE_PER_UNA_VISITA : PAROLE_PER_TUTTI).find((w) => !presa(w)) || '';
}

/** Cambia la parola scritta in MAIUSCOLO («scrivici ECO nei commenti»), dovunque compare nel testo. */
function cambiaParola(testo: string, vecchia: string, nuova: string): string {
  return String(testo || '').replace(/(^|[^a-zA-ZÀ-ÖØ-öø-ɏ])([A-ZÀÈÉÌÒÙ]{3,})(?![a-zA-ZÀ-ÖØ-öø-ɏ])/gu, (m, prima: string, w: string) =>
    (piana(w) === piana(vecchia) ? `${prima}${nuova}` : m));
}

// ── La cosa da portare ──

// Solo per una visita o un esame: frasi vere dovunque, senza niente che il
// Kit debba dire.
const COSE_DA_SAPERE: { testo: string; schermo: string; parla: RegExp }[] = [
  { testo: 'Quando prenoti, chiedi se ti serve una preparazione particolare.', schermo: 'Chiedi come prepararti', parla: /preparazion|prepararti/iu },
  { testo: 'Scrivi prima le domande che vuoi fare, così in visita non ne dimentichi nessuna.', schermo: 'Scrivi le tue domande', parla: /domand/iu },
  { testo: 'Arriva con qualche minuto di anticipo, così inizi con calma.', schermo: 'Arriva con calma', parla: /anticipo|puntual|con\s+calma/iu },
  { testo: 'Se durante la visita qualcosa non ti è chiaro, chiedilo subito a chi ti visita.', schermo: 'Chiedi se hai dubbi', parla: /dubbi|curiosit|non\s+ti\s+è\s+chiar/iu },
  { testo: 'Indossa abiti comodi, facili da togliere o da spostare.', schermo: 'Scegli abiti comodi', parla: /abit[oi](?![a-zA-ZÀ-ÖØ-öø-ɏ])|vestit|abbigliament/iu },
];
// «…indossa abiti comodi e porta con te tutti i referti precedenti»: si tiene
// la prima parte.
const DICE_DI_PORTARE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:port[aio]|portar[a-zA-ZÀ-ÖØ-öø-ɏ]*|raccogli|consegna|prepara)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
const CODA_DA_PORTARE = /\s*,?\s+(?:e|poi|e\s+poi)\s+(?:port|raccogli|prepar|tieni|ricordat)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s[^.!?]*[.!?]*$/iu;

/** Lo script parla proprio di questa cosa (nel titolo, nel gancio o nella tesi), non solo nella casella AZIONE. */
function neParla(p: PezziScript, cosa: string): boolean {
  const t = frasi([p.titolo, p.gancio, p.tesi].filter(Boolean).join('. ')).map((f) => `Porta ${f}`).join(' ');
  return coseDaPortare(t).includes(cosa);
}

/** L'AZIONE senza le cose da portare che un altro script dice già; `cambi` sono le frasi toccate. */
function azioneSenzaPortare(azione: string, cose: string[]): { testo: string; cambi: { da: string; a: string }[] } {
  const cambi: { da: string; a: string }[] = [];
  const tenute: string[] = [];
  for (const f of frasi(azione)) {
    if (f.endsWith('?') || !coseDaPortare(f).some((c) => cose.includes(c))) { tenute.push(f); continue; }
    const corta = f.replace(CODA_DA_PORTARE, '');
    const a = corta !== f && contaParole(corta) >= 3 && coseDaPortare(corta).length === 0 ? `${corta.replace(/[\s,;:]+$/u, '')}.` : '';
    cambi.push({ da: f, a });
    if (a) tenute.push(a);
  }
  return { testo: tenute.join(' '), cambi };
}

// ── Il lotto finito ──

/** Lo script con le sezioni nuove: tempi, durata e parlato completo si ricalcolano dalle parole. */
function conSezioni<T extends ScriptDelLotto>(s: T, sezioni: SezioneDelLotto[], caption: string): T {
  const { tempi, secondi } = tempiDaParole(sezioni.map((x) => x.testo));
  const parole = sezioni.reduce((n, x) => n + contaParole(x.testo), 0);
  return {
    ...s,
    sezioni: sezioni.map((x, i) => ({ ...x, timing: `${tempi[i]} s` })),
    caption_instagram: caption,
    script_completo: sezioni.map((x) => x.testo).join('\n\n'),
    durata_stimata: `${secondi} secondi detti (${parole} parole)`,
  };
}

/**
 * Il lotto senza parole da commentare doppie e senza la stessa cosa da portare
 * detta due volte. Il primo script che la usa si tiene; per la cosa da portare
 * si tiene quello che ne parla davvero («Cosa serve portare per un'ecografia»)
 * e si cambia quello che la nominava soltanto nell'AZIONE. Lo stesso lotto, identico, se
 * non c'è niente da cambiare. `parole`: le parole scelte con gli angoli.
 */
export function lottoSenzaRipetizioni<T extends ScriptDelLotto>(
  lotto: T[],
  opz: { parole?: Array<string | null | undefined>; visita?: boolean; durata?: number; io?: boolean; ultime?: Array<string | null | undefined> } = {},
): T[] {
  const out = [...(Array.isArray(lotto) ? lotto : [])];

  for (let j = 1; j < out.length; j++) {
    const parola = parolaDellaCta(pezziDi(out[j]).cta);
    if (!parola || !out.slice(0, j).some((s) => parolaDellaCta(pezziDi(s).cta) === parola)) continue;
    const usate = out.map((s) => parolaDellaCta(pezziDi(s).cta));
    const dallAngolo = String(opz.parole?.[j] ?? '').trim().toLocaleUpperCase('it');
    const p = pezziDi(out[j]);
    const nuova = dallAngolo && !usate.includes(dallAngolo) ? dallAngolo : parolaLibera([p.titolo, p.gancio], usate, { visita: opz.visita });
    if (!nuova) continue;
    const sezioni = (out[j].sezioni || []).map((x) => (eSezione(x.nome, 'CTA')
      ? { ...x, testo: cambiaParola(x.testo, parola, nuova), ...(x.testo_a_schermo !== undefined ? { testo_a_schermo: cambiaParola(x.testo_a_schermo, parola, nuova) } : {}) }
      : x));
    // «scrivi eco» in minuscolo non si è cambiato: resta com'è, lo dice l'avviso.
    if (parolaDellaCta(pezziDelloScript(sezioni).cta) === parola) continue;
    out[j] = conSezioni(out[j], sezioni, cambiaParola(String(out[j].caption_instagram || ''), parola, nuova));
  }

  // Prova dal vivo del 16/12/2026: la stessa chiusura in tutti e cinque gli
  // script, con una parola diversa ogni volta.
  for (let j = 1; j < out.length; j++) {
    const nuovo = scriptConChiusuraNuova(
      { sezioni: out[j].sezioni || [], caption: String(out[j].caption_instagram || '') },
      { variante: j, altre: out.filter((_, i) => i !== j).map((s) => pezziDi(s).cta), ultime: opz.ultime, io: opz.io, visita: opz.visita },
    );
    if (nuovo.cambiata && out.slice(0, j).some((s) => stessaChiusura(pezziDi(s).cta, pezziDi(out[j]).cta))) out[j] = conSezioni(out[j], nuovo.sezioni, nuovo.caption);
  }

  for (let j = 1; j < out.length; j++) {
    for (let k = 0; k < j; k++) {
      const pj = pezziDi(out[j]);
      const pk = pezziDi(out[k]);
      const stesse = coseDaPortare(pj.azione).filter((c) => coseDaPortare(pk.azione).includes(c));
      if (!stesse.length) continue;
      // Se ne parlano tutti e due non si tocca niente: lo dice l'avviso.
      const daCambiare = [j, k].find((i) => !stesse.some((c) => neParla(i === j ? pj : pk, c)));
      if (daCambiare === undefined) continue;
      out[daCambiare] = senzaPortare(out[daCambiare], stesse, out.filter((_, i) => i !== daCambiare), opz);
    }
  }
  return out;
}

function senzaPortare<T extends ScriptDelLotto>(s: T, cose: string[], altri: ScriptDelLotto[], opz: { visita?: boolean; durata?: number }): T {
  const sezioni = s.sezioni || [];
  const i = sezioni.findIndex((x) => eSezione(x.nome, 'AZIONE'));
  if (i < 0) return s;
  const { testo, cambi } = azioneSenzaPortare(sezioni[i].testo, cose);
  if (!cambi.length) return s;

  // Le frasi che il lotto non dice già, finché l'AZIONE dice qualcosa e la
  // durata torna (al massimo tre).
  const aggiunte: { testo: string; schermo: string }[] = [];
  const intera = () => [testo, ...aggiunte.map((x) => x.testo)].filter(Boolean).join(' ');
  const corta = () => contaParole(intera()) < 8
    || (!!opz.durata && tempiDaParole(sezioni.map((x, k) => (k === i ? intera() : x.testo))).secondi < opz.durata * 0.9);
  const giaDette = [testo, ...altri.map((a) => pezziDi(a).azione)];
  for (const c of opz.visita ? COSE_DA_SAPERE : []) {
    if (aggiunte.length >= 3 || !corta()) break;
    if (giaDette.some((g) => c.parla.test(g))) continue;
    const prova = [testo, ...aggiunte.map((x) => x.testo), c.testo].filter(Boolean).join(' ');
    if (doppioneDi({ gancio: '', cta: '', azione: prova }, altri.map(pezziDi)).length) continue;
    aggiunte.push(c);
  }
  const azione = intera();
  if (contaParole(azione) < 5) return s;

  const schermo = sezioni[i].testo_a_schermo;
  const schermoDaCambiare = schermo !== undefined
    && (coseDaPortare(`Porta ${schermo}`).some((c) => cose.includes(c)) || (DICE_DI_PORTARE.test(schermo) && coseDaPortare(azione).length === 0));
  const nuovoSchermo = schermoDaCambiare ? (aggiunte[0]?.schermo || (/segreteri|prenot|chied/iu.test(azione) ? 'Chiedi quando prenoti' : 'Prima di venire')) : schermo;

  // Nella didascalia la stessa cosa, anche detta con altre parole, cambia allo
  // stesso modo: al posto della prima frase tolta vanno quelle nuove.
  let daMettere = aggiunte.map((x) => x.testo).join(' ');
  const caption = String(s.caption_instagram || '').split('\n').map((riga) => {
    const c = azioneSenzaPortare(riga, cose);
    if (!c.cambi.length) return riga;
    const con = riga.replace(c.cambi[0].da, () => [c.cambi[0].a, daMettere].filter(Boolean).join(' '));
    daMettere = '';
    return c.cambi.slice(1).reduce((t, x) => t.replace(x.da, () => x.a), con).replace(/[ \t]{2,}/g, ' ').trim();
  }).join('\n').replace(/\n{3,}/g, '\n\n').trim();

  const nuove = sezioni.map((x, k) => (k === i ? {
    ...x,
    testo: azione,
    ...(nuovoSchermo !== undefined ? { testo_a_schermo: nuovoSchermo } : {}),
    // Se non dice più niente da portare, la casella non si chiama «Cosa portare».
    ...(x.etichetta === 'Cosa portare' && coseDaPortare(azione).length === 0 ? { etichetta: 'Cosa aspettarti' } : {}),
  } : x));
  const fatto = conSezioni(s, nuove, caption);
  // Un avviso su una frase che non c'è più non serve.
  return Array.isArray(s.da_rivedere) ? { ...fatto, da_rivedere: s.da_rivedere.filter((v) => !cambi.some((c) => String(v).includes(c.da))) } : fatto;
}

/** Gli avvisi per quello che si ripete ancora, da dire a chi registra (il titolo si sistema dopo, da solo). */
export function avvisiRipetizioni(lotto: ScriptDelLotto[]): string[] {
  return doppioniNelLotto((Array.isArray(lotto) ? lotto : []).map(pezziDi))
    .map(({ indice, perche }) => ({ indice, perche: perche.filter((p) => !p.startsWith('il titolo')) }))
    .filter((d) => d.perche.length > 0)
    .map((d) => `Lo script ${d.indice + 1} ripete qualcosa di un altro del lotto: ${d.perche[0]}. Cambialo prima di registrare.`);
}

// ── Gli angoli di partenza ──

/**
 * Gli angoli con una parola da commentare ciascuno e, su una visita o un
 * esame, con «porta i referti» in uno solo. Una parola vuota la sceglieva ogni
 * script da sé, e due sceglievano la stessa.
 */
export function angoliSenzaRipetizioni(angoli: AngoloReel[], opz: { visita?: boolean } = {}): AngoloReel[] {
  const lista = Array.isArray(angoli) ? angoli : [];
  const usate = new Set(lista.map((a) => a.parola_cta).filter(Boolean));
  const portate = new Set<string>();
  const dette = lista.map((a) => a.azione);
  return lista.map((a) => {
    let { parola_cta, azione } = a;
    if (!parola_cta) {
      parola_cta = parolaLibera([a.titolo, a.gancio, a.idea], usate, { visita: opz.visita, elenco: opz.visita });
      if (parola_cta) usate.add(parola_cta);
    }
    if (opz.visita) {
      const cose = coseDaPortare(`Porta ${azione}`);
      if (cose.some((c) => portate.has(c))) {
        const altra = COSE_DA_SAPERE.find((c) => !dette.some((d) => c.parla.test(d)));
        if (altra) { azione = altra.testo; dette.push(azione); }
      } else cose.forEach((c) => portate.add(c));
    }
    return parola_cta === a.parola_cta && azione === a.azione ? a : { ...a, parola_cta, azione };
  });
}
