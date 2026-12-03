// Storie: i messaggi di pubblicazione, programmazione, template e Storico
// (funzioni pure, provate nei test).
//
// Revisione v6 del reparto social (03/12/2026): «1 storie pubblicate!» e, se
// qualcosa andava storto, «Controlla la console.», che a un terapista non
// dice niente. Ora il numero ha la parola giusta, il motivo arriva in italiano
// (messaggioErrore, src/lib/errors.ts) e ogni messaggio dice cosa fare.

import { messaggioErrore } from './errors';
import { conNumero } from './storie';

export type AzioneInvio = 'pubblica' | 'programma';

export type EsitoInvio = {
  title: string;
  description: string;
  variant: 'default' | 'destructive';
  /** Chiudere la finestra (tutte inviate) o lasciarla aperta con le storie da rifare selezionate. */
  chiudi: boolean;
};

/** Gli errori di ogni passo, scritti per chi pubblica (finiscono in messaggioErrore). */
export const ERRORE_CARICAMENTO = "L'immagine della storia non si è caricata. Riprova tra poco.";
export const ERRORE_PUBBLICAZIONE = "Instagram non ha accettato la storia. Controlla che l'account sia ancora collegato e riprova.";
export const ERRORE_PROGRAMMAZIONE = 'La storia non è entrata nel calendario. Riprova tra poco.';

/**
 * Il messaggio dopo «Pubblica ora» o «Programma»: quante sono andate, quante
 * no e perché, e cosa fare con quelle rimaste (restano selezionate).
 */
export function esitoInvioStorie(o: {
  azione: AzioneInvio;
  riuscite: number;
  fallite: number;
  errore?: unknown;
  /** Data e ora già scritte in italiano, per «Saranno pubblicate il …». */
  quando?: string;
}): EsitoInvio {
  const pubblica = o.azione === 'pubblica';
  const riuscite = Math.max(0, o.riuscite);
  const fallite = Math.max(0, o.fallite);
  const totale = riuscite + fallite;

  if (fallite === 0) {
    const title = pubblica
      ? `${conNumero(riuscite, 'storia pubblicata', 'storie pubblicate')}!`
      : `${conNumero(riuscite, 'storia programmata', 'storie programmate')}!`;
    const description = pubblica
      ? (riuscite === 1 ? 'Resta online 24 ore.' : 'Restano online 24 ore.')
      : `${riuscite === 1 ? 'Sarà pubblicata' : 'Saranno pubblicate'}${o.quando ? ` il ${o.quando}` : ' all\'ora scelta'}.`;
    return { title, description, variant: 'default', chiudi: true };
  }

  const motivo = messaggioErrore(o.errore, pubblica ? ERRORE_PUBBLICAZIONE : ERRORE_PROGRAMMAZIONE);
  const pulsante = pubblica ? '«Pubblica ora»' : '«Programma»';
  if (riuscite === 0) {
    return {
      title: pubblica ? 'Pubblicazione non riuscita' : 'Programmazione non riuscita',
      description: `${totale === 1 ? 'La storia non è stata' : 'Nessuna storia è stata'} ${pubblica ? 'pubblicata' : 'programmata'}. ${motivo}`,
      variant: 'destructive',
      chiudi: false,
    };
  }
  const fatte = pubblica
    ? (riuscite === 1 ? 'Pubblicata 1 storia' : `Pubblicate ${riuscite} storie`)
    : (riuscite === 1 ? 'Programmata 1 storia' : `Programmate ${riuscite} storie`);
  const non = fallite === 1
    ? `1 non è stata ${pubblica ? 'pubblicata' : 'programmata'}`
    : `${fallite} non sono state ${pubblica ? 'pubblicate' : 'programmate'}`;
  const restano = fallite === 1 ? 'È rimasta selezionata' : 'Sono rimaste selezionate';
  return {
    title: `${fatte} su ${totale}`,
    description: `${non}. ${motivo} ${restano}: premi di nuovo ${pulsante}.`,
    variant: 'destructive',
    chiudi: false,
  };
}

/** Il messaggio quando un template non si carica o non si toglie. */
export function messaggioTemplate(err: unknown, azione: 'carica' | 'togli'): { title: string; description: string } {
  return azione === 'carica'
    ? { title: 'Template non salvato', description: messaggioErrore(err, "Il template non si è caricato. Riprova con un'immagine JPG o PNG.") }
    : { title: 'Template non tolto', description: messaggioErrore(err, 'Il template è ancora qui. Riprova tra poco.') };
}

/** Il messaggio quando un lotto non si toglie dallo Storico. */
export function messaggioLottoNonEliminato(err: unknown): { title: string; description: string } {
  return { title: 'Lotto non eliminato', description: messaggioErrore(err, 'Il lotto è ancora nello Storico. Riprova tra poco.') };
}
