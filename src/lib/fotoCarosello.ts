// Riga «Foto» del semaforo dei caroselli (revisione v7, 08/12/2026).
//
// Note v7: «Foto: sempre "a posto", anche con le persone generate.» Sui
// caroselli di oggi le slide le disegna lo strumento coi layout: una foto c'è
// solo se è dello studio (Galleria o foto del Kit), altrimenti la slide è solo
// testo. Persone generate lì non ce ne sono, e la riga lo deve dire invece di
// un «a posto» muto. Le immagini generate restano solo per il brand del pilota
// (slide disegnate dal modello, produceConNb2): lì si cercano i volti nelle
// slide e una persona diventa una voce gialla (vociPersoneInFoto, come nelle
// storie).
import type { Voce } from '@/lib/brand/semaforo';
import { fonteConVolto, vociPersoneInFoto } from '@/lib/storieGalleria';
import { trovaFuoco, type FonteFuoco, type ImmagineVolto } from '@/lib/volto';

export type SlidePerFoto = {
  index: number;
  role: string;
  foto?: { chiave: string } | null;
  path?: string | null;
};

/**
 * Cosa dice la riga Foto quando è verde. `generate`: le slide sono immagini
 * create dal modello (brand del pilota).
 */
export function notaRigaFoto(slides: SlidePerFoto[], generate: boolean): string {
  const pronte = (Array.isArray(slides) ? slides : []).filter((s) => s && (s.path || s.foto));
  if (generate) return pronte.length ? 'immagini create dall\'AI, nessun volto trovato' : '';
  const conFoto = pronte.filter((s) => s.foto).length;
  if (conFoto === 0) return 'slide solo testo, nessuna foto';
  return `${conFoto === 1 ? 'una foto' : `${conFoto} foto`} dello studio, nessuna immagine creata dall'AI`;
}

/**
 * Le voci gialle per le slide create dal modello in cui c'è un volto
 * (`volti[index]` vero): chi guarda può pensare che sia una persona dello studio.
 */
export function vociVoltiGenerati(slides: SlidePerFoto[], volti: Record<number, boolean>, generate: boolean): Voce[] {
  if (!generate) return [];
  const out: Voce[] = [];
  for (const s of Array.isArray(slides) ? slides : []) {
    if (!volti?.[s.index]) continue;
    for (const v of vociPersoneInFoto({ delBrand: false, conVolto: true })) {
      out.push({
        ...v,
        perche: `Slide ${s.index + 1}: ${v.perche}`,
        proposta: 'Rigenera la slide, oppure carica le tue foto in Galleria per mostrare persone vere.',
      });
    }
  }
  return out;
}

/**
 * Cerca i volti nelle slide create dal modello (quelle con l'immagine e senza
 * una foto dello studio), una alla volta: `volti[index]` vero se il
 * riconoscitore ne ha trovato uno. Le slide con la foto dello studio non si
 * guardano: la persona lì è dello studio.
 */
export async function voltiNelleSlide(
  slides: Array<SlidePerFoto & { imageUrl?: string | null }>,
  carica: (url: string) => Promise<ImmagineVolto | null>,
  trova: (img: ImmagineVolto) => Promise<{ fonte: FonteFuoco }> = (img) => trovaFuoco(img),
): Promise<Record<number, boolean>> {
  const volti: Record<number, boolean> = {};
  for (const s of Array.isArray(slides) ? slides : []) {
    if (!s || s.foto || !s.imageUrl) continue;
    try {
      const img = await carica(s.imageUrl);
      volti[s.index] = img ? fonteConVolto((await trova(img)).fonte) : false;
    } catch {
      volti[s.index] = false;
    }
  }
  return volti;
}
