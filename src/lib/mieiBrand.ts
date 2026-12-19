// «I miei Brand» per tutti gli account (19/12/2026).
//
// Attilio, sulle catene e sui centri con più sedi: «Mi serve che il singolo
// centro possa fare i post come singolo centro»; e una catena paga «Per
// account», non per centro. Quindi: un abbonamento, e dentro un brand per
// ogni centro, ognuno col suo Kit, i suoi social e il suo archivio. Prima la
// voce del menu, la pagina e il selettore erano solo per gli admin.
//
// Abbonamento e crediti sono già dell'account (tabelle per utente): qui non
// cambia niente di quello che si paga.

/** La voce del menu, per tutti gli account. */
export const VOCE_MIEI_BRAND = { to: '/brands', label: 'I miei Brand' } as const;

/**
 * Il selettore «Brand attivo» nel menu: gli admin lo vedono sempre, gli altri
 * solo quando hanno più di un brand (chi ne ha uno non ha niente da scegliere).
 */
export function mostraSelettoreBrand(isAdmin: boolean, quantiBrand: number, caricamento = false): boolean {
  if (isAdmin) return true;
  return !caricamento && quantiBrand > 1;
}

/**
 * Chi non è admin non elimina l'unico brand che ha: resterebbe senza Kit, e i
 * contenuti già fatti non si potrebbero più ricollegare.
 */
export function puoEliminareBrand(isAdmin: boolean, quantiBrand: number): boolean {
  return isAdmin || quantiBrand > 1;
}

export interface TestiMieiBrand {
  sottotitolo: string;
  /** La riga su abbonamento e crediti; gli admin non pagano e non la vedono. */
  nota: string | null;
}

/** I testi della pagina: per chi gestisce i brand dei clienti e per chi ha più centri. */
export function testiMieiBrand(isAdmin: boolean): TestiMieiBrand {
  if (isAdmin) {
    return { sottotitolo: 'Gestisci i brand dei tuoi clienti. Seleziona quello attivo per generare contenuti dedicati.', nota: null };
  }
  return {
    sottotitolo: 'Hai più centri o più sedi? Crea un brand per ognuno: ogni brand ha il suo Brand Kit, i suoi social e il suo archivio. Attiva quello per cui vuoi creare i contenuti.',
    nota: "Abbonamento e crediti sono dell'account: valgono per tutti i tuoi brand.",
  };
}
