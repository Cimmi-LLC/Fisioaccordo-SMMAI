// Storie con la Galleria vuota (note revisione v6, 04/12/2026).
//
// Uno studio senza foto in Galleria sceglieva «Con foto» e riceveva immagini
// generate di persone in divisa che trattavano pazienti in una palestra che
// non era la sua. Da qui tre regole:
//   1. con la Galleria vuota si parte da «Solo testo» (finché la persona non
//      sceglie da sola) e la pagina lo dice prima di generare;
//   2. se sceglie lo stesso «Con foto», sa che le immagini le crea l'AI e che
//      mostrano solo ambienti e oggetti (la regola è nel prompt del server,
//      src/lib/brand/fotoSenzaPersone.ts);
//   3. se in una foto che non è dello studio il riconoscitore trova un volto
//      (foto di repertorio, o un'immagine generata che non ha rispettato la
//      regola), il semaforo la segna.
//
// File puro: le letture stanno in storieCarica.ts (contaFotoDelBrand).

import type { Voce } from '@/lib/brand/semaforo';

/**
 * La scelta «Con foto» / «Solo testo» da mostrare. `fotoInGalleria` null =
 * non si sa (lettura non riuscita, brand di prova): la scelta resta com'è.
 * `toccata` = la persona ha già premuto uno dei due: vince sempre lei.
 */
export function conFotoDiPartenza(fotoInGalleria: number | null, toccata: boolean, attuale: boolean): boolean {
  if (toccata || fotoInGalleria !== 0) return attuale;
  return false;
}

/** L'avviso sotto la scelta delle immagini; null quando non serve. */
export function avvisoGalleriaVuota(fotoInGalleria: number | null, conFoto: boolean): string | null {
  if (fotoInGalleria !== 0) return null;
  if (conFoto) {
    return 'La tua Galleria è vuota, quindi le immagini le crea l\'AI. Mostrano solo stanze e oggetti, mai persone, e non sono il tuo studio.';
  }
  return 'La tua Galleria è vuota, quindi partiamo da «Solo testo». Se scegli «Con foto», le immagini le crea l\'AI: solo stanze e oggetti, mai persone, e non sono il tuo studio.';
}

/** Il riconoscitore ha trovato un volto? (il punto focale viene da lì, non da un tag salvato). */
export function fonteConVolto(fonte: unknown): boolean {
  return fonte === 'riconoscitore' || fonte === 'browser';
}

export type FotoConVolto = { delBrand?: boolean | null; conVolto?: boolean | null } | null | undefined;

/**
 * Riga Foto del semaforo per una persona in una foto che non è dello studio:
 * chi guarda pensa che sia un professionista o un paziente dello studio.
 */
export function vociPersoneInFoto(foto: FotoConVolto): Voce[] {
  if (!foto || foto.delBrand || !foto.conVolto) return [];
  return [{
    tipo: 'foto',
    frase: '',
    perche: 'Nella foto c\'è una persona che non è del tuo studio: chi guarda può pensare che lavori da te o che sia un tuo paziente.',
    proposta: 'Premi «Riprova la foto» o passa a «Solo testo». Per mostrare persone, carica le tue foto in Galleria.',
  }];
}
