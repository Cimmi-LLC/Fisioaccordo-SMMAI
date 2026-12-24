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
//
// Dal 24/12/2026 la copertina ha sempre un'immagine: la foto dello studio in
// tema oppure una foto realistica creata dal modello (`fotoAi`), chiesta senza
// visi riconoscibili. La riga lo dice, i volti si cercano anche lì, e se
// l'immagine non è arrivata (crediti finiti, modello che non risponde) lo
// dice con una voce gialla invece di lasciare una copertina di solo testo
// senza spiegazioni. Nessun brand passa più dal modello per le slide intere:
// `generate` serve solo ai caroselli vecchi del pilota.
import type { Voce } from '@/lib/brand/semaforo';
import { fonteConVolto, vociPersoneInFoto } from '@/lib/storieGalleria';
import { trovaFuoco, type FonteFuoco, type ImmagineVolto } from '@/lib/volto';

/** Com'è andata l'immagine di copertina fatta dal modello (lo scrive il server). */
export type FotoAi = 'nuova' | 'riusata' | 'senza_crediti' | 'non_arrivata';

export type SlidePerFoto = {
  index: number;
  role: string;
  foto?: { chiave: string } | null;
  path?: string | null;
  /** 'layout': la slide l'ha disegnata lo strumento (testo, logo e foto li mette lui). */
  disegno?: string | null;
  fotoAi?: FotoAi | null;
};

/** La slide intera è un'immagine del modello: solo i caroselli vecchi del pilota, senza il segno del disegno. */
export function slideDelModello(s: SlidePerFoto, generate: boolean): boolean {
  return generate && s.disegno !== 'layout';
}

/** Nella slide c'è un'immagine creata dall'AI: tutta la slide (pilota di prima) o la foto di copertina. */
export function conImmagineAi(s: SlidePerFoto, generate: boolean): boolean {
  if (!s || s.foto) return false;
  return slideDelModello(s, generate) || s.fotoAi === 'nuova' || s.fotoAi === 'riusata';
}

/**
 * Cosa dice la riga Foto quando è verde. `generate`: le slide sono immagini
 * create dal modello (brand del pilota).
 */
export function notaRigaFoto(slides: SlidePerFoto[], generate: boolean): string {
  const pronte = (Array.isArray(slides) ? slides : []).filter((s) => s && (s.path || s.foto));
  // Finché nessuna slide è pronta non c'è niente da dire: la copertina sta
  // ancora arrivando, e «solo testo» sarebbe falso.
  if (pronte.length === 0) return '';
  const delModello = pronte.filter((s) => slideDelModello(s, generate)).length;
  if (delModello > 0 && delModello === pronte.length) return 'immagini create dall\'AI, nessun volto trovato';
  const conFoto = pronte.filter((s) => s.foto).length;
  const conAi = pronte.filter((s) => conImmagineAi(s, generate)).length;
  const dello = conFoto === 0 ? '' : `${conFoto === 1 ? 'una foto' : `${conFoto} foto`} dello studio`;
  if (conAi === 0) return dello ? `${dello}, nessuna immagine creata dall'AI` : 'slide solo testo, nessuna foto';
  const ai = conAi === 1 ? 'un\'immagine creata dall\'AI' : `${conAi} immagini create dall'AI`;
  return `${dello ? `${dello}, ` : ''}${ai}, nessun volto trovato`;
}

/**
 * La copertina è uscita senza immagine: perché, e cosa fare. Voce gialla (il
 * post si può pubblicare lo stesso, ma una copertina di solo testo rende meno).
 */
export function vociCopertinaSenzaImmagine(slides: SlidePerFoto[]): Voce[] {
  const out: Voce[] = [];
  for (const s of Array.isArray(slides) ? slides : []) {
    if (!s || s.role !== 'cover' || s.foto) continue;
    if (s.fotoAi === 'senza_crediti') {
      out.push({
        tipo: 'foto',
        frase: '',
        perche: 'Copertina: è uscita senza immagine perché i crediti sono finiti.',
        proposta: 'Aggiungi crediti dalle Impostazioni, poi rifai la copertina con «Rigenera».',
      });
    } else if (s.fotoAi === 'non_arrivata') {
      out.push({
        tipo: 'foto',
        frase: '',
        perche: 'Copertina: l\'immagine non è arrivata in tempo, quindi è uscita di solo testo.',
        proposta: 'Rifai la copertina con «Rigenera»: l\'immagine viene chiesta di nuovo.',
      });
    }
  }
  return out;
}

/**
 * Le voci gialle per le slide create dal modello in cui c'è un volto
 * (`volti[index]` vero): chi guarda può pensare che sia una persona dello studio.
 */
export function vociVoltiGenerati(slides: SlidePerFoto[], volti: Record<number, boolean>, generate: boolean): Voce[] {
  const out: Voce[] = [];
  for (const s of Array.isArray(slides) ? slides : []) {
    if (!s || !conImmagineAi(s, generate) || !volti?.[s.index]) continue;
    for (const v of vociPersoneInFoto({ delBrand: false, conVolto: true })) {
      out.push({
        ...v,
        perche: `Slide ${s.index + 1}: ${v.perche}`,
        proposta: slideDelModello(s, generate)
          ? 'Rigenera la slide, oppure carica le tue foto in Galleria per mostrare persone vere.'
          : 'Carica le tue foto in Galleria: in copertina va una foto vera dello studio quando c\'entra col tema.',
      });
    }
  }
  return out;
}

/**
 * Cerca i volti nelle slide che chi chiama gli passa (quelle con un'immagine
 * creata dall'AI: vedi conImmagineAi), una alla volta: `volti[index]` vero se
 * il riconoscitore ne ha trovato uno. Le slide con la foto dello studio non
 * si guardano: la persona lì è dello studio.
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
