// La proposta del Brand Kit come frase intera (revisione v5, 02/12/2026).
//
// «La proposta però taglia la frase e non la ricuce … Come si risolve: far
// riscrivere la frase intera invece di togliere le parole, e rileggere la
// proposta prima di mostrarla.» Per le frasi dei testi del Kit (descrizione,
// mission, identità) la proposta la scrive il modello (funzione riscrivi-frase,
// che la ripassa dal semaforo); qui la si rilegge con le regole del Kit
// (kitPulito.ts) prima di mostrarla. Se la riscrittura non arriva o ha ancora
// un problema, resta la proposta veloce, dichiarata come tale.

import { riscriviFrase } from '@/lib/semaforoBrand';
import { CAMPI_TESTO, ETICHETTE_CAMPI, motiviPromessa, type FraseDaRiscrivere } from '@/lib/brand/kitPulito';

export interface PropostaIntera {
  /** La frase riscritta e riletta; vuota se non è riuscita. */
  frase: string;
  /** Perché non c'è (da mostrare accanto alla proposta veloce). */
  errore?: string;
}

/** Le voci per cui la proposta va scritta intera: le frasi dei testi del Kit. */
export function serveFraseIntera(v: FraseDaRiscrivere): boolean {
  return CAMPI_TESTO.includes(v.campo);
}

/** Massimo di riscritture chieste da sole all'apertura del Kit. */
export const MAX_RISCRITTURE_AUTOMATICHE = 6;

const CHIAVE = 'smm-kit-riscrittura:';
const inCorso = new Map<string, Promise<PropostaIntera>>();

function chiaveDi(v: FraseDaRiscrivere, brandId?: string | null): string {
  return `${CHIAVE}${brandId || '-'}:${v.campo}:${v.frase}`;
}

function daMemoria(k: string): string {
  try {
    return (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(k)) || '';
  } catch {
    return '';
  }
}

function inMemoria(k: string, frase: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(k, frase);
  } catch {
    // memoria del browser piena o bloccata: si richiede la prossima volta
  }
}

/** La riscrittura già pronta (in questa scheda del browser), se c'è. */
export function propostaGiaPronta(v: FraseDaRiscrivere, brandId?: string | null): string {
  return daMemoria(chiaveDi(v, brandId));
}

/**
 * La frase riscritta va bene se non ha più promesse, vanti o promozioni per
 * le regole del Kit, non è vuota e non è la frase di prima.
 */
export function rilettura(nuova: string, v: FraseDaRiscrivere): string[] {
  const n = String(nuova || '').trim();
  if (!n) return ['vuota'];
  if (n.toLocaleLowerCase('it') === v.frase.trim().toLocaleLowerCase('it')) return ['uguale alla frase di prima'];
  return motiviPromessa(n, v.campo);
}

/**
 * Chiede la frase intera per una voce del Kit e la rilegge. Una richiesta per
 * frase alla volta; il risultato buono resta per la sessione del browser.
 */
export function propostaIntera(v: FraseDaRiscrivere, opz: { brandId?: string | null; testo?: string } = {}): Promise<PropostaIntera> {
  const k = chiaveDi(v, opz.brandId);
  const pronta = daMemoria(k);
  if (pronta) return Promise.resolve({ frase: pronta });
  const gia = inCorso.get(k);
  if (gia) return gia;
  const etichetta = ETICHETTE_CAMPI[v.campo];
  const p = riscriviFrase(
    {
      tipo: 'promessa',
      frase: v.frase,
      perche: `Frase del Brand Kit (campo ${etichetta}) con: ${v.motivi.join('; ')}.`,
      proposta: `Riscrivi la frase intera per il campo ${etichetta} del Brand Kit, con la stessa forma della frase di partenza `
        + '(se comincia con un verbo all\'infinito resta all\'infinito; se descrive lo studio in terza persona resta così): '
        + 'di\' cosa fa lo studio, per chi e come, senza promettere esiti, efficacia o numeri di sedute e senza vanti su recensioni o pazienti.',
    },
    { brandId: opz.brandId, contesto: opz.testo },
  ).then((r): PropostaIntera => {
    if (r.errore || !r.frase) return { frase: '', errore: r.errore || 'La riscrittura non è arrivata.' };
    let frase = r.frase.trim();
    // La frase di un testo chiude col suo punto, come quella che sostituisce.
    const punto = v.frase.trim().match(/[.!?]$/);
    if (punto && !/[.!?]$/.test(frase)) frase += punto[0];
    // Due riletture: il semaforo sul server (avviso) e le regole del Kit qui.
    const ancora = rilettura(frase, v);
    if (r.avviso || ancora.length) return { frase: '', errore: 'La riscrittura aveva ancora qualcosa da rivedere, quindi non te la propongo.' };
    inMemoria(k, frase);
    return { frase };
  }).catch((): PropostaIntera => ({ frase: '', errore: 'La riscrittura non è disponibile adesso.' }))
    .finally(() => { inCorso.delete(k); });
  inCorso.set(k, p);
  return p;
}
