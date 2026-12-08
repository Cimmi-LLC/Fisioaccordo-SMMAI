// Punto focale di una foto del brand, scelto a mano.
//
// Revisione v4 (27/11/2026), riga 5: «ritaglio sul volto che funzioni sempre»
// (il rilevatore di volti del browser di solito non c'è). Il punto si calcola
// al caricamento della foto (etichette, src/lib/brand/fotoBrand.ts); qui il
// terapista lo sposta con un clic se il ritaglio non gli piace. Si vede subito
// come esce la foto nel riquadro delle storie.

import React, { useMemo, useState } from 'react';
import { Crosshair, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { fuocoDaTag } from '@/lib/brand/fotoBrand';
import { ritaglioCover, riquadroFotoStoria, voltoTagliato } from '@/lib/storieDisegno';

interface Props {
  aperto: boolean;
  url: string;
  tags: string[] | null | undefined;
  /**
   * Il punto usato adesso nella storia, quando sulla foto non ce n'è uno
   * salvato (il volto trovato nella foto, src/lib/volto.ts): l'anteprima
   * parte da lì, così si vede lo stesso ritaglio della storia.
   */
  fuocoAttuale?: { x: number; y: number; h?: number } | null;
  /** Salva il punto (0-1). Torna false se non è riuscito. */
  onSalva: (punto: { x: number; y: number }) => Promise<boolean>;
  onChiudi: () => void;
}

const LARGHEZZA_ANTEPRIMA = 260;

const PuntoFocale: React.FC<Props> = ({ aperto, url, tags, fuocoAttuale, onSalva, onChiudi }) => {
  const salvato = useMemo(() => fuocoDaTag(tags), [tags]);
  const trovato = !salvato && fuocoAttuale ? { x: fuocoAttuale.x, y: fuocoAttuale.y, h: fuocoAttuale.h || 0, aMano: false } : null;
  const iniziale = salvato || trovato;
  const [punto, setPunto] = useState<{ x: number; y: number } | null>(iniziale ? { x: iniziale.x, y: iniziale.y } : null);
  const [misura, setMisura] = useState<{ w: number; h: number } | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [errore, setErrore] = useState('');
  const box = riquadroFotoStoria();
  const altezzaAnteprima = Math.round((LARGHEZZA_ANTEPRIMA * box.h) / box.w);

  const fuoco = punto ? { x: punto.x, y: punto.y, h: iniziale?.h || 0 } : null;
  const ritaglio = misura ? ritaglioCover(misura.w, misura.h, box.w, box.h, fuoco) : null;
  const scala = ritaglio ? LARGHEZZA_ANTEPRIMA / ritaglio.sw : 1;
  const tagliato = misura && fuoco ? voltoTagliato(misura.w, misura.h, box.w, box.h, fuoco) : false;

  const scegli = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (!r.width || !r.height) return;
    setPunto({
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    });
  };
  const sposta = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const passo = 0.05;
    const p = punto || { x: 0.5, y: 0.5 };
    const d: Record<string, [number, number]> = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] };
    const m = d[e.key];
    if (!m) return;
    e.preventDefault();
    setPunto({ x: Math.min(1, Math.max(0, p.x + m[0])), y: Math.min(1, Math.max(0, p.y + m[1])) });
  };
  const salva = async () => {
    if (!punto) return;
    setSalvo(true);
    setErrore('');
    const ok = await onSalva(punto);
    setSalvo(false);
    if (ok) onChiudi();
    else setErrore('Il punto focale non è stato salvato. Riprova tra poco.');
  };

  return (
    <Dialog open={aperto} onOpenChange={(o) => { if (!o) onChiudi(); }}>
      <DialogContent className="max-w-[640px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Dove deve stare il centro della foto?</DialogTitle>
          <DialogDescription>
            Clicca sul volto o sulla parte più importante (oppure usa le frecce). A destra vedi come esce nel riquadro delle storie.
            {salvato && !salvato.aMano ? ' Il punto di partenza l\'ha trovato lo strumento quando hai caricato la foto.' : ''}
            {trovato ? ' Il punto di partenza è il volto trovato nella foto.' : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-4 items-start">
          <button
            type="button"
            onClick={scegli}
            onKeyDown={sposta}
            aria-label="Scegli il punto focale della foto: clicca o usa le frecce"
            className="relative p-0 border-0 bg-transparent cursor-crosshair"
            style={{ flex: '1 1 260px', maxWidth: 320 }}
          >
            <img
              src={url}
              alt=""
              className="block w-full h-auto rounded-lg"
              onLoad={(e) => setMisura({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            />
            {punto && (
              <span
                aria-hidden="true"
                className="absolute flex items-center justify-center"
                style={{ left: `${punto.x * 100}%`, top: `${punto.y * 100}%`, transform: 'translate(-50%, -50%)', color: '#fff', filter: 'drop-shadow(0 0 2px rgba(0,0,0,0.8))' }}
              >
                <Crosshair className="h-6 w-6" />
              </span>
            )}
          </button>
          <div style={{ flex: '0 0 auto' }}>
            <div className="text-[11px] font-bold mb-1" style={{ color: 'var(--ink2)' }}>Nella storia</div>
            <div
              className="relative overflow-hidden rounded-xl"
              style={{ width: LARGHEZZA_ANTEPRIMA, height: altezzaAnteprima, background: 'var(--bg)', border: tagliato ? '2px solid #f59e0b' : '1px solid var(--line)' }}
            >
              {misura && ritaglio && (
                <img
                  src={url}
                  alt="Anteprima del ritaglio nella storia"
                  style={{ position: 'absolute', maxWidth: 'none', width: misura.w * scala, height: misura.h * scala, left: -ritaglio.sx * scala, top: -ritaglio.sy * scala }}
                />
              )}
            </div>
            {tagliato && (
              <div className="text-[11px] font-semibold mt-1" style={{ color: '#b45309', maxWidth: LARGHEZZA_ANTEPRIMA }}>
                Il volto è più alto del riquadro: in questa foto resta tagliato comunque. Meglio una foto meno ravvicinata.
              </div>
            )}
          </div>
        </div>
        {errore && <div role="alert" className="text-[12px]" style={{ color: '#c2410c' }}>{errore}</div>}
        <DialogFooter>
          <button type="button" onClick={onChiudi} className="text-[12px] px-3 py-2 rounded-lg" style={{ border: '1px solid var(--line)', background: 'transparent', color: 'var(--ink3)', cursor: 'pointer' }}>
            Annulla
          </button>
          <button type="button" onClick={salva} disabled={!punto || salvo} className="text-[12px] font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 disabled:opacity-50" style={{ background: 'var(--viola)', color: '#fff', border: 'none', cursor: salvo ? 'wait' : 'pointer' }}>
            {salvo && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
            Salva il punto focale
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PuntoFocale;
