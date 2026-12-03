// Accesso al database per «Video virali».
// Le tabelle virali_* non sono ancora nei tipi generati: si passa da `any`.

import { supabase } from '@/integrations/supabase/client';
import { invocaFunzione } from '@/lib/invocaFunzione';
import { messaggioPerLePersone, senzaDoppioni, videoAdatto, type AnalisiVideo, type CategoriaInserzione, type Copione, type Paese, type Piattaforma, type TipoCopia } from '@/lib/brand/virali';
import { contaParole } from '@/lib/brand/copioneReel';
import { messaggioErrore as inItaliano } from '@/lib/errors';

const db = supabase as any;

export type VideoVirale = {
  id: string;
  piattaforma: Piattaforma;
  handle: string;
  external_id: string;
  shortcode: string | null;
  url: string;
  paese: Paese;
  professione: string;
  didascalia: string;
  pubblicato_il: string | null;
  durata_s: number | null;
  views: number | null;
  likes: number | null;
  commenti: number | null;
  condivisioni: number | null;
  salvataggi: number | null;
  outlier: number | null;
  engagement: number | null;
  copertina: string | null;
  analisi: AnalisiVideo | null;
  trascrizione?: string | null;
};

export type InserzioneVirale = {
  id: string;
  ad_id: string;
  paese: Paese;
  professione: string;
  ricerca: string | null;
  pagina: string;
  iniziata_il: string | null;
  attiva: boolean;
  giorni: number | null;
  varianti: number;
  testo: string;
  titolo: string;
  link: string | null;
  cta: string | null;
  piattaforme: string[];
  video_url: string | null;
  copertina: string | null;
  analisi: AnalisiVideo | null;
  categoria: CategoriaInserzione | null;
};

export type AccountSeguito = {
  id: string;
  piattaforma: Piattaforma;
  handle: string;
  nome: string | null;
  paese: Paese;
  professione: string;
  vende: string | null;
  brand_id: string | null;
  user_id: string | null;
  attivo: boolean;
  follower: number | null;
  media_views: number | null;
  ultimo_giro: string | null;
  ultimo_errore: string | null;
};

export type RicercaInserzioni = { id: string; paese: Paese; professione: string; ricerca: string; attiva: boolean };

export type CopioneSalvato = {
  id: string;
  brand_id: string;
  video_id: string | null;
  inserzione_id: string | null;
  tipo: TipoCopia;
  copione: Copione;
  creato_il: string;
};

export type OrdineVideo = 'outlier' | 'views' | 'salvati';

export type FiltriVideo = {
  paese: Paese | 'tutti';
  piattaforma: Piattaforma | 'tutte';
  professione: string | 'tutte';
  giorni: number | null;
  ordine: OrdineVideo;
  nascondiSponsorizzate: boolean;
  soloHandle?: string[] | null;
  /** Account fuori nicchia: i loro video non entrano in classifica. */
  escludiHandle?: string[] | null;
};

export const PER_PAGINA = 48;

export function urlCopertina(percorso: string | null): string | null {
  if (!percorso) return null;
  return supabase.storage.from('virali').getPublicUrl(percorso).data.publicUrl;
}

export async function listaVideo(f: FiltriVideo, pagina: number): Promise<VideoVirale[]> {
  let q = db.from('virali_video_vista').select('*');
  if (f.paese !== 'tutti') q = q.eq('paese', f.paese);
  if (f.piattaforma !== 'tutte') q = q.eq('piattaforma', f.piattaforma);
  if (f.professione !== 'tutte') q = q.eq('professione', f.professione);
  if (f.giorni) q = q.gte('pubblicato_il', new Date(Date.now() - f.giorni * 86400000).toISOString());
  if (f.nascondiSponsorizzate) q = q.eq('sponsorizzata_probabile', false);
  if (f.soloHandle && f.soloHandle.length) q = q.in('handle', f.soloHandle);
  // Gli handle sono solo [a-z0-9._] (vincolo della tabella): si possono mettere fra virgolette così.
  if (f.escludiHandle && f.escludiHandle.length) q = q.not('handle', 'in', `(${f.escludiHandle.map((h) => `"${h}"`).join(',')})`);
  if (f.ordine === 'salvati') q = q.not('salvataggi', 'is', null).order('salvataggi', { ascending: false });
  else if (f.ordine === 'views') q = q.order('views', { ascending: false, nullsFirst: false });
  else q = q.order('outlier', { ascending: false, nullsFirst: false }).order('views', { ascending: false, nullsFirst: false });
  const { data, error } = await q.range(pagina * PER_PAGINA, pagina * PER_PAGINA + PER_PAGINA - 1);
  if (error) throw error;
  return (data || []) as VideoVirale[];
}

/**
 * Tre video della libreria che si possono rifare per uno studio (parlato o
 * struttura trasferibile), della stessa professione: si propongono quando il
 * video aperto non è adatto (note revisione v4, video di ballo).
 */
/**
 * Le didascalie salvate di alcuni account (al massimo 600 righe): servono a
 * capire se un account parla d'altro anche prima che il segno «Fuori
 * nicchia» sia stato ricalcolato (note revisione v5, Competitor).
 */
export async function didascalieDegliAccount(handles: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!handles.length) return out;
  const { data, error } = await db.from('virali_video_vista').select('handle, didascalia, trascrizione').in('handle', handles).limit(600);
  if (error) throw error;
  for (const v of (data || []) as Array<{ handle: string; didascalia: string | null; trascrizione?: string | null }>) {
    const lista = out.get(v.handle) || [];
    lista.push([v.didascalia, String(v.trascrizione || '').slice(0, 300)].filter(Boolean).join(' '));
    out.set(v.handle, lista);
  }
  return out;
}

export async function videoDaRifare(professione: string, escludiId: string | null, quanti = 3): Promise<VideoVirale[]> {
  let q = db.from('virali_video_vista').select('*')
    .eq('sponsorizzata_probabile', false)
    .or('trascrizione.not.is.null,analisi.not.is.null');
  if (professione) q = q.eq('professione', professione);
  if (escludiId) q = q.neq('id', escludiId);
  const { data, error } = await q.order('outlier', { ascending: false, nullsFirst: false }).limit(40);
  if (error) throw error;
  return senzaDoppioni(((data || []) as VideoVirale[])
    .filter((v) => (v.analisi ? videoAdatto(v.analisi).adatto : contaParole(v.trascrizione) >= 25)))
    .slice(0, quanti);
}

export type FiltriInserzioni = {
  paese: Paese | 'tutti';
  professione: string | 'tutte';
  giorniMinimi: number;
  ordine: 'giorni' | 'varianti';
  ancheProdotti: boolean;
};

export async function listaInserzioni(f: FiltriInserzioni, pagina: number): Promise<InserzioneVirale[]> {
  // La vista tiene solo le accese e unisce i doppioni (stessa pagina, stesso testo).
  let q = db.from('virali_inserzioni_vista').select('*');
  q = f.ancheProdotti ? q.in('categoria', ['studio', 'prodotto']) : q.eq('categoria', 'studio');
  if (f.paese !== 'tutti') q = q.eq('paese', f.paese);
  if (f.professione !== 'tutte') q = q.eq('professione', f.professione);
  if (f.giorniMinimi > 0) q = q.gte('giorni', f.giorniMinimi);
  q = f.ordine === 'varianti'
    ? q.order('varianti', { ascending: false }).order('giorni', { ascending: false, nullsFirst: false })
    : q.order('giorni', { ascending: false, nullsFirst: false }).order('varianti', { ascending: false });
  const { data, error } = await q.range(pagina * PER_PAGINA, pagina * PER_PAGINA + PER_PAGINA - 1);
  if (error) throw error;
  return (data || []) as InserzioneVirale[];
}

export async function listaAccount(): Promise<AccountSeguito[]> {
  const { data, error } = await db
    .from('virali_account')
    .select('*')
    .order('paese', { ascending: true })
    .order('professione', { ascending: true })
    .order('handle', { ascending: true });
  if (error) throw error;
  return (data || []) as AccountSeguito[];
}

/**
 * Quando è stato salvato l'ultimo video di questi account (revisione v6):
 * aggiornato_il si scrive solo quando una lettura porta video, quindi è la
 * data dell'ultima lettura riuscita anche se l'account è poi andato in errore.
 */
export async function ultimoVideoLetto(handles: string[]): Promise<string | null> {
  const lista = [...new Set(handles.filter(Boolean))];
  if (!lista.length) return null;
  const { data, error } = await db
    .from('virali_video')
    .select('aggiornato_il')
    .in('handle', lista.slice(0, 300))
    .not('aggiornato_il', 'is', null)
    .order('aggiornato_il', { ascending: false })
    .limit(1);
  if (error) return null;
  return ((data as Array<{ aggiornato_il: string | null }> | null)?.[0]?.aggiornato_il) || null;
}

export async function aggiungiAccount(riga: {
  piattaforma: Piattaforma;
  handle: string;
  paese: Paese;
  professione: string;
  nome?: string | null;
  vende?: string | null;
  brand_id: string | null;
  user_id: string | null;
}): Promise<AccountSeguito> {
  const { data, error } = await db.from('virali_account').insert(riga).select('*').single();
  if (error) throw error;
  return data as AccountSeguito;
}

export async function modificaAccount(id: string, patch: Partial<Pick<AccountSeguito, 'attivo' | 'paese' | 'professione' | 'vende' | 'nome'>>) {
  const { error } = await db.from('virali_account').update(patch).eq('id', id);
  if (error) throw error;
}

export async function eliminaAccount(id: string) {
  const { error } = await db.from('virali_account').delete().eq('id', id);
  if (error) throw error;
}

export async function listaRicerche(): Promise<RicercaInserzioni[]> {
  const { data, error } = await db.from('virali_ricerche').select('*').order('paese').order('professione').order('ricerca');
  if (error) throw error;
  return (data || []) as RicercaInserzioni[];
}

export async function aggiungiRicerca(riga: Omit<RicercaInserzioni, 'id' | 'attiva'>) {
  const { error } = await db.from('virali_ricerche').insert(riga);
  if (error) throw error;
}

export async function accendiRicerca(id: string, attiva: boolean) {
  const { error } = await db.from('virali_ricerche').update({ attiva }).eq('id', id);
  if (error) throw error;
}

export async function eliminaRicerca(id: string) {
  const { error } = await db.from('virali_ricerche').delete().eq('id', id);
  if (error) throw error;
}

/**
 * I copioni dell'utente: stessa fonte della scheda «Copioni video»
 * dell'Archivio (virali_copioni per user_id). Note revisione v4: il copione
 * stava in Archivio e «I miei copioni» diceva «Ancora nessun copione»,
 * perché qui si filtrava per il brand attivo.
 */
export async function listaCopioni(): Promise<CopioneSalvato[]> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth?.user) return [];
  const { data, error } = await db
    .from('virali_copioni')
    .select('*')
    .eq('user_id', auth.user.id)
    .order('creato_il', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data || []) as CopioneSalvato[];
}

export async function eliminaCopione(id: string) {
  const { error } = await db.from('virali_copioni').delete().eq('id', id);
  if (error) throw error;
}

export async function videoPerId(id: string): Promise<VideoVirale | null> {
  const { data } = await db.from('virali_video').select('*').eq('id', id).maybeSingle();
  return (data as VideoVirale) || null;
}

export async function inserzionePerId(id: string): Promise<InserzioneVirale | null> {
  const { data } = await db.from('virali_inserzioni').select('*').eq('id', id).maybeSingle();
  return (data as InserzioneVirale) || null;
}

/**
 * Il messaggio del server in italiano. Revisione v6 (03/12/2026): «Gemini
 * non ha scritto il copione (503)» arrivava a vista; prima del traduttore
 * comune si tolgono i nomi tecnici (Gemini, Apify, codici), così un 503
 * dice «molto carico, riprova tra 30 secondi» e non un errore generico.
 */
const perLePersone = (m: unknown) => inItaliano(messaggioPerLePersone(m));

/** Errore leggibile da una chiamata a una funzione (corpo JSON con "error"), in italiano. */
async function messaggioErrore(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response })?.context;
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = await ctx.json();
      if (body?.error) return perLePersone(String(body.error));
    } catch { /* corpo non JSON */ }
  }
  return inItaliano(error);
}

async function chiama<T>(funzione: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await invocaFunzione(funzione, { body });
  if (error) throw new Error(await messaggioErrore(error));
  if ((data as { error?: string })?.error) throw new Error(perLePersone((data as { error: string }).error));
  return data as T;
}

export type Sorgente = { videoId: string } | { inserzioneId: string };

export function analizzaVideo(sorgente: Sorgente) {
  return chiama<{ analisi: AnalisiVideo; adatto?: { adatto: boolean; motivo: string } }>('duplica-video', { azione: 'analizza', ...sorgente });
}

/** Il copione, oppure nonAdatto con il motivo se il video non si può rifare per uno studio. */
export function scriviCopione(sorgente: Sorgente, brandId: string, tipo: TipoCopia, argomento?: string) {
  return chiama<{ analisi: AnalisiVideo; copione?: Copione; copioneId?: string | null; nonAdatto?: boolean; motivo?: string }>('duplica-video', {
    azione: 'copione', ...sorgente, brandId, tipo, argomento: argomento || '',
  });
}

export type VerificaProfilo = {
  ok: boolean;
  /** false = profilo inesistente o privato: non si aggiunge. */
  trovato?: boolean;
  /** Quota Apify finita: si aggiunge col paese scelto, si legge al prossimo giro. */
  non_verificato?: boolean;
  handle?: string;
  nome?: string | null;
  lingua?: string | null;
  lingua_nome?: string | null;
  paese?: Paese;
  fuori_nicchia?: string | null;
  messaggio?: string;
};

/** Prima di aggiungere un account: esiste, è pubblico, che lingua parla, di cosa parla. */
export function verificaProfilo(piattaforma: Piattaforma, handle: string, paese: Paese, professione: string) {
  return chiama<VerificaProfilo>('virali-raccolta', { azione: 'verifica', piattaforma, handle, paese, professione });
}

export function raccogliAccount(accountId: string) {
  return chiama<{ ok: boolean; video?: number; errore?: string | null; error?: string }>('virali-raccolta', { azione: 'account', accountId });
}

export type ContoApify = {
  ok: boolean;
  utente?: string | null;
  email?: string | null;
  piano?: string | null;
  usato_usd?: number | null;
  tetto_usd?: number | null;
  ciclo_fine?: string | null;
  error?: string;
};

export function contoApify() {
  return chiama<ContoApify>('virali-raccolta', { azione: 'conto' });
}

export function aggiornaLibreria() {
  return chiama<{ ok: boolean; giri?: number; avviati?: number; messaggio?: string }>('virali-raccolta', { azione: 'avvia' });
}

/**
 * Ricalcola «Fuori nicchia» per tutti gli account dai video già salvati:
 * senza Apify, senza costi (solo admin).
 */
export function ricontrollaNicchie() {
  return chiama<{ ok: boolean; account: number; segnati: number; tolti: number }>('virali-raccolta', { azione: 'nicchia' });
}
