// Produzione caroselli via NB2 + reference template (Fase 2 Template Genesis).
// Sostituisce il vecchio flusso SlideTemplate DOM + Pixabay.
//
// La produzione gira in background sulla edge fn (202): il progresso arriva
// da produced_carousels via Realtime, con polling di sicurezza sempre attivo.
// La riga persiste: i caroselli prodotti si possono riaprire in seguito.
// Dal 01/12/2026 le slide dei post nuovi le lancia generate-content dal
// server: la pagina segue la riga (segui) e può chiudersi senza perderle;
// «riprendi» rifà solo le slide che mancano.

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { invocaFunzione } from '@/lib/invocaFunzione';
import { useToast } from '@/hooks/use-toast';
import { messaggioErrore } from '@/lib/errors';
import { chiudiPendenti } from '@/lib/brand/carouselSlides';
import { slideDaCopy } from '@/lib/brand/postCaroselli';
import { signedUrls, signedUrl } from '@/lib/storage';
import type { CarouselData } from '@/types/carousel';
import type { SlideFormat } from '@/lib/brand/genome.ts';
import type { FotoAi } from '@/lib/fotoCarosello';

export interface Nb2Slide {
  index: number;
  role: 'cover' | 'content' | 'cta';
  title: string;
  body: string;
  /** Pulsante della chiusura (bottone_cta del copy). */
  button?: string;
  number: string;
  /** Soggetto dell'illustrazione esplicativa (solo content). */
  illustration: string;
  /** Path storage della PNG generata (persistere questo, non l'URL). */
  path: string | null;
  /** Signed URL per il rendering. */
  imageUrl: string | null;
  error: string | null;
  /** La foto usata dal server (per la riga Foto del semaforo, revisione v5). */
  foto?: { chiave: string; tags?: string[]; larghezza?: number | null; altezza?: number | null } | null;
  /** Solo copertina: le foto di copertina degli ultimi due caroselli. */
  fotoRecenti?: string[];
  /** 'layout': la slide l'ha disegnata lo strumento, logo compreso (dal 24/12/2026 lo scrive il server). */
  disegno?: 'layout' | null;
  /** Solo copertina: com'è andata l'immagine fatta dal modello. */
  fotoAi?: FotoAi | null;
}

type SlideRow = Omit<Nb2Slide, 'imageUrl' | 'fotoRecenti' | 'fotoAi'> & { status?: string; foto_recenti?: string[]; foto_ai?: unknown };

const FOTO_AI: readonly FotoAi[] = ['nuova', 'riusata', 'senza_crediti', 'non_arrivata'];

type ProducedRow = {
  id: string;
  status: 'producing' | 'ready' | 'partial' | 'failed';
  slides: SlideRow[];
  storage_bucket: string;
  format: string;
  copy: CarouselData | Record<string, never>;
  title: string;
};

type GenomeWithMeta = {
  palette?: { bg_a: string; bg_b: string; text_on_light: string };
  format?: SlideFormat;
};

const POLL_MS = 6000;
// Watchdog: se la riga resta «producing» senza che NESSUNA slide avanzi per
// questo tempo, la produzione è morta lato server (funzione uccisa, job perso).
// Gli stati vanno chiusi comunque: le slide pendenti passano a errore con
// «Riprova», mai rotelline infinite finché non ricarichi la pagina.
const STALLO_MS = 3 * 60 * 1000;

export function useNb2Carousel(brandId: string | null, genome: unknown) {
  const { toast } = useToast();
  const [slides, setSlides] = useState<Nb2Slide[]>([]);
  const [producing, setProducing] = useState(false);
  const [regenerating, setRegenerating] = useState<number | null>(null);
  const [carouselId, setCarouselId] = useState<string | null>(null);
  const [format, setFormat] = useState<SlideFormat>('1:1');
  const bucketRef = useRef('carousel-images');
  const urlCache = useRef(new Map<string, string>());
  const watchedRow = useRef<string | null>(null);
  // Ultimo momento in cui una slide è avanzata (per il watchdog anti-stallo).
  const lastProgress = useRef(Date.now());
  const lastDoneCount = useRef(-1);
  const [stallo, setStallo] = useState(false);
  // Cambia per far ripartire l'ascolto della stessa riga (dopo «riprendi»).
  const [giro, setGiro] = useState(0);
  // Riga per cui ho già detto che mancano delle slide (un avviso solo).
  const avvisatoMancanti = useRef<string | null>(null);
  // Caroselli già ripresi da soli dopo uno stallo (una volta sola per riga).
  const ripresoDaSolo = useRef(new Set<string>());
  // L'ultima «riprendi», per il watchdog che la usa prima di essere definita.
  const riprendiRef = useRef<((rowId?: string, opzioni?: { automatica?: boolean }) => Promise<boolean>) | null>(null);

  const meta = genome as GenomeWithMeta | null;
  const colors = {
    bg_color: meta?.palette?.bg_a || '#f7f5f0',
    title_color: meta?.palette?.text_on_light || '#1a1a1a',
    body_color: meta?.palette?.text_on_light || '#1a1a1a',
  };

  /** Applica una riga produced_carousels allo stato locale (con signed URL). */
  const applyRow = useCallback(async (row: ProducedRow) => {
    bucketRef.current = row.storage_bucket || 'carousel-images';
    setFormat(row.format === '4:5' ? '4:5' : '1:1');

    const rows = (row.slides || []) as SlideRow[];
    const missing = rows
      .map((s) => s.path)
      .filter((p): p is string => !!p && !urlCache.current.has(p));
    if (missing.length > 0) {
      try {
        const urls = await signedUrls(bucketRef.current, missing, 3600);
        missing.forEach((p, i) => { if (urls[i]) urlCache.current.set(p, urls[i]); });
      } catch { /* le slide senza URL restano in caricamento, il prossimo giro riprova */ }
    }

    const viste: Nb2Slide[] = rows.map((s) => ({
      index: s.index,
      role: s.role,
      title: s.title,
      body: s.body || '',
      button: s.button || '',
      number: s.number || String(s.index + 1).padStart(2, '0'),
      illustration: s.illustration || '',
      path: s.path,
      imageUrl: s.path ? (urlCache.current.get(s.path) || null) : null,
      error: s.error ?? null,
      foto: s.foto && typeof s.foto.chiave === 'string' ? s.foto : null,
      fotoRecenti: Array.isArray(s.foto_recenti) ? s.foto_recenti.filter((x): x is string => typeof x === 'string') : [],
      disegno: s.disegno === 'layout' ? 'layout' : null,
      fotoAi: FOTO_AI.includes(s.foto_ai as FotoAi) ? (s.foto_ai as FotoAi) : null,
    }));
    // Riga chiusa: una slide senza immagine e senza errore non arriverà più
    // (caroselli «ready» con slide perse, fino al 09/11/2026). Niente
    // rotellina: «Riprova» su quella slide.
    const chiusa = row.status !== 'producing';
    const { slides: mostrate, quante: mancanti } = chiusa ? chiudiPendenti(viste) : { slides: viste, quante: 0 };
    setSlides(mostrate);
    if (mancanti > 0 && avvisatoMancanti.current !== row.id) {
      avvisatoMancanti.current = row.id;
      toast({
        title: mancanti === 1 ? 'Manca una slide' : `Mancano ${mancanti} slide`,
        description: 'Non sono arrivate in fondo. Aprile dalle miniature e premi «Riprova».',
        variant: 'destructive',
      });
    }

    // Avanzamento reale: ogni slide chiusa (bene o male) azzera il watchdog.
    const avanzate = rows.filter((s) => s.path || s.error).length;
    if (avanzate !== lastDoneCount.current) {
      lastDoneCount.current = avanzate;
      lastProgress.current = Date.now();
      setStallo(false);
    }

    if (row.status !== 'producing') {
      setProducing(false);
      if (row.status === 'partial') {
        toast({
          title: 'Alcune slide sono fallite',
          description: 'Premi «Crea le slide che mancano», oppure «Riprova» sulla singola slide.',
        });
      }
      if (row.status === 'failed') {
        toast({ title: 'Le slide non sono uscite', description: 'Premi «Crea le slide che mancano» per rifarle.', variant: 'destructive' });
      }
    }
  }, [toast]);

  /** Realtime + polling sulla riga in produzione. */
  useEffect(() => {
    if (!carouselId) return;
    if (watchedRow.current === carouselId) return;
    watchedRow.current = carouselId;
    lastProgress.current = Date.now();
    lastDoneCount.current = -1;
    setStallo(false);

    let cancelled = false;

    const fetchRow = async () => {
      const { data } = await (supabase as any)
        .from('produced_carousels')
        .select('id, status, slides, storage_bucket, format, copy, title')
        .eq('id', carouselId)
        .maybeSingle();
      if (data && !cancelled) await applyRow(data as ProducedRow);
      return (data as ProducedRow | null)?.status;
    };

    const channel = supabase
      .channel(`produced-${carouselId}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'produced_carousels',
        filter: `id=eq.${carouselId}`,
      }, (payload) => {
        if (!cancelled) void applyRow(payload.new as ProducedRow);
      })
      .subscribe();

    // Polling di sicurezza sempre attivo finche la riga non e terminale.
    const interval = setInterval(async () => {
      const status = await fetchRow();
      if (status && status !== 'producing') {
        clearInterval(interval);
        return;
      }
      // Watchdog: produzione ferma da troppo → chiudo gli stati sul client.
      if (status === 'producing' && Date.now() - lastProgress.current > STALLO_MS) {
        clearInterval(interval);
        // Prova di carico del 07/12/2026: con 3 post insieme il lavoro che
        // disegna si è fermato e i caroselli restavano a metà fino al clic su
        // «Crea le slide». La prima volta si riprende da soli: il server rifà
        // solo le slide che mancano. Se non riparte, l'errore di sempre.
        if (!ripresoDaSolo.current.has(carouselId)) {
          ripresoDaSolo.current.add(carouselId);
          const ripartito = await riprendiRef.current?.(carouselId, { automatica: true });
          if (ripartito || cancelled) return;
        }
        setProducing(false);
        setStallo(true);
        setSlides((prev) => prev.map((s) => (
          s.path || s.error ? s : { ...s, error: 'tempo scaduto: la generazione non è arrivata in fondo' }
        )));
        toast({
          title: 'La generazione si è fermata',
          description: 'Alcune slide non sono arrivate. Premi «Crea le slide che mancano».',
          variant: 'destructive',
        });
      }
    }, POLL_MS);

    void fetchRow();

    return () => {
      cancelled = true;
      clearInterval(interval);
      supabase.removeChannel(channel);
      if (watchedRow.current === carouselId) watchedRow.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carouselId, giro, applyRow]);

  /** Avvia la produzione in background di tutte le slide del carosello. */
  const produce = useCallback(async (carousel: CarouselData): Promise<string | null> => {
    if (!brandId) return null;
    setProducing(true);
    try {
      // Stesse regole del server (post singolo = copertina senza numeri).
      const inputs = slideDaCopy(carousel.slides);

      // Stato ottimistico: tutte le slide in "generazione".
      setSlides(inputs.map((inp) => ({ ...inp, path: null, imageUrl: null, error: null })));

      const { data, error } = await invocaFunzione('generate-carousel-slides', {
        body: {
          action: 'generate',
          brandId,
          slides: inputs,
          colors,
          copy: carousel,
          title: carousel.titolo_carosello,
        },
      });
      if (error || data?.error) {
        if (data?.error === 'template_not_locked') {
          throw new Error(data?.message || 'Template non ancora approvato');
        }
        throw new Error(data?.error || error?.message);
      }

      bucketRef.current = data.bucket || 'carousel-images';
      setFormat(data.format === '4:5' ? '4:5' : '1:1');
      setCarouselId(data.carouselId as string);
      return data.carouselId as string;
    } catch (e) {
      toast({ title: 'Le slide non sono partite', description: messaggioErrore(e), variant: 'destructive' });
      setSlides([]);
      setProducing(false);
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandId, toast, colors.bg_color, colors.title_color, colors.body_color]);

  /** Riapre un carosello prodotto in precedenza. */
  const reopen = useCallback(async (rowId: string): Promise<CarouselData | null> => {
    const { data } = await (supabase as any)
      .from('produced_carousels')
      .select('id, status, slides, storage_bucket, format, copy, title')
      .eq('id', rowId)
      .maybeSingle();
    if (!data) {
      toast({ title: 'Carosello non trovato', variant: 'destructive' });
      return null;
    }
    const row = data as ProducedRow;
    setProducing(row.status === 'producing');
    setCarouselId(row.id);
    await applyRow(row);
    const copy = row.copy as CarouselData;
    return copy && Array.isArray(copy.slides) ? copy : null;
  }, [applyRow, toast]);

  /** Rigenera una singola slide (dopo un edit del copy o un fallimento). */
  const regenerateSlide = useCallback(async (
    index: number,
    override?: { title?: string; body?: string }
  ): Promise<boolean> => {
    if (!brandId || !carouselId) return false;
    const current = slides.find((s) => s.index === index);
    if (!current) return false;
    setRegenerating(index);
    try {
      const input = {
        index,
        role: current.role,
        title: override?.title ?? current.title,
        body: override?.body ?? current.body,
        button: current.button || '',
        number: current.number,
        illustration: current.illustration,
      };
      const { data, error } = await invocaFunzione('generate-carousel-slides', {
        body: { action: 'regenerate', brandId, carouselId, slides: [input], colors },
      });
      if (error || data?.error) throw new Error(data?.error || error?.message);

      const url = await signedUrl(data.bucket, data.path, 3600);
      urlCache.current.set(data.path as string, url);
      setSlides((prev) => prev.map((s) =>
        s.index === index
          ? {
            ...s, title: input.title, body: input.body, path: data.path, imageUrl: url, error: null,
            // Slide rifatta: il server ridice com'è disegnata e com'è andata l'immagine di copertina.
            disegno: data.disegno === 'layout' ? 'layout' : s.disegno ?? null,
            fotoAi: FOTO_AI.includes(data.foto_ai as FotoAi) ? (data.foto_ai as FotoAi) : null,
          }
          : s
      ));
      return true;
    } catch (e) {
      toast({ title: 'La slide non si è rifatta', description: messaggioErrore(e), variant: 'destructive' });
      return false;
    } finally {
      setRegenerating(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandId, carouselId, slides, toast, colors.bg_color, colors.title_color, colors.body_color]);

  /**
   * Crea le slide che mancano a una riga (pagina chiusa a metà, produzione
   * fermata): le rifà il server, in background, solo quelle.
   */
  const riprendi = useCallback(async (rowId?: string, opzioni?: { automatica?: boolean }): Promise<boolean> => {
    const id = rowId || carouselId;
    if (!brandId || !id) return false;
    try {
      const { data, error } = await invocaFunzione('generate-carousel-slides', {
        body: { action: 'riprendi', brandId, carouselId: id },
      });
      if (error || data?.error) throw new Error(data?.error || error?.message);
      if (data?.pronte) {
        toast({ title: 'Le slide ci sono già tutte' });
      } else {
        toast({
          title: data?.giaInCorso
            ? 'Le slide si stanno già preparando'
            : opzioni?.automatica
              ? 'La preparazione si era fermata: riprendo le slide che mancano'
              : 'Preparo le slide che mancano',
          description: 'Puoi anche chiudere la pagina: le ritrovi in «Caroselli prodotti».',
        });
      }
      if (id === carouselId) {
        avvisatoMancanti.current = null;
        setProducing(!data?.pronte);
        setStallo(false);
        setGiro((g) => g + 1);
      }
      return true;
    } catch (e) {
      toast({ title: 'Le slide non sono partite', description: messaggioErrore(e), variant: 'destructive' });
      return false;
    }
  }, [brandId, carouselId, toast]);
  riprendiRef.current = riprendi;

  /** Segue una riga già lanciata dal server (post appena scritto), senza copiarne il testo. */
  const segui = useCallback(async (rowId: string) => {
    setProducing(true);
    setSlides([]);
    await reopen(rowId);
  }, [reopen]);

  return {
    slides, producing, regenerating, stallo,
    carouselId, format,
    produce, regenerateSlide, reopen, segui, riprendi, setSlides,
  };
}
