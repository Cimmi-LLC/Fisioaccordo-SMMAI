// Video virali da copiare: lettura dei dati di Apify (Reel Instagram, TikTok,
// Libreria inserzioni Meta), punteggio outlier e regole del copione
// «Duplica questo video».
//
// Metodo: Short Form Academy di Kallaway (vault Generale,
// wiki/concepts/metodo-contenuti-organici-kallaway.md):
//   - outlier = visualizzazioni ÷ media del canale negli ultimi 3 mesi;
//     da studiare sopra 5x, il sistema a batch cerca il 10x;
//   - le probabili sponsorizzate (engagement sotto un terzo di quello tipico
//     del canale) si nascondono: lo calcola la vista virali_video_vista;
//   - copia esatta = cambia 1 mattoncino, copia vicina = ne cambia 2-3.
// Per i soldi: un'inserzione che resta accesa per settimane sta vendendo,
// nessuno paga per mesi un video che non rende. Le ricerche per parola chiave
// portano anche prodotti e pagine fuori tema: Gemini le classifica e l'app
// mostra di serie solo studi e professionisti.
//
// File specchio: identico in supabase/functions/_shared/brand/virali.ts
// (lo controlla mirrorSync.test.ts). Importa solo altri file specchiati, con
// l'estensione .ts: così serve uguale a Vite e a Deno.

import { claimSanitari } from './metodoCopy.ts';
import { FRASE_CAUTELA, alSingolare, autotestSenzaCautela, promozioniSanitarie, refusiDelTesto, type RigaSemaforo, type Voce } from './semaforo.ts';
import { azionePerIlPaziente, tempiDaParole, contaParole } from './copioneReel.ts';
import { alPluraleDelloStudio, alTu, civiciInCifre, correggiForme, primaPersonaSingolare, senzaTelefonoDetto, telefoniDetti, telefoniInCifre, vociAlVoi } from './parlato.ts';

export type Piattaforma = 'instagram' | 'tiktok';
export type Paese = 'IT' | 'US' | 'ALTRO';
export type TipoCopia = 'esatta' | 'vicina';

export const PAESI: Array<{ id: Paese; label: string }> = [
  { id: 'IT', label: 'Italia' },
  { id: 'US', label: 'USA' },
  { id: 'ALTRO', label: 'Altro' },
];

/** Outlier da studiare (Kallaway 2.4) e outlier forte (sistema a batch). */
export const OUTLIER_DA_STUDIARE = 5;
export const OUTLIER_FORTE = 10;
/** Giorni della media mobile del canale. */
export const GIORNI_MEDIA = 90;
/** Sotto questi video negli ultimi 90 giorni la media usa tutti quelli letti. */
const MINIMO_VIDEO_MEDIA = 5;

export type VideoLetto = {
  piattaforma: Piattaforma;
  handle: string;
  external_id: string;
  shortcode: string | null;
  url: string;
  didascalia: string;
  pubblicato_il: string | null;
  durata_s: number | null;
  views: number | null;
  likes: number | null;
  commenti: number | null;
  condivisioni: number | null;
  salvataggi: number | null;
  copertina_url: string | null;
  video_url: string | null;
  follower: number | null;
  trascrizione: string | null;
};

export type InserzioneLetta = {
  ad_id: string;
  pagina: string;
  pagina_id: string | null;
  iniziata_il: string | null;
  finita_il: string | null;
  attiva: boolean;
  giorni: number | null;
  varianti: number;
  testo: string;
  titolo: string;
  link: string | null;
  cta: string | null;
  piattaforme: string[];
  video_url: string | null;
  copertina_url: string | null;
};

// ── Handle e link ───────────────────────────────────────────────────────

/** Riconosce la piattaforma da un link incollato. */
export function piattaformaDaLink(raw: string): Piattaforma | null {
  const s = raw.trim().toLowerCase();
  if (s.includes('tiktok.com')) return 'tiktok';
  if (s.includes('instagram.com')) return 'instagram';
  return null;
}

/** "@Nome", "https://www.instagram.com/nome/?hl=it", "tiktok.com/@nome" → "nome". */
export function normalizzaHandle(raw: string): string {
  let s = raw.trim();
  s = s.replace(/^https?:\/\//i, '').replace(/^(www\.|m\.|vm\.)/i, '');
  s = s.replace(/^(instagram\.com|tiktok\.com)\/?/i, '');
  s = s.split(/[/?#\s]/)[0] || '';
  s = s.replace(/^@/, '');
  return s.toLowerCase();
}

export function handleValido(handle: string): boolean {
  return /^[a-z0-9._]{1,30}$/.test(handle);
}

/** Pagina del video sulla piattaforma, da incorporare nell'app. */
export function urlIncorporato(piattaforma: Piattaforma, externalId: string, shortcode: string | null): string | null {
  if (piattaforma === 'instagram') return shortcode ? `https://www.instagram.com/reel/${shortcode}/embed/` : null;
  return externalId ? `https://www.tiktok.com/embed/v2/${externalId}` : null;
}

export function urlProfilo(piattaforma: Piattaforma, handle: string): string {
  return piattaforma === 'instagram' ? `https://www.instagram.com/${handle}/` : `https://www.tiktok.com/@${handle}`;
}

/** Ricerca nella Libreria inserzioni: solo inserzioni video attive. */
export function urlRicercaInserzioni(paese: Paese, ricerca: string): string {
  const p = new URLSearchParams({
    active_status: 'active',
    ad_type: 'all',
    country: paese === 'ALTRO' ? 'ALL' : paese,
    q: ricerca,
    search_type: 'keyword_unordered',
    media_type: 'video',
  });
  return `https://www.facebook.com/ads/library/?${p.toString()}`;
}

export function urlInserzione(adId: string): string {
  return `https://www.facebook.com/ads/library/?id=${encodeURIComponent(adId)}`;
}

// ── Lettura dei dati Apify ──────────────────────────────────────────────

type Grezzo = Record<string, unknown>;

function numero(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) && Number(v) >= 0) return Number(v);
  return null;
}

function testo(v: unknown, max = 2200): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

function primo<T>(...valori: Array<T | null | undefined>): T | null {
  for (const v of valori) if (v !== null && v !== undefined) return v;
  return null;
}

function dataIso(v: unknown): string | null {
  if (typeof v === 'number' && v > 0) {
    // secondi (TikTok, Meta) o millisecondi
    const ms = v < 1e12 ? v * 1000 : v;
    return new Date(ms).toISOString();
  }
  if (typeof v === 'string' && v.trim()) {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

/** Riga di apify~instagram-reel-scraper. null se non è un video leggibile. */
export function leggiReelInstagram(item: Grezzo): VideoLetto | null {
  if (!item || item.error) return null;
  const shortcode = typeof item.shortCode === 'string' ? item.shortCode : null;
  const id = typeof item.id === 'string' || typeof item.id === 'number' ? String(item.id) : shortcode;
  const handle = typeof item.ownerUsername === 'string' ? item.ownerUsername.toLowerCase() : '';
  const eVideo = item.type === 'Video' || item.productType === 'clips' || !!item.videoUrl;
  if (!id || !handle || !eVideo) return null;
  const url = typeof item.url === 'string' && item.url
    ? item.url
    : shortcode ? `https://www.instagram.com/reel/${shortcode}/` : '';
  if (!url) return null;
  // videoPlayCount = il numero mostrato sul reel; videoViewCount è il vecchio conteggio.
  const views = primo(numero(item.videoPlayCount), numero(item.videoViewCount));
  return {
    piattaforma: 'instagram',
    handle,
    external_id: id,
    shortcode,
    url,
    didascalia: testo(item.caption),
    pubblicato_il: dataIso(item.timestamp),
    durata_s: numero(item.videoDuration),
    views,
    // Instagram dà -1 quando i like sono nascosti: numero() lo scarta.
    likes: numero(item.likesCount),
    commenti: numero(item.commentsCount),
    condivisioni: primo(numero(item.sharesCount), numero(item.reshareCount), numero(item.shareCount)),
    salvataggi: null,
    copertina_url: typeof item.displayUrl === 'string' ? item.displayUrl : null,
    video_url: typeof item.videoUrl === 'string' ? item.videoUrl : null,
    follower: null,
    trascrizione: typeof item.transcript === 'string' && item.transcript.trim() ? item.transcript.slice(0, 8000) : null,
  };
}

/** Riga di clockworks~tiktok-scraper. null per caroselli di foto e righe d'errore. */
export function leggiVideoTiktok(item: Grezzo): VideoLetto | null {
  if (!item || item.error || item.isSlideshow) return null;
  const id = typeof item.id === 'string' || typeof item.id === 'number' ? String(item.id) : null;
  const autore = (item.authorMeta || {}) as Grezzo;
  const handle = typeof autore.name === 'string' ? autore.name.toLowerCase() : '';
  if (!id || !handle) return null;
  const meta = (item.videoMeta || {}) as Grezzo;
  const media = Array.isArray(item.mediaUrls) ? (item.mediaUrls as unknown[]).filter((u) => typeof u === 'string') as string[] : [];
  const url = typeof item.webVideoUrl === 'string' && item.webVideoUrl
    ? item.webVideoUrl
    : `https://www.tiktok.com/@${handle}/video/${id}`;
  return {
    piattaforma: 'tiktok',
    handle,
    external_id: id,
    shortcode: null,
    url,
    didascalia: testo(item.text),
    pubblicato_il: dataIso(item.createTimeISO) || dataIso(item.createTime),
    durata_s: numero(meta.duration),
    views: numero(item.playCount),
    likes: numero(item.diggCount),
    commenti: numero(item.commentCount),
    condivisioni: numero(item.shareCount),
    salvataggi: numero(item.collectCount),
    copertina_url: (typeof meta.coverUrl === 'string' && meta.coverUrl) || (typeof meta.originalCoverUrl === 'string' && meta.originalCoverUrl) || null,
    video_url: media[0] || (typeof meta.downloadAddr === 'string' ? meta.downloadAddr : null),
    follower: numero(autore.fans),
    trascrizione: null,
  };
}

/** Handle che Apify non ha trovato (profilo privato, sbagliato o chiuso). */
export function handleInErrore(items: Grezzo[]): string[] {
  const out = new Set<string>();
  for (const it of items) {
    if (!it || !it.error) continue;
    const grezzo = [it.username, it.inputUrl, it.url, it.input].find((v) => typeof v === 'string') as string | undefined;
    if (grezzo) {
      const h = normalizzaHandle(grezzo);
      if (handleValido(h)) out.add(h);
    }
  }
  return [...out];
}

/** Giorni fra due date (YYYY-MM-DD o ISO), estremi compresi. */
export function giorniFra(inizio: string, fine: string): number {
  const a = Date.parse(inizio.slice(0, 10) + 'T00:00:00Z');
  const b = Date.parse(fine.slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 0;
  return Math.round((b - a) / 86400000) + 1;
}

/** Riga di apify~facebook-ads-scraper. null se l'inserzione non ha un video. */
export function leggiInserzione(item: Grezzo, oggi: Date): InserzioneLetta | null {
  if (!item || item.error) return null;
  const adId = primo(
    typeof item.adArchiveID === 'string' || typeof item.adArchiveID === 'number' ? String(item.adArchiveID) : null,
    typeof item.adArchiveId === 'string' || typeof item.adArchiveId === 'number' ? String(item.adArchiveId) : null,
  );
  if (!adId) return null;
  const snap = (item.snapshot || {}) as Grezzo;
  const carte = Array.isArray(snap.cards) ? (snap.cards as Grezzo[]) : [];
  const video = [...(Array.isArray(snap.videos) ? (snap.videos as Grezzo[]) : []), ...carte]
    .find((v) => v && (v.videoSdUrl || v.videoHdUrl));
  if (!video) return null;

  const inizio = dataIso(item.startDate) || dataIso(item.startDateFormatted);
  const fine = dataIso(item.endDate) || dataIso(item.endDateFormatted);
  const attiva = item.isActive === true || item.isActive === 'true';
  const oggiIso = oggi.toISOString();
  // Meta mette come fine la data di oggi per le inserzioni ancora accese.
  const termine = attiva ? oggiIso : (fine || oggiIso);
  const giorni = inizio ? giorniFra(inizio, termine) : null;
  const corpo = (snap.body || {}) as Grezzo;
  const primaCarta = carte[0] || {};

  return {
    ad_id: adId,
    pagina: testo(item.pageName || snap.pageName, 200) || 'Pagina sconosciuta',
    pagina_id: primo(
      typeof item.pageID === 'string' || typeof item.pageID === 'number' ? String(item.pageID) : null,
      typeof item.pageId === 'string' || typeof item.pageId === 'number' ? String(item.pageId) : null,
    ),
    iniziata_il: inizio ? inizio.slice(0, 10) : null,
    finita_il: attiva ? null : (fine ? fine.slice(0, 10) : null),
    attiva,
    giorni,
    varianti: Math.max(1, numero(item.collationCount) ?? 1),
    testo: senzaSegnaposto(testo(corpo.text)) || senzaSegnaposto(testo((primaCarta as Grezzo).body)),
    titolo: senzaSegnaposto(testo(snap.title, 300)) || senzaSegnaposto(testo((primaCarta as Grezzo).title, 300)),
    link: (typeof snap.linkUrl === 'string' && snap.linkUrl) || (typeof (primaCarta as Grezzo).linkUrl === 'string' ? (primaCarta as Grezzo).linkUrl as string : null),
    cta: (typeof snap.ctaText === 'string' && snap.ctaText) || null,
    piattaforme: Array.isArray(item.publisherPlatform) ? (item.publisherPlatform as unknown[]).map(String) : [],
    // Per guardarlo con l'AI basta la qualità bassa: pesa meno.
    video_url: (video.videoSdUrl as string) || (video.videoHdUrl as string) || null,
    copertina_url: typeof video.videoPreviewImageUrl === 'string' ? video.videoPreviewImageUrl : null,
  };
}

/** Le inserzioni di catalogo hanno «{{product.brand}}» al posto del testo: si toglie. */
export function senzaSegnaposto(s: string): string {
  return s.replace(/\{\{[^}]*\}\}/g, '').replace(/[ \t]{2,}/g, ' ').trim();
}

// ── Inserzioni: studi, prodotti, fuori tema ─────────────────────────────

export type CategoriaInserzione = 'studio' | 'prodotto' | 'fuori_tema';
const CATEGORIE: CategoriaInserzione[] = ['studio', 'prodotto', 'fuori_tema'];

export type InserzioneDaClassificare = {
  pagina: string;
  testo: string;
  titolo: string;
  link: string | null;
  professione: string;
};

export const SISTEMA_CATEGORIE = `Classifichi inserzioni della Libreria inserzioni di Meta. Servono a fisioterapisti, osteopati e nutrizionisti per copiare le inserzioni che portano pazienti: tieni come "studio" solo quelle che un professionista sanitario potrebbe rifare per il suo studio. Rispondi solo con JSON valido.`;

export function promptCategorie(lista: InserzioneDaClassificare[]): string {
  const righe = lista.map((a, i) => {
    let sito = '';
    try {
      const u = a.link ? new URL(a.link) : null;
      if (u) sito = (u.hostname.replace(/^www\./, '') + (u.pathname === '/' ? '' : u.pathname)).slice(0, 80);
    } catch { /* link non valido */ }
    const corpo = [a.titolo, a.testo].filter(Boolean).join(' · ').replace(/\s+/g, ' ').slice(0, 500);
    return `${i + 1}. Pagina: ${a.pagina} | Ricerca per: ${a.professione}${sito ? ` | Sito: ${sito}` : ''} | Testo: ${corpo || '(nessun testo)'}`;
  });
  return `Per ogni inserzione scegli una categoria.

"studio": la pubblica uno studio, un centro, una clinica, un poliambulatorio, una palestra riabilitativa o un singolo professionista della salute o del movimento (fisioterapista, osteopata, chiropratico, nutrizionista, dietista, medico, posturologo, chinesiologo, personal trainer) per portare pazienti o clienti ai propri servizi: visite, sedute, percorsi, programmi, consulenze anche online, o per farsi seguire sui social.
"prodotto": vende un oggetto o un prodotto per la salute, il dolore o il peso senza un professionista che offre il proprio servizio: creme, integratori, solette, tutori, cuscini, materassi, dispositivi, app, farmaci da banco, pasti.
"fuori_tema": tutto il resto: non parla di salute, dolore, movimento o alimentazione (animali, religione, bevande, abbigliamento, corsi su altro), oppure si rivolge ai professionisti invece che ai pazienti (formazione, corsi ECM, software, attrezzature per studi).

Una pagina col nome di una persona o di una community che racconta una storia e porta a un negozio o a una pagina di vendita (try…, shop, /products/, /lander, offer, vsl) è "prodotto": conta dove porta il link, non il nome.
Nel dubbio fra "studio" e "prodotto" scegli "prodotto". Se il testo manca, decidi dal nome della pagina e dal sito.

${righe.join('\n')}

Rispondi con questo JSON, una voce per ogni inserzione, nello stesso ordine:
{"risposte": [{"n": 1, "categoria": "studio"}]}`;
}

/** Una categoria per inserzione, nello stesso ordine; null dove la risposta manca o non è valida. */
export function leggiCategorie(raw: string, quante: number): Array<CategoriaInserzione | null> {
  const j = estraiJson(raw) as Grezzo;
  const risposte = Array.isArray(j.risposte) ? (j.risposte as Grezzo[]) : [];
  const esito: Array<CategoriaInserzione | null> = Array.from({ length: quante }, () => null);
  for (const r of risposte) {
    const n = numero(r?.n);
    const c = typeof r?.categoria === 'string' ? (r.categoria.trim().toLowerCase().replace(/[\s-]+/g, '_') as CategoriaInserzione) : null;
    if (n === null || !Number.isInteger(n) || n < 1 || n > quante || !c || !CATEGORIE.includes(c)) continue;
    esito[n - 1] = c;
  }
  return esito;
}

// ── Punteggi ────────────────────────────────────────────────────────────

export type PerMedia = { handle: string; views: number | null; pubblicato_il: string | null };

/**
 * Media delle visualizzazioni per canale: video degli ultimi 90 giorni; se
 * sono meno di 5, tutti i video letti (il canale pubblica poco).
 */
export function medieCanale(video: PerMedia[], oggi: Date): Map<string, number> {
  const limite = oggi.getTime() - GIORNI_MEDIA * 86400000;
  const perHandle = new Map<string, PerMedia[]>();
  for (const v of video) {
    if (v.views === null || v.views === undefined) continue;
    const lista = perHandle.get(v.handle) || [];
    lista.push(v);
    perHandle.set(v.handle, lista);
  }
  const medie = new Map<string, number>();
  for (const [handle, lista] of perHandle) {
    const recenti = lista.filter((v) => v.pubblicato_il && Date.parse(v.pubblicato_il) >= limite);
    const base = recenti.length >= MINIMO_VIDEO_MEDIA ? recenti : lista;
    const somma = base.reduce((s, v) => s + (v.views as number), 0);
    const media = somma / base.length;
    if (media > 0) medie.set(handle, media);
  }
  return medie;
}

export function outlier(views: number | null, media: number | undefined): number | null {
  if (views === null || !media || media <= 0) return null;
  return Math.round((views / media) * 10) / 10;
}

/** (like + commenti + condivisioni + salvataggi) ÷ visualizzazioni. */
export function engagement(v: Pick<VideoLetto, 'views' | 'likes' | 'commenti' | 'condivisioni' | 'salvataggi'>): number | null {
  if (!v.views) return null;
  const parti = [v.likes, v.commenti, v.condivisioni, v.salvataggi].filter((n): n is number => typeof n === 'number');
  if (parti.length === 0) return null;
  return Math.round((parti.reduce((s, n) => s + n, 0) / v.views) * 10000) / 10000;
}

// ── Stesso video su due piattaforme ─────────────────────────────────────
// Prova dal vivo del 01/12/2026: il video che l'autore pubblica sia su
// Instagram sia su TikTok compariva due volte in libreria (stessa
// didascalia, due card). Si tiene la prima copia della lista, che è già in
// ordine (outlier, visualizzazioni o salvataggi): quella andata meglio.

export type PerDoppione = { handle: string; didascalia?: string | null; durata_s?: number | null };

type Impronta = { handle: string; testo: string; durata: number | null };

/** La didascalia ridotta a lettere e numeri: emoji, accenti, maiuscole e punteggiatura non contano. */
export function testoPerDoppione(didascalia: string | null | undefined): string {
  return String(didascalia || '')
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/gu, ' ')
    .trim();
}

function impronta(v: PerDoppione): Impronta {
  return { handle: String(v.handle || '').toLowerCase(), testo: testoPerDoppione(v.didascalia).slice(0, 60), durata: v.durata_s ?? null };
}

function stesseImpronte(a: Impronta, b: Impronta): boolean {
  if (a.handle !== b.handle) return false;
  const corto = Math.min(a.testo.length, b.testo.length);
  // Didascalie troppo corte («Ogni volta così») non bastano a dire che è lo stesso video.
  if (corto < 20 || a.testo.slice(0, corto) !== b.testo.slice(0, corto)) return false;
  return a.durata === null || b.durata === null || Math.abs(a.durata - b.durata) <= 2;
}

/** Stesso video su due piattaforme: stesso autore, una didascalia che comincia come l'altra, durata quasi uguale. */
export function stessoVideo(a: PerDoppione, b: PerDoppione): boolean {
  return stesseImpronte(impronta(a), impronta(b));
}

/** Toglie i video già comparsi prima nella lista o in `giaVisti` (le pagine già caricate). */
export function senzaDoppioni<T extends PerDoppione>(lista: T[], giaVisti: PerDoppione[] = []): T[] {
  const tenuti = giaVisti.map(impronta);
  const fuori: T[] = [];
  for (const v of lista) {
    const i = impronta(v);
    if (tenuti.some((w) => stesseImpronte(i, w))) continue;
    tenuti.push(i);
    fuori.push(v);
  }
  return fuori;
}

export type LivelloSoldi = 'forte' | 'buono' | 'prova';

/** Quanto «fa soldi» un'inserzione, da quanto resta accesa e da quante varianti ha. */
export function livelloSoldi(giorni: number | null, varianti: number): LivelloSoldi {
  if ((giorni ?? 0) >= 90 || varianti >= 5) return 'forte';
  if ((giorni ?? 0) >= 30) return 'buono';
  return 'prova';
}

// Note revisione v4 (27/11/2026): il titolo «Inserzioni che fanno soldi»
// prometteva soldi. Si dice quello che si misura: da quanto è accesa.
export const ETICHETTA_SOLDI: Record<LivelloSoldi, string> = {
  forte: 'Accesa da mesi',
  buono: 'Accesa da settimane',
  prova: 'In prova',
};

/** 1.234.567 → "1,2 Mln", 45.300 → "45,3 mila", 980 → "980". */
export function numeroBreve(n: number | null | undefined): string {
  if (n === null || n === undefined) return '–';
  const f = (x: number) => (Math.round(x * 10) / 10).toString().replace('.', ',');
  if (n >= 1_000_000) return `${f(n / 1_000_000)} Mln`;
  if (n >= 10_000) return `${f(n / 1000)} mila`;
  return Math.round(n).toLocaleString('it-IT');
}

// ── Analisi del video (mattoncini di Kallaway) ──────────────────────────

export const FORMAT_KALLAWAY = [
  'Breakdown / explainer', 'Case study', 'Problema-soluzione', 'Errore / trappola', 'Tutorial',
  'Listicle', 'Scenario ipotetico', 'A vs B', 'Q&A / clip d\'intervista', 'Classifica / tier list',
  'Livelli (3 livelli)', 'Reaction', 'Sketch', 'Hero\'s journey', 'Lezione personale',
  'Day in the life', 'Aggiornamento personale', 'About me', 'Serie a episodi', 'Challenge',
];

export const SPOKEN_HOOK_KALLAWAY = [
  'secret reveal', 'case study', 'problema', 'controcorrente', 'negativo', 'educativo', 'lista',
  'scenario', 'confronto', 'domanda', 'classifica', 'autorità', 'esperienza personale',
];

export type AnalisiVideo = {
  lingua: string;
  durata_s: number | null;
  trascrizione: Array<{ t: string; testo: string; it: string }>;
  testi_a_schermo: Array<{ t: string; testo: string }>;
  format: string;
  topic: string;
  seed: string;
  contrarian_take: string;
  hook: { parlato: string; testo: string; visivo: string; tipo_parlato: string };
  struttura: string[];
  cta: { testo: string; tipo: string };
  layout: string;
  inquadratura: string;
  elementi: string[];
  perche_funziona: string[];
  semplice: boolean;
  cosa_serve: string[];
  /**
   * Il video si può rifare per uno studio? false per balli, trend audio,
   * transizioni di outfit: niente parlato e nessuna struttura da trasferire.
   * Manca nelle analisi salvate prima del 01/12/2026: decide videoAdatto().
   */
  adatto?: boolean;
  motivo_non_adatto?: string;
};

export const SISTEMA_ANALISI = `Sei l'analista dei video brevi di FisioAccordo e usi il metodo Short Form Academy di Kallaway.
Guardi il video intero (immagini, audio, testo a schermo) e lo smonti nei suoi mattoncini: format, topic, seed, contrarian take, hook parlato, hook visivo, testo dell'hook, struttura, CTA, layout, elementi.
Descrivi solo quello che c'è davvero nel video. Scrivi in italiano; la trascrizione resta nella lingua del video, con la traduzione italiana accanto se il video non è in italiano.
Rispondi solo con JSON valido.`;

export function promptAnalisi(contesto: { piattaforma: string; handle: string; didascalia: string; trascrizione?: string | null }): string {
  return `Video ${contesto.piattaforma} di @${contesto.handle}.
Didascalia: ${contesto.didascalia ? contesto.didascalia.slice(0, 1200) : '(nessuna)'}
${contesto.trascrizione ? `Trascrizione automatica (può avere errori, il video vale di più): ${contesto.trascrizione.slice(0, 4000)}\n` : ''}
Format possibili (scegline uno, il nome esatto): ${FORMAT_KALLAWAY.join(' · ')}.
Tipi di hook parlato: ${SPOKEN_HOOK_KALLAWAY.join(' · ')}.

"semplice" è true solo se il video si rifà da soli col telefono parlando in camera (al massimo testo a schermo), senza altre persone, senza oggetti particolari e senza b-roll da girare apposta.
"adatto" è false se il video non si può rifare per uno studio sanitario perché non ha né un parlato né una struttura che si trasferisce su un altro tema (balli, coreografie, trend audio in playback, transizioni di outfit, scenette senza un messaggio): in "motivo_non_adatto" scrivi perché, in una frase semplice. Altrimenti true e motivo vuoto.

JSON:
{
  "lingua": "it | en | ...",
  "durata_s": 0,
  "trascrizione": [{ "t": "0:00", "testo": "frase come detta nel video", "it": "traduzione italiana, vuoto se è già italiano" }],
  "testi_a_schermo": [{ "t": "0:00", "testo": "..." }],
  "format": "uno dei 20 format",
  "topic": "2-3 parole",
  "seed": "la premessa del video in una riga",
  "contrarian_take": "la convinzione comune che il video smonta, in una riga",
  "hook": { "parlato": "prima frase detta", "testo": "testo a schermo nei primi secondi", "visivo": "cosa si vede e cosa fa chi parla nei primi 3 secondi", "tipo_parlato": "uno dei 13 tipi" },
  "struttura": ["passaggio 1 con cosa succede", "passaggio 2", "..."],
  "cta": { "testo": "la CTA come detta o scritta", "tipo": "follow | engagement | lead | nessuna" },
  "layout": "es. talking head in primo piano, voce fuori campo con b-roll, green screen, due persone",
  "inquadratura": "inquadratura, camera fissa o a mano, luce, ambiente",
  "elementi": ["grafiche, oggetti, musica, effetti sonori, sottotitoli..."],
  "perche_funziona": ["3 motivi concreti, citando frasi o momenti del video"],
  "semplice": true,
  "cosa_serve": ["cosa serve per rifarlo"],
  "adatto": true,
  "motivo_non_adatto": ""
}`;
}

function stringhe(v: unknown, max = 30): string[] {
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).slice(0, max).map((x) => (x as string).trim()) : [];
}

function sezioneTesto(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

/** Toglie i ```json ... ``` attorno alla risposta, se ci sono. */
export function estraiJson(raw: string): unknown {
  const pulito = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const inizio = pulito.indexOf('{');
  const fine = pulito.lastIndexOf('}');
  if (inizio < 0 || fine <= inizio) throw new Error('Risposta senza JSON');
  return JSON.parse(pulito.slice(inizio, fine + 1));
}

export function leggiAnalisi(raw: string): AnalisiVideo {
  const j = estraiJson(raw) as Grezzo;
  const hook = (j.hook || {}) as Grezzo;
  const cta = (j.cta || {}) as Grezzo;
  const righe = Array.isArray(j.trascrizione) ? (j.trascrizione as Grezzo[]) : [];
  const schermo = Array.isArray(j.testi_a_schermo) ? (j.testi_a_schermo as Grezzo[]) : [];
  const analisi: AnalisiVideo = {
    lingua: sezioneTesto(j.lingua) || 'it',
    durata_s: numero(j.durata_s),
    trascrizione: righe
      .filter((r) => r && typeof r.testo === 'string' && r.testo.trim())
      .slice(0, 120)
      .map((r) => ({ t: sezioneTesto(r.t), testo: sezioneTesto(r.testo), it: sezioneTesto(r.it) })),
    testi_a_schermo: schermo
      .filter((r) => r && typeof r.testo === 'string' && r.testo.trim())
      .slice(0, 60)
      .map((r) => ({ t: sezioneTesto(r.t), testo: sezioneTesto(r.testo) })),
    format: sezioneTesto(j.format),
    topic: sezioneTesto(j.topic),
    seed: sezioneTesto(j.seed),
    contrarian_take: sezioneTesto(j.contrarian_take),
    hook: {
      parlato: sezioneTesto(hook.parlato),
      testo: sezioneTesto(hook.testo),
      visivo: sezioneTesto(hook.visivo),
      tipo_parlato: sezioneTesto(hook.tipo_parlato),
    },
    struttura: stringhe(j.struttura, 20),
    cta: { testo: sezioneTesto(cta.testo), tipo: sezioneTesto(cta.tipo) },
    layout: sezioneTesto(j.layout),
    inquadratura: sezioneTesto(j.inquadratura),
    elementi: stringhe(j.elementi, 20),
    perche_funziona: stringhe(j.perche_funziona, 6),
    semplice: j.semplice === true,
    cosa_serve: stringhe(j.cosa_serve, 10),
    ...(typeof j.adatto === 'boolean' ? { adatto: j.adatto } : {}),
    ...(sezioneTesto(j.motivo_non_adatto) ? { motivo_non_adatto: sezioneTesto(j.motivo_non_adatto) } : {}),
  };
  if (analisi.trascrizione.length === 0 && !analisi.hook.parlato && analisi.struttura.length === 0) {
    throw new Error('Analisi vuota: il video non è stato letto');
  }
  return analisi;
}

// ── Video adatto a essere rifatto ───────────────────────────────────────
// Note revisione v4 (27/11/2026): un video di ballo, «Copia esatta» senza
// argomento, due minuti di attesa e poi niente copione e nessun messaggio.
// Prima si dice se il video si può rifare per uno studio.

const SENZA_MESSAGGIO = /\bcoreografi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bball(?:o|a|ano|are|etto|erin[a-zA-ZÀ-ÖØ-öø-ɏ]*)\b|\bdanz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdanc(?:e|ing|er)\b|\boutfit\b|\blip\s?-?sync\b|\bplayback\b|\btrend\s+(?:audio|musical[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\baudio\s+(?:di\s+tendenza|virale)\b|\btransizion[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:di|tra|fra)\s+(?:outfit|vestiti|abiti|look)/iu;

/**
 * Il video ha un parlato o una struttura che si trasferisce su un tema dello
 * studio? Decide prima il modello («adatto»), poi due controlli sul letto:
 * niente parole né testo a schermo, oppure poco parlato e un video che vive
 * di ballo, musica o cambi d'abito.
 */
export function videoAdatto(a: AnalisiVideo | null | undefined): { adatto: boolean; motivo: string } {
  if (!a) return { adatto: true, motivo: '' };
  if (a.adatto === false) {
    return { adatto: false, motivo: a.motivo_non_adatto || 'Nel video non c\'è un parlato né una struttura da rifare per uno studio.' };
  }
  const parlato = contaParole((a.trascrizione || []).map((r) => r.testo).join(' '));
  const schermo = contaParole((a.testi_a_schermo || []).map((r) => r.testo).join(' '));
  if (parlato < 10 && schermo < 8) {
    return { adatto: false, motivo: 'Nel video non si parla e non c\'è un testo da adattare: funziona per le immagini e la musica.' };
  }
  const descrizione = [a.format, a.layout, a.seed, a.topic, ...(a.elementi || []), ...(a.perche_funziona || [])].join(' ');
  if (a.adatto !== true && parlato < 25 && SENZA_MESSAGGIO.test(descrizione)) {
    return { adatto: false, motivo: 'Il video funziona per il ballo, la musica o i cambi d\'abito, non per quello che dice: non si trasferisce su un tema del tuo studio.' };
  }
  return { adatto: true, motivo: '' };
}

// ── Di cosa parla il video (una riga sulla card) ────────────────────────

function tagliaParole(t: string, max: number): string {
  const s = t.replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const corto = s.slice(0, max);
  const spazio = corto.lastIndexOf(' ');
  return (spazio > max * 0.6 ? corto.slice(0, spazio) : corto).replace(/[,;:.\s]+$/, '') + '…';
}

/**
 * Una riga su cosa parla il video, da quello che è già salvato: l'idea
 * dell'analisi, se il video è stato guardato; poi la prima frase della
 * didascalia senza hashtag, menzioni e link; poi l'inizio della trascrizione.
 */
export function argomentoVideo(v: { analisi?: AnalisiVideo | null; didascalia?: string | null; trascrizione?: string | null }, max = 90): string {
  const seme = v.analisi?.seed || v.analisi?.topic || '';
  if (seme.trim()) return tagliaParole(seme, max);
  const pulita = String(v.didascalia || '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#@][a-zA-ZÀ-ÖØ-öø-ɏ\p{N}_.]+/gu, ' ')
    .replace(/\p{Extended_Pictographic}|️|‍/gu, ' ');
  const prima = pulita.split(/[.!?\n]+/).map((f) => f.replace(/\s+/g, ' ').trim()).find((f) => contaParole(f) >= 3);
  if (prima) return tagliaParole(prima, max);
  const parlato = String(v.trascrizione || '').trim();
  if (contaParole(parlato) >= 3) return tagliaParole(parlato, max);
  return '';
}

// ── Account fuori nicchia ───────────────────────────────────────────────
// Note revisione v4: terzo in classifica un profilo di running e lifestyle
// classificato come fisioterapista. La professione si controlla su quello
// che l'account pubblica davvero (nome, bio, didascalie, trascrizioni).

// Revisione v6 (03/12/2026): «No pain, no gain» e «Running is my therapy»
// contavano come parole del mestiere («pain», «therapy») e il profilo di
// corsa restava in nicchia. Le parole inglesi generiche (pain, therapy,
// injury, muscle, patient, doctor, food, mindset…) non contano più: contano
// le parole del mestiere (italiane, o inglesi proprie del mestiere come
// «physio», «sciatica», «knee pain»). Le parole italiane generiche
// (terapia, paziente, muscoli, medico…) contano solo se nello stesso testo
// ce ne sono almeno due diverse: «la corsa è la mia terapia» non basta.
type GruppoNicchia = 'clinico' | 'nutrizione' | 'allenamento' | 'mente';

const ZONE_INGLESI = 'neck|shoulders?|knees?|hips?|ankles?|back|wrists?|elbows?|feet|foot|heels?|jaw';
const SEGNALI_NICCHIA: Record<GruppoNicchia, RegExp> = {
  clinico: new RegExp(
    'fisioterap|physio|physical\\s+therap|\\bdpt\\b|osteopat|chiropract|riabilit|rehab|dolor|infortun|postur|cervical|\\bcollo\\b|schiena|lower\\s+back|lombar|lumbar|\\bspall[ae]\\b|ginocch|\\banca\\b|caviglia|sciatic|ernia|hernia|tendin|tendon|artros|arthrit|sintom|symptom|vertigin|vertigo|dizz|cefale|headache|migrain|emicran|mal\\s+di\\s+testa|scolios|fascit|impingement|articolaz|menisc|distorsion|contrattur|fisiatr|ortoped'
      + `|\\b(?:${ZONE_INGLESI})\\s+(?:pain|aches?|injur[a-zA-ZÀ-ÖØ-öø-ɏ]*|stiffness|mobility|rehab|exercises?)\\b`
      + `|\\b(?:pain|aches?)\\s+in\\s+(?:your|my|the|his|her)\\s+(?:${ZONE_INGLESI})\\b`,
    'iu',
  ),
  nutrizione: /nutri|\bdiet|aliment|calori|protein|\bpeso\b|weight\s*loss|dimagr|fat\s*loss|glicem|insulin|intestin|\bgut\s+health|\bpast[oi]\b|\bmeals?\b|colazione|ricett|recipe|\bcibo\b|zuccher|carboidrat|\bcarbs?\b|vitamin|integrator|supplement|digest/iu,
  allenamento: /allenament|workout|training|palestra|\bgym\b|squat|deadlift|\bforza\b|strength|eserciz|exercis|addominal|\babs\b|glute|cardio|stretching|mobilit|coach|personal\s+trainer|fitness/iu,
  mente: /psicolog|psycholog|psicoterap|ansia|anxiety|emozion|relazion|trauma|autostima|self.?esteem|depress|panico|panic\s+attacks?|salute\s+mentale|mental\s+health/iu,
};

/** Parole italiane generiche: contano solo in coppia (due radici diverse nello stesso testo). */
const SEGNALI_DEBOLI: Partial<Record<GruppoNicchia, RegExp>> = {
  clinico: /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(muscol|pazient|terapi|terapeut|medic|clinic|trattament|cure)[a-zA-ZÀ-ÖØ-öø-ɏ]*/giu,
  mente: /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(stress)[a-zA-ZÀ-ÖØ-öø-ɏ]*/giu,
};

/** Il testo parla del mestiere? Una parola del mestiere, o due parole italiane generiche diverse. */
function parlaDelMestiere(t: string, gruppi: GruppoNicchia[]): boolean {
  if (gruppi.some((g) => SEGNALI_NICCHIA[g].test(t))) return true;
  const radici = new Set<string>();
  for (const g of gruppi) {
    const re = SEGNALI_DEBOLI[g];
    if (!re) continue;
    for (const m of t.matchAll(re)) radici.add(m[1].toLocaleLowerCase('it'));
  }
  return radici.size >= 2;
}

const NICCHIA_DELLA_PROFESSIONE: Record<string, GruppoNicchia[]> = {
  fisioterapista: ['clinico'],
  osteopata: ['clinico'],
  chiropratico: ['clinico'],
  medico: ['clinico'],
  podologo: ['clinico'],
  logopedista: ['clinico'],
  ostetrica: ['clinico'],
  dentista: ['clinico'],
  medico_estetico: ['clinico'],
  poliambulatorio: ['clinico', 'nutrizione', 'mente'],
  nutrizionista: ['nutrizione'],
  personal_trainer: ['allenamento', 'clinico'],
  psicologo: ['mente'],
};

const TEMI_DELLA_NICCHIA: Record<GruppoNicchia, string> = {
  clinico: 'dolore, movimento o cure',
  nutrizione: 'alimentazione',
  allenamento: 'allenamento',
  mente: 'salute mentale',
};

/** Prefisso dell'avviso: l'app lo riconosce e toglie l'account dalla classifica. */
export const FUORI_NICCHIA = 'Fuori nicchia';

export function eFuoriNicchia(errore: string | null | undefined): boolean {
  return String(errore || '').startsWith(FUORI_NICCHIA);
}

/**
 * Avviso «Fuori nicchia: …» se l'account parla d'altro rispetto alla
 * professione con cui è in libreria; null se è in tema o se ci sono meno di
 * 4 didascalie per decidere. Nome o bio che dicono la professione bastano.
 */
export function fuoriNicchia(testi: { nome?: string | null; bio?: string | null; didascalie: Array<string | null | undefined> }, professione: string): string | null {
  const gruppi = NICCHIA_DELLA_PROFESSIONE[professione] || (Object.keys(SEGNALI_NICCHIA) as GruppoNicchia[]);
  const inTema = (t: string) => parlaDelMestiere(t, gruppi);
  const didascalie = testi.didascalie.map((d) => String(d || '').trim()).filter((d) => d.length >= 15);
  if (didascalie.length < 4) return null;
  if (inTema(`${testi.nome || ''} ${testi.bio || ''}`)) return null;
  const quante = didascalie.filter(inTema).length;
  if (quante / didascalie.length >= 0.3) return null;
  const temi = gruppi.map((g) => TEMI_DELLA_NICCHIA[g]).join(' o ');
  return `${FUORI_NICCHIA}: ${quantiNeParlano(quante, didascalie.length)} di ${temi}. I suoi video non entrano in classifica.`;
}

/**
 * «nessuno dei 31 video parla», «solo 1 video su 5 parla», «solo 2 video su
 * 5 parlano» (revisione v6: «solo 1 video su 5 parlano», «solo 0 video su 31»).
 */
export function quantiNeParlano(quanti: number, su: number, cosa = 'video'): string {
  if (quanti <= 0) return `nessuno dei ${su} ${cosa} parla`;
  if (quanti === 1) return `solo 1 ${cosa} su ${su} parla`;
  return `solo ${quanti} ${cosa} su ${su} parlano`;
}

/** «nessun video letto», «1 video letto», «5 video letti» (revisione v6). */
export function videoLetti(n: number | null | undefined): string {
  const q = Number(n) || 0;
  if (q <= 0) return 'nessun video letto';
  return q === 1 ? '1 video letto' : `${q} video letti`;
}

/** Il riepilogo di «Ricontrolla le nicchie», senza «0 account segnati» (revisione v6). */
export function riepilogoNicchie(segnati: number, tolti: number): string {
  const parti: string[] = [];
  if (segnati > 0) parti.push(`${segnati} account ${segnati === 1 ? 'segnato' : 'segnati'} «Fuori nicchia»`);
  if (tolti > 0) parti.push(`${tolti} account ${tolti === 1 ? 'tolto' : 'tolti'} da «Fuori nicchia»`);
  return parti.length ? `Nicchia ricontrollata: ${parti.join(', ')}` : 'Nicchia ricontrollata: nessun cambiamento';
}

/**
 * Note revisione v5 (02/12/2026): nessun account era segnato e al terzo posto
 * della classifica c'era un video motivazionale in inglese di un profilo di
 * corsa e lifestyle. Il segno sull'account lo mette solo il giro di lettura,
 * che dal 2 novembre non era più partito: in classifica si guarda anche il
 * singolo video. Fuori se dice abbastanza (40 caratteri fra didascalia,
 * trascrizione e analisi) e nessuna parola è della nicchia; un video senza
 * testo non si giudica.
 */
export function videoFuoriNicchia(
  v: { didascalia?: string | null; trascrizione?: string | null; analisi?: { topic?: string; seed?: string } | null },
  professione: string,
): boolean {
  const gruppi = NICCHIA_DELLA_PROFESSIONE[professione] || (Object.keys(SEGNALI_NICCHIA) as GruppoNicchia[]);
  const testo = [v.analisi?.topic, v.analisi?.seed, v.didascalia, String(v.trascrizione || '').slice(0, 600)]
    .map((x) => String(x || '')).join(' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/@[a-zA-ZÀ-ÖØ-öø-ɏ\p{N}_.]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (testo.length < 40) return false;
  return !parlaDelMestiere(testo, gruppi);
}

// ── Lingua e paese di un profilo ────────────────────────────────────────
// Note revisione v4: il paese era quello del menu, mai verificato; un
// profilo estero in inglese risultava «Italia».

const PAROLE_LINGUA: Record<'it' | 'en' | 'es', Set<string>> = {
  it: new Set(['il', 'lo', 'gli', 'che', 'di', 'del', 'della', 'dei', 'non', 'per', 'sono', 'è', 'ho', 'hai', 'questo', 'questa', 'come', 'anche', 'più', 'ma', 'perché', 'quando', 'ti', 'mi', 'tuo', 'tua', 'nel', 'nella', 'alla', 'ai', 'gli', 'cosa', 'fare', 'dolore']),
  en: new Set(['the', 'and', 'you', 'your', 'to', 'of', 'is', 'are', 'for', 'with', 'this', 'that', 'it', 'my', 'how', 'what', 'when', 'if', 'do', 'can', 'we', 'our', 'just', 'pain', 'from', 'have', 'be']),
  es: new Set(['el', 'los', 'las', 'que', 'por', 'para', 'es', 'muy', 'pero', 'como', 'más', 'este', 'esta', 'tu', 'dolor', 'y', 'en', 'lo', 'su']),
};

/** Lingua prevalente di bio e didascalie: 'it', 'en', 'es'; null se non si capisce. */
export function linguaDelTesto(testo: string): 'it' | 'en' | 'es' | null {
  const parole = String(testo || '').toLocaleLowerCase('it').split(/[^a-zA-ZÀ-ÖØ-öø-ɏ']+/u).filter(Boolean);
  const conti = (Object.keys(PAROLE_LINGUA) as Array<'it' | 'en' | 'es'>)
    .map((l) => ({ l, n: parole.filter((w) => PAROLE_LINGUA[l].has(w)).length }))
    .sort((a, b) => b.n - a.n);
  const [primo, secondo] = conti;
  if (primo.n < 3 || primo.n < secondo.n * 1.5) return null;
  return primo.l;
}

export const NOME_LINGUA: Record<'it' | 'en' | 'es', string> = { it: 'italiano', en: 'inglese', es: 'spagnolo' };

/**
 * Paese da salvare per un account: quello scritto nel profilo, se c'è
 * (TikTok dà la regione); altrimenti dalla lingua; il menu vale solo
 * quando la lingua non si capisce o non lo smentisce.
 */
export function paeseDalProfilo(p: { regione?: string | null; lingua?: 'it' | 'en' | 'es' | null; scelto: Paese }): Paese {
  const r = String(p.regione || '').trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(r)) return r === 'IT' ? 'IT' : r === 'US' ? 'US' : 'ALTRO';
  if (p.lingua === 'it') return 'IT';
  if (p.lingua === 'en') return p.scelto === 'US' ? 'US' : 'ALTRO';
  if (p.lingua) return 'ALTRO';
  return p.scelto;
}

// ── Inserzioni che un sanitario può prendere a modello ──────────────────
// Note revisione v4: la prima inserzione era di una palestra che prometteva
// «goditi la vita senza dolori» con garanzia. Si mostrano solo le inserzioni
// di professionisti sanitari, senza promesse di risultato né promozioni.

const PROMESSE_INSERZIONI = /\bgaranzi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bgarantit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsoddisfatt[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+o\s+rimborsat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\brimbors[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsenza\s+(?:più\s+)?dolor[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bguarantee[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmoney[-\s]back\b|\bpain[-\s]free\b|\bcure[sd]?\b|\bget\s+rid\s+of\b|\beliminat[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:the\s+|your\s+|il\s+|i\s+)?(?:pain|dolor[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\bfix\s+your\b|\bin\s+(?:just\s+|only\s+)?\d+\s+(?:days|weeks|sessions|visits)\b|\bresults?\s+(?:guaranteed|in\s+\d+)|\bno\s+more\s+pain\b|\bfor\s+good\b/iu;
const PROFESSIONISTA_SANITARIO = /fisioterap|physio|physical\s+therap|\bdpt\b|osteopat|chiropract|nutrizion|dietist|dietitian|nutritionist|\bmedic[a-zA-ZÀ-ÖØ-öø-ɏ]*|doctor|\bdr\.?\s|\bdott\.?(?:ssa)?\s|dottor|clinic|poliambulator|centro\s+medico|riabilit|rehab|psicolog|psycholog|podolog|logoped|ostetric|ortoped|fisiatr/iu;
const PALESTRA = /palestr|\bgym\b|fitness|crossfit|personal\s+trainer|\bcoach(?:ing)?\b|wellness|\bspa\b|pilates|yoga/iu;

// Note revisione v5 (02/12/2026): la prima inserzione in elenco era il
// racconto del caso di un paziente, con nome ed esito («La storia di …:
// frattura complessa … tutto è cambiato quando ha incontrato il dottore»).
// È una testimonianza: un sanitario non la può rifare. Resta fuori se lo dice
// (storia di successo, testimonianza, prima e dopo, «la storia di Nome») o se
// presenta una persona (nome ed età, «una nostra paziente») e ne racconta l'esito.
const RACCONTO_DI_UN_CASO = /(?:\b[Ll]a\s+storia|\b[Ii]l\s+caso|\b[Ii]l\s+percorso|\b[Ll]a\s+rinascita)\s+di\s+\p{Lu}\p{Ll}+|\b(?:[Mm]eet|[Tt]his\s+is)\s+\p{Lu}\p{Ll}{2,}\b|\b\p{Lu}\p{Ll}+['’]s\s+(?:story|journey|recovery|transformation|results?)\b/u;
const PAROLE_DI_UN_CASO = /\bstori[ae]\s+di\s+(?:successo|guarigione|rinascita)\b|\bcas[oi]\s+di\s+successo\b|\btestimonianz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btestimonial[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bprima\s+e\s+dopo\b|\bbefore\s*(?:and|&)\s*after\b|\b(?:patient|success|client)\s+(?:story|stories|spotlight|journey)\b/iu;
const PERSONA_DEL_CASO = /\b\p{Lu}\p{Ll}{2,},?\s+\d{2}\s*(?:anni|years?\s+old|y\.?o\.?)\b|\b\p{Lu}\p{Ll}{2,},\s+\d{2},|\b(?:[Uu]n|[Uu]na|[Ll]a\s+nostra|[Ii]l\s+nostro)\s+(?:paziente|pazienti)\b|\b(?:[Oo]ur|[Oo]ne\s+of\s+our)\s+(?:patients?|clients?)\b|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:è|e')\s+arrivat[oa]\s+(?:da\s+noi|in\s+studio|nel\s+nostro|al\s+centro|in\s+clinica)|\b(?:came|walked)\s+(?:to\s+us|in(?:to)?\s+(?:our|the)\s+(?:clinic|office))\b|\b(?:[Cc]onoscete|[Cc]onosci)\s+\p{Lu}\p{Ll}+/u;
const ESITO_DEL_CASO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:è|e'|sono)\s+tornat[oaie]\s+a\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+|\b(?:ora|oggi|adesso)\s+(?:corre|cammina|gioca|dorme|lavora|si\s+allena|nuota|scia|balla|vive)\b|\bnon\s+(?:ha|sente|prova)\s+più\s+(?:dolor|male|fastidi|vertigin)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btutto\s+è\s+cambiato\b|\bha\s+ritrovat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bha\s+superat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\b(?:guarit|recuperat|ristabilit)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\b(?:mi|ci)\s+(?:ha|hanno)\s+(?:guarit|risolt|salvat|cambiat[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+la\s+vita)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bback\s+to\s+(?:running|hiking|playing|work|lifting|golf|tennis|the\s+gym|normal|doing|her|his)\b|\bpain[-\s]free\b|\bno\s+longer\b|\b(?:can|could)\s+now\b|\bchanged\s+(?:my|her|his|their)\s+life\b|\bfully\s+recovered\b/iu;

// Revisione v6 (03/12/2026): «Giulia aveva mal di schiena da anni. Dopo il
// percorso con noi è tornata a giocare a tennis.» passava: nome senza età.
// Basta un nome proprio seguito dal racconto al passato (aveva, soffriva, non
// riusciva…) e un esito («dopo il percorso», «grazie a noi», «è tornata a»).
// «Giulia, fisioterapista dello studio, ti spiega…» non racconta niente al
// passato e resta. (In più «\bè» non trovava mai «è tornata»: \b non vede
// le lettere accentate.)
const NON_NOMI = 'Chi|Lei|Lui|Loro|Mia|Mio|Tua|Tuo|Sua|Suo|Questa|Questo|Quella|Quello|Anche|Ogni|Nessuno|Qualcuno|Molti|Molte|Tanti|Tante|Prima|Poi|Ieri|Oggi|Spesso|Forse|Quando|Perché|Cosa|Come|Dove|Già|Non|Era|Aveva';
const NOME_AL_PASSATO = new RegExp(
  `(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?!(?:${NON_NOMI})(?![a-zA-ZÀ-ÖØ-öø-ɏ]))\\p{Lu}\\p{Ll}{2,},?\\s+(?:aveva|soffriva|non\\s+riusciva|non\\s+poteva|non\\s+dormiva|zoppicava|ha\\s+sofferto|era\\s+(?:bloccat|costrett|disperat)[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  'u',
);
const ESITO_DEL_PERCORSO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:è|e'|sono)\s+tornat[oaie]\s+a\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+|\bdopo\s+(?:il|un|questo|qualche|poche|alcune)\s+(?:percors[a-zA-ZÀ-ÖØ-öø-ɏ]*|sedut[a-zA-ZÀ-ÖØ-öø-ɏ]*|trattament[a-zA-ZÀ-ÖØ-öø-ɏ]*|mes[a-zA-ZÀ-ÖØ-öø-ɏ]*|settiman[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\bgrazie\s+a\s+noi\b|\bgrazie\s+al(?:la|l')?\s*(?:nostr[a-zA-ZÀ-ÖØ-öø-ɏ]*|percors[a-zA-ZÀ-ÖØ-öø-ɏ]*|trattament[a-zA-ZÀ-ÖØ-öø-ɏ]*|metodo)/iu;

/** Vero se l'inserzione racconta il caso di un paziente (testimonianza). */
export function casoDiUnPaziente(testo: string): boolean {
  const t = String(testo || '');
  if (RACCONTO_DI_UN_CASO.test(t) || PAROLE_DI_UN_CASO.test(t)) return true;
  if (PERSONA_DEL_CASO.test(t) && ESITO_DEL_CASO.test(t)) return true;
  // L'esito «dopo il percorso» vale solo col nome al passato: «Un paziente,
  // dopo il trattamento, può sentirsi indolenzito» non è una testimonianza.
  return NOME_AL_PASSATO.test(t) && (ESITO_DEL_CASO.test(t) || ESITO_DEL_PERCORSO.test(t));
}

/**
 * null se l'inserzione si può proporre a un professionista sanitario come
 * modello; altrimenti il motivo per cui resta fuori.
 */
export function inserzioneNonUsabile(a: { pagina: string; testo?: string | null; titolo?: string | null; link?: string | null }, professione = ''): string | null {
  const corpo = [a.titolo, a.testo].filter(Boolean).join('\n');
  if (claimSanitari(corpo).length > 0 || PROMESSE_INSERZIONI.test(corpo)) return 'promette un risultato';
  if (promozioniSanitarie(corpo).length > 0) return 'fa una promozione (prezzo, sconto, scadenza o gratis)';
  if (casoDiUnPaziente(corpo)) return 'racconta il caso di un paziente (testimonianza)';
  const chi = `${a.pagina} ${corpo} ${a.link || ''}`;
  if (PROFESSIONISTA_SANITARIO.test(chi)) return null;
  if (professione === 'personal_trainer' && PALESTRA.test(chi)) return null;
  return PALESTRA.test(chi) ? 'è una palestra o un centro fitness, non un professionista sanitario' : 'non risulta di un professionista sanitario';
}

// ── Nomi di campo nei testi ─────────────────────────────────────────────
// Note revisione v4: a schermo compariva «hook_parlato». I nomi dei campi
// del JSON non arrivano mai all'interfaccia.

const NOMI_DI_CAMPO: Array<[RegExp, string]> = [
  [/\bhook[_ ]parlato\b/gi, 'la frase d\'apertura'],
  [/\bhook[_ ]visivo\b/gi, 'l\'immagine d\'apertura'],
  [/\btesto[_ ]in[_ ]alto\b/gi, 'il testo in alto'],
  [/\btesti[_ ]a[_ ]schermo\b/gi, 'i testi a schermo'],
  [/\blead[_ ]magnet\b/gi, 'il materiale per chi commenta'],
  [/\bparola[_ ]chiave\b/gi, 'la parola da commentare'],
  [/\bcome[_ ]girarlo\b/gi, 'come girarlo'],
  [/\bdurata[_ ]stimata[_ ]s\b/gi, 'la durata'],
  [/\bmattoncini[_ ]cambiati\b/gi, 'i pezzi cambiati'],
  [/\bcontrarian[_ ]take\b/gi, 'la tesi controcorrente'],
  [/\btipo[_ ]parlato\b/gi, 'il tipo di apertura'],
  [/\bcosa[_ ]serve\b/gi, 'cosa serve'],
  [/\bperche[_ ]funziona\b/gi, 'perché funziona'],
];

/** Testo senza nomi di campo: i noti in italiano, gli altri senza trattino basso (hashtag e @ restano). */
export function senzaNomiDiCampo(t: string): string {
  let s = String(t || '');
  for (const [re, it] of NOMI_DI_CAMPO) {
    // L'articolo davanti («l'hook_parlato», «il testo_in_alto») lo porta già la frase italiana.
    const conArticolo = new RegExp(String.raw`(?:\b(?:il|lo|la|i|gli|le)\s+|\b[lL]['’]\s?)?` + re.source.replace(/\[_ \]/g, '_'), 'gi');
    s = s.replace(conArticolo, (m) => (/^[A-Z]/.test(m) ? it.charAt(0).toUpperCase() + it.slice(1) : it));
  }
  s = s.replace(/(^|[^#@\w])([a-z]+(?:_[a-z]+)+)\b/g, (_m, prima: string, campo: string) => prima + campo.replace(/_/g, ' '));
  return gancioNonHook(s);
}

/**
 * Revisione v7 (08/12/2026): nella scheda «Perché funziona» c'era ancora
 * «Hook». In italiano è il gancio: «l'hook» → «il gancio», «dell'hook» →
 * «del gancio», «gli hook» → «i ganci», «Hook:» → «Gancio:».
 */
export function gancioNonHook(t: string): string {
  const conMaiuscola = (m: string, it: string) => (/^\p{Lu}/u.test(m) ? it.charAt(0).toUpperCase() + it.slice(1) : it);
  return String(t || '')
    .replace(/(?<![a-zA-ZÀ-ÖØ-öø-ɏ#@])(dell|nell|all|sull|dall)['’]\s?hooks?(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, (m, p: string) => conMaiuscola(m, `${p.slice(0, -1).toLowerCase()} gancio`))
    .replace(/(?<![a-zA-ZÀ-ÖØ-öø-ɏ#@])l['’]\s?hooks?(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, (m) => conMaiuscola(m, 'il gancio'))
    .replace(/(?<![a-zA-ZÀ-ÖØ-öø-ɏ#@])gli\s+hooks?(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, (m) => conMaiuscola(m, 'i ganci'))
    .replace(/(?<![a-zA-ZÀ-ÖØ-öø-ɏ#@])hooks(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, (m) => conMaiuscola(m, 'ganci'))
    .replace(/(?<![a-zA-ZÀ-ÖØ-öø-ɏ#@])hook(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, (m) => conMaiuscola(m, 'gancio'));
}

// ── Copione «Duplica questo video» ──────────────────────────────────────

export type BrandPerCopione = {
  nome_business?: string | null;
  citta?: string | null;
  target_pazienti?: string | null;
  tono_voce?: string | null;
  persona_scrittura?: string | null;
  servizi?: string[] | null;
  temi_chiave?: string[] | null;
  cta_suggerite?: string[] | null;
  parole_da_evitare?: string[] | null;
};

export type Copione = {
  titolo: string;
  tipo: TipoCopia;
  mattoncini_cambiati: string[];
  testo_in_alto: string;
  hook_parlato: string;
  hook_visivo: string;
  frasi: string[];
  cta: string;
  parola_chiave: string;
  lead_magnet: string;
  testi_a_schermo: Array<{ quando: string; testo: string }>;
  come_girarlo: string[];
  didascalia: string;
  durata_stimata_s: number | null;
  semplice: boolean;
  cosa_serve: string[];
  /**
   * Frasi da controllare prima di registrare: promesse sanitarie rimaste nel
   * copione (spesso sono nel format dell'originale) e cose che il brand non
   * dice. Le aggiunge duplica-video dopo la stesura.
   */
  da_rivedere?: string[];
  /**
   * L'argomento chiesto e di cosa parlava l'originale (revisione v5): servono
   * al semaforo del copione per dire quando un esercizio dell'originale è
   * stato spostato su un altro tema. Mancano nei copioni salvati prima.
   */
  argomento?: string;
  tema_originale?: string;
};

/** Parole che non si usano mai nei contenuti FisioAccordo (preferenze di Attilio). */
const RADICI_VIETATE: Array<{ radice: RegExp; parola: string }> = [
  // «I pazienti non si sbloccano»: si dice aiutare, risolvere in meno tempo.
  { radice: /\bsblocc\w*/i, parola: 'sbloccare' },
  { radice: /\bguarigione garantita\b/i, parola: 'guarigione garantita' },
  { radice: /\bmiracol\w*/i, parola: 'miracolo' },
];

export function paroleVietateIn(testoDaControllare: string, extra: string[] = []): string[] {
  const trovate = RADICI_VIETATE.filter((r) => r.radice.test(testoDaControllare)).map((r) => r.parola);
  const basso = testoDaControllare.toLowerCase();
  for (const p of extra) {
    const w = p.trim().toLowerCase();
    if (w.length >= 3 && basso.includes(w)) trovate.push(p.trim());
  }
  return [...new Set(trovate)];
}

export function testoDelCopione(c: Copione): string {
  return [c.testo_in_alto, c.hook_parlato, ...c.frasi, c.cta, c.didascalia, ...c.testi_a_schermo.map((t) => t.testo)].join('\n');
}

export const SISTEMA_COPIONE = `Sei l'autore dei video brevi di FisioAccordo. Rifai video che hanno già funzionato (outlier) per un professionista sanitario italiano, col metodo Short Form Academy di Kallaway: si copia il video, cambiando solo i mattoncini richiesti.
Scrivi in italiano parlato, come si parla a una persona sola davanti a te: frasi di circa 8 parole, niente subordinate né incisi, livello prima media. A chi guarda dai sempre del «tu», mai del «voi», e il video parla di lui, non di chi parla.
Rispondi solo con JSON valido.`;

export function promptCopione(input: {
  analisi: AnalisiVideo;
  tipo: TipoCopia;
  brand: BrandPerCopione;
  bloccoProfessione: string;
  origine: { piattaforma: string; handle: string; paese: string; views: number | null };
  /** Argomento scelto dall'utente: la struttura si applica a QUESTO tema. */
  argomento?: string | null;
  /** Revisione 15: il luogo di chi pubblica («centro», «palestra»). Senza, «studio» come sempre. */
  luogo?: string | null;
}): string {
  const testo = promptCopioneDelloStudio(input);
  const i = testo.lastIndexOf('\nREGOLE\n');
  return i < 0 ? testo : testo.slice(0, i) + regoleColLuogo(testo.slice(i), input.luogo);
}

/**
 * Revisione 15: le regole del copione con le parole del luogo di chi pubblica.
 * Un centro medico riceveva «Lo studio parla al plurale… nel nostro studio»
 * accanto al blocco che gli dice di non scrivere mai «studio». Senza luogo, o
 * con «studio», il testo non cambia. «Fatti dello studio» è il nome del campo
 * del Brand Kit e resta com'è.
 */
export function regoleColLuogo(regole: string, luogo?: string | null): string {
  if (luogo !== 'centro' && luogo !== 'palestra') return regole;
  const palestra = luogo === 'palestra';
  return regole
    .replace(/Lo studio parla al plurale/g, palestra ? 'La palestra parla al plurale' : 'Il centro parla al plurale')
    .replace(/«nel nostro studio(…?)»/g, palestra ? '«nella nostra palestra$1»' : '«nel nostro centro$1»')
    .replace(/«nel mio studio»/g, palestra ? '«nella mia palestra»' : '«nel mio centro»')
    .replace(/presentano lo studio o il professionista/g, palestra ? 'presentano la palestra o il professionista' : 'presentano il centro o i suoi specialisti')
    .replace(/Lo studio compare solo nella CTA/g, palestra ? 'La palestra compare solo nella CTA' : 'Il centro compare solo nella CTA')
    .replace(/che lo studio non ha/g, palestra ? 'che la palestra non ha' : 'che il centro non ha')
    .replace(/Dello studio dici solo/g, palestra ? 'Della palestra dici solo' : 'Del centro dici solo');
}

function promptCopioneDelloStudio(input: Parameters<typeof promptCopione>[0]): string {
  const { analisi, tipo, brand, origine } = input;
  const argomento = (input.argomento || '').trim();
  const sulTema = argomento
    ? `portandolo sull'argomento chiesto dall'utente: «${argomento}». Il nuovo video parla di QUESTO, non di un tema scelto da te`
    : 'portandolo sulla professione e sui servizi del brand';
  // Note revisione v5 (02/12/2026): sulle vertigini il copione rifaceva
  // l'esercizio dell'originale, una respirazione per la zona lombare, e ne
  // teneva la sintassi parlata («Quindi ancora una volta, le zone sollecitate
  // saranno…») e la chiusura «se seguirai questo profilo».
  const regolaContenuti = argomento
    ? `\n- Dell'originale tieni la STRUTTURA (che funzione ha ogni frase), non i contenuti: esercizi, posizioni, zone del corpo e consigli si riscrivono per «${argomento}». Mai spostare su questo tema un esercizio pensato per un'altra parte del corpo (una respirazione per la zona lombare non diventa un esercizio per le vertigini): se non sai quale esercizio è adatto, spiega cosa succede e invita a farsi valutare.`
    : '';
  const regolaCopia = tipo === 'esatta'
    ? `COPIA ESATTA: cambi UN solo mattoncino, il topic, ${sulTema}. Tieni uguali format, struttura frase per frase (a ogni frase dell'originale corrisponde una frase nuova con la stessa funzione: hook, contrasto, perché, passo 1, passo 2...), tipo di hook parlato, hook visivo, layout, lunghezza (più o meno 10%) e tipo di CTA. mattoncini_cambiati = ["topic"].`
    : `COPIA VICINA: cambi 2 o 3 mattoncini (topic ${sulTema}, contrarian take, e hook oppure CTA) e tieni format, struttura, layout e lunghezza. Scrivi in mattoncini_cambiati quali hai cambiato.`;
  const parlato = analisi.trascrizione.map((r) => (r.it ? `${r.testo} [${r.it}]` : r.testo)).join('\n');
  // Lunghezza dalle parole dell'originale, non dai secondi (note revisione
  // v4: «~11 s» dichiarati con dieci frasi da dire, circa 30 secondi).
  const paroleOriginale = contaParole(analisi.trascrizione.map((r) => r.testo).join(' '));
  const daInserzione = /inserzion/i.test(origine.piattaforma);
  const lista = (v?: string[] | null) => (v && v.length ? v.join(', ') : '(non indicato)');
  return `VIDEO ORIGINALE (${origine.piattaforma}, @${origine.handle}, ${origine.paese === 'US' ? 'americano' : origine.paese === 'IT' ? 'italiano' : 'estero'}${origine.views ? `, ${origine.views} visualizzazioni` : ''})
Format: ${analisi.format}
Topic: ${analisi.topic} · Seed: ${analisi.seed}
Contrarian take: ${analisi.contrarian_take}
Hook parlato (${analisi.hook.tipo_parlato}): ${analisi.hook.parlato}
Testo dell'hook: ${analisi.hook.testo}
Hook visivo: ${analisi.hook.visivo}
Struttura: ${analisi.struttura.join(' → ')}
CTA (${analisi.cta.tipo}): ${analisi.cta.testo}
Layout: ${analisi.layout} · Inquadratura: ${analisi.inquadratura}
Elementi: ${analisi.elementi.join(', ')}${analisi.durata_s ? `\nDurata: ${Math.round(analisi.durata_s)} secondi` : ''}
Parlato:
${parlato}

PER CHI È IL NUOVO VIDEO
Brand: ${brand.nome_business || '(senza nome)'}${brand.citta ? `, ${brand.citta}` : ''}
${input.bloccoProfessione}
Pazienti/clienti: ${brand.target_pazienti || '(non indicato)'}
Servizi: ${lista(brand.servizi)}
Temi: ${lista(brand.temi_chiave)}
Tono: ${brand.tono_voce || 'diretto e chiaro'}${brand.persona_scrittura ? ` · scrive in ${brand.persona_scrittura}` : ''}
CTA del brand: ${lista(brand.cta_suggerite)}
Parole da evitare: ${lista(brand.parole_da_evitare)}

REGOLE
- ${regolaCopia}
- Il target si richiama da subito: la prima frase detta e il testo in alto dicono chi è la persona o il suo problema (es. «Hai male alla spalla quando alzi il braccio?»), prima del concetto. Mai parole generiche che non dicono con chi parli. Testo in alto, prima frase e resto del video parlano dello stesso problema (se apri sul collo, non passi alla schiena).
- Hook allineato: parlato, testo in alto e visivo dicono la stessa cosa nello stesso momento. Testo in alto al massimo 6 parole, grande, mai in basso.
- Valore entro 5 secondi e almeno un consiglio pratico che si applica subito, concreto come nell'originale: numeri, tempi, posizioni, ripetizioni (es. «dieci respiri lenti da sdraiato», non «fai esercizi di stabilità»). Ogni frase deve valere: se non la pagheresti 100 dollari, toglila.
- Nel corpo del video solo valore: niente frasi che presentano lo studio o il professionista («noi ti guidiamo…», «nel nostro studio…»). Lo studio compare solo nella CTA.
- Una sola CTA in tutto il video, nativa, estensione del video: frasi, testi a schermo e didascalia invitano alla stessa cosa. Se la CTA è «commenta PAROLA», da nessuna parte modulo, sito, link, telefono o WhatsApp; se è una CTA del brand, niente «commenta PAROLA». Un lead magnet (guida, pdf, video, scheda) SOLO se compare scritto nei dati del brand qui sopra: mai inventare guide, programmi o materiali che lo studio non ha. Se non c'è, la CTA è «commenta PAROLA e ti rispondo sul tuo caso» oppure una delle CTA del brand, e "lead_magnet" resta vuoto. Mai «scrivimi in DM» automatico ai nuovi follower.
- ${origine.paese === 'IT' ? 'Il video è italiano: non riusare le sue frasi, riscrivile con parole tue.' : 'Il video è straniero: non tradurre, adatta al pubblico italiano (modi di dire, sistema sanitario, esempi).'}
- Niente nomi, marchi o prodotti del video originale. Niente diagnosi, niente promesse di guarigione. Mai la parola «sbloccare»: si dice aiutare, risolvere in meno tempo, più risultati.${regolaContenuti}
- ${regolaPersona(brand.persona_scrittura)}
- Se dell'originale tieni un esercizio, una sequenza o dei passi, scrivili TUTTI nelle frasi, uno per frase, con posizione, movimento e tempi o ripetizioni: mai «segui il resto della sequenza», «prova questa sequenza», «continua così» o «e così via» senza i passi detti. Se i passi non ci stanno, tieni un esercizio solo e dillo per intero.
- Dello studio dici solo quello che c'è scritto qui sopra in «PER CHI È IL NUOVO VIDEO» e nei Fatti dello studio: niente indirizzo, sito, modulo, parcheggio, orari, prezzi o servizi che lì non ci sono. Il numero di telefono non si dice mai a voce: se serve, va in un testo a schermo.
- Frasi pulite, scritte per essere dette: niente intercalari né sintassi parlata dell'originale («quindi», «allora», «ok», «ancora una volta», «diciamo»), niente frasi tradotte parola per parola.
- La chiusura invita a commentare o a scrivere: mai «se seguirai questo profilo…», «seguimi e starai meglio» o altre promesse legate al seguire.
- Se proponi un esercizio, un gesto o un autotest, nelle frasi c'è anche la frase di cautela, detta prima dell'invito finale.
- "frasi" contiene tutto il parlato, dall'hook alla CTA compresi, una frase per riga, nell'ordine in cui si dice.
- "semplice" è true solo se si registra da soli col telefono parlando in camera, senza altre persone, oggetti particolari o b-roll da girare.
- ONESTÀ SUI MEZZI: se l'originale si regge su mezzi che un professionista da solo di solito non ha (animazioni 3D, motion graphics spinte, attori, drone, studio di registrazione), dillo chiaro in "cosa_serve" (es. "animazione 3D del ginocchio, da far fare o sostituire") e scrivi in "come_girarlo" l'alternativa realistica col telefono. Mai far credere che basti registrarsi parlando se il video originale non funzionerebbe così.
- LUNGHEZZA: ${paroleOriginale >= 15 ? `più o meno le parole dell'originale (circa ${paroleOriginale} parole, a 2,5 parole al secondo)` : 'da 40 a 90 parole in tutto'}. Se proponi un esercizio con tenuta o ripetizioni («tieni dieci secondi, ripeti cinque volte»), nel video lo mostri e lo spieghi una volta: chi guarda lo ripete dopo. "come_girarlo" dà solo indicazioni utili (inquadratura, luce, ritmo, cosa mostrare): niente dettagli dell'originale che non servono, come vestiti od oggetti a caso.${daInserzione ? `
- L'originale è un'inserzione: prendi la struttura, non gli slogan. Ogni frase spiega qualcosa di utile (cosa succede, perché, cosa fare): niente slogan, niente promesse di risultato, niente offerte, prezzi o garanzie. Almeno 6 frasi.` : ''}
- Nei testi scrivi in italiano normale: mai i nomi dei campi di questo JSON (come hook_parlato o testo_in_alto) dentro le frasi, i testi a schermo o le indicazioni.

JSON:
{
  "titolo": "nome breve del video",
  "tipo": "${tipo}",
  "mattoncini_cambiati": ["topic"],
  "testo_in_alto": "max 6 parole",
  "hook_parlato": "prima frase detta",
  "hook_visivo": "cosa si vede e cosa fai nei primi 3 secondi",
  "frasi": ["una frase per riga"],
  "cta": "la CTA come la dici",
  "parola_chiave": "parola da commentare, o vuoto",
  "lead_magnet": "cosa riceve chi commenta, o vuoto",
  "testi_a_schermo": [{ "quando": "0-3 s", "testo": "..." }],
  "come_girarlo": ["inquadratura, luce, durata, cosa tenere in mano: come l'originale"],
  "didascalia": "prima frase del video + segui per altri video su questo tema + 5 hashtag, senza @ né nomi di profili",
  "semplice": true,
  "cosa_serve": ["solo telefono e voce"]
}`;
}

/**
 * Revisione v7 (08/12/2026): il copione parlava al singolare («voglio che
 * inizi», «Posso dirti») col Kit al plurale. La persona del Kit decide come
 * parla lo studio; chi guarda è sempre «tu».
 */
export function regolaPersona(persona: unknown): string {
  const p = String(persona ?? '').trim().toLocaleLowerCase('it');
  const studio = p === 'noi'
    ? 'Lo studio parla al plurale: «noi valutiamo», «nel nostro studio», «scrivici», «ti rispondiamo»; mai «io», «voglio», «posso dirti», «scrivimi»'
    : p === 'io'
    ? 'Chi parla è il professionista, al singolare: «io valuto», «nel mio studio», «scrivimi», «ti rispondo»'
    : 'Chi parla resta coerente dall\'inizio alla fine (o sempre «io» o sempre «noi»)';
  return `CHI PARLA E CHI ASCOLTA: ${studio}. Chi guarda è sempre «tu» («ti svegli», «prova», «scrivi»), mai «voi» («vi svegliate», «provate», «scrivete»).`;
}

export function leggiCopione(raw: string, tipo: TipoCopia): Copione {
  const j = estraiJson(raw) as Grezzo;
  const schermo = Array.isArray(j.testi_a_schermo) ? (j.testi_a_schermo as Grezzo[]) : [];
  const pulito = (v: unknown) => senzaNomiDiCampo(sezioneTesto(v));
  const pulite = (v: unknown, max: number) => stringhe(v, max).map(senzaNomiDiCampo);
  const copione: Copione = {
    titolo: pulito(j.titolo) || 'Video duplicato',
    tipo,
    mattoncini_cambiati: stringhe(j.mattoncini_cambiati, 6),
    testo_in_alto: pulito(j.testo_in_alto),
    hook_parlato: pulito(j.hook_parlato),
    hook_visivo: pulito(j.hook_visivo),
    frasi: pulite(j.frasi, 60),
    cta: pulito(j.cta),
    parola_chiave: sezioneTesto(j.parola_chiave),
    lead_magnet: pulito(j.lead_magnet),
    testi_a_schermo: schermo
      .filter((r) => r && typeof r.testo === 'string' && r.testo.trim())
      .slice(0, 30)
      .map((r) => ({ quando: sezioneTesto(r.quando), testo: pulito(r.testo) })),
    come_girarlo: pulite(j.come_girarlo, 10),
    didascalia: pulito(j.didascalia),
    durata_stimata_s: null,
    semplice: j.semplice === true,
    cosa_serve: pulite(j.cosa_serve, 10),
  };
  if (copione.frasi.length < 3) throw new Error('Copione troppo corto');
  // L'hook è la prima frase detta: se il modello l'ha lasciato fuori da "frasi", va in testa.
  if (copione.hook_parlato && copione.frasi[0] !== copione.hook_parlato && !copione.frasi.includes(copione.hook_parlato)) {
    copione.frasi.unshift(copione.hook_parlato);
  }
  return ripulisciCopione(copione);
}

/**
 * Le frasi pulite (intercalari dell'originale e «se seguirai questo profilo»
 * tolti), poi durata e «Come girarlo» ricalcolati dalle parole vere. Una
 * frase che lega un risultato al seguire il profilo resta intera: la segnala
 * il semaforo (revisione v6).
 */
export function ripulisciCopione(c: Copione): Copione {
  const frasi = c.frasi.map(fraseDaDire).filter((f) => contaParole(f) > 0);
  const durata = durataDalleFrasi(frasi);
  return {
    ...c,
    frasi,
    hook_parlato: fraseDaDire(c.hook_parlato) || c.hook_parlato,
    cta: fraseDaDire(c.cta) || c.cta,
    didascalia: c.didascalia.split('\n').map((r) => senzaSeguiIlProfilo(r)).join('\n').trim(),
    durata_stimata_s: durata,
    come_girarlo: durataComeLeFrasi(c.come_girarlo, durata),
  };
}

/**
 * In «Come girarlo» la durata scritta dal modello diventa quella calcolata
 * dalle parole (prova dal vivo del 01/12/2026: la scheda diceva «circa 36
 * secondi detti» e sotto «Durata totale circa 40-45 secondi»).
 */
export function durataComeLeFrasi(righe: string[], secondi: number | null): string[] {
  if (!secondi) return righe;
  return righe.map((r) => (/\bdurata\b|\bdura\s+circa\b/i.test(r)
    ? r.replace(/(?:circa\s+)?\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?\s*(?:secondi|sec\.?|s)\b/gi, `circa ${secondi} secondi`)
    : r));
}

/**
 * Durata detta, dalle parole del copione a 2,5 parole al secondo (non quella
 * dell'originale né quella scritta dal modello). null se non c'è parlato.
 */
export function durataDalleFrasi(frasi: string[]): number | null {
  const { secondi } = tempiDaParole(frasi);
  return secondi > 0 ? secondi : null;
}

/** Il copione da leggere o da dare al montaggio: una frase per riga. */
export function copioneDaLeggere(c: Copione): string {
  return c.frasi.join('\n');
}

// ── Frasi da dire e semaforo del copione (revisione v5, 02/12/2026) ─────
//
// Note v5, Video virali: «Quindi ancora una volta, le zone sollecitate
// saranno…» e «se seguirai questo profilo» restavano dall'originale; sulle
// vertigini il copione rifaceva l'esercizio di respirazione per la zona
// lombare. Qui la pulizia delle frasi e le voci che il semaforo comune non
// vede (esercizio rimasto da un'altra parte del corpo, «segui e starai
// meglio», materiale promesso che il Kit non ha).

const maiuscolaIniziale = (s: string) => s.replace(/^([\s«"“'(]*)(\p{Ll})/u, (_m, prima: string, l: string) => prima + l.toLocaleUpperCase('it'));

// In testa: intercalari che non dicono niente. «Ecco», «bene», «ora» solo se
// seguiti da una virgola («Ecco perché…» e «Ora alza il braccio» restano).
const INTERCALARI_IN_TESTA = /^(?:(?:e\s+)?(?:quindi|allora|ok(?:ay)?|dunque|praticamente|diciamo|insomma)(?![a-zA-ZÀ-ÖØ-öø-ɏ])[\s,.:;!…]*|(?:ecco|bene|ebbene|niente|ora|sì)\s*[,:;!…]\s*|ancora\s+una\s+volta(?![a-zA-ZÀ-ÖØ-öø-ɏ])\s*,?\s*)+/iu;
// In mezzo, fra due virgole: «Il primo passo, quindi, per…».
const INCISI_PARLATI = /\s*,\s*(?:quindi|diciamo|praticamente|insomma|appunto|ancora\s+una\s+volta)\s*,\s*/giu;
// In coda: «…, ok?», «…, va bene?».
const DOMANDINE_IN_CODA = /\s*,\s*(?:ok(?:ay)?|va\s+bene|capito|chiaro|giusto)\s*\?\s*$/iu;

/** Frase senza gli intercalari dell'originale («Quindi ancora una volta, …»). */
export function senzaIntercalari(t: string): string {
  const s = String(t || '')
    .replace(INTERCALARI_IN_TESTA, '')
    .replace(INCISI_PARLATI, ' ')
    .replace(DOMANDINE_IN_CODA, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return maiuscolaIniziale(s);
}

// «Se mi segui starai meglio», «seguendo questo profilo ti sentirai meglio»:
// un risultato legato al seguire il profilo.
const SEGUI_E_STAI_MEGLIO = new RegExp('(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:segui(?:mi|ci)?|seguire|seguendo|seguirai)(?![a-zA-ZÀ-ÖØ-öø-ɏ])[^.!?\\n]{0,60}(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:starai\\s+meglio|(?:ti\\s+)?sentirai\\s+meglio|sarai\\s+meglio|guarir[a-zA-ZÀ-ÖØ-öø-ɏ]*|risolver[a-zA-ZÀ-ÖØ-öø-ɏ]*|sparir[a-zA-ZÀ-ÖØ-öø-ɏ]*|non\\s+avrai\\s+più|passer[a-zA-ZÀ-ÖØ-öø-ɏ]*|elimin[a-zA-ZÀ-ÖØ-öø-ɏ]*)', 'iu');

const SEGUI_IL_PROFILO = /(?:^|\s)(?:e\s+)?(?:se\s+(?:mi|ci)\s+segu(?:i|irai|ite|irete)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|(?:se\s+segu(?:i|irai|ite|irete)|seguendo)\s+(?:questo|il\s+mio|il\s+nostro|la\s+mia|la\s+nostra)\s+(?:profilo|account|canale|pagina)(?![a-zA-ZÀ-ÖØ-öø-ɏ]))\s*,?\s*/giu;

/**
 * Frase senza «se seguirai questo profilo» (il resto della frase resta).
 * Revisione v6 (03/12/2026): «Se seguirai questo profilo, starai meglio.»
 * diventava «Starai meglio.» prima del controllo e il semaforo restava verde.
 * Se la frase lega un risultato al seguire il profilo resta com'è, così il
 * semaforo la segnala come promessa (vociDelCopione).
 */
export function senzaSeguiIlProfilo(t: string): string {
  const originale = String(t || '');
  if (SEGUI_E_STAI_MEGLIO.test(originale)) return originale.trim();
  const s = originale
    .replace(SEGUI_IL_PROFILO, ' ')
    .replace(/(^|\s)e\s*,\s*/gu, '$1e ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/^[\s,;:]+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return maiuscolaIniziale(s);
}

/** La frase come si dice: niente intercalari, niente «se seguirai questo profilo». */
export function fraseDaDire(t: string): string {
  return senzaSeguiIlProfilo(senzaIntercalari(t));
}

// Zone del corpo, per capire se un esercizio dell'originale è rimasto su un
// altro tema. «vicine» sono le zone che col tema c'entrano davvero (le
// vertigini col collo, la zona lombare con l'anca).
type ZonaCorpo = { id: string; nome: string; re: RegExp; vicine: string[] };
const P = '(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])';
const zona = (id: string, nome: string, parole: string, vicine: string[]): ZonaCorpo => ({ id, nome, re: new RegExp(P + '(?:' + parole + ')', 'iu'), vicine });
const ZONE_DEL_CORPO: ZonaCorpo[] = [
  zona('lombare', 'la zona lombare', 'lomb[a-zA-ZÀ-ÖØ-öø-ɏ]*|bassa\\s+schiena|schiena\\s+bassa|parte\\s+bassa\\s+della\\s+schiena|sciatic[a-zA-ZÀ-ÖØ-öø-ɏ]*|sacro[a-zA-ZÀ-ÖØ-öø-ɏ]*|coccige', ['schiena', 'dorsale', 'anca', 'pelvi']),
  zona('dorsale', 'la schiena alta', 'dorsal[a-zA-ZÀ-ÖØ-öø-ɏ]*|schiena\\s+alta|toracic[a-zA-ZÀ-ÖØ-öø-ɏ]*|scapol[a-zA-ZÀ-ÖØ-öø-ɏ]*', ['schiena', 'cervicale', 'lombare', 'spalla']),
  zona('schiena', 'la schiena', 'schien[a-zA-ZÀ-ÖØ-öø-ɏ]*|colonna\\s+vertebrale|vertebr[a-zA-ZÀ-ÖØ-öø-ɏ]*', ['lombare', 'dorsale', 'cervicale']),
  zona('cervicale', 'il collo', 'cervical[a-zA-ZÀ-ÖØ-öø-ɏ]*|collo|nuca|trapezi[a-zA-ZÀ-ÖØ-öø-ɏ]*', ['testa', 'spalla', 'dorsale', 'schiena']),
  zona('testa', 'la testa', 'vertigin[a-zA-ZÀ-ÖØ-öø-ɏ]*|capogir[a-zA-ZÀ-ÖØ-öø-ɏ]*|sbandament[a-zA-ZÀ-ÖØ-öø-ɏ]*|labirint[a-zA-ZÀ-ÖØ-öø-ɏ]*|vestibol[a-zA-ZÀ-ÖØ-öø-ɏ]*|cefale[a-zA-ZÀ-ÖØ-öø-ɏ]*|mal\\s+di\\s+testa|emicrani[a-zA-ZÀ-ÖØ-öø-ɏ]*|acufen[a-zA-ZÀ-ÖØ-öø-ɏ]*|mandibol[a-zA-ZÀ-ÖØ-öø-ɏ]*', ['cervicale']),
  zona('spalla', 'la spalla', 'spall[a-zA-ZÀ-ÖØ-öø-ɏ]*|cuffia\\s+dei\\s+rotatori|sovraspinat[a-zA-ZÀ-ÖØ-öø-ɏ]*|deltoid[a-zA-ZÀ-ÖØ-öø-ɏ]*', ['cervicale', 'dorsale', 'gomito']),
  zona('gomito', 'il gomito', 'gomit[a-zA-ZÀ-ÖØ-öø-ɏ]*|epicondil[a-zA-ZÀ-ÖØ-öø-ɏ]*', ['spalla', 'polso']),
  zona('polso', 'il polso e la mano', 'pols[oi]|tunnel\\s+carpale|dita\\s+della\\s+mano', ['gomito']),
  zona('anca', "l'anca", 'anc(?:a|he)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|coxartros[a-zA-ZÀ-ÖØ-öø-ɏ]*|inguin[a-zA-ZÀ-ÖØ-öø-ɏ]*|glute[a-zA-ZÀ-ÖØ-öø-ɏ]*|piriforme|bacino', ['lombare', 'ginocchio', 'pelvi']),
  zona('ginocchio', 'il ginocchio', 'ginocch[a-zA-ZÀ-ÖØ-öø-ɏ]*|menisc[a-zA-ZÀ-ÖØ-öø-ɏ]*|rotul[a-zA-ZÀ-ÖØ-öø-ɏ]*|crociat[a-zA-ZÀ-ÖØ-öø-ɏ]*', ['anca', 'caviglia']),
  zona('caviglia', 'la caviglia e il piede', 'cavigli[a-zA-ZÀ-ÖØ-öø-ɏ]*|pied[ei](?![a-zA-ZÀ-ÖØ-öø-ɏ])|tallon[a-zA-ZÀ-ÖØ-öø-ɏ]*|plantar[a-zA-ZÀ-ÖØ-öø-ɏ]*|alluce|achille[a-zA-ZÀ-ÖØ-öø-ɏ]*', ['ginocchio']),
  zona('pelvi', 'il pavimento pelvico', 'pavimento\\s+pelvico|perine[a-zA-ZÀ-ÖØ-öø-ɏ]*|incontinen[a-zA-ZÀ-ÖØ-öø-ɏ]*|pelvic[a-zA-ZÀ-ÖØ-öø-ɏ]*', ['anca', 'lombare']),
];

/** Le zone del corpo nominate in un testo (id). */
export function zoneNominate(testo: string): string[] {
  const t = String(testo || '');
  return ZONE_DEL_CORPO.filter((z) => z.re.test(t)).map((z) => z.id);
}

const DA_ESERCIZIO = new RegExp(P + '(?:eserciz[a-zA-ZÀ-ÖØ-öø-ɏ]*|respir[a-zA-ZÀ-ÖØ-öø-ɏ]*|inspir[a-zA-ZÀ-ÖØ-öø-ɏ]*|espir[a-zA-ZÀ-ÖØ-öø-ɏ]*|allung[a-zA-ZÀ-ÖØ-öø-ɏ]*|stretching|sdrai[a-zA-ZÀ-ÖØ-öø-ɏ]*|supin[a-zA-ZÀ-ÖØ-öø-ɏ]*|pancia\\s+in\\s+giù|piega[a-zA-ZÀ-ÖØ-öø-ɏ]*|pieg[hi][a-zA-ZÀ-ÖØ-öø-ɏ]*|ruot[a-zA-ZÀ-ÖØ-öø-ɏ]*|sollev[a-zA-ZÀ-ÖØ-öø-ɏ]*|contra[ei][a-zA-ZÀ-ÖØ-öø-ɏ]*|spingi|ripeti|ripetizion[a-zA-ZÀ-ÖØ-öø-ɏ]*|sollecitat[a-zA-ZÀ-ÖØ-öø-ɏ]*|mobilizz[a-zA-ZÀ-ÖØ-öø-ɏ]*|rinforz[a-zA-ZÀ-ÖØ-öø-ɏ]*|massagg[a-zA-ZÀ-ÖØ-öø-ɏ]*|tieni\\s+(?:la\\s+posizione|per))', 'iu');


const MATERIALI = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(guid[ae]|pdf|e-?book|sched[ae]|programm[ai]|corso|checklist|manuale|piano|mini-?corso|videocorso)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

/**
 * Il materiale promesso è scritto nel Kit? Se la frase non promette un
 * materiale («ti rispondo sul tuo caso») va bene; se lo promette, nel Kit
 * deve esserci lo stesso tipo di materiale (il 09/11 il copione prometteva
 * «una guida gratuita» a uno studio che non ce l'ha).
 */
export function materialeNelKit(materiale: string, kit: string): boolean {
  const tipo = String(materiale || '').match(MATERIALI)?.[1];
  if (!tipo) return true;
  return new RegExp(`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])${tipo.slice(0, 4)}`, 'iu').test(String(kit || ''));
}

// ── Cautela del copione, come nei reel (revisione v6, 03/12/2026) ─────────
//
// Note v6: «Metti le mani dietro la testa e fai dieci respiri profondi.» non
// riceveva la frase di cautela e Cautele restava verde. Il copione usava la
// regola stretta del semaforo (conCautela: autotest, «fai 10», «inspira»),
// i reel quella larga (azionePerIlPaziente: ogni invito a fare qualcosa).
// Adesso il copione usa la stessa dei reel, sia per aggiungere la frase sia
// per la voce del semaforo.

// «Ti gira la testa», «quando ruota il collo», «che porta dolore»: dopo un
// pronome, «che», «quando», «chi» o «non» il verbo racconta, non chiede un
// gesto. Si neutralizza prima del controllo (come fa il semaforo comune).
const VERBO_DESCRITTO = /(^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:mi|ti|gli|le|ci|vi|si|che|quando|chi|non)\s+(?:si\s+|ne\s+)?[a-zA-ZÀ-ÖØ-öø-ɏ]+/giu;

// Nei reel la CTA è una sezione a parte e non conta; nel copione è una
// frase come le altre: «Lascia un commento», «Guarda il video fino alla
// fine», «Usa il link in bio» non sono gesti per il paziente (salvo che la
// stessa frase chieda anche un esercizio).
const FRASE_DA_CTA = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:comment[a-zA-ZÀ-ÖØ-öø-ɏ]*|scriv[a-zA-ZÀ-ÖØ-öø-ɏ]*|prenot[a-zA-ZÀ-ÖØ-öø-ɏ]*|salva[a-zA-ZÀ-ÖØ-öø-ɏ]*|condivid[a-zA-ZÀ-ÖØ-öø-ɏ]*|segui[a-zA-ZÀ-ÖØ-öø-ɏ]*|link|bio|direct|dm|messaggi[a-zA-ZÀ-ÖØ-öø-ɏ]*|whatsapp|chiam[a-zA-ZÀ-ÖØ-öø-ɏ]*|video|profilo|like|iscriv[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

function chiedeUnGesto(frase: string): boolean {
  const f = String(frase || '').trim();
  if (!f || f === FRASE_CAUTELA) return false;
  if (FRASE_DA_CTA.test(f) && !DA_ESERCIZIO.test(f)) return false;
  return azionePerIlPaziente(f.replace(VERBO_DESCRITTO, '$1…'));
}

/** Le frasi che chiedono al paziente di fare qualcosa (stessa regola dei reel). */
export function frasiConAzione(frasi: string[]): string[] {
  return (frasi || []).filter(chiedeUnGesto);
}

/** Vero se il testo ha già una frase di cautela (stessa regola dei reel). */
function haCautela(testo: string): boolean {
  return autotestSenzaCautela(`Prova questo. ${String(testo || '')}`).length === 0;
}

/**
 * La prima frase del copione che chiede un gesto senza che il copione abbia
 * una cautela, oppure null. Vale anche quello che vede il semaforo comune.
 */
export function copioneSenzaCautela(c: Pick<Copione, 'frasi'> & Partial<Pick<Copione, 'didascalia' | 'testo_in_alto' | 'testi_a_schermo'>>): string | null {
  const tutto = [c.testo_in_alto || '', ...c.frasi, c.didascalia || '', ...(c.testi_a_schermo || []).map((t) => t.testo)].join('\n');
  if (haCautela(tutto)) return null;
  const conGesto = frasiConAzione(c.frasi);
  if (conGesto.length) return conGesto[0];
  const delSemaforo = autotestSenzaCautela(tutto);
  return delSemaforo.length ? (delSemaforo[0].frase || c.frasi[0] || '') : null;
}

/**
 * Il copione con la frase di cautela prima dell'invito finale, se chiede un
 * gesto e non ce l'ha. Durata e «Come girarlo» si ricalcolano.
 */
export function copioneConCautela(c: Copione, sanitario = true): Copione {
  if (!sanitario || copioneSenzaCautela(c) === null) return c;
  const frasi = [...c.frasi];
  frasi.splice(Math.max(frasi.length - 1, 0), 0, FRASE_CAUTELA);
  const durata = durataDalleFrasi(frasi);
  return { ...c, frasi, durata_stimata_s: durata, come_girarlo: durataComeLeFrasi(c.come_girarlo || [], durata) };
}

// ── Il parlato del copione (revisione v7, 08/12/2026) ─────────────────
//
// Note v7, copione da un video nuovo: parlava al singolare («voglio che
// inizi», «Posso dirti») col Kit al plurale; diceva «Poi segui il resto della
// sequenza» e «Prova questa sequenza» senza la sequenza; il telefono, negli
// script, era detto a voce. Stesse regole degli script reel (parlato.ts).

/**
 * Il copione con chi guarda al «tu», lo studio nella persona del Kit, le
 * forme sbagliate corrette e il numero di telefono a schermo invece che a
 * voce. Durata e «Come girarlo» si ricalcolano.
 */
export function parlatoDelCopione(c: Copione, opz: { persona?: string | null; kit?: string } = {}): Copione {
  const persona = String(opz.persona ?? '').trim().toLocaleLowerCase('it');
  const sistema = (t: string) => {
    const x = correggiForme(alTu(String(t ?? '')));
    return persona === 'noi' ? alPluraleDelloStudio(x) : persona === 'io' ? alSingolare(x) : x;
  };
  let numero = '';
  const detto = (t: string) => {
    const r = senzaTelefonoDetto(sistema(t), { kit: opz.kit });
    if (r.numero && !numero) numero = r.numero;
    return r.testo;
  };
  const frasi = c.frasi.map(detto);
  let testi = c.testi_a_schermo.map((t) => ({ ...t, testo: sistema(t.testo) }));
  let girarlo = c.come_girarlo.map((r) => alTu(r));
  if (numero) {
    const cifre = numero.replace(/\D/g, '');
    if (!testi.some((t) => t.testo.replace(/\D/g, '').includes(cifre))) testi = [...testi, { quando: 'con l\'invito finale', testo: `Tel. ${numero}` }];
    girarlo = [...girarlo, 'Il numero di telefono si legge a schermo: non dirlo a voce.'];
  }
  return ripulisciCopione({
    ...c,
    titolo: sistema(c.titolo),
    testo_in_alto: sistema(c.testo_in_alto),
    hook_parlato: detto(c.hook_parlato),
    hook_visivo: alTu(c.hook_visivo),
    frasi,
    cta: detto(c.cta),
    testi_a_schermo: testi,
    come_girarlo: girarlo,
    didascalia: civiciInCifre(telefoniInCifre(sistema(c.didascalia), { kit: opz.kit }), opz.kit),
  });
}

// «Poi segui il resto della sequenza», «e così via»: passi annunciati e non detti.
const PASSI_NON_DETTI = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:(?:segui|fai|continua|completa|ripeti|finisci)\s+(?:con\s+)?(?:il\s+resto|tutto\s+il\s+resto|tutta\s+la\s+(?:sequenza|routine|serie))(?:\s+(?:della|del|degli)\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+)?|e\s+così\s+via|eccetera|continua\s+così(?!\s+per\s+[a-zA-ZÀ-ÖØ-öø-ɏ]))(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
// «Prova questa sequenza», «fai questi esercizi»: vale se i passi ci sono.
const PASSI_ANNUNCIATI = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:prova|fai|segui|ripeti)\s+(?:questa|questa\s+breve|la\s+mia|la\s+nostra)\s+(?:sequenza|routine|serie)|(?:prova|fai|segui)\s+questi\s+(?:esercizi|passi|movimenti)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

/**
 * Le voci di «Durata e forma» sul parlato del copione: «voi» rimasto, studio
 * al singolare col Kit al plurale, telefono detto a voce, sequenza annunciata
 * senza i passi.
 */
export function vociParlatoDelCopione(c: Partial<Pick<Copione, 'frasi' | 'cta' | 'testo_in_alto' | 'didascalia' | 'testi_a_schermo'>>, opz: { persona?: string | null } = {}): Voce[] {
  const frasi = Array.isArray(c.frasi) ? c.frasi : [];
  const pezzi = [String(c.testo_in_alto || ''), ...frasi, ...(Array.isArray(c.testi_a_schermo) ? c.testi_a_schermo.map((t) => String(t?.testo || '')) : []), ...String(c.didascalia || '').split('\n')]
    .map((x) => x.trim()).filter(Boolean);
  const out: Voce[] = [];
  for (const f of pezzi) {
    const voi = vociAlVoi(f);
    if (voi.length) {
      out.push({ tipo: 'forma', frase: f, perche: `Qui si parla a più persone («${voi.slice(0, 3).join('», «')}»): chi guarda è sempre «tu».`, proposta: 'Riscrivila al «tu».', sostituzione: alTu(f) });
    }
  }
  if (String(opz.persona ?? '').trim().toLocaleLowerCase('it') === 'noi') {
    for (const f of frasi) {
      const io = primaPersonaSingolare(f);
      if (io.length) out.push({ tipo: 'forma', frase: f, perche: `Nel Brand Kit lo studio parla al plurale, qui al singolare («${io.slice(0, 3).join('», «')}»).`, proposta: 'Riscrivila al plurale («noi»).', sostituzione: alPluraleDelloStudio(f) });
    }
  }
  for (const f of frasi) {
    if (telefoniDetti(f).length) out.push({ tipo: 'forma', frase: f, perche: 'Il numero di telefono detto a voce non si capisce e non si ricorda.', proposta: 'Di\' «il numero che vedi sullo schermo» e mettilo nei testi a schermo.', sostituzione: senzaTelefonoDetto(f).testo });
  }
  const conPassi = frasiConAzione(frasi).length;
  for (const f of frasi) {
    const annunciati = PASSI_ANNUNCIATI.test(f) && frasiConAzione(frasi.filter((x) => x !== f)).length < 2;
    if (PASSI_NON_DETTI.test(f) || annunciati) {
      out.push({ tipo: 'forma', frase: f, perche: 'Annuncia una sequenza di passi che nel video non c\'è.', proposta: conPassi > 0 ? 'Scrivi i passi uno per frase, oppure togli questa frase.' : 'Scrivi i passi uno per frase (posizione, movimento, tempi), oppure tieni un esercizio solo.' });
    }
  }
  return out;
}

// Promesse secche che restano anche senza «segui»: «Starai meglio.»,
// «Guarirai», «Non avrai più dolore». Il semaforo comune le sta imparando;
// finché non le vede, le segnala il copione (una volta sola).
const PROMESSA_SECCA = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:(?:starai|sarai|ti\s+sentirai)\s+(?:molto\s+|subito\s+|finalmente\s+)?meglio|guarirai|non\s+avrai\s+più\s+(?:dolor|male|fastidi)[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

export type VoceDelCopione = {
  riga: RigaSemaforo['id'];
  voce: Voce;
  /** Si aggiunge solo se la riga non ha già una voce sulla stessa frase. */
  salvoSeGiaSegnata?: boolean;
};

// «la zona lombare» → «della zona lombare», «il collo» → «del collo».
const conDi = (nome: string) => nome
  .replace(/^il\s/u, 'del ').replace(/^la\s/u, 'della ').replace(/^l'/u, "dell'").replace(/^i\s/u, 'dei ').replace(/^le\s/u, 'delle ');
const nomiDelleZone = (ids: string[]) => ids.map((id) => conDi(ZONE_DEL_CORPO.find((z) => z.id === id)?.nome || id)).join(' e ');

/**
 * Le voci del semaforo proprie del copione duplicato: gesto senza cautela,
 * esercizio rimasto da un'altra parte del corpo, «segui e starai meglio» e
 * «Starai meglio.», materiale che il Kit non ha. Si aggiungono alle righe del
 * semaforo comune con conVociInPiu.
 */
export function vociDelCopione(
  c: Pick<Copione, 'frasi' | 'didascalia' | 'lead_magnet' | 'parola_chiave' | 'argomento' | 'tema_originale'>,
  opz: { kit?: string; sanitario?: boolean } = {},
): VoceDelCopione[] {
  const out: VoceDelCopione[] = [];
  const sanitario = opz.sanitario !== false;
  const righeDidascalia = String(c.didascalia || '').split('\n');
  const tutto = [...c.frasi, ...righeDidascalia].join('\n');

  // Gesto senza cautela (se il semaforo comune non l'ha già visto).
  if (sanitario && !haCautela(tutto) && autotestSenzaCautela(tutto).length === 0) {
    const frase = frasiConAzione(c.frasi)[0];
    if (frase) {
      out.push({
        riga: 'cautele',
        voce: {
          tipo: 'cautela',
          frase,
          perche: 'Chiede al paziente di fare un gesto o un esercizio senza la frase di cautela: va messa ogni volta che c\'è un\'azione per il paziente.',
          proposta: `Aggiungi: «${FRASE_CAUTELA}»`,
          sostituzione: `${frase}${/[.!?]$/.test(frase) ? '' : '.'} ${FRASE_CAUTELA}`,
        },
      });
    }
  }

  const argomento = String(c.argomento || '').trim();
  const zoneTema = zoneNominate(argomento);
  const zoneOrigine = zoneNominate(String(c.tema_originale || ''));
  if (argomento && (zoneTema.length || zoneOrigine.length)) {
    const ammesse = new Set(zoneTema.flatMap((id) => [id, ...(ZONE_DEL_CORPO.find((z) => z.id === id)?.vicine || [])]));
    const segnate = new Set<string>();
    for (const f of c.frasi) {
      if (!DA_ESERCIZIO.test(f)) continue;
      const fuori = ZONE_DEL_CORPO.find((z) => z.re.test(f) && !ammesse.has(z.id) && (zoneTema.length > 0 || zoneOrigine.includes(z.id)));
      if (!fuori) continue;
      segnate.add(f);
      out.push({
        riga: 'cautele',
        voce: {
          tipo: 'cautela',
          frase: f,
          perche: `Esercizio per ${fuori.nome}, ma il video è su «${argomento}»: è rimasto dal video originale.`,
          proposta: `Riscrivi l'esercizio per «${argomento}», oppure spiega cosa succede e invita a farsi valutare.`,
        },
      });
    }
    // Revisione v6: l'originale era su un'altra zona (lombare) e il video è
    // sulle vertigini. Anche gli esercizi che non nominano la zona vengono
    // da lì: si segnano tutte le frasi che chiedono un gesto, salvo quelle
    // che nominano una zona del tema.
    const trasportato = zoneTema.length > 0 && zoneOrigine.length > 0 && !zoneOrigine.some((id) => ammesse.has(id));
    if (trasportato) {
      for (const f of frasiConAzione(c.frasi)) {
        if (segnate.has(f) || zoneNominate(f).some((id) => ammesse.has(id))) continue;
        out.push({
          riga: 'cautele',
          voce: {
            tipo: 'cautela',
            frase: f,
            perche: `L'esercizio viene da un video su un'altra zona: rivedilo per il tuo tema. L'originale parlava ${nomiDelleZone(zoneOrigine)}, il tuo video è su «${argomento}».`,
            proposta: `Scegli un gesto pensato per «${argomento}», oppure toglilo e invita a farsi valutare.`,
          },
        });
      }
    }
  }

  for (const f of [...c.frasi, ...righeDidascalia]) {
    if (!f || !f.trim()) continue;
    if (SEGUI_E_STAI_MEGLIO.test(f)) {
      out.push({
        riga: 'promesse',
        voce: {
          tipo: 'promessa',
          frase: f.trim(),
          perche: 'Lega un risultato al seguire il profilo: è una promessa.',
          proposta: 'Chiudi invitando a commentare o a scrivere, senza promettere niente a chi segue.',
        },
      });
    } else if (sanitario && PROMESSA_SECCA.test(f)) {
      out.push({
        riga: 'promesse',
        salvoSeGiaSegnata: true,
        voce: {
          tipo: 'promessa',
          frase: f.trim(),
          perche: 'Promette un risultato («starai meglio»): un profilo sanitario non lo pubblica.',
          proposta: 'Di\' cosa può aiutare e invita a farsi valutare, senza promettere il risultato.',
        },
      });
    }
  }

  const materiale = String(c.lead_magnet || '').trim();
  if (opz.kit !== undefined && materiale && !materialeNelKit(materiale, opz.kit)) {
    const frase = c.frasi.find((f) => MATERIALI.test(f)) || '';
    const parola = String(c.parola_chiave || '').trim() || 'PAROLA';
    out.push({
      riga: 'fatti',
      voce: {
        tipo: 'fatto',
        frase,
        perche: `Prometti «${materiale}», ma nel Brand Kit non c'è.`,
        proposta: `Se non ce l'hai, chiudi con «Commenta ${parola} e ti rispondo sul tuo caso».`,
        ...(frase ? { sostituzione: `Commenta ${parola} e ti rispondo sul tuo caso.` } : {}),
      },
    });
  }
  return out;
}

// ── Una sola CTA nel copione (rev8, note revisione v6) ────────────────
//
// Un copione dei Video virali chiudeva con «Chi commenta riceve: SCHIENA» e,
// nella didascalia, «Compila il modulo sul nostro sito»: due inviti diversi.
// Come nei post, una sola CTA. Regola fissa: due famiglie di inviti, i
// commenti con la parola chiave e il contatto diretto (modulo, sito, link,
// telefono, WhatsApp, messaggio privato, prenotazione). Se ci sono tutte e
// due, si segnano le frasi della famiglia che non è la CTA scelta.
const INVITO_COMMENTO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:comment[a-zA-ZÀ-ÖØ-öø-ɏ]*|nei\s+commenti)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
const INVITO_CONTATTO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:modul[oi]|sito|link|chiam(?:a|ami|aci|ateci|arci|armi)|telefon[a-zA-ZÀ-ÖØ-öø-ɏ]*|whatsapp|dm|direct|messaggio\s+privato|in\s+privato|prenot(?:a|ami|aci|ate|are)|contatt(?:a|ami|aci|ateci|arci|armi)|compila)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

type FamigliaInvito = 'commento' | 'contatto';

function famigliaInvito(frase: string): FamigliaInvito | null {
  const f = String(frase || '');
  if (!f.trim() || f.trim() === FRASE_CAUTELA) return null;
  if (INVITO_COMMENTO.test(f)) return 'commento';
  if (INVITO_CONTATTO.test(f)) return 'contatto';
  return null;
}

/**
 * Le voci di «Durata e forma» del copione: due inviti diversi nello stesso
 * video. La CTA scelta è quella del campo `cta` (o, se manca, l'ultimo invito
 * detto); si segnano le frasi dell'altra famiglia.
 */
export function vociFormaDelCopione(c: Partial<Pick<Copione, 'frasi' | 'cta' | 'didascalia' | 'testi_a_schermo'>>): Voce[] {
  // Revisione 16 (note v9): refusi e frasi dette due volte nel parlato.
  const parlato = (Array.isArray(c.frasi) ? c.frasi : []).map((x) => String(x || '').trim()).filter(Boolean).map((x) => (/[.!?…]$/.test(x) ? x : `${x}.`)).join('\n');
  return [...vociSecondoInvito(c), ...refusiDelTesto(parlato)];
}

function vociSecondoInvito(c: Partial<Pick<Copione, 'frasi' | 'cta' | 'didascalia' | 'testi_a_schermo'>>): Voce[] {
  const frasi = Array.isArray(c.frasi) ? c.frasi : [];
  const pezzi = [
    ...frasi,
    ...(Array.isArray(c.testi_a_schermo) ? c.testi_a_schermo.map((t) => String(t?.testo || '')) : []),
    ...String(c.didascalia || '').split('\n'),
  ].map((x) => String(x || '').trim()).filter(Boolean);
  const conFamiglia = pezzi.map((f) => ({ f, fam: famigliaInvito(f) })).filter((x): x is { f: string; fam: FamigliaInvito } => x.fam !== null);
  const famiglie = new Set(conFamiglia.map((x) => x.fam));
  if (famiglie.size < 2) return [];
  const dalleFrasi = [...frasi].reverse().map(famigliaInvito).find((x): x is FamigliaInvito => x !== null);
  const scelta: FamigliaInvito = famigliaInvito(String(c.cta || '')) || dalleFrasi || 'commento';
  const tenuta = conFamiglia.find((x) => x.fam === scelta)?.f || '';
  const viste = new Set<string>();
  const out: Voce[] = [];
  for (const { f, fam } of conFamiglia) {
    if (fam === scelta || viste.has(f)) continue;
    viste.add(f);
    out.push({
      tipo: 'forma',
      frase: f,
      perche: `Qui c'è un secondo invito${tenuta ? `, oltre a «${tenuta}»` : ''}: in un video va una sola CTA.`,
      proposta: 'Togli questo invito e lascia solo quello alla fine del video.',
    });
  }
  return out;
}

const fraseConfrontabile = (f: string | undefined) => String(f || '').trim().replace(/[\s.!?…]+$/u, '').toLocaleLowerCase('it');

/** Le righe del semaforo comune con in più le voci del copione (una volta sola). */
export function conVociInPiu(righe: RigaSemaforo[], extra: VoceDelCopione[]): RigaSemaforo[] {
  return righe.map((r) => {
    const nuove: Voce[] = [];
    for (const e of extra) {
      if (e.riga !== r.id) continue;
      const presenti = [...r.voci, ...nuove];
      const gia = presenti.some((v) => v.frase === e.voce.frase && v.perche === e.voce.perche)
        || (e.salvoSeGiaSegnata && presenti.some((v) => {
          const a = fraseConfrontabile(v.frase);
          const b = fraseConfrontabile(e.voce.frase);
          return !!a && !!b && (a.includes(b) || b.includes(a));
        }));
      if (!gia) nuove.push(e.voce);
    }
    if (!nuove.length) return r;
    const voci = [...r.voci, ...nuove];
    return { ...r, voci, verde: voci.length === 0 };
  });
}

// Il testo del copione per il semaforo: un pezzo per riga (testo in alto,
// frasi, testi a schermo, righe della didascalia). Hook e CTA stanno già
// dentro le frasi. Le correzioni del semaforo tornano nei campi giusti con
// applicaAlCopione.
type PezzoCopione = { campo: 'alto' | 'frase' | 'schermo' | 'didascalia'; i: number; testo: string };

function pezziDelCopione(c: Copione): PezzoCopione[] {
  const riga = (s: string) => String(s || '').replace(/\s*\n+\s*/g, ' ');
  const pezzi: PezzoCopione[] = [];
  if (c.testo_in_alto) pezzi.push({ campo: 'alto', i: 0, testo: riga(c.testo_in_alto) });
  c.frasi.forEach((f, i) => pezzi.push({ campo: 'frase', i, testo: riga(f) }));
  c.testi_a_schermo.forEach((t, i) => pezzi.push({ campo: 'schermo', i, testo: riga(t.testo) }));
  if (c.didascalia) String(c.didascalia).split('\n').forEach((r, i) => pezzi.push({ campo: 'didascalia', i, testo: r }));
  return pezzi;
}

/** Il testo su cui si calcola il semaforo del copione. */
export function testoPerSemaforo(c: Copione): string {
  return pezziDelCopione(c).map((p) => p.testo).join('\n');
}

/**
 * Riporta nei campi del copione un testo corretto dal semaforo (una frase
 * riscritta, tolta o sostituita). Il testo deve venire da testoPerSemaforo.
 */
export function applicaAlCopione(c: Copione, nuovo: string): Copione {
  const pezzi = pezziDelCopione(c);
  const vecchio = pezzi.map((p) => p.testo).join('\n');
  if (nuovo === vecchio) return c;
  const testi = pezzi.map((p) => p.testo);
  const inizi: number[] = [];
  let off = 0;
  for (const p of pezzi) { inizi.push(off); off += p.testo.length + 1; }

  let p = 0;
  const max = Math.min(vecchio.length, nuovo.length);
  while (p < max && vecchio[p] === nuovo[p]) p++;
  let s = 0;
  while (s < max - p && vecchio[vecchio.length - 1 - s] === nuovo[nuovo.length - 1 - s]) s++;
  const fineVecchio = vecchio.length - s;
  const inserito = nuovo.slice(p, nuovo.length - s);
  const k = pezzi.findIndex((_x, j) => p <= inizi[j] + testi[j].length);
  if (k >= 0 && !inserito.includes('\n') && fineVecchio <= inizi[k] + testi[k].length + 1) {
    // Il caso normale: una frase cambiata dentro un pezzo solo.
    const t = testi[k];
    const da = p - inizi[k];
    const a = Math.min(fineVecchio, inizi[k] + t.length) - inizi[k];
    testi[k] = (t.slice(0, da) + inserito + t.slice(a)).replace(/[ \t]{2,}/g, ' ').trim();
  } else {
    // Altrimenti riga per riga: le righe uguali in testa e in coda restano.
    const nuove = nuovo.split('\n');
    let su = 0;
    while (su < testi.length && su < nuove.length && testi[su] === nuove[su]) su++;
    let giu = 0;
    while (giu < testi.length - su && giu < nuove.length - su && testi[testi.length - 1 - giu] === nuove[nuove.length - 1 - giu]) giu++;
    const cambiate = nuove.slice(su, nuove.length - giu);
    for (let j = su; j < testi.length - giu; j++) {
      const n = j - su;
      testi[j] = n < cambiate.length ? (j === testi.length - giu - 1 ? cambiate.slice(n).join(' ') : cambiate[n]) : '';
    }
  }

  const nuovoDi = (campo: PezzoCopione['campo'], i: number, prima: string) => {
    const j = pezzi.findIndex((x) => x.campo === campo && x.i === i);
    return j >= 0 ? testi[j] : prima;
  };
  const frasiNuove = c.frasi.map((f, i) => nuovoDi('frase', i, f));
  const frasi = frasiNuove.filter((f) => contaParole(f) > 0);
  const hook = c.frasi[0] === c.hook_parlato ? (frasi[0] || '') : c.hook_parlato;
  const iCta = c.frasi.indexOf(c.cta);
  const cta = iCta >= 0 ? frasiNuove[iCta] : c.cta;
  const durata = durataDalleFrasi(frasi);
  const didascalia = c.didascalia ? String(c.didascalia).split('\n').map((r, i) => nuovoDi('didascalia', i, r)).join('\n').trim() : c.didascalia;
  return {
    ...c,
    testo_in_alto: c.testo_in_alto ? nuovoDi('alto', 0, c.testo_in_alto) : c.testo_in_alto,
    frasi,
    hook_parlato: hook,
    cta,
    testi_a_schermo: c.testi_a_schermo.map((t, i) => ({ ...t, testo: nuovoDi('schermo', i, t.testo) })).filter((t) => t.testo.trim()),
    didascalia,
    lead_magnet: c.lead_magnet && !MATERIALI.test([...frasi, didascalia].join('\n')) ? '' : c.lead_magnet,
    durata_stimata_s: durata,
    come_girarlo: durataComeLeFrasi(c.come_girarlo, durata),
  };
}

// ── Quando si è letta la libreria (revisione v5, 02/12/2026) ────────────
//
// Note v5: «Libreria ferma». La lettura automatica era mensile (il 2 del mese
// alle 3 UTC); il 01/12 è passata al lunedì alle 3 UTC e il giro del 2/12 non
// è partito. A schermo si dice la data vera dell'ultima lettura riuscita e,
// se è vecchia, che la libreria è ferma e quando riparte.

export const GIORNI_LIBRERIA_FERMA = 8;

/** Il prossimo lunedì alle 3:00 UTC dopo `oggi` (la lettura automatica). */
export function prossimaLettura(oggi: Date): Date {
  const d = new Date(Date.UTC(oggi.getUTCFullYear(), oggi.getUTCMonth(), oggi.getUTCDate(), 3, 0, 0));
  const giorni = (1 - d.getUTCDay() + 7) % 7;
  d.setUTCDate(d.getUTCDate() + giorni);
  if (d.getTime() <= oggi.getTime()) d.setUTCDate(d.getUTCDate() + 7);
  return d;
}

export type LetturaLibreria = { ultima: Date | null; giorniFa: number | null; ferma: boolean; prossima: Date };

export type AccountPerLettura = { ultimo_giro?: string | null; ultimo_errore?: string | null };

/**
 * La data dell'ultima lettura riuscita di un account, oppure null.
 * Revisione v6 (03/12/2026): ultimo_giro si scriveva anche sui profili in
 * errore, e la data «ultima lettura riuscita» prendeva il giro più recente
 * di tutti. Un giro con un errore non conta (Fuori nicchia sì: il profilo
 * si è letto, solo che non parla del lavoro). Dal 03/12 virali-raccolta
 * scrive ultimo_giro solo quando la lettura riesce.
 */
export function letturaRiuscita(a: AccountPerLettura | null | undefined): string | null {
  if (!a?.ultimo_giro) return null;
  const errore = String(a.ultimo_errore || '').trim();
  return !errore || eFuoriNicchia(errore) ? a.ultimo_giro : null;
}

/**
 * Data dell'ultima lettura riuscita (la più recente fra gli account) e se la
 * libreria è ferma. Gli account si passano interi (si guarda anche l'errore);
 * una stringa vale come data già riuscita. `ultimoVideoLetto` è la data
 * dell'ultimo video salvato (virali_video.aggiornato_il): c'è solo se una
 * lettura è riuscita davvero.
 */
export function letturaLibreria(
  account: Array<AccountPerLettura | string | null | undefined>,
  oggi: Date,
  ultimoVideoLetto?: string | null,
): LetturaLibreria {
  const date = account.map((a) => (typeof a === 'string' ? a : letturaRiuscita(a)));
  if (ultimoVideoLetto) date.push(ultimoVideoLetto);
  const tempi = date.map((x) => (x ? Date.parse(x) : NaN)).filter((t) => Number.isFinite(t));
  const ultima = tempi.length ? new Date(Math.max(...tempi)) : null;
  const giorniFa = ultima ? Math.floor((oggi.getTime() - ultima.getTime()) / 86_400_000) : null;
  return { ultima, giorniFa, ferma: giorniFa === null || giorniFa > GIORNI_LIBRERIA_FERMA, prossima: prossimaLettura(oggi) };
}

// ── Messaggi d'errore per le persone (revisione v6, 03/12/2026) ─────────
//
// Note v6: «Gemini non ha scritto il copione (503)» arrivava a vista. Le
// funzioni dicono cosa succede e cosa fare, senza nomi di servizi né codici.

const GENERICO = 'Qualcosa non è andato. Riprova tra poco.';

/** Il messaggio per una risposta non riuscita di un servizio esterno. */
export function messaggioServizio(status: number, servizio = 'Il servizio di scrittura'): string {
  if (status === 503) return `${servizio} è molto carico in questo momento. Riprova tra 30 secondi.`;
  if (status === 429) return `${servizio} ha ricevuto troppe richieste in questo momento. Riprova tra un minuto.`;
  return `${servizio} non ha risposto, riprova tra poco.`;
}

/**
 * Un messaggio d'errore pronto per le persone: i nomi tecnici (Gemini,
 * Apify, JSON, codici HTTP) diventano una frase italiana; un messaggio già
 * scritto per le persone resta com'è.
 */
export function messaggioPerLePersone(msg: unknown, servizio?: string): string {
  const m = String(msg instanceof Error ? msg.message : msg ?? '').replace(/\s+/g, ' ').trim();
  if (!m) return GENERICO;
  const chi = servizio || (/apify|dataset|scraper|actor/i.test(m) ? 'Il servizio che legge i profili' : 'Il servizio di scrittura');
  if (/\b503\b|overload|unavailable/i.test(m)) return messaggioServizio(503, chi);
  if (/\b429\b|rate.?limit|too many requests|resource.?exhausted/i.test(m)) return messaggioServizio(429, chi);
  if (/unexpected token|\bjson\b|\bparse\b/i.test(m)) return 'La risposta è arrivata incompleta. Riprova tra poco.';
  if (/gemini|openai|apify|\(\d{3}\)|\bstatus\b|\bapi\b|https?:/i.test(m)) return messaggioServizio(0, chi);
  const inglese = /\b(?:error|failed|cannot|invalid|exception|unknown|undefined|null|not)\b/i.test(m)
    && !/[àèéìòù]|\b(?:non|riprova|il|la|per|del|della)\b/i.test(m);
  return inglese ? GENERICO : m;
}
