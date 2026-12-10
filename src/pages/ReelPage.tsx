import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { segnapostoCampi } from '@/lib/segnapostoCampi';
import { resolveProfession } from '@/lib/brand/profession';
import { useSearchParams } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { AlertTriangle, ChevronLeft, ChevronRight, Loader2, RefreshCw, Upload } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import PublishVideoDialog from '@/components/social/PublishVideoDialog';
import ReelScriptPreview from '@/components/reel/ReelScriptPreview';
import { righeDelloScript } from '@/components/reel/semaforoReel';
import { useControlloSemaforo } from '@/components/semaforo/Semaforo';
import { useReelScript, type FaseReel } from '@/hooks/useReelScript';
import { scriptDaTesto, stimaTempoLotto, testoDelloScript } from '@/lib/brand/copioneReel';
import type { RigaSemaforo } from '@/lib/brand/semaforo';
import type { ReelScript } from '@/types/reel';

const QTY_OPTIONS = [1, 2, 5, 10] as const;

/** Cosa sta facendo l'app, detto a chi aspetta. */
function testoFase(fase: FaseReel, done: number, total: number): string {
  if (fase === 'angoli') return `Scelgo ${total} angoli diversi sul tema…`;
  // Revisione v7: lo script non è arrivato al primo tentativo.
  if (fase === 'riprova') return 'Lo script non è arrivato: lo chiedo di nuovo…';
  if (fase === 'doppioni') return 'Riscrivo gli script troppo simili…';
  if (fase === 'salvataggio') return 'Salvo in Archivio…';
  return total > 1 ? `${done}/${total} script…` : 'Scrivo lo script…';
}

/** Caption dello script + hashtag, con gli a capo veri (l'AI a volte scrive «\\n»). */
function captionDaScript(s: ReelScript): string {
  const testo = String(s.caption_instagram || '').split('\\n').join('\n').trim();
  const hashtag = (s.hashtag_suggeriti || []).map((h) => '#' + h.replace('#', '')).join(' ');
  return hashtag ? `${testo}\n\n${hashtag}` : testo;
}

const ReelPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [topic, setTopic] = useState('');
  const [qty, setQty] = useState<number>(1);
  // Durata dello script: 45 secondi di partenza (60 fissi erano lunghi per il format).
  const [durata, setDurata] = useState<30 | 45 | 60>(45);
  const [activeIndex, setActiveIndex] = useState(0);
  const {
    scripts, generating, progress, fase, riprove, avvisi, errore, tema, ultimi, activeBrand, activeBrandId, aggiornaScript,
    domandaTema, confermaTema, annullaTema, generateScripts, copyScript, copyCaption,
  } = useReelScript();
  const [publishOpen, setPublishOpen] = useState(false);
  const activeScript = scripts[activeIndex];
  const { controlla, dialogo } = useControlloSemaforo();

  // Il semaforo dello script mostrato, ricalcolato a ogni correzione.
  const righeDi = useCallback((i: number): RigaSemaforo[] => {
    const s = scripts[i];
    // Revisione 16: gli altri script del lotto, per le tesi in contrasto.
    const lotto = scripts
      .map((x, k) => ({ testo: (x.sezioni || []).map((z) => String(z.testo || '')).join(' '), nome: `lo script ${k + 1}` }))
      .filter((_, k) => k !== i);
    return s ? righeDelloScript(s, activeBrand, { tema, ultimi, durata, lotto }) : [];
  }, [scripts, activeBrand, tema, ultimi, durata]);
  const righeAttive = useMemo(() => righeDi(activeIndex), [righeDi, activeIndex]);

  // Una frase usata o riscritta dal semaforo torna al suo posto nello script.
  const cambiaTesto = useCallback((nuovo: string) => {
    const s = scripts[activeIndex];
    const corretto = s ? scriptDaTesto(s, nuovo) : null;
    if (corretto) aggiornaScript(activeIndex, corretto);
  }, [scripts, activeIndex, aggiornaScript]);

  // Copia e Pubblica passano dal semaforo: tutto verde parte subito, con del
  // giallo si apre il riepilogo con «Rivedi» e «Procedi lo stesso».
  const apriPubblica = () => {
    if (!activeScript) { setPublishOpen(true); return; }
    controlla('pubblicare', () => righeDi(activeIndex), () => setPublishOpen(true));
  };

  const handleGenerate = () => {
    if (topic.trim()) generateScripts(topic.trim(), qty, durata);
  };

  // Deep-link from Trend page: prefill topic + auto-generate when ?topic=…&auto=1
  // Auto-runs at most once per navigation (we clear the params after firing).
  const autoFiredRef = useRef(false);
  useEffect(() => {
    if (autoFiredRef.current) return;
    const incoming = (searchParams.get('topic') || '').trim();
    const auto = searchParams.get('auto') === '1';
    if (!incoming) return;
    setTopic(incoming);
    if (auto) {
      autoFiredRef.current = true;
      // Defer to next tick so React commits the topic state first
      setTimeout(() => generateScripts(incoming, qty, durata), 0);
      // Strip params so a future refresh doesn't re-fire the generation
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reset active script to first when new scripts arrive
  useEffect(() => { setActiveIndex(0); }, [scripts.length]);

  const goPrev = () => setActiveIndex(i => Math.max(0, i - 1));
  const goNext = () => setActiveIndex(i => Math.min(scripts.length - 1, i + 1));

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="flex items-start justify-between gap-3 mb-6">
        <h1 className="text-xl font-black" style={{ color: 'var(--ink)', letterSpacing: '-0.5px' }}>
          Script Reel
        </h1>
        {/* Il video registrato dal copione va su Instagram, YouTube Shorts e TikTok da qui */}
        <button
          onClick={apriPubblica}
          className="flex items-center gap-2 text-[11px] font-black uppercase px-4 py-2.5 rounded-xl"
          style={{ border: '1px solid var(--rosa)', color: 'var(--rosa)', backgroundColor: 'transparent', letterSpacing: '0.5px' }}
        >
          <Upload className="h-4 w-4" /> Pubblica il video registrato
        </button>
      </div>
      <PublishVideoDialog
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        captionIniziale={activeScript ? captionDaScript(activeScript) : ''}
        titoloIniziale={activeScript?.titolo_reel || ''}
      />

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Input */}
        <Card className="panel-card" data-tour="reel-input">
          <CardContent style={{ padding: '24px' }}>
            <label htmlFor="reel-tema" className="block text-[13px] font-bold mb-2" style={{ color: 'var(--ink)' }}>
              Di cosa vuoi parlare nel reel?
            </label>
            <textarea
              id="reel-tema"
              value={topic}
              onChange={e => setTopic(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && topic.trim()) { e.preventDefault(); handleGenerate(); } }}
              placeholder={segnapostoCampi(resolveProfession(activeBrand)).reel}
              rows={3}
              style={{
                width: '100%', backgroundColor: 'var(--bg)', border: '1px solid var(--line)',
                borderRadius: '12px', color: 'var(--ink)', fontSize: '14px', fontWeight: 500,
                padding: '14px 16px', outline: 'none', fontFamily: 'Montserrat, sans-serif',
                resize: 'vertical',
              }}
              onFocus={e => { e.currentTarget.style.borderColor = 'var(--rosa)'; }}
              onBlur={e => { e.currentTarget.style.borderColor = 'var(--line)'; }}
            />

            {/* Durata */}
            <div className="mt-4">
              <p id="reel-durata" className="block text-[12px] font-bold mb-2" style={{ color: 'var(--ink)' }}>
                Quanto deve durare?
              </p>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="reel-durata">
                {([30, 45, 60] as const).map(sec => {
                  const isActive = durata === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => setDurata(sec)}
                      disabled={generating}
                      className="text-[13px] font-black py-2.5 rounded-lg transition-all disabled:opacity-50"
                      style={{
                        backgroundColor: isActive ? 'var(--rosa)' : 'var(--bg)',
                        color: isActive ? '#fff' : 'var(--ink3)',
                        border: isActive ? 'none' : '1px solid var(--line)',
                        cursor: generating ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {sec} secondi
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity selector */}
            <div className="mt-4" data-tour="reel-quantity">
              <p id="reel-quanti" className="block text-[12px] font-bold mb-2" style={{ color: 'var(--ink)' }}>
                Quanti script generare?
              </p>
              <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-labelledby="reel-quanti">
                {QTY_OPTIONS.map(n => {
                  const isActive = qty === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      aria-label={n === 1 ? '1 script' : `${n} script`}
                      onClick={() => setQty(n)}
                      disabled={generating}
                      className="text-[14px] font-black py-2.5 rounded-lg transition-all disabled:opacity-50"
                      style={{
                        backgroundColor: isActive ? 'var(--rosa)' : 'var(--bg)',
                        color: isActive ? '#fff' : 'var(--ink3)',
                        border: isActive ? 'none' : '1px solid var(--line)',
                        cursor: generating ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
              {/* Sempre presente e con l'altezza fissa di tre righe: scegliendo 2
                  script il testo andava a capo una volta in più e spostava il
                  tasto Genera (revisione v4, «salti di pagina»). */}
              <p className="text-[11px] mt-1.5 overflow-hidden" style={{ color: 'var(--ink3)', lineHeight: '16px', height: 48 }} aria-live="polite">
                {qty > 1
                  ? `Prima scelgo ${qty} angoli diversi, poi scrivo uno script per angolo. Tempo: ${stimaTempoLotto(qty)}.`
                  : `Uno script con gancio a domanda. Tempo: ${stimaTempoLotto(1)}.`}
              </p>
            </div>

            <button
              onClick={handleGenerate}
              disabled={generating || !topic.trim()}
              className="w-full mt-4 text-white text-[13px] font-black uppercase py-4 flex items-center justify-center gap-2 disabled:opacity-50"
              style={{ backgroundColor: 'var(--rosa)', borderRadius: '12px', border: 'none', cursor: generating || !topic.trim() ? 'not-allowed' : 'pointer', letterSpacing: '0.6px' }}
            >
              {generating
                ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {testoFase(fase, progress.done, progress.total)}</>
                : <>{qty > 1 ? `Genera ${qty} Script Reel` : 'Genera Script Reel'}</>}
            </button>
            <p className="text-[11px] mt-2" style={{ color: 'var(--ink3)' }}>
              Lo script viene personalizzato con i dati del tuo Brand Kit e salvato in Archivio.
            </p>
          </CardContent>
        </Card>

        {/* Preview */}
        <div className="space-y-4">
          {generating ? (
            <Card className="panel-card">
              <CardContent style={{ padding: '24px' }}>
                <div className="py-12 text-center">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" style={{ color: 'var(--viola)' }} aria-hidden="true" />
                  <p className="text-[13px] font-semibold" style={{ color: 'var(--ink)' }} role="status">
                    {testoFase(fase, progress.done, progress.total)}
                  </p>
                  <p className="text-[11px] mt-2" style={{ color: 'var(--ink3)', minHeight: 16 }}>
                    Ci vuole {stimaTempoLotto(progress.total)}.
                    {progress.total > 1 && fase === 'script' ? ` ${progress.done}/${progress.total} completati.` : ''}
                  </p>
                  {riprove > 0 && progress.total > 1 && (
                    // Revisione v7: prima uno script mancante si scopriva solo alla fine.
                    <p className="text-[11px] mt-1" style={{ color: 'var(--ink2)' }} role="status">
                      {riprove === 1 ? 'Uno script non è arrivato al primo tentativo: lo sto chiedendo di nuovo.' : 'Alcuni script non sono arrivati al primo tentativo: li sto chiedendo di nuovo.'}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : scripts.length > 0 ? (
            <>
              {avvisi.length > 0 && (
                <div
                  role="alert"
                  className="rounded-xl p-3 text-left"
                  style={{ backgroundColor: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.45)', color: 'var(--ink)' }}
                >
                  {avvisi.map((a, i) => (
                    <p key={i} className="text-[12px] flex gap-2" style={{ marginTop: i ? 6 : 0 }}>
                      <AlertTriangle className="h-4 w-4 flex-shrink-0" style={{ color: '#B45309' }} aria-hidden="true" />
                      <span>{a}</span>
                    </p>
                  ))}
                </div>
              )}
              {scripts.length > 1 && (
                <div className="flex items-center justify-between gap-2 px-1">
                  {/* Prev arrow */}
                  <button
                    onClick={goPrev}
                    disabled={activeIndex === 0}
                    className="flex items-center justify-center rounded-lg transition-all disabled:opacity-30"
                    style={{
                      width: 30, height: 30,
                      backgroundColor: 'var(--bg)', border: '1px solid var(--line)',
                      cursor: activeIndex === 0 ? 'not-allowed' : 'pointer',
                      color: 'var(--ink)',
                    }}
                    aria-label="Script precedente"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  {/* Number chips */}
                  <div className="flex flex-wrap gap-1.5 justify-center flex-1">
                    {scripts.map((_, i) => {
                      const isActive = i === activeIndex;
                      return (
                        <button
                          key={i}
                          onClick={() => setActiveIndex(i)}
                          className="text-[12px] font-bold rounded-md transition-all"
                          style={{
                            width: 30, height: 30,
                            backgroundColor: isActive ? 'var(--rosa)' : 'var(--bg)',
                            color: isActive ? '#fff' : 'var(--ink3)',
                            border: isActive ? 'none' : '1px solid var(--line)',
                            cursor: 'pointer',
                          }}
                          aria-label={`Script ${i + 1}`}
                          aria-current={isActive ? 'true' : undefined}
                        >
                          {i + 1}
                        </button>
                      );
                    })}
                  </div>

                  {/* Next arrow */}
                  <button
                    onClick={goNext}
                    disabled={activeIndex === scripts.length - 1}
                    className="flex items-center justify-center rounded-lg transition-all disabled:opacity-30"
                    style={{
                      width: 30, height: 30,
                      backgroundColor: 'var(--bg)', border: '1px solid var(--line)',
                      cursor: activeIndex === scripts.length - 1 ? 'not-allowed' : 'pointer',
                      color: 'var(--ink)',
                    }}
                    aria-label="Script successivo"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}

              {scripts.length > 1 && (
                <div className="text-[11px] font-semibold px-1" style={{ color: 'var(--ink3)' }}>
                  Script {activeIndex + 1} di {scripts.length}
                </div>
              )}

              <ReelScriptPreview
                key={activeIndex}
                script={scripts[activeIndex]}
                generating={false}
                onRegenerate={handleGenerate}
                onCopyScript={() => controlla('copiare', () => righeDi(activeIndex), () => copyScript(activeIndex))}
                onCopyCaption={() => controlla('copiare', () => righeDi(activeIndex), () => copyCaption(activeIndex))}
                onPublish={apriPubblica}
                semaforo={{ righe: righeAttive, testo: activeScript ? testoDelloScript(activeScript) : '', onCambiaTesto: cambiaTesto, brandId: activeBrandId }}
              />
            </>
          ) : errore ? (
            // L'errore resta qui finché non si riprova: prima stava solo in un
            // toast di pochi secondi e la pagina tornava vuota (revisione v5).
            <Card className="panel-card">
              <CardContent style={{ padding: '24px' }}>
                <div role="alert" className="py-8 text-center">
                  <AlertTriangle className="h-8 w-8 mx-auto mb-3" style={{ color: '#B45309' }} aria-hidden="true" />
                  <p className="text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>Lo script non è uscito</p>
                  <p className="text-[12px] mt-1" style={{ color: 'var(--ink2)' }}>{errore}</p>
                  {topic.trim() && (
                    <button
                      type="button"
                      onClick={handleGenerate}
                      className="mt-4 inline-flex items-center gap-1.5 text-[12px] font-bold px-4 py-2 rounded-lg"
                      style={{ border: '1px solid var(--rosa)', color: 'var(--rosa)', background: 'transparent', cursor: 'pointer' }}
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Riprova
                    </button>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="panel-card">
              <CardContent style={{ padding: '24px' }}>
                <div className="py-12 text-center">
                  <div className="text-4xl mb-4 opacity-30">🎬</div>
                  <p className="text-[12px]" style={{ color: 'var(--ink3)' }}>
                    Scrivi un argomento e clicca "Genera Script Reel"
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
      {dialogo}
      <AlertDialog open={!!domandaTema} onOpenChange={(o) => { if (!o) annullaTema(); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {domandaTema?.motivo === 'altra_professione'
                ? 'Il tema è di un\'altra professione'
                : domandaTema?.motivo === 'fuori_regole'
                ? 'Il tema è di medicina estetica'
                : domandaTema?.motivo === 'tema_medico'
                ? 'È un tema da medico'
                : 'Il tema c\'entra col tuo lavoro?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {domandaTema?.messaggio || `«${domandaTema?.topic || ''}» non sembra legato al tuo lavoro: vuoi generarlo lo stesso?`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No, cambio tema</AlertDialogCancel>
            <AlertDialogAction onClick={confermaTema}>Sì, generalo</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ReelPage;
