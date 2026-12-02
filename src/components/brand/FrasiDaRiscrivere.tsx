// Frasi del Brand Kit da riscrivere (note revisione v4, 27/11/2026): promesse
// e promozioni prese dal sito, segnate in giallo con la proposta pronta.
// Un clic porta la proposta nel modulo; si salva con «Salva modifiche».
//
// Revisione v5 (02/12/2026): «la proposta taglia la frase e non la ricuce».
// Per le frasi di descrizione, mission e identità la proposta è la frase
// intera riscritta dal modello e riletta prima di mostrarla (kitRiscrittura.ts);
// finché non arriva, o se non riesce, si vede la proposta veloce dichiarata
// come tale, da rileggere.
import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Loader2, Wand2 } from 'lucide-react';
import { CAMPI_TESTO, ETICHETTE_CAMPI, type CampoKit, type FraseDaRiscrivere } from '@/lib/brand/kitPulito';
import {
  MAX_RISCRITTURE_AUTOMATICHE, propostaGiaPronta, propostaIntera, serveFraseIntera,
} from '@/lib/kitRiscrittura';

interface Props {
  voci: FraseDaRiscrivere[];
  /** `nuova` è la frase intera riscritta; senza, vale la proposta della voce. */
  onApplica: (voce: FraseDaRiscrivere, nuova?: string) => void;
  onIgnora: (voce: FraseDaRiscrivere) => void;
  /** Brand attivo: la riscrittura usa la sua persona e le sue cose da non dire. */
  brandId?: string | null;
  /** Il testo intero dei campi, per dare contesto alla riscrittura. */
  testi?: Partial<Record<CampoKit, string>>;
}

type Stato = { tipo: 'attesa' } | { tipo: 'pronta'; frase: string } | { tipo: 'veloce'; errore: string };

const GIALLO = { bg: 'rgba(245,158,11,0.1)', bordo: 'rgba(245,158,11,0.45)', testo: '#92400e' };

const chiave = (v: FraseDaRiscrivere) => `${v.campo}|${v.indice}|${v.frase}`;

/** Quanto deve restare ferma una frase prima di chiederne la riscrittura. */
const ATTESA_PRIMA_DI_CHIEDERE_MS = 1200;

const FrasiDaRiscrivere: React.FC<Props> = ({ voci, onApplica, onIgnora, brandId, testi = {} }) => {
  const [stati, setStati] = useState<Record<string, Stato>>({});

  const chiedi = useCallback((v: FraseDaRiscrivere) => {
    const k = chiave(v);
    setStati((s) => ({ ...s, [k]: { tipo: 'attesa' } }));
    propostaIntera(v, { brandId, testo: testi[v.campo] }).then((r) => {
      setStati((s) => ({ ...s, [k]: r.frase ? { tipo: 'pronta', frase: r.frase } : { tipo: 'veloce', errore: r.errore || '' } }));
    });
  }, [brandId, testi]);

  // All'apertura le frasi dei testi si fanno riscrivere intere da sole (al
  // massimo sei: le altre con il tasto «Riscrivi la frase intera»).
  const daChiedere = voci.filter(serveFraseIntera).slice(0, MAX_RISCRITTURE_AUTOMATICHE);
  const automatiche = new Set(daChiedere.map(chiave));
  const firma = [...automatiche].join('\n');
  useEffect(() => {
    // Si aspetta che la frase stia ferma: mentre il terapista scrive nel campo
    // la frase cambia a ogni tasto, e non si chiede una riscrittura per lettera.
    const attesa = setTimeout(() => {
      for (const v of daChiedere) {
        const k = chiave(v);
        if (stati[k]) continue;
        const pronta = propostaGiaPronta(v, brandId);
        if (pronta) setStati((s) => ({ ...s, [k]: { tipo: 'pronta', frase: pronta } }));
        else chiedi(v);
      }
    }, ATTESA_PRIMA_DI_CHIEDERE_MS);
    return () => clearTimeout(attesa);
    // Si riparte solo quando cambiano le frasi da riscrivere.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma, brandId]);

  if (voci.length === 0) return null;
  return (
    <section
      className="rounded-2xl p-4 sm:p-5 space-y-3"
      style={{ backgroundColor: GIALLO.bg, border: `1px solid ${GIALLO.bordo}` }}
      aria-labelledby="frasi-da-riscrivere-titolo"
      data-testid="frasi-da-riscrivere"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0" style={{ color: GIALLO.testo }} aria-hidden="true" />
        <div>
          <h2 id="frasi-da-riscrivere-titolo" className="text-[14px] font-bold" style={{ color: 'var(--ink)' }}>
            {voci.length === 1 ? '1 frase da riscrivere' : `${voci.length} frasi da riscrivere`}
          </h2>
          <p className="text-[12px]" style={{ color: 'var(--ink2)' }}>
            Promettono un risultato, vantano cose che il paziente non può verificare o sono promozioni: uno studio sanitario non le può pubblicare, e da qui finirebbero nei post.
            Ti propongo come dirle. Dopo premi «Salva modifiche».
          </p>
        </div>
      </div>
      <ul className="space-y-2">
        {voci.map((v) => {
          const k = chiave(v);
          const intera = serveFraseIntera(v);
          const stato: Stato | undefined = intera
            ? (stati[k] ?? (automatiche.has(k) ? { tipo: 'attesa' } : { tipo: 'veloce', errore: '' }))
            : undefined;
          const nuova = stato?.tipo === 'pronta' ? stato.frase : '';
          const inAttesa = stato?.tipo === 'attesa';
          const errore = stato?.tipo === 'veloce' ? stato.errore : '';
          const proposta = nuova || v.proposta;
          const cosa = CAMPI_TESTO.includes(v.campo) ? 'la frase' : 'la voce';
          return (
            <li key={k} className="rounded-xl p-3 space-y-1.5" style={{ backgroundColor: 'var(--surface)', border: `1px solid ${GIALLO.bordo}` }}>
              <div className="text-[10px] font-black uppercase" style={{ color: 'var(--ink3)', letterSpacing: '0.6px' }}>{ETICHETTE_CAMPI[v.campo]}</div>
              <div className="text-[13px] break-words" style={{ color: 'var(--ink)' }}>
                <mark style={{ backgroundColor: 'rgba(245,158,11,0.28)', color: 'inherit', padding: '0 2px', borderRadius: 3 }}>{v.frase}</mark>
              </div>
              <div className="text-[11px]" style={{ color: GIALLO.testo }}>Perché: {v.motivi.join('; ')}.</div>
              <div className="text-[12px] break-words" style={{ color: 'var(--ink2)' }} data-testid="proposta-kit">
                {inAttesa ? (
                  <span className="inline-flex items-center gap-1.5" role="status">
                    <Loader2 className="h-3.5 w-3.5 animate-spin flex-shrink-0" aria-hidden="true" /> Sto riscrivendo la frase intera e la rileggo prima di mostrartela…
                  </span>
                ) : nuova ? (
                  <>Proposta (frase intera, riletta): <strong style={{ color: 'var(--ink)' }}>{nuova}</strong></>
                ) : intera && v.proposta ? (
                  <>
                    Proposta veloce, da rileggere: <strong style={{ color: 'var(--ink)' }}>{v.proposta}</strong>
                    <span className="block text-[11px] mt-0.5" style={{ color: 'var(--ink3)' }}>
                      {errore ? `${errore} ` : ''}Toglie la parte con la promessa: controlla che il resto si legga bene, o fai riscrivere la frase intera.
                    </span>
                  </>
                ) : v.proposta ? (
                  <>Proposta: <strong style={{ color: 'var(--ink)' }}>{v.proposta}</strong></>
                ) : (
                  <>
                    Proposta: togliere {cosa} (non c'è un fatto da salvare).
                    {errore && (
                      <span className="block text-[11px] mt-0.5" style={{ color: 'var(--ink3)' }}>{errore} Puoi riprovare la riscrittura o correggere la frase a mano.</span>
                    )}
                  </>
                )}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onApplica(v, nuova || undefined)}
                  disabled={inAttesa}
                  className="inline-flex items-center gap-1 text-[11px] font-bold px-3 py-1.5 rounded-lg text-white disabled:opacity-60"
                  style={{ backgroundColor: 'var(--viola)', border: 'none', cursor: inAttesa ? 'wait' : 'pointer' }}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" /> {proposta ? 'Usa la proposta' : 'Togli'}
                </button>
                {intera && stato?.tipo === 'veloce' && (
                  <button
                    type="button"
                    onClick={() => chiedi(v)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold px-3 py-1.5 rounded-lg"
                    style={{ backgroundColor: 'transparent', color: 'var(--ink2)', border: '1px solid var(--line)', cursor: 'pointer' }}
                  >
                    <Wand2 className="h-3.5 w-3.5" aria-hidden="true" /> {errore ? 'Riprova la riscrittura' : 'Riscrivi la frase intera'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onIgnora(v)}
                  className="text-[11px] font-semibold px-3 py-1.5 rounded-lg"
                  style={{ backgroundColor: 'transparent', color: 'var(--ink3)', border: '1px solid var(--line)', cursor: 'pointer' }}
                >
                  Lascia così
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default FrasiDaRiscrivere;
