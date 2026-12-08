// Il Brand Kit tra il modulo e il database (note revisione v6, 03/12/2026).
//
// «La Mission svuotata e salvata torna piena dopo il ricaricamento»: il campo
// «Identità Core» mostrava la Mission quando era vuoto, quindi svuotarlo non
// toglieva niente. Qui la riga del database diventa il modulo e il modulo
// diventa la riga da salvare senza riempire niente al posto dell'utente: un
// campo vuoto resta vuoto. E quando si collega il sito di un altro studio,
// questi sono i campi che arrivano dal sito vecchio (logo e testi).
import { EMPTY_BRAND, type BrandProfile } from '@/types/brand';
import { cleanWebsiteUrl } from '@/utils/url';
import { isProfessionId } from '@/lib/brand/profession';

/** La riga della tabella brands nel modulo del Kit. Solo null diventa il valore di partenza. */
export function brandDaRiga(riga: Record<string, unknown> | null | undefined): BrandProfile {
  const pieni = Object.fromEntries(Object.entries(riga || {}).filter(([, v]) => v != null));
  return { ...EMPTY_BRAND, ...pieni } as BrandProfile;
}

/** Il modulo pronto per l'update: i campi vuoti si salvano vuoti. */
export function payloadDaSalvare(brand: BrandProfile, adesso: Date = new Date()): Record<string, unknown> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { raw_analysis, id, user_id, ...dati } = brand;
  return {
    ...dati,
    website_url: cleanWebsiteUrl(brand.website_url) || null,
    professione: isProfessionId(brand.professione) ? brand.professione : null,
    professione_custom: brand.professione === 'altro' ? (brand.professione_custom || '') : '',
    updated_at: adesso.toISOString(),
  };
}

/** Campi del Kit che arrivano dal sito dello studio: logo e testi. */
export const CAMPI_PRESI_DAL_SITO = [
  'logo_url', 'nome_business', 'descrizione', 'mission', 'identita_core', 'servizi', 'target_pazienti',
  'vantaggi_competitivi', 'temi_chiave', 'cta_suggerite', 'categorie', 'citta', 'fatti_studio',
] as const satisfies ReadonlyArray<keyof BrandProfile>;

const vuoto = (v: unknown) => v == null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === '');

/** Vero se nel Kit c'è almeno un dato preso da un sito (logo o testi). */
export function haDatiDelSito(brand: Partial<BrandProfile>): boolean {
  return CAMPI_PRESI_DAL_SITO.some((c) => !vuoto(brand[c]));
}

/** Il Kit senza logo e testi del sito: restano colori, caratteri, foto, preferenze e persona. */
export function senzaDatiDelSito(brand: BrandProfile): BrandProfile {
  const out: BrandProfile = { ...brand };
  for (const c of CAMPI_PRESI_DAL_SITO) (out as unknown as Record<string, unknown>)[c] = Array.isArray(EMPTY_BRAND[c]) ? [] : '';
  return out;
}

/** Due indirizzi dello stesso sito (con o senza https, www e barra finale). */
export function stessoSito(a: string | null | undefined, b: string | null | undefined): boolean {
  const n = (u: string | null | undefined) => (cleanWebsiteUrl(u || '') || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
  return n(a) === n(b);
}
