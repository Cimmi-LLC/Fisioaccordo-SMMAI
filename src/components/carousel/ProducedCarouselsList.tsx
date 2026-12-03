// Lista dei caroselli gia prodotti per il brand attivo: le PNG e il copy
// persistono in produced_carousels, da qui si riaprono per rivederli,
// rigenerare slide o programmarli anche a distanza di giorni.
// Dal 01/12/2026: un carosello nuovo compare subito (prop aggiorna o evento
// CAROSELLI_AGGIORNATI), la lista si rilegge da sola finché qualcosa è in
// produzione, e chi ha slide mancanti ha il tasto «Crea le slide».

import React, { useCallback, useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Images, Loader2, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { signedUrls } from '@/lib/storage';
import { useToast } from '@/hooks/use-toast';
import { messaggioErrore } from '@/lib/errors';
import { CAROSELLI_AGGIORNATI, daRiprendere } from '@/lib/carouselText';

import { invocaFunzione } from '@/lib/invocaFunzione';
type Row = {
  id: string;
  title: string;
  status: 'producing' | 'ready' | 'partial' | 'failed';
  ok_count: number;
  total: number;
  format: string;
  created_at: string;
  updated_at?: string;
  storage_bucket: string;
  slides: Array<{ path: string | null }>;
};

interface ProducedCarouselsListProps {
  brandId: string | null;
  /** Id del run attualmente aperto nell'anteprima (evidenziato). */
  activeId: string | null;
  onOpen: (rowId: string) => void;
  /** Cambia quando nasce un carosello nuovo: la lista si rilegge. */
  aggiorna?: number;
}

const STATUS_IT: Record<Row['status'], { label: string; color: string }> = {
  producing: { label: 'In produzione', color: '#b45309' },
  ready: { label: 'Pronto', color: '#047857' },
  partial: { label: 'Parziale', color: '#b45309' },
  failed: { label: 'Fallito', color: '#dc2626' },
};

const ProducedCarouselsList: React.FC<ProducedCarouselsListProps> = ({ brandId, activeId, onOpen, aggiorna = 0 }) => {
  const { toast } = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  // Giro di lettura: cresce con l'evento, col polling e con la prop aggiorna.
  const [lettura, setLettura] = useState(0);
  const [riprendendo, setRiprendendo] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  /** Elimina il carosello dalla lista e, se possibile, le sue PNG dallo storage. */
  const removeRow = async (r: Row) => {
    if (!window.confirm(`Eliminare «${r.title || 'Carosello'}»? Le slide non si potranno recuperare.`)) return;
    setDeletingId(r.id);
    try {
      const { error } = await (supabase as any).from('produced_carousels').delete().eq('id', r.id);
      if (error) {
        toast({ title: 'Non riesco a eliminarlo', description: messaggioErrore(error), variant: 'destructive' });
        return;
      }
      setRows((prev) => prev.filter((x) => x.id !== r.id));
      const paths = (r.slides || []).map((sl) => sl.path).filter((p): p is string => !!p);
      if (paths.length > 0) {
        // Pulizia best effort: se lo storage la rifiuta, la riga e gia sparita.
        try { await supabase.storage.from(r.storage_bucket || 'carousel-images').remove(paths); } catch { /* ignore */ }
      }
    } finally {
      setDeletingId(null);
    }
  };

  /** «Crea le slide»: il server rifà solo quelle che mancano, in background. */
  const riprendi = async (r: Row) => {
    if (!brandId) return;
    setRiprendendo(r.id);
    try {
      const { data, error } = await invocaFunzione('generate-carousel-slides', {
        body: { action: 'riprendi', brandId, carouselId: r.id },
      }, { nome: 'Carosello' });
      if (error || data?.error) throw new Error(data?.error || error?.message);
      toast({
        title: data?.pronte ? 'Le slide ci sono già tutte' : 'Preparo le slide che mancano',
        description: data?.pronte ? undefined : 'Puoi anche chiudere la pagina: le ritrovi qui.',
      });
      setLettura((n) => n + 1);
    } catch (e) {
      toast({ title: 'Le slide non sono partite', description: messaggioErrore(e), variant: 'destructive' });
    } finally {
      setRiprendendo(null);
    }
  };

  const rileggi = useCallback(() => setLettura((n) => n + 1), []);
  useEffect(() => {
    window.addEventListener(CAROSELLI_AGGIORNATI, rileggi);
    return () => window.removeEventListener(CAROSELLI_AGGIORNATI, rileggi);
  }, [rileggi]);

  // Finché qualcosa è in produzione la lista si rilegge ogni 10 secondi.
  const inProduzione = rows.some((r) => r.status === 'producing');
  useEffect(() => {
    if (!inProduzione) return;
    const t = setInterval(rileggi, 10_000);
    return () => clearInterval(t);
  }, [inProduzione, rileggi]);

  useEffect(() => {
    if (!brandId) { setRows([]); return; }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const { data } = await (supabase as any)
          .from('produced_carousels')
          .select('id, title, status, ok_count, total, format, created_at, updated_at, storage_bucket, slides')
          .eq('brand_id', brandId)
          .order('created_at', { ascending: false })
          .limit(12);
        if (cancelled || !data) return;
        const list = data as Row[];
        setRows(list);

        // Thumbnail: la prima slide disponibile di ogni run, firmate in UNA
        // sola chiamata. Firmarle in sequenza significava una richiesta per
        // carosello, che rallentava visibilmente l'apertura della pagina.
        const wanted = list
          .map((r) => ({ id: r.id, path: (r.slides || []).find((s) => s.path)?.path }))
          .filter((x): x is { id: string; path: string } => !!x.path);
        if (wanted.length === 0) return;
        const bucket = list[0].storage_bucket || 'carousel-images';
        try {
          const urls = await signedUrls(bucket, wanted.map((w) => w.path), 3600);
          if (cancelled) return;
          const next: Record<string, string> = {};
          wanted.forEach((w, i) => { if (urls[i]) next[w.id] = urls[i]; });
          setThumbs((t) => ({ ...t, ...next }));
        } catch { /* thumbnail assenti, restano i placeholder */ }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // activeId serve solo a evidenziare la card aperta: includerlo qui
    // rifarebbe query e firme a ogni click sulla lista.
  }, [brandId, aggiorna, lettura]);

  if (!brandId || (rows.length === 0 && !loading)) return null;

  return (
    <Card className="panel-card mt-6">
      <CardContent style={{ padding: 24 }}>
        <div className="flex items-center gap-2 mb-4">
          <Images className="h-4 w-4" style={{ color: 'var(--viola)' }} />
          <span className="text-[11px] font-bold uppercase" style={{ color: 'var(--ink3)', letterSpacing: '0.6px' }}>
            Caroselli prodotti
          </span>
          {loading && <Loader2 className="h-3 w-3 animate-spin" style={{ color: 'var(--ink3)' }} aria-label="Carico i caroselli" />}
        </div>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {rows.map((r) => {
            const st = STATUS_IT[r.status];
            const isActive = r.id === activeId;
            return (
              <div key={r.id} className="relative flex-shrink-0 group">
              <button
                type="button"
                aria-label={`Apri «${r.title || 'Carosello'}»`}
                onClick={() => onOpen(r.id)}
                className="flex-shrink-0 text-left rounded-xl overflow-hidden"
                style={{
                  width: 132,
                  border: isActive ? '2px solid var(--rosa)' : '1px solid var(--line)',
                  backgroundColor: 'var(--bg)', cursor: 'pointer', padding: 0,
                }}
              >
                <div style={{ width: '100%', aspectRatio: r.format === '4:5' ? '4 / 5' : '1', backgroundColor: 'var(--surface)' }}>
                  {thumbs[r.id]
                    ? <img src={thumbs[r.id]} alt={r.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : <div className="w-full h-full flex items-center justify-center">
                        <Images className="h-5 w-5" style={{ color: 'var(--line)' }} />
                      </div>}
                </div>
                <div style={{ padding: '8px 10px' }}>
                  <div
                    className="text-[11px] font-bold truncate"
                    style={{ color: 'var(--ink)' }}
                    title={r.title}
                  >
                    {r.title || 'Carosello'}
                  </div>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-[9px] font-bold" style={{ color: st.color }}>{st.label}</span>
                    <span className="text-[9px]" style={{ color: 'var(--ink3)' }}>{r.ok_count}/{r.total}</span>
                  </div>
                </div>
              </button>
              {daRiprendere(r) && (
                <button
                  type="button"
                  onClick={() => riprendi(r)}
                  disabled={riprendendo === r.id}
                  className="w-full mt-1.5 text-white text-[10px] font-black uppercase py-1.5 rounded-lg"
                  style={{ backgroundColor: 'var(--rosa)', border: 'none', cursor: 'pointer', letterSpacing: '0.4px' }}
                >
                  {riprendendo === r.id ? 'Un attimo…' : 'Crea le slide'}
                </button>
              )}
              <button
                type="button"
                title="Elimina carosello"
                aria-label={`Elimina «${r.title || 'Carosello'}»`}
                onClick={() => removeRow(r)}
                disabled={deletingId === r.id}
                className="absolute top-1.5 right-1.5 rounded-full p-1.5 opacity-80 group-hover:opacity-100 transition-opacity"
                style={{ backgroundColor: 'rgba(255,255,255,0.92)', border: '1px solid var(--line)', cursor: 'pointer', color: '#dc2626' }}
              >
                {deletingId === r.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
              </button>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
};

export default ProducedCarouselsList;
