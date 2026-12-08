// Costo stimato di una generazione, col motore di immagini scelto per lo
// studio attivo. Da mettere accanto ai pulsanti «Genera» (post, caroselli,
// storie). Revisione v7 (03/12/2026): se il costo supera il saldo del mese
// compare un avviso, che non blocca; senza il registro dei crediti nel
// database l'avviso non c'è, come prima.
import React from 'react';
import { Coins } from 'lucide-react';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { useSaldoCrediti } from '@/hooks/useSaldoCrediti';
import { costoStimato, testoCosto } from '@/lib/costiImmagini';
import { avvisoSaldo } from '@/lib/crediti';

interface Props {
  /** Quante immagini genera il pulsante (es. le slide del carosello). */
  immagini: number;
  className?: string;
  /** Il numero è un massimo (storie: le foto della Galleria non costano). */
  almassimo?: boolean;
}

const CostoStimato: React.FC<Props> = ({ immagini, className, almassimo }) => {
  const { activeBrand } = useActiveBrand();
  const saldo = useSaldoCrediti();
  const costo = costoStimato((activeBrand as { image_model?: string } | null)?.image_model, immagini);
  const avviso = avvisoSaldo(costo.crediti, saldo, { almassimo });
  return (
    <>
      <span className={`inline-flex items-center gap-1 text-[11px] ${className || ''}`} style={{ color: 'var(--ink3)' }}>
        <Coins className="h-3 w-3" aria-hidden="true" />
        Costo stimato: {testoCosto(costo)}
      </span>
      {avviso && (
        <span
          role="status"
          data-testid="avviso-saldo"
          style={{
            display: 'block', flexBasis: '100%', fontSize: 12, fontWeight: 600, color: '#92400e',
            background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.55)',
            borderRadius: 10, padding: '10px 14px', lineHeight: 1.45, order: 1,
          }}
        >
          {avviso}
        </span>
      )}
    </>
  );
};

export default CostoStimato;
