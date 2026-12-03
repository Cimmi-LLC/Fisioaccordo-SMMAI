// Il saldo dei crediti in alto, su ogni pagina (revisione v7, 03/12/2026):
// «Saldo: X crediti» quando c'è il tetto del mese, «Speso questo mese: X
// crediti» quando non c'è. Finché il database non ha il conteggio dei crediti
// non compare nulla, come prima. Porta alle Impostazioni, dove c'è il dettaglio.
import React from 'react';
import { Link } from 'react-router-dom';
import { Coins } from 'lucide-react';
import { useSaldoCrediti } from '@/hooks/useSaldoCrediti';
import { dettaglioSaldo, testoSaldo, type StatoSaldo } from '@/lib/crediti';

interface Props {
  saldo: StatoSaldo;
  /** Telefono: la pillola accanto al menu, una riga sola. */
  compatto?: boolean;
}

export const SaldoInAltoVista: React.FC<Props> = ({ saldo, compatto }) => {
  const testo = testoSaldo(saldo);
  if (!testo) return null;
  const dettaglio = dettaglioSaldo(saldo);
  const superato = saldo.stato === 'pronto' && saldo.tetto !== null && saldo.speso > saldo.tetto;
  const colore = superato ? '#b45309' : 'var(--viola)';
  return (
    <Link
      to="/settings"
      data-testid="saldo-in-alto"
      title={dettaglio ? `${testo}. ${dettaglio}.` : testo}
      aria-label={dettaglio ? `${testo}. ${dettaglio}. Apri le Impostazioni` : `${testo}. Apri le Impostazioni`}
      style={{
        display: 'flex', alignItems: 'center', gap: 8, textDecoration: 'none',
        padding: compatto ? '0 12px' : '9px 12px', height: compatto ? 40 : undefined,
        borderRadius: 10, border: '1px solid var(--line)',
        backgroundColor: compatto ? 'var(--surface)' : 'var(--viola-dim)',
        boxShadow: compatto ? '0 2px 8px rgba(0,0,0,0.06)' : undefined,
        maxWidth: '100%', minWidth: 0,
      }}
    >
      <Coins style={{ width: 16, height: 16, color: colore, flexShrink: 0 }} aria-hidden="true" />
      <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {testo}
        </span>
        {!compatto && dettaglio && (
          <span style={{ fontSize: 11, fontWeight: 600, color: superato ? colore : 'var(--ink3)' }}>{dettaglio}</span>
        )}
      </span>
    </Link>
  );
};

const SaldoInAlto: React.FC<{ compatto?: boolean }> = ({ compatto }) => {
  const saldo = useSaldoCrediti();
  return <SaldoInAltoVista saldo={saldo} compatto={compatto} />;
};

export default SaldoInAlto;
