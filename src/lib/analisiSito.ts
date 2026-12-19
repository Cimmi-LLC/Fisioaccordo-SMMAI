// Cosa porta nel Brand Kit l'analisi di un sito (note revisione v6, 03/12/2026).
//
// «Lascia fuori cose che sul sito ci sono: la città, indirizzo, telefono,
// WhatsApp e orari», «la persona resta "Io"», «l'anteprima della finestra
// tronca con i puntini», e dal sito passavano promesse e vanti senza essere
// segnati. Qui, senza rete:
// - il risultato dell'analisi con contatti, fatti dello studio e persona letti
//   dal sito, e le regole del Kit passate su ogni voce prima di mostrarla;
// - le voci della finestra di confronto (valore di adesso e valore del sito,
//   interi) con le note gialle;
// - le modifiche da portare nel modulo per le voci spuntate.
import { kitSenzaPromesse, frasiDaRiscrivere, CAMPI_TESTO, CAMPI_LISTA, ETICHETTE_CAMPI, type CampoKit, type FraseRiscritta } from '@/lib/brand/kitPulito';
import { contattiDalSito, fattiDalSito, unisciFatti, personaDalTesto, alPlurale, testoDelSito, sediDelSito, sedeIndicata, contattiPerSede, fattiSenzaAltreSedi, type ContattiSito, type DatiGrezziSito, type SedeSito } from '@/lib/brand/datiDelSito';
import { stessaSostanza } from '@/lib/brand/analisiStabile';
import { logoDaProporre } from '@/lib/brand/logoDaSito';
import { siteGroundedColors } from '@/lib/siteColors';
import type { BrandProfile } from '@/types/brand';

export interface PersonaProposta {
  valore: 'io' | 'noi';
  /** Perché: le parole del sito, o «dall'analisi del sito». */
  motivo: string;
}

export interface SiteAnalysis {
  url: string;
  /** Il profilo letto dal sito: liste già senza promesse, testi come li scrive il sito. */
  profile: Record<string, any>;
  /** Colori trovati nel sito, dal più caratterizzante. */
  siteColors: string[];
  contatti: ContattiSito;
  /** «Fatti dello studio» scritti con quello che il sito dichiara. */
  fatti: string;
  persona: PersonaProposta | null;
  /** Professionisti con nome trovati sul sito («Dott. …»): serve all'avviso degli studi con più professioni. */
  professionisti?: number;
  /** Note gialle per voce: frasi riscritte (liste) o da riscrivere nel Kit (testi). */
  note: Partial<Record<ChiaveVoce, string[]>>;
  /** Testi con frasi da riscrivere: se si portano nel Kit compare il riquadro giallo. */
  testiDaRiscrivere: CampoKit[];
  /**
   * Le sedi dichiarate dal sito, solo quando sono più d'una (catene, centri
   * con più sedi): allora città, indirizzo, telefono e orari sono quelli
   * della sede scelta, e senza scelta restano vuoti.
   */
  sedi?: SedeSito[];
  /** La sede scelta (posto nell'elenco), o null se non è stata scelta. */
  sedeScelta?: number | null;
  /** I contatti letti dal sito prima di scegliere la sede. */
  contattiSito?: ContattiSito;
}

export type ChiaveVoce = 'logo' | 'colori' | 'nome_business' | 'persona' | 'citta' | 'fatti_studio' | 'descrizione'
  | 'servizi' | 'target_pazienti' | 'vantaggi_competitivi' | 'mission' | 'temi_chiave' | 'cta_suggerite' | 'categorie';

export const VOCI: Array<{ chiave: ChiaveVoce; etichetta: string }> = [
  { chiave: 'logo', etichetta: 'Logo' },
  { chiave: 'colori', etichetta: 'Colori' },
  { chiave: 'nome_business', etichetta: 'Nome' },
  { chiave: 'persona', etichetta: 'Persona di scrittura' },
  { chiave: 'citta', etichetta: 'Città' },
  { chiave: 'fatti_studio', etichetta: 'Fatti dello studio' },
  { chiave: 'descrizione', etichetta: 'Descrizione' },
  { chiave: 'servizi', etichetta: 'Servizi' },
  { chiave: 'target_pazienti', etichetta: 'Target' },
  { chiave: 'vantaggi_competitivi', etichetta: 'Vantaggi competitivi' },
  { chiave: 'mission', etichetta: 'Mission' },
  { chiave: 'temi_chiave', etichetta: 'Temi chiave' },
  { chiave: 'cta_suggerite', etichetta: 'Call to action' },
  { chiave: 'categorie', etichetta: 'Categorie' },
];

export const ETICHETTA_PERSONA: Record<'io' | 'noi', string> = { io: 'Io (singolare)', noi: 'Noi (plurale)' };

const HEX = /^#[0-9a-f]{6}$/i;
const vuoto = (v: unknown) => v == null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === '');
const lista = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean) : []);

/**
 * Il risultato dell'analisi pronto per la finestra e per l'onboarding.
 * `testiDalSito`: i testi originali del sito, se la funzione di analisi li
 * manda (dalla revisione v6); con quella vecchia valgono quelli del profilo.
 */
export function risultatoAnalisi(a: {
  url: string;
  scrape: DatiGrezziSito & { logoUrl?: unknown; logoDataUrl?: unknown; cssColors?: unknown };
  brandProfile: Record<string, any>;
  testiDalSito?: Partial<Record<string, unknown>> | null;
  /** Le frasi che la funzione di analisi ha già riscritto (dalla revisione v6). */
  riscritte?: FraseRiscritta[] | null;
}): SiteAnalysis {
  const grezzo: Record<string, any> = { ...a.brandProfile };
  for (const campo of CAMPI_TESTO) {
    const originale = a.testiDalSito?.[campo];
    if (typeof originale === 'string' && originale.trim()) grezzo[campo] = originale;
  }

  // Persona: prima come parla il sito, poi la proposta del modello.
  const daTesto = personaDalTesto(testoDelSito(a.scrape));
  const delModello = grezzo.persona_scrittura === 'io' || grezzo.persona_scrittura === 'noi' ? grezzo.persona_scrittura : null;
  const valore = daTesto.persona ?? delModello;
  const persona: PersonaProposta | null = valore
    ? {
      valore,
      motivo: daTesto.persona
        ? `Il sito scrive ${daTesto.indizi.map((i) => (/professionisti con nome$/.test(i) ? i : `«${i}»`)).join(', ')}.`
        : 'Proposta dall\'analisi del sito.',
    }
    : null;
  if (persona) grezzo.persona_scrittura = persona.valore;

  const sanitario = String(grezzo.professione || '') !== 'altro';
  const note: Partial<Record<ChiaveVoce, string[]>> = {};
  const aggiungi = (k: ChiaveVoce, n: string) => { (note[k] ||= []).push(n); };

  // Liste: riscritte qui (servizi, vantaggi, temi, CTA), con la nota di cosa è cambiato.
  const soloListe = Object.fromEntries(CAMPI_LISTA.map((c) => [c, lista(grezzo[c])]));
  const pulite = kitSenzaPromesse({ ...soloListe, persona_scrittura: grezzo.persona_scrittura }, { sanitario, persona: grezzo.persona_scrittura });
  for (const c of CAMPI_LISTA) grezzo[c] = (pulite.profilo as Record<string, unknown>)[c];
  const giaRiscritte = (Array.isArray(a.riscritte) ? a.riscritte : []).filter((r) => CAMPI_LISTA.includes(r?.campo));
  for (const r of [...giaRiscritte, ...pulite.riscritte]) {
    aggiungi(r.campo as ChiaveVoce, r.proposta
      ? `Sul sito: «${r.frase}». Riscritta: «${r.proposta}», perché ${r.motivi[0] || 'prometteva un risultato'}.`
      : `Sul sito: «${r.frase}». Tolta, perché ${r.motivi[0] || 'prometteva un risultato'}.`);
  }
  // CTA con la persona proposta: «Chiamaci» per «Noi», «Chiamami» per «Io» (al singolare ci pensa già kitSenzaPromesse).
  if (grezzo.persona_scrittura === 'noi') grezzo.cta_suggerite = lista(grezzo.cta_suggerite).map((c) => alPlurale(c));

  // Testi: la frase resta quella del sito e si segna; nel Kit la riscrive il modello, intera.
  const testiDaRiscrivere: CampoKit[] = [];
  for (const v of frasiDaRiscrivere(Object.fromEntries(CAMPI_TESTO.map((c) => [c, grezzo[c]])), { sanitario })) {
    if (!testiDaRiscrivere.includes(v.campo)) testiDaRiscrivere.push(v.campo);
    aggiungi(v.campo as ChiaveVoce, `Da riscrivere: «${v.frase}» (${v.motivi[0]}). Se la porti nel Brand Kit, te la riscrivo nel riquadro giallo.`);
  }

  // Contatti e fatti dello studio. Con più sedi sul sito valgono quelli della
  // sede indicata dalla pagina (titolo o indirizzo), altrimenti si sceglie.
  const contattiSito = contattiDalSito(a.scrape, {
    citta: grezzo.citta, indirizzo: grezzo.indirizzo, telefono: grezzo.telefono, whatsapp: grezzo.whatsapp, orari: grezzo.orari,
  });
  const lette = sediDelSito(a.scrape);
  const sedi = lette.length > 1 ? lette : [];
  const sedeScelta = sedi.length ? sedeIndicata(sedi, { titolo: a.scrape?.title, url: a.url }) : null;
  const contatti = contattiPerSede(contattiSito, sedi, sedeScelta);
  grezzo.citta = contatti.citta;
  const fatti = fattiDalSito(contatti);

  // Colori ancorati al sito; logo dal profilo o, se manca, dalla lettura del sito.
  const siteColors = lista(a.scrape?.cssColors);
  Object.assign(grezzo, siteGroundedColors(grezzo, siteColors, { primario: '', secondario: '', terziario: '' }));
  // Revisione v7: il logo copiato dal sito (data URL) al posto del link, se è
  // lo stesso logo: le storie, disegnate nel browser, non possono disegnare
  // un'immagine collegata da un altro sito.
  grezzo.logo_url = logoDaProporre(grezzo.logo_url, a.scrape);

  return {
    url: a.url, profile: grezzo, siteColors, contatti, fatti, persona, professionisti: daTesto.professionisti, note, testiDaRiscrivere,
    ...(sedi.length ? { sedi, sedeScelta, contattiSito } : {}),
  };
}

/** Vero se il sito dichiara più sedi: c'è una sede da scegliere. */
export function haPiuSedi(r: SiteAnalysis | null | undefined): boolean {
  return !!r && Array.isArray(r.sedi) && r.sedi.length > 1;
}

/**
 * La stessa analisi con i contatti di un'altra sede (o di nessuna, con null):
 * cambiano città, contatti e «Fatti dello studio», il resto resta com'è.
 */
export function conLaSede(r: SiteAnalysis, indice: number | null): SiteAnalysis {
  if (!haPiuSedi(r) || !r.contattiSito) return r;
  const sedeScelta = indice != null && indice >= 0 && indice < r.sedi!.length ? indice : null;
  const contatti = contattiPerSede(r.contattiSito, r.sedi!, sedeScelta);
  return { ...r, sedeScelta, contatti, fatti: fattiDalSito(contatti), profile: { ...r.profile, citta: contatti.citta } };
}

/** La sede da proporre per un Kit che ha già la sua città: quella della città del Kit. */
export function sedeDelKit(r: SiteAnalysis | null | undefined, citta: unknown): number | null {
  if (!haPiuSedi(r)) return null;
  return r!.sedeScelta ?? sedeIndicata(r!.sedi!, { citta });
}

export interface VoceConfronto {
  chiave: ChiaveVoce;
  etichetta: string;
  /** Valore nel Kit adesso (colori: tre hex; logo: url; persona: etichetta). */
  ora: string | string[];
  /** Valore che arriva dal sito, intero. */
  dalSito: string | string[];
  note: string[];
}

function valoreDalSito(r: SiteAnalysis, current: BrandProfile, k: ChiaveVoce): string | string[] {
  const p = r.profile;
  switch (k) {
    case 'logo': return String(p.logo_url || '');
    case 'colori': return [p.colore_primario, p.colore_secondario, p.colore_terziario].map((c) => String(c || ''));
    case 'persona': return r.persona ? r.persona.valore : '';
    case 'fatti_studio': return r.fatti ? unisciFatti(fattiDelKit(r, current).testo, r.fatti) : '';
    default: return Array.isArray(p[k]) ? lista(p[k]) : String(p[k] ?? '').trim();
  }
}

/**
 * I fatti già nel Kit, senza le righe con indirizzo o telefono di un'altra
 * sede quando la sede è stata scelta (un Kit fatto quando si prendeva la
 * prima sede scritta sul sito).
 */
function fattiDelKit(r: SiteAnalysis, current: BrandProfile): { testo: string; tolte: string[] } {
  if (!haPiuSedi(r) || r.sedeScelta == null) return { testo: String(current.fatti_studio ?? ''), tolte: [] };
  return fattiSenzaAltreSedi(current.fatti_studio, r.sedi!, r.sedeScelta);
}

function valoreOra(current: BrandProfile, k: ChiaveVoce): string | string[] {
  switch (k) {
    case 'logo': return current.logo_url || '';
    case 'colori': return [current.colore_primario, current.colore_secondario, current.colore_terziario];
    case 'persona': return current.persona_scrittura || '';
    default: {
      const v = (current as unknown as Record<string, unknown>)[k];
      return Array.isArray(v) ? lista(v) : String(v ?? '').trim();
    }
  }
}

/**
 * Voci scritte dal modello con parole sue: due analisi dello stesso sito
 * possono dirle in modo diverso. Revisione v7 (08/12/2026): «due analisi
 * dello stesso sito danno testi diversi (mission e descrizione riscritte da
 * capo)»: se dicono le stesse cose di quelle del Kit non si propongono.
 * Logo, colori, persona, città e fatti dello studio si leggono dal sito senza
 * modello: lì vale ogni differenza.
 */
const VOCI_A_PAROLE: ReadonlyArray<ChiaveVoce> = [
  'nome_business', 'descrizione', 'servizi', 'target_pazienti', 'vantaggi_competitivi', 'mission', 'temi_chiave', 'cta_suggerite', 'categorie',
];

/** Vero se la voce ha un valore dal sito diverso solo nelle parole da quello del Kit. */
function soloRiformulata(chiave: ChiaveVoce, dalSito: string | string[], ora: string | string[]): boolean {
  return VOCI_A_PAROLE.includes(chiave) && stessaSostanza(dalSito, ora);
}

/** Le voci da proporre: c'è un valore dal sito ed è diverso davvero da quello di adesso. */
export function vociDelConfronto(r: SiteAnalysis | null, current: BrandProfile): VoceConfronto[] {
  if (!r) return [];
  const out: VoceConfronto[] = [];
  for (const { chiave, etichetta } of VOCI) {
    const dalSito = valoreDalSito(r, current, chiave);
    const ora = valoreOra(current, chiave);
    if (chiave === 'colori') {
      if (!(dalSito as string[]).some((c) => HEX.test(c))) continue;
    } else if (vuoto(dalSito)) continue;
    if (JSON.stringify(dalSito) === JSON.stringify(ora)) continue;
    if (soloRiformulata(chiave, dalSito, ora)) continue;
    const note = [...(r.note[chiave] || [])];
    if (chiave === 'persona' && r.persona) note.unshift(r.persona.motivo);
    if (chiave === 'fatti_studio' && !vuoto(current.fatti_studio)) {
      const tolte = fattiDelKit(r, current).tolte;
      note.unshift(tolte.length
        ? `Tolgo ${tolte.length === 1 ? 'la riga' : 'le righe'} di un'altra sede: ${tolte.map((x) => `«${x}»`).join(', ')}. Il resto che hai scritto resta.`
        : 'Quello che hai già scritto resta: aggiungo solo le righe nuove.');
    }
    out.push({ chiave, etichetta, ora, dalSito, note });
  }
  return out;
}

/**
 * Le voci che il sito dice come il Kit, con altre parole: non si propongono,
 * ma la finestra lo dice (etichette, nell'ordine della finestra).
 */
export function vociSoloRiformulate(r: SiteAnalysis | null, current: BrandProfile): string[] {
  if (!r) return [];
  return VOCI.filter(({ chiave }) => {
    const dalSito = valoreDalSito(r, current, chiave);
    const ora = valoreOra(current, chiave);
    return !vuoto(dalSito) && JSON.stringify(dalSito) !== JSON.stringify(ora) && soloRiformulata(chiave, dalSito, ora);
  }).map(({ etichetta }) => etichetta);
}

/** Le modifiche da portare nel modulo per le voci spuntate. */
export function modificheDalleVoci(r: SiteAnalysis, current: BrandProfile, scelte: ChiaveVoce[]): Partial<BrandProfile> {
  const p = r.profile;
  const patch: Record<string, unknown> = {};
  for (const k of scelte) {
    if (k === 'colori') {
      if (HEX.test(p.colore_primario || '')) patch.colore_primario = p.colore_primario;
      if (HEX.test(p.colore_secondario || '')) patch.colore_secondario = p.colore_secondario;
      if (HEX.test(p.colore_terziario || '')) patch.colore_terziario = p.colore_terziario;
    } else if (k === 'logo') patch.logo_url = String(p.logo_url || '');
    else if (k === 'persona') { if (r.persona) patch.persona_scrittura = r.persona.valore; }
    else patch[k] = valoreDalSito(r, current, k);
  }
  return patch as Partial<BrandProfile>;
}

/** Le voci di testo scelte che hanno frasi da riscrivere (per l'avviso dopo l'importazione). */
export function testiScelteDaRiscrivere(r: SiteAnalysis, scelte: ChiaveVoce[]): string[] {
  return r.testiDaRiscrivere.filter((c) => scelte.includes(c as ChiaveVoce)).map((c) => ETICHETTE_CAMPI[c]);
}
