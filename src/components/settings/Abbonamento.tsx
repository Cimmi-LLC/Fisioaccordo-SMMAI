// Abbonamento nelle Impostazioni (11/12/2026): stato della prova o
// dell'abbonamento e pulsante per attivarlo su Stripe. Dal 20/12/2026 i
// pacchetti di crediti stanno nel riquadro dei crediti (SaldoCrediti).
// Al ritorno da Stripe (?abbonamento=ok) si rilegge lo stato: il pagamento
// arriva all'app pochi secondi dopo, dalla funzione stripe-webhook.
// Dal 20/12/2026 si disdice da qui, con un pulsante (Disdetta.tsx); se il
// server non è pronto resta la riga con l'email.
import React, { useEffect, useState } from 'react';
import { CreditCard } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAccesso } from '@/hooks/useAccesso';
import { ricaricaSaldoCrediti } from '@/hooks/useSaldoCrediti';
import { chiamaDisdetta, useDisdetta } from '@/hooks/useDisdetta';
import {
  CREDITI_COMPRESI_MESE, GIORNI_PROVA, LINK_STRIPE, PREZZO_MESE_EURO,
  giorniDiProva, linkConUtente, linkPortale, type StatoAccesso,
} from '@/lib/abbonamento';
import { testoFatto } from '@/lib/disdetta';
import { FinestraDisdetta, RigaDisdetta } from '@/components/settings/Disdetta';

/** `disdetto`: l'abbonamento è già disdetto e lo dice la riga della disdetta. */
function descrizione(s: StatoAccesso, disdetto = false): string | null {
  if (s.stato !== 'pronto') return null;
  switch (s.motivo) {
    case 'admin': return 'Account amministratore: nessun abbonamento da pagare.';
    case 'esente': return 'Il tuo account non paga l\'abbonamento.';
    case 'abbonamento': {
      if (disdetto) return null;
      const fine = s.periodoFine ? new Date(s.periodoFine).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }) : null;
      return `Abbonamento attivo${fine ? `, si rinnova il ${fine}` : ''}.`;
    }
    case 'pagamento_in_corso':
      return 'Pagamento in elaborazione: con l\'addebito SEPA servono alcuni giorni. Intanto puoi usare l\'app.';
    case 'prova': {
      const g = giorniDiProva(s.provaFine);
      return `Sei nella prova gratuita: ${g <= 1 ? 'oggi è l\'ultimo giorno' : `ti restano ${g} giorni`}.`;
    }
    case 'prova_finita': return 'La prova gratuita è finita: per generare e pubblicare attiva l\'abbonamento.';
    case 'pagamento_fallito': return 'L\'ultimo pagamento non è andato a buon fine: generazioni e pubblicazioni sono ferme finché non lo aggiorni.';
    case 'abbonamento_chiuso': return 'L\'abbonamento non è attivo: per generare e pubblicare riattivalo.';
  }
}

const Abbonamento: React.FC = () => {
  const { user } = useAuth();
  const accesso = useAccesso();
  const [ritorno, setRitorno] = useState<string | null>(null);
  const disdetta = useDisdetta(accesso.stato === 'pronto');
  const [finestra, setFinestra] = useState(false);
  const [riattivando, setRiattivando] = useState(false);
  const [notaDisdetta, setNotaDisdetta] = useState<string | null>(null);

  const rileggi = () => { disdetta.ricarica(); accesso.ricarica(); };
  const riattiva = async () => {
    setRiattivando(true);
    setNotaDisdetta(null);
    const r = await chiamaDisdetta({ azione: 'annulla' });
    setRiattivando(false);
    setNotaDisdetta(r.ok ? testoFatto({ esito: 'annullata' }).testo : r.messaggio);
    rileggi();
  };

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('abbonamento') !== 'ok') return;
    setRitorno('Pagamento ricevuto: l\'abbonamento si attiva in pochi secondi.');
    // Il pagamento arriva dalla funzione stripe-webhook: si rilegge un paio di volte.
    const giri = [3000, 8000, 20000].map((ms) => setTimeout(() => { accesso.ricarica(); void ricaricaSaldoCrediti(); }, ms));
    return () => giri.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const testo = descrizione(accesso, Boolean(disdetta.disdettaDal));
  const attivo = accesso.stato === 'pronto' && (accesso.motivo === 'abbonamento' || accesso.motivo === 'pagamento_in_corso' || accesso.motivo === 'admin' || accesso.motivo === 'esente');
  const linkAbbonamento = linkConUtente(LINK_STRIPE.abbonamento, user?.id, user?.email);
  const fallito = accesso.stato === 'pronto' && accesso.motivo === 'pagamento_fallito';
  const linkGestione = linkPortale(user?.email);

  return (
    <section
      aria-label="Abbonamento"
      className="mb-6 rounded-xl p-4"
      style={{ border: '1.5px solid var(--line)', backgroundColor: 'var(--card, #fff)' }}
    >
      <div className="flex items-center gap-2 mb-2">
        <CreditCard className="h-4 w-4" style={{ color: 'hsl(var(--primary))' }} />
        <h2 className="text-sm" style={{ fontWeight: 800, color: 'var(--ink)' }}>Abbonamento</h2>
      </div>

      {ritorno && <p className="text-sm mb-2" style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>{ritorno}</p>}
      {testo && <p className="text-sm mb-3" style={{ color: 'var(--ink)' }}>{testo}</p>}

      <p className="text-xs mb-3" style={{ color: 'var(--ink3)' }}>
        Abbonamento base: {PREZZO_MESE_EURO} € al mese, con {CREDITI_COMPRESI_MESE} crediti al mese compresi
        (1 credito = 0,10 €; i testi sono gratis, si pagano solo le immagini generate).
        I primi {GIORNI_PROVA} giorni sono gratis, senza carta.
      </p>

      {fallito && (
        <div className="mb-3">
          {linkGestione ? (
            <a
              href={linkGestione}
              className="inline-block rounded-full px-4 py-2 text-sm font-bold text-white"
              style={{ backgroundColor: 'hsl(var(--destructive))' }}
            >
              Aggiorna il pagamento
            </a>
          ) : (
            <p className="text-xs" style={{ color: 'var(--ink3)' }}>Scrivici e ti mandiamo il link per aggiornare il pagamento.</p>
          )}
        </div>
      )}

      {!attivo && !fallito && linkAbbonamento && (
        <div className="mb-3">
          <a
            href={linkAbbonamento}
            className="inline-block rounded-full px-4 py-2 text-sm font-bold text-white"
            style={{ backgroundColor: 'hsl(var(--primary))' }}
          >
            Attiva l'abbonamento ({PREZZO_MESE_EURO} € al mese)
          </a>
          <p className="text-xs mt-2" style={{ color: 'var(--ink3)' }}>
            Sei cliente FisioAccordo? Nella pagina di pagamento inserisci il codice che ti abbiamo dato: l'abbonamento base è compreso.
          </p>
        </div>
      )}

      {(attivo || fallito) && (
        <RigaDisdetta
          stato={disdetta}
          linkGestione={attivo ? linkGestione : null}
          conEmail={attivo}
          inCorso={riattivando}
          messaggio={notaDisdetta}
          onDisdici={() => { setNotaDisdetta(null); setFinestra(true); }}
          onRiattiva={() => { void riattiva(); }}
        />
      )}
      {finestra && (
        <FinestraDisdetta aperta stato={disdetta} onChiudi={() => setFinestra(false)} onFatto={rileggi} />
      )}
    </section>
  );
};

export default Abbonamento;
