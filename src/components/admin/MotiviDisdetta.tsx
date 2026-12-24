// Pagina Admin, scheda «Disdette» (20/12/2026): le risposte alla domanda
// «Perché vuoi disdire?», per capire cosa migliorare. In alto i numeri, sotto
// l'elenco dal più recente.
//
// Finché il database non ha la tabella (migrazione
// 20261220100000_disdetta_abbonamento.sql non applicata) una frase dice perché.
import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { ETICHETTE_ESITO, etichettaMotivo, riepilogoDisdette, type RigaDisdetta } from '@/lib/disdetta';

export const DISDETTE_NON_ANCORA_ATTIVE =
  "Le risposte si vedranno qui quando il database avrà la tabella delle disdette: l'aggiornamento è pronto ma non è ancora stato applicato.";

interface VistaProps {
  /** null mentre carica; false se la tabella non c'è ancora. */
  disponibile: boolean | null;
  righe: RigaDisdetta[];
  /** Il nome da mostrare per ogni utente (email o studio). */
  nomi?: Record<string, string>;
}

const th = 'text-left p-3 text-[11px] font-bold uppercase';
const giorno = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Rome' }) : '';
};

export const MotiviDisdettaVista: React.FC<VistaProps> = ({ disponibile, righe, nomi = {} }) => {
  if (disponibile === null) {
    return <div className="flex items-center justify-center p-10"><Loader2 className="h-6 w-6 animate-spin" style={{ color: 'var(--viola)' }} /></div>;
  }
  if (!disponibile) {
    return (
      <p role="status" className="text-[12px] font-semibold m-4 rounded-[10px]" style={{ color: '#92400e', background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.55)', padding: '10px 14px' }}>
        {DISDETTE_NON_ANCORA_ATTIVE}
      </p>
    );
  }
  const r = riepilogoDisdette(righe);
  const numeri = [
    { etichetta: 'Hanno disdetto', valore: r.disdette },
    { etichetta: 'Mese in regalo accettato', valore: r.offerteViste > 0 ? `${r.mesiRegalati} su ${r.offerteViste}` : String(r.mesiRegalati) },
    { etichetta: 'Si sono fermati prima', valore: r.inSospeso },
  ];
  return (
    <div data-testid="motivi-disdetta">
      <p className="text-[12px] p-4 pb-2" style={{ color: 'var(--ink3)' }}>
        Cosa rispondono le persone quando provano a disdire. «Mese in regalo accettato» conta chi ha visto l'offerta ed è rimasto.
      </p>
      <div className="flex flex-wrap gap-3 px-4 pb-3">
        {numeri.map((n) => (
          <div key={n.etichetta} className="rounded-[10px] px-4 py-3" style={{ border: '1.5px solid var(--line)', minWidth: 150 }}>
            <div className="text-[20px] font-black" style={{ color: 'var(--ink)' }}>{n.valore}</div>
            <div className="text-[11px]" style={{ color: 'var(--ink3)' }}>{n.etichetta}</div>
          </div>
        ))}
      </div>
      {r.motivi.length > 0 && (
        <ul className="px-4 pb-3 text-[13px]" style={{ color: 'var(--ink)', listStyle: 'none', margin: 0 }}>
          {r.motivi.map((m) => (
            <li key={m.codice} className="py-0.5"><strong>{m.quanti}</strong> · {m.etichetta}</li>
          ))}
        </ul>
      )}
      <div style={{ overflowX: 'auto' }}>
        <table className="w-full text-sm">
          <thead style={{ backgroundColor: 'var(--bg)', borderBottom: '1px solid var(--line)' }}>
            <tr>
              {['Giorno', 'Utente', 'Motivo', 'Cosa migliorare', 'Com\'è finita'].map((c) => (
                <th key={c} className={th} style={{ color: 'var(--ink3)', letterSpacing: '0.5px' }}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {righe.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-center text-[12px]" style={{ color: 'var(--ink3)' }}>Nessuno ha ancora provato a disdire dall'app</td></tr>
            ) : righe.map((riga) => (
              <tr key={riga.id} style={{ borderBottom: '1px solid var(--line)' }}>
                <td className="p-3 text-[12px] whitespace-nowrap" style={{ color: 'var(--ink3)' }}>{giorno(riga.creata_il)}</td>
                <td className="p-3 text-[12px]" style={{ color: 'var(--ink)' }}>{nomi[riga.user_id] ?? riga.user_id.slice(0, 8)}</td>
                <td className="p-3 text-[12px]" style={{ color: 'var(--ink)' }}>{etichettaMotivo(riga.motivo)}</td>
                <td className="p-3 text-[12px]" style={{ color: 'var(--ink)', maxWidth: 360 }}>{riga.dettaglio}</td>
                <td className="p-3 text-[12px]" style={{ color: 'var(--ink3)' }}>{ETICHETTE_ESITO[riga.esito] ?? riga.esito}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface Props {
  utenti: Array<{ user_id: string; email?: string; nome_business: string | null }>;
}

type ClientDisdette = {
  from: (tabella: string) => {
    select: (colonne: string) => {
      order: (colonna: string, opzioni: { ascending: boolean }) => {
        limit: (n: number) => PromiseLike<{ data: RigaDisdetta[] | null; error: unknown }>;
      };
    };
  };
};

const MotiviDisdetta: React.FC<Props> = ({ utenti }) => {
  const [disponibile, setDisponibile] = useState<boolean | null>(null);
  const [righe, setRighe] = useState<RigaDisdetta[]>([]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const { data, error } = await (supabase as unknown as ClientDisdette)
          .from('abbonamento_disdette')
          .select('id, user_id, motivo, dettaglio, offerta_mostrata, esito, creata_il')
          .order('creata_il', { ascending: false })
          .limit(500);
        if (!vivo) return;
        if (error) { setDisponibile(false); return; }
        setRighe(data ?? []);
        setDisponibile(true);
      } catch {
        if (vivo) setDisponibile(false);
      }
    })();
    return () => { vivo = false; };
  }, []);

  const nomi: Record<string, string> = {};
  for (const u of utenti) nomi[u.user_id] = u.email || u.nome_business || u.user_id.slice(0, 8);
  return <MotiviDisdettaVista disponibile={disponibile} righe={righe} nomi={nomi} />;
};

export default MotiviDisdetta;
