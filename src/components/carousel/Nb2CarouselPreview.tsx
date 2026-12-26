// Preview di produzione NB2 (Fase 2 Template Genesis).
// Le slide sono PNG generate dal modello con la reference del template
// approvato: qui si naviga, si edita il copy (con rigenerazione della
// singola slide), si scarica e si programma la pubblicazione.
//
// Revisione v4 e v5 (02/12/2026): il semaforo unico sotto il contenuto,
// calcolato sul testo di adesso (slide e caption, anche dopo le modifiche a
// mano), e lo stesso controllo davanti a Copia, Scarica e Programma.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import MinimalProgressBar from '@/components/carousel/MinimalProgressBar';
import { captionConHashtag } from '@/lib/caption';
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, Download, CalendarClock, Copy, AlertTriangle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { supabase } from '@/integrations/supabase/client';
import SchedulePostDialog from '@/components/schedule/SchedulePostDialog';
import { compositeLogo } from '@/lib/brand/composite.ts';
import { slotsForRole } from '@/lib/brand/skeleton.ts';
import { canvasForFormat, type TemplateGenome, type SlideFormat } from '@/lib/brand/genome.ts';
import type { Nb2Slide } from '@/hooks/useNb2Carousel';
import type { CarouselData } from '@/types/carousel';
import { SemaforoPannello, useControlloSemaforo } from '@/components/semaforo/Semaforo';
import { semaforoDelBrand } from '@/lib/semaforoBrand';
import { vociFoto, type ContenutoPrecedente, type Voce } from '@/lib/brand/semaforo';
import { riportaModifica } from '@/lib/carouselText';
import { conMinacce } from '@/lib/brand/postCaroselli';
import { brandSanitario } from '@/lib/semaforoBrand';
import { scaricaInFila } from '@/lib/scaricaSlide';
import { messaggioErrore } from '@/lib/errors';
import { tempoSlide } from '@/lib/tempiAttesa';
import { genomaDelPilota, isLayoutId } from '@/lib/brand/layouts';
import { conImmagineAi, notaRigaFoto, vociCopertinaSenzaImmagine, vociVoltiGenerati, voltiNelleSlide } from '@/lib/fotoCarosello';

type Modifica = { title?: string; body?: string };

/** Le parti del testo che il semaforo legge, nell'ordine: titolo e testo di ogni slide, poi la caption. */
export function partiDelCarosello(slides: Pick<Nb2Slide, 'index' | 'title' | 'body'>[], caption: string, modifiche: Record<number, Modifica> = {}): { chiave: string; testo: string }[] {
  const parti: { chiave: string; testo: string }[] = [];
  for (const s of slides) {
    const m = modifiche[s.index] || {};
    const titolo = (m.title ?? s.title ?? '').trim();
    const testo = (m.body ?? s.body ?? '').trim();
    if (titolo) parti.push({ chiave: `t${s.index}`, testo: titolo });
    if (testo) parti.push({ chiave: `b${s.index}`, testo });
  }
  if (caption.trim()) parti.push({ chiave: 'caption', testo: caption });
  return parti;
}

/** Le voci della riga Foto: copertina (tema, misura, già usata) e chiusura (tema, misura). */
export function vociFotoCarosello(slides: Pick<Nb2Slide, 'role' | 'foto' | 'fotoRecenti'>[], tema: string): Voce[] {
  const voci: Voce[] = [];
  for (const s of slides) {
    if (!s.foto || (s.role !== 'cover' && s.role !== 'cta')) continue;
    const f = { id: s.foto.chiave, tags: s.foto.tags, larghezza: s.foto.larghezza, altezza: s.foto.altezza };
    voci.push(...vociFoto(f, { tema, ultimeFotoCover: s.fotoRecenti, copertina: s.role === 'cover' }).map((v) => ({
      ...v, perche: `${s.role === 'cover' ? 'Copertina' : 'Chiusura'}: ${v.perche}`,
    })));
  }
  return voci;
}

interface Nb2CarouselPreviewProps {
  carousel: CarouselData;
  format: SlideFormat;
  slides: Nb2Slide[];
  producing: boolean;
  regenerating: number | null;
  onRegenerate: (index: number, override?: { title?: string; body?: string }) => Promise<boolean>;
  /** La richiesta scritta dallo studio: le sue date e i suoi numeri non sono «inventati». */
  tema?: string;
  /** Gli ultimi contenuti del brand, per la riga «Già detto». */
  ultimi?: ContenutoPrecedente[];
  /** La caption cambiata a mano (la pagina la tiene quando si cambia variante). */
  onCambiaCaption?: (caption: string) => void;
}

const Nb2CarouselPreview: React.FC<Nb2CarouselPreviewProps> = ({
  carousel, format, slides, producing, regenerating, onRegenerate, tema, ultimi, onCambiaCaption,
}) => {
  const { toast } = useToast();
  const { activeBrand } = useActiveBrand();
  const { controlla, dialogo } = useControlloSemaforo();
  const [active, setActive] = useState(0);
  // Testo cambiato a mano e non ancora rigenerato, per slide (prima una
  // modifica restava a vista anche passando alla slide dopo).
  const [modifiche, setModifiche] = useState<Record<number, Modifica>>({});
  const [scheduleOpen, setScheduleOpen] = useState(false);

  const genome = (activeBrand as { genome?: TemplateGenome } | null)?.genome ?? null;
  const current = slides[active];
  const modificaAttiva = current ? modifiche[current.index] || {} : {};

  // Caption + hashtag senza doppioni: se la caption generata contiene già un
  // blocco di hashtag, viene tolto prima di appendere hashtag_suggeriti. Si
  // può cambiare a mano (revisione v4: correggere prima di pubblicare).
  const captionIniziale = useMemo(
    () => captionConHashtag(carousel.caption_instagram, carousel.hashtag_suggeriti),
    [carousel],
  );
  const [caption, setCaptionLocale] = useState(captionIniziale);
  const setCaption = useCallback((t: string) => {
    setCaptionLocale(t);
    onCambiaCaption?.(t);
  }, [onCambiaCaption]);

  const cambiaSlide = useCallback((index: number, campo: keyof Modifica, valore: string) => {
    setModifiche((m) => ({ ...m, [index]: { ...(m[index] || {}), [campo]: valore } }));
  }, []);

  // Semaforo: sul testo di adesso (con le modifiche non ancora rigenerate) per
  // il pannello; sul testo che c'è davvero sulle immagini per Scarica e
  // Programma, perché è quello che si pubblica.
  const temaFoto = tema || carousel.titolo_carosello || '';
  const copertina = slides.find((s) => s.role === 'cover') || slides[0];

  // Revisione v7 (08/12/2026), riga Foto: le slide le disegna lo strumento coi
  // layout. Dal 24/12/2026 la copertina ha sempre un'immagine: la foto dello
  // studio oppure una creata dal modello, e lì si cercano i volti (una persona
  // creata dall'AI diventa una voce gialla, come nelle storie). `generate`
  // riconosce i caroselli di prima del brand del pilota, disegnati per intero
  // dal modello: le slide nuove portano il segno `disegno`.
  const generate = genomaDelPilota(genome) && !isLayoutId((genome as { layout?: unknown } | null)?.layout);
  const [volti, setVolti] = useState<Record<number, boolean>>({});
  const conAi = slides.filter((s) => s.imageUrl && conImmagineAi(s, generate));
  const daGuardare = conAi.map((s) => `${s.index}:${s.path || s.imageUrl}`).join('|');
  useEffect(() => {
    if (!daGuardare) { setVolti({}); return; }
    let fermo = false;
    const carica = (url: string) => new Promise<HTMLImageElement | null>((res) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = url;
    });
    void voltiNelleSlide(conAi, carica).then((v) => { if (!fermo) setVolti(v); });
    return () => { fermo = true; };
    // slides cambia a ogni giro di polling: si riguarda solo se cambiano le immagini.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daGuardare]);
  const notaFoto = notaRigaFoto(slides, generate);
  const extra = useMemo(() => ({
    richiesta: tema,
    ultimi: ultimi && ultimi.length ? ultimi : undefined,
    nuovo: ultimi && ultimi.length
      ? { titolo: carousel.titolo_carosello, gancio: (modifiche[copertina?.index ?? 0]?.title ?? copertina?.title) || null, cta: carousel.cta_finale || null, tesi: carousel.brief?.contrarian_take || null, tema: tema || null, formato: 'post' as const }
      : undefined,
    foto: [...vociFotoCarosello(slides, temaFoto), ...vociCopertinaSenzaImmagine(slides), ...vociVoltiGenerati(slides, volti, generate)],
  }), [tema, ultimi, carousel.titolo_carosello, carousel.cta_finale, modifiche, copertina, slides, temaFoto, volti, generate]);
  const parti = useMemo(() => partiDelCarosello(slides, caption, modifiche), [slides, caption, modifiche]);
  const testoAttuale = useMemo(() => parti.map((p) => p.testo).join('\n\n'), [parti]);
  // Le minacce per far prenotare sono una regola del modulo Post
  // (postCaroselli), aggiunta alla riga «Promesse e promozioni».
  const sanitario = brandSanitario(activeBrand);
  const righe = useMemo(
    () => conMinacce(semaforoDelBrand(testoAttuale, activeBrand, extra), testoAttuale, sanitario),
    [testoAttuale, activeBrand, extra, sanitario],
  );
  const righeImmagini = useCallback(() => {
    const t = partiDelCarosello(slides, caption).map((p) => p.testo).join('\n\n');
    return conMinacce(semaforoDelBrand(t, activeBrand, extra), t, sanitario);
  }, [slides, caption, activeBrand, extra, sanitario]);
  const inSospeso = Object.entries(modifiche).filter(([i, m]) => {
    const s = slides.find((x) => x.index === Number(i));
    return s && ((m.title !== undefined && m.title !== s.title) || (m.body !== undefined && m.body !== s.body));
  }).length;

  /** Correzione dal semaforo: torna nella slide o nella caption da cui viene la frase. */
  const correggi = useCallback((nuovo: string) => {
    const nuove = riportaModifica(parti.map((p) => p.testo), nuovo);
    if (!nuove) {
      toast({ title: 'Correggila a mano', description: 'La frase è divisa fra due parti del carosello: cambiala nel testo della slide o nella caption.' });
      return;
    }
    nuove.forEach((t, i) => {
      if (t === parti[i].testo) return;
      const k = parti[i].chiave;
      if (k === 'caption') setCaption(t);
      else cambiaSlide(Number(k.slice(1)), k[0] === 't' ? 'title' : 'body', t);
    });
  }, [parti, setCaption, cambiaSlide, toast]);

  const copyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      toast({ title: 'Caption copiata' });
    } catch {
      toast({ title: 'Caption non copiata', description: 'Il browser non ha permesso la copia: selezionala e copiala a mano.', variant: 'destructive' });
    }
  };

  /**
   * Scarica le slide pronte una alla volta, con una piccola pausa (più clic
   * di fila e il browser blocca gli scarichi dopo il primo), con l'estensione
   * del tipo vero del file.
   */
  const scaricaTutte = async () => {
    const pronte = slides.filter((s) => !!s.imageUrl);
    const { fallite } = await scaricaInFila(pronte.map((s) => s.imageUrl as string), (i, est) => `slide-${pronte[i].index + 1}.${est}`);
    if (fallite) toast({ title: fallite === pronte.length ? 'Slide non scaricate' : `${pronte.length - fallite} slide su ${pronte.length} scaricate`, description: 'Riprova tra poco.', variant: 'destructive' });
  };

  /** Compone il logo reale su ogni slide e la carica: ritorna {bucket, paths}. */
  const prepareImagesForSchedule = async (): Promise<{ bucket: string; paths: string[] }> => {
    const logoUrl = activeBrand?.logo_url || '';
    const paths: string[] = [];
    let bucket = 'carousel-images';

    for (const s of slides) {
      if (!s.imageUrl) continue;
      let dataUrl: string;
      // Slide disegnate dallo strumento (segno `disegno`, o template a
      // layout): il logo c'è già. Si sovrappone solo alle slide di prima,
      // disegnate per intero dal modello, che lasciavano il posto vuoto.
      if (logoUrl && genome && !genome.layout && s.disegno !== 'layout') {
        const slots = slotsForRole(genome, s.role);
        const blob = await compositeLogo(s.imageUrl, logoUrl, slots.logo, canvasForFormat(format));
        dataUrl = await new Promise<string>((resolve) => {
          const r = new FileReader();
          r.onloadend = () => resolve(String(r.result));
          r.readAsDataURL(blob);
        });
      } else {
        // Senza logo: ricarica la slide cosi com'e (save-slide-image accetta URL).
        const { data, error } = await supabase.functions.invoke('save-slide-image', {
          body: { imageUrl: s.imageUrl, slideIndex: s.index },
        });
        if (error || data?.error || !data?.path) throw new Error(messaggioErrore(data?.error, 'Una slide non si è caricata: riprova tra poco.'));
        paths.push(data.path);
        if (data.bucket) bucket = data.bucket;
        continue;
      }
      const { data, error } = await supabase.functions.invoke('save-slide-image', {
        body: { dataUrl, slideIndex: s.index },
      });
      if (error || data?.error || !data?.path) throw new Error(messaggioErrore(data?.error, 'Una slide non si è caricata: riprova tra poco.'));
      paths.push(data.path);
      if (data.bucket) bucket = data.bucket;
    }
    if (paths.length === 0) throw new Error('Nessuna slide è ancora pronta: aspetta che finiscano e riprova.');
    return { bucket, paths };
  };

  if (slides.length === 0 && !producing) return null;

  // Avanzamento reale: slide arrivate (bene o male) su totale.
  const pronte = slides.filter((s) => s.imageUrl).length;
  const chiuse = slides.filter((s) => s.imageUrl || s.error).length;
  const fallite = slides.filter((s) => !s.imageUrl && s.error).length;

  return (
    <Card className="panel-card">
      <CardContent style={{ padding: 24 }}>
        {/* Avanzamento reale della produzione */}
        {producing && (
          <div className="mb-4 space-y-1.5">
            <MinimalProgressBar current={chiuse} total={slides.length || 1} label="Genero le slide" />
            <p className="text-[11px]" style={{ color: 'var(--ink3)' }}>
              {/* Revisione v7: coi layout le slide arrivano in pochi secondi (era «Circa 20-40 secondi a slide» per tutti).
                  Revisione 16 (note v9): un Kit senza layout scelto usa lo stesso i layout (li disegna il server): la
                  stima «a slide» vale solo dove le immagini si generano davvero, cioè per il brand pilota. */}
              {tempoSlide(slides.length || 1, !generate).replace(/^c/, 'C')}. Puoi restare qui: si aggiornano da sole, non ricaricare la pagina.
            </p>
          </div>
        )}
        {!producing && fallite > 0 && (
          <div className="mb-4 flex items-start gap-2 rounded-xl p-3 text-[12px]" style={{ backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', color: 'var(--ink)' }}>
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" style={{ color: '#ef4444' }} />
            <span>
              {fallite === 1 ? '1 slide non è stata generata' : `${fallite} slide non sono state generate`} ({pronte}/{slides.length} pronte).
              Aprile dalle miniature qui sotto e premi «Riprova» su ognuna.
            </span>
          </div>
        )}
        {/* Slide viewer */}
        <div style={{ position: 'relative' }}>
          <div
            className="rounded-2xl overflow-hidden mx-auto"
            style={{
              maxWidth: format === '4:5' ? 400 : 440,
              aspectRatio: format === '4:5' ? '4 / 5' : '1',
              backgroundColor: 'var(--bg)', border: '1px solid var(--line)',
            }}
          >
            {current?.imageUrl ? (
              <img src={current.imageUrl} alt={`Slide ${active + 1}: ${current.title}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3">
                <Loader2 className="h-8 w-8 animate-spin" style={{ color: 'var(--viola)' }} />
                <span className="text-[12px]" style={{ color: 'var(--ink3)' }}>
                  {current?.error ? 'Questa slide non è uscita' : 'Preparo la slide…'}
                </span>
                {current?.error && (
                  <button
                    onClick={() => onRegenerate(current.index)}
                    className="text-[12px] font-bold px-4 py-2 rounded-xl text-white"
                    style={{ backgroundColor: 'var(--viola)', border: 'none', cursor: 'pointer' }}
                  >
                    Riprova
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Nav */}
          {slides.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Slide precedente"
                onClick={() => setActive((a) => Math.max(0, a - 1))}
                disabled={active === 0}
                style={{
                  position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)',
                  width: 36, height: 36, borderRadius: '50%', border: '1px solid var(--line)',
                  backgroundColor: 'var(--surface)', cursor: 'pointer', opacity: active === 0 ? 0.4 : 1,
                }}
              ><ChevronLeft className="h-4 w-4 mx-auto" /></button>
              <button
                type="button"
                aria-label="Slide successiva"
                onClick={() => setActive((a) => Math.min(slides.length - 1, a + 1))}
                disabled={active === slides.length - 1}
                style={{
                  position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)',
                  width: 36, height: 36, borderRadius: '50%', border: '1px solid var(--line)',
                  backgroundColor: 'var(--surface)', cursor: 'pointer', opacity: active === slides.length - 1 ? 0.4 : 1,
                }}
              ><ChevronRight className="h-4 w-4 mx-auto" /></button>
            </>
          )}
        </div>

        {/* Thumbnails */}
        <div className="flex gap-2 justify-center mt-4 overflow-x-auto pb-1">
          {slides.map((s) => (
            <button
              key={s.index}
              type="button"
              aria-label={`Vai alla slide ${s.index + 1}${s.error ? ' (non uscita)' : ''}`}
              aria-current={s.index === active ? 'true' : undefined}
              onClick={() => setActive(s.index)}
              style={{
                width: 48, height: 48, borderRadius: 8, overflow: 'hidden', flexShrink: 0,
                border: s.index === active ? '2px solid var(--rosa)' : '1px solid var(--line)',
                backgroundColor: 'var(--bg)', cursor: 'pointer', padding: 0,
              }}
            >
              {s.imageUrl
                ? <img src={s.imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : s.error
                  ? <AlertTriangle className="h-3.5 w-3.5 mx-auto" style={{ color: '#ef4444' }} />
                  : <Loader2 className="h-3.5 w-3.5 animate-spin mx-auto" style={{ color: 'var(--ink3)' }} />}
            </button>
          ))}
        </div>

        {/* Copy editor della slide attiva */}
        {current && (
          <div className="mt-5 rounded-xl p-4 space-y-2" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)' }}>
            <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--ink3)', letterSpacing: '0.5px' }}>
              Testo slide {active + 1} ({current.role === 'cover' ? 'copertina' : current.role === 'cta' ? 'chiusura' : 'contenuto'})
            </div>
            <Textarea
              aria-label={`Titolo della slide ${active + 1}`}
              value={modificaAttiva.title ?? current.title}
              onChange={(e) => cambiaSlide(current.index, 'title', e.target.value)}
              rows={1}
              className="text-sm font-bold"
            />
            {(current.role !== 'cover' || !!current.body) && (
              <Textarea
                aria-label={current.role === 'cover' ? `Sottotitolo della slide ${active + 1}` : `Testo della slide ${active + 1}`}
                value={modificaAttiva.body ?? current.body}
                onChange={(e) => cambiaSlide(current.index, 'body', e.target.value)}
                rows={2}
                className="text-sm"
              />
            )}
            <button
              onClick={async () => {
                const ok = await onRegenerate(current.index, {
                  title: modificaAttiva.title,
                  body: modificaAttiva.body,
                });
                if (ok) setModifiche((m) => { const n = { ...m }; delete n[current.index]; return n; });
              }}
              disabled={regenerating === current.index}
              className="flex items-center gap-2 text-[12px] font-bold px-4 py-2 rounded-xl text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--viola)', border: 'none', cursor: 'pointer' }}
            >
              {regenerating === current.index
                ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Rigenero…</>
                : <><RefreshCw className="h-3.5 w-3.5" /> Rigenera slide</>}
            </button>
          </div>
        )}

        {/* Caption */}
        <div className="mt-4 rounded-xl p-4" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)' }}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase" style={{ color: 'var(--ink3)', letterSpacing: '0.5px' }}>Caption</span>
            <button type="button" onClick={() => controlla('copiare', () => righe, () => { void copyCaption(); })} aria-label="Copia la caption" className="flex items-center gap-1 text-[11px] font-semibold" style={{ color: 'var(--viola)', background: 'transparent', border: 'none', cursor: 'pointer' }}>
              <Copy className="h-3 w-3" /> Copia
            </button>
          </div>
          <Textarea
            aria-label="Caption"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            rows={6}
            className="text-[12px]"
          />
        </div>

        {/* Il semaforo prima di pubblicare, sul testo di adesso. */}
        {inSospeso > 0 && (
          <p className="mt-4 text-[12px] rounded-xl p-3" style={{ backgroundColor: 'rgba(245,158,11,0.10)', border: '1px solid rgba(245,158,11,0.45)', color: 'var(--ink)' }}>
            {inSospeso === 1 ? 'Hai cambiato il testo di una slide' : `Hai cambiato il testo di ${inSospeso} slide`}: premi «Rigenera slide» perché l'immagine lo mostri. Scarica e Programma usano le immagini di adesso.
          </p>
        )}
        <SemaforoPannello
          righe={righe}
          testo={testoAttuale}
          onCambiaTesto={correggi}
          brandId={(activeBrand as { id?: string } | null)?.id ?? null}
          className="mt-4"
          noteVerdi={notaFoto ? { foto: notaFoto } : undefined}
        />

        {/* Azioni */}
        <div className="flex gap-2 mt-5">
          <button
            onClick={() => controlla('scaricare', righeImmagini, () => { void scaricaTutte(); })}
            disabled={producing}
            className="flex-1 flex items-center justify-center gap-2 text-[12px] font-bold py-3 rounded-xl"
            style={{ border: '1px solid var(--line)', backgroundColor: 'transparent', color: 'var(--ink2)', cursor: 'pointer' }}
          >
            <Download className="h-4 w-4" /> Scarica slide
          </button>
          <button
            onClick={() => setScheduleOpen(true)}
            disabled={producing || slides.some((s) => !s.imageUrl)}
            className="flex-1 flex items-center justify-center gap-2 text-[12px] font-black uppercase py-3 rounded-xl text-white disabled:opacity-50"
            style={{ backgroundColor: 'var(--rosa)', border: 'none', cursor: 'pointer', letterSpacing: '0.4px' }}
          >
            <CalendarClock className="h-4 w-4" /> Programma su Instagram
          </button>
        </div>

        <SchedulePostDialog
          open={scheduleOpen}
          onClose={() => setScheduleOpen(false)}
          content={caption}
          prepareImages={prepareImagesForSchedule}
          righeSemaforo={righeImmagini}
        />
        {dialogo}
      </CardContent>
    </Card>
  );
};

export default Nb2CarouselPreview;
