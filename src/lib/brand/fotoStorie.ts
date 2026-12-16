// Foto del brand sulle storie: prima quelle che c'entrano con il testo della
// storia, poi quella generica (ritratto, studio), mai la foto di un'altra
// parte del corpo, mai la stessa su due storie di fila.
//
// Note revisione v4 del reparto social (27/11/2026): con «Usa prima le mie
// foto, sempre» acceso, «Proteggi la tua spalla!» è uscita con la foto della
// gamba. assegnaFoto (fotoBrand.ts) con `sempre` considera adatte tutte le
// foto e usa per prime quelle mai usate, senza guardare il testo; con poche
// foto utili la stessa foto tornava anche su storie vicine.
//
// File PURO, specchiato in supabase/functions/_shared/brand/fotoStorie.ts
// (lo controlla mirrorSync.test.ts). Lo usa generate-carousel-images per il
// piano delle foto delle storie.

import { TAG_VOLTO, haTestoSopra, nonSiUsa, tagVisibili, type FotoPool } from './fotoBrand.ts';

/** Parti del corpo: una foto di una parte non va su una storia che parla di un'altra. */
export const DISTRETTI: Array<[string, RegExp]> = [
  ['collo', /\bcoll[oi]\b|\bcervical[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bneck\b/iu],
  ['schiena', /\bschien[a-zA-ZÀ-ÖØ-öø-ɏ]*|\blombar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\blombalgi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdorsal[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsciatic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcolonna\b|\bspine\b|\bback\b|\blower back\b/iu],
  ['spalla', /\bspall[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bshoulders?\b|\bcuffia dei rotatori\b/iu],
  ['ginocchio', /\bginocch[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bknees?\b|\bmenisc[a-zA-ZÀ-ÖØ-öø-ɏ]*|\brotul[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu],
  ['anca', /\banca\b|\bhips?\b|\bcoxartros[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu],
  ['gamba', /\bgamb[ae]\b|\blegs?\b|\bpolpacc[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcoscia\b|\bthigh\b|\bcalf\b/iu],
  ['piede', /\bpied[ei]\b|\bcavigli[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfascite\b|\btallon[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfeet\b|\bfoot\b|\bankles?\b/iu],
  ['braccio', /\bbracci[oa]\b|\bgomit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpols[oi]\b|\bepicondil[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btunnel carpale\b|\barms?\b|\belbows?\b|\bwrists?\b/iu],
  ['testa', /\bmal di testa\b|\bcefale[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bemicrani[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmandibol[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmascell[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bheadache\b|\bjaw\b/iu],
];

/** Foto «generica» dello studio: ritratto, team, ambiente. Va bene su qualunque storia. */
const GENERICA = /\britratt[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bportrait\b|\bprimo piano\b|\bstudio\b|\bambulatori[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bclinic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\breception\b|\bsala d'attesa\b|\bwaiting room\b|\bteam\b|\bstaff\b|\bsorrid[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsmil[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdottor[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdoctor\b|\bfisioterapist[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bphysiotherapist\b|\bosteopat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bnutrizionist[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcamice\b|\bscrivania\b|\bdesk\b|\boffice\b/iu;

const VUOTE = new Set(['della', 'delle', 'dello', 'degli', 'nella', 'nelle', 'questo', 'questa', 'quando', 'come', 'cosa', 'sono', 'anche', 'molto', 'tutto', 'tutti', 'perché', 'perche', 'dopo', 'prima', 'sempre', 'ogni', 'your', 'with', 'from', 'that', 'this', 'what', 'tuoi', 'tuo', 'tua', 'tue']);

// Parole che stanno su quasi ogni foto e quasi ogni storia di uno studio: da
// sole non dicono che la foto c'entra. Revisione v5: «Cosa fare in caso di
// vertigini» è uscita con la foto del trattamento alla gamba, legata alla
// storia solo da «trattamento / treatment».
const GENERICHE_DI_MESTIERE = new Set([
  'trattamento', 'trattamenti', 'treatment', 'terapia', 'terapie', 'therapy', 'fisioterapia', 'physiotherapy', 'physical',
  'fisioterapista', 'physiotherapist', 'paziente', 'pazienti', 'patient', 'dolore', 'dolori', 'pain', 'salute', 'health',
  'esercizio', 'esercizi', 'exercise', 'exercises', 'studio', 'visita', 'seduta', 'sedute', 'session', 'benessere', 'wellness',
  'corpo', 'body', 'woman', 'donna', 'uomo', 'person', 'persona', 'people',
]);

function parole(testo: string): string[] {
  return String(testo || '')
    .toLocaleLowerCase('it')
    .split(/[^a-zA-ZÀ-ÖØ-öø-ɏ]+/u)
    .filter((w) => w.length >= 4 && !VUOTE.has(w) && !GENERICHE_DI_MESTIERE.has(w));
}

/** Parti del corpo nominate in un testo. */
export function distrettiIn(testo: string): Set<string> {
  const t = String(testo || '');
  return new Set(DISTRETTI.filter(([, re]) => re.test(t)).map(([nome]) => nome));
}

function testoFoto(f: FotoPool): string {
  return [...tagVisibili(f.tags), f.caption || ''].join(' · ');
}

/** Parole in comune (la stessa parola o la stessa radice di 5 lettere: spalla/spalle). */
function comuni(a: string[], b: string[]): number {
  const radici = new Set(b.map((w) => (w.length >= 5 ? w.slice(0, 5) : w)));
  const esatte = new Set(b);
  let n = 0;
  for (const w of new Set(a)) if (esatte.has(w) || (w.length >= 5 && radici.has(w.slice(0, 5)))) n++;
  return n;
}

export type GiudizioFoto = { punti: number; conflitto: boolean; generica: boolean; neutra: boolean };

/**
 * Quanto una foto c'entra con il testo di una storia. Una foto che mostra una
 * parte del corpo va solo su una storia che parla di quella parte (v5: la
 * gamba sulla storia delle vertigini, che non nomina nessuna parte del corpo).
 */
export function giudicaFoto(foto: FotoPool, testoStoria: string): GiudizioFoto {
  const tf = testoFoto(foto);
  const dS = distrettiIn(testoStoria);
  const dF = distrettiIn(tf);
  const stessi = [...dS].filter((d) => dF.has(d)).length;
  const conflitto = dF.size > 0 && stessi === 0;
  const punti = conflitto ? 0 : stessi * 3 + comuni(parole(testoStoria), parole(tf));
  const generica = dF.size === 0 && (GENERICA.test(tf) || (foto.tags || []).includes(TAG_VOLTO));
  return { punti, conflitto, generica, neutra: dF.size === 0 };
}

/**
 * Spartisce le foto del brand fra le storie di una generazione (un testo per
 * storia con foto, nell'ordine in cui si vedono).
 *
 * Per ogni storia, in quest'ordine:
 * 1. le foto che c'entrano (stessa parte del corpo o parole in comune);
 * 2. con `sempre`: la foto generica (ritratto, studio, team);
 * 3. con `sempre`: una foto senza parti del corpo.
 * Mai una foto con testo sopra, mai la foto di un'altra parte del corpo, mai
 * la stessa foto sulla storia subito prima o subito dopo. Dentro ogni gruppo
 * vince la meno usata, poi quella che c'entra di più. Se non resta niente la
 * storia resta senza foto del brand (immagine generata o stock).
 * Le storie con meno foto adatte scelgono per prime.
 */
export function assegnaFotoStorie(pool: FotoPool[], testiStorie: string[], sempre: boolean): Array<string | null> {
  // Revisione 16 (note v9): fuori anche le foto segnalate come piccole.
  const pulite = (pool || []).filter((p) => p && p.url && !nonSiUsa(p.tags));
  const n = (testiStorie || []).length;
  const scelta: number[] = new Array(n).fill(-1);
  if (pulite.length === 0 || n === 0) return scelta.map(() => null);
  const giudizi = testiStorie.map((t) => pulite.map((f) => giudicaFoto(f, t)));
  const gruppi = giudizi.map((riga) => {
    const rilevanti = riga.map((g, j) => (!g.conflitto && g.punti > 0 ? j : -1)).filter((j) => j >= 0);
    if (!sempre) return [rilevanti];
    const generiche = riga.map((g, j) => (g.generica && !rilevanti.includes(j) ? j : -1)).filter((j) => j >= 0);
    const neutre = riga.map((g, j) => (g.neutra && !g.generica && !rilevanti.includes(j) ? j : -1)).filter((j) => j >= 0);
    return [rilevanti, generiche, neutre];
  });
  const usi: number[] = new Array(pulite.length).fill(0);
  const ordine = [...Array(n).keys()].sort((a, b) => gruppi[a][0].length - gruppi[b][0].length || a - b);
  for (const i of ordine) {
    const vicine = new Set([i > 0 ? scelta[i - 1] : -1, i < n - 1 ? scelta[i + 1] : -1]);
    for (const gruppo of gruppi[i]) {
      const candidate = gruppo.filter((j) => !vicine.has(j));
      if (candidate.length === 0) continue;
      candidate.sort((a, b) => usi[a] - usi[b] || giudizi[i][b].punti - giudizi[i][a].punti || a - b);
      scelta[i] = candidate[0];
      usi[candidate[0]]++;
      break;
    }
  }
  return scelta.map((j) => (j >= 0 ? pulite[j].url : null));
}
