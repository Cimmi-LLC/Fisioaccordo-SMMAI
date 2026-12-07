import { supabase } from '@/integrations/supabase/client';
import { copioneDaLeggere, type Copione } from '@/lib/brand/virali';
import { senzaMarkdown } from '@/lib/testoMarkdown';
import { signedUrls } from '@/lib/storage';
import { brandValido, filtroDelBrand } from '@/lib/brand/archivioBrand';
import { brandDaSalvare, conBrand } from '@/services/brandArchivio';

// Archivio contenuti: post e caroselli (generated_contents), più storie,
// recensioni e copioni dei video virali letti dalle loro tabelle (in fondo).
// is_published = false  -> scheda 'Non pubblicato'
// is_published = true   -> scheda 'Pubblicato' (con data e ora)

export type ArchiveKind = 'post' | 'carosello' | 'storia' | 'reel';

export interface ArchiveInput {
  title: string;
  contentText: string;
  topic?: string | null;
  kind: ArchiveKind;
  images?: string[];
  platform?: string;
  id?: string | null;
  /** Brand del contenuto; se non si passa, il brand attivo del menu. */
  brandId?: string | null;
}

export interface ArchiveRow {
  id: string;
  title: string;
  content_text: string;
  topic: string | null;
  post_type: string | null;
  images: any;
  is_published: boolean;
  published_at: string | null;
  created_at: string;
}

const LS_LAST = 'fisioaccordo:last_archive_id';

function cleanTitle(input: ArchiveInput): string {
  const raw = (input.title || input.topic || 'Contenuto senza titolo').replace(/\s+/g, ' ').trim();
  return raw.slice(0, 200);
}

/** Salva un contenuto appena generato come NON pubblicato. Ritorna l id. */
export async function archiveContent(input: ArchiveInput): Promise<string | null> {
  try {
    const { data: auth } = await supabase.auth.getUser();
    const user = auth?.user;
    if (!user) return null;
    const riga = {
      user_id: user.id,
      title: cleanTitle(input),
      content_text: input.contentText || '',
      topic: input.topic || null,
      post_type: input.kind,
      platform: input.platform || 'instagram',
      images: (input.images || []) as any,
      is_published: false,
    };
    const { data, error } = await conBrand(brandDaSalvare(input.brandId), (brand) => supabase
      .from('generated_contents')
      .insert({ ...riga, ...(brand ? { brand_id: brand } : {}) } as any)
      .select('id')
      .single());
    if (error) { console.warn('[archivio] salvataggio fallito:', error.message); return null; }
    const id = (data as any)?.id || null;
    if (id && typeof window !== 'undefined') localStorage.setItem(LS_LAST, id);
    return id;
  } catch (e) {
    console.warn('[archivio] errore:', e);
    return null;
  }
}

/** Sposta un contenuto in PUBBLICATO con data e ora. Se non esiste, lo crea gia pubblicato. */
export async function markPublished(input: ArchiveInput): Promise<void> {
  try {
    const { data: auth } = await supabase.auth.getUser();
    const user = auth?.user;
    if (!user) return;
    const now = new Date().toISOString();
    let targetId: string | null = input.id || null;
    if (!targetId && input.contentText) {
      const { data } = await supabase
        .from('generated_contents')
        .select('id')
        .eq('user_id', user.id)
        .eq('is_published', false)
        .eq('content_text', input.contentText)
        .order('created_at', { ascending: false })
        .limit(1);
      targetId = (data && (data as any)[0] && (data as any)[0].id) || null;
    }
    if (targetId) {
      const patch: any = { is_published: true, published_at: now, updated_at: now };
      if (input.images && input.images.length > 0) patch.images = input.images;
      await supabase.from('generated_contents').update(patch).eq('id', targetId);
      return;
    }
    const riga = {
      user_id: user.id,
      title: cleanTitle(input),
      content_text: input.contentText || '',
      topic: input.topic || null,
      post_type: input.kind,
      platform: input.platform || 'instagram',
      images: (input.images || []) as any,
      is_published: true,
      published_at: now,
    };
    await conBrand(brandDaSalvare(input.brandId), (brand) => supabase
      .from('generated_contents')
      .insert({ ...riga, ...(brand ? { brand_id: brand } : {}) } as any));
  } catch (e) {
    console.warn('[archivio] spostamento in pubblicati fallito:', e);
  }
}

/** Legge una delle due schede dell archivio: contenuti del brand attivo più quelli senza brand. */
export async function listArchive(published: boolean, brandId?: string | null): Promise<ArchiveRow[]> {
  const { data, error } = await conBrand(brandId, (brand) => {
    let q = supabase
      .from('generated_contents')
      .select('id,title,content_text,topic,post_type,images,is_published,published_at,created_at')
      .eq('is_published', published);
    if (brand) q = q.or(filtroDelBrand(brand));
    return q
      .order(published ? 'published_at' : 'created_at', { ascending: false })
      .limit(300);
  });
  if (error) { console.warn('[archivio] lettura fallita:', error.message); return []; }
  return ((data as any) || []) as ArchiveRow[];
}

export async function deleteArchived(id: string): Promise<boolean> {
  const { error } = await supabase.from('generated_contents').delete().eq('id', id);
  return !error;
}

/**
 * Elimina un lotto di storie o un copione dall'Archivio (note revisione v6:
 * lì non c'era il tasto Elimina). Vero solo se la riga è sparita davvero:
 * se le regole del database la proteggono, la cancellazione non dà errore
 * ma non toglie niente.
 */
async function eliminaRiga(tabella: 'generated_story_batches' | 'virali_copioni', id: string): Promise<boolean> {
  try {
    const { data, error } = await db.from(tabella).delete().eq('id', id).select('id');
    return !error && Array.isArray(data) && data.length > 0;
  } catch {
    return false;
  }
}

export const deleteStoryBatch = (id: string): Promise<boolean> => eliminaRiga('generated_story_batches', id);
export const deleteCopione = (id: string): Promise<boolean> => eliminaRiga('virali_copioni', id);

/** Riporta un contenuto in «Non pubblicato» (annulla «Segna pubblicato»). */
export async function markUnpublished(id: string): Promise<boolean> {
  const { error } = await supabase
    .from('generated_contents')
    .update({ is_published: false, published_at: null, updated_at: new Date().toISOString() } as any)
    .eq('id', id);
  return !error;
}

// ── Slide dei caroselli ────────────────────────────────────────────────
// I caroselli si salvano in generated_contents senza immagini: le slide
// prodotte stanno in produced_carousels, con lo stesso titolo. Note revisione
// v4 (27/11/2026): in Archivio le card dei caroselli erano solo testo.
// Revisione v5 (02/12/2026): i post salvati dal server portano l'id del
// carosello prodotto (`images: [{ carousel_id }]`): si abbina prima per id,
// poi per titolo; vale anche per il post singolo, che ha la sua slide.

export interface CaroselloProdotto {
  id: string;
  title: string;
  created_at: string;
  storage_bucket: string | null;
  slides: Array<{ path?: string | null; index?: number }> | null;
}

const chiaveTitolo = (t: unknown) => String(t ?? '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('it');

/** Tipi di contenuto che hanno slide prodotte. */
export const CON_SLIDE = new Set(['carosello', 'post-singolo', 'post']);

/** L'id del carosello prodotto salvato nella riga (`images: [{ carousel_id }]`), se c'è. */
export function idCaroselloDi(images: unknown): string | null {
  if (!Array.isArray(images)) return null;
  for (const x of images) {
    const id = x && typeof x === 'object' ? (x as { carousel_id?: unknown }).carousel_id : null;
    if (typeof id === 'string' && id) return id;
  }
  return null;
}

/** Vero se nelle immagini della riga ci sono link veri (non solo l'id del carosello). */
export function haImmagini(images: unknown): boolean {
  return Array.isArray(images) && images.some((x) => typeof x === 'string' && x.length > 0);
}

/**
 * Per ogni carosello o post dell'archivio, il carosello prodotto: quello con
 * l'id salvato nella riga, altrimenti quello con lo stesso titolo (il più recente).
 */
export function abbinaCaroselli(rows: Array<Pick<ArchiveRow, 'id' | 'title' | 'post_type'> & { images?: unknown }>, prodotti: CaroselloProdotto[]): Record<string, CaroselloProdotto> {
  const perTitolo = new Map<string, CaroselloProdotto>();
  const perId = new Map<string, CaroselloProdotto>();
  for (const p of [...prodotti].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))) {
    if (!(p.slides || []).some((sl) => sl?.path)) continue;
    perId.set(p.id, p);
    const k = chiaveTitolo(p.title);
    if (k && !perTitolo.has(k)) perTitolo.set(k, p);
  }
  const out: Record<string, CaroselloProdotto> = {};
  for (const r of rows) {
    if (!CON_SLIDE.has(String(r.post_type))) continue;
    const id = idCaroselloDi(r.images);
    const p = (id && perId.get(id)) || perTitolo.get(chiaveTitolo(r.title));
    if (p) out[r.id] = p;
  }
  return out;
}

/** Percorsi delle slide in ordine, solo quelle riuscite. */
export function percorsiSlide(p: CaroselloProdotto): string[] {
  return [...(p.slides || [])]
    .sort((a, b) => (a?.index ?? 0) - (b?.index ?? 0))
    .map((sl) => sl?.path)
    .filter((x): x is string => typeof x === 'string' && x.length > 0);
}

/** Miniature (prima slide, link firmato) per i caroselli dell'archivio che non hanno immagini salvate. */
export async function miniatureCaroselli(rows: ArchiveRow[]): Promise<Record<string, { prodotto: CaroselloProdotto; miniatura: string }>> {
  const senza = rows.filter((r) => CON_SLIDE.has(String(r.post_type)) && !haImmagini(r.images));
  const titoli = [...new Set(senza.map((r) => r.title).filter(Boolean))].slice(0, 100);
  const ids = [...new Set(senza.map((r) => idCaroselloDi(r.images)).filter((x): x is string => !!x))].slice(0, 100);
  if (titoli.length === 0 && ids.length === 0) return {};
  const campi = 'id, title, created_at, storage_bucket, slides';
  const [perTitolo, perId] = await Promise.all([
    titoli.length ? (supabase as any).from('produced_carousels').select(campi).in('title', titoli).order('created_at', { ascending: false }).limit(200) : { data: [] },
    ids.length ? (supabase as any).from('produced_carousels').select(campi).in('id', ids).limit(100) : { data: [] },
  ]);
  const data = [...(perTitolo?.data || []), ...(perId?.data || [])];
  if (data.length === 0) return {};
  const abbinati = abbinaCaroselli(senza, data as CaroselloProdotto[]);
  const perBucket = new Map<string, Array<{ id: string; path: string }>>();
  for (const [id, p] of Object.entries(abbinati)) {
    const primo = percorsiSlide(p)[0];
    if (!primo) continue;
    const b = p.storage_bucket || 'carousel-images';
    perBucket.set(b, [...(perBucket.get(b) || []), { id, path: primo }]);
  }
  const out: Record<string, { prodotto: CaroselloProdotto; miniatura: string }> = {};
  for (const [bucket, voci] of perBucket) {
    try {
      const urls = await signedUrls(bucket, voci.map((v) => v.path));
      voci.forEach((v, i) => { if (urls[i]) out[v.id] = { prodotto: abbinati[v.id], miniatura: urls[i] }; });
    } catch (e) {
      console.warn('[archivio] miniature non firmate:', e);
    }
  }
  return out;
}

/**
 * Il carosello prodotto di una riga, letto al momento (per «Apri» quando le
 * miniature non sono ancora arrivate o il carosello è nato dopo).
 */
export async function caroselloDellaRiga(r: Pick<ArchiveRow, 'id' | 'title' | 'post_type'> & { images?: unknown }): Promise<CaroselloProdotto | null> {
  if (!CON_SLIDE.has(String(r.post_type))) return null;
  const id = idCaroselloDi(r.images);
  const campi = 'id, title, created_at, storage_bucket, slides';
  const { data } = id
    ? await (supabase as any).from('produced_carousels').select(campi).eq('id', id).limit(1)
    : await (supabase as any).from('produced_carousels').select(campi).eq('title', r.title).order('created_at', { ascending: false }).limit(5);
  return abbinaCaroselli([r], (data || []) as CaroselloProdotto[])[r.id] ?? null;
}

/** Tutte le slide di un carosello prodotto, con link firmati (per «Apri»). */
export async function slideDelCarosello(p: CaroselloProdotto): Promise<string[]> {
  const percorsi = percorsiSlide(p);
  if (percorsi.length === 0) return [];
  try {
    return (await signedUrls(p.storage_bucket || 'carousel-images', percorsi)).filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Allinea l archivio con i post PROGRAMMATI che il sistema ha gia pubblicato.
 * Cosi anche le pubblicazioni automatiche finiscono in 'Pubblicato' con data e ora.
 */
export async function syncPublishedFromScheduler(): Promise<number> {
  try {
    const { data: auth } = await supabase.auth.getUser();
    const user = auth?.user;
    if (!user) return 0;
    const { data: posts } = await supabase
      .from('published_posts')
      .select('content, updated_at, scheduled_for, status')
      .eq('status', 'published')
      .limit(200);
    if (!posts || posts.length === 0) return 0;
    const { data: pending } = await supabase
      .from('generated_contents')
      .select('id, content_text')
      .eq('user_id', user.id)
      .eq('is_published', false)
      .limit(300);
    if (!pending || pending.length === 0) return 0;
    let moved = 0;
    for (const p of posts as any[]) {
      const text = (p.content || '').trim();
      if (!text) continue;
      const match = (pending as any[]).find(g => (g.content_text || '').trim() === text);
      if (!match) continue;
      const when = p.updated_at || p.scheduled_for || new Date().toISOString();
      await supabase.from('generated_contents').update({ is_published: true, published_at: when, updated_at: when } as any).eq('id', match.id);
      moved++;
    }
    return moved;
  } catch (e) {
    console.warn('[archivio] sync programmati fallito:', e);
    return 0;
  }
}

// ── Storie, recensioni e copioni dei video virali ───────────────────────
// Non stanno in generated_contents ma nelle loro tabelle, già salvati per
// intero: l'archivio li legge e basta (niente «pubblicato», si copiano).
// Gli script dei reel invece stanno in generated_contents (post_type «reel»,
// li salva useReelScript con archiveContent appena sono scritti): l'archivio
// li legge con post e caroselli.

// Tabelle non ancora nei tipi generati: si passa da `any`.
const db = supabase as any;

export type ExtraKind = 'storie' | 'recensioni' | 'copione';

export interface ExtraRow {
  id: string;
  kind: ExtraKind;
  title: string;
  created_at: string;
  /** Testo intero, da copiare e da leggere in «Apri». */
  text: string;
  /** Solo per i copioni: il copione intero, per mostrarlo come in Video virali. */
  copione?: Copione;
}

/**
 * Titolo di un lotto di storie: quelle da argomento si chiamavano col nome del
 * cliente di prova («FisioAccordo — 5 storie») se il brand non era ancora
 * caricato. Si usa il nome dello studio del lotto.
 */
export function titoloLotto(label: unknown, opz: { recensioni: boolean; quante: number; nomeStudio?: string | null }): string {
  const nome = String(opz.nomeStudio || '').trim();
  const l = String(label ?? '').trim();
  if (!opz.recensioni && nome) {
    if (!l) return `${nome} — ${opz.quante} storie`;
    // Etichetta della pagina Storie: «<nome del cliente> — 5 storie».
    const m = /^(.*?)\s*—\s*(.+)$/.exec(l);
    if (m && m[1].trim() !== nome) return `${nome} — ${m[2].trim()}`;
  }
  return l || `${opz.quante} ${opz.recensioni ? 'recensioni' : 'storie'}`;
}

function testoStorie(stories: any[], recensioni: boolean): string {
  return (Array.isArray(stories) ? stories : [])
    .map((s) => {
      if (!s || typeof s !== 'object') return '';
      if (recensioni) {
        const chi = [s.name, s.platform].filter(Boolean).join(', ');
        return `«${String(s.text || '').trim()}»${chi ? ` (${chi})` : ''}`;
      }
      return [s.headline, s.text].filter(Boolean).map((x: unknown) => String(x).trim()).join('\n');
    })
    .filter(Boolean)
    .join('\n\n');
}

/** Storie e recensioni salvate dalla pagina Storie (generated_story_batches). */
export async function listStoryBatches(brandId?: string | null): Promise<ExtraRow[]> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth?.user) return [];
  const brand = brandValido(brandId);
  let q = db
    .from('generated_story_batches')
    .select('id, brand_id, source_type, source_meta, stories, story_count, created_at')
    .eq('user_id', auth.user.id);
  if (brand) q = q.or(filtroDelBrand(brand));
  const { data, error } = await q
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) { console.warn('[archivio] storie non lette:', error.message); return []; }
  const { data: studi } = await db.from('brands').select('id, nome_business').eq('user_id', auth.user.id);
  const nomi = new Map(((studi || []) as Array<{ id: string; nome_business: string | null }>).map((b) => [b.id, b.nome_business]));
  return ((data || []) as any[]).map((b) => {
    const recensioni = b.source_type !== 'topic';
    const quante = b.story_count || (Array.isArray(b.stories) ? b.stories.length : 0);
    return {
      id: b.id,
      kind: recensioni ? 'recensioni' : 'storie',
      title: titoloLotto(b.source_meta?.label, { recensioni, quante, nomeStudio: b.brand_id ? nomi.get(b.brand_id) : null }),
      created_at: b.created_at,
      text: testoStorie(b.stories, recensioni),
    } as ExtraRow;
  });
}

/** Copioni scritti da «Duplica questo video» (virali_copioni). */
export async function listCopioni(brandId?: string | null): Promise<ExtraRow[]> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth?.user) return [];
  const brand = brandValido(brandId);
  let q = db
    .from('virali_copioni')
    .select('id, copione, creato_il')
    .eq('user_id', auth.user.id);
  if (brand) q = q.or(filtroDelBrand(brand));
  const { data, error } = await q
    .order('creato_il', { ascending: false })
    .limit(100);
  if (error) { console.warn('[archivio] copioni non letti:', error.message); return []; }
  return ((data || []) as any[]).filter((c) => c.copione).map((c) => ({
    id: c.id,
    kind: 'copione',
    title: senzaMarkdown(c.copione.titolo || 'Copione'),
    created_at: c.creato_il,
    text: senzaMarkdown(copioneDaLeggere(c.copione as Copione)),
    copione: c.copione as Copione,
  }));
}
