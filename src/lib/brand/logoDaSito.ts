// Il logo preso dal sito dello studio, copiato come immagine (revisione v7,
// 08/12/2026).
//
// Note v7: «Prima della sostituzione su tutte le slide c'era ancora il logo
// dello studio collegato prima, che nel Kit era un collegamento a un file su
// un sito esterno. […] Sulle storie il logo non esce.» Le slide si disegnano
// sul server, che scarica il logo da qualunque sito; le storie si disegnano
// nel browser, che da un altro sito può disegnare un'immagine sulla tela solo
// se quel sito lo permette (CORS), e quasi nessun sito di studio lo fa. In più
// le storie non disegnavano il logo per niente.
//
// Qui: quale logo va copiato (logoEsterno), il tipo dell'immagine dai primi
// byte e il data URL da salvare nel Kit (scrape-website lo manda insieme al
// link, e fa da tramite per i loghi esterni già salvati).
//
// Modulo puro. Lo specchio in supabase/functions/_shared/brand/logoDaSito.ts
// è identico (src/lib/brand/__tests__/mirrorSync.test.ts).

/** Un logo più pesante di così non si copia (resta il link). */
export const LOGO_MAX_BYTE = 1_500_000;

/**
 * Vero se il logo è un link a un altro sito: da copiare prima di disegnarlo
 * nel browser. Falso per i data URL, per lo storage di Supabase (che permette
 * il disegno) e per i link relativi della pagina stessa.
 */
export function logoEsterno(url: unknown): boolean {
  const u = String(url ?? '').trim();
  if (!/^https?:\/\//i.test(u)) return false;
  try {
    const host = new URL(u).hostname.toLowerCase();
    return !/(?:^|\.)supabase\.co$/.test(host) && !/(?:^|\.)supabase\.in$/.test(host);
  } catch {
    return false;
  }
}

/**
 * Vero se il link porta a un sito pubblico: http o https, niente indirizzi
 * della rete interna. Il server scarica solo questi (scrape-website).
 */
export function linkPubblico(url: unknown): boolean {
  let u: URL;
  try {
    u = new URL(String(url ?? '').trim());
  } catch {
    return false;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  if (u.username || u.password) return false;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return false;
  if (/^(?:0|10|127)\./.test(h) || /^169\.254\./.test(h) || /^192\.168\./.test(h) || /^172\.(?:1[6-9]|2\d|3[01])\./.test(h)) return false;
  if (/^\d+$/.test(h)) return false;
  if (h.includes(':')) return false; // IPv6: i siti degli studi hanno un nome
  return true;
}

/** Il tipo dell'immagine dai primi byte (PNG, JPEG, GIF, WebP, SVG), o null. */
export function tipoImmagine(b: Uint8Array | null | undefined): string | null {
  if (!b || b.length < 4) return null;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46
    && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  // SVG: testo che comincia (dopo spazi, BOM o dichiarazione XML) con <svg.
  const inizio = new TextDecoder().decode(b.subarray(0, Math.min(b.length, 512))).replace(/^﻿/, '').trimStart();
  if (/^(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*(?:<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(inizio)) return 'image/svg+xml';
  return null;
}

function base64(b: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Il logo come data URL, se i byte sono un'immagine e non pesa troppo; altrimenti null. */
export function logoComeDataUrl(b: Uint8Array | null | undefined): string | null {
  if (!b || b.length === 0 || b.length > LOGO_MAX_BYTE) return null;
  const tipo = tipoImmagine(b);
  return tipo ? `data:${tipo};base64,${base64(b)}` : null;
}

// ── Quale immagine del sito è il logo (revisione 16, note v9) ──
//
// Note v9: «la finestra propone ancora la foto della reception al posto del
// logo. Come si risolve: proporre solo file che sono un logo; se non ce n'è
// uno sicuro, lasciare "Carica"». La ricerca prendeva la prima immagine con
// le lettere «logo» in class, id o alt: quindi anche «cardiologo»,
// «dermatologo», «psicologo», «logopedista», cioè le foto di un centro medico.

/** Una parola che vuol dire logo: «logo», «sitelogo», «logoHeader»; non «cardiologo», «catalogo», «logopedista». */
function tokenLogo(parola: string): boolean {
  const t = parola.toLowerCase();
  if (t === 'logo' || t === 'logotipo' || t === 'logotype' || t === 'marchio') return true;
  if (t === 'logos' || t === 'loghi') return false; // i loghi degli altri (partner, convenzioni)
  if (t.startsWith('logo')) return !/^logo(?:p|r|t(?!ipo|ype))/.test(t); // «logoheader» sì; «logopedia», «logoterapia» no
  if (t.endsWith('logo')) return !/[aoi]logo$/.test(t); // «sitelogo» sì; «cardiologo», «dialogo», «epilogo» no
  return false;
}

const parole = (s: string): string[] => s.replace(/([a-zà-ÿ])([A-Z])/g, '$1 $2').split(/[^A-Za-zÀ-ÿ]+/).filter(Boolean);

/** Vero se nel valore di un attributo (class, id, alt) c'è «logo» come parola. */
export function parolaLogo(valore: unknown): boolean {
  return parole(String(valore ?? '')).some(tokenLogo);
}

function nomeDelFile(url: unknown): string {
  const u = String(url ?? '').trim().split(/[?#]/)[0];
  const ultimo = u.split('/').filter(Boolean).pop() || '';
  try { return decodeURIComponent(ultimo); } catch { return ultimo; }
}

/** Il nome del file dice che è un logo: «logo.png», «Logo-centro.svg», «marchio.png». */
export function nomeDaLogo(url: unknown): boolean {
  return parolaLogo(nomeDelFile(url).replace(/\.[A-Za-z0-9]{2,5}$/, ''));
}

/** Da dove viene il candidato: un'immagine della pagina, i dati strutturati, l'icona del sito, l'analisi. */
export type OrigineLogo = 'img' | 'jsonld' | 'icona' | 'modello';

/**
 * Vero se il file è un logo senza dubbi. Un'immagine della pagina con «logo»
 * negli attributi lo è, salvo una foto (JPEG) che nel nome non lo dice; un
 * link dato dall'analisi lo è solo se il nome del file lo dice.
 */
export function logoSicuro(url: unknown, origine: OrigineLogo): boolean {
  const u = String(url ?? '').trim();
  if (!u) return false;
  if (origine === 'jsonld' || origine === 'icona') return true;
  if (nomeDaLogo(u)) return true;
  if (origine === 'modello') return false;
  return !/\.jpe?g$/i.test(nomeDelFile(u));
}

/**
 * Il logo letto dalla pagina, o '' se non ce n'è uno sicuro. Nell'ordine:
 * immagine con «logo» in class, id o alt; logo dei dati strutturati
 * (JSON-LD); icona per i telefoni; icona del sito.
 */
export function logoDalSito(html: unknown, baseUrl: string): string {
  const h = String(html ?? '');
  const candidati: string[] = [];
  for (const m of h.matchAll(/<img\s+[^>]*>/gi)) {
    const tag = m[0];
    const attributo = (nome: string): string => {
      const a = tag.match(new RegExp(`(?:^|\\s)${nome}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
      return a ? (a[1] ?? a[2] ?? '') : '';
    };
    if (![attributo('class'), attributo('id'), attributo('alt')].some(parolaLogo)) continue;
    const src = attributo('src');
    const vero = !src || /^data:/i.test(src) ? (attributo('data-src') || attributo('data-lazy-src') || src) : src;
    if (vero && !/^data:/i.test(vero) && logoSicuro(vero, 'img')) candidati.push(vero);
  }
  for (const m of h.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const obj = JSON.parse(m[1].trim());
      const logo = obj?.logo?.url || (typeof obj?.logo === 'string' ? obj.logo : null);
      if (typeof logo === 'string' && logo) candidati.push(logo);
    } catch { /* dati strutturati non leggibili: si salta */ }
  }
  const telefono = h.match(/<link[^>]+rel=["'](?:apple-touch-icon|apple-touch-icon-precomposed)["'][^>]*href=["']([^"']+)["']/i);
  if (telefono?.[1]) candidati.push(telefono[1]);
  const icona = h.match(/<link[^>]+rel=["'](?:icon|shortcut icon)["'][^>]*href=["']([^"']+)["']/i);
  if (icona?.[1]) candidati.push(icona[1]);
  if (candidati.length === 0) return '';
  try { return new URL(candidati[0], baseUrl).toString(); } catch { return candidati[0]; }
}

/**
 * Il logo da proporre per il Kit: la copia (data URL) se c'è ed è quella del
 * logo scelto, altrimenti il link scelto. Revisione 16 (note v9): un link
 * diverso da quello letto dal sito (lo dà l'analisi, che a volte indica una
 * foto) si propone solo se il nome del file dice che è un logo; altrimenti
 * vale quello letto dal sito, o niente: nel Kit resta «Carica».
 */
export function logoDaProporre(scelto: unknown, letto: { logoUrl?: unknown; logoDataUrl?: unknown } | null | undefined): string {
  const link = String(scelto ?? '').trim();
  const copia = String(letto?.logoDataUrl ?? '');
  const linkLetto = String(letto?.logoUrl ?? '').trim();
  const haCopia = /^data:image\//.test(copia);
  if (haCopia && (!link || link === linkLetto)) return copia;
  if (link && link !== linkLetto && !/^data:image\//.test(link) && !logoSicuro(link, 'modello')) return haCopia ? copia : linkLetto;
  return link || linkLetto;
}
