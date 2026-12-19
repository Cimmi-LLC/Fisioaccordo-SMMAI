// Catene e centri con più sedi (19/12/2026): quando il sito dichiara più
// sedi, chi usa l'app dice qual è la sua. Nel Brand Kit entrano solo città,
// indirizzo, telefono e orari di quella: prima si prendeva la prima sede
// scritta sul sito, anche se era un altro centro.
import React, { useState } from 'react';
import { nomeSede, type SedeSito } from '@/lib/brand/datiDelSito';

interface Props {
  sedi: SedeSito[] | null | undefined;
  /** La sede scelta (posto nell'elenco), o null se non è scelta. */
  scelta: number | null;
  onScelta: (indice: number | null) => void;
  /** Nome del gruppo di opzioni: diverso se nella pagina ce n'è più d'uno. */
  nome?: string;
}

const SceltaSede: React.FC<Props> = ({ sedi, scelta, onScelta, nome = 'sede-del-sito' }) => {
  // «Nessuna di queste» è una scelta fatta: l'avviso giallo si spegne.
  const [nessuna, setNessuna] = useState(false);
  if (!Array.isArray(sedi) || sedi.length < 2) return null;
  const daScegliere = scelta == null && !nessuna;
  return (
    <fieldset
      data-testid="scelta-sede"
      data-da-scegliere={daScegliere ? 'si' : 'no'}
      className="rounded-xl p-3 space-y-2"
      style={{
        border: daScegliere ? '1.5px solid #f59e0b' : '1px solid var(--line)',
        backgroundColor: daScegliere ? 'rgba(245,158,11,0.1)' : 'var(--bg)',
      }}
    >
      <legend className="text-[12px] font-bold px-1" style={{ color: 'var(--ink)' }}>
        Il sito ha {sedi.length} sedi. Qual è la tua?
      </legend>
      <p className="text-[11px]" style={{ color: 'var(--ink2)' }}>
        Nei contenuti metto solo città, indirizzo, telefono e orari della sede che scegli.
      </p>
      {sedi.map((sede, i) => (
        <label key={`${i}-${sede.indirizzo}`} className="flex items-start gap-2 text-[12px] cursor-pointer" style={{ color: 'var(--ink)', overflowWrap: 'anywhere' }}>
          <input type="radio" name={nome} checked={scelta === i} onChange={() => { setNessuna(false); onScelta(i); }} className="mt-0.5 flex-shrink-0" />
          <span>{nomeSede(sede)}</span>
        </label>
      ))}
      <label className="flex items-start gap-2 text-[12px] cursor-pointer" style={{ color: 'var(--ink2)' }}>
        <input type="radio" name={nome} checked={scelta == null && nessuna} onChange={() => { setNessuna(true); onScelta(null); }} className="mt-0.5 flex-shrink-0" />
        <span>Nessuna di queste: città e indirizzo li scrivo io</span>
      </label>
    </fieldset>
  );
};

export default SceltaSede;
