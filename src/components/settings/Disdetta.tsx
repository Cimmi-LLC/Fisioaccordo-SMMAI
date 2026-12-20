// Disdetta dell'abbonamento dalle Impostazioni (20/12/2026).
//
// Decisione del titolare: per disdire basta un pulsante e una domanda sul
// motivo («per darci la possibilità di migliorare»); la prima volta che uno
// prova a disdire gli si offre un mese in regalo; poi si disdice in due clic.
//
// Tre pezzi:
// - RigaDisdetta: la riga in fondo al riquadro «Abbonamento» (pulsante
//   «Disdici», oppure «già disdetto, riattiva», oppure l'email di prima se il
//   server non è pronto);
// - PassiDisdetta: quello che si legge nella finestra, passo per passo;
// - FinestraDisdetta: la finestra, che fa le chiamate.
import React, { useState } from 'react';
import { Gift, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EMAIL_DISDETTA } from '@/lib/abbonamento';
import {
  DETTAGLIO_MASSIMO, MOTIVI_DISDETTA, cosaSuccede, giornoLungo, leggiEsito, testoFatto, testoOfferta,
  type CodiceMotivo, type EsitoDisdetta, type StatoDisdetta,
} from '@/lib/disdetta';
import { chiamaDisdetta } from '@/hooks/useDisdetta';

export type Passo = 'motivo' | 'offerta' | 'conferma' | 'fatto';

const pulsante = 'inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-bold disabled:opacity-50';
const pieno = (colore: string): React.CSSProperties => ({ backgroundColor: colore, color: '#fff', border: 'none', cursor: 'pointer' });
const vuoto: React.CSSProperties = { backgroundColor: 'transparent', color: 'var(--ink)', border: '1.5px solid var(--line)', cursor: 'pointer' };
const ROSSO = 'hsl(var(--destructive))';
const VIOLA = 'hsl(var(--primary))';

// ── La riga nel riquadro «Abbonamento» ────────────────────────────────────

interface RigaProps {
  stato: StatoDisdetta;
  /** Il link «Carta e fatture», se c'è. */
  linkGestione: string | null;
  /** Mostra l'email di prima quando il server non è pronto (solo a chi è abbonato). */
  conEmail: boolean;
  inCorso?: boolean;
  messaggio?: string | null;
  onDisdici?: () => void;
  onRiattiva?: () => void;
}

export const RigaDisdetta: React.FC<RigaProps> = ({ stato, linkGestione, conEmail, inCorso = false, messaggio = null, onDisdici, onRiattiva }) => {
  const gestione = linkGestione && (
    <a href={linkGestione} className="underline" style={{ color: 'var(--ink3)' }}>Carta e fatture dell'abbonamento</a>
  );
  const fine = giornoLungo(stato.disdettaDal);

  if (stato.configurato && stato.disdettaDal) {
    return (
      <div className="mt-3" data-testid="disdetta-in-corso">
        <p className="text-sm mb-2" style={{ color: 'var(--ink)' }}>
          <strong>Abbonamento disdetto.</strong> Resta attivo fino al {fine}, poi si chiude e non paghi più niente.
        </p>
        <button type="button" className={pulsante} style={pieno(VIOLA)} disabled={inCorso} onClick={onRiattiva}>
          {inCorso && <Loader2 className="h-4 w-4 animate-spin" />}
          Riattiva l'abbonamento
        </button>
        {messaggio && <p role="status" className="text-xs mt-2" style={{ color: 'var(--ink)' }}>{messaggio}</p>}
        {gestione && <p className="text-xs mt-3" style={{ color: 'var(--ink3)' }}>{gestione}</p>}
      </div>
    );
  }

  if (stato.configurato && stato.abbonato) {
    return (
      <p className="text-xs mt-3" style={{ color: 'var(--ink3)' }}>
        {gestione}
        {gestione && ' · '}
        <button
          type="button"
          onClick={onDisdici}
          className="underline"
          style={{ color: 'var(--ink3)', background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit' }}
        >
          Disdici l'abbonamento
        </button>
        {messaggio && <span role="status" className="block mt-2" style={{ color: 'var(--ink)' }}>{messaggio}</span>}
      </p>
    );
  }

  if (!gestione && !(conEmail && !stato.configurato)) return null;
  return (
    <p className="text-xs mt-3" style={{ color: 'var(--ink3)' }}>
      {gestione}
      {conEmail && !stato.configurato && (
        <>
          {gestione && ' · '}
          Per disdire scrivi a{' '}
          <a href={`mailto:${EMAIL_DISDETTA}?subject=Disdetta%20Social%20Manager%20AI`} className="underline" style={{ color: 'var(--ink3)' }}>
            {EMAIL_DISDETTA}
          </a>
        </>
      )}
    </p>
  );
};

// ── Quello che si legge nella finestra ────────────────────────────────────

interface PassiProps {
  passo: Passo;
  stato: Pick<StatoDisdetta, 'come' | 'periodoFine' | 'offerta'>;
  motivo: CodiceMotivo | null;
  dettaglio: string;
  inCorso?: boolean;
  errore?: string | null;
  esito?: EsitoDisdetta | null;
  onMotivo?: (m: CodiceMotivo) => void;
  onDettaglio?: (t: string) => void;
  /** Dal passo «motivo»: salva la risposta e va avanti. */
  onAvanti?: () => void;
  onAccetta?: () => void;
  onDisdici?: () => void;
  onChiudi?: () => void;
}

export const PassiDisdetta: React.FC<PassiProps> = ({
  passo, stato, motivo, dettaglio, inCorso = false, errore = null, esito = null,
  onMotivo, onDettaglio, onAvanti, onAccetta, onDisdici, onChiudi,
}) => {
  const giro = inCorso && <Loader2 className="h-4 w-4 animate-spin" />;
  // Se qualcosa non va, la strada di prima resta aperta: l'email.
  const avviso = errore && (
    <p role="alert" className="text-sm rounded-lg px-3 py-2" style={{ color: '#991b1b', background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.35)' }}>
      {errore}{' '}
      Se il problema continua, scrivi a{' '}
      <a href={`mailto:${EMAIL_DISDETTA}?subject=Disdetta%20Social%20Manager%20AI`} className="underline" style={{ color: '#991b1b' }}>{EMAIL_DISDETTA}</a>
      {' '}e ci pensiamo noi.
    </p>
  );

  if (passo === 'fatto' && esito) {
    const t = testoFatto(esito);
    return (
      <div className="grid gap-4" data-testid="disdetta-fatto">
        <DialogHeader>
          <DialogTitle>{t.titolo}</DialogTitle>
          <DialogDescription style={{ color: 'var(--ink)' }}>{t.testo}</DialogDescription>
        </DialogHeader>
        <div><button type="button" className={pulsante} style={pieno(VIOLA)} onClick={onChiudi}>Chiudi</button></div>
      </div>
    );
  }

  if (passo === 'offerta') {
    const t = testoOfferta(stato.periodoFine);
    return (
      <div className="grid gap-4" data-testid="disdetta-offerta">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Gift className="h-5 w-5" style={{ color: VIOLA }} />{t.titolo}</DialogTitle>
          <DialogDescription style={{ color: 'var(--ink)' }}>{t.testo}</DialogDescription>
        </DialogHeader>
        {avviso}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={pulsante} style={pieno(VIOLA)} disabled={inCorso} onClick={onAccetta}>
            {giro}Sì, accetto il mese in regalo
          </button>
          <button type="button" className={pulsante} style={vuoto} disabled={inCorso} onClick={onDisdici}>
            No, disdico lo stesso
          </button>
        </div>
        <p className="text-xs" style={{ color: 'var(--ink3)' }}>Se disdici: {cosaSuccede(stato).replace(/^L'/, "l'")}</p>
      </div>
    );
  }

  if (passo === 'conferma') {
    return (
      <div className="grid gap-4" data-testid="disdetta-conferma">
        <DialogHeader>
          <DialogTitle>Confermi la disdetta?</DialogTitle>
          <DialogDescription style={{ color: 'var(--ink)' }}>{cosaSuccede(stato)}</DialogDescription>
        </DialogHeader>
        {avviso}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={pulsante} style={pieno(ROSSO)} disabled={inCorso} onClick={onDisdici}>
            {giro}Disdici l'abbonamento
          </button>
          <button type="button" className={pulsante} style={vuoto} disabled={inCorso} onClick={onChiudi}>Resto abbonato</button>
        </div>
      </div>
    );
  }

  // Passo «motivo». Con l'offerta si va avanti; senza, questo è l'ultimo clic.
  return (
    <div className="grid gap-4" data-testid="disdetta-motivo">
      <DialogHeader>
        <DialogTitle>Perché vuoi disdire?</DialogTitle>
        <DialogDescription style={{ color: 'var(--ink3)' }}>Una risposta sola: ci serve per migliorare l'app.</DialogDescription>
      </DialogHeader>
      <fieldset className="grid gap-1.5" style={{ border: 'none', padding: 0, margin: 0 }}>
        <legend className="sr-only">Motivo della disdetta</legend>
        {MOTIVI_DISDETTA.map((m) => (
          <label
            key={m.codice}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm"
            style={{ border: `1.5px solid ${motivo === m.codice ? VIOLA : 'var(--line)'}`, color: 'var(--ink)', cursor: 'pointer' }}
          >
            <input type="radio" name="motivo-disdetta" value={m.codice} checked={motivo === m.codice} onChange={() => onMotivo?.(m.codice)} />
            {m.etichetta}
          </label>
        ))}
      </fieldset>
      <label className="grid gap-1 text-xs" style={{ color: 'var(--ink3)' }}>
        Cosa possiamo migliorare? (facoltativo)
        <textarea
          rows={2}
          maxLength={DETTAGLIO_MASSIMO}
          value={dettaglio}
          onChange={(e) => onDettaglio?.(e.target.value)}
          className="rounded-lg px-3 py-2 text-sm"
          style={{ border: '1.5px solid var(--line)', color: 'var(--ink)', background: 'transparent', resize: 'vertical' }}
        />
      </label>
      {!stato.offerta && <p className="text-xs" style={{ color: 'var(--ink3)' }}>{cosaSuccede(stato)}</p>}
      {avviso}
      <div className="flex flex-wrap gap-2">
        {stato.offerta ? (
          <button type="button" className={pulsante} style={pieno(VIOLA)} disabled={inCorso || !motivo} onClick={onAvanti}>
            {giro}Continua
          </button>
        ) : (
          <button type="button" className={pulsante} style={pieno(ROSSO)} disabled={inCorso || !motivo} onClick={onAvanti}>
            {giro}Disdici l'abbonamento
          </button>
        )}
        <button type="button" className={pulsante} style={vuoto} disabled={inCorso} onClick={onChiudi}>Resto abbonato</button>
      </div>
    </div>
  );
};

// ── La finestra ───────────────────────────────────────────────────────────

interface FinestraProps {
  aperta: boolean;
  stato: StatoDisdetta;
  onChiudi: () => void;
  /** Qualcosa è cambiato (mese regalato o disdetta fatta): si rileggono gli stati. */
  onFatto: () => void;
}

export const FinestraDisdetta: React.FC<FinestraProps> = ({ aperta, stato, onChiudi, onFatto }) => {
  const [passo, setPasso] = useState<Passo>('motivo');
  const [motivo, setMotivo] = useState<CodiceMotivo | null>(null);
  const [dettaglio, setDettaglio] = useState('');
  const [richiesta, setRichiesta] = useState<string | null>(null);
  // L'offerta com'era quando la finestra si è aperta: decide l'ultimo pulsante.
  const [offerta, setOfferta] = useState(stato.offerta);
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [esito, setEsito] = useState<EsitoDisdetta | null>(null);

  const chiudi = () => {
    if (inCorso) return;
    onChiudi();
    setPasso('motivo'); setMotivo(null); setDettaglio(''); setRichiesta(null); setErrore(null); setEsito(null); setOfferta(stato.offerta);
  };

  const finisci = (corpo: unknown): boolean => {
    const e = leggiEsito(corpo);
    if (!e) return false;
    setEsito(e); setPasso('fatto'); onFatto();
    return true;
  };

  const disdici = async (id: string | null = richiesta) => {
    if (!id) return;
    setInCorso(true); setErrore(null);
    const r = await chiamaDisdetta({ azione: 'disdici', richiesta: id });
    setInCorso(false);
    if (!r.ok) { setErrore(r.messaggio); return; }
    if (!finisci(r.corpo)) setErrore('La risposta non è chiara: aggiorna la pagina per vedere lo stato dell\'abbonamento.');
  };

  const avanti = async () => {
    if (!motivo) return;
    setInCorso(true); setErrore(null);
    const r = await chiamaDisdetta({ azione: 'motivo', motivo, dettaglio });
    if (!r.ok) { setInCorso(false); setErrore(r.messaggio); return; }
    const c = (r.corpo ?? {}) as { richiesta?: unknown; offerta?: unknown };
    if (typeof c.richiesta !== 'string') { setInCorso(false); setErrore('La risposta non è chiara: riprova tra poco.'); return; }
    setRichiesta(c.richiesta);
    if (c.offerta === true) { setInCorso(false); setOfferta(true); setPasso('offerta'); return; }
    // Senza offerta: se il pulsante diceva «Disdici», questo era l'ultimo clic.
    if (!offerta) { await disdici(c.richiesta); return; }
    setInCorso(false); setOfferta(false); setPasso('conferma');
  };

  const accetta = async () => {
    if (!richiesta) return;
    setInCorso(true); setErrore(null);
    const r = await chiamaDisdetta({ azione: 'accetta_mese', richiesta });
    setInCorso(false);
    if (!r.ok) {
      setErrore(r.messaggio);
      if (r.codice === 'offerta_non_disponibile') { setOfferta(false); setPasso('conferma'); }
      return;
    }
    if (!finisci(r.corpo)) setErrore('La risposta non è chiara: aggiorna la pagina per vedere lo stato dell\'abbonamento.');
  };

  return (
    <Dialog open={aperta} onOpenChange={(o) => { if (!o) chiudi(); }}>
      <DialogContent className="max-w-md" style={{ maxHeight: '90vh', overflowY: 'auto' }}>
        <PassiDisdetta
          passo={passo}
          stato={{ come: stato.come, periodoFine: stato.periodoFine, offerta }}
          motivo={motivo}
          dettaglio={dettaglio}
          inCorso={inCorso}
          errore={errore}
          esito={esito}
          onMotivo={setMotivo}
          onDettaglio={setDettaglio}
          onAvanti={() => { void avanti(); }}
          onAccetta={() => { void accetta(); }}
          onDisdici={() => { void disdici(); }}
          onChiudi={chiudi}
        />
      </DialogContent>
    </Dialog>
  );
};
