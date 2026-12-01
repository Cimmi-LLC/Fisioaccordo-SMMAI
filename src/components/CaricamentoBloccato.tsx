// Al posto della rotella senza testo quando il caricamento supera i 10 secondi
// (note revisione v4, 27/11/2026: pagine bianche per oltre 25 minuti).
import React from 'react';
import { Loader2, RefreshCw, WifiOff } from 'lucide-react';

interface Props {
  /** Il caricamento è oltre il tempo massimo: si mostra il messaggio. */
  lento: boolean;
  onRiprova: () => void;
  /** Altezza minima del riquadro (pagina intera o sezione). */
  pagina?: boolean;
}

const CaricamentoBloccato: React.FC<Props> = ({ lento, onRiprova, pagina = false }) => (
  <div
    className={`flex items-center justify-center p-6 ${pagina ? 'min-h-screen' : 'min-h-[50vh]'}`}
    style={{ backgroundColor: pagina ? 'var(--bg)' : undefined }}
    role="status"
    aria-live="polite"
  >
    {lento ? (
      <div className="max-w-sm text-center space-y-4">
        <WifiOff className="h-8 w-8 mx-auto" style={{ color: 'var(--ink3)' }} aria-hidden="true" />
        <p className="text-lg font-bold" style={{ color: 'var(--ink)' }}>Non riusciamo a collegarci, riprova</p>
        <p className="text-sm" style={{ color: 'var(--ink2)' }}>
          Il server ci sta mettendo troppo a rispondere. I tuoi dati sono al sicuro: riprova tra qualche secondo.
          Se succede ancora, controlla la connessione o scrivici.
        </p>
        <button
          type="button"
          onClick={onRiprova}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-lg font-semibold text-white"
          style={{ background: 'var(--rosa)', border: 'none', cursor: 'pointer' }}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Riprova
        </button>
      </div>
    ) : (
      <>
        <Loader2 className="h-8 w-8 animate-spin" style={{ color: 'var(--viola)' }} aria-hidden="true" />
        <span className="sr-only">Caricamento in corso</span>
      </>
    )}
  </div>
);

export default CaricamentoBloccato;
