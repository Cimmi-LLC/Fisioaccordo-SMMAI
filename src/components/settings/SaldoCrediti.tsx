// I crediti in cima alle Impostazioni (revisione v5, 02/12/2026; v7,
// 03/12/2026: il saldo vero arriva dal registro dei crediti nel database,
// crediti_saldo, src/hooks/useSaldoCrediti.ts).
// Rifatto il 20/12/2026: prima il titolo era «Speso questo mese: 10 crediti» e
// non si capiva «su quanti». Ora tre numeri grandi (usati, rimasti, compresi
// nel mese), la barra, quando ripartono e i pacchetti per comprarne altri.
// Finché il registro non c'è (migrazione non applicata) si dice che arriverà,
// senza inventare un numero, come prima.
// Il costo: per post, carosello e storie col motore e il brand dello studio
// attivo, con la stessa regola della pagina Post (costiPerImpostazioni).
import React, { useEffect, useState } from 'react';
import { Coins } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { ricaricaSaldoCrediti, useSaldoCrediti } from '@/hooks/useSaldoCrediti';
import { LINK_STRIPE, PACCHETTI_CREDITI, linkConUtente } from '@/lib/abbonamento';
import { CREDITO_IN_EURO, GENERAZIONI_CON_COSTO, costiPerImpostazioni } from '@/lib/costiImmagini';
import {
  SALDO_IN_CARICAMENTO, prossimoRinnovoCrediti, quadroCrediti, rigaCreditiCorta, spiegazioneCrediti, type StatoSaldo,
} from '@/lib/crediti';
import BarraCrediti from '../BarraCrediti';
import { IMAGE_MODELS } from './ImageModelCard';

export { GENERAZIONI_CON_COSTO };

type BrandCosto = { image_model?: string | null; genome?: unknown } | null | undefined;

/** Un pacchetto di crediti col suo link di pagamento già pronto. */
export interface PacchettoConLink {
  crediti: number;
  euro: number;
  href: string;
}

const Numero: React.FC<{ etichetta: string; valore: string; nota?: string; colore?: string }> = ({ etichetta, valore, nota, colore }) => (
  <div className="rounded-lg px-3 py-2.5" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)' }}>
    <p className="text-[10px] font-black uppercase" style={{ color: 'var(--ink3)', letterSpacing: '0.06em' }}>{etichetta}</p>
    <p className="text-2xl" style={{ fontWeight: 800, lineHeight: 1.15, color: colore ?? 'var(--ink)' }}>{valore}</p>
    {nota && <p className="text-[11px]" style={{ color: 'var(--ink3)' }}>{nota}</p>}
  </div>
);

interface VistaProps {
  brand?: BrandCosto;
  saldo?: StatoSaldo;
  /** I pacchetti da comprare; vuoto = la riga non compare. */
  pacchetti?: PacchettoConLink[];
  /** «1° gennaio»: quando ripartono i crediti del mese. */
  rinnovo?: string;
  /** Al ritorno da Stripe: «Pagamento ricevuto: i crediti arrivano in pochi secondi.» */
  avviso?: string | null;
}

/**
 * Una fonte sola per i costi (revisione dei revisori, 03/12/2026): la stessa
 * regola della pagina Post, col brand attivo. Le slide disegnate dallo
 * strumento sono gratis; in post e caroselli si paga la sola immagine di
 * copertina, quando la crea il modello (dal 24/12/2026).
 */
export const SaldoCreditiVista: React.FC<VistaProps> = ({
  brand, saldo = SALDO_IN_CARICAMENTO, pacchetti = [], rinnovo = prossimoRinnovoCrediti(), avviso = null,
}) => {
  const scelto = IMAGE_MODELS.find((m) => m.value === brand?.image_model) ?? IMAGE_MODELS[0];
  const costi = costiPerImpostazioni(brand ? { ...brand, image_model: scelto.value } : { image_model: scelto.value });
  const q = quadroCrediti(saldo);
  const allarme = !!q && (q.finiti || q.quasiFiniti);
  const colore = allarme ? '#b45309' : 'var(--viola)';
  return (
    <section
      id="crediti"
      className="rounded-xl mb-6"
      style={{ padding: '16px', backgroundColor: 'var(--surface, #fff)', border: '1.5px solid var(--line)', scrollMarginTop: 74 }}
      aria-labelledby="saldo-crediti-titolo"
      data-testid="saldo-crediti"
    >
      <div className="flex items-center gap-2 mb-3">
        <Coins className="h-4 w-4 flex-shrink-0" style={{ color: 'var(--viola)' }} aria-hidden="true" />
        <h2 id="saldo-crediti-titolo" className="text-sm" style={{ fontWeight: 800, color: 'var(--ink)' }}>
          {q ? 'I tuoi crediti' : 'Saldo crediti: arriverà con il conteggio dei crediti'}
        </h2>
      </div>

      {avviso && <p className="text-sm mb-3" style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>{avviso}</p>}

      {q ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3" data-testid="saldo-crediti-numeri">
            <Numero etichetta="Usati questo mese" valore={q.usati.toLocaleString('it-IT')} nota={q.compresi === null ? undefined : `su ${q.compresi.toLocaleString('it-IT')}`} />
            {q.rimasti === null ? (
              <Numero etichetta="Limite del mese" valore="Nessuno" nota="account amministratore" />
            ) : (
              <>
                <Numero
                  etichetta={q.rimasti === 1 ? 'Te ne resta' : 'Te ne restano'}
                  valore={q.rimasti.toLocaleString('it-IT')}
                  nota={q.comprati > 0 ? `di cui ${q.comprati.toLocaleString('it-IT')} ${q.comprati === 1 ? 'comprato' : 'comprati'}` : undefined}
                  colore={allarme ? colore : 'var(--viola)'}
                />
                <Numero etichetta="Compresi ogni mese" valore={(q.compresi ?? 0).toLocaleString('it-IT')} nota={`ripartono il ${rinnovo}`} />
              </>
            )}
          </div>
          {q.compresi !== null && (
            <div className="mb-2">
              <BarraCrediti percentuale={q.percentuale} colore={colore} etichetta={rigaCreditiCorta(q)} alta />
            </div>
          )}
          <p className="text-[13px] mb-1" style={{ color: 'var(--ink)' }} data-testid="saldo-crediti-spiegazione">
            {spiegazioneCrediti(q, rinnovo)}
          </p>
          <p className="text-[12px] mb-3" style={{ color: 'var(--ink3)' }}>
            I testi sono sempre gratis: i crediti servono solo per le immagini generate ({CREDITO_IN_EURO}).
          </p>
        </>
      ) : (
        <p className="text-[12px] mb-3" style={{ color: 'var(--ink3)' }}>
          Oggi lo strumento non tiene ancora il conto dei crediti usati, quindi qui non vedi un numero.
          I testi sono sempre gratis: i crediti servono solo per le immagini generate ({CREDITO_IN_EURO}).
        </p>
      )}

      {pacchetti.length > 0 && (
        <div className="mb-3" data-testid="saldo-crediti-pacchetti">
          <p className="text-xs mb-2" style={{ fontWeight: 700, color: 'var(--ink)' }}>
            Ti servono più crediti? Quelli comprati non scadono e si usano quando finiscono quelli del mese:
          </p>
          <div className="flex flex-wrap gap-2">
            {pacchetti.map((p) => (
              <a
                key={p.crediti}
                href={p.href}
                className="rounded-full px-3 py-1.5 text-xs font-bold"
                style={{ border: '1.5px solid hsl(var(--primary))', color: 'hsl(var(--primary))' }}
              >
                {p.crediti.toLocaleString('it-IT')} crediti a {p.euro} €
              </a>
            ))}
          </div>
        </div>
      )}

      <p className="text-[12px] mb-1.5" style={{ fontWeight: 700, color: 'var(--ink)' }}>
        Quanto costa ogni generazione con il motore di immagini di questo studio ({scelto.label}):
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
  const { user } = useAuth();
  const { activeBrand } = useActiveBrand();
  const saldo = useSaldoCrediti();
  const [avviso, setAvviso] = useState<string | null>(null);

  // Al ritorno da Stripe (?crediti=ok) i crediti arrivano pochi secondi dopo,
  // dalla funzione stripe-webhook: si rilegge il saldo un paio di volte.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('crediti') !== 'ok') return;
    setAvviso('Pagamento ricevuto: i crediti arrivano in pochi secondi.');
    const giri = [3000, 8000, 20000].map((ms) => setTimeout(() => { void ricaricaSaldoCrediti(); }, ms));
    return () => giri.forEach(clearTimeout);
  }, []);

  const pacchetti = PACCHETTI_CREDITI.flatMap((p) => {
    const href = linkConUtente(LINK_STRIPE[p.link], user?.id, user?.email);
    return href ? [{ crediti: p.crediti, euro: p.euro, href }] : [];
  });

  return <SaldoCreditiVista brand={activeBrand as BrandCosto} saldo={saldo} pacchetti={pacchetti} avviso={avviso} />;
};

export default SaldoCrediti;
