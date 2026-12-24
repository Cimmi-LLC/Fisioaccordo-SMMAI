// Storie «Come i post» (note revisione v6, 04/12/2026: stessa grafica per
// post e storie). Lo sfondo pronto «Come i post» disegna la storia nella
// stessa famiglia del layout dei caroselli del brand, coi colori del Kit
// calcolati come sul server (coloriDelKit in src/lib/brand/layoutScelto.ts):
//   A «Colore del brand»: fondo sfumato scuro nel colore del brand, titolo
//     bianco, testo chiaro, etichetta nel colore di evidenza;
//   B «Foto editoriale»: fondo scuro con la luce nel colore del brand, titolo
//     bianco, etichetta nel colore del brand (dal 24/12/2026, come i post:
//     prima era color carta con una banda scura, lo stile vecchio di B);
//   C «Carta clinica»: carta, righe sottili sopra e sotto, titoli con grazie.
// Gli altri sfondi pronti (Morbido, Angoli, Banda) restano com'erano.
//
// I colori e i caratteri sono puri (provati nei test); il disegno sul canvas
// sta in disegnaSfondoComeIPost.

import { contrasto, type ColoriLayout, type LayoutId } from '@/lib/brand/layouts';

export const SFONDO_COME_I_POST = 'come_i_post';

export type StileStoria = {
  layout: LayoutId;
  /** Colore del fondo pieno (per l'anteprima e i controlli di leggibilità). */
  fondo: string;
  /** Testo, cautela, emoji (il `primary` di impaginaStoria). */
  testo: string;
  /** Titolo, opzioni, separatore (il `secondary` di impaginaStoria). */
  titolo: string;
  /** Etichetta della tipologia in alto. */
  accento: string;
  /** Carattere dei titoli: null = quello del brand. */
  fontTitolo: { famiglia: string; peso: number } | null;
  colori: ColoriLayout;
};

/** Il colore più leggibile su `fondo` fra quelli proposti (il primo che arriva a `minimo`). */
function leggibile(candidati: string[], fondo: string, minimo: number): string {
  for (const c of candidati) if (contrasto(c, fondo) >= minimo) return c;
  return contrasto('#ffffff', fondo) >= contrasto('#111111', fondo) ? '#ffffff' : '#111111';
}

export function stileStoriaDaPost(layout: LayoutId, c: ColoriLayout): StileStoria {
  if (layout === 'brand_pieno') {
    return {
      layout,
      fondo: c.a_fondo,
      testo: leggibile([c.a_tenue, '#ffffff'], c.a_medio, 4.5),
      titolo: '#ffffff',
      accento: leggibile([c.evidenza, c.a_tenue, '#ffffff'], c.a_medio, 3),
      fontTitolo: null,
      colori: c,
    };
  }
  if (layout === 'foto_editoriale') {
    return {
      layout,
      fondo: c.notte,
      testo: leggibile([c.a_tenue, '#ffffff'], c.notte, 4.5),
      titolo: '#ffffff',
      accento: leggibile([c.primario, c.evidenza, '#ffffff'], c.notte, 3),
      fontTitolo: null,
      colori: c,
    };
  }
  return {
    layout,
    fondo: c.carta_clinica,
    testo: leggibile([c.inchiostro], c.carta_clinica, 4.5),
    titolo: leggibile([c.inchiostro], c.carta_clinica, 4.5),
    accento: leggibile([c.accento_su_carta, c.inchiostro], c.carta_clinica, 3),
    fontTitolo: { famiglia: 'Fraunces', peso: 700 },
    colori: c,
  };
}

/** Lo sfondo della storia nello stile del post. */
export function disegnaSfondoComeIPost(ctx: CanvasRenderingContext2D, W: number, H: number, s: StileStoria): void {
  const c = s.colori;
  ctx.save();
  if (s.layout === 'brand_pieno') {
    // Come il radial-gradient del layout A: luce in alto a destra, fondo scuro.
    const x = W * 0.8, y = H * 0.18;
    const r = Math.hypot(Math.max(x, W - x), Math.max(y, H - y));
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c.a_luce); g.addColorStop(0.38, c.a_medio); g.addColorStop(0.78, c.a_fondo); g.addColorStop(1, c.a_fondo);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else if (s.layout === 'foto_editoriale') {
    // Come la copertina del layout B senza foto: fondo scuro, il colore del
    // brand fa luce in alto a destra. Mai nero piatto.
    ctx.fillStyle = c.notte; ctx.fillRect(0, 0, W, H);
    const x = W * 0.82, y = H * 0.14;
    const g = ctx.createRadialGradient(x, y, 0, x, y, Math.hypot(W, H) * 0.6);
    g.addColorStop(0, c.primario + '80'); g.addColorStop(1, c.primario + '00');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = c.carta_clinica; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = c.inchiostro; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(88, Math.round(H * 0.075)); ctx.lineTo(W - 88, Math.round(H * 0.075)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(88, Math.round(H * 0.945)); ctx.lineTo(W - 88, Math.round(H * 0.945)); ctx.stroke();
  }
  ctx.restore();
}

/** Anteprima CSS dello sfondo, per la scelta nella scheda Template. */
export function anteprimaComeIPost(s: StileStoria): Record<string, string> {
  const c = s.colori;
  if (s.layout === 'brand_pieno') {
    return { background: `radial-gradient(circle at 80% 18%, ${c.a_luce} 0, ${c.a_medio} 38%, ${c.a_fondo} 78%)` };
  }
  if (s.layout === 'foto_editoriale') {
    return { background: `radial-gradient(circle at 82% 14%, ${c.primario}80 0, ${c.primario}00 60%), ${c.notte}` };
  }
  return { background: c.carta_clinica, borderTop: `2px solid ${c.inchiostro}`, borderBottom: `2px solid ${c.inchiostro}` };
}
