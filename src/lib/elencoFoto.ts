// Titolo dell'elenco unico delle foto nel Brand Kit (revisione v4 del reparto
// social: «Le tue immagini (6)» e «Foto del brand (5)» erano due elenchi con
// numeri diversi; ora un elenco solo, con un numero solo).

/** 0 → «Le tue foto», 1 → «Le tue foto (1)», 7 → «Le tue foto (7)». */
export function titoloElencoFoto(n: number): string {
  const quante = Math.max(0, Math.round(Number(n) || 0));
  return quante ? `Le tue foto (${quante})` : 'Le tue foto';
}
