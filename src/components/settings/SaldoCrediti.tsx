// Crediti in cima alle Impostazioni (revisione v5, 02/12/2026, sezione 9:
// «saldo in alto e costo mostrato prima di generare, come già scritto nella
// v4»). Il saldo NON esiste nei dati (nessuna tabella o colonna di crediti nel
// database al 02/12/2026): si dice che arriverà, senza inventare un numero.
// Il costo sì: per post, carosello e storie col motore e il brand dello
// studio attivo, con la stessa regola della pagina Post (costiPerImpostazioni).
import React from 'react';
import { Coins } from 'lucide-react';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { EURO_PER_CREDITO, GENERAZIONI_CON_COSTO, costiPerImpostazioni, inEuro } from '@/lib/costiImmagini';
import { IMAGE_MODELS } from './ImageModelCard';

export { GENERAZIONI_CON_COSTO };

type BrandCosto = { image_model?: string | null; genome?: unknown } | null | undefined;

/**
 * Una fonte sola per i costi (revisione dei revisori, 03/12/2026): la stessa
 * regola della pagina Post, col brand attivo. Le slide disegnate dallo
 * strumento sono gratis; paga solo il brand del pilota, che usa ancora il
 * modello delle immagini.
 */
export const SaldoCreditiVista: React.FC<{ brand?: BrandCosto }> = ({ brand }) => {
  const scelto = IMAGE_MODELS.find((m) => m.value === brand?.image_model) ?? IMAGE_MODELS[0];
  const costi = costiPerImpostazioni(brand ? { ...brand, image_model: scelto.value } : { image_model: scelto.value });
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
        {costi.map((g) => (
          <li key={g.cosa}>{g.cosa}: <strong>{g.testo}</strong></li>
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
  return <SaldoCreditiVista brand={activeBrand as BrandCosto} />;
};

export default SaldoCrediti;
