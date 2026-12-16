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
// Revisione v5 (02/12/2026): «la proposta taglia la frase e non la ricuce»
// (Mission proposta «Offrire una fisioterapia altamente specializzata e
// aggiornata, le vertigini e problematiche correlate, migliorando…») e non
// erano segnalati il vantaggio «Elevato numero di recensioni positive» e il
// tema «Terapia manuale: come funziona e perché è efficace per il tuo
// benessere». Ora: i vanti che il paziente non può verificare e l'efficacia
// promessa sono gialli; la proposta veloce di un testo tiene solo pezzi interi
// (mai il resto di un elenco dopo il pezzo tolto); nel Kit la frase intera la
// riscrive il modello e si rilegge qui prima di mostrarla (kitRiscrittura.ts).
//
// Revisione v6 (03/12/2026): dall'importazione del sito passavano il vantaggio
// «recensioni verificate» (sul sito "verificate" non c'era) e la descrizione
// con «senza dolore». Ora sono gialli anche questi; le regole valgono per ogni
// voce che arriva dal sito, servizi compresi, e l'analisi dice quali frasi ha
// riscritto (campo, frase, proposta), così la finestra le mostra voce per voce.
//
// File PURO, specchiato in supabase/functions/_shared/brand/kitPulito.ts.

import { claimSanitari } from './metodoCopy.ts';
import { promozioniSanitarie, alSingolare } from './semaforo.ts';

export type CampoKit = 'descrizione' | 'mission' | 'identita_core' | 'vantaggi_competitivi' | 'cta_suggerite' | 'temi_chiave' | 'servizi';

export const CAMPI_TESTO: CampoKit[] = ['descrizione', 'mission', 'identita_core'];
export const CAMPI_LISTA: CampoKit[] = ['vantaggi_competitivi', 'cta_suggerite', 'temi_chiave', 'servizi'];

export const ETICHETTE_CAMPI: Record<CampoKit, string> = {
  descrizione: 'Descrizione',
  mission: 'Mission',
  identita_core: 'Identità core',
  vantaggi_competitivi: 'Vantaggi competitivi',
  cta_suggerite: 'Call to action',
  temi_chiave: 'Temi chiave',
  servizi: 'Servizi',
};

/** CTA di riserva quando tutte quelle del sito erano promesse. */
export const CTA_DI_RISERVA = ['Prenota una valutazione', 'Scrivici per informazioni'];

/** Tema che sostituisce «storie di successo», «prima e dopo» e simili. */
export const TEMA_AL_POSTO_DEGLI_ESITI = 'Cosa succede durante la prima visita';

// Temi che portano a raccontare esiti dei pazienti: in un post diventano promesse.
const TEMI_ESITI = /\bstori[ae]\s+di\s+successo\b|\bcas[oi]\s+di\s+successo\b|\bprima\s+e\s+dopo\b|\bprima\s*\/\s*dopo\b|\bbefore\s*(?:and|&|\/)?\s*after\b|\btestimonianz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\brisultati\s+(?:dei|delle|ottenuti|raggiunti)\b|\bpazienti\s+guarit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btrasformazion[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+dei\s+pazienti\b/iu;

// Vanti che il paziente non può verificare: recensioni «positive» senza un
// numero e una fonte, pazienti soddisfatti, «il migliore», «leader».
const VANTI = /\brecensioni\s+(?:tutte\s+)?(?:verificat|certificat|garantit)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\belevat[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+numero\s+di\s+(?:recensioni|pazienti|clienti)(?:\s+(?:positiv|eccellent|ottim|soddisfatt)[a-zA-ZÀ-ÖØ-öø-ɏ]*)?|\b(?:tantissim[a-zA-ZÀ-ÖØ-öø-ɏ]*|moltissim[a-zA-ZÀ-ÖØ-öø-ɏ]*|numeros[a-zA-ZÀ-ÖØ-öø-ɏ]*|centinaia\s+di|migliaia\s+di)\s+(?:recensioni|pazienti|clienti)|\brecensioni\s+(?:tutte\s+|molto\s+)?(?:positiv[a-zA-ZÀ-ÖØ-öø-ɏ]*|eccellent[a-zA-ZÀ-ÖØ-öø-ɏ]*|ottim[a-zA-ZÀ-ÖØ-öø-ɏ]*|entusiast[a-zA-ZÀ-ÖØ-öø-ɏ]*|a\s+(?:5|cinque)\s+stelle)|\b(?:pazienti|clienti)\s+(?:sempre\s+|tutti\s+)?(?:soddisfatt|felic|content|entusiast)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\b(?:il|lo|la|i|gli|le)\s+miglior[ei]?(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\bnumero\s+(?:uno|1)(?![a-zA-ZÀ-ÖØ-öø-ɏ\p{N}])|\bleader(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\beccellenza(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

// Efficacia promessa: «perché è efficace», «un trattamento efficace».
const EFFICACIA = /\befficac[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfunzion(?:a|ano)\s+davvero(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

// Promessa che non farà male (revisione v6): «tornare a muoversi senza dolore»,
// «trattamenti indolori». Chi legge capisce che il dolore passa.
const SENZA_DOLORE = /\bsenza\s+(?:alcun\s+|nessun\s+|pi[uù]\s+|il\s+|i\s+)?(?:dolor[a-zA-ZÀ-ÖØ-öø-ɏ]*|male(?![a-zA-ZÀ-ÖØ-öø-ɏ])|fastidi[a-zA-ZÀ-ÖØ-öø-ɏ]*|sofferenz[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\bindolor[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu;

// Revisione v7: la nuova analisi del sito proponeva la CTA «Contattaci senza
// impegno»: è una formula da venditore (toglie un impegno che una visita
// sanitaria non chiede). Si tiene l'invito, si toglie la formula.
const SENZA_IMPEGNO = /\s*,?\s*(?:e\s+)?(?:senza\s+(?:alcun\s+|nessun\s+)?impegn[a-zA-ZÀ-ÖØ-öø-ɏ]*|nessun\s+impegn[a-zA-ZÀ-ÖØ-öø-ɏ]*|zero\s+impegn[a-zA-ZÀ-ÖØ-öø-ɏ]*)/iu;

// Riscritture fisse che salvano la frase intera invece di tagliarla:
// «come funziona e perché è efficace per il tuo benessere» → «come funziona e
// quando si usa».
// Revisione del 03/12/2026: senza la riscrittura del modello la Mission del
// test v5 («…mirata alla risoluzione definitiva della cervicalgia, le
// vertigini e problematiche correlate…») perdeva la nicchia. Si tiene per chi
// è il lavoro e si toglie la promessa: «…, per chi soffre di cervicalgia,
// vertigini e problematiche correlate».
const SENZA_ARTICOLI = (elenco: string) =>
  elenco.replace(/(^|,\s*|\s+e\s+)(?:il|lo|la|i|gli|le|l['’])\s*/giu, '$1');
const RICUCITURE: [RegExp, string | ((...m: string[]) => string)][] = [
  // «Contattaci senza impegno» → «Contattaci».
  [new RegExp(SENZA_IMPEGNO.source, 'giu'), ''],
  // «Recensioni verificate su Google» → «Recensioni su Google».
  [/\b(recensioni)\s+(?:tutte\s+)?(?:verificat|certificat|garantit)[a-zA-ZÀ-ÖØ-öø-ɏ]*/giu, '$1'],
  // «… per tornare a muoverti senza dolore» → «… per tornare a muoverti».
  [/\s*,?\s+(?:e\s+)?senza\s+(?:alcun\s+|nessun\s+|pi[uù]\s+|il\s+|i\s+)?(?:dolor[a-zA-ZÀ-ÖØ-öø-ɏ]*|male(?![a-zA-ZÀ-ÖØ-öø-ɏ])|fastidi[a-zA-ZÀ-ÖØ-öø-ɏ]*|sofferenz[a-zA-ZÀ-ÖØ-öø-ɏ]*)/giu, ''],
  [/\bperch[ée]\s+(?:è|e'|sono)\s+(?:così\s+|davvero\s+|molto\s+|tanto\s+)?efficac[a-zA-ZÀ-ÖØ-öø-ɏ]*(?:\s+(?:per|nel|nella|nei|nelle|contro|sul|sulla|sui)\s+[^,.;:!?]*)?/iu, 'quando si usa'],
  [/\b(?:mirat|finalizzat|orientat|dedicat|volt)[oaie]\s+(?:alla|al|a)\s+(?:(?:risoluzion|guarigion|eliminazion|soluzion|scomparsa|cura)[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+(?:(?:definitiv|complet|duratur|total|rapid|veloc)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+)?(?:della|del|dello|dei|degli|delle|di|dall['’]|della?)\s*([^.;:!?]*?)(?=,\s+(?:migliorand|garantend|assicurand|restituend|ridonand)[a-zA-ZÀ-ÖØ-öø-ɏ]*|[.;:!?]|$)/iu,
    (_t: string, elenco: string) => `per chi soffre di ${SENZA_ARTICOLI(elenco.trim())}`],
  [/,\s+(?:migliorand|garantend|assicurand|restituend|ridonand)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+[^.;:!?]*/iu, ''],
];

/** La frase con le riscritture fisse (vuota se nessuna si applica). */
function ricucita(frase: string): string {
  let r = frase;
  // deno-lint-ignore no-explicit-any
  for (const [re, con] of RICUCITURE) r = r.replace(re, con as any);
  return r === frase ? '' : r.replace(/[ \t]{2,}/g, ' ').trim();
}

/** Perché la frase va riscritta; vuoto se va bene. */
export function motiviPromessa(frase: string, campo?: CampoKit): string[] {
  const t = String(frase || '');
  const motivi = claimSanitari(t).map((c) => `${c.cosa} («${c.frase}»)`);
  if (promozioniSanitarie(t).length > 0) motivi.push('messaggio promozionale (prezzo, sconto, gratis o scadenza)');
  const vanto = t.match(VANTI);
  if (vanto) motivi.push(`vanto che il paziente non può verificare («${vanto[0].trim()}»): se è vero, scrivi il numero e dove si legge`);
  const efficacia = t.match(EFFICACIA);
  if (efficacia) motivi.push(`efficacia promessa («${efficacia[0].trim()}»)`);
  const impegno = t.match(SENZA_IMPEGNO);
  if (impegno) motivi.push(`formula da venditore («${impegno[0].replace(/^[\s,]+/u, '').trim()}»): un sanitario invita a informarsi, senza formule di vendita`);
  const dolore = t.match(SENZA_DOLORE);
  if (dolore) motivi.push(`promette che non farà male o che il dolore passa («${dolore[0].trim()}»)`);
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
 *
 * Nei testi (descrizione, mission, identità) si tengono solo pezzi interi: dopo
 * un pezzo tolto, i pezzi attaccati con la virgola sono il resto dello stesso
 * elenco e cadono anche loro, altrimenti la frase resta zoppa (revisione v5).
 */
export function propostaSenzaPromessa(frase: string, campo: CampoKit, opz: { persona?: string } = {}): string {
  const t = String(frase || '').trim();
  if (!t) return '';
  if (campo === 'temi_chiave' && TEMI_ESITI.test(t)) return TEMA_AL_POSTO_DEGLI_ESITI;
  const intera = ricucita(t);
  if (intera && motiviPromessa(intera, campo).length === 0) {
    const r = maiuscola(intera);
    return campo === 'cta_suggerite' && opz.persona === 'io' ? alSingolare(r) : r;
  }
  const testo = CAMPI_TESTO.includes(campo);
  const fine = /[.!?]$/.test(t) && testo ? t.slice(-1) : '';
  const corpo = fine ? t.slice(0, -1) : t;
  // [pezzo, separatore, pezzo, separatore, …]
  const parti = corpo.split(/(\s*[:;–—]\s*|\s+-\s+|,\s+)/u);
  let r = '';
  let restoDiElenco = false;
  for (let i = 0; i < parti.length; i += 2) {
    const p = (parti[i] || '').trim();
    const sep = i > 0 ? parti[i - 1] : '';
    const virgola = sep.trim() === ',';
    if (!virgola) restoDiElenco = false;
    if (!p) continue;
    if (testo && restoDiElenco && virgola) continue;
    let tenuto = '';
    if (motiviPromessa(p, campo).length === 0) tenuto = p;
    else {
      const testa = p.split(CODA)[0].trim();
      if (testa !== p && contaParole(testa) >= 2 && motiviPromessa(testa, campo).length === 0) tenuto = testa;
      restoDiElenco = true;
    }
    if (!tenuto) continue;
    r += r ? (testo ? sep : ', ') + tenuto : tenuto;
  }
  r = r.trim();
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
export interface FraseRiscritta {
  campo: CampoKit;
  /** Le parole del sito. */
  frase: string;
  /** Come è entrata nel Kit; vuota = tolta. */
  proposta: string;
  motivi: string[];
}

export function kitSenzaPromesse<T extends Record<string, unknown>>(profilo: T, opz: { sanitario: boolean; persona?: string }): { profilo: T; cambiate: string[]; riscritte: FraseRiscritta[] } {
  const p: Record<string, unknown> = { ...profilo };
  const persona = opz.persona ?? (typeof p.persona_scrittura === 'string' ? p.persona_scrittura : undefined);
  const cambiate: string[] = [];
  const riscritte: FraseRiscritta[] = [];
  if (opz.sanitario) {
    // Dall'ultima alla prima: gli indici delle liste restano validi.
    const voci = frasiDaRiscrivere(p as Partial<Record<CampoKit, unknown>>, { sanitario: true, persona }).reverse();
    for (const v of voci) {
      p[v.campo] = applicaRiscrittura(p[v.campo], v);
      cambiate.push(`${ETICHETTE_CAMPI[v.campo]}: «${v.frase}»${v.proposta ? ` → «${v.proposta}»` : ' (tolta)'}`);
      riscritte.push({ campo: v.campo, frase: v.frase, proposta: v.proposta, motivi: v.motivi });
    }
    if (Array.isArray(p.cta_suggerite) && p.cta_suggerite.length === 0) p.cta_suggerite = [...CTA_DI_RISERVA];
  }
  if (persona === 'io' && Array.isArray(p.cta_suggerite)) {
    p.cta_suggerite = (p.cta_suggerite as unknown[]).map((c) => alSingolare(String(c ?? '')));
  }
  return { profilo: p as T, cambiate: cambiate.reverse(), riscritte: riscritte.reverse() };
}
