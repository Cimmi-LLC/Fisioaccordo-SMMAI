// I 3 layout dei caroselli, disegnati dal codice (non dal modello di immagini).
//
// Nati il 06/11/2026 dopo il giudizio di Attilio sui template generati da NB2
// («nessuno può pubblicare o usare questi template»): il modello disegnava
// tutta la slide, testo e icone compresi, e usciva clipart. Qui il testo è
// impaginato in modo esatto (Satori + Resvg, come le slide editoriali del
// pilota) e le immagini sono foto vere o schermate, mai icone disegnate.
//
// A «Colore del brand»: fondo pieno sfumato nel colore del brand, parole
//   chiave nel colore di evidenza, foto o schermata in una card inclinata.
// B «Foto editoriale»: lo stile di partenza dal 24/12/2026. Fondo scuro,
//   titolo maiuscolo in alto con la parola chiave su una fascia nel colore
//   del brand, immagine realistica sotto, logo in basso a sinistra e
//   «SCORRI ›» in basso a destra.
// C «Carta clinica»: carta, titoli con grazie, righe sottili, niente foto
//   obbligatorie.
//
// File PURO: zero import, zero API di piattaforma. Produce l'albero per
// Satori; il rendering vive in supabase/functions/_shared/layoutRender.ts.
// Specchiato byte-identico in supabase/functions/_shared/brand/layouts.ts
// (vedi test mirrorSync).

export type LayoutId = 'brand_pieno' | 'foto_editoriale' | 'carta_clinica';
export type LayoutRole = 'cover' | 'content' | 'cta';

export const LAYOUT_IDS: readonly LayoutId[] = ['brand_pieno', 'foto_editoriale', 'carta_clinica'];

export const LAYOUT_INFO: Readonly<Record<LayoutId, { lettera: string; nome: string; descrizione: string }>> = {
  brand_pieno: {
    lettera: 'A',
    nome: 'Colore del brand',
    descrizione: 'Fondo pieno nel colore del brand, parole chiave evidenziate, foto o schermate in una card.',
  },
  foto_editoriale: {
    lettera: 'B',
    nome: 'Foto editoriale',
    descrizione: 'Immagine realistica in copertina sotto il titolo, parola chiave evidenziata, logo in basso a sinistra.',
  },
  carta_clinica: {
    lettera: 'C',
    nome: 'Carta clinica',
    descrizione: 'Fondo color carta, titoli con grazie, righe sottili: sobrio e autorevole.',
  },
};

export function isLayoutId(x: unknown): x is LayoutId {
  return typeof x === 'string' && (LAYOUT_IDS as readonly string[]).includes(x);
}

/** Dimensioni fisse: i layout sono pensati per il 4:5 di Instagram. */
export const LARGHEZZA = 1080;
export const ALTEZZA = 1350;
const M = 88;
const CONTENUTO = LARGHEZZA - 2 * M;

// ── Colori ──────────────────────────────────────────────────────────

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

/** Mescola a con b: t = 0 → a, t = 1 → b. */
export function mescola(a: string, b: string, t: number): string {
  const x = hexToRgb(a) || [0, 0, 0];
  const y = hexToRgb(b) || [0, 0, 0];
  return rgbToHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

function luminanza(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}

export function contrasto(a: string, b: string): number {
  const la = luminanza(a);
  const lb = luminanza(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Scurisce (o schiarisce) c finché non contrasta almeno `minimo` con fondo. */
function leggibileSu(c: string, fondo: string, minimo: number): string {
  const verso = luminanza(fondo) > 0.4 ? '#000000' : '#ffffff';
  let out = c;
  for (let t = 0.08; contrasto(out, fondo) < minimo && t <= 1; t += 0.08) out = mescola(c, verso, t);
  return out;
}

function saturazione(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const max = Math.max(...rgb) / 255;
  const min = Math.min(...rgb) / 255;
  return max === 0 ? 0 : (max - min) / max;
}

/** Distanza fra due colori (0-441). */
function distanza(a: string, b: string): number {
  const x = hexToRgb(a) || [0, 0, 0];
  const y = hexToRgb(b) || [0, 0, 0];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/**
 * Il giallo che fino al 27/11/2026 faceva da evidenza a tutti: non è un
 * colore del Kit (note revisione v4). Resta esportato solo per i test.
 */
export const GIALLO_EVIDENZA = '#ffd43b';
const CARTA = '#f5f3ee';
const CARTA_CLINICA = '#f3efe6';

export type ColoriLayout = {
  /** Colore del brand così com'è. */
  primario: string;
  /** Colore delle parole chiave sui fondi scuri. */
  evidenza: string;
  /** A: fondo sfumato. */
  a_luce: string;
  a_medio: string;
  a_fondo: string;
  a_tenue: string;
  /** B e C: fondi chiari, inchiostro, accento leggibile sulla carta. */
  carta: string;
  carta_clinica: string;
  /** B: il fondo scuro. Un colore quasi nero del Kit, se c'è; altrimenti il primario portato al buio. */
  notte: string;
  inchiostro: string;
  accento_su_carta: string;
  grigio: string;
  linea: string;
};

/**
 * Colore delle parole chiave sul fondo A, preso dal Brand Kit (note revisione
 * v4, 27/11/2026: l'accento giallo era fisso e non era uno dei tre colori del
 * Kit). Fra secondario e terziario vince quello che si legge meglio sul fondo
 * scuro, così com'è o schiarito; deve leggersi anche sul punto più chiaro e
 * non somigliare al primario (con un brand giallo l'evidenza gialla spariva).
 * I grigi non contano come colore. Se nessuno va, una tinta chiara del
 * primario: sempre un colore del brand.
 */
function sceltaEvidenza(p: string, kit: Array<string | null | undefined>, luce: string, fondo: string): string {
  const va = (c: string) => contrasto(c, fondo) >= 4.5 && contrasto(c, luce) >= 2.2 && distanza(c, p) > 90;
  const colori = kit.filter((k): k is string => !!k && !!hexToRgb(k) && saturazione(k) > 0.35);
  const migliore = (lista: string[]) => lista.filter(va).sort((x, y) => contrasto(y, fondo) - contrasto(x, fondo))[0];
  const cosiCom = migliore(colori);
  if (cosiCom) return cosiCom;
  const schiariti = migliore(colori.map((k) => leggibileSu(k, fondo, 4.5)).filter((c) => saturazione(c) > 0.35));
  if (schiariti) return schiariti;
  for (let t = 0.5; t <= 0.95; t += 0.05) {
    const tinta = mescola(p, '#ffffff', t);
    if (va(tinta)) return tinta;
  }
  return '#ffffff';
}

/**
 * Colori dei layout dai colori del Brand Kit. Il primario comanda; il
 * secondario o il terziario diventano il colore di evidenza (vedi
 * sceltaEvidenza).
 */
export function coloriLayout(primario: string, secondario?: string | null, terziario?: string | null): ColoriLayout {
  const p = hexToRgb(primario) ? primario.toLowerCase() : '#6d3cf0';
  const a_fondo = mescola(p, '#05030f', 0.8);
  // Il punto più chiaro dello sfondo A è il colore del brand: se è chiaro
  // (rosa, giallo, azzurro) lo si scurisce finché il bianco ci si legge
  // sopra. Prima i titoli bianchi sparivano (prova del 07/11/2026).
  const a_luce = leggibileSu(p, '#ffffff', 3.2);
  const kit = [secondario, terziario].map((c) => (c && hexToRgb(c) ? c.toLowerCase() : null));
  const evidenza = sceltaEvidenza(p, kit, a_luce, a_fondo);
  const inchiostro = mescola(p, '#0d1326', 0.86);
  // Un brand nero e giallo ha il nero fra i suoi colori: il fondo scuro è
  // quello, non un grigio-oliva ricavato dal giallo.
  const scuroDelKit = kit.find((k): k is string => !!k && luminanza(k) < 0.02);
  return {
    primario: p,
    evidenza,
    a_luce,
    a_medio: mescola(a_luce, '#05030f', 0.45),
    a_fondo,
    a_tenue: mescola(p, '#ffffff', 0.78),
    carta: CARTA,
    carta_clinica: CARTA_CLINICA,
    notte: scuroDelKit ?? mescola(p, '#0b1024', 0.88),
    inchiostro,
    accento_su_carta: leggibileSu(p, CARTA, 4.5),
    grigio: mescola(inchiostro, CARTA, 0.45),
    linea: mescola(inchiostro, CARTA_CLINICA, 0.78),
  };
}

// ── Testo ───────────────────────────────────────────────────────────

/** Toglie i segni di evidenza e gli a capo forzati. */
export function testoPiano(s: string): string {
  return String(s || '').replace(/\*/g, '').replace(/\s*\n\s*/g, ' ').trim();
}

type Famiglia = 'Inter' | 'Fraunces';

type Pezzo = { p?: string; dentro?: boolean; capo?: boolean; attacca?: boolean };

/**
 * Come si spezza un titolo: gruppi di pezzi che vanno a capo insieme. Un pezzo
 * è una parola o una frase evidenziata fra asterischi lunga al massimo 24
 * caratteri; «L'» + «agenda» e «lunedì» + «?» restano attaccati. Lo usano sia
 * il disegno (ricco) sia la stima delle righe (righeDi), così la stima va a
 * capo dove va a capo la slide.
 */
function gruppiDel(testo: string): Pezzo[][] {
  const pezzi: Pezzo[] = [];
  let dentro = false;
  let attaccato = false; // il pezzo prima finisce senza spazio
  for (const parte of String(testo || '').split(/(\*|\n)/)) {
    if (parte === '*') { dentro = !dentro; continue; }
    if (parte === '\n') { pezzi.push({ capo: true }); attaccato = false; continue; }
    if (!parte) continue;
    const parole = dentro && parte.trim().length <= 24 ? [parte.trim()] : parte.split(/\s+/).filter(Boolean);
    parole.forEach((p, k) => pezzi.push({ p, dentro, attacca: k === 0 && attaccato && !/^\s/.test(parte) }));
    attaccato = !/\s$/.test(parte);
  }
  const gruppi: Pezzo[][] = [];
  for (const x of pezzi) {
    const ultimo = gruppi[gruppi.length - 1];
    if (x.attacca && ultimo && !ultimo[0].capo) ultimo.push(x);
    else gruppi.push([x]);
  }
  return gruppi;
}

/** Larghezza in em di un gruppo che non si spezza. */
function larghezzaGruppo(g: Pezzo[], famiglia: Famiglia): number {
  return g.reduce((w, x) => w + larghezzaEm(x.p || '', famiglia), 0);
}

/**
 * Larghezza stimata di un testo in em. Misure vere di Inter 800-900 (i
 * titoli) e di Fraunces 600, lette dai font il 01/12/2026: prima la stima
 * dava 0,56 em alle minuscole contro 0,65 vere, il titolo di copertina
 * usciva su 4 righe invece di 3 e la foto copriva il sottotitolo (note
 * revisione v4). Per il testo a peso 500 la stima resta un po' larga: meglio
 * un corpo appena più piccolo che una riga in più.
 */
function larghezzaEm(t: string, famiglia: Famiglia): number {
  let w = 0;
  for (const ch of t) {
    if (ch === ' ') w += 0.27;
    else if (/[A-ZÀ-Ý€%]/.test(ch)) w += 0.72;
    else if (/[0-9]/.test(ch)) w += 0.66;
    else if (/[a-zà-ÿ]/.test(ch)) w += /[ijlrtf]/.test(ch) ? 0.36 : /[mw]/.test(ch) ? 0.9 : 0.63;
    else w += 0.35;
  }
  return w * (famiglia === 'Fraunces' ? 0.95 : 1);
}

/**
 * Corpo più grande (≤ base) con cui il testo sta in `maxRighe` righe di
 * `larghezza` px, rispettando gli a capo forzati.
 */
/** Righe stimate del testo a quel corpo, su `larghezza` px, con gli a capo forzati. */
export function righeDi(testo: string, corpo: number, larghezza: number, famiglia: Famiglia = 'Inter'): number {
  // Si va a capo come in ricco(): una frase evidenziata corta o «L'» + «agenda»
  // non si spezzano (revisione v5, 02/12/2026: «cosa serve al tuo collo?»
  // evidenziata contava come cinque parole e il titolo usciva su 4 righe
  // invece di 3, con la foto sopra il sottotitolo).
  const spazio = 0.27 * corpo;
  let n = 0;
  let riga = -1; // -1: nessuna riga aperta
  for (const g of gruppiDel(testo)) {
    if (g[0].capo) { riga = -1; continue; }
    const w = larghezzaGruppo(g, famiglia) * corpo;
    if (riga < 0) { n++; riga = w; }
    else if (riga + spazio + w > larghezza * 0.97) { n++; riga = w; }
    else riga += spazio + w;
  }
  return Math.max(1, n);
}

/** Altezza stimata (px) di un blocco di testo: righe × corpo × interlinea. */
export function altezzaTesto(testo: string, corpo: number, interlinea: number, larghezza: number, famiglia: Famiglia = 'Inter'): number {
  return testo ? Math.ceil(righeDi(testo, corpo, larghezza, famiglia) * corpo * interlinea) : 0;
}

/**
 * Dove mettere la foto sotto il testo (revisione del 18/11/2026: il
 * sottotitolo della copertina finiva sotto la foto inclinata, che aveva una
 * posizione fissa). Prova i corpi del titolo dal più grande; per ognuno
 * `fineTesto` dice dove finisce il testo. Vince il primo che lascia alla foto
 * almeno `minimo` px; se nessuno ci riesce, la slide va senza foto: il testo
 * non si copre mai.
 */
export function spazioPerFoto(
  corpi: number[],
  fineTesto: (corpo: number) => number,
  o: { margine: number; primaDa: number; fondo: number; minimo: number },
): { corpo: number; top: number; altezza: number } | null {
  for (const corpo of corpi) {
    const top = Math.max(o.primaDa, Math.ceil(fineTesto(corpo) + o.margine));
    if (o.fondo - top >= o.minimo) return { corpo, top, altezza: o.fondo - top };
  }
  return null;
}

export function corpoAdatto(testo: string, base: number, maxRighe: number, larghezza: number, famiglia: Famiglia = 'Inter'): number {
  const righeForzate = String(testo || '').replace(/\*/g, '').split('\n').map((r) => r.trim()).filter(Boolean);
  const righe = (corpo: number) => righeDi(testo, corpo, larghezza, famiglia);
  // Con gli a capo forzati ogni riga scelta deve restare una riga sola, anche
  // se le righe scelte sono più di maxRighe (prima un titolo spezzato a mano
  // su 4 righe in un posto da 3 finiva a 36 px).
  const limite = righeForzate.length > 1 ? righeForzate.length : maxRighe;
  let corpo = base;
  while (corpo > 36 && righe(corpo) > limite) corpo -= 4;
  // Un pezzo che non si spezza (una parola, una frase evidenziata corta) più
  // largo della riga: si stringe finché ci sta.
  const piuLunga = Math.max(0, ...gruppiDel(testo).filter((g) => !g[0].capo).map((g) => larghezzaGruppo(g, famiglia)));
  while (corpo > 36 && piuLunga * corpo > larghezza * 0.97) corpo -= 4;
  return corpo;
}

/**
 * Un dato da mettere in grande (es. «70%», «500 €», «3 settimane») preso dal
 * titolo: solo se ha un'unità, così un numero d'ordine non diventa un dato,
 * e solo se apre il titolo («70% dei pazienti…»): tolto da metà frase
 * («2 buchi a 50 € = 500 €») la frase resterebbe rotta.
 */
export function estraiDato(testo: string): { dato: string; resto: string } | null {
  const t = String(testo || '').trim();
  const m = /^\*?(\d{1,3}(?:[.,]\d{1,3})*\s?(?:%|€|euro\b|minuti\b|ore\b|giorni\b|settimane\b|mesi\b|anni\b|volte\b|sedute\b))\*?/i.exec(t);
  if (!m) return null;
  const dato = m[1].replace(/\s?euro\b/i, ' €').trim();
  let resto = t.slice(m[0].length).replace(/^[\s,.:;–-]+/, '').trim();
  // Evidenza spezzata dal taglio («*500 € a settimana* persi»): testo piano.
  if ((resto.match(/\*/g) || []).length % 2 !== 0) resto = testoPiano(resto);
  return testoPiano(resto).length >= 6 ? { dato, resto } : null;
}

// ── Albero per Satori ───────────────────────────────────────────────

export type Nodo = { type: string; props: Record<string, unknown> };
type Figlio = Nodo | string | null | false | undefined;

function el(type: string, style: Record<string, unknown>, ...figli: Figlio[]): Nodo {
  const pulito: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(style)) if (v !== undefined && v !== null) pulito[k] = v;
  const children = figli.filter((f): f is Nodo | string => f !== null && f !== false && f !== undefined && f !== '');
  return {
    type,
    props: {
      style: type === 'div' ? { display: 'flex', ...pulito } : pulito,
      children: children.length === 0 ? undefined : children.length === 1 ? children[0] : children,
    },
  };
}

function img(src: string, w: number, h: number, style: Record<string, unknown> = {}): Nodo {
  return { type: 'img', props: { src, width: w, height: h, style: { width: w, height: h, objectFit: 'cover', ...style } } };
}

type FotoDellaSlide = Pick<InputSlide, 'foto' | 'fotoVolto' | 'fotoDim' | 'fotoFuoco'>;

/**
 * Dove disegnare una foto fw×fh perché copra un riquadro w×h col punto
 * focale (0-1) il più vicino possibile al centro, senza lasciare vuoti:
 * misure della foto ingrandita e spostamento (sempre ≤ 0). Null se mancano
 * le misure o il punto.
 */
export function posizioneFoto(fw: number, fh: number, w: number, h: number, fuoco: { x: number; y: number } | null | undefined): { larga: number; alta: number; sx: number; sy: number } | null {
  if (!fuoco || !(fw > 0) || !(fh > 0) || !(w > 0) || !(h > 0)) return null;
  const fx = Number(fuoco.x), fy = Number(fuoco.y);
  if (!Number.isFinite(fx) || !Number.isFinite(fy)) return null;
  const scala = Math.max(w / fw, h / fh);
  const larga = Math.ceil(fw * scala - 1e-6);
  const alta = Math.ceil(fh * scala - 1e-6);
  const dentro = (v: number, min: number) => Math.round(Math.min(0, Math.max(min, v)));
  return {
    larga,
    alta,
    sx: dentro(w / 2 - Math.min(1, Math.max(0, fx)) * larga, w - larga),
    sy: dentro(h / 2 - Math.min(1, Math.max(0, fy)) * alta, h - alta),
  };
}

/**
 * Foto spostata sul suo punto focale (scelto a mano in Galleria o calcolato
 * al caricamento): va dentro un riquadro w×h che taglia quello che avanza e
 * allinea in alto a sinistra. Null = nessun punto, ritaglio come prima.
 */
function fotoSulFuoco(i: FotoDellaSlide, w: number, h: number): Nodo | null {
  const d = i.fotoDim;
  const p = d ? posizioneFoto(d.w, d.h, w, h, i.fotoFuoco) : null;
  if (!p) return null;
  return img(i.foto!, p.larga, p.alta, { flexShrink: 0, marginLeft: p.sx, marginTop: p.sy });
}

/**
 * La foto della slide nel suo riquadro. Revisione v7 (volto tagliato anche
 * nei caroselli): con un punto focale salvato sulla foto il ritaglio si
 * centra lì. Senza, di norma si ritaglia al centro; un volto (avatar a mezzo
 * busto) si ritaglia dall'alto, se no il taglio porta via la testa. Satori
 * non applica objectPosition: la foto si disegna alla sua misura vera dentro
 * un riquadro che taglia quello che avanza.
 */
function fotoSlide(i: FotoDellaSlide, w: number, h: number, style: Record<string, unknown> = {}): Nodo {
  const sulFuoco = fotoSulFuoco(i, w, h);
  if (sulFuoco) return el('div', { width: w, height: h, overflow: 'hidden', alignItems: 'flex-start', ...style }, sulFuoco);
  const alta = altezzaVolto(i, w, h);
  if (alta) {
    return el('div', { width: w, height: h, overflow: 'hidden', alignItems: 'flex-start', ...style },
      img(i.foto!, w, alta, { flexShrink: 0 }));
  }
  return img(i.foto!, w, h, style);
}

/** Altezza a cui disegnare un volto largo `w` per ritagliarlo dall'alto in un riquadro alto `h`; null = ritaglio normale. */
function altezzaVolto(i: Pick<InputSlide, 'fotoVolto' | 'fotoDim'>, w: number, h: number): number | null {
  const d = i.fotoVolto ? i.fotoDim : undefined;
  if (!d || !(d.w > 0) || !(d.h > 0)) return null;
  const alta = Math.round((w * d.h) / d.w);
  return alta > h ? alta : null;
}

/** Foto dentro un riquadro che ha già le sue misure e taglia quello che avanza (alignItems: flex-start). */
function fotoNelRiquadro(i: FotoDellaSlide, w: number, h: number): Nodo {
  const sulFuoco = fotoSulFuoco(i, w, h);
  if (sulFuoco) return sulFuoco;
  const alta = altezzaVolto(i, w, h);
  return alta ? img(i.foto!, w, alta, { flexShrink: 0 }) : img(i.foto!, w, h);
}

/** Colore CSS (#rgb, #rrggbb, #rrggbbaa, rgba()) → stop SVG con opacità a parte. */
function stop(colore: string, offset: number): string {
  let col = colore.trim();
  let alfa = 1;
  const rgba = col.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)$/i);
  if (rgba) {
    col = `rgb(${rgba[1]},${rgba[2]},${rgba[3]})`;
    alfa = rgba[4] === undefined ? 1 : Number(rgba[4]);
  } else if (/^#[0-9a-f]{8}$/i.test(col)) {
    alfa = parseInt(col.slice(7), 16) / 255;
    col = col.slice(0, 7);
  }
  return `<stop offset="${offset}" stop-color="${col}" stop-opacity="${Math.round(alfa * 1000) / 1000}"/>`;
}

/**
 * Sfumatura a tutta slide come SVG nativo. Satori trasforma i gradienti CSS
 * in pattern che Resvg dipinge due volte: ~300 ms di CPU a slide in locale,
 * che sulle edge function sforavano i 2 s (07/11/2026, layout B mai usciti).
 */
function sfumatura(gradiente: string): Nodo {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${LARGHEZZA}" height="${ALTEZZA}"><defs>${gradiente}</defs>` +
    `<rect width="${LARGHEZZA}" height="${ALTEZZA}" fill="url(#g)"/></svg>`;
  return img(`data:image/svg+xml;base64,${btoa(svg)}`, LARGHEZZA, ALTEZZA, { position: 'absolute', left: 0, top: 0 });
}

/** Come `radial-gradient(circle at x% y%, …)`: raggio fino all'angolo più lontano. */
function radiale(x: number, y: number, stops: Array<[string, number]>): Nodo {
  const cx = (LARGHEZZA * x) / 100;
  const cy = (ALTEZZA * y) / 100;
  const r = Math.max(...[[0, 0], [LARGHEZZA, 0], [0, ALTEZZA], [LARGHEZZA, ALTEZZA]].map(([a, b]) => Math.hypot(a - cx, b - cy)));
  return sfumatura(`<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${Math.round(r)}">` +
    stops.map(([c, o]) => stop(c, o)).join('') + '</radialGradient>');
}

/** Come `linear-gradient(180deg, …)`: dall'alto in basso. */
function verticale(stops: Array<[string, number]>): Nodo {
  return sfumatura('<linearGradient id="g" x1="0" y1="0" x2="0" y2="1">' + stops.map(([c, o]) => stop(c, o)).join('') + '</linearGradient>');
}

type Evidenza = { color?: string; bg?: string };

/** Testo con *parole evidenziate* e a capo forzati; ogni parola va a capo da sola. */
function ricco(
  testo: string,
  o: { size: number; weight: number; color: string; family?: Famiglia; lh?: number; ls?: number; hl?: Evidenza; extra?: Record<string, unknown> },
): Nodo {
  const gruppi = gruppiDel(testo);
  const hl = o.hl || {};
  const parola = ({ p, dentro: d }: Pezzo) => !d
    ? el('span', {}, p)
    : el('span', {
      color: hl.color ?? o.color,
      backgroundColor: hl.bg,
      padding: hl.bg ? `0 ${Math.round(o.size * 0.1)}px` : undefined,
    }, p);
  return el('div', {
    flexWrap: 'wrap', columnGap: Math.round(o.size * 0.24), rowGap: Math.round(o.size * 0.04),
    fontFamily: o.family || 'Inter', fontSize: o.size, fontWeight: o.weight, lineHeight: o.lh ?? 1.04,
    letterSpacing: o.ls ?? 0, color: o.color, ...(o.extra || {}),
  }, ...gruppi.map((g) => {
    if (g[0].capo) return el('div', { width: '100%', height: 0 });
    return g.length === 1 ? parola(g[0]) : el('div', {}, ...g.map(parola));
  }));
}

export type Immagine = { src: string; w: number; h: number };

export type InputSlide = {
  layout: LayoutId;
  role: LayoutRole;
  colori: ColoriLayout;
  /** Nome dello studio: scritto al posto del logo se il logo manca. */
  nome: string;
  logo: Immagine | null;
  /**
   * Il logo si legge così com'è su un fondo scuro (scritta chiara su fondo
   * trasparente, o logo già su fondo scuro): nel layout B si disegna senza la
   * pillola bianca, dove una scritta bianca sparirebbe.
   */
  logoSuScuro?: boolean;
  /** Foto o schermata (data URL); null = versione senza foto. */
  foto: string | null;
  /** La foto è il volto del professionista (avatar): il ritaglio tiene la parte alta, dove sta la faccia. */
  fotoVolto?: boolean;
  /** Misure vere della foto: servono a ritagliare un volto dall'alto o sul punto focale. */
  fotoDim?: { w: number; h: number };
  /**
   * Punto della foto da tenere al centro del ritaglio (0-1 da sinistra e
   * dall'alto): scelto a mano in Galleria o calcolato al caricamento, dai tag
   * della foto del brand. Vince sul ritaglio dall'alto dell'avatar.
   */
  fotoFuoco?: { x: number; y: number } | null;
  /** Etichetta di copertina (es. «Studi e centri sanitari»). */
  etichetta: string;
  titolo: string;
  testo?: string;
  /**
   * Testo del pulsante della chiusura: il `bottone_cta` del copy («Commenta
   * VERTIGINI»). Se manca, il pulsante è l'ultima frase breve del testo.
   */
  azione?: string;
  /** Numero d'ordine («02») delle slide di contenuto. */
  numero?: string;
  indice: number;
  totale: number;
};

/**
 * Il logo si legge su un fondo scuro così com'è? Dai pixel RGBA del logo
 * rimpicciolito: sì se è una scritta chiara su fondo trasparente, o se ha già
 * un suo fondo scuro. Negli altri casi (scritta scura, logo su fondo bianco,
 * colori misti) va nella pillola bianca, dove si legge sempre.
 */
export function logoPerFondoScuro(rgba: ArrayLike<number>): boolean {
  let pixel = 0;
  let visibili = 0;
  let luce = 0;
  for (let k = 0; k + 3 < rgba.length; k += 4) {
    pixel++;
    if (rgba[k + 3] < 200) continue;
    visibili++;
    luce += (0.2126 * rgba[k] + 0.7152 * rgba[k + 1] + 0.0722 * rgba[k + 2]) / 255;
  }
  if (!pixel || !visibili) return false;
  const media = luce / visibili;
  // Senza trasparenza il logo porta il suo fondo: va bene sul buio solo se è buio anche lui.
  return visibili / pixel > 0.97 ? media < 0.25 : media > 0.55;
}

/**
 * Nome dello studio al posto del logo: parole intere, mai tagliate a metà
 * («Dott.ssa Laura Verdi Nutrizi» usciva così).
 */
export function nomeCorto(nome: string, max = 34): string {
  const t = testoPiano(nome);
  if (t.length <= max) return t;
  let out = '';
  for (const parola of t.split(' ')) {
    const prova = out ? `${out} ${parola}` : parola;
    if (prova.length > max) break;
    out = prova;
  }
  return out || t.slice(0, max);
}

/** Logo dentro una pillola bianca (o il nome se il logo non c'è). */
function marchio(i: InputSlide, sfondo: string | null, altezza = 64): Nodo {
  const h = sfondo ? altezza - 24 : altezza;
  const dentro = i.logo
    ? img(i.logo.src, Math.min(360, Math.round(i.logo.w * h / Math.max(1, i.logo.h))), h, { objectFit: 'contain' })
    : el('span', { fontFamily: 'Inter', fontSize: Math.round(altezza * (nomeCorto(i.nome).length <= 24 ? 0.42 : 0.36)), fontWeight: 800, color: i.colori.inchiostro, letterSpacing: -0.5 }, nomeCorto(i.nome));
  if (!sfondo) return el('div', { alignItems: 'center', height: altezza }, dentro);
  return el('div', { backgroundColor: sfondo, borderRadius: 18, padding: '12px 20px', alignItems: 'center' }, dentro);
}

/**
 * Post singolo: una slide sola, senza numero, contatore né «SCORRI» (note
 * revisione v4: usciva come una slide interna di carosello, «01» e «1/1»).
 */
export function postSingolo(i: Pick<InputSlide, 'totale'>): boolean {
  return !(i.totale > 1);
}

function contatore(i: InputSlide, color: string): Nodo | null {
  if (postSingolo(i)) return null;
  return el('div', { fontFamily: 'Inter', fontSize: 26, fontWeight: 600, letterSpacing: 2, color }, `${i.indice + 1}/${i.totale}`);
}

function scorri(i: InputSlide, color: string): Nodo | null {
  if (i.indice >= i.totale - 1) return null;
  return el('div', { position: 'absolute', right: M, bottom: 64, fontFamily: 'Inter', fontSize: 26, fontWeight: 700, letterSpacing: 3, color }, 'SCORRI ›');
}

/** Colonna di testo centrata in verticale fra `da` e `a` (px dall'alto). */
function centrato(da: number, a: number, style: Record<string, unknown>, ...figli: Figlio[]): Nodo {
  return el('div', { position: 'absolute', left: M, top: da, width: CONTENUTO, height: a - da, flexDirection: 'column', justifyContent: 'center', ...style }, ...figli);
}

function numeroOrdine(i: InputSlide): string {
  const n = String(i.numero || i.indice + 1).replace(/\D/g, '');
  return (n || String(i.indice + 1)).padStart(2, '0');
}

/** Pulsante della chiusura: il testo corto diventa il pulsante, quello lungo resta testo. */
function divideChiusura(testo?: string): { sotto: string; azione: string } {
  const t = testoPiano(testo || '');
  if (!t) return { sotto: '', azione: '' };
  if (t.length <= 48) return { sotto: '', azione: t };
  const frasi = t.split(/(?<=[.!?])\s+/);
  const ultima = frasi[frasi.length - 1];
  if (frasi.length > 1 && ultima.length <= 48) return { sotto: frasi.slice(0, -1).join(' '), azione: ultima };
  return { sotto: t, azione: '' };
}

/** Oltre questa lunghezza un «pulsante» non è un pulsante: resta nel testo. */
const AZIONE_MAX = 64;

/**
 * Testo e pulsante dell'ultima slide. Il pulsante è l'azione del copy, la
 * stessa della didascalia: fino al 09/11/2026 non arrivava alle slide e il
 * post diceva «Commenta VERTIGINI» mentre la grafica diceva altro.
 */
export function chiusura(i: Pick<InputSlide, 'testo' | 'azione'>): { sotto: string; azione: string } {
  const azione = testoPiano(i.azione || '');
  if (!azione || azione.length > AZIONE_MAX) return divideChiusura(i.testo);
  const testo = testoPiano(i.testo || '');
  const piatto = (x: string) => x.toLocaleLowerCase('it').replace(/[\s.!?…:»«"']+$/u, '').trim();
  // Il testo ripete il pulsante: non si scrive due volte.
  if (piatto(testo) === piatto(azione)) return { sotto: '', azione };
  if (piatto(testo).endsWith(piatto(azione))) {
    const fin = testo.toLocaleLowerCase('it').lastIndexOf(piatto(azione));
    return { sotto: testo.slice(0, fin).replace(/[\s:,;–-]+$/u, '').trim(), azione };
  }
  return { sotto: testo, azione };
}

// ── A · Colore del brand ────────────────────────────────────────────

function layoutA(i: InputSlide): Figlio[] {
  const c = i.colori;
  const sfondo = (x: number, y: number) => radiale(x, y, [[c.a_luce, 0], [c.a_medio, 0.38], [c.a_fondo, 0.78]]);
  const testa = el('div', { position: 'absolute', left: M, top: 70, width: CONTENUTO, justifyContent: 'space-between', alignItems: 'center' },
    marchio(i, '#ffffff'), contatore(i, 'rgba(255,255,255,0.7)'));
  // Ombra a strati senza sfocatura: il boxShadow sfocato costava 3 s di CPU
  // a slide in Resvg, oltre il limite delle edge function.
  const ombra = (rot: number, top: number, h: number, dy: number, allarga: number, alfa: number) => el('div', {
    position: 'absolute', left: 90 - allarga, top: top + dy, width: 910 + 2 * allarga, height: h + allarga,
    borderRadius: 30 + allarga, backgroundColor: `rgba(0,0,0,${alfa})`, transform: `rotate(${rot}deg)`,
  });
  const card = (rot: number, top: number, h = 550) => i.foto
    ? el('div', { position: 'absolute', left: 0, top: 0, width: LARGHEZZA, height: ALTEZZA },
      ombra(rot, top, h, 46, 14, 0.12), ombra(rot, top, h, 30, 6, 0.16), ombra(rot, top, h, 16, 0, 0.2),
      el('div', {
        position: 'absolute', left: 90, top, width: 910, height: h, borderRadius: 30, overflow: 'hidden',
        border: '5px solid rgba(255,255,255,0.92)', transform: `rotate(${rot}deg)`, alignItems: 'flex-start',
      }, fotoNelRiquadro(i, 900, h - 10)))
    : null;
  const hl = { color: c.evidenza };

  if (i.role === 'cover') {
    // Testo in alto sul fondo pieno del brand, foto inclinata nello spazio che
    // resta sotto: mai sopra il titolo o il sottotitolo.
    const sotto = testoPiano(i.testo || '');
    const corpoSotto = sotto ? corpoAdatto(sotto, 40, 3, CONTENUTO) : 0;
    const posto = i.foto ? spazioPerFoto([124, 108, 96, 84, 72, 62], (corpo) =>
      210 + (i.etichetta ? 56 + 34 : 0) + altezzaTesto(i.titolo, corpoAdatto(i.titolo, corpo, 3, CONTENUTO), 1.04, CONTENUTO) + (sotto ? 34 + altezzaTesto(sotto, corpoSotto, 1.3, CONTENUTO) : 0),
    { margine: 70, primaDa: 700, fondo: ALTEZZA - 90, minimo: 340 }) : null;
    const conFoto = !!posto;
    const corpo = posto ? corpoAdatto(i.titolo, posto.corpo, 3, CONTENUTO) : corpoAdatto(i.titolo, 140, 5, CONTENUTO);
    return [
      sfondo(80, 25), testa,
      (conFoto
        ? (...f: Figlio[]) => el('div', { position: 'absolute', left: M, top: 210, width: CONTENUTO, flexDirection: 'column', gap: 34 }, ...f)
        : (...f: Figlio[]) => centrato(170, 1200, { gap: 34 }, ...f))(
        i.etichetta ? el('div', {},
          el('div', {
            alignItems: 'center', gap: 14, backgroundColor: 'rgba(255,255,255,0.12)', border: '2px solid rgba(255,255,255,0.35)',
            borderRadius: 999, padding: '10px 26px 10px 18px', fontFamily: 'Inter', fontSize: 28, fontWeight: 800, color: '#ffffff',
          }, el('div', { width: 14, height: 14, borderRadius: 7, backgroundColor: c.evidenza }), testoPiano(i.etichetta))) : null,
        ricco(i.titolo, { size: corpo, weight: 900, color: '#ffffff', ls: -3, lh: 1.0, hl }),
        sotto ? el('div', { fontFamily: 'Inter', fontSize: conFoto ? corpoSotto : 40, fontWeight: 600, color: c.a_tenue, lineHeight: 1.3 }, sotto) : null),
      posto ? card(-3, posto.top, Math.min(550, posto.altezza)) : null,
      conFoto ? null : scorri(i, '#ffffff'),
    ];
  }

  if (i.role === 'content') {
    const dato = estraiDato(i.titolo);
    const titolo = dato ? dato.resto : i.titolo;
    return [
      sfondo(15, 85), testa,
      centrato(170, 1200, {},
        dato
          ? el('div', { fontFamily: 'Inter', fontSize: corpoAdatto(dato.dato, 250, 1, CONTENUTO), fontWeight: 900, letterSpacing: -10, color: c.evidenza, lineHeight: 1 }, dato.dato)
          : el('div', { fontFamily: 'Inter', fontSize: 120, fontWeight: 900, letterSpacing: -4, color: c.evidenza, lineHeight: 1 }, numeroOrdine(i)),
        ricco(titolo, { size: corpoAdatto(titolo, dato ? 64 : 100, dato ? 3 : 4, CONTENUTO), weight: dato ? 800 : 900, color: '#ffffff', ls: dato ? -1 : -2.5, hl, extra: { marginTop: dato ? 18 : 30 } }),
        i.testo ? ricco(i.testo, { size: corpoAdatto(i.testo, 44, 8, CONTENUTO), weight: 500, color: c.a_tenue, lh: 1.3, hl, extra: { marginTop: 48 } }) : null),
      scorri(i, '#ffffff'),
    ];
  }

  const { sotto, azione } = chiusura(i);
  // Anche qui la foto (che può uscire dal fondo della slide) parte sotto il pulsante.
  const posto = i.foto ? spazioPerFoto([100, 88, 76], (corpo) =>
    210 + altezzaTesto(i.titolo, corpoAdatto(i.titolo, corpo, 3, CONTENUTO), 1.04, CONTENUTO)
      + (sotto ? 30 + altezzaTesto(sotto, 40, 1.3, CONTENUTO) : 0) + (azione ? 30 + 90 : 0),
  { margine: 70, primaDa: 860, fondo: ALTEZZA, minimo: 300 }) : null;
  const conFoto = !!posto;
  return [
    sfondo(50, 15), testa,
    (conFoto
      ? (...f: Figlio[]) => el('div', { position: 'absolute', left: M, top: 210, width: CONTENUTO, flexDirection: 'column', gap: 30 }, ...f)
      : (...f: Figlio[]) => centrato(170, 1200, { gap: 30 }, ...f))(
      ricco(i.titolo, { size: posto ? corpoAdatto(i.titolo, posto.corpo, 3, CONTENUTO) : corpoAdatto(i.titolo, 116, 4, CONTENUTO), weight: 900, color: '#ffffff', ls: -3, hl }),
      sotto ? el('div', { fontFamily: 'Inter', fontSize: 40, fontWeight: 600, color: c.a_tenue, lineHeight: 1.3 }, sotto) : null,
      azione ? el('div', {}, el('div', {
        backgroundColor: c.evidenza, color: c.a_fondo, borderRadius: 999, padding: '22px 40px',
        fontFamily: 'Inter', fontSize: corpoAdatto(azione, 38, 1, CONTENUTO - 80), fontWeight: 900,
      }, azione)) : null),
    posto ? card(3, posto.top) : null,
  ];
}

// ── B · Foto editoriale ─────────────────────────────────────────────
//
// Dal 24/12/2026 è lo stile di partenza di tutti i brand. Attilio, davanti a
// sei copertine: quelle con «solo la scritta bianca su sfondo nero» e il logo
// «di sottofondo» sono «veramente brutte»; quelle col «disegno fatto veramente
// bene», «il logo fatto bene in basso a sinistra» e «in basso a destra l'altra
// scritta piccolina» sono lo standard. È lo stile editoriale del pilota
// (approvato il 01/11/2026), nei colori di ogni brand.

type ColoriB = { fondo: string; accento: string; suAccento: string; etichetta: string; testo: string; tenue: string };

/** I colori dello stile editoriale: fondo scuro, fascia nel colore del brand. */
function coloriB(c: ColoriLayout): ColoriB {
  const fondo = c.notte;
  const accento = leggibileSu(c.primario, fondo, 3.2);
  return {
    fondo,
    accento,
    suAccento: contrasto('#ffffff', accento) >= contrasto(fondo, accento) ? '#ffffff' : fondo,
    etichetta: leggibileSu(c.primario, fondo, 4.5),
    testo: mescola('#ffffff', fondo, 0.14),
    tenue: mescola('#ffffff', fondo, 0.45),
  };
}

/**
 * I titoli dello stile editoriale: in maiuscolo (asterischi e a capo
 * restano), e una frase evidenziata lunga ha la fascia parola per parola. In
 * maiuscolo a 116 px in una riga stanno una decina di lettere: una frase
 * evidenziata che non può andare a capo («COSA SERVE AL TUO COLLO?»)
 * rimpiccioliva tutto il titolo sotto i 60 px.
 */
function titoloB(t: string): string {
  return String(t || '')
    .replace(/\*([^*\n]+)\*/g, (tutto: string, dentro: string) => {
      const frase = dentro.trim();
      return frase.length <= 12 ? tutto : frase.split(/\s+/).map((p) => `*${p}*`).join(' ');
    })
    .toLocaleUpperCase('it');
}

/**
 * Logo in basso a sinistra: così com'è se si legge sul fondo scuro,
 * altrimenti nella pillola bianca; senza logo, il nome dello studio.
 */
function marchioB(i: InputSlide): Nodo {
  if (i.logo && i.logoSuScuro) {
    return img(i.logo.src, Math.min(380, Math.round(i.logo.w * 64 / Math.max(1, i.logo.h))), 64, { objectFit: 'contain' });
  }
  if (i.logo) return marchio(i, '#ffffff', 76);
  return el('div', { fontFamily: 'Inter', fontSize: 30, fontWeight: 800, color: '#ffffff', letterSpacing: -0.3 }, nomeCorto(i.nome, 30));
}

/** Dove finisce il testo (px dall'alto) e con che corpo, provando i corpi dal più grande. */
function testoSopraLaFoto(titolo: string, corpi: number[], righe: number, sotto: number, entro: number): { corpo: number; fine: number } {
  let corpo = corpi[corpi.length - 1];
  let fine = 0;
  for (const base of corpi) {
    corpo = corpoAdatto(titolo, base, righe, CONTENUTO);
    fine = 150 + altezzaTesto(titolo, corpo, 1.1, CONTENUTO) + sotto;
    if (fine <= entro) break;
  }
  return { corpo, fine };
}

/**
 * La foto nella parte bassa della slide: parte poco sopra la fine del testo,
 * esce dal fondo scuro con una sfumatura e si scurisce in fondo, dove stanno
 * il logo e «SCORRI». Fin dove arriva il testo il fondo è pieno: nessuna riga
 * finisce sopra la foto.
 */
function fotoSotto(i: InputSlide, k: ColoriB, fineTesto: number): Figlio[] {
  const top = Math.max(470, Math.min(760, Math.round(fineTesto - 60)));
  return [
    fotoSlide(i, LARGHEZZA, ALTEZZA - top, { position: 'absolute', left: 0, top }),
    verticale([[k.fondo, 0], [k.fondo, (top + 60) / ALTEZZA], [k.fondo + '00', (top + 240) / ALTEZZA], ['rgba(0,0,0,0)', 0.8], ['rgba(0,0,0,0.72)', 1]]),
  ];
}

function layoutB(i: InputSlide): Figlio[] {
  const c = i.colori;
  const k = coloriB(c);
  const hl = { bg: k.accento, color: k.suAccento };
  const base = el('div', { position: 'absolute', left: 0, top: 0, width: LARGHEZZA, height: ALTEZZA, backgroundColor: k.fondo });
  const luce = (x: number, y: number, forza: number) => radiale(x, y, [[mescola(c.primario, k.fondo, forza), 0], [k.fondo, 0.6]]);
  const etichetta = testoPiano(i.etichetta).toLocaleUpperCase('it').slice(0, 34);
  const testa = el('div', { position: 'absolute', left: M, top: 64, width: CONTENUTO, justifyContent: 'space-between', alignItems: 'center' },
    el('div', { fontFamily: 'Inter', fontSize: 26, fontWeight: 700, letterSpacing: 3.6, color: k.etichetta }, etichetta || ' '),
    contatore(i, k.tenue));
  const piede = el('div', { position: 'absolute', left: M, bottom: 56, width: CONTENUTO, justifyContent: 'space-between', alignItems: 'center' },
    marchioB(i),
    i.indice >= i.totale - 1 ? null : el('div', { fontFamily: 'Inter', fontSize: 26, fontWeight: 700, letterSpacing: 3, color: '#ffffff' }, 'SCORRI ›'));
  const titolone = (testo: string, corpo: number, extra?: Record<string, unknown>) =>
    ricco(testo, { size: corpo, weight: 900, color: '#ffffff', ls: -1, lh: 1.06, hl, extra });
  const riga = (testo: string, corpo: number) =>
    el('div', { fontFamily: 'Inter', fontSize: corpo, fontWeight: 500, color: k.testo, lineHeight: 1.3 }, testo);

  if (i.role === 'cover') {
    const titolo = titoloB(i.titolo);
    let sotto = testoPiano(i.testo || '');
    if (i.foto) {
      const altaSotto = () => (sotto ? 24 + altezzaTesto(sotto, 38, 1.3, CONTENUTO) : 0);
      let posto = testoSopraLaFoto(titolo, [116, 104, 92, 82, 72], 5, altaSotto(), 740);
      // Titolo e sottotitolo troppo lunghi insieme: resta il titolo, la foto non si copre.
      if (posto.fine > 800 && sotto) {
        sotto = '';
        posto = testoSopraLaFoto(titolo, [116, 104, 92, 82, 72], 5, 0, 740);
      }
      return [
        base, ...fotoSotto(i, k, posto.fine), testa,
        el('div', { position: 'absolute', left: M, top: 150, width: CONTENUTO, flexDirection: 'column', gap: 24 },
          titolone(titolo, posto.corpo), sotto ? riga(sotto, 38) : null),
        piede,
      ];
    }
    // Senza immagine (il modello non l'ha data): mai nero piatto, mai il logo
    // di sfondo. Il colore del brand fa luce dietro il titolo.
    return [
      base, luce(82, 14, 0.5), testa,
      centrato(170, 1180, { gap: 30 }, titolone(titolo, corpoAdatto(titolo, 132, 6, CONTENUTO)), sotto ? riga(sotto, 40) : null),
      piede,
    ];
  }

  if (i.role === 'content') {
    const dato = estraiDato(i.titolo);
    const titolo = titoloB(dato ? dato.resto : i.titolo);
    return [
      base, luce(12, 90, 0.72), testa,
      centrato(170, 1180, {},
        el('div', {
          fontFamily: 'Inter', fontSize: dato ? corpoAdatto(dato.dato, 230, 1, CONTENUTO) : 120, fontWeight: 900,
          letterSpacing: dato ? -8 : -4, color: k.etichetta, lineHeight: 1,
        }, dato ? dato.dato : numeroOrdine(i)),
        titolone(titolo, corpoAdatto(titolo, dato ? 60 : 84, 4, CONTENUTO), { marginTop: 28 }),
        i.testo ? ricco(i.testo, { size: corpoAdatto(i.testo, 42, 8, CONTENUTO), weight: 500, color: k.testo, lh: 1.32, hl: { color: k.etichetta }, extra: { marginTop: 44 } }) : null),
      piede,
    ];
  }

  const { sotto, azione } = chiusura(i);
  const titolo = titoloB(i.titolo);
  const pulsante = azione ? el('div', {}, el('div', {
    backgroundColor: k.accento, color: k.suAccento, borderRadius: 999, padding: '22px 40px',
    fontFamily: 'Inter', fontSize: corpoAdatto(azione, 38, 1, CONTENUTO - 80), fontWeight: 900,
  }, azione)) : null;
  if (i.foto) {
    const posto = testoSopraLaFoto(titolo, [96, 84, 72], 4, (sotto ? 26 + altezzaTesto(sotto, 38, 1.3, CONTENUTO) : 0) + (azione ? 26 + 92 : 0), 760);
    // La foto entra solo se sotto il pulsante resta lo spazio per vederla.
    if (posto.fine <= 800) {
      return [
        base, ...fotoSotto(i, k, posto.fine), testa,
        el('div', { position: 'absolute', left: M, top: 150, width: CONTENUTO, flexDirection: 'column', gap: 26 },
          titolone(titolo, posto.corpo), sotto ? riga(sotto, 38) : null, pulsante),
        piede,
      ];
    }
  }
  return [
    base, luce(50, 12, 0.5), testa,
    centrato(170, 1180, { gap: 30 }, titolone(titolo, corpoAdatto(titolo, 112, 4, CONTENUTO)), sotto ? riga(sotto, 40) : null, pulsante),
    piede,
  ];
}

// ── C · Carta clinica ───────────────────────────────────────────────

function layoutC(i: InputSlide): Figlio[] {
  const c = i.colori;
  const scura = i.role === 'cta';
  const fondo = scura ? c.inchiostro : c.carta_clinica;
  const inchiostro = scura ? c.carta_clinica : c.inchiostro;
  const accento = scura ? mescola(c.primario, '#ffffff', 0.45) : leggibileSu(c.primario, c.carta_clinica, 4.5);
  const tenue = scura ? 'rgba(243,239,230,0.72)' : mescola(c.inchiostro, c.carta_clinica, 0.42);
  const etichetta = i.role === 'cover' ? testoPiano(i.etichetta) : '';
  const testa = el('div', {
    position: 'absolute', left: M, top: 76, width: CONTENUTO, justifyContent: 'space-between', alignItems: 'center',
    paddingBottom: 26, borderBottom: `2px solid ${scura ? 'rgba(255,255,255,0.4)' : c.inchiostro}`,
  },
  marchio(i, scura ? '#ffffff' : null, scura ? 60 : 48),
  el('div', { gap: 26, alignItems: 'center', fontFamily: 'Inter', fontSize: 24, fontWeight: 700, letterSpacing: 3, color: inchiostro },
    etichetta ? el('span', {}, etichetta.toLocaleUpperCase('it').slice(0, 34)) : null,
    postSingolo(i) ? null : el('span', { color: tenue }, `${i.indice + 1}/${i.totale}`)));
  const base = el('div', { position: 'absolute', left: 0, top: 0, width: LARGHEZZA, height: ALTEZZA, backgroundColor: fondo });

  if (i.role === 'cover') {
    const sotto = testoPiano(i.testo || '');
    const posto = i.foto ? spazioPerFoto([124, 108, 96, 84, 72, 62], (corpo) =>
      230 + altezzaTesto(i.titolo, corpoAdatto(i.titolo, corpo, 4, CONTENUTO, 'Fraunces'), 1.04, CONTENUTO, 'Fraunces')
        + (sotto ? 30 + altezzaTesto(sotto, 38, 1.3, CONTENUTO) : 0),
    { margine: 50, primaDa: 700, fondo: ALTEZZA - 90, minimo: 300 }) : null;
    const conFoto = !!posto;
    const altaFoto = posto ? Math.min(470, posto.altezza) : 0;
    return [
      base, testa,
      (conFoto
        ? (...f: Figlio[]) => el('div', { position: 'absolute', left: M, top: 230, width: CONTENUTO, flexDirection: 'column', gap: 30 }, ...f)
        : (...f: Figlio[]) => centrato(180, 1170, { gap: 30 }, ...f))(
        ricco(i.titolo, { size: corpoAdatto(i.titolo, posto ? posto.corpo : 144, posto ? 4 : 5, CONTENUTO, 'Fraunces'), weight: 600, family: 'Fraunces', color: inchiostro, ls: -3, lh: 1.0, hl: { color: accento } }),
        sotto ? el('div', { fontFamily: 'Inter', fontSize: 38, fontWeight: 500, color: tenue, lineHeight: 1.3 }, sotto) : null),
      conFoto ? el('div', { position: 'absolute', left: M, bottom: 90, width: CONTENUTO, height: altaFoto, borderRadius: 28, overflow: 'hidden', alignItems: 'flex-start' }, fotoNelRiquadro(i, CONTENUTO, altaFoto)) : null,
      conFoto ? null : el('div', {
        position: 'absolute', left: M, bottom: 80, width: CONTENUTO, justifyContent: 'space-between', paddingTop: 24,
        borderTop: `2px solid ${c.inchiostro}`, fontFamily: 'Inter', fontSize: 26, fontWeight: 700, letterSpacing: 3, color: inchiostro,
      }, el('span', {}, nomeCorto(i.nome, 30).toLocaleUpperCase('it')), postSingolo(i) ? null : el('span', {}, 'SCORRI ›')),
    ];
  }

  if (i.role === 'content') {
    const dato = estraiDato(i.titolo);
    const titolo = dato ? dato.resto : i.titolo;
    return [
      base, testa,
      el('div', { position: 'absolute', left: M, top: 220, width: CONTENUTO, flexDirection: 'column' },
        el('div', { fontFamily: 'Fraunces', fontSize: dato ? corpoAdatto(dato.dato, 270, 1, CONTENUTO, 'Fraunces') : 180, fontWeight: 600, letterSpacing: -8, color: accento, lineHeight: 0.95 }, dato ? dato.dato : numeroOrdine(i)),
        ricco(titolo, { size: corpoAdatto(titolo, 92, 4, CONTENUTO, 'Fraunces'), weight: 600, family: 'Fraunces', color: inchiostro, ls: -2, hl: { color: accento }, extra: { marginTop: 26 } }),
        i.testo ? el('div', { marginTop: 54, borderLeft: `6px solid ${accento}`, paddingLeft: 30 },
          ricco(i.testo, { size: corpoAdatto(i.testo, 38, 8, CONTENUTO - 40), weight: 500, color: inchiostro, lh: 1.32, hl: { color: accento } })) : null),
    ];
  }

  const { sotto, azione } = chiusura(i);
  return [
    base, testa,
    el('div', { position: 'absolute', left: M, top: 300, width: CONTENUTO, flexDirection: 'column', gap: 36 },
      ricco(i.titolo, { size: corpoAdatto(i.titolo, 120, 4, CONTENUTO, 'Fraunces'), weight: 600, family: 'Fraunces', color: inchiostro, ls: -3, lh: 1.0, hl: { color: accento } }),
      sotto ? el('div', { fontFamily: 'Inter', fontSize: 38, fontWeight: 500, color: tenue, lineHeight: 1.3 }, sotto) : null),
    azione ? el('div', {
      position: 'absolute', left: M, bottom: 120, width: CONTENUTO, justifyContent: 'space-between', alignItems: 'center',
      backgroundColor: c.carta_clinica, borderRadius: 24, padding: '34px 40px',
    },
    el('div', { fontFamily: 'Inter', fontSize: corpoAdatto(azione, 34, 1, CONTENUTO - 160), fontWeight: 800, color: c.inchiostro }, azione),
    el('div', { fontFamily: 'Inter', fontSize: 44, fontWeight: 800, color: leggibileSu(c.primario, c.carta_clinica, 4.5) }, '›')) : null,
  ];
}

/** L'albero completo della slide, pronto per Satori (1080×1350). */
export function alberoSlide(i: InputSlide): Nodo {
  const figli = i.layout === 'brand_pieno' ? layoutA(i) : i.layout === 'foto_editoriale' ? layoutB(i) : layoutC(i);
  // Niente overflow hidden: Satori metterebbe una maschera annidata su ogni
  // elemento (20 maschere a slide, il grosso della CPU di Resvg). Taglia già l'SVG.
  return el('div', { position: 'relative', width: LARGHEZZA, height: ALTEZZA, fontFamily: 'Inter' }, ...figli);
}

/** Quali slide del layout vogliono una foto (le altre la ignorano). */
export function vuoleFoto(layout: LayoutId, role: LayoutRole): 'serve' | 'se_c_e' | 'no' {
  if (role === 'content') return 'no';
  if (layout === 'foto_editoriale' && role === 'cover') return 'serve';
  return 'se_c_e';
}

/**
 * La copertina esce sempre con un'immagine, in ogni layout (Attilio,
 * 24/12/2026: le copertine di solo testo «fanno schifo»). Se lo studio non ha
 * una foto sua che c'entra col tema, la produzione ne fa generare una
 * realistica; la chiusura invece usa una foto solo se lo studio ce l'ha.
 */
export function immagineGarantita(role: LayoutRole): boolean {
  return role === 'cover';
}

/**
 * Genoma del brand del pilota delle scoperte (campi `stile_pilota` o
 * `logo_slots`). Fino al 24/12/2026 i suoi caroselli fatti a mano li
 * disegnava il modello sul template vecchio; ora escono dai layout come
 * quelli di tutti. Serve ancora a riconoscere i suoi caroselli di prima.
 */
export function genomaDelPilota(genomaBrand: unknown): boolean {
  if (!genomaBrand || typeof genomaBrand !== 'object') return false;
  const g = genomaBrand as Record<string, unknown>;
  return g.stile_pilota != null || g.logo_slots != null;
}

/**
 * Le slide le disegna ancora il modello delle immagini (NB2) sul template
 * approvato? No, per nessuno. Dal 10/11/2026 restava solo il brand del
 * pilota, e dal 24/12/2026 nemmeno lui: i suoi caroselli fatti a mano
 * uscivano neri, di solo testo e col logo di sfondo (le copertine bocciate da
 * Attilio), mentre quelli dello stile editoriale piacevano. Il testo lo
 * impagina sempre il server, parola per parola; il modello delle immagini fa
 * solo la foto di copertina (vedi immagineGarantita).
 */
export function produceConNb2(_templateCompleto: boolean, _layoutDellaVariante: unknown, _genomaBrand: unknown): boolean {
  return false;
}

/**
 * Brand con un template approvato del tipo vecchio (disegnato dal modello),
 * che non comanda più le slide: la pagina glielo dice.
 */
export function templateVecchio(genesisStatus: unknown, genomaBrand: unknown): boolean {
  if (genesisStatus !== 'locked') return false;
  const layout = genomaBrand && typeof genomaBrand === 'object' ? (genomaBrand as { layout?: unknown }).layout : null;
  return !isLayoutId(layout);
}

/**
 * Layout proposto per primo: la foto editoriale, per tutti. Fino al
 * 24/12/2026 la prendeva solo chi aveva foto sue (nessuno, nei fatti); ora la
 * copertina ha sempre un'immagine (vedi immagineGarantita).
 */
export function layoutConsigliato(_haFoto?: boolean): LayoutId {
  return 'foto_editoriale';
}

/**
 * Layout di base per un brand senza template approvato né stile scelto: le
 * slide escono lo stesso (Attilio, 07/11/2026: «se qualcuno non mette il
 * brand, devi comunque generare delle immagini fighe»). Dal 24/12/2026 è la
 * foto editoriale per tutti: prima era il fondo pieno nel colore del brand,
 * e senza foto dello studio le copertine uscivano di solo testo. Il layout
 * scritto nel genoma dal wizard appena aperto non è una scelta: conta solo il
 * template approvato o lo stile scelto in Impostazioni (vedi layoutScelto).
 */
export function layoutDiBase(_genomeLayout?: unknown, _haFoto?: boolean): LayoutId {
  return 'foto_editoriale';
}

const PAROLE_VUOTE = new Set([
  'perché', 'perche', 'quanti', 'quante', 'quanto', 'quando', 'quale', 'quali', 'come', 'cosa', 'dove',
  'sempre', 'anche', 'ancora', 'molto', 'tutti', 'tutte', 'tutto', 'questo', 'questa', 'questi', 'prima',
  'dopo', 'senza', 'della', 'delle', 'degli', 'nella', 'nelle', 'nostro', 'nostra', 'vostro', 'vostra',
  'essere', 'fare', 'stai', 'sono', 'hanno', 'puoi', 'devi', 'ogni', 'oppure', 'però', 'perciò',
]);

/**
 * Titoli della produzione senza asterischi: si evidenzia la parola piena più
 * lunga (a parità, la più avanti), mai le parole di servizio.
 */
export function evidenziaAuto(titolo: string): string {
  const t = String(titolo || '');
  if (t.includes('*')) return t;
  const parole = [...t.matchAll(/[a-zA-ZÀ-ÖØ-öø-ɏ][a-zA-ZÀ-ÖØ-öø-ɏ'’]*/gu)];
  let scelta: { da: number; w: string } | null = null;
  for (const p of parole) {
    // «L'agenda» → si evidenzia «agenda».
    const w = p[0].replace(/^[a-zA-ZÀ-ÖØ-öø-ɏ]+['’]/u, '');
    if (w.length < 5 || PAROLE_VUOTE.has(w.toLocaleLowerCase('it'))) continue;
    if (!scelta || w.length >= scelta.w.length) scelta = { da: (p.index ?? 0) + p[0].length - w.length, w };
  }
  if (!scelta) return t;
  return t.slice(0, scelta.da) + '*' + scelta.w + '*' + t.slice(scelta.da + scelta.w.length);
}
