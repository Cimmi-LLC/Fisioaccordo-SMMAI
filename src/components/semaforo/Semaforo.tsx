import React, { useCallback, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, ChevronDown, ChevronUp, Loader2, Wand2 } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { applicaVoce, contaDaRivedere, quantiGialli, tuttoVerde, type RigaSemaforo, type Voce } from '@/lib/brand/semaforo';
import { riscriviFrase } from '@/lib/semaforoBrand';

/**
 * Il semaforo prima di pubblicare (revisione v4 e v5 del reparto social):
 * cinque righe verde/giallo, le stesse in Post, Caroselli, Reel, Storie, Video
 * virali e Archivio. Il giallo non blocca: mostra la frase, dice perché e, dove
 * si può, la riscrive con un clic.
 */
export interface SemaforoPannelloProps {
  righe: RigaSemaforo[];
  /** Il testo intero (per applicare le correzioni e dare contesto alla riscrittura). */
  testo?: string;
  /** Riceve il testo corretto. Senza, i tasti di correzione non compaiono. */
  onCambiaTesto?: (nuovo: string) => void;
  brandId?: string | null;
  titolo?: string;
  compatto?: boolean;
  className?: string;
  /**
   * Revisione v7 (08/12/2026): cosa dice una riga verde al posto di «a posto»
   * muto, per id della riga (es. la riga Foto dei caroselli: «slide solo testo,
   * nessuna foto»). Senza nota resta «a posto».
   */
  noteVerdi?: Partial<Record<string, string>>;
}

export const SemaforoPannello: React.FC<SemaforoPannelloProps> = ({
  righe, testo = '', onCambiaTesto, brandId, titolo = 'Semaforo prima di pubblicare', compatto = false, className = '', noteVerdi,
}) => {
  const gialli = quantiGialli(righe);
  const [aperto, setAperto] = useState<boolean>(!compatto || gialli > 0);
  const [inCorso, setInCorso] = useState<string | null>(null);
  const [avvisi, setAvvisi] = useState<Record<string, string>>({});

  const chiave = (r: RigaSemaforo, v: Voce, i: number) => `${r.id}:${i}:${v.frase.slice(0, 40)}`;

  const usa = useCallback((v: Voce) => {
    if (!onCambiaTesto) return;
    onCambiaTesto(applicaVoce(testo, v));
  }, [onCambiaTesto, testo]);

  const riscrivi = useCallback(async (k: string, v: Voce) => {
    if (!onCambiaTesto) return;
    setInCorso(k);
    const r = await riscriviFrase(v, { brandId, contesto: testo });
    setInCorso(null);
    if (r.errore || !r.frase) {
      setAvvisi((a) => ({ ...a, [k]: r.errore || 'Riscrittura non riuscita.' }));
      return;
    }
    onCambiaTesto(applicaVoce(testo, v, r.frase));
    if (r.avviso) setAvvisi((a) => ({ ...a, [k]: r.avviso as string }));
  }, [brandId, onCambiaTesto, testo]);

  return (
    <div
      className={`rounded-xl border p-3 text-left ${className}`}
      style={{ borderColor: gialli ? 'rgba(245,158,11,0.55)' : 'rgba(34,197,94,0.45)', background: gialli ? 'rgba(245,158,11,0.08)' : 'rgba(34,197,94,0.06)' }}
      data-testid="semaforo"
    >
      <button
        type="button"
        className="w-full flex items-center justify-between gap-2 text-[13px] font-bold"
        onClick={() => setAperto((x) => !x)}
        aria-expanded={aperto}
      >
        <span className="flex items-center gap-2">
          {gialli ? <AlertTriangle className="w-4 h-4 text-amber-500" aria-hidden /> : <CheckCircle2 className="w-4 h-4 text-green-600" aria-hidden />}
          {titolo}: {gialli ? contaDaRivedere(gialli) : 'tutto verde'}
        </span>
        {aperto ? <ChevronUp className="w-4 h-4" aria-hidden /> : <ChevronDown className="w-4 h-4" aria-hidden />}
      </button>
      {aperto && (
        <ul className="mt-2 space-y-1.5">
          {righe.map((r) => (
            <li key={r.id} className="text-[12px]">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ background: r.verde ? '#16a34a' : '#f59e0b' }}
                  aria-label={r.verde ? 'verde' : 'giallo'}
                />
                <span className="font-semibold">{r.nome}</span>
                <span style={{ color: 'var(--ink2)' }} data-testid={`semaforo-stato-${r.id}`}>
                  {r.verde ? (noteVerdi?.[r.id] ? `a posto: ${noteVerdi[r.id]}` : 'a posto') : `${r.voci.length} da rivedere`}
                </span>
              </div>
              {!r.verde && (
                <ul className="mt-1 ml-4 space-y-1.5">
                  {r.voci.map((v, i) => {
                    const k = chiave(r, v, i);
                    const puoUsare = !!onCambiaTesto && v.sostituzione !== undefined && !!v.frase && testo.includes(v.frase);
                    const puoRiscrivere = !!onCambiaTesto && v.sostituzione === undefined && !!v.frase && testo.includes(v.frase) && r.id !== 'foto';
                    return (
                      <li key={k} className="rounded-lg p-2" style={{ background: 'rgba(255,255,255,0.6)' }}>
                        {v.frase && <p className="italic">«{v.frase}»</p>}
                        <p>{v.perche}</p>
                        {v.proposta && <p style={{ color: 'var(--ink2)' }}>→ {v.proposta}</p>}
                        {(puoUsare || puoRiscrivere) && (
                          <div className="mt-1 flex flex-wrap gap-2">
                            {puoUsare && (
                              <button type="button" className="px-2 py-1 rounded-md border text-[12px] font-semibold" onClick={() => usa(v)}>
                                {v.sostituzione === '' ? 'Togli la frase' : 'Usa la proposta'}
                              </button>
                            )}
                            {puoRiscrivere && (
                              <button
                                type="button"
                                className="px-2 py-1 rounded-md border text-[12px] font-semibold inline-flex items-center gap-1"
                                onClick={() => riscrivi(k, v)}
                                disabled={inCorso !== null}
                              >
                                {inCorso === k ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden /> : <Wand2 className="w-3 h-3" aria-hidden />}
                                Riscrivi con un clic
                              </button>
                            )}
                          </div>
                        )}
                        {avvisi[k] && <p className="mt-1 text-amber-700">{avvisi[k]}</p>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export type AzioneControllata = 'copiare' | 'scaricare' | 'programmare' | 'pubblicare' | 'registrare';

/**
 * Il controllo prima di Copia, Scarica e Programma: se il semaforo è tutto
 * verde l'azione parte subito; se c'è del giallo si apre il riepilogo con
 * «Rivedi» e «Procedi lo stesso». Le righe si calcolano al momento del clic,
 * quindi tengono conto delle modifiche fatte a mano.
 */
export function useControlloSemaforo() {
  const [stato, setStato] = useState<{ azione: AzioneControllata; righe: RigaSemaforo[] } | null>(null);
  const procedi = useRef<(() => void) | null>(null);

  const controlla = useCallback((azione: AzioneControllata, righe: RigaSemaforo[] | (() => RigaSemaforo[]), fn: () => void) => {
    const r = typeof righe === 'function' ? righe() : righe;
    if (tuttoVerde(r)) { fn(); return; }
    procedi.current = fn;
    setStato({ azione, righe: r });
  }, []);

  const dialogo = useMemo(() => (
    <AlertDialog open={!!stato} onOpenChange={(o) => { if (!o) setStato(null); }}>
      <AlertDialogContent className="max-h-[85vh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>Prima di {stato?.azione}: {contaDaRivedere(stato ? quantiGialli(stato.righe) : 0)}</AlertDialogTitle>
          <AlertDialogDescription>
            Il semaforo ha trovato delle frasi da controllare. Puoi tornare a correggerle o procedere lo stesso.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {stato && <SemaforoPannello righe={stato.righe} titolo="Semaforo" />}
        <AlertDialogFooter>
          <AlertDialogCancel>Rivedi</AlertDialogCancel>
          <AlertDialogAction onClick={() => { const fn = procedi.current; procedi.current = null; setStato(null); fn?.(); }}>
            Procedi lo stesso
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  ), [stato]);

  return { controlla, dialogo };
}

export default SemaforoPannello;
