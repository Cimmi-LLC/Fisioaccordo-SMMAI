// Storie: gli ultimi contenuti del brand (caroselli, post, reel, storie).
//
// Revisione v4 (27/11/2026), riga 4: un carosello diceva «meno stretching, più
// forza» e il giorno dopo le storie proponevano lo stretching del collo. Ora
// il prompt delle storie riceve gli ultimi contenuti (regolaUltimiContenuti
// del semaforo comune) e ogni storia passa da due controlli:
// - giaDetto del semaforo comune (stesso titolo o stessa apertura);
// - smentisceUltimi, qui: la storia propone proprio quello che un contenuto
//   recente diceva di fare meno o di non fare.

import type { ContenutoPrecedente } from './brand/semaforo';
import { archivioDiConfronto } from './brand/archivioConfronto';

// Rev8 (note revisione v6): il controllo delle contraddizioni ora sta nel
// semaforo comune e vale per post, storie, reel e copioni. Qui restano i nomi
// di prima per chi li usa.
export { coseSconsigliate, smentisceUltimi } from './brand/semaforo';

type RigaStorico = { title?: unknown; topic?: unknown; created_at?: unknown; preview?: unknown; metadata?: unknown; generation_type?: unknown };
type RigaLotto = { id?: unknown; created_at?: unknown; source_meta?: unknown; stories?: unknown; source_type?: unknown };
type RigaReel = { title?: unknown; content_text?: unknown; created_at?: unknown };
type RigaCopione = { copione?: unknown; creato_il?: unknown };

/**
 * Gli ultimi contenuti da passare al prompt e al semaforo: caroselli e post
 * dallo storico, lotti di storie (tranne quello che si sta guardando, che non
 * si confronta con sé stesso), reel dall'archivio e, dal rev8, i copioni dei
 * Video virali. Ognuno col suo formato.
 */
export function unisciUltimi(
  storico: RigaStorico[] | null | undefined,
  lotti: RigaLotto[] | null | undefined,
  reel: RigaReel[] | null | undefined,
  opz: { escludiLotto?: string | null; copioni?: RigaCopione[] | null } = {},
): ContenutoPrecedente[] {
  return archivioDiConfronto(
    { storico: storico as never, storie: lotti as never, reel: reel as never, copioni: (opz.copioni || []) as never },
    { escludiLotto: opz.escludiLotto, massimo: 17 },
  );
}
