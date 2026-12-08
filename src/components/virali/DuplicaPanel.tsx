import React, { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, CopyPlus, Wand2, AlertTriangle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { analizzaVideo, scriviCopione, videoDaRifare, type Sorgente, type VideoVirale } from '@/services/virali';
import { argomentoVideo, numeroBreve, senzaNomiDiCampo, videoAdatto, type AnalisiVideo, type Copione, type TipoCopia } from '@/lib/brand/virali';
import { messaggioErrore } from '@/lib/errors';
import CopioneView from './CopioneView';
import { BadgeOutlier, Copertina } from './comuni';
import { InlineMarkdown } from '@/components/TestoMarkdown';

/**
 * Video che non si può rifare per uno studio (ballo, trend audio, cambi
 * d'abito): lo si dice prima e se ne propongono tre che si possono rifare,
 * della stessa professione (note revisione v4, 27/11/2026).
 */
const NonAdatto: React.FC<{ motivo: string; escludiId: string | null; onApriVideo?: (v: VideoVirale) => void }> = ({ motivo, escludiId, onApriVideo }) => {
  const { activeBrand } = useActiveBrand();
  const professione = (activeBrand as { professione?: string | null } | null)?.professione || 'fisioterapista';
  const [altri, setAltri] = useState<VideoVirale[] | null>(null);

  useEffect(() => {
    let vivo = true;
    videoDaRifare(professione, escludiId).then((v) => { if (vivo) setAltri(v); }).catch(() => { if (vivo) setAltri([]); });
    return () => { vivo = false; };
  }, [professione, escludiId]);

  return (
    <div role="status" className="rounded-2xl p-4 space-y-3" style={{ backgroundColor: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.45)' }}>
      <div className="flex items-start gap-2 text-sm" style={{ color: 'var(--ink)' }}>
        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" style={{ color: '#b45309' }} aria-hidden="true" />
        <span><span className="font-bold">Questo video non è adatto a essere rifatto per il tuo studio.</span> {motivo}</span>
      </div>
      {altri === null && <div className="text-xs" style={{ color: 'var(--ink3)' }}>Cerco tre video che invece puoi rifare…</div>}
      {altri && altri.length === 0 && (
        <div className="text-xs" style={{ color: 'var(--ink3)' }}>Scegline uno in cui si parla in camera: sono quelli che si rifanno meglio.</div>
      )}
      {altri && altri.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-bold" style={{ color: 'var(--ink)' }}>Questi invece li puoi rifare:</div>
          <div className="grid gap-2 sm:grid-cols-3">
            {altri.map((v) => {
              const contenuto = (
                <>
                  <div className="relative">
                    <Copertina percorso={v.copertina} alt={`Video di @${v.handle}`} className="w-full aspect-[9/16]" />
                    <div className="absolute top-1 left-1"><BadgeOutlier valore={v.outlier} /></div>
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    <div className="text-xs font-bold truncate" style={{ color: 'var(--ink)' }}>@{v.handle}</div>
                    <div className="text-[11px] line-clamp-2" style={{ color: 'var(--ink3)' }}>{argomentoVideo(v) || `${numeroBreve(v.views)} visualizzazioni`}</div>
                  </div>
                </>
              );
              return onApriVideo ? (
                <button key={v.id} onClick={() => onApriVideo(v)} className="text-left rounded-xl overflow-hidden border bg-white hover:shadow-md">
                  {contenuto}
                </button>
              ) : (
                <a key={v.id} href={v.url} target="_blank" rel="noopener noreferrer" className="block rounded-xl overflow-hidden border bg-white hover:shadow-md">
                  {contenuto}
                </a>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

/** «Duplica questo video»: prima guarda l'originale, poi scrive il copione per il brand attivo. */
const DuplicaPanel: React.FC<{
  sorgente: Sorgente;
  analisiIniziale: AnalisiVideo | null;
  /** Apre un altro video della libreria (dalle proposte quando questo non è adatto). */
  onApriVideo?: (v: VideoVirale) => void;
}> = ({ sorgente, analisiIniziale, onApriVideo }) => {
  const { toast } = useToast();
  const { activeBrand, activeBrandId } = useActiveBrand();
  const [analisi, setAnalisi] = useState<AnalisiVideo | null>(analisiIniziale);
  const [copione, setCopione] = useState<Copione | null>(null);
  const [nonAdatto, setNonAdatto] = useState<string | null>(() => {
    const a = videoAdatto(analisiIniziale);
    return a.adatto ? null : a.motivo;
  });
  const [argomento, setArgomento] = useState('');
  const [fase, setFase] = useState<'ferma' | 'guardo' | 'scrivo'>('ferma');
  const copioneRef = useRef<HTMLDivElement>(null);
  const idArgomento = useId();
  const idAiuto = useId();
  const escludiId = 'videoId' in sorgente ? sorgente.videoId : null;

  // Il copione compare QUI sotto: appena arriva ci si scorre sopra, così non
  // va cercato in «I miei copioni» (dove comunque resta salvato).
  useEffect(() => {
    if (copione) copioneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [copione]);

  const duplica = async (tipo: TipoCopia) => {
    if (!activeBrandId) {
      toast({ title: 'Scegli prima un brand', description: 'Il copione si scrive per il brand attivo.', variant: 'destructive' });
      return;
    }
    try {
      if (!analisi) {
        setFase('guardo');
        const r = await analizzaVideo(sorgente);
        setAnalisi(r.analisi);
        const adatto = r.adatto || videoAdatto(r.analisi);
        if (!adatto.adatto) {
          setNonAdatto(adatto.motivo);
          return;
        }
      }
      setFase('scrivo');
      const r = await scriviCopione(sorgente, activeBrandId, tipo, argomento);
      setAnalisi(r.analisi);
      if (r.nonAdatto || !r.copione) {
        setNonAdatto(r.motivo || 'Nel video non c\'è un parlato né una struttura da rifare per uno studio.');
        return;
      }
      // Argomento e tema dell'originale servono al semaforo del copione
      // (esercizio rimasto da un'altra parte del corpo): la funzione già
      // aggiornata li scrive, qui si completano se mancano.
      const tema = argomento.trim();
      setCopione({
        ...r.copione,
        ...(tema && !r.copione.argomento ? { argomento: tema } : {}),
        ...(!r.copione.tema_originale && r.analisi?.topic ? { tema_originale: r.analisi.topic } : {}),
      });
      toast({ title: 'Copione pronto: eccolo qui sotto', description: 'Resta salvato anche in «I miei copioni» e nell\'Archivio.' });
    } catch (e) {
      toast({ title: 'Non sono riuscito a duplicarlo', description: messaggioErrore(e), variant: 'destructive' });
    } finally {
      setFase('ferma');
    }
  };

  const occupato = fase !== 'ferma';
  const nomeBrand = activeBrand?.nome_business || 'il tuo brand';

  return (
    <div className="space-y-4">
      {nonAdatto ? (
        <NonAdatto motivo={nonAdatto} escludiId={escludiId} onApriVideo={onApriVideo} />
      ) : (
        <div className="rounded-2xl p-4 space-y-3" style={{ backgroundColor: 'var(--viola-dim)', border: '1px solid var(--viola)' }}>
          <div className="font-black" style={{ color: 'var(--ink)' }}>Duplica questo video</div>
          <p className="text-sm" style={{ color: 'var(--ink3)' }}>
            Rifacciamo lo stesso video per {nomeBrand}: stessa struttura e stesso gancio, applicati all'argomento che scegli tu.
          </p>
          <div>
            <label htmlFor={idArgomento} className="block text-xs font-bold mb-1" style={{ color: 'var(--ink)' }}>
              Argomento del nuovo video
            </label>
            <Input
              id={idArgomento}
              aria-describedby={idAiuto}
              value={argomento}
              onChange={(e) => setArgomento(e.target.value)}
              placeholder="es. cefalea da cervicale, dolore al ginocchio quando corri…"
              maxLength={200}
              className="bg-white"
            />
            <p id={idAiuto} className="text-[11px] mt-1" style={{ color: 'var(--ink3)' }}>
              Vuoto = lo scegliamo noi dai servizi del tuo brand.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => duplica('esatta')} disabled={occupato}>
              <CopyPlus className="h-4 w-4 mr-1" aria-hidden="true" /> Copia esatta
            </Button>
            <Button variant="outline" onClick={() => duplica('vicina')} disabled={occupato}>
              <Wand2 className="h-4 w-4 mr-1" aria-hidden="true" /> Copia vicina
            </Button>
          </div>
          <p className="text-xs" style={{ color: 'var(--ink3)' }}>
            Esatta: cambia solo l'argomento. Vicina: cambia anche l'angolo e il gancio o la chiamata all'azione.
          </p>
          {occupato && (
            <div role="status" className="flex items-center gap-2 text-sm" style={{ color: 'var(--ink)' }}>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              {/* Tempi misurati sul codice di duplica-video: il copione è una
                  chiamata a Gemini che si ripete se escono parole vietate, più
                  i tentativi sugli errori (il 18/11 è arrivato dopo 110 s); il
                  video, se il link è scaduto, si richiede anche ad Apify. */}
              {fase === 'guardo'
                ? 'Guardo il video originale… ci vogliono 1-2 minuti, a volte 3. Resta su questa pagina.'
                : `Scrivo il copione per ${nomeBrand}… ci vogliono 1-2 minuti. Resta su questa pagina.`}
            </div>
          )}
        </div>
      )}

      {analisi && !copione && (
        <div className="space-y-2 text-sm" style={{ color: 'var(--ink)' }}>
          <div className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--ink3)' }}>Perché funziona</div>
          <div><span className="font-semibold">Format:</span> <InlineMarkdown testo={senzaNomiDiCampo(analisi.format)} /> · <span className="font-semibold">Gancio:</span> <InlineMarkdown testo={senzaNomiDiCampo(analisi.hook.tipo_parlato)} /></div>
          {analisi.hook.parlato && <div><span className="font-semibold">Prima frase:</span> «<InlineMarkdown testo={analisi.hook.parlato} />»</div>}
          {/* Il modello scrive spesso «**Titolo:** motivo»: il grassetto si rende, non si vedono gli asterischi. */}
          <ul className="list-disc pl-5 space-y-1">{analisi.perche_funziona.map((p, i) => <li key={i}><InlineMarkdown testo={senzaNomiDiCampo(p)} /></li>)}</ul>
        </div>
      )}

      {copione && <div ref={copioneRef}><CopioneView copione={copione} brand={activeBrand} brandId={activeBrandId} /></div>}
    </div>
  );
};

export default DuplicaPanel;
