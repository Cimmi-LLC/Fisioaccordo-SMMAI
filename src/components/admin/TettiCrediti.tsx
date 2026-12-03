// Pagina Admin, scheda «Crediti» (revisione v7, 03/12/2026): per ogni utente
// i crediti spesi nel mese e il tetto mensile, che imposta solo l'admin.
// Vuoto = nessun tetto. Il tetto non blocca le generazioni: chi lo supera
// vede un avviso prima di generare.
//
// Finché il database non ha il conteggio dei crediti (migrazione
// 20261203120000_crediti_registro.sql non applicata) i campi sono disattivati
// e una frase dice perché.
import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { messaggioErrore } from '@/lib/errors';
import { leggiElencoCrediti, leggiTetto, nCrediti, type RigaCreditiAdmin } from '@/lib/crediti';

export const TETTO_NON_ANCORA_ATTIVO =
  "Il tetto si potrà impostare quando il database avrà il conteggio dei crediti: l'aggiornamento è pronto ma non è ancora stato applicato.";

type StatoRiga = { bozza: string; errore?: string | null; salvando?: boolean; salvato?: boolean };

interface VistaProps {
  /** null mentre carica; false se il conteggio dei crediti non c'è ancora. */
  disponibile: boolean | null;
  righe: RigaCreditiAdmin[];
  stati?: Record<string, StatoRiga>;
  onCambia?: (userId: string, testo: string) => void;
  onSalva?: (userId: string) => void;
}

const th = 'text-left p-3 text-[11px] font-bold uppercase';

export const TettiCreditiVista: React.FC<VistaProps> = ({ disponibile, righe, stati = {}, onCambia, onSalva }) => {
  if (disponibile === null) {
    return <div className="flex items-center justify-center p-10"><Loader2 className="h-6 w-6 animate-spin" style={{ color: 'var(--viola)' }} /></div>;
  }
  return (
    <div data-testid="tetti-crediti">
      <p className="text-[12px] p-4 pb-2" style={{ color: 'var(--ink3)' }}>
        Crediti usati da ogni utente dal 1° del mese e tetto mensile. Lascia vuoto per nessun tetto. Il tetto non blocca: chi lo supera vede un avviso prima di generare.
      </p>
      {!disponibile && (
        <p role="status" className="text-[12px] font-semibold mx-4 mb-3 rounded-[10px]" style={{ color: '#92400e', background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.55)', padding: '10px 14px' }}>
          {TETTO_NON_ANCORA_ATTIVO}
        </p>
      )}
      <div style={{ overflowX: 'auto' }}>
        <table className="w-full text-sm">
          <thead style={{ backgroundColor: 'var(--bg)', borderBottom: '1px solid var(--line)' }}>
            <tr>
              <th className={th} style={{ color: 'var(--ink3)', letterSpacing: '0.5px' }}>Utente</th>
              <th className={th} style={{ color: 'var(--ink3)', letterSpacing: '0.5px' }}>Studi</th>
              <th className={th} style={{ color: 'var(--ink3)', letterSpacing: '0.5px' }}>Speso questo mese</th>
              <th className={th} style={{ color: 'var(--ink3)', letterSpacing: '0.5px' }}>Tetto mensile</th>
            </tr>
          </thead>
          <tbody>
            {righe.length === 0 ? (
              <tr><td colSpan={4} className="p-6 text-center text-[12px]" style={{ color: 'var(--ink3)' }}>Nessun utente</td></tr>
            ) : righe.map((r) => {
              const st = stati[r.user_id] ?? { bozza: r.tetto_mensile == null ? '' : String(r.tetto_mensile) };
              const idCampo = `tetto-${r.user_id}`;
              const oltre = r.tetto_mensile !== null && r.speso_mese > r.tetto_mensile;
              return (
                <tr key={r.user_id} style={{ borderBottom: '1px solid var(--line)' }}>
                  <td className="p-3 text-[12px]" style={{ color: 'var(--ink)' }}>
                    {r.email || <span className="font-mono text-[10px]" style={{ color: 'var(--ink3)' }}>{r.user_id.slice(0, 8)}…</span>}
                  </td>
                  <td className="p-3 text-[12px]" style={{ color: 'var(--ink2)' }}>{r.studi || '—'}</td>
                  <td className="p-3 text-[12px] font-semibold" style={{ color: oltre ? '#b45309' : 'var(--ink)' }}>
                    {disponibile ? nCrediti(r.speso_mese) : '—'}
                    {oltre && <span className="block text-[11px] font-normal">oltre il tetto</span>}
                  </td>
                  <td className="p-3 text-[12px]">
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <label htmlFor={idCampo} className="sr-only">Tetto mensile in crediti per {r.email || r.studi || 'questo utente'}</label>
                      <input
                        id={idCampo}
                        inputMode="numeric"
                        value={st.bozza}
                        placeholder="nessun tetto"
                        disabled={!disponibile || st.salvando}
                        title={!disponibile ? TETTO_NON_ANCORA_ATTIVO : undefined}
                        onChange={(e) => onCambia?.(r.user_id, e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') onSalva?.(r.user_id); }}
                        style={{ fontSize: 12, padding: '5px 8px', border: '1px solid var(--line)', borderRadius: 6, width: 110, background: 'var(--bg)', opacity: disponibile ? 1 : 0.6 }}
                      />
                      <button
                        type="button"
                        onClick={() => onSalva?.(r.user_id)}
                        disabled={!disponibile || st.salvando}
                        style={{ fontSize: 11, fontWeight: 700, padding: '5px 10px', border: 'none', borderRadius: 6, color: '#fff', background: 'var(--viola)', cursor: disponibile ? 'pointer' : 'not-allowed', opacity: disponibile ? 1 : 0.5 }}
                      >
                        {st.salvando ? 'Salvo…' : 'Salva'}
                      </button>
                      {st.salvato && <span className="text-[11px]" style={{ color: '#15803d' }}>Salvato</span>}
                    </div>
                    {st.errore && <span role="alert" className="block text-[11px] mt-1" style={{ color: 'var(--rosa)' }}>{st.errore}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface Props {
  /** Gli utenti che la pagina Admin conosce già: si mostrano anche senza il conteggio dei crediti. */
  utentiDiRiserva: Array<{ user_id: string; nome_business: string | null }>;
}

const TettiCrediti: React.FC<Props> = ({ utentiDiRiserva }) => {
  const [disponibile, setDisponibile] = useState<boolean | null>(null);
  const [righe, setRighe] = useState<RigaCreditiAdmin[]>([]);
  const [stati, setStati] = useState<Record<string, StatoRiga>>({});

  const carica = useCallback(async () => {
    let esito: ReturnType<typeof leggiElencoCrediti>;
    try {
      esito = leggiElencoCrediti(await (supabase as any).rpc('crediti_admin_elenco'));
    } catch {
      esito = { disponibile: false, righe: [] };
    }
    if (!esito.disponibile) {
      // Gli utenti dalla lista della pagina Admin, uno per riga.
      const perUtente = new Map<string, string[]>();
      for (const u of utentiDiRiserva) {
        const studi = perUtente.get(u.user_id) ?? [];
        if (u.nome_business) studi.push(u.nome_business);
        perUtente.set(u.user_id, studi);
      }
      esito = {
        disponibile: false,
        righe: [...perUtente].map(([user_id, studi]) => ({ user_id, email: null, studi: studi.join(', ') || null, speso_mese: 0, tetto_mensile: null })),
      };
    }
    setRighe(esito.righe);
    setStati(Object.fromEntries(esito.righe.map((r) => [r.user_id, { bozza: r.tetto_mensile == null ? '' : String(r.tetto_mensile) }])));
    setDisponibile(esito.disponibile);
  }, [utentiDiRiserva]);

  useEffect(() => { carica(); }, [carica]);

  const aggiorna = (userId: string, parte: Partial<StatoRiga>) =>
    setStati((p) => ({ ...p, [userId]: { ...(p[userId] ?? { bozza: '' }), ...parte } }));

  const salva = async (userId: string) => {
    const letto = leggiTetto(stati[userId]?.bozza ?? '');
    if ('errore' in letto) { aggiorna(userId, { errore: letto.errore, salvato: false }); return; }
    aggiorna(userId, { salvando: true, errore: null, salvato: false });
    const { error } = await (supabase as any).rpc('crediti_imposta_tetto', { p_user_id: userId, p_tetto: letto.tetto });
    if (error) {
      aggiorna(userId, { salvando: false, errore: messaggioErrore(error, 'Il tetto non si è salvato. Riprova tra poco.') });
      return;
    }
    setRighe((p) => p.map((r) => (r.user_id === userId ? { ...r, tetto_mensile: letto.tetto } : r)));
    aggiorna(userId, { salvando: false, salvato: true, bozza: letto.tetto == null ? '' : String(letto.tetto) });
  };

  return (
    <TettiCreditiVista
      disponibile={disponibile}
      righe={righe}
      stati={stati}
      onCambia={(id, testo) => aggiorna(id, { bozza: testo, errore: null, salvato: false })}
      onSalva={salva}
    />
  );
};

export default TettiCrediti;
