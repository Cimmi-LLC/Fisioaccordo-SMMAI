// Studi con più professioni (note revisione v6, priorità 3).
//
// Decisione di Attilio: gli studi con più professioni (fisioterapia,
// nutrizione, visite mediche…) non entrano nella prima consegna. Le note
// dicono «Se no: dirlo al primo avvio». Qui si riconosce lo studio con più
// professioni e si scrive l'avviso: una riga gentile, una volta, chiudibile.
// Niente blocchi.
//
// Si guardano solo i campi del Kit e della lettura del sito (nome, categorie,
// servizi, descrizione), non tutto il testo del sito: un articolo del blog
// che cita il nutrizionista non fa del fisioterapista uno studio con più
// professioni.
import { getProfession, isProfessionId } from '@/lib/brand/profession';

/** Una professione riconoscibile nei servizi, con il nome da usare nella frase. */
interface Famiglia {
  nome: string;
  /** Professioni vicine (fisioterapia e osteopatia…): una persona sola può farle tutte e due. */
  area: string;
  re: RegExp;
}

// Radici strette: «neurologica», «psicologico», «ortopedico» compaiono anche
// nei testi di un fisioterapista e non contano.
const FAMIGLIE: Famiglia[] = [
  { nome: 'fisioterapia', area: 'movimento', re: /\bfisioterap|\bfisio\b|\briabilitazion/i },
  { nome: 'osteopatia', area: 'movimento', re: /\bosteopat/i },
  { nome: 'chiropratica', area: 'movimento', re: /\bchiropra/i },
  { nome: 'allenamento', area: 'movimento', re: /\bpersonal[ -]?train|\bpreparat(?:ore|rice|ori) atletic|\bchinesiolog/i },
  { nome: 'nutrizione', area: 'nutrizione', re: /\bnutrizion|\bdietist|\bdietolog|\bpian[oi] alimentar|\beducazione alimentare/i },
  {
    nome: 'visite mediche',
    area: 'medicina',
    re: /\bvisit[ae] (?:medic|specialistic|ortopedic|fisiatric|cardiologic|ginecologic|endocrinologic|dermatologic|neurologic|reumatologic|urologic|angiologic|diabetologic)|\bfisiatr[ai]\b|\b(?:cardiolog|ginecolog|endocrinolog|gastroenterolog|neurolog|dermatolog|reumatolog|urolog|pneumolog|angiolog|diabetolog)[oaie]\b|\bmedic(?:o|ina) dello sport\b|\bmedici specialist/i,
  },
  { nome: 'psicologia', area: 'psicologia', re: /\bpsicolog[oaie]\b|\bpsicoterap/i },
  { nome: 'logopedia', area: 'logopedia', re: /\blogoped/i },
  { nome: 'podologia', area: 'podologia', re: /\bpodolog/i },
  { nome: 'ostetricia', area: 'ostetricia', re: /\bostetric(?:[ahe]\b|ia\b)/i },
  { nome: 'odontoiatria', area: 'odontoiatria', re: /\bdentist|\bodontoiatr/i },
  { nome: 'medicina estetica', area: 'estetica', re: /\bmedic(?:ina|o) estetic/i },
];

/** Parole con cui lo studio dice da solo di avere più professioni. */
const STUDIO_MISTO = /(?:^|[^\p{L}])(poliambulatori[oa]|centro medico|centri medici|polispecialistic[oa]|multispecialistic[oa]|studio associato|(?:team|équipe|equipe|centro|studio) multidisciplinare)(?!\p{L})/iu;

export interface CampiStudio {
  nome_business?: unknown;
  descrizione?: unknown;
  categorie?: unknown;
  servizi?: unknown;
}

export interface EsitoPiuProfessioni {
  piu: boolean;
  /** Professioni viste nei servizi, nell'ordine dell'elenco: «fisioterapia», «nutrizione»… */
  professioni: string[];
  /** La parola con cui lo studio si presenta, se c'è: «poliambulatorio». */
  parola: string | null;
}

const testo = (v: unknown): string => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').join(' · ') : typeof v === 'string' ? v : '');

/**
 * Lo studio sembra avere più professioni?
 * - si presenta come poliambulatorio, centro medico, studio associato, team multidisciplinare; oppure
 * - nei servizi ci sono professioni di aree diverse (fisioterapia e nutrizione, fisioterapia e visite mediche…); oppure
 * - professioni vicine (fisioterapia e osteopatia) con più professionisti con nome sul sito.
 * Più gruppi di campi (sito e Kit) si guardano insieme.
 */
export function piuProfessioni(gruppi: CampiStudio[], opzioni: { professionisti?: number; professione?: unknown } = {}): EsitoPiuProfessioni {
  const tutto = gruppi.flatMap((g) => [testo(g.nome_business), testo(g.descrizione), testo(g.categorie), testo(g.servizi)]).join(' · ');
  const parola = tutto.match(STUDIO_MISTO)?.[1]?.toLocaleLowerCase('it') ?? null;
  const trovate = FAMIGLIE.filter((f) => f.re.test(tutto));
  const professioni = trovate.map((f) => f.nome);
  const aree = new Set(trovate.map((f) => f.area));
  const professionisti = Number(opzioni.professionisti) || 0;
  const piu = opzioni.professione === 'poliambulatorio' || parola !== null || aree.size >= 2 || (trovate.length >= 2 && professionisti >= 2);
  return { piu, professioni, parola };
}

const elenco = (l: string[]): string => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`);

/**
 * Il testo dell'avviso, in frasi. La professione è quella scelta nel Kit
 * (o riconosciuta dal sito); senza, si rimanda alla scelta nel Kit.
 */
export function testoAvvisoPiuProfessioni(esito: EsitoPiuProfessioni, professione: unknown, professioneCustom?: unknown): { titolo: string; frasi: string[] } {
  const frasi: string[] = [];
  if (esito.professioni.length >= 2) frasi.push(`Sul sito vedo ${elenco(esito.professioni.slice(0, 4))}.`);
  else if (esito.parola) frasi.push(`${professione === 'poliambulatorio' ? 'Il centro' : 'Lo studio'} si presenta come ${esito.parola}.`);

  const custom = typeof professioneCustom === 'string' ? professioneCustom.trim() : '';
  if (professione === 'poliambulatorio') {
    // Revisione 15 (09/12/2026): il centro parla come centro e, tema per
    // tema, con le parole dello specialista che se ne occupa.
    frasi.push('Scrivo come centro: su ogni argomento parla lo specialista che se ne occupa, fra quelli dei servizi del Brand Kit.');
    frasi.push('Tieni i servizi del Brand Kit aggiornati e, prima di pubblicare, fai rileggere il contenuto a quello specialista.');
    return { titolo: 'Il tuo centro ha più professioni', frasi };
  } else if (isProfessionId(professione)) {
    const nome = professione === 'altro' ? custom : getProfession(professione).label;
    frasi.push(nome
      ? `Per ora scrivo come una professione sola, quella scelta nel Brand Kit: ${nome}.`
      : 'Per ora scrivo come una professione sola, quella che scegli nel Brand Kit.');
  } else {
    frasi.push('Per ora scrivo come una professione sola, quella che scegli nel Brand Kit.');
  }
  frasi.push('Gli argomenti delle altre professioni li tratto come servizi dello studio: prima di pubblicarli, falli rileggere a chi se ne occupa.');
  return { titolo: 'Il tuo studio sembra avere più professioni', frasi };
}

// Una volta sola: chiuso l'avviso per un brand (o per una bozza del primo
// avvio), non torna più. Il browser può non avere la memoria (finestra
// privata): allora l'avviso torna alla volta dopo, e va bene così.
const PREFISSO = 'smm:avviso-piu-professioni:';

export function avvisoChiuso(chiave: string): boolean {
  if (!chiave) return false;
  try { return localStorage.getItem(PREFISSO + chiave) === '1'; } catch { return false; }
}

export function chiudiAvviso(chiave: string): void {
  if (!chiave) return;
  try { localStorage.setItem(PREFISSO + chiave, '1'); } catch { /* niente memoria: pazienza */ }
}

/** Dopo il primo avvio la bozza diventa un brand: l'avviso chiuso resta chiuso. */
export function spostaAvvisoChiuso(da: string, a: string): void {
  if (!da || !a) return;
  try {
    if (localStorage.getItem(PREFISSO + da) === '1') localStorage.setItem(PREFISSO + a, '1');
    localStorage.removeItem(PREFISSO + da);
  } catch { /* niente memoria: pazienza */ }
}
