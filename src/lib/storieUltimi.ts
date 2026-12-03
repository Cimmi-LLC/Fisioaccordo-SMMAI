// Storie: gli ultimi contenuti del brand (caroselli, post, reel, storie).
//
// Revisione v4 (27/11/2026), riga 4: un carosello diceva «meno stretching, più
// forza» e il giorno dopo le storie proponevano lo stretching del collo. Ora
// il prompt delle storie riceve gli ultimi contenuti (regolaUltimiContenuti
// del semaforo comune) e ogni storia passa da due controlli:
// - giaDetto del semaforo comune (stesso titolo o stessa apertura);
// - smentisceUltimi, qui: la storia propone proprio quello che un contenuto
//   recente diceva di fare meno o di non fare.

import type { ContenutoPrecedente, Voce } from './brand/semaforo';
import { ultimiContenuti } from './brand/postCaroselli';
import { ultimiDaArchivio } from './brand/copioneReel';

type RigaStorico = { title?: unknown; topic?: unknown; created_at?: unknown; preview?: unknown; metadata?: unknown; generation_type?: unknown };
type RigaLotto = { id?: unknown; created_at?: unknown; source_meta?: unknown; stories?: unknown; source_type?: unknown };
type RigaReel = { title?: unknown; content_text?: unknown; created_at?: unknown };

/**
 * Gli ultimi contenuti da passare al prompt e al semaforo: caroselli e post
 * dallo storico, lotti di storie (tranne quello che si sta guardando, che non
 * si confronta con sé stesso) e reel dall'archivio. Al massimo 14.
 */
export function unisciUltimi(
  storico: RigaStorico[] | null | undefined,
  lotti: RigaLotto[] | null | undefined,
  reel: RigaReel[] | null | undefined,
  opz: { escludiLotto?: string | null } = {},
): ContenutoPrecedente[] {
  const altriLotti = (Array.isArray(lotti) ? lotti : []).filter((b) => !opz.escludiLotto || b?.id !== opz.escludiLotto).slice(0, 4);
  const base = ultimiContenuti(Array.isArray(storico) ? storico : [], altriLotti, 10);
  const daReel = ultimiDaArchivio(Array.isArray(reel) ? reel : []).slice(0, 4);
  return [...base, ...daReel];
}

const NEGA_PRIMA = /(?:^|[^\p{L}])(?:meno|non|niente|senza|basta|stop|evita|evitare|smetti|smettere|addio|mai)\s+(?:(?:più|di|con|lo|la|il|i|gli|le|l'|allo|alla|al|agli|alle|fare|fa|usare|serve|servono|basta|bastano|troppo|troppa|tanto|tanta)\s+){0,3}$/iu;

// Quello che un contenuto recente dice di fare meno o di non fare.
const SCONSIGLIATO: RegExp[] = [
  /(?:^|[^\p{L}])meno\s+(?:(?:lo|la|il|i|gli|le|l')\s*)?(\p{L}{5,})/giu,
  /(?:^|[^\p{L}])(?:basta|stop|addio|niente)\s+(?:(?:con|a|al|allo|alla|agli|alle|il|lo|la|i|gli|le|l')\s*)?(\p{L}{5,})/giu,
  /(?:^|[^\p{L}])(?:smetti|smettila|evita)\s+(?:di\s+fare\s+|di\s+|con\s+)?(?:(?:il|lo|la|i|gli|le|l')\s*)?(\p{L}{5,})/giu,
  /(?:^|[^\p{L}])non\s+(?:serve|servono|basta|bastano|funziona|funzionano|aiuta|aiutano|risolve|risolvono)\s+(?:(?:il|lo|la|i|gli|le|l'|fare)\s*)?(\p{L}{5,})/giu,
  /(?:^|[^\p{L}])(?:il|lo|la|i|gli|le|l')\s*(\p{L}{5,})(?:\s+\p{L}+)?\s+non\s+(?:serve|servono|basta|bastano|funziona|funzionano|aiuta|aiutano|risolve|risolvono)(?![\p{L}])/giu,
];

// Parole troppo generiche per dire che due contenuti si contraddicono.
const GENERICHE = new Set(['dolore', 'dolori', 'tempo', 'fastidio', 'problema', 'problemi', 'esercizi', 'esercizio', 'movimento', 'movimenti', 'pazienti', 'persone', 'sedute', 'giorni', 'settimane', 'minuti', 'volte', 'cervicale', 'schiena', 'collo', 'spalla', 'ginocchio', 'testa', 'corpo', 'paura', 'stress', 'cose', 'questo', 'quello', 'tutto', 'sempre']);

const radice = (w: string) => w.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it').slice(0, 6);

/** Le cose che un contenuto dice di fare meno o di non fare («meno stretching» → «stretching»). */
export function coseSconsigliate(testo: string): string[] {
  const t = String(testo || '');
  const out: string[] = [];
  for (const re of SCONSIGLIATO) {
    re.lastIndex = 0;
    for (const m of t.matchAll(re)) {
      const w = String(m[1] || '').toLocaleLowerCase('it');
      if (w && !GENERICHE.has(w) && !out.includes(w)) out.push(w);
    }
  }
  return out;
}

function fraseCon(t: string, i: number): string {
  const inizio = Math.max(t.lastIndexOf('.', i - 1), t.lastIndexOf('!', i - 1), t.lastIndexOf('?', i - 1), t.lastIndexOf('\n', i - 1)) + 1;
  const resto = t.slice(i).search(/[.!?\n]/u);
  const fine = resto >= 0 ? i + resto + (/[.!?]/u.test(t.charAt(i + resto)) ? 1 : 0) : t.length;
  return t.slice(inizio, fine).trim();
}

/**
 * La storia propone quello che un contenuto recente sconsigliava: voce «Già
 * detto» con il contenuto e la data. Se anche la storia lo dice al negativo
 * («meno stretching») è coerente e non si segna.
 */
export function smentisceUltimi(testoStoria: string, ultimi: ContenutoPrecedente[] | null | undefined): Voce[] {
  const t = String(testoStoria || '');
  const voci: Voce[] = [];
  for (const u of Array.isArray(ultimi) ? ultimi : []) {
    const fonte = [u.titolo, u.tesi, u.gancio].filter(Boolean).join('\n');
    for (const cosa of coseSconsigliate(fonte)) {
      const r = radice(cosa);
      const re = new RegExp(`(?:^|[^\\p{L}])(${r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\p{L}*)`, 'giu');
      for (const m of t.normalize('NFD').replace(/\p{M}/gu, '').matchAll(re)) {
        const i = (m.index || 0) + m[0].length - m[1].length;
        if (NEGA_PRIMA.test(t.slice(Math.max(0, i - 40), i))) continue;
        const nome = u.titolo || u.gancio || 'un contenuto recente';
        voci.push({
          tipo: 'gia_detto',
          frase: fraseCon(t, i),
          perche: `Propone «${t.slice(i, i + m[1].length)}», ma «${nome}»${u.quando ? ` (${u.quando})` : ''} diceva di farne meno: chi segue il profilo legge due cose opposte.`,
          proposta: 'Resta coerente con quello che hai già pubblicato, oppure spiega cosa cambia in questo caso.',
        });
        break;
      }
    }
  }
  return voci.slice(0, 2);
}
