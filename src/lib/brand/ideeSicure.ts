// Idee sicure per Trend e Analisi competitor, e il testo del Brand Kit che
// serve da «fonte» al semaforo dei copioni di Video virali.
//
// Note revisione v4 del reparto social (27/11/2026):
//   - Trend: «Storie di successo: "Ho ritrovato il sonno grazie alla
//     fisioterapia"», «Regala benessere a Natale: il voucher fisioterapia»,
//     «sollievo rapido ed efficace»; temi senza un dato dietro; pavimento
//     pelvico proposto senza dire che non è fra i servizi del Kit,
//     criptovalute ignorate senza dirlo; campo aperto su «fisioterapia e
//     riabilitazione» anche con un Kit su cervicale e vertigini.
//   - Competitor: «Storie di successo dei pazienti», «il viaggio di un
//     paziente dalla difficoltà al recupero», «sviluppare un metodo
//     proprietario», «collaborazioni con marchi di cuscini cervicali».
//
// File PURO, specchiato in supabase/functions/_shared/brand/ideeSicure.ts
// (vedi mirrorSync.test): importa solo file specchiati, con l'estensione .ts.

import { claimSanitari } from './metodoCopy.ts';
import { consigliAssoluti, esitiInRecensione, promozioniSanitarie, temaFuoriMestiere } from './semaforo.ts';
import { argomentoVideo, type AnalisiVideo } from './virali.ts';

/** I campi del Brand Kit che servono qui (riga di `brands` letta con select('*')). */
export type KitPerIdee = {
  nome_business?: string | null;
  descrizione?: string | null;
  mission?: string | null;
  identita_core?: string | null;
  target_pazienti?: string | null;
  servizi?: unknown;
  categorie?: unknown;
  temi_chiave?: unknown;
  vantaggi_competitivi?: unknown;
  cta_suggerite?: unknown;
  /** Colonna in una migrazione non ancora applicata: può mancare. */
  fatti_studio?: string | null;
};

function lista(v: unknown): string[] {
  return Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean) : [];
}

function riga(etichetta: string, v: unknown): string {
  const t = Array.isArray(v) ? lista(v).join(', ') : String(v ?? '').trim();
  return t ? `${etichetta}: ${t}` : '';
}

/**
 * Il Brand Kit come testo: è la «fonte» del semaforo (i numeri che stanno qui
 * non sono inventati) e il confronto per i temi fuori mestiere.
 */
export function testoDelKit(b: KitPerIdee | null | undefined): string {
  if (!b) return '';
  return [
    riga('Studio', b.nome_business),
    riga('Descrizione', b.descrizione),
    riga('Mission', b.mission),
    riga('Identità', b.identita_core),
    riga('Pazienti', b.target_pazienti),
    riga('Servizi', b.servizi),
    riga('Categorie', b.categorie),
    riga('Temi', b.temi_chiave),
    riga('Vantaggi', b.vantaggi_competitivi),
    riga('Inviti', b.cta_suggerite),
    riga('Fatti dello studio', b.fatti_studio),
  ].filter(Boolean).join('\n');
}

const CATEGORIE_GENERICHE = /^(?:salute e benessere|studio professionale)$/i;

/**
 * La nicchia del Kit per il campo dei Trend: prima i temi, poi i servizi,
 * poi le categorie specifiche («cervicale e vertigini»); se il Kit non ha
 * niente, il settore della professione.
 */
export function nicchiaDelKit(b: KitPerIdee | null | undefined, ripiego: string): string {
  const temi = lista(b?.temi_chiave);
  const servizi = lista(b?.servizi);
  const categorie = lista(b?.categorie).filter((c) => !CATEGORIE_GENERICHE.test(c));
  const scelte = (temi.length ? temi : servizi.length ? servizi : categorie)
    .slice(0, 2)
    .map((s) => (s.length > 40 ? s.slice(0, 40).replace(/\s+\S*$/, '') : s))
    .map((s) => s.charAt(0).toLocaleLowerCase('it') + s.slice(1));
  return scelte.length ? scelte.join(' e ') : ripiego;
}

// ── Parole per confrontare un tema col Kit ──

const VUOTE = new Set([
  'come', 'cosa', 'perche', 'quando', 'dove', 'della', 'delle', 'degli', 'dello', 'nella', 'nelle', 'sulla', 'sulle', 'alla', 'alle',
  'questo', 'questa', 'quale', 'quali', 'anche', 'sono', 'ogni', 'tutti', 'tutto', 'senza', 'dopo', 'prima', 'durante', 'mentre',
  'dolore', 'dolori', 'male', 'salute', 'benessere', 'esercizi', 'esercizio', 'consigli', 'consiglio', 'studio', 'trattamento',
  'trattamenti', 'terapia', 'terapie', 'fisioterapia', 'fisioterapista', 'riabilitazione', 'movimento', 'prevenzione', 'idee', 'temi',
  'tema', 'post', 'reel', 'video', 'pazienti', 'paziente', 'persone', 'vita', 'giorno', 'giorni', 'modo', 'cause', 'causa', 'sintomi',
  'with', 'your', 'that', 'this', 'from', 'pain', 'what', 'when', 'have',
]);

/** Radici di 5 lettere delle parole che contano (vertigine/vertigini → «verti»). */
function radici(s: unknown): string[] {
  return [...new Set(
    String(s ?? '')
      .normalize('NFD').replace(/\p{M}/gu, '')
      .toLocaleLowerCase('it')
      .split(/[^\p{L}]+/u)
      .filter((w) => w.length >= 4 && !VUOTE.has(w))
      .map((w) => w.slice(0, 5)),
  )];
}

/**
 * Vero se il tema chiesto non ha nessuna parola in comune con servizi,
 * categorie, temi e descrizione del Kit («pavimento pelvico» per un Kit su
 * cervicale e vertigini). Un tema generico («fisioterapia») non è fuori.
 */
export function temaFuoriDaiServizi(tema: string, b: KitPerIdee | null | undefined): boolean {
  const T = radici(tema);
  if (T.length === 0 || !b) return false;
  const K = new Set(radici([lista(b.servizi).join(' '), lista(b.categorie).join(' '), lista(b.temi_chiave).join(' '), b.descrizione, b.target_pazienti].join(' ')));
  if (K.size === 0) return false;
  return !T.some((r) => K.has(r));
}

/** La riga di avviso sopra i risultati, o null se il tema va bene. */
export function avvisoTema(tema: string, b: KitPerIdee | null | undefined, mestiere = ''): string | null {
  const t = String(tema || '').trim();
  if (!t) return null;
  if (temaFuoriMestiere(t, `${mestiere}\n${testoDelKit(b)}`)) {
    return `«${t}» non c'entra con il tuo lavoro: qui sotto trovi temi presi dal tuo Brand Kit.`;
  }
  if (temaFuoriDaiServizi(t, b)) {
    return `«${t}» non è fra i servizi del tuo Brand Kit: le idee sono in tema, ma pubblicale solo se lo tratti davvero (oppure aggiungilo al Kit).`;
  }
  return null;
}

// ── Idee che un sanitario non può pubblicare ──

const PROMESSE_IN_PIU = /\bsollievo\s+(?:rapido|veloce|immediato|garantito|duraturo)\b|\brisultat[oi]\s+(?:rapid[oi]|velo(?:ce|ci)|garantit[oi]|immediat[oi]|sicur[oi])\b|\brapido\s+ed\s+efficace\b/iu;
const TESTIMONIANZE = /\bstori[ae]\s+di\s+successo\b|\bcas[oi]\s+di\s+successo\b|\btestimonianz\p{L}*|\bho\s+ritrovat\p{L}*|\bgrazie\s+a(?:lla|l|i|gli|lle|llo)?\s+(?:fisioterap\p{L}*|osteopat\p{L}*|trattament\p{L}*|sedut\p{L}*|nostr\p{L}*|percors\p{L}*)|\bprima\s+e\s+dopo\b|\bbefore\s*(?:and|&)\s*after\b|\bviaggio\s+di\s+un\s+paziente\b|\bdalla\s+difficolt\p{L}*\s+al\s+recupero\b|\brecensioni?\s+(?:dei|di)\s+pazienti\b|\bpazient\p{L}*\s+soddisfatt\p{L}*/iu;
const REGALI = /\bvoucher\b|\bbuon[oi]\s+regalo\b|\bgift\s*card\b|\bcard\s+regalo\b|\bregala\p{L}*\b|\bidea\s+regalo\b|\bpacchett\p{L}*\b/iu;
const MARCHI = /\bcollaborazion\p{L}*\s+con\s+(?:marchi|brand|aziende|negozi|produttori)\b|\bsponsorizzazion\p{L}*|\bpartnership\s+con\b|\bcodice\s+sconto\b|\baffiliazion\p{L}*|\bmarch[io]\s+di\s+(?:cuscini|materassi|integratori|plantari|scarpe)\b|\bprodott[oi]\s+consigliat[oi]\b/iu;
const METODO = /\bmetodo\s+(?:proprietario|esclusivo|brevettato|unico\s+al\s+mondo|miracoloso)\b/iu;

/** Regola per i prompt di Trend e Competitor (si aggiunge a REGOLA_CLAIM e REGOLA_SEMAFORO). */
export const REGOLA_IDEE = `=== IDEE CHE UN SANITARIO PUÒ PUBBLICARE ===
- Niente storie di successo, testimonianze, casi di pazienti o «prima e dopo»: racconta cosa succede in visita, per chi è, cosa si può fare.
- Niente voucher, buoni regalo, pacchetti o idee regalo; niente collaborazioni con marchi, prodotti consigliati o codici sconto.
- Niente «metodo esclusivo» o «proprietario», niente «sollievo rapido», «risultati veloci» o «rapido ed efficace».`;

/**
 * Il motivo per cui un'idea non si propone a un professionista sanitario,
 * o null se va bene. Per chi non è sanitario non si scarta niente.
 */
export function ideaDaScartare(testo: string, opz: { sanitario: boolean }): string | null {
  if (!opz.sanitario) return null;
  const t = String(testo || '');
  if (claimSanitari(t).length > 0 || PROMESSE_IN_PIU.test(t)) return 'promette un risultato';
  if (TESTIMONIANZE.test(t) || esitiInRecensione(t).length > 0) return "racconta l'esito di un paziente";
  if (REGALI.test(t) || promozioniSanitarie(t).length > 0) return 'è una promozione';
  if (MARCHI.test(t)) return 'promuove prodotti o marchi';
  if (METODO.test(t)) return 'presenta un metodo «esclusivo»';
  if (consigliAssoluti(t).length > 0) return 'dà un consiglio assoluto su farmaci o presidi';
  return null;
}

/** Divide una lista di idee fra quelle che restano e quelle tolte, col motivo. */
export function filtraIdee<T>(voci: T[], testoDi: (v: T) => string, opz: { sanitario: boolean }): { tenute: T[]; tolte: Array<{ voce: T; motivo: string }> } {
  const tenute: T[] = [];
  const tolte: Array<{ voce: T; motivo: string }> = [];
  for (const v of Array.isArray(voci) ? voci : []) {
    const motivo = ideaDaScartare(testoDi(v), opz);
    if (motivo) tolte.push({ voce: v, motivo });
    else tenute.push(v);
  }
  return { tenute, tolte };
}

// ── Video della libreria che dimostrano un tema ──

export type VideoPerEsempio = {
  id: string;
  handle: string;
  piattaforma: string;
  url: string;
  views: number | null;
  outlier: number | null;
  didascalia?: string | null;
  trascrizione?: string | null;
  analisi?: AnalisiVideo | null;
};

export type EsempioTema = {
  id: string;
  handle: string;
  piattaforma: string;
  url: string;
  views: number | null;
  outlier: number | null;
  argomento: string;
};

/**
 * Uno o due video della libreria Video virali che parlano dello stesso tema
 * (parole in comune fra tema e argomento, didascalia o trascrizione), i più
 * sopra la media del loro canale per primi. Vuoto se nessuno ne parla.
 */
export function esempiPerTema(tema: string, video: VideoPerEsempio[], massimo = 2): EsempioTema[] {
  const T = radici(tema);
  if (T.length === 0) return [];
  return (Array.isArray(video) ? video : [])
    .map((v) => {
      const testo = [v.analisi?.topic, v.analisi?.seed, v.didascalia, String(v.trascrizione || '').slice(0, 600)].join(' ');
      const V = new Set(radici(testo));
      return { v, comuni: T.filter((r) => V.has(r)).length };
    })
    .filter((x) => x.comuni > 0)
    .sort((a, b) => b.comuni - a.comuni || (b.v.outlier ?? 0) - (a.v.outlier ?? 0) || (b.v.views ?? 0) - (a.v.views ?? 0))
    .slice(0, massimo)
    .map(({ v }) => ({
      id: v.id,
      handle: v.handle,
      piattaforma: v.piattaforma,
      url: v.url,
      views: v.views,
      outlier: v.outlier,
      argomento: argomentoVideo(v, 80),
    }));
}
