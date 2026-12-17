// I ritocchi a uno script già scritto: si cambia la frase che non va e si
// aggiungono le parole che mancano, senza riscrivere tutto. File PURO,
// specchiato in supabase/functions/_shared/brand/ritocchiReel.ts (vedi
// mirrorSync.test).
//
// Prova dal vivo del 16/12/2026, PR #61, 30 script: la frase già detta si
// segnalava e restava (3 visite su 5), 9 script su 25 duravano 36-40 secondi
// invece di 45 anche dopo la correzione («allungalo a circa 112 parole»),
// paragoni che non reggono («applicare la colla tra due pezzi di legno per
// far passare la luce»), cause inventate («muoversi troppo prima dell'esame»
// sposta gli organi) e il paziente trattato come chi fa l'esame («Non tieni
// mai lo strumento fermo»). La riscrittura intera cambia tutto e non sempre
// quello che serve: qui un revisore legge lo script e restituisce solo le
// frasi da cambiare, con la versione nuova.

import { contaParole, eSezione, somiglianzaParole } from './copioneReel.ts';

const L = 'a-zA-ZÀ-ÖØ-öø-ɏ';
const frasi = (t: unknown): string[] => (String(t ?? '').match(/[^.!?\n]+[.!?]*/g) || []).map((f) => f.trim()).filter(Boolean);
const piana = (t: unknown): string => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// ── Chi ascolta è il paziente, non chi fa l'esame ──

// Solo forme che sono di sicuro «tu» («tieni», «premi»), o un divieto
// («non premere»): «il medico preme la sonda» e «regola i parametri» (lui) no.
// Fra il verbo e lo strumento solo avverbi e l'articolo: «tieni presente che lo
// strumento è freddo» e «appoggi il braccio vicino alla sonda» sono del paziente.
const TU_FAI = 'tieni|muovi|premi|spingi|inclini|regoli|sposti|appoggi|applichi|orienti|impugni|ruoti|maneggi|calibri|imposti|fai\\s+scorrere|fai\\s+scivolare';
const NON_FARE = 'tenere|muovere|premere|spingere|inclinare|regolare|spostare|appoggiare|orientare|impugnare|ruotare|calibrare|impostare|fermare';
const STRUMENTI = 'sond[ae]|trasduttor[ei]|manipol[oi]|strument[oi]|ecograf[oi]|parametri|impostazioni|fonendoscopio|stetoscopio|dermatoscopio';
const FRA = `(?:(?:mai|bene|forte|troppo|molto|poco|piano|sempre|solo|anche|più|meno|subito|tu|[${L}]+mente|con\\s+[${L}]+)\\s+){0,3}(?:(?:il|lo|la|i|gli|le|un|uno|una|quest[oaie]|quell[oaie]|quel)\\s+|(?:l|un|quest|quell)['’]\\s*)(?:[${L}]+\\s+)?`;
const COME_OPERATORE = [
  new RegExp(`(?:^|[^${L}])(?:${TU_FAI})\\s+${FRA}(?:${STRUMENTI})(?![${L}])`, 'iu'),
  new RegExp(`(?:^|[^${L}])non\\s+(?:${NON_FARE})\\s+${FRA}(?:${STRUMENTI})(?![${L}])`, 'iu'),
  new RegExp(`(?:^|[^${L}])(?:pensi|credi|sei\\s+convint[oa])\\s+(?:che\\s+)?(?:(?:basti|serva|convenga|bisogni|sia\\s+meglio|di\\s+dover)\\s+)?(?:${NON_FARE})\\s+${FRA}(?:${STRUMENTI})(?![${L}])`, 'iu'),
];

/** Le frasi che dicono a chi ascolta come usare gli strumenti della visita («Non tieni mai lo strumento fermo»). */
export function pazienteComeOperatore(testo: unknown): string[] {
  return frasi(testo).filter((f) => COME_OPERATORE.some((r) => r.test(f)));
}

// ── Le regole per chi scrive ──

/** Per tutti i profili sanitari: cause vere e paragoni che reggono. */
export const REGOLA_VERO = `=== COSE VERE E PARAGONI ===
- Ogni causa che dici deve essere vera e conosciuta. Mai una spiegazione inventata per dare importanza a un consiglio (SBAGLIATO: «se ti muovi troppo prima dell'esame gli organi si spostano»). Se non sai perché una cosa serve, di' solo che serve, o di chiedere.
- Una visita o un esame dice solo quello che può dire: mai una conclusione più grande (SBAGLIATO: «dal battito si capisce la vera efficienza di tutta la circolazione»).
- Un paragone si usa solo se regge: la scena deve essere possibile e ogni suo pezzo deve corrispondere a una cosa vera della spiegazione (SBAGLIATO: «come mettere la colla tra due pezzi di legno per far passare la luce»: la colla non fa passare la luce). Se non ne hai uno così, spiega cosa succede con parole concrete, senza paragone.`;

/** Su una visita o un esame: chi ascolta è il paziente. */
export const REGOLA_PAZIENTE = `CHI ASCOLTA È IL PAZIENTE: la visita o l'esame li fa il medico. Mai dire a chi ascolta come tenere, muovere o premere lo strumento, né come regolare i parametri, nemmeno con un «non» («Non tieni mai lo strumento fermo», «Non premere troppo la sonda»), né a voce né nel testo a schermo. Il soggetto è chi visita («il medico muove la sonda di continuo»), e un «errore da evitare» è del paziente (come arriva, cosa non dice, cosa non chiede), mai di chi fa l'esame.`;

// ── La richiesta al revisore ──

export interface DaCambiare { frase: string; perche: string }
interface Sezione { nome: string; testo: string; testo_a_schermo?: string }

/** Oltre queste parole mancanti lo script si riscrive intero: una frase in più non basta. */
export const PAROLE_DA_AGGIUNGERE_MAX = 30;

export function richiestaRevisore(opz: {
  tema: string;
  sezioni: Sezione[];
  caption: string;
  /** Le frasi che i controlli hanno già trovato: vanno cambiate per forza. */
  daCambiare: DaCambiare[];
  /** Quante parole mancano per arrivare alla durata scelta (0 se va bene). */
  mancano: number;
  visita: boolean;
  /** Paragoni già usati in altri script. */
  paragoni: string[];
}): string {
  const regole = [
    'una causa o un fatto falso, inventato o che nessun libro del mestiere scriverebbe',
    'una conclusione più grande di quello che la visita o l\'esame può dire',
    'un paragone che non regge: la scena è impossibile, oppure un suo pezzo non corrisponde a niente di vero',
    ...(opz.visita ? ['una frase che parla a chi ascolta come se facesse lui l\'esame (tiene, muove o preme lo strumento, regola i parametri): chi ascolta è il paziente, il soggetto è il medico'] : []),
  ];
  return `Sei il revisore di uno script già scritto per un reel. Non lo riscrivi: cambi solo le frasi sbagliate.

TEMA: «${opz.tema.trim()}»

SCRIPT:
${opz.sezioni.map((x) => `${x.nome}: ${x.testo}`).join('\n')}

DIDASCALIA:
${opz.caption}

Rileggi ogni frase e cambia SOLO quelle con uno di questi difetti:
${regole.map((r) => `- ${r}`).join('\n')}
Se una frase è giusta, anche se la diresti meglio, non toccarla. Se non c'è niente da cambiare, «cambia» resta vuoto. Al massimo 4 frasi.
${opz.daCambiare.length ? `
Queste frasi invece vanno cambiate PER FORZA:
${opz.daCambiare.map((x) => `- «${x.frase}»: ${x.perche}`).join('\n')}
` : ''}${opz.mancano > 0 ? `
Allo script mancano circa ${opz.mancano} parole per durare il tempo scelto. In «aggiungi» scrivi una o due frasi nuove, ${opz.mancano} parole in tutto, da mettere in fondo alla RISPOSTA o alla SPIEGAZIONE: un pezzo in più del meccanismo, un dettaglio concreto e vero, o cosa cambia per chi ascolta. Non ripetere quello che lo script dice già e non riassumerlo.
` : ''}
La frase nuova: lunga più o meno come la vecchia, detta ad alta voce a una persona sola («tu»), con parole semplici, che si lega a quella prima e a quella dopo. Niente virgolette dentro le frasi.${opz.paragoni.length ? ` Paragoni già usati, da non riprendere: ${opz.paragoni.map((p) => `«${p}»`).join(', ')}.` : ''}

Per ogni frase cambiata scrivi anche «schermo»: il testo che si legge mentre la dici, rifatto sulla frase nuova, al massimo 7 parole.

Rispondi SOLO con questo JSON:
{"cambia":[{"frase":"la frase di adesso, copiata identica","nuova":"la frase nuova","schermo":"il testo a schermo per la frase nuova","difetto":"il difetto in poche parole"}],"aggiungi":{"sezione":"SPIEGAZIONE","testo":""}}`;
}

// ── Applicare i ritocchi ──

export interface Ritocchi {
  cambia: { frase: string; nuova: string; difetto: string; schermo?: string }[];
  aggiungi: { sezione: string; testo: string } | null;
}

/** La risposta del revisore, ripulita: solo cambi che hanno una frase vecchia e una nuova della misura giusta. */
export function ritocchiLetti(valore: unknown): Ritocchi {
  const o = (valore && typeof valore === 'object' && !Array.isArray(valore) ? valore : {}) as Record<string, unknown>;
  const testo = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const senzaVirgolette = (t: string) => t.replace(/^[«"“]+|[»"”]+$/g, '').trim();
  const cambia = (Array.isArray(o.cambia) ? o.cambia : []).map((x) => {
    const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const schermo = senzaVirgolette(testo(r.schermo, 90));
    const quante = contaParole(schermo);
    return {
      frase: senzaVirgolette(testo(r.frase, 400)), nuova: senzaVirgolette(testo(r.nuova, 400)), difetto: testo(r.difetto, 120),
      ...(quante >= 2 && quante <= 8 ? { schermo } : {}),
    };
  }).filter((x) => {
    const prima = contaParole(x.frase);
    const dopo = contaParole(x.nuova);
    return prima >= 3 && dopo >= 4 && dopo <= prima * 1.6 + 5 && dopo >= prima * 0.4 && piana(x.frase) !== piana(x.nuova);
  }).slice(0, 6);
  const a = (o.aggiungi && typeof o.aggiungi === 'object' ? o.aggiungi : {}) as Record<string, unknown>;
  const nuovo = senzaVirgolette(testo(a.testo, 500));
  const sezione = eSezione(a.sezione, 'RISPOSTA') ? 'RISPOSTA' : 'SPIEGAZIONE';
  return { cambia, aggiungi: contaParole(nuovo) >= 4 ? { sezione, testo: nuovo } : null };
}

const conPunto = (t: string): string => (/[.!?…]$/.test(t) ? t : `${t}.`);

/** `testo` con la frase `da` al posto suo cambiata in `a` (anche se il modello l'ha ricopiata con un'altra punteggiatura); null se non c'è. */
function cambiaFrase(testo: string, da: string, a: string): string | null {
  const punteggiata = /[.!?…]$/.test(a) ? a : `${a}${/[!?]$/.exec(da)?.[0] || '.'}`;
  for (const f of frasi(testo)) {
    if (piana(f) === piana(da)) return testo.replace(f, () => punteggiata);
  }
  // Solo un pezzo di frase («…, proprio come sfogliare un libro»): si cambia quello.
  const i = testo.indexOf(da);
  if (i >= 0 && da.length >= 20) return `${testo.slice(0, i)}${/[.!?…]$/.test(da) ? punteggiata : a.replace(/[.]$/, '')}${testo.slice(i + da.length)}`;
  return null;
}

// Prova dal vivo del 17/12/2026, PR #62: il revisore cambiava la frase detta e
// il testo a schermo restava quello di prima («Lo specialista annota ogni
// sintomo» detto, «Misuriamo pressione e ritmo» scritto).
/**
 * Il testo a schermo dopo che la sezione è passata da `prima` a `dopo`: resta
 * se parla ancora di quello che si dice, altrimenti quello nuovo del
 * revisore, o vuoto (lo riempie schermiPieni col parlato).
 */
function schermoDopo(schermo: string, prima: string, dopo: string, nuovo: string | undefined): string {
  const adesso = somiglianzaParole(schermo, dopo);
  if (adesso >= 0.5 || adesso >= somiglianzaParole(schermo, prima)) return schermo;
  return nuovo && somiglianzaParole(nuovo, dopo) >= 0.3 ? nuovo : '';
}

export interface Ritoccato<T> {
  sezioni: T[];
  caption: string;
  cambiate: { da: string; a: string; difetto: string }[];
  aggiunta: string;
}

/**
 * Lo script con le frasi cambiate e il pezzo aggiunto. La CTA non si tocca
 * mai (ha la parola da commentare). Il pezzo aggiunto si accorcia a frasi
 * intere finché sta in `parole`, e non entra se ripete quello che c'è già.
 */
export function scriptRitoccato<T extends Sezione>(
  s: { sezioni: T[]; caption: string },
  r: Ritocchi,
  opz: { parole: number },
): Ritoccato<T> {
  let sezioni = [...s.sezioni];
  let caption = s.caption;
  const cambiate: Ritoccato<T>['cambiate'] = [];
  for (const c of r.cambia) {
    let fatto = false;
    sezioni = sezioni.map((x) => {
      if (fatto || eSezione(x.nome, 'CTA')) return x;
      const nuovo = cambiaFrase(x.testo, c.frase, c.nuova);
      if (nuovo === null) return x;
      fatto = true;
      return { ...x, testo: nuovo, ...(x.testo_a_schermo ? { testo_a_schermo: schermoDopo(x.testo_a_schermo, x.testo, nuovo, c.schermo) } : {}) };
    });
    // La stessa frase nella didascalia, o una frase che sta solo lì.
    const righe = caption.split('\n').map((riga) => (riga.trim().startsWith('👉') ? riga : cambiaFrase(riga, c.frase, c.nuova) ?? riga));
    const nuova = righe.join('\n');
    if (nuova !== caption) { caption = nuova; fatto = true; }
    if (fatto) cambiate.push({ da: c.frase, a: c.nuova, difetto: c.difetto });
  }

  let aggiunta = '';
  if (r.aggiungi && opz.parole > 0) {
    // Non con la CTA né con le frasi di tre o quattro parole: «Scrivi GEL nei
    // commenti» faceva sembrare una ripetizione ogni frase col gel.
    const detto = sezioni.filter((x) => !eSezione(x.nome, 'CTA')).flatMap((x) => frasi(x.testo)).filter((d) => contaParole(d) >= 5);
    for (const f of frasi(r.aggiungi.testo)) {
      const prova = `${aggiunta} ${conPunto(f)}`.trim();
      if (contaParole(prova) > opz.parole) break;
      if (detto.some((d) => somiglianzaParole(d, f) >= 0.7)) continue;
      aggiunta = prova;
    }
    const dove = r.aggiungi.sezione;
    const i = sezioni.findIndex((x) => eSezione(x.nome, dove));
    if (i < 0 || contaParole(aggiunta) < 4) aggiunta = '';
    else sezioni = sezioni.map((x, k) => (k === i ? { ...x, testo: `${conPunto(x.testo.trim())} ${aggiunta}` } : x));
  }
  return { sezioni, caption, cambiate, aggiunta };
}

/** Il testo a schermo che parla al paziente come se facesse l'esame si toglie: al suo posto va una frase del parlato. */
export function schermiDelPaziente<T extends Sezione>(sezioni: T[]): T[] {
  return sezioni.map((x) => (x.testo_a_schermo && pazienteComeOperatore(x.testo_a_schermo).length ? { ...x, testo_a_schermo: '' } : x));
}
