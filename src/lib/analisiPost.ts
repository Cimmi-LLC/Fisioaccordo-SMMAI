// Analisi post: parti pure (note revisione v5 del reparto social, 02/12/2026,
// sezione 9 «Analisi post» e sezione 8 «Messaggi tecnici a vista»).
//
// Nella v5: etichette in inglese nel risultato (Hook, Takeaway, Trigger,
// Voiceover), «85 su 100» senza dire cosa misura né cosa ha tolto i 15 punti,
// nessuna sezione «cosa migliorare», nessun tasto verso un nuovo script, il
// reel da 35 MB uscito dal telefono rifiutato («Max 20 MB») e l'errore tecnico
// in inglese sul file finto, che spariva dopo pochi secondi.

/** Limite del file che si carica (il bucket ne tiene 25: margine per l'involucro). */
export const MAX_VIDEO_MB = 20;
export const MAX_VIDEO_BYTES = MAX_VIDEO_MB * 1024 * 1024;
/** Dove punta la compressione: sotto il limite, con margine per le stime di bitrate. */
export const OBIETTIVO_COMPRESSO_BYTES = 17 * 1024 * 1024;
/** Oltre questa misura non si prova nemmeno a comprimere nel browser. */
export const MAX_ORIGINALE_BYTES = 1024 * 1024 * 1024;

// ── Parole inglesi nel testo del modello ──
//
// Ogni parola inglese diventa una parola italiana dello stesso genere che ha
// nell'uso («l'hook», «il trigger», «il voiceover» sono maschili, «la call to
// action» e «la caption» femminili), così aggettivi e verbi intorno restano
// giusti: «il voiceover è calmo» → «il parlato fuori campo è calmo», mai «la
// voce fuori campo è calmo». Si sistemano solo l'articolo o la preposizione
// subito prima («l'hook» → «il gancio», «gli hook» → «i ganci», «lo
// storytelling» → «il racconto») e il plurale, che in italiano non si vede
// sulla parola inglese («i trigger emotivi» → «i richiami emotivi»).

interface Parola { re: string; uno: string; tanti: string; femminile?: boolean }

const PAROLE: Parola[] = [
  { re: 'call[\\s-]to[\\s-]actions?', uno: "chiamata all'azione", tanti: "chiamate all'azione", femminile: true },
  { re: 'visual[\\s-]hooks?|visual[\\s-]stoppers?|scroll[\\s-]?stoppers?', uno: 'gancio visivo', tanti: 'ganci visivi' },
  { re: 'voice[\\s-]?overs?', uno: 'parlato fuori campo', tanti: 'parlati fuori campo' },
  { re: 'take[\\s-]?aways?', uno: 'consiglio', tanti: 'consigli' },
  { re: 'hooks?', uno: 'gancio', tanti: 'ganci' },
  { re: 'triggers?', uno: 'richiamo', tanti: 'richiami' },
  { re: 'storytelling', uno: 'racconto', tanti: 'racconti' },
  { re: 'engagement', uno: 'coinvolgimento', tanti: 'coinvolgimento' },
  { re: 'jump[\\s-]?cuts?', uno: 'taglio veloce', tanti: 'tagli veloci' },
  { re: 'b[\\s-]?rolls?', uno: 'materiale di copertura', tanti: 'materiali di copertura' },
  { re: 'overlays?', uno: 'testo sovrapposto', tanti: 'testi sovrapposti' },
  { re: 'payoffs?', uno: 'finale', tanti: 'finali' },
  { re: 'pattern[\\s-]interrupts?', uno: 'cambio improvviso', tanti: 'cambi improvvisi' },
  { re: 'loops?', uno: 'ciclo', tanti: 'cicli' },
  { re: 'visuals?', uno: 'contenuto visivo', tanti: 'contenuti visivi' },
  { re: 'captions?', uno: 'didascalia', tanti: 'didascalie', femminile: true },
];

/** Parole prima del termine che lo fanno plurale («i trigger», «due hook»). */
const PRIMA_PLURALE = new Set([
  'i', 'gli', 'le', 'dei', 'degli', 'delle', 'ai', 'agli', 'alle', 'nei', 'negli', 'nelle', 'sui', 'sugli', 'sulle',
  'dai', 'dagli', 'dalle', 'coi', 'questi', 'queste', 'quei', 'quegli', 'quelle', 'due', 'tre', 'quattro', 'cinque',
  'molti', 'molte', 'pochi', 'poche', 'alcuni', 'alcune', 'tanti', 'tante', 'troppi', 'troppe', 'altri', 'altre',
  'diversi', 'diverse', 'vari', 'varie', 'certi', 'certe', 'più',
]);

/** Parole prima del termine che lo fanno singolare («il trigger», «un hook»). */
const PRIMA_SINGOLARE = new Set([
  'il', 'lo', "l'", 'un', 'uno', 'una', "un'", 'la', 'del', 'dello', "dell'", 'della', 'al', 'allo', "all'", 'alla',
  'dal', 'dallo', "dall'", 'dalla', 'nel', 'nello', "nell'", 'nella', 'sul', 'sullo', "sull'", 'sulla', 'questo',
  'questa', "quest'", 'quel', 'quello', "quell'", 'quella', 'ogni', 'nessun', 'nessuno', 'qualche', 'ciascun',
]);

/** Articoli e preposizioni da rifare davanti a una parola maschile che comincia per consonante semplice. */
const DAVANTI_MASCHILE: Record<string, string> = {
  "l'": 'il', "dell'": 'del', "nell'": 'nel', "all'": 'al', "dall'": 'dal', "sull'": 'sul', "quell'": 'quel', "quest'": 'questo',
  lo: 'il', dello: 'del', nello: 'nel', allo: 'al', dallo: 'dal', sullo: 'sul', quello: 'quel', uno: 'un',
  gli: 'i', degli: 'dei', negli: 'nei', agli: 'ai', dagli: 'dai', sugli: 'sui', quegli: 'quei',
};

/** Parole che finiscono in -i ma non sono aggettivi plurali («hook quindi…»). */
const NON_PLURALE_DOPO = new Set(['quindi', 'oggi', 'ieri', 'assai', 'agli', 'dagli', 'negli', 'sugli', 'degli', 'quegli', 'coi', 'pensi', 'vedi', 'senti', 'metti', 'usi', 'fai']);

const RE_PAROLE = PAROLE.map((p) => ({
  p,
  // gruppo 1: carattere prima (o inizio); 2: parola davanti con lo spazio o l'apostrofo; 3: il termine.
  re: new RegExp(`(^|[^\\p{L}'’])((?:\\p{L}+['’]\\s*)|(?:[\\p{L}\\d]+\\s+))?(${p.re})(?![\\p{L}])`, 'giu'),
}));

function conMaiuscola(originale: string, nuovo: string): string {
  return /^\p{Lu}/u.test(originale) ? nuovo.charAt(0).toUpperCase() + nuovo.slice(1) : nuovo;
}

function traduci(p: Parola, prima: string, termine: string, dopo: string, aInizio = false): string {
  const davanti = prima.trim().replace(/’/g, "'").toLowerCase().replace(/'\s*$/, "'");
  let plurale = /s$/i.test(termine);
  if (!plurale) {
    if (PRIMA_PLURALE.has(davanti) || /^\d+$/.test(davanti) && davanti !== '1') plurale = true;
    else if (!PRIMA_SINGOLARE.has(davanti) && !p.femminile) {
      const succ = (dopo.match(/^\s+(\p{L}+)/u)?.[1] || '').toLowerCase();
      plurale = succ.length >= 4 && succ.endsWith('i') && !NON_PLURALE_DOPO.has(succ);
    }
  }
  let nuovoPrima = prima;
  if (prima && !p.femminile) {
    const giusto = DAVANTI_MASCHILE[davanti];
    if (giusto) nuovoPrima = conMaiuscola(prima.trim(), giusto) + ' ';
  }
  const parola = plurale ? p.tanti : p.uno;
  // La maiuscola solo a inizio frase: «Il B-roll» diventa «Il materiale di
  // copertura», non «Il Materiale…» (revisione del 03/12/2026).
  return nuovoPrima + (!prima && aInizio ? conMaiuscola(termine, parola) : parola);
}

/**
 * Il testo del modello senza le parole inglesi del gergo social: vale anche per
 * le analisi salvate prima della correzione. «CTA» e «hashtag» restano: sono
 * parole che lo strumento usa già in italiano.
 */
export function inItaliano(testo: unknown): string {
  let t = String(testo ?? '');
  for (const { p, re } of RE_PAROLE) {
    t = t.replace(re, (tutto: string, inizio: string, prima: string | undefined, termine: string, pos: number, intero: string) => {
      const aInizio = /(?:^|[.!?:]\s*|\n\s*)$/.test(intero.slice(0, pos + inizio.length));
      return inizio + traduci(p, prima || '', termine, intero.slice(pos + tutto.length), aInizio);
    });
  }
  return t.replace(/\bon[\s-]?screen\b/gi, 'a schermo');
}

/** Etichette dei campi del risultato, come compaiono a schermo. */
export const ETICHETTE = {
  schemi: 'Cosa usa il reel',
  gancio: 'Gancio',
  cta: 'Chiusura (CTA)',
  hashtag: 'Hashtag',
  leve: 'Leve emotive',
  struttura: 'Struttura del racconto',
  visiva: 'Immagini e montaggio',
  audio: 'Audio e voce',
  lezioni: 'Da portare nei tuoi reel',
  migliorare: 'Cosa migliorare',
  perche: 'Perché funziona',
  punteggio: 'Punteggio del reel',
} as const;

/**
 * Titolo del riquadro con l'analisi generale, secondo il punteggio (note
 * revisione v6, 04/12/2026: «Perché funziona» compariva anche sui reel da
 * 30 su 100). Le soglie sono quelle dei colori del punteggio: da 75 in su
 * va bene, da 50 a 74 a metà, sotto 50 poco.
 */
export function titoloAnalisi(punteggio: unknown): string {
  const n = typeof punteggio === 'number' ? punteggio : Number.NaN;
  if (!Number.isFinite(n)) return 'Com\'è fatto il reel';
  if (n >= 75) return 'Perché funziona';
  if (n >= 50) return 'Cosa funziona e cosa no';
  return 'Perché funziona poco';
}

/** Il punteggio da mostrare: la somma delle voci se ci sono, altrimenti quello del modello. */
export function punteggioDelRisultato(risultato: unknown): number | null {
  const spiegato = spiegazionePunteggio(risultato)?.totale;
  if (typeof spiegato === 'number') return spiegato;
  const s = risultato && typeof risultato === 'object' ? (risultato as { score?: unknown }).score : null;
  return typeof s === 'number' && Number.isFinite(s) ? s : null;
}

// ── Punteggio voce per voce ──

export interface VocePunteggio {
  voce: string;
  /** Cosa misura la voce, in una riga. */
  misura: string;
  punti: number;
  max: number;
  /** Perché ha preso questi punti (e cosa ne ha tolti). */
  motivo: string;
}

/** Le voci del punteggio: la somma dei massimi fa 100. Uguali nel prompt della funzione. */
export const VOCI_PUNTEGGIO: { chiave: string; voce: string; max: number; misura: string }[] = [
  { chiave: 'gancio', voce: 'Gancio', max: 25, misura: 'se i primi 3 secondi fermano lo scorrimento (parole, immagine, testo a schermo)' },
  { chiave: 'chiarezza', voce: 'Chiarezza del messaggio', max: 20, misura: 'se si capisce subito di cosa parla e cosa ci guadagna chi guarda' },
  { chiave: 'ritmo', voce: 'Ritmo e montaggio', max: 20, misura: 'tagli, cambi di inquadratura, pause: se tiene l\'attenzione fino alla fine' },
  { chiave: 'testi_audio', voce: 'Testi a schermo e audio', max: 15, misura: 'se si segue anche senza audio e se voce e musica si sentono bene' },
  { chiave: 'chiusura', voce: 'Chiusura', max: 10, misura: 'se alla fine dice una cosa sola da fare (commentare, salvare, scrivere)' },
  { chiave: 'credibilita', voce: 'Credibilità', max: 10, misura: 'se chi parla è credibile: esempi concreti, niente promesse esagerate' },
];

export const COSA_MISURA = 'Misura quanto il reel è costruito per farsi guardare fino in fondo e far fare un\'azione: gancio, chiarezza, ritmo, testi e audio, chiusura, credibilità.';

function numero(x: unknown): number | null {
  const n = typeof x === 'number' ? x : Number(String(x ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function piana(s: unknown): string {
  return String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * Le voci del punteggio scritte dal modello, rimesse in ordine e nei massimi
 * dichiarati, con il totale ricalcolato: il numero grande è sempre la somma
 * delle voci. null per le analisi salvate prima della correzione.
 */
export function spiegazionePunteggio(risultato: unknown): { voci: VocePunteggio[]; totale: number; tolti: VocePunteggio[] } | null {
  const r = (risultato && typeof risultato === 'object' ? risultato : {}) as Record<string, unknown>;
  const grezze = Array.isArray(r.punteggio_voci) ? (r.punteggio_voci as Record<string, unknown>[]) : [];
  if (grezze.length === 0) return null;
  const voci: VocePunteggio[] = [];
  for (const def of VOCI_PUNTEGGIO) {
    const g = grezze.find((x) => {
      const k = piana(x?.chiave ?? x?.voce);
      return k === piana(def.chiave) || k === piana(def.voce) || k.startsWith(piana(def.voce).split(' ')[0]);
    });
    if (!g) continue;
    const p = numero(g.punti);
    if (p === null) continue;
    voci.push({
      voce: def.voce,
      misura: def.misura,
      max: def.max,
      punti: Math.max(0, Math.min(def.max, Math.round(p))),
      motivo: inItaliano(String(g.motivo ?? '').trim()),
    });
  }
  if (voci.length === 0) return null;
  const totale = voci.reduce((s, v) => s + v.punti, 0);
  const tolti = voci.filter((v) => v.punti < v.max).sort((a, b) => (b.max - b.punti) - (a.max - a.punti));
  return { voci, totale, tolti };
}

/** «Cosa migliorare»: da 2 a 3 voci, mai vuote, in italiano. */
export function cosaMigliorare(risultato: unknown): string[] {
  const r = (risultato && typeof risultato === 'object' ? risultato : {}) as Record<string, unknown>;
  const lista = Array.isArray(r.cosa_migliorare) ? r.cosa_migliorare : [];
  return lista.map((x) => inItaliano(String(x ?? '').trim())).filter((x) => x.length > 3).slice(0, 3);
}

// ── Dal risultato a un nuovo script reel ──

/**
 * L'indirizzo della pagina Reel con l'argomento già scritto: il tema del reel
 * analizzato e la sua struttura, da adattare. Senza «auto»: il terapista legge
 * e cambia il tema prima di generare.
 */
export function linkScriptDaAnalisi(risultato: unknown): string {
  const r = (risultato && typeof risultato === 'object' ? risultato : {}) as Record<string, unknown>;
  const patterns = (r.patterns && typeof r.patterns === 'object' ? r.patterns : {}) as Record<string, unknown>;
  const argomento = inItaliano(String(r.argomento ?? '').trim()).replace(/[.\s]+$/, '');
  const struttura = (Array.isArray(patterns.structure) ? patterns.structure : [])
    .map((s) => inItaliano(String(s ?? '')).replace(/\*\*/g, '').split(/[:.]/)[0].trim())
    .filter(Boolean)
    .slice(0, 5);
  const pezzi: string[] = [];
  if (argomento) pezzi.push(argomento);
  if (struttura.length) pezzi.push(`con la stessa struttura: ${struttura.join(' → ')}`);
  let topic = pezzi.join(', ');
  if (topic.length > 300) topic = topic.slice(0, 297).replace(/\s+\S*$/, '') + '…';
  const params = new URLSearchParams();
  if (topic) params.set('topic', topic);
  const q = params.toString();
  return q ? `/reel?${q}` : '/reel';
}

// ── Compressione nel browser ──

export interface SceltaCompressione {
  larghezza: number;
  altezza: number;
  videoBitsPerSecond: number;
  audioBitsPerSecond: number;
}

/**
 * Misura e bitrate per far stare il video sotto l'obiettivo: lato lungo al
 * massimo 1280 (720p), audio a 96 kbps, video fra 300 kbps e 2,5 Mbps.
 * Un video troppo lungo per stare nel limite anche a bassa qualità torna come
 * errore con il motivo in italiano.
 */
export function sceltaCompressione(
  durataSec: number,
  larghezza: number,
  altezza: number,
  obiettivoBytes = OBIETTIVO_COMPRESSO_BYTES,
): SceltaCompressione | { errore: string } {
  if (!Number.isFinite(durataSec) || durataSec <= 0) {
    return { errore: 'Non riesco a leggere quanto dura il video, quindi non posso comprimerlo. Esportalo di nuovo in MP4 dal telefono e riprova.' };
  }
  if (!larghezza || !altezza) {
    return { errore: 'Questo file non ha immagini, solo audio: l\'analisi legge inquadrature e testi a schermo, quindi serve il video del reel.' };
  }
  const audio = 96_000;
  // Margine del 10% per l'involucro del file e per i picchi del codificatore.
  const disponibili = Math.floor((obiettivoBytes * 8 * 0.9) / durataSec) - audio;
  if (disponibili < 300_000) {
    const minuti = Math.floor((obiettivoBytes * 8 * 0.9) / (400_000 * 60));
    return { errore: `Il video è troppo lungo per stare in ${MAX_VIDEO_MB} MB anche compresso (va bene fino a circa ${minuti} minuti). Taglia il reel e caricalo di nuovo.` };
  }
  const video = Math.min(2_500_000, disponibili);
  const scala = Math.min(1, 1280 / Math.max(larghezza, altezza));
  // Misure pari: i codificatori video le vogliono così.
  const pari = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return { larghezza: pari(larghezza * scala), altezza: pari(altezza * scala), videoBitsPerSecond: video, audioBitsPerSecond: audio };
}

export interface FormatoRegistrazione { mime: string; tipoFile: 'video/mp4' | 'video/webm'; estensione: 'mp4' | 'webm' }

/**
 * I formati che il browser sa registrare, nell'ordine in cui provarli: WebM
 * prima (Chrome lo registra senza intoppi; con MP4 il codificatore a volte non
 * parte), MP4 per Safari, che WebM non lo registra.
 */
export function formatiRegistrazione(supportato: (mime: string) => boolean): FormatoRegistrazione[] {
  const candidati: FormatoRegistrazione[] = [
    { mime: 'video/webm;codecs=vp9,opus', tipoFile: 'video/webm', estensione: 'webm' },
    { mime: 'video/webm;codecs=vp8,opus', tipoFile: 'video/webm', estensione: 'webm' },
    { mime: 'video/webm', tipoFile: 'video/webm', estensione: 'webm' },
    { mime: 'video/mp4;codecs=avc1,mp4a.40.2', tipoFile: 'video/mp4', estensione: 'mp4' },
    { mime: 'video/mp4;codecs=avc1', tipoFile: 'video/mp4', estensione: 'mp4' },
    { mime: 'video/mp4', tipoFile: 'video/mp4', estensione: 'mp4' },
  ];
  return candidati.filter((c) => {
    try {
      return supportato(c.mime);
    } catch {
      return false;
    }
  });
}

/** Il primo formato da provare, null se il browser non ne registra nessuno. */
export function scegliFormatoRegistrazione(supportato: (mime: string) => boolean): FormatoRegistrazione | null {
  return formatiRegistrazione(supportato)[0] ?? null;
}

// ── Controllo del file prima di caricarlo ──

export type EsitoFile =
  | { ok: true; daComprimere: boolean }
  | { ok: false; titolo: string; messaggio: string };

/** Il tipo del file (dal browser o dall'estensione), senza parametri. */
export function tipoDelFile(nome: string, tipo: string): string {
  const t = String(tipo || '').split(';')[0].trim().toLowerCase();
  if (t) return t;
  const ext = String(nome || '').split('.').pop()?.toLowerCase() || '';
  if (ext === 'mp4' || ext === 'm4v') return 'video/mp4';
  if (ext === 'mov') return 'video/quicktime';
  if (ext === 'webm') return 'video/webm';
  if (['mp3', 'm4a', 'aac', 'wav', 'ogg', 'opus', 'flac'].includes(ext)) return 'audio/' + ext;
  return '';
}

/** Prima occhiata al file scelto: tipo e misura, prima di aprirlo. */
export function controllaFile(nome: string, tipo: string, bytes: number): EsitoFile {
  const t = tipoDelFile(nome, tipo);
  if (t.startsWith('audio/')) {
    return {
      ok: false,
      titolo: 'Serve il video, non solo l\'audio',
      messaggio: 'Questo è un file solo audio: l\'analisi legge anche inquadrature e testi a schermo. Carica il video del reel (MP4, MOV o WebM).',
    };
  }
  if (!['video/mp4', 'video/quicktime', 'video/webm'].includes(t)) {
    return {
      ok: false,
      titolo: 'Formato non valido',
      messaggio: 'Carica il video del reel in MP4, MOV o WebM: lo trovi nel rullino del telefono.',
    };
  }
  if (!bytes) {
    return { ok: false, titolo: 'File vuoto', messaggio: 'Il file non contiene niente. Esportalo di nuovo dal telefono e riprova.' };
  }
  if (bytes > MAX_ORIGINALE_BYTES) {
    return {
      ok: false,
      titolo: 'Video troppo grande',
      messaggio: 'Il file supera 1 GB: è troppo anche da comprimere qui. Esporta il reel dal telefono in qualità normale e riprova.',
    };
  }
  return { ok: true, daComprimere: bytes > MAX_VIDEO_BYTES };
}

// ── Errori della funzione ──

/**
 * Il messaggio da mostrare quando l'analisi non va: quello in italiano che
 * manda il server (con cosa fare), altrimenti una frase per lo stato HTTP.
 * Mai «Edge Function returned a non-2xx status code».
 */
export function messaggioErroreAnalisi(corpo: unknown, stato?: number | null): string {
  const c = (corpo && typeof corpo === 'object' ? corpo : {}) as Record<string, unknown>;
  const errore = String(c.error ?? c.errore ?? '').trim();
  const cosaFare = String(c.cosa_fare ?? '').trim();
  const tecnico = /non-2xx|edge function|gemini|api key|not configured|status code|undefined|null|\bfailed\b|error:/i;
  if (errore && !tecnico.test(errore)) return cosaFare && !errore.includes(cosaFare) ? `${errore} ${cosaFare}` : errore;
  if (stato === 429) return 'Hai fatto molte analisi di fila. Aspetta un minuto e riprova.';
  if (stato === 401) return 'La sessione è scaduta. Esci e rientra, poi riprova.';
  if (stato === 403) return 'Questo video non risulta caricato da te. Caricalo di nuovo e riprova.';
  if (stato === 413) return `Il video è troppo grande. Il limite è ${MAX_VIDEO_MB} MB: caricalo di nuovo, lo comprimo io.`;
  if (stato === 504 || stato === 546) return 'L\'analisi ci ha messo troppo. Riprova con un reel più corto.';
  return 'L\'analisi non è riuscita. Riprova tra un minuto; se succede ancora con lo stesso file, esportalo di nuovo in MP4 dal telefono.';
}
