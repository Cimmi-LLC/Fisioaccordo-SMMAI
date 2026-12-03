// Crediti in cima alle Impostazioni (revisione v5, 02/12/2026, sezione 9:
// «saldo in alto e costo mostrato prima di generare, come già scritto nella
// v4»). Revisione v7 (03/12/2026): il saldo vero arriva dal registro dei
// crediti nel database (crediti_saldo, src/hooks/useSaldoCrediti.ts): «Saldo:
// X crediti» col tetto del mese, «Speso questo mese: X crediti» senza. Finché
// il registro non c'è (migrazione non applicata) si dice che arriverà, senza
// inventare un numero, come prima.
// Il costo: per post, carosello e storie col motore e il brand dello studio
// attivo, con la stessa regola della pagina Post (costiPerImpostazioni).
import React from 'react';
import { Coins } from 'lucide-react';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { useSaldoCrediti } from '@/hooks/useSaldoCrediti';
import { EURO_PER_CREDITO, GENERAZIONI_CON_COSTO, costiPerImpostazioni, inEuro } from '@/lib/costiImmagini';
import { SALDO_IN_CARICAMENTO, creditiRimasti, nCrediti, testoSaldo, type StatoSaldo } from '@/lib/crediti';
import { IMAGE_MODELS } from './ImageModelCard';

export { GENERAZIONI_CON_COSTO };

type BrandCosto = { image_model?: string | null; genome?: unknown } | null | undefined;

/**
 * Una fonte sola per i costi (revisione dei revisori, 03/12/2026): la stessa
 * regola della pagina Post, col brand attivo. Le slide disegnate dallo
 * strumento sono gratis; paga solo il brand del pilota, che usa ancora il
 * modello delle immagini.
 */
/** Le due frasi sotto il titolo quando il saldo c'è. */
function spiegazioneSaldo(s: Extract<StatoSaldo, { stato: 'pronto' }>): string {
  if (s.tetto === null) {
    return `Dal 1° del mese hai usato ${nCrediti(s.speso)}. Non c'è un tetto mensile: il conteggio riparte ogni mese.`;
  }
  const oltre = s.speso - s.tetto;
  return oltre > 0
    ? `Questo mese hai usato ${nCrediti(s.speso)} su un tetto di ${s.tetto}: sei oltre di ${nCrediti(oltre)}. Puoi continuare a generare; il conteggio riparte il 1° del mese.`
    : `Questo mese hai usato ${nCrediti(s.speso)} su un tetto di ${s.tetto}: te ne ${creditiRimasti(s) === 1 ? 'resta' : 'restano'} ${nCrediti(creditiRimasti(s) ?? 0)}. Il conteggio riparte il 1° del mese.`;
}

export const SaldoCreditiVista: React.FC<{ brand?: BrandCosto; saldo?: StatoSaldo }> = ({ brand, saldo = SALDO_IN_CARICAMENTO }) => {
  const scelto = IMAGE_MODELS.find((m) => m.value === brand?.image_model) ?? IMAGE_MODELS[0];
  const costi = costiPerImpostazioni(brand ? { ...brand, image_model: scelto.value } : { image_model: scelto.value });
  const titolo = testoSaldo(saldo);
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
          {titolo ?? 'Saldo crediti: arriverà con il conteggio dei crediti'}
        </h2>
      </div>
      {saldo.stato === 'pronto' ? (
        <>
          <p className="text-[12px] mb-1" style={{ color: 'var(--ink3)' }} data-testid="saldo-crediti-spiegazione">
            {spiegazioneSaldo(saldo)}
          </p>
          <p className="text-[12px] mb-2" style={{ color: 'var(--ink3)' }}>
            Quanto costa ogni generazione con il motore di immagini di questo studio ({scelto.label}, 1 credito = {inEuro(EURO_PER_CREDITO)}):
          </p>
        </>
      ) : (
        <p className="text-[12px] mb-2" style={{ color: 'var(--ink3)' }}>
          Oggi lo strumento non tiene ancora il conto dei crediti usati, quindi qui non vedi un numero. Intanto ecco quanto costa ogni generazione
          con il motore di immagini di questo studio ({scelto.label}, 1 credito = {inEuro(EURO_PER_CREDITO)}):
        </p>
      )}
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
  const saldo = useSaldoCrediti();
  return <SaldoCreditiVista brand={activeBrand as BrandCosto} saldo={saldo} />;
};

export default SaldoCrediti;
