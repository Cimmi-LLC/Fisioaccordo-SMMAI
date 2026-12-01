// Costo stimato di una generazione, col motore di immagini scelto per lo
// studio attivo. Da mettere accanto ai pulsanti «Genera» (post, caroselli,
// storie): il saldo dei crediti non esiste ancora, il costo sì.
import React from 'react';
import { Coins } from 'lucide-react';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { costoStimato } from '@/lib/costiImmagini';

interface Props {
  /** Quante immagini genera il pulsante (es. le slide del carosello). */
  immagini: number;
  className?: string;
}

const CostoStimato: React.FC<Props> = ({ immagini, className }) => {
  const { activeBrand } = useActiveBrand();
  const costo = costoStimato((activeBrand as { image_model?: string } | null)?.image_model, immagini);
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] ${className || ''}`} style={{ color: 'var(--ink3)' }}>
      <Coins className="h-3 w-3" aria-hidden="true" />
      Costo stimato: {costo.testo}
    </span>
  );
};

export default CostoStimato;
