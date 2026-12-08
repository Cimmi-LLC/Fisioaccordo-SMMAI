// Criteri fissi del punteggio di Analisi post (revisione v7, 08/12/2026).
//
// Note v7: «lo stesso video di prova ha preso 9 il 3/12 e 6 l'8/12». Il
// modello dava i punti di ogni voce a sentimento, da 0 al massimo, con
// temperatura 0,7. Ora per ogni voce sceglie un livello (A, B, C, D) con una
// descrizione fissa, e i punti del livello li mette il codice: lo stesso
// video cade nello stesso livello molto più spesso di quanto prenda lo stesso
// numero. La temperatura di analyze-viral-post è scesa a 0,1.
//
// Modulo puro, usato da analyze-viral-post (prompt e conto dei punti) e da
// src/lib/analisiPost.ts (voci della pagina). Lo specchio in
// supabase/functions/_shared/brand/criteriPunteggio.ts è identico
// (src/lib/brand/__tests__/mirrorSync.test.ts).

export type Livello = 'A' | 'B' | 'C' | 'D';

export interface VoceDelPunteggio {
  chiave: string;
  voce: string;
  max: number;
  /** Cosa misura, in una riga (si vede nella pagina). */
  misura: string;
  /** Dal migliore al peggiore: i punti di A sono il massimo della voce. */
  livelli: Record<Livello, { punti: number; quando: string }>;
}

export const LIVELLI: Livello[] = ['A', 'B', 'C', 'D'];

/** Le voci: la somma dei massimi fa 100; un reel medio (tutto B) fa 70. */
export const VOCI_DEL_PUNTEGGIO: VoceDelPunteggio[] = [
  {
    chiave: 'gancio', voce: 'Gancio', max: 25,
    misura: 'se i primi 3 secondi fermano lo scorrimento (parole, immagine, testo a schermo)',
    livelli: {
      A: { punti: 25, quando: 'nei primi 3 secondi parole, immagine e testo a schermo dicono insieme il problema o il risultato di chi guarda' },
      B: { punti: 18, quando: 'c\'è un gancio chiaro, ma in una forma sola (solo parlato o solo testo) oppure arriva dopo il terzo secondo' },
      C: { punti: 10, quando: 'l\'inizio presenta chi parla o l\'argomento in generale, senza un motivo per restare' },
      D: { punti: 3, quando: 'nessun gancio: saluti, logo, introduzione lunga' },
    },
  },
  {
    chiave: 'chiarezza', voce: 'Chiarezza del messaggio', max: 20,
    misura: 'se si capisce subito di cosa parla e cosa ci guadagna chi guarda',
    livelli: {
      A: { punti: 20, quando: 'entro 5 secondi si capisce di cosa parla e cosa ci guadagna chi guarda; un messaggio solo' },
      B: { punti: 14, quando: 'l\'argomento si capisce, ma il guadagno per chi guarda arriva tardi o resta vago' },
      C: { punti: 8, quando: 'più messaggi mescolati, o parole tecniche non spiegate' },
      D: { punti: 2, quando: 'non si capisce di cosa parla' },
    },
  },
  {
    chiave: 'ritmo', voce: 'Ritmo e montaggio', max: 20,
    misura: 'tagli, cambi di inquadratura, pause: se tiene l\'attenzione fino alla fine',
    livelli: {
      A: { punti: 20, quando: 'qualcosa cambia (taglio, inquadratura, testo) almeno ogni 3 secondi, nessuna pausa vuota, durata giusta per quello che dice' },
      B: { punti: 14, quando: 'ritmo buono con uno o due momenti lenti' },
      C: { punti: 8, quando: 'inquadratura ferma a lungo o pause vuote ripetute' },
      D: { punti: 2, quando: 'lento dall\'inizio alla fine' },
    },
  },
  {
    chiave: 'testi_audio', voce: 'Testi a schermo e audio', max: 15,
    misura: 'se si segue anche senza audio e se voce e musica si sentono bene',
    livelli: {
      A: { punti: 15, quando: 'si segue tutto anche senza audio (sottotitoli o testi delle frasi chiave) e la voce si sente pulita' },
      B: { punti: 10, quando: 'testi solo in parte, o audio con qualche disturbo' },
      C: { punti: 5, quando: 'senza audio non si capisce, o la musica copre la voce' },
      D: { punti: 1, quando: 'né testi né audio comprensibile' },
    },
  },
  {
    chiave: 'chiusura', voce: 'Chiusura', max: 10,
    misura: 'se alla fine dice una cosa sola da fare (commentare, salvare, scrivere)',
    livelli: {
      A: { punti: 10, quando: 'alla fine chiede una sola azione precisa (commentare una parola, salvare, scrivere)' },
      B: { punti: 7, quando: 'chiede un\'azione, ma generica o più di una' },
      C: { punti: 3, quando: 'chiude il discorso senza chiedere niente' },
      D: { punti: 0, quando: 'finisce di colpo' },
    },
  },
  {
    chiave: 'credibilita', voce: 'Credibilità', max: 10,
    misura: 'se chi parla è credibile: esempi concreti, niente promesse esagerate',
    livelli: {
      A: { punti: 10, quando: 'esempi concreti, dati o una dimostrazione; si capisce chi parla; nessuna promessa' },
      B: { punti: 7, quando: 'concreto, ma senza esempi o senza dire chi parla' },
      C: { punti: 3, quando: 'affermazioni generiche' },
      D: { punti: 0, quando: 'promesse esagerate o affermazioni false' },
    },
  },
];

function piana(s: unknown): string {
  return String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** La voce del punteggio da chiave o nome («gancio», «Ritmo e montaggio»), o null. */
export function voceDelPunteggio(x: unknown): VoceDelPunteggio | null {
  const k = piana(x);
  if (!k) return null;
  return VOCI_DEL_PUNTEGGIO.find((v) => piana(v.chiave) === k || piana(v.voce) === k || k.startsWith(piana(v.voce).split(' ')[0])) || null;
}

/** «A», «b», «Livello C» → la lettera; altrimenti null. */
export function livelloDa(x: unknown): Livello | null {
  const m = String(x ?? '').trim().toUpperCase().match(/^(?:LIVELLO\s+)?([ABCD])\b/);
  return m ? (m[1] as Livello) : null;
}

/**
 * I punti di una voce: dal livello scelto, se c'è; altrimenti il numero dato
 * dal modello, dentro il massimo (risposte di prima della revisione v7).
 */
export function puntiDellaVoce(v: VoceDelPunteggio, risposta: { livello?: unknown; punti?: unknown } | null | undefined): number | null {
  const l = livelloDa(risposta?.livello);
  if (l) return v.livelli[l].punti;
  const n = Number(String(risposta?.punti ?? '').replace(',', '.'));
  if (risposta?.punti == null || String(risposta.punti).trim() === '' || !Number.isFinite(n)) return null;
  return Math.max(0, Math.min(v.max, Math.round(n)));
}

/** Il blocco del prompt con i criteri fissi, voce per voce. */
export function criteriPerIlPrompt(): string {
  const righe = VOCI_DEL_PUNTEGGIO.map((v) => [
    `${v.voce} (chiave "${v.chiave}", massimo ${v.max}): ${v.misura}.`,
    ...LIVELLI.map((l) => `  ${l} = ${v.livelli[l].quando}.`),
  ].join('\n'));
  return `=== CRITERI FISSI DEL PUNTEGGIO ===
Per ogni voce scegli UN livello, A, B, C o D, con queste descrizioni: i punti li conta il sistema dal livello. Scegli il livello che descrive il reel com'è, non come potrebbe essere. Se sei fra due livelli, scegli quello più basso. Lo stesso reel deve prendere sempre gli stessi livelli.
${righe.join('\n')}`;
}
