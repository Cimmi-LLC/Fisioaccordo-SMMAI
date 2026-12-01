// Frasi del Brand Kit da riscrivere (note revisione v4, 27/11/2026): promesse
// e promozioni prese dal sito, segnate in giallo con la proposta pronta.
// Un clic porta la proposta nel modulo; si salva con «Salva modifiche».
import React from 'react';
import { AlertTriangle, Check } from 'lucide-react';
import { ETICHETTE_CAMPI, type FraseDaRiscrivere } from '@/lib/brand/kitPulito';

interface Props {
  voci: FraseDaRiscrivere[];
  onApplica: (voce: FraseDaRiscrivere) => void;
  onIgnora: (voce: FraseDaRiscrivere) => void;
}

const GIALLO = { bg: 'rgba(245,158,11,0.1)', bordo: 'rgba(245,158,11,0.45)', testo: '#92400e' };

const FrasiDaRiscrivere: React.FC<Props> = ({ voci, onApplica, onIgnora }) => {
  if (voci.length === 0) return null;
  return (
    <section
      className="rounded-2xl p-5 space-y-3"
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
            Promettono un risultato o sono promozioni: uno studio sanitario non le può pubblicare, e da qui finirebbero nei post.
            Ti propongo come dirle. Dopo premi «Salva modifiche».
          </p>
        </div>
      </div>
      <ul className="space-y-2">
        {voci.map((v) => (
          <li key={`${v.campo}|${v.indice}|${v.frase}`} className="rounded-xl p-3 space-y-1.5" style={{ backgroundColor: 'var(--surface)', border: `1px solid ${GIALLO.bordo}` }}>
            <div className="text-[10px] font-black uppercase" style={{ color: 'var(--ink3)', letterSpacing: '0.6px' }}>{ETICHETTE_CAMPI[v.campo]}</div>
            <div className="text-[13px]" style={{ color: 'var(--ink)' }}>
              <mark style={{ backgroundColor: 'rgba(245,158,11,0.28)', color: 'inherit', padding: '0 2px', borderRadius: 3 }}>{v.frase}</mark>
            </div>
            <div className="text-[11px]" style={{ color: GIALLO.testo }}>Perché: {v.motivi.join('; ')}.</div>
            <div className="text-[12px]" style={{ color: 'var(--ink2)' }}>
              {v.proposta
                ? <>Proposta: <strong style={{ color: 'var(--ink)' }}>{v.proposta}</strong></>
                : <>Proposta: togliere {v.campo === 'descrizione' || v.campo === 'mission' || v.campo === 'identita_core' ? 'la frase' : 'la voce'} (non c'è un fatto da salvare).</>}
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => onApplica(v)}
                className="inline-flex items-center gap-1 text-[11px] font-bold px-3 py-1.5 rounded-lg text-white"
                style={{ backgroundColor: 'var(--viola)', border: 'none', cursor: 'pointer' }}
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" /> {v.proposta ? 'Usa la proposta' : 'Togli'}
              </button>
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
        ))}
      </ul>
    </section>
  );
};

export default FrasiDaRiscrivere;
