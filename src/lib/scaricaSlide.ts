// Scarico delle slide dal browser (revisione dei revisori, 03/12/2026,
// Archivio e anteprima del carosello):
// - una dopo l'altra, con una piccola pausa: più clic di fila e il browser
//   blocca gli scarichi dopo il primo («Scarica le N slide»). Nel progetto non
//   c'è una libreria zip e non se ne aggiungono;
// - l'estensione segue il tipo vero del file (jpg, png, webp), non sempre .png.

export type EstensioneImmagine = 'jpg' | 'png' | 'webp';

/** Pausa fra uno scarico e il successivo. */
export const PAUSA_FRA_SCARICHI_MS = 400;

/** L'estensione dal tipo del file («image/jpeg» → «jpg»), poi dall'indirizzo; di riserva «png». */
export function estensioneImmagine(tipo: string | null | undefined, url = ''): EstensioneImmagine {
  const t = String(tipo || '').toLowerCase();
  if (/\bimage\/(?:jpe?g|pjpeg)\b/.test(t)) return 'jpg';
  if (/\bimage\/webp\b/.test(t)) return 'webp';
  if (/\bimage\/png\b/.test(t)) return 'png';
  const m = String(url || '').split(/[?#]/)[0].toLowerCase().match(/\.(jpe?g|png|webp)$/);
  if (m) return m[1] === 'jpeg' ? 'jpg' : (m[1] as EstensioneImmagine);
  return 'png';
}

/** Salva un file dal browser con il suo nome. */
function salvaNelBrowser(blob: Blob, nome: string): void {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

const attendi = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

export interface OpzioniScarico {
  /** Di serie fetch: si prende il file per sapere il tipo vero. */
  prendi?: (url: string) => Promise<{ ok: boolean; status?: number; blob: () => Promise<Blob> }>;
  /** Di serie un link con l'attributo download. */
  salva?: (blob: Blob, nome: string) => void;
  /** Di serie setTimeout. */
  aspetta?: (ms: number) => Promise<void>;
  pausaMs?: number;
}

/**
 * Scarica le slide in fila: una alla volta, con `pausaMs` fra l'una e
 * l'altra. `nomeDi(i, estensione)` dà il nome del file. Una slide che non
 * arriva non ferma le altre.
 */
export async function scaricaInFila(
  urls: string[],
  nomeDi: (i: number, estensione: EstensioneImmagine) => string,
  opz: OpzioniScarico = {},
): Promise<{ riuscite: number; fallite: number }> {
  const prendi = opz.prendi ?? ((u: string) => fetch(u));
  const salva = opz.salva ?? salvaNelBrowser;
  const aspetta = opz.aspetta ?? attendi;
  const pausa = opz.pausaMs ?? PAUSA_FRA_SCARICHI_MS;
  let riuscite = 0;
  let fallite = 0;
  for (const [i, u] of urls.entries()) {
    if (i > 0) await aspetta(pausa);
    try {
      const r = await prendi(u);
      if (!r.ok) throw new Error(String(r.status ?? 'errore'));
      const blob = await r.blob();
      salva(blob, nomeDi(i, estensioneImmagine(blob.type, u)));
      riuscite++;
    } catch {
      fallite++;
    }
  }
  return { riuscite, fallite };
}
