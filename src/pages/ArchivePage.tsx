import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, BookImage, CheckCircle2, Clock, Copy, Download, Eye, Trash2, Loader2, RefreshCw, Undo2, Video } from 'lucide-react';
import { listArchive, deleteArchived, deleteStoryBatch, deleteCopione, markPublished, markUnpublished, syncPublishedFromScheduler, listStoryBatches, listCopioni, miniatureCaroselli, slideDelCarosello, caroselloDellaRiga } from '@/services/archiveService';
import { SemaforoPannello, useControlloSemaforo } from '@/components/semaforo/Semaforo';
import { semaforoDelBrand } from '@/lib/semaforoBrand';
import type { ArchiveRow, ExtraRow, CaroselloProdotto } from '@/services/archiveService';
import { useToast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { useAzioneConAnnulla } from '@/hooks/useAzioneConAnnulla';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import CopioneView from '@/components/virali/CopioneView';
import { scaricaInFila } from '@/lib/scaricaSlide';

// Schede dell'archivio: le prime due leggono generated_contents (post e
// caroselli), le altre due le tabelle di storie e copioni, in sola lettura.
type Scheda = 'da-pubblicare' | 'pubblicato' | 'storie' | 'copioni';

const EXTRA_LABEL: Record<ExtraRow['kind'], string> = {
  storie: 'Storie',
  recensioni: 'Recensioni',
  copione: 'Copione video',
};

const KIND_LABEL: Record<string, string> = {
  post: 'Post',
  carosello: 'Carosello',
  'post-singolo': 'Post singolo',
  storia: 'Storia',
  reel: 'Reel',
};

const smallBtn: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  fontSize: 11,
  fontWeight: 700,
  padding: '6px 10px',
  borderRadius: 8,
  border: '1px solid var(--line)',
  backgroundColor: 'transparent',
  color: 'var(--ink3)',
  cursor: 'pointer',
};

function formatDate(iso: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('it-IT', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return '';
  }
}

/** Nome di file pulito dal titolo: «Collo rigido al mattino» → «collo-rigido-al-mattino». */
function nomeFile(titolo: string): string {
  return (titolo || 'contenuto').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'contenuto';
}

function firstImage(images: any): string | null {
  if (!Array.isArray(images)) return null;
  for (const item of images) {
    if (typeof item === 'string' && item.length > 8) return item;
    if (item && typeof item === 'object' && typeof item.url === 'string') return item.url;
  }
  return null;
}

const ArchivePage: React.FC = () => {
  const { toast } = useToast();
  // Ogni brand ha il suo archivio (prova dal vivo del 01/12/2026: i reel del
  // brand di prova comparivano qui sotto FisioAccordo).
  const { activeBrandId, activeBrand, loading: brandInCaricamento } = useActiveBrand();
  // Revisione v4: il semaforo prima di Copia e Scarica, anche qui.
  const { controlla, dialogo } = useControlloSemaforo();
  const righeDi = (testo: string, recensioni = false) => () => semaforoDelBrand(testo, activeBrand, recensioni ? { recensioni: true, senzaRichiesta: true } : { senzaRichiesta: true });
  // Solo l'ultima lettura conta: cambiando scheda o brand in fretta, una
  // risposta arrivata tardi non copre quella giusta.
  const giro = useRef(0);
  const [scheda, setScheda] = useState<Scheda>('da-pubblicare');
  const published = scheda === 'pubblicato';
  const extra = scheda === 'storie' || scheda === 'copioni';
  const [rows, setRows] = useState<ArchiveRow[]>([]);
  const [extraRows, setExtraRows] = useState<ExtraRow[]>([]);
  const [aperto, setAperto] = useState<ExtraRow | null>(null);
  // Post e caroselli: «Apri» mostra testo intero e slide.
  const [apertoContenuto, setApertoContenuto] = useState<ArchiveRow | null>(null);
  const [slideAperte, setSlideAperte] = useState<string[]>([]);
  const [slideInArrivo, setSlideInArrivo] = useState(false);
  const [scaricando, setScaricando] = useState(false);
  const apertoOra = useRef<string | null>(null);
  // Prima slide dei caroselli (le immagini stanno in produced_carousels).
  const [miniature, setMiniature] = useState<Record<string, { prodotto: CaroselloProdotto; miniatura: string }>>({});
  const conAnnulla = useAzioneConAnnulla();
  // Contenuti eliminati da meno di 10 secondi: non tornano se la lista si ricarica.
  const inEliminazione = useRef<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(async (s: Scheda) => {
    const mio = ++giro.current;
    const ultimo = () => mio === giro.current;
    setLoading(true);
    if (s === 'storie') {
      const r = (await listStoryBatches(activeBrandId)).filter((x) => !inEliminazione.current.has(x.id));
      if (ultimo()) setExtraRows(r);
    } else if (s === 'copioni') {
      const r = (await listCopioni(activeBrandId)).filter((x) => !inEliminazione.current.has(x.id));
      if (ultimo()) setExtraRows(r);
    } else {
      const lista = (await listArchive(s === 'pubblicato', activeBrandId)).filter((r) => !inEliminazione.current.has(r.id));
      if (!ultimo()) return;
      setRows(lista);
      // Le miniature arrivano dopo: la lista si vede subito.
      miniatureCaroselli(lista).then((m) => { if (ultimo()) setMiniature(m); }).catch(() => setMiniature({}));
    }
    if (ultimo()) setLoading(false);
  }, [activeBrandId]);

  useEffect(() => {
    // Si legge quando si sa qual è il brand attivo, non prima.
    if (brandInCaricamento) return;
    let alive = true;
    if (scheda === 'storie' || scheda === 'copioni') load(scheda);
    else syncPublishedFromScheduler().finally(() => { if (alive) load(scheda); });
    return () => { alive = false; };
  }, [scheda, load, brandInCaricamento]);

  const handleSync = async () => {
    setSyncing(true);
    const moved = await syncPublishedFromScheduler();
    await load(scheda);
    setSyncing(false);
    toast({ title: moved > 0 ? 'Spostati in Pubblicato: ' + moved : 'Archivio già aggiornato' });
  };

  // «Riporta in Non pubblicato»: annulla «Segna pubblicato» (note revisione v4).
  const handleUnpublish = async (row: ArchiveRow) => {
    const ok = await markUnpublished(row.id);
    toast(ok
      ? { title: 'Riportato in Non pubblicato' }
      : { title: 'Non riesco a spostarlo', description: 'Riprova tra poco.', variant: 'destructive' });
    load(scheda);
  };

  const handlePublishFlag = async (row: ArchiveRow) => {
    await markPublished({
      id: row.id,
      title: row.title,
      contentText: row.content_text,
      kind: (row.post_type as any) || 'post',
    });
    toast({
      title: 'Spostato in Pubblicato',
      description: 'Se era uno sbaglio puoi annullare, o riportarlo indietro dalla scheda Pubblicato.',
      duration: 10_000,
      action: <ToastAction altText="Annulla" onClick={() => handleUnpublish(row)}>Annulla</ToastAction>,
    });
    load(scheda);
  };

  // Elimina: la card sparisce subito, il contenuto si elimina davvero dopo
  // 10 secondi; «Annulla» nel messaggio lo rimette al suo posto.
  const handleDelete = (row: ArchiveRow) => {
    const posto = rows.findIndex((r) => r.id === row.id);
    setRows((prev) => prev.filter((r) => r.id !== row.id));
    inEliminazione.current.add(row.id);
    conAnnulla({
      titolo: 'Eliminato',
      esegui: async () => {
        const ok = await deleteArchived(row.id);
        inEliminazione.current.delete(row.id);
        if (!ok) {
          toast({ title: 'Eliminazione non riuscita', description: 'Il contenuto è ancora in archivio. Riprova tra poco.', variant: 'destructive' });
          load(scheda);
        }
      },
      ripristina: () => { inEliminazione.current.delete(row.id); setRows((prev) => {
        if (prev.some((r) => r.id === row.id)) return prev;
        const n = [...prev];
        n.splice(Math.max(0, Math.min(posto, n.length)), 0, row);
        return n;
      }); },
    });
  };

  // Elimina anche su storie, recensioni e copioni (note revisione v6), con
  // gli stessi 10 secondi per annullare.
  const handleDeleteExtra = (row: ExtraRow) => {
    const posto = extraRows.findIndex((r) => r.id === row.id);
    setExtraRows((prev) => prev.filter((r) => r.id !== row.id));
    inEliminazione.current.add(row.id);
    conAnnulla({
      titolo: 'Eliminato',
      esegui: async () => {
        const ok = row.kind === 'copione' ? await deleteCopione(row.id) : await deleteStoryBatch(row.id);
        inEliminazione.current.delete(row.id);
        if (!ok) {
          toast({ title: 'Eliminazione non riuscita', description: 'È ancora in archivio. Riprova tra poco.', variant: 'destructive' });
          load(scheda);
        }
      },
      ripristina: () => { inEliminazione.current.delete(row.id); setExtraRows((prev) => {
        if (prev.some((r) => r.id === row.id)) return prev;
        const n = [...prev];
        n.splice(Math.max(0, Math.min(posto, n.length)), 0, row);
        return n;
      }); },
    });
  };

  // «Apri» mostra le slide (revisione v5: prima comparivano solo se le
  // miniature erano già arrivate; ora, se mancano, si cerca il carosello).
  const apriContenuto = async (row: ArchiveRow) => {
    apertoOra.current = row.id;
    setApertoContenuto(row);
    setSlideAperte([]);
    const salvate = (Array.isArray(row.images) ? row.images : [])
      .map((x: any) => (typeof x === 'string' ? x : x?.url))
      .filter((x: unknown): x is string => typeof x === 'string' && x.length > 8);
    if (salvate.length) { setSlideAperte(salvate); return; }
    setSlideInArrivo(true);
    try {
      const prodotto = miniature[row.id]?.prodotto ?? await caroselloDellaRiga(row);
      const urls = prodotto ? await slideDelCarosello(prodotto) : [];
      if (apertoOra.current === row.id) setSlideAperte(urls);
    } catch {
      /* senza slide si legge il testo */
    } finally {
      if (apertoOra.current === row.id) setSlideInArrivo(false);
    }
  };

  /**
   * Scarica le slide una per una, con una piccola pausa (più clic di fila e
   * il browser blocca gli scarichi dopo il primo), coi nomi del contenuto e
   * l'estensione del tipo vero del file (jpg, png o webp).
   */
  const scaricaSlide = async (urls: string[], titolo: string) => {
    setScaricando(true);
    const { fallite } = await scaricaInFila(urls, (i, est) => `${nomeFile(titolo)}-slide-${i + 1}.${est}`);
    setScaricando(false);
    toast(fallite
      ? { title: fallite === urls.length ? 'Slide non scaricate' : `${urls.length - fallite} slide su ${urls.length} scaricate`, description: 'Riprova tra poco: il link delle slide dura un\'ora.', variant: 'destructive' }
      : { title: urls.length === 1 ? 'Slide scaricata' : `${urls.length} slide scaricate` });
  };

  const copiaTesto = async (testo: string) => {
    try {
      await navigator.clipboard.writeText(testo);
      toast({ title: 'Testo copiato' });
    } catch {
      toast({ title: 'Copia non riuscita', description: 'Seleziona il testo e copialo a mano.', variant: 'destructive' });
    }
  };
  const handleCopy = (row: { content_text?: string; text?: string; kind?: string }) => {
    const testo = row.content_text ?? row.text ?? '';
    controlla('copiare', righeDi(testo, row.kind === 'recensioni'), () => { void copiaTesto(testo); });
  };

  const TABS: Array<{ key: Scheda; label: string; icon: typeof Clock }> = [
    { key: 'da-pubblicare', label: 'Non pubblicato', icon: Clock },
    { key: 'pubblicato', label: 'Pubblicato', icon: CheckCircle2 },
    { key: 'storie', label: 'Storie e recensioni', icon: BookImage },
    { key: 'copioni', label: 'Copioni video', icon: Video },
  ];

  return (
    <div style={{ padding: '28px 32px', maxWidth: 1240 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 22, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 900, color: 'var(--ink)', display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}>
            <Archive style={{ width: 22, height: 22, color: 'var(--viola)' }} />
            Archivio
          </h1>
          <p style={{ fontSize: 13, color: 'var(--ink3)', margin: '6px 0 0', maxWidth: 640 }}>
            Qui ritrovi i post e i caroselli che generi: quando uno viene pubblicato si sposta da solo in Pubblicato, con data e ora.
            Nelle altre schede ci sono le storie e le recensioni della pagina Storie e i copioni di Video virali.
            Gli script dei reel li ritrovi in Non pubblicato, con l'etichetta Reel.
          </p>
        </div>
        <button
          onClick={handleSync}
          disabled={syncing}
          style={{ ...smallBtn, padding: '9px 14px', fontSize: 12, cursor: syncing ? 'wait' : 'pointer' }}
        >
          <RefreshCw style={{ width: 14, height: 14 }} className={syncing ? 'animate-spin' : ''} />
          Aggiorna
        </button>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {TABS.map((t) => {
          const active = scheda === t.key;
          const Icon = t.icon;
          return (
            <button
              key={String(t.key)}
              onClick={() => setScheda(t.key)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '9px 16px',
                borderRadius: 10,
                fontSize: 12.5,
                fontWeight: active ? 800 : 600,
                cursor: 'pointer',
                border: active ? '1px solid var(--viola)' : '1px solid var(--line)',
                backgroundColor: active ? 'var(--viola-dim)' : 'transparent',
                color: active ? 'var(--viola)' : 'var(--ink3)',
                transition: 'all 0.15s',
              }}
            >
              <Icon style={{ width: 15, height: 15 }} />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div style={{ padding: 70, display: 'flex', justifyContent: 'center' }}>
          <Loader2 className="animate-spin" style={{ width: 26, height: 26, color: 'var(--rosa)' }} />
        </div>
      ) : extra ? (
        extraRows.length === 0 ? (
          <div style={{ padding: '64px 20px', textAlign: 'center', border: '1px dashed var(--line)', borderRadius: 14, color: 'var(--ink3)', fontSize: 13 }}>
            {scheda === 'storie'
              ? 'Non ci sono ancora storie. Creale nella pagina Storie, anche dalle recensioni: le ritrovi qui.'
              : 'Non ci sono ancora copioni. In Video virali apri un video e premi «Copia esatta» o «Copia vicina»: il copione lo ritrovi qui.'}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(285px, 1fr))', gap: 16 }}>
            {extraRows.map((row) => (
              <div
                key={row.id}
                style={{
                  borderRadius: 14,
                  border: '1px solid var(--line)',
                  backgroundColor: 'var(--surface)',
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 900,
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                      color: 'var(--viola)',
                      backgroundColor: 'var(--viola-dim)',
                      padding: '3px 8px',
                      borderRadius: 999,
                    }}
                  >
                    {EXTRA_LABEL[row.kind]}
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--ink3)' }}>{formatDate(row.created_at)}</span>
                </div>
                <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--ink)', lineHeight: 1.35 }}>{row.title}</div>
                <div style={{ fontSize: 12, color: 'var(--ink3)', lineHeight: 1.5, whiteSpace: 'pre-wrap', maxHeight: 78, overflow: 'hidden' }}>
                  {row.text.slice(0, 180)}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 8, flexWrap: 'wrap' }}>
                  <button onClick={() => setAperto(row)} style={smallBtn}>
                    <Eye style={{ width: 13, height: 13 }} />
                    Apri
                  </button>
                  <button onClick={() => handleCopy(row)} style={smallBtn} disabled={!row.text}>
                    <Copy style={{ width: 13, height: 13 }} />
                    Copia
                  </button>
                  <button onClick={() => handleDeleteExtra(row)} style={{ ...smallBtn, marginLeft: 'auto' }} aria-label={`Elimina «${row.title}»`} title="Elimina">
                    <Trash2 style={{ width: 13, height: 13 }} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : rows.length === 0 ? (
        <div style={{ padding: '64px 20px', textAlign: 'center', border: '1px dashed var(--line)', borderRadius: 14, color: 'var(--ink3)', fontSize: 13 }}>
          {published
            ? 'Non hai ancora pubblicato niente da qui.'
            : 'Non c\'è ancora niente in attesa. Genera un post o un carosello e lo ritrovi qui.'}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(285px, 1fr))', gap: 16 }}>
          {rows.map((row) => {
            const img = firstImage(row.images) || miniature[row.id]?.miniatura || null;
            return (
              <div
                key={row.id}
                style={{
                  borderRadius: 14,
                  overflow: 'hidden',
                  border: '1px solid var(--line)',
                  backgroundColor: 'var(--surface)',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                {img && (
                  <button type="button" onClick={() => apriContenuto(row)} aria-label={`Apri «${row.title}»`} style={{ padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', display: 'block' }}>
                    <img src={img} alt="" style={{ width: '100%', height: 152, objectFit: 'cover', display: 'block' }} />
                  </button>
                )}
                <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 900,
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                        color: 'var(--viola)',
                        backgroundColor: 'var(--viola-dim)',
                        padding: '3px 8px',
                        borderRadius: 999,
                      }}
                    >
                      {KIND_LABEL[row.post_type || 'post'] || row.post_type}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--ink3)' }}>
                      {formatDate(row.is_published ? row.published_at : row.created_at)}
                    </span>
                  </div>

                  <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--ink)', lineHeight: 1.35 }}>
                    {row.title}
                  </div>

                  <div style={{ fontSize: 12, color: 'var(--ink3)', lineHeight: 1.5, whiteSpace: 'pre-wrap', maxHeight: 78, overflow: 'hidden' }}>
                    {(row.content_text || '').slice(0, 180)}
                  </div>

                  <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 8, flexWrap: 'wrap' }}>
                    {/* Script dei reel: si aprono interi (sezioni, testo a schermo, caption); gli altri con slide e testo. */}
                    <button
                      onClick={() => (row.post_type === 'reel'
                        ? setAperto({ id: row.id, kind: 'copione', title: row.title, created_at: row.created_at, text: row.content_text || '' })
                        : apriContenuto(row))}
                      style={smallBtn}
                    >
                      <Eye style={{ width: 13, height: 13 }} />
                      Apri
                    </button>
                    <button onClick={() => handleCopy(row)} style={smallBtn}>
                      <Copy style={{ width: 13, height: 13 }} />
                      Copia
                    </button>
                    {row.is_published && (
                      <button onClick={() => handleUnpublish(row)} style={smallBtn} title="Riporta in Non pubblicato">
                        <Undo2 style={{ width: 13, height: 13 }} />
                        Riporta in Non pubblicato
                      </button>
                    )}
                    {!row.is_published && (
                      <button
                        onClick={() => handlePublishFlag(row)}
                        style={{ ...smallBtn, borderColor: 'var(--rosa)', color: 'var(--rosa)' }}
                      >
                        <CheckCircle2 style={{ width: 13, height: 13 }} />
                        Segna pubblicato
                      </button>
                    )}
                    <button onClick={() => handleDelete(row)} style={{ ...smallBtn, marginLeft: 'auto' }} aria-label={`Elimina «${row.title}»`} title="Elimina">
                      <Trash2 style={{ width: 13, height: 13 }} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!apertoContenuto} onOpenChange={(o) => { if (!o) { apertoOra.current = null; setApertoContenuto(null); setSlideAperte([]); setSlideInArrivo(false); } }}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{apertoContenuto?.title}</DialogTitle>
          </DialogHeader>
          {slideInArrivo && slideAperte.length === 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--ink3)' }}>
              <Loader2 className="animate-spin" style={{ width: 14, height: 14 }} /> Carico le slide…
            </div>
          )}
          {slideAperte.length > 0 && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
                {slideAperte.map((u, i) => (
                  <a key={u} href={u} target="_blank" rel="noopener noreferrer" aria-label={`Slide ${i + 1} a grandezza piena`}>
                    <img src={u} alt={`Slide ${i + 1}`} style={{ width: '100%', borderRadius: 8, border: '1px solid var(--line)', display: 'block' }} />
                  </a>
                ))}
              </div>
              <button
                type="button"
                onClick={() => apertoContenuto && controlla('scaricare', righeDi(apertoContenuto.content_text || ''), () => { void scaricaSlide(slideAperte, apertoContenuto.title); })}
                disabled={scaricando}
                style={{ ...smallBtn, alignSelf: 'flex-start', padding: '9px 14px', fontSize: 12, color: 'var(--ink)', cursor: scaricando ? 'wait' : 'pointer' }}
              >
                {scaricando ? <Loader2 className="animate-spin" style={{ width: 14, height: 14 }} /> : <Download style={{ width: 14, height: 14 }} />}
                {slideAperte.length === 1 ? 'Scarica la slide' : `Scarica le ${slideAperte.length} slide`}
              </button>
            </>
          )}
          {!slideInArrivo && slideAperte.length === 0 && apertoContenuto && apertoContenuto.post_type !== 'reel' && (
            <p style={{ fontSize: 12, color: 'var(--ink3)', margin: 0 }}>
              Questo contenuto non ha slide pronte: le crei dalla pagina Post, in «Caroselli prodotti», o con «Crea le slide» nei contenuti salvati.
            </p>
          )}
          <div style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{apertoContenuto?.content_text}</div>
          {apertoContenuto && (
            <SemaforoPannello righe={righeDi(apertoContenuto.content_text || '')()} testo={apertoContenuto.content_text || ''} brandId={activeBrandId} compatto />
          )}
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" onClick={() => apertoContenuto && handleCopy(apertoContenuto)} style={smallBtn}>
              <Copy style={{ width: 13, height: 13 }} /> Copia il testo
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!aperto} onOpenChange={(o) => { if (!o) setAperto(null); }}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{aperto?.title}</DialogTitle>
          </DialogHeader>
          {/* Copioni: un solo semaforo, quello del copione, col brand attivo
              (prima ce n'erano due e il primo era senza brand). */}
          {aperto?.copione
            ? <CopioneView copione={aperto.copione} brand={activeBrand as React.ComponentProps<typeof CopioneView>['brand']} brandId={activeBrandId} />
            : <div style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{aperto?.text}</div>}
          {aperto && !aperto.copione && (
            <SemaforoPannello righe={righeDi(aperto.text, aperto.kind === 'recensioni')()} testo={aperto.text} brandId={activeBrandId} compatto />
          )}
        </DialogContent>
      </Dialog>
      {dialogo}
    </div>
  );
};

export default ArchivePage;
