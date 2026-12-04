import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Eye, Zap, Image as ImageIcon, Volume2, Lightbulb, Film, TrendingUp } from 'lucide-react';
import TestoMarkdown, { InlineMarkdown } from '@/components/TestoMarkdown';
import { COSA_MISURA, ETICHETTE, cosaMigliorare, inItaliano, punteggioDelRisultato, spiegazionePunteggio, titoloAnalisi } from '@/lib/analisiPost';

/**
 * Il risultato dell'Analisi post: punteggio spiegato voce per voce, cosa
 * migliorare, il tasto verso un nuovo script, poi analisi, struttura, immagini,
 * audio e lezioni. Tutte le etichette e i testi del modello in italiano (note
 * revisione v5, 02/12/2026).
 */
const RisultatoAnalisi: React.FC<{ result: any; onNuovoScript: () => void }> = ({ result, onNuovoScript }) => {
  const spiegazione = spiegazionePunteggio(result);
  const migliorare = cosaMigliorare(result);
  return (
    <>
      {/* Punteggio, spiegato voce per voce (v5: «85 su 100» senza dire cosa misura) */}
      <div className="p-5 rounded-xl space-y-4" style={{ backgroundColor: 'var(--viola-dim)' }}>
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="font-bold text-lg" style={{ color: 'var(--ink)' }}>{ETICHETTE.punteggio}</div>
            <div className="text-sm" style={{ color: 'var(--ink3)' }}>{COSA_MISURA}</div>
          </div>
          <div className="text-center flex-shrink-0">
            <div
              className="text-5xl font-black leading-none"
              style={{ color: (spiegazione?.totale ?? result.score) >= 75 ? 'var(--rosa)' : (spiegazione?.totale ?? result.score) >= 50 ? 'var(--viola)' : 'var(--ink3)' }}
            >
              {spiegazione?.totale ?? result.score}
            </div>
            <div className="text-xs font-semibold mt-1" style={{ color: 'var(--ink3)' }}>su 100</div>
          </div>
        </div>
        {spiegazione ? (
          <ul className="space-y-2.5" aria-label="Punteggio voce per voce">
            {spiegazione.voci.map((v) => (
              <li key={v.voce} className="rounded-lg p-3" style={{ backgroundColor: 'white' }}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-bold" style={{ color: 'var(--ink)' }}>{v.voce}</span>
                  <span className="text-sm font-black" style={{ color: v.punti === v.max ? 'var(--rosa)' : 'var(--viola)' }}>
                    {v.punti}/{v.max}
                  </span>
                </div>
                <div className="h-1.5 rounded-full mt-1.5 overflow-hidden" style={{ backgroundColor: 'var(--viola-dim)' }} aria-hidden="true">
                  <div className="h-full" style={{ width: `${Math.round((v.punti / v.max) * 100)}%`, backgroundColor: v.punti === v.max ? 'var(--rosa)' : 'var(--viola)' }} />
                </div>
                <div className="text-xs mt-1.5" style={{ color: 'var(--ink3)' }}>Misura {v.misura}.</div>
                {v.motivo && (
                  <div className="text-sm mt-1" style={{ color: 'var(--ink2)' }}>
                    {v.punti < v.max && <strong style={{ color: 'var(--ink)' }}>Meno {v.max - v.punti}: </strong>}
                    <InlineMarkdown testo={v.motivo} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs" style={{ color: 'var(--ink3)' }}>
            Questa analisi è stata fatta prima che il punteggio fosse spiegato voce per voce: rifalla per vedere da dove vengono i punti e cosa li ha tolti.
          </p>
        )}
      </div>

      {/* Cosa migliorare */}
      {migliorare.length > 0 && (
        <div className="p-5 rounded-xl" style={{ backgroundColor: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.35)' }}>
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="h-5 w-5" style={{ color: '#b45309' }} aria-hidden="true" />
            <span className="text-base font-bold" style={{ color: '#b45309' }}>{ETICHETTE.migliorare}</span>
          </div>
          <ol className="space-y-2.5">
            {migliorare.map((t, i) => (
              <li key={i} className="flex gap-3 text-sm" style={{ color: 'var(--ink2)' }}>
                <span
                  className="flex-shrink-0 rounded-full w-5 h-5 flex items-center justify-center text-[10px] font-bold mt-0.5"
                  style={{ backgroundColor: '#b45309', color: 'white' }}
                >
                  {i + 1}
                </span>
                <span><InlineMarkdown testo={t} /></span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Dal risultato a un nuovo script (v5: «nessun tasto per passare dal risultato a un nuovo script») */}
      <div className="flex flex-wrap items-center gap-3 p-4 rounded-xl border" style={{ borderColor: 'var(--rosa)' }}>
        <div className="flex-1 min-w-[200px] text-sm" style={{ color: 'var(--ink2)' }}>
          Vuoi un reel tuo con la stessa struttura? Apro gli Script Reel con argomento e struttura già scritti: li cambi e generi.
        </div>
        <Button
          className="gap-2"
          style={{ backgroundColor: 'var(--rosa)' }}
          onClick={onNuovoScript}
        >
          <Film className="h-4 w-4" aria-hidden="true" /> Scrivi uno script da questo reel
        </Button>
      </div>

      {/* Analisi generale */}
      {result.analysis && (
        <div className="p-5 rounded-xl border" style={{ borderColor: 'var(--line)' }}>
          <div className="flex items-center gap-2 mb-3">
            <Eye className="h-5 w-5" style={{ color: 'var(--viola)' }} />
            <span className="text-base font-bold" style={{ color: 'var(--ink)' }}>{titoloAnalisi(punteggioDelRisultato(result))}</span>
          </div>
          {/* Il modello scrive in markdown («**Titolo:** testo», elenchi): si rende, niente asterischi a schermo. */}
          <TestoMarkdown testo={inItaliano(result.analysis)} className="text-base leading-relaxed" style={{ color: 'var(--ink2)' }} />
        </div>
      )}

      {/* Pattern + Visual + Audio side-by-side */}
      <div className="grid lg:grid-cols-2 gap-4">
        {result.patterns && (
          <div className="p-5 rounded-xl" style={{ backgroundColor: 'rgba(229,38,127,0.06)' }}>
            <div className="flex items-center gap-2 mb-3">
              <Zap className="h-5 w-5" style={{ color: 'var(--rosa)' }} />
              <span className="text-base font-bold" style={{ color: 'var(--rosa)' }}>{ETICHETTE.schemi}</span>
            </div>
            <div className="space-y-2 text-sm" style={{ color: 'var(--ink2)' }}>
              {result.patterns.hook_type && (
                <div><strong style={{ color: 'var(--ink)' }}>{ETICHETTE.gancio}:</strong> <InlineMarkdown testo={inItaliano(result.patterns.hook_type)} /></div>
              )}
              {result.patterns.cta_style && (
                <div><strong style={{ color: 'var(--ink)' }}>{ETICHETTE.cta}:</strong> <InlineMarkdown testo={inItaliano(result.patterns.cta_style)} /></div>
              )}
              {result.patterns.hashtag_strategy && (
                <div><strong style={{ color: 'var(--ink)' }}>{ETICHETTE.hashtag}:</strong> <InlineMarkdown testo={inItaliano(result.patterns.hashtag_strategy)} /></div>
              )}
              {result.patterns.emotional_triggers?.length > 0 && (
                <div className="pt-2" style={{ borderTop: '1px solid rgba(229,38,127,0.15)' }}>
                  <div className="text-xs font-semibold mb-1.5" style={{ color: 'var(--ink3)' }}>{ETICHETTE.leve}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {result.patterns.emotional_triggers.map((t: string, i: number) => (
                      <Badge key={i} variant="outline" className="text-xs">{inItaliano(t)}</Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {result.patterns?.structure?.length > 0 && (
          <div className="p-5 rounded-xl" style={{ backgroundColor: 'rgba(85,70,151,0.06)' }}>
            <div className="flex items-center gap-2 mb-3">
              <Zap className="h-5 w-5" style={{ color: 'var(--viola)' }} />
              <span className="text-base font-bold" style={{ color: 'var(--viola)' }}>{ETICHETTE.struttura}</span>
            </div>
            <ol className="text-sm space-y-2" style={{ color: 'var(--ink2)' }}>
              {result.patterns.structure.map((s: string, i: number) => (
                <li key={i} className="flex gap-3">
                  <span
                    className="flex-shrink-0 rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold"
                    style={{ backgroundColor: 'var(--viola)', color: 'white' }}
                  >
                    {i + 1}
                  </span>
                  <span className="pt-0.5"><InlineMarkdown testo={inItaliano(s)} /></span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {result.visual_analysis && (
          <div className="p-5 rounded-xl" style={{ backgroundColor: 'rgba(56,189,248,0.06)' }}>
            <div className="flex items-center gap-2 mb-3">
              <ImageIcon className="h-5 w-5" style={{ color: '#38bdf8' }} />
              <span className="text-base font-bold" style={{ color: '#38bdf8' }}>{ETICHETTE.visiva}</span>
            </div>
            <TestoMarkdown testo={inItaliano(result.visual_analysis)} className="text-sm leading-relaxed" style={{ color: 'var(--ink2)' }} />
          </div>
        )}

        {result.audio_analysis && (
          <div className="p-5 rounded-xl" style={{ backgroundColor: 'rgba(245,158,11,0.06)' }}>
            <div className="flex items-center gap-2 mb-3">
              <Volume2 className="h-5 w-5" style={{ color: '#f59e0b' }} />
              <span className="text-base font-bold" style={{ color: '#f59e0b' }}>{ETICHETTE.audio}</span>
            </div>
            <TestoMarkdown testo={inItaliano(result.audio_analysis)} className="text-sm leading-relaxed" style={{ color: 'var(--ink2)' }} />
          </div>
        )}
      </div>

      {/* Takeaway */}
      {result.takeaways?.length > 0 && (
        <div className="p-5 rounded-xl" style={{ backgroundColor: 'rgba(34,197,94,0.06)' }}>
          <div className="flex items-center gap-2 mb-3">
            <Lightbulb className="h-5 w-5" style={{ color: '#22c55e' }} />
            <span className="text-base font-bold" style={{ color: '#22c55e' }}>{ETICHETTE.lezioni}</span>
          </div>
          <ul className="space-y-2.5">
            {result.takeaways.map((t: string, i: number) => (
              <li key={i} className="flex gap-3 text-sm" style={{ color: 'var(--ink2)' }}>
                <span
                  className="flex-shrink-0 rounded-full w-5 h-5 flex items-center justify-center text-[10px] font-bold mt-0.5"
                  style={{ backgroundColor: '#22c55e', color: 'white' }}
                >
                  {i + 1}
                </span>
                <span><InlineMarkdown testo={inItaliano(t)} /></span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
};

export default RisultatoAnalisi;
