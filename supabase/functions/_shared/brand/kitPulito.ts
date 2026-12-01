// Brand Kit senza promesse (note revisione v4 del reparto social, 27/11/2026).
//
// Il filtro fermava le promesse nei testi in uscita, ma il Brand Kit preso dal
// sito ne era pieno: descrizione «risoluzione efficace e duratura del
// problema», vantaggi «Riduzione del numero di sedute», CTA «Risolvi i tuoi
// dolori cervicali: prenota una visita», tema «Storie di successo dei
// pazienti». Qui le stesse regole del semaforo si passano sui campi del Kit:
// - nell'analisi del sito (analyze-brand) le frasi si riscrivono o si tolgono
//   prima di arrivare al Kit;
// - nel Kit già salvato si segnano in giallo con la proposta pronta.
//
// File PURO, specchiato in supabase/functions/_shared/brand/kitPulito.ts.

import { claimSanitari } from './metodoCopy.ts';
import { promozioniSanitarie, alSingolare } from './semaforo.ts';

export type CampoKit = 'descrizione' | 'mission' | 'identita_core' | 'vantaggi_competitivi' | 'cta_suggerite' | 'temi_chiave';

export const CAMPI_TESTO: CampoKit[] = ['descrizione', 'mission', 'identita_core'];
export const CAMPI_LISTA: CampoKit[] = ['vantaggi_competitivi', 'cta_suggerite', 'temi_chiave'];

export const ETICHETTE_CAMPI: Record<CampoKit, string> = {
  descrizione: 'Descrizione',
  mission: 'Mission',
  identita_core: 'Identità core',
  vantaggi_competitivi: 'Vantaggi competitivi',
  cta_suggerite: 'Call to action',
  temi_chiave: 'Temi chiave',
};

/** CTA di riserva quando tutte quelle del sito erano promesse. */
export const CTA_DI_RISERVA = ['Prenota una valutazione', 'Scrivici per informazioni'];

/** Tema che sostituisce «storie di successo», «prima e dopo» e simili. */
export const TEMA_AL_POSTO_DEGLI_ESITI = 'Cosa succede durante la prima visita';

// Temi che portano a raccontare esiti dei pazienti: in un post diventano promesse.
const TEMI_ESITI = /\bstori[ae]\s+di\s+successo\b|\bcas[oi]\s+di\s+successo\b|\bprima\s+e\s+dopo\b|\bprima\s*\/\s*dopo\b|\bbefore\s*(?:and|&|\/)?\s*after\b|\btestimonianz\p{L}*|\brisultati\s+(?:dei|delle|ottenuti|raggiunti)\b|\bpazienti\s+guarit\p{L}*|\btrasformazion\p{L}*\s+dei\s+pazienti\b/iu;

/** Perché la frase va riscritta; vuoto se va bene. */
export function motiviPromessa(frase: string, campo?: CampoKit): string[] {
  const t = String(frase || '');
  const motivi = claimSanitari(t).map((c) => `${c.cosa} («${c.frase}»)`);
  if (promozioniSanitarie(t).length > 0) motivi.push('messaggio promozionale (prezzo, sconto, gratis o scadenza)');
  if (campo === 'temi_chiave') {
    const m = t.match(TEMI_ESITI);
    if (m) motivi.push(`porta a raccontare esiti dei pazienti («${m[0].trim()}»)`);
  }
  return [...new Set(motivi)];
}

function maiuscola(s: string): string {
  return s ? s.charAt(0).toLocaleUpperCase('it') + s.slice(1) : s;
}

function contaParole(s: string): number {
  return s.split(/\s+/).filter(Boolean).length;
}

// Dove si può tagliare la parte con la promessa: «Fisioterapia manuale per una
// risoluzione duratura» → «Fisioterapia manuale».
const CODA = /\s+(?=(?:per|con|così\s+da|in\s+modo\s+da|grazie\s+a|fino\s+a|che\s+(?:ti|vi)\s+(?:aiuta|permette|consente))\s)/iu;

/**
 * La frase senza la parte che promette, se ne resta abbastanza; stringa vuota
 * se non si salva niente (la proposta è togliere la voce).
 */
export function propostaSenzaPromessa(frase: string, campo: CampoKit, opz: { persona?: string } = {}): string {
  const t = String(frase || '').trim();
  if (!t) return '';
  if (campo === 'temi_chiave' && TEMI_ESITI.test(t)) return TEMA_AL_POSTO_DEGLI_ESITI;
  const fine = /[.!?]$/.test(t) && CAMPI_TESTO.includes(campo) ? t.slice(-1) : '';
  const corpo = fine ? t.slice(0, -1) : t;
  const pezzi = corpo.split(/\s*[:;–—]\s*|\s+-\s+|,\s+/u).map((s) => s.trim()).filter(Boolean);
  const tenuti: string[] = [];
  for (const p of pezzi) {
    if (motiviPromessa(p, campo).length === 0) { tenuti.push(p); continue; }
    const testa = p.split(CODA)[0].trim();
    if (testa !== p && contaParole(testa) >= 2 && motiviPromessa(testa, campo).length === 0) tenuti.push(testa);
  }
  let r = tenuti.join(', ').trim();
  if (r && motiviPromessa(r, campo).length > 0) r = '';
  if (!r && campo === 'cta_suggerite') r = CTA_DI_RISERVA[0];
  if (!r) return '';
  r = maiuscola(r) + fine;
  if (campo === 'cta_suggerite' && opz.persona === 'io') r = alSingolare(r);
  return r;
}

export interface FraseDaRiscrivere {
  campo: CampoKit;
  /** Posizione della voce nella lista, o della frase nel testo. */
  indice: number;
  /** Le parole esatte nel Kit (voce intera o frase del testo). */
  frase: string;
  motivi: string[];
  /** Come dirla; vuota = togliere la voce o la frase. */
  proposta: string;
}

function frasiDelTesto(t: string): string[] {
  return String(t || '').match(/[^.!?\n]+[.!?]*/gu) || [];
}

/** Le frasi del Kit da riscrivere, con la proposta pronta. Solo per i profili sanitari. */
export function frasiDaRiscrivere(kit: Partial<Record<CampoKit, unknown>>, opz: { sanitario: boolean; persona?: string }): FraseDaRiscrivere[] {
  if (!opz.sanitario) return [];
  const out: FraseDaRiscrivere[] = [];
  for (const campo of CAMPI_TESTO) {
    frasiDelTesto(String(kit[campo] ?? '')).forEach((f, indice) => {
      const frase = f.trim();
      const motivi = motiviPromessa(frase, campo);
      if (frase && motivi.length) out.push({ campo, indice, frase, motivi, proposta: propostaSenzaPromessa(frase, campo, opz) });
    });
  }
  for (const campo of CAMPI_LISTA) {
    const lista = Array.isArray(kit[campo]) ? (kit[campo] as unknown[]) : [];
    lista.forEach((v, indice) => {
      const frase = String(v ?? '').trim();
      const motivi = motiviPromessa(frase, campo);
      if (frase && motivi.length) out.push({ campo, indice, frase, motivi, proposta: propostaSenzaPromessa(frase, campo, opz) });
    });
  }
  return out;
}

/**
 * Il valore del campo con la frase sostituita dalla proposta (o tolta se la
 * proposta è vuota). Nelle liste una proposta già presente non si duplica.
 */
export function applicaRiscrittura(valore: unknown, voce: FraseDaRiscrivere, nuova: string = voce.proposta): string | string[] {
  if (CAMPI_LISTA.includes(voce.campo)) {
    const lista = (Array.isArray(valore) ? valore : []).map((v) => String(v ?? ''));
    const i = lista[voce.indice]?.trim() === voce.frase ? voce.indice : lista.findIndex((v) => v.trim() === voce.frase);
    if (i < 0) return lista;
    const n = nuova.trim();
    if (!n || lista.some((v, j) => j !== i && v.trim().toLocaleLowerCase('it') === n.toLocaleLowerCase('it'))) return lista.filter((_, j) => j !== i);
    return lista.map((v, j) => (j === i ? n : v));
  }
  const testo = String(valore ?? '');
  const pos = testo.indexOf(voce.frase);
  if (pos < 0) return testo;
  const sost = nuova.trim();
  return (testo.slice(0, pos) + sost + testo.slice(pos + voce.frase.length)).replace(/[ \t]{2,}/g, ' ').replace(/^\s+/, '').trim();
}

/**
 * Il profilo letto dal sito senza promesse: ogni frase gialla si sostituisce
 * con la proposta o si toglie. Le CTA seguono la persona di scrittura.
 * Ritorna anche le frasi cambiate, per il registro.
 */
export function kitSenzaPromesse<T extends Record<string, unknown>>(profilo: T, opz: { sanitario: boolean; persona?: string }): { profilo: T; cambiate: string[] } {
  const p: Record<string, unknown> = { ...profilo };
  const persona = opz.persona ?? (typeof p.persona_scrittura === 'string' ? p.persona_scrittura : undefined);
  const cambiate: string[] = [];
  if (opz.sanitario) {
    // Dall'ultima alla prima: gli indici delle liste restano validi.
    const voci = frasiDaRiscrivere(p as Partial<Record<CampoKit, unknown>>, { sanitario: true, persona }).reverse();
    for (const v of voci) {
      p[v.campo] = applicaRiscrittura(p[v.campo], v);
      cambiate.push(`${ETICHETTE_CAMPI[v.campo]}: «${v.frase}»${v.proposta ? ` → «${v.proposta}»` : ' (tolta)'}`);
    }
    if (Array.isArray(p.cta_suggerite) && p.cta_suggerite.length === 0) p.cta_suggerite = [...CTA_DI_RISERVA];
  }
  if (persona === 'io' && Array.isArray(p.cta_suggerite)) {
    p.cta_suggerite = (p.cta_suggerite as unknown[]).map((c) => alSingolare(String(c ?? '')));
  }
  return { profilo: p as T, cambiate: cambiate.reverse() };
}
