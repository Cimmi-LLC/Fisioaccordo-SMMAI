// La riga in alto nell'app durante la prova gratuita o quando l'abbonamento
// non è attivo (11/12/2026). Niente riga con l'abbonamento attivo, per gli
// admin e finché il database non ha le funzioni nuove.
import React from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAccesso } from '@/hooks/useAccesso';
import { avvisoAccesso, linkDellAvviso } from '@/lib/abbonamento';

const BannerAbbonamento: React.FC = () => {
  const { user } = useAuth();
  const accesso = useAccesso();
  const avviso = avvisoAccesso(accesso);
  if (!avviso) return null;
  const link = linkDellAvviso(avviso, user?.id, user?.email);
  const allarme = avviso.tono === 'allarme';
  return (
    <div
      role={allarme ? 'alert' : 'status'}
      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm"
      style={{
        backgroundColor: allarme ? 'hsl(var(--destructive) / 0.08)' : 'hsl(var(--primary) / 0.06)',
        borderBottom: `1px solid ${allarme ? 'hsl(var(--destructive) / 0.3)' : 'var(--line)'}`,
        color: 'var(--ink)',
      }}
    >
      <span style={{ fontWeight: allarme ? 700 : 500 }}>{avviso.testo}</span>
      {link ? (
        <a
          href={link}
          className="rounded-full px-3 py-1 text-xs font-bold text-white"
          style={{ backgroundColor: allarme ? 'hsl(var(--destructive))' : 'hsl(var(--primary))' }}
        >
          {avviso.pulsante}
        </a>
      ) : (
        <a href="/settings" className="text-xs font-bold underline">Vai alle Impostazioni</a>
      )}
    </div>
  );
};

export default BannerAbbonamento;
