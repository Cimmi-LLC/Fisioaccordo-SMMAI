// Foto generate senza persone (note revisione v6, 04/12/2026).
//
// Uno studio con la galleria vuota chiedeva le storie «Con foto» e riceveva
// immagini generate di persone in divisa che trattavano pazienti in una
// palestra che non era la sua: sembravano foto dello studio, ma erano
// inventate. Da qui la regola: le immagini generate (storie e caroselli)
// mostrano solo ambienti e oggetti, mai persone. Le persone vere entrano
// solo con le foto vere dello studio.
//
// File PURO: zero import, zero API di piattaforma. Specchiato byte-identico
// in supabase/functions/_shared/brand/fotoSenzaPersone.ts (vedi test
// mirrorSync).

/** Regola per i prompt in italiano (immagini di storie e caroselli). */
export const SENZA_PERSONE_IT =
  'NESSUNA PERSONA nella immagine: niente persone, volti, mani, braccia, corpi, sagome, riflessi o ombre di persone, ' +
  'ne pazienti ne professionisti. Solo l ambiente e gli oggetti, come in una foto scattata prima dell apertura.';

/** Stessa regola per i prompt in inglese (foto del layout B nel wizard del template). */
export const SENZA_PERSONE_EN =
  'No people at all: no faces, hands, arms, bodies, silhouettes, reflections or shadows of people, ' +
  'no patients and no staff. Only the room and the objects, as if photographed before opening hours.';

/**
 * Il soggetto della foto detto con ambienti e oggetti. Prima il prompt
 * chiedeva «il trattamento o la parte del corpo», e il modello disegnava
 * un terapista al lavoro su un paziente.
 */
export function soggettoSenzaPersone(tema: string, settore: string): string {
  const t = String(tema || '').trim();
  const s = String(settore || '').trim() || 'salute e benessere';
  if (!t) return 'Soggetto: un ambiente o un oggetto tipico di ' + s + ', senza persone.';
  return 'SOGGETTO OBBLIGATORIO: un ambiente o degli oggetti che richiamano in modo riconoscibile ' + t + '. ' +
    'Per una parte del corpo usa un modello anatomico, un attrezzo o il lettino; per un abitudine gli oggetti di quella abitudine. ' +
    'Questo e il vincolo piu importante dopo l assenza di persone. Resta nel mondo di ' + s + ': niente ambienti o attrezzature di altri mestieri.';
}

// Parole che chiamano una persona: tolte dagli «elementi utili» del prompt
// (le parole della foto di una storia sono in inglese, tipo «woman dizzy
// holding head»). Servono a non contraddire la regola, non a tradurre.
const PAROLE_PERSONA = new Set([
  'woman', 'women', 'man', 'men', 'person', 'people', 'girl', 'girls', 'boy', 'boys', 'child', 'children', 'kid', 'kids',
  'baby', 'babies', 'patient', 'patients', 'therapist', 'therapists', 'physiotherapist', 'physiotherapists', 'doctor', 'doctors',
  'nurse', 'nurses', 'trainer', 'trainers', 'athlete', 'athletes', 'senior', 'seniors', 'elderly', 'mother', 'father', 'family',
  'face', 'faces', 'hand', 'hands', 'holding', 'smiling', 'portrait', 'selfie', 'couple',
  'donna', 'donne', 'uomo', 'uomini', 'persona', 'persone', 'ragazza', 'ragazzo', 'bambino', 'bambina', 'bambini', 'neonato',
  'paziente', 'pazienti', 'terapista', 'fisioterapista', 'medico', 'dottore', 'infermiera', 'mamma', 'papa', 'anziano', 'anziana',
  'viso', 'volto', 'mano', 'mani', 'ritratto',
]);

/** Toglie dalle parole chiave quelle che chiamano persone; tiene il resto nell'ordine. */
export function paroleSenzaPersone(parole: string): string {
  return String(parole || '')
    .split(',')
    .map((pezzo) => pezzo.split(/\s+/)
      .filter((w) => w && !PAROLE_PERSONA.has(w.toLowerCase().replace(/[^a-zàèéìòù]/g, '')))
      .join(' '))
    .filter(Boolean)
    .join(', ');
}
