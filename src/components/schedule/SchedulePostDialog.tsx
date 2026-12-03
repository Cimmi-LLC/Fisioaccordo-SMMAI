import React, { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { Loader2, CalendarClock, Instagram, Music2 } from 'lucide-react';
import PublishSocialDialog from '@/components/social/PublishSocialDialog';
import { useSchedulePost } from '@/hooks/useSchedulePost';
import { MetaService } from '@/services/metaService';
import { markPublished } from '@/services/archiveService';
import { useToast } from '@/hooks/use-toast';
import { it } from 'date-fns/locale';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { useControlloSemaforo } from '@/components/semaforo/Semaforo';
import { semaforoDelBrand } from '@/lib/semaforoBrand';
import { messaggioErrore } from '@/lib/errors';
import type { RigaSemaforo } from '@/lib/brand/semaforo';

interface SchedulePostDialogProps {
  open: boolean;
  onClose: () => void;
  /** Caption already composed (caption + maybe hashtag separator). */
  content: string;
  /** Hashtags as a single line (es. "#fisio #salute"). Optional. */
  hashtags?: string;
  /**
   * Async preparer that uploads slide images to Storage and resolves to
   * `{ bucket, paths }`. The cron mints signed URLs at publish time from
   * these paths — we never persist public URLs in DB.
   */
  prepareImages: () => Promise<{ bucket: string; paths: string[] }>;
  onScheduled?: () => void;
  /**
   * Il semaforo del contenuto che si pubblica (testo delle immagini e
   * caption), calcolato al clic. Senza, si controlla la caption col Brand Kit.
   */
  righeSemaforo?: () => RigaSemaforo[];
}

const SchedulePostDialog: React.FC<SchedulePostDialogProps> = ({
  open,
  onClose,
  content,
  hashtags,
  prepareImages,
  onScheduled,
  righeSemaforo,
}) => {
  // Revisione v4: il semaforo prima di Pubblica e Programma, sul testo di
  // adesso (anche dopo le modifiche a mano).
  const { activeBrand } = useActiveBrand();
  const { controlla, dialogo } = useControlloSemaforo();
  const righe = () => (righeSemaforo ? righeSemaforo() : semaforoDelBrand([content, hashtags].filter(Boolean).join('\n\n'), activeBrand, { senzaRichiesta: true }));
  const { schedulePost, scheduling, connections, loadConnections, loadingConnections } =
    useSchedulePost();

  const [date, setDate] = useState<Date | undefined>(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() + 60);
    d.setSeconds(0, 0);
    return d;
  });
  const [time, setTime] = useState<string>(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() + 60);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [connectionId, setConnectionId] = useState<string>('');
  const [preparing, setPreparing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const { toast } = useToast();
  const [connectingMeta, setConnectingMeta] = useState(false);
  const [tiktokOpen, setTiktokOpen] = useState(false);

  useEffect(() => {
    if (open) loadConnections();
  }, [open, loadConnections]);

  useEffect(() => {
    if (connections && connections.length > 0 && !connectionId) {
      setConnectionId(connections[0].id);
    }
  }, [connections, connectionId]);

  // Listen for the OAuth popup → reload connections when user finishes
  useEffect(() => {
    if (!open) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'meta-auth-success' || event.data?.type === 'meta-auth-error') {
        setConnectingMeta(false);
        loadConnections();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open, loadConnections]);

  const handleConnectInstagram = () => {
    setConnectingMeta(true);
    try {
      MetaService.initiateAuth();
    } catch (err) {
      console.error('Meta auth error:', err);
      setConnectingMeta(false);
    }
  };

  const scheduledDate = useMemo<Date | null>(() => {
    if (!date) return null;
    const [hh, mm] = time.split(':').map(Number);
    const d = new Date(date);
    d.setHours(hh || 0, mm || 0, 0, 0);
    return d;
  }, [date, time]);

  const isInPast = scheduledDate ? scheduledDate.getTime() <= Date.now() + 60 * 1000 : true;
  const noConnections = connections !== null && connections.length === 0;
  const canSubmit =
    !!scheduledDate && !isInPast && !!connectionId && !scheduling && !preparing && !noConnections;

  /**
   * Pubblicazione immediata su Instagram, senza passare dallo scheduler.
   * Le immagini vengono preparate come per la programmazione e passate come
   * path: meta-publish minta le signed URL subito prima della chiamata Meta.
   */
  const handlePublishNow = async () => {
    if (!connectionId) return;
    setPublishing(true);
    try {
      const { bucket, paths } = await prepareImages();
      if (!paths || paths.length === 0) {
        throw new Error('Nessuna immagine disponibile per il post');
      }
      const caption = [content, hashtags].filter(Boolean).join('\n\n');
      const res = await MetaService.publishToInstagram(
        connectionId,
        caption,
        paths[0],
        paths.length > 1 ? paths : undefined,
        { bucket, isPath: true },
      );
      if (!res.success) throw new Error(res.error || 'Pubblicazione non riuscita.');

      toast({ title: 'Pubblicato su Instagram' });
      try {
        await markPublished({
          title: content.slice(0, 80),
          contentText: content,
          kind: paths.length > 1 ? 'carosello' : 'post',
          platform: 'instagram',
          images: paths,
        });
      } catch (e) {
        console.warn('Archivio non aggiornato:', e);
      }
      onScheduled?.();
      onClose();
    } catch (err) {
      toast({
        title: 'Il post non è stato pubblicato',
        description: messaggioErrore(err, 'Instagram non ha accettato il post. Riprova tra poco.'),
        variant: 'destructive',
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleSubmit = async () => {
    if (!scheduledDate || !connectionId) return;
    setPreparing(true);
    try {
      const { bucket, paths } = await prepareImages();
      if (!paths || paths.length === 0) {
        throw new Error('Nessuna immagine disponibile per il post');
      }
      const ok = await schedulePost({
        content,
        hashtags,
        imagePaths: paths,
        imageBucket: bucket,
        connectionId,
        scheduledFor: scheduledDate,
      });
      if (ok) {
        onScheduled?.();
        onClose();
      }
    } catch (err) {
      console.error('Schedule prepare error:', err);
      toast({
        title: 'Il post non è stato programmato',
        description: messaggioErrore(err, 'Non sono riuscito a preparare le immagini. Riprova tra poco.'),
        variant: 'destructive',
      });
    } finally {
      setPreparing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5" style={{ color: 'var(--rosa)' }} />
            Programma post
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Account selector */}
          <div>
            <label className="text-[11px] font-bold uppercase block mb-2" style={{ color: 'var(--ink3)', letterSpacing: '0.5px' }}>
              Account Instagram
            </label>
            {loadingConnections || connections === null ? (
              <div className="flex items-center gap-2 text-[12px]" style={{ color: 'var(--ink3)' }}>
                <Loader2 className="h-3 w-3 animate-spin" /> Caricamento...
              </div>
            ) : noConnections ? (
              <div
                className="p-4 rounded-lg space-y-3"
                style={{ backgroundColor: 'var(--rosa-dim)', border: '1px solid rgba(230,0,126,0.2)' }}
              >
                <div className="text-[12px] font-semibold" style={{ color: 'var(--ink)' }}>
                  Nessun account Instagram collegato
                </div>
                <div className="text-[11px]" style={{ color: 'var(--ink3)' }}>
                  Per programmare il post serve collegare un account Instagram Business o Creator.
                </div>
                <Button
                  onClick={handleConnectInstagram}
                  disabled={connectingMeta}
                  className="w-full text-white font-bold"
                  style={{ backgroundColor: 'var(--rosa)' }}
                >
                  {connectingMeta ? (
                    <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Apertura finestra...</>
                  ) : (
                    <><Instagram className="h-4 w-4 mr-2" /> Collega Instagram</>
                  )}
                </Button>
              </div>
            ) : (
              <div className="space-y-1.5">
                {connections!.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setConnectionId(c.id)}
                    className="w-full flex items-center gap-2 p-2.5 rounded-lg text-left transition-all"
                    style={{
                      backgroundColor: connectionId === c.id ? 'var(--rosa-dim)' : 'var(--bg)',
                      border: connectionId === c.id ? '1px solid var(--rosa)' : '1px solid var(--line)',
                      cursor: 'pointer',
                    }}
                  >
                    <Instagram className="h-4 w-4" style={{ color: connectionId === c.id ? 'var(--rosa)' : 'var(--ink3)' }} />
                    <span className="text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>
                      @{c.instagram_username || c.page_name || 'account'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Calendar */}
          <div>
            <label className="text-[11px] font-bold uppercase block mb-2" style={{ color: 'var(--ink3)', letterSpacing: '0.5px' }}>
              Giorno
            </label>
            <div className="rounded-lg" style={{ border: '1px solid var(--line)', backgroundColor: 'var(--bg)' }}>
              <Calendar
                mode="single"
                selected={date}
                onSelect={setDate}
                disabled={(d) => {
                  const today = new Date();
                  today.setHours(0, 0, 0, 0);
                  return d < today;
                }}
                locale={it}
                className="p-2"
              />
            </div>
          </div>

          {/* Time */}
          <div>
            <label className="text-[11px] font-bold uppercase block mb-2" style={{ color: 'var(--ink3)', letterSpacing: '0.5px' }}>
              Ora
            </label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full text-[14px] font-semibold"
              style={{
                backgroundColor: 'var(--bg)',
                border: '1px solid var(--line)',
                borderRadius: 8,
                padding: '10px 12px',
                color: 'var(--ink)',
                outline: 'none',
              }}
            />
          </div>

          {/* Summary */}
          {scheduledDate && (
            <div
              className="p-3 rounded-lg text-[12px]"
              style={{
                backgroundColor: isInPast ? 'rgba(239,68,68,0.08)' : 'var(--viola-dim)',
                border: isInPast ? '1px solid rgba(239,68,68,0.3)' : '1px solid rgba(85,70,151,0.2)',
                color: 'var(--ink)',
              }}
            >
              {isInPast ? (
                <span style={{ color: '#ef4444' }}>
                  ⚠ Devi scegliere un orario almeno 1 minuto nel futuro.
                </span>
              ) : (
                <>
                  📅 Pubblicazione:{' '}
                  <strong>{scheduledDate.toLocaleString('it-IT', { dateStyle: 'full', timeStyle: 'short' })}</strong>
                </>
              )}
            </div>
          )}

          {/* Pubblicazione immediata, senza scheduler */}
          <Button
            onClick={() => controlla('pubblicare', righe, () => { void handlePublishNow(); })}
            disabled={!connectionId || publishing || scheduling || preparing || noConnections}
            className="w-full text-white font-bold"
            style={{ backgroundColor: 'var(--rosa)' }}
          >
            {publishing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin mr-2" /> Pubblico ora...
              </>
            ) : (
              <>
                <Instagram className="h-4 w-4 mr-2" /> Pubblica ora
              </>
            )}
          </Button>

          {/* Lo stesso carosello come post di foto su TikTok */}
          <Button
            variant="outline"
            onClick={() => controlla('pubblicare', righe, () => setTiktokOpen(true))}
            disabled={publishing || scheduling || preparing}
            className="w-full font-bold"
          >
            <Music2 className="h-4 w-4 mr-2" /> Pubblica anche su TikTok
          </Button>

          {/* Buttons */}
          <div className="flex gap-2 pt-2">
            <Button variant="outline" onClick={onClose} disabled={scheduling || preparing || publishing} className="flex-1">
              Annulla
            </Button>
            <Button
              onClick={() => controlla('programmare', righe, () => { void handleSubmit(); })}
              disabled={!canSubmit}
              className="flex-1 text-white font-bold"
              style={{ backgroundColor: 'var(--rosa)' }}
            >
              {preparing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" /> Preparo i media...
                </>
              ) : scheduling ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" /> Programmo...
                </>
              ) : (
                'Programma'
              )}
            </Button>
          </div>
        </div>
        {dialogo}
      </DialogContent>
      <PublishSocialDialog
        open={tiktokOpen}
        onClose={() => setTiktokOpen(false)}
        mode="photos"
        defaultCaption={[content, hashtags].filter(Boolean).join('\n\n')}
        prepareImages={prepareImages}
      />
    </Dialog>
  );
};

export default SchedulePostDialog;
