// Frasi sugli script dei reel che non sono usciti (note revisione v6,
// 04/12/2026: «1 script su 5 non sono usciti»). «Script» non cambia al
// plurale: cambiano il verbo e il resto della frase.

/** Avviso sopra gli script: «1 script su 5 non è uscito: …». */
export function fraseScriptNonUsciti(falliti: number, totale: number): string {
  const n = Math.max(0, Math.round(Number(falliti) || 0));
  const t = Math.max(n, Math.round(Number(totale) || 0));
  if (n === 0) return '';
  if (n === 1) return `1 script su ${t} non è uscito: genera di nuovo per averne un altro.`;
  return `${n} script su ${t} non sono usciti: genera di nuovo per averne altri.`;
}

/** Riga del messaggio a fine generazione: «1 non è uscito: …». */
export function fraseScriptNonUscitiBreve(falliti: number): string {
  const n = Math.max(0, Math.round(Number(falliti) || 0));
  if (n === 0) return '';
  return n === 1 ? '1 non è uscito: riprova per averne un altro.' : `${n} non sono usciti: riprova per averne altri.`;
}

/** Dove si ritrovano gli script appena fatti (uno o più, salvati o no). */
export function fraseScriptInArchivio(pronti: number, nonSalvati: number): string {
  const uno = pronti === 1;
  if (nonSalvati === 0) return uno ? 'Lo ritrovi anche in Archivio.' : 'Li ritrovi anche in Archivio.';
  return uno
    ? 'Non sono riuscito a salvarlo in Archivio: copialo prima di cambiare pagina.'
    : 'Non sono riuscito a salvarli in Archivio: copiali prima di cambiare pagina.';
}
