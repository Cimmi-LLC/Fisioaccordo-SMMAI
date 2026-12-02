// Crediti in cima alle Impostazioni (revisione v5, 02/12/2026, sezione 9:
// «saldo in alto e costo mostrato prima di generare, come già scritto nella
// v4»). Il saldo NON esiste nei dati (nessuna tabella o colonna di crediti nel
// database al 02/12/2026): si dice che arriverà, senza inventare un numero.
// Il costo sì: per post, carosello e storie col motore dello studio attivo.
import React from 'react';
import { Coins } from 'lucide-react';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { EURO_PER_CREDITO, costoStimato, inEuro } from '@/lib/costiImmagini';
import { IMAGE_MODELS } from './ImageModelCard';

/** Le generazioni di cui si mostra il costo, con quante immagini fanno. */
export const GENERAZIONI_CON_COSTO = [
  { cosa: 'Un post con un\'immagine', immagini: 1 },
  { cosa: 'Un carosello da 6 slide', immagini: 6 },
  { cosa: '5 storie con immagine', immagini: 5 },
] as const;

export const SaldoCreditiVista: React.FC<{ motore?: string | null }> = ({ motore }) => {
  const scelto = IMAGE_MODELS.find((m) => m.value === motore) ?? IMAGE_MODELS[0];
  return (
    <section
      className="rounded-xl mb-6"
      style={{ padding: '14px 16px', backgroundColor: 'var(--surface, #fff)', border: '1px solid var(--line)' }}
      aria-labelledby="saldo-crediti-titolo"
      data-testid="saldo-crediti"
    >
      <div className="flex items-center gap-2 mb-1">
        <Coins className="h-4 w-4 flex-shrink-0" style={{ color: 'var(--viola)' }} aria-hidden="true" />
        <h2 id="saldo-crediti-titolo" className="text-[13px] font-black" style={{ color: 'var(--ink)' }}>
          Saldo crediti: arriverà con il conteggio dei crediti
        </h2>
      </div>
      <p className="text-[12px] mb-2" style={{ color: 'var(--ink3)' }}>
        Oggi lo strumento non tiene ancora il conto dei crediti usati, quindi qui non vedi un numero. Intanto ecco quanto costa ogni generazione
        con il motore di immagini di questo studio ({scelto.label}, 1 credito = {inEuro(EURO_PER_CREDITO)}):
      </p>
      <ul className="text-[12px] space-y-0.5" style={{ color: 'var(--ink)' }}>
        {GENERAZIONI_CON_COSTO.map((g) => (
          <li key={g.cosa}>{g.cosa}: <strong className="whitespace-nowrap">{costoStimato(scelto.value, g.immagini).testo}</strong></li>
        ))}
      </ul>
      <p className="text-[11px] mt-1.5" style={{ color: 'var(--ink3)' }}>
        Il motore si cambia in Account, alla voce «Generatore di immagini».
      </p>
    </section>
  );
};

const SaldoCrediti: React.FC = () => {
  const { activeBrand } = useActiveBrand();
  return <SaldoCreditiVista motore={(activeBrand as { image_model?: string } | null)?.image_model} />;
};

export default SaldoCrediti;
