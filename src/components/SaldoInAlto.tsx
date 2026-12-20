// I crediti in alto, su ogni pagina (revisione v7, 03/12/2026; rifatto il
// 20/12/2026). Prima diceva «Speso questo mese: 10 crediti», tagliato nel menu,
// e non si capiva «su quanti». Ora: «Usati 10 su 200», la barra e quanti ne
// restano; senza limite (account amministratore) solo gli usati. Finché il
// database non ha il conteggio dei crediti non compare nulla. Porta al
// riquadro dei crediti nelle Impostazioni.
import React from 'react';
import { Link } from 'react-router-dom';
import { Coins } from 'lucide-react';
import { useSaldoCrediti } from '@/hooks/useSaldoCrediti';
import { quadroCrediti, rigaCreditiCorta, rigaRimasti, rigaUsati, type StatoSaldo } from '@/lib/crediti';
import BarraCrediti from './BarraCrediti';

/** Dove porta il clic: il riquadro dei crediti nelle Impostazioni. */
export const LINK_CREDITI = '/settings#crediti';

interface Props {
  saldo: StatoSaldo;
  /** Telefono: la pillola accanto al menu, una riga sola. */
  compatto?: boolean;
}

export const SaldoInAltoVista: React.FC<Props> = ({ saldo, compatto }) => {
  const q = quadroCrediti(saldo);
  if (!q) return null;
  const usati = rigaUsati(q);
  const rimasti = rigaRimasti(q);
  const corta = rigaCreditiCorta(q);
  const allarme = q.finiti || q.quasiFiniti;
  const colore = allarme ? '#b45309' : 'var(--viola)';
  return (
    <Link
      to={LINK_CREDITI}
      data-testid="saldo-in-alto"
      title={`${corta}. ${rimasti}.`}
      aria-label={`Crediti del mese. ${corta}. ${rimasti}. Apri il dettaglio dei crediti`}
      style={{
        display: 'flex', alignItems: compatto ? 'center' : 'flex-start', gap: 8, textDecoration: 'none',
        padding: compatto ? '0 12px' : '10px 12px', height: compatto ? 40 : undefined,
        borderRadius: 10, border: '1px solid var(--line)',
        backgroundColor: compatto ? 'var(--surface)' : 'var(--viola-dim)',
        boxShadow: compatto ? '0 2px 8px rgba(0,0,0,0.06)' : undefined,
        maxWidth: '100%', minWidth: 0,
      }}
    >
      <Coins style={{ width: 16, height: 16, color: colore, flexShrink: 0, marginTop: compatto ? 0 : 1 }} aria-hidden="true" />
      {compatto ? (
        <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
          {corta}
        </span>
      ) : (
        <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
          <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--ink3)' }}>
            Crediti del mese
          </span>
          <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--ink)', lineHeight: 1.2 }}>{usati}</span>
          {q.compresi !== null && <BarraCrediti percentuale={q.percentuale} colore={colore} etichetta={corta} />}
          <span style={{ fontSize: 11, fontWeight: 700, lineHeight: 1.3, color: allarme ? colore : q.rimasti === null ? 'var(--ink3)' : 'var(--viola)' }}>{rimasti}</span>
        </span>
      )}
    </Link>
  );
};

const SaldoInAlto: React.FC<{ compatto?: boolean }> = ({ compatto }) => {
  const saldo = useSaldoCrediti();
  return <SaldoInAltoVista saldo={saldo} compatto={compatto} />;
};

export default SaldoInAlto;
