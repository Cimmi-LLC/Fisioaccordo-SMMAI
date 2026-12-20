// La barra dei crediti del mese: quanta parte è già usata (20/12/2026).
// È fatta di <span> perché nel menu sta dentro un link.
import React from 'react';

interface Props {
  /** Da 0 a 100. */
  percentuale: number;
  colore: string;
  /** Cosa legge chi usa un lettore di schermo: «Usati 10 su 200 crediti». */
  etichetta: string;
  /** Più alta, per le Impostazioni. */
  alta?: boolean;
}

const BarraCrediti: React.FC<Props> = ({ percentuale, colore, etichetta, alta }) => {
  const p = Math.min(100, Math.max(0, Math.round(percentuale)));
  return (
    <span
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={p}
      aria-label={etichetta}
      data-testid="barra-crediti"
      style={{
        display: 'block', width: '100%', height: alta ? 10 : 6, borderRadius: 999,
        backgroundColor: 'var(--line)', overflow: 'hidden',
      }}
    >
      <span
        style={{
          display: 'block', height: '100%', width: `${p}%`, minWidth: p > 0 ? 4 : 0,
          borderRadius: 999, backgroundColor: colore,
        }}
      />
    </span>
  );
};

export default BarraCrediti;
