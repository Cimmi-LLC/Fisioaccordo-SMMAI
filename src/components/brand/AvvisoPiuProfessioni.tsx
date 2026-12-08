// Avviso per gli studi con più professioni (note revisione v6, priorità 3):
// per ora lo strumento scrive come una professione sola. Una riga gentile,
// una volta, chiudibile con «Ho capito». Non blocca niente.
import React, { useState } from 'react';
import { Info, X } from 'lucide-react';
import { avvisoChiuso, chiudiAvviso, testoAvvisoPiuProfessioni, type EsitoPiuProfessioni } from '@/lib/piuProfessioni';

interface Props {
  esito: EsitoPiuProfessioni | null;
  professione: unknown;
  professioneCustom?: unknown;
  /** Brand (o bozza del primo avvio) a cui legare la chiusura. */
  chiave: string;
  className?: string;
}

const AvvisoPiuProfessioni: React.FC<Props> = ({ esito, professione, professioneCustom, chiave, className }) => {
  const [chiusi, setChiusi] = useState<Record<string, boolean>>({});
  if (!esito?.piu || chiusi[chiave] || avvisoChiuso(chiave)) return null;
  const { titolo, frasi } = testoAvvisoPiuProfessioni(esito, professione, professioneCustom);
  const chiudi = () => { chiudiAvviso(chiave); setChiusi((c) => ({ ...c, [chiave]: true })); };
  return (
    <div role="note" data-testid="avviso-piu-professioni" className={`flex gap-3 rounded-xl p-3 ${className || ''}`}
      style={{ backgroundColor: 'var(--viola-dim)', border: '1px solid rgba(85,70,151,0.2)' }}>
      <Info className="h-4 w-4 flex-shrink-0 mt-0.5" style={{ color: 'var(--viola)' }} />
      <div className="flex-1 min-w-0 space-y-1">
        <p className="text-[12px] font-semibold" style={{ color: 'var(--ink)' }}>{titolo}</p>
        <p className="text-[11px]" style={{ color: 'var(--ink2)' }}>{frasi.join(' ')}</p>
        <button type="button" onClick={chiudi} className="text-[11px] font-bold"
          style={{ color: 'var(--viola)', background: 'transparent', border: 'none', padding: 0, cursor: 'pointer' }}>
          Ho capito
        </button>
      </div>
      <button type="button" onClick={chiudi} aria-label="Chiudi l'avviso" className="flex-shrink-0 self-start"
        style={{ color: 'var(--ink3)', background: 'transparent', border: 'none', cursor: 'pointer' }}>
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};

export default AvvisoPiuProfessioni;
