// Revisione v5 (02/12/2026), Post e caroselli: «titolo di copertina su 4
// righe: il sottotitolo non va coperto dalla foto, da verificare con un test».
//
// Il test legge l'albero vero della copertina (corpo del titolo, posizione
// della foto) e rifà i conti come li fa Satori: righe × corpo × interlinea più
// lo spazio fra le righe, poi lo spazio fra titolo e sottotitolo. La foto deve
// cominciare sotto la fine del sottotitolo, contando anche l'inclinazione della
// card nel layout A.
import { describe, it, expect } from 'vitest';
import { ALTEZZA, alberoSlide, coloriLayout, corpoAdatto, evidenziaAuto, righeDi, type InputSlide, type Nodo } from '../layouts.ts';

type Stile = Record<string, unknown>;
const CONTENUTO = 904;
const TITOLO_PDF = 'Stretching o rinforzo: cosa serve al tuo collo?';
const SOTTO_PDF = 'Scorri: ti spiego cosa cambia davvero per il collo che si blocca';

const BASE: Omit<InputSlide, 'layout' | 'role' | 'titolo'> = {
  colori: coloriLayout('#0f766e', '#f4a261'),
  nome: 'Studio di prova',
  logo: null,
  foto: 'data:image/jpeg;base64,AAAA',
  fotoDim: { w: 1200, h: 1600 },
  etichetta: 'Collo e cervicale',
  testo: SOTTO_PDF,
  indice: 0,
  totale: 6,
};

function figli(n: Nodo): Array<Nodo | string> {
  const c = n.props.children as Nodo | string | Array<Nodo | string> | undefined;
  return (Array.isArray(c) ? c : [c]).filter((x) => x !== undefined && x !== null) as Array<Nodo | string>;
}
function stile(n: Nodo): Stile { return (n.props.style || {}) as Stile; }
function tutti(n: Nodo | string): Nodo[] {
  if (typeof n === 'string') return [];
  return [n, ...figli(n).flatMap(tutti)];
}
function testoDi(n: Nodo | string): string {
  return typeof n === 'string' ? n : figli(n).map(testoDi).join(' ');
}

/**
 * Larghezza di un testo in em, dalle misure dei font lette il 01/12/2026
 * (Inter 800-900, Fraunces 600 un po' più stretto). Tenuta qui a parte, così
 * il test non usa la stima che deve controllare.
 */
function em(t: string, famiglia: string): number {
  let w = 0;
  for (const ch of t) {
    if (ch === ' ') w += 0.27;
    else if (/[A-ZÀ-Ý€%]/.test(ch)) w += 0.72;
    else if (/[0-9]/.test(ch)) w += 0.66;
    else if (/[a-zà-ÿ]/.test(ch)) w += /[ijlrtf]/.test(ch) ? 0.36 : /[mw]/.test(ch) ? 0.9 : 0.63;
    else w += 0.35;
  }
  return w * (famiglia === 'Fraunces' ? 0.95 : 1);
}
function testoAttaccato(n: Nodo | string): string {
  return typeof n === 'string' ? n : figli(n).map(testoAttaccato).join('');
}

/**
 * Righe del titolo come le fa Satori: i pezzi sono i figli veri del nodo
 * (una parola, una frase evidenziata che non si spezza, «L'» + «agenda»), lo
 * spazio fra i pezzi è il columnGap del nodo, un div largo 100% va a capo.
 */
function righeDelNodo(titolo: Nodo, larghezza: number): number {
  const st = stile(titolo);
  const corpo = Number(st.fontSize);
  const famiglia = String(st.fontFamily || 'Inter');
  const spazio = Number(st.columnGap || 0);
  let n = 0;
  let riga = -1;
  for (const f of figli(titolo)) {
    if (typeof f !== 'string' && stile(f).width === '100%') { riga = -1; continue; }
    const w = em(testoAttaccato(f), famiglia) * corpo;
    if (riga < 0) { n++; riga = w; }
    else if (riga + spazio + w > larghezza) { n++; riga = w; }
    else riga += spazio + w;
  }
  return Math.max(1, n);
}

/** Dove finisce il sottotitolo e dove comincia la foto, in px dall'alto. */
function misura(layout: InputSlide['layout'], titolo: string, extra: Partial<InputSlide> = {}) {
  const albero = alberoSlide({ ...BASE, ...extra, layout, role: 'cover', titolo });
  const nodi = tutti(albero);
  const sotto = nodi.find((n) => figli(n).length === 1 && figli(n)[0] === SOTTO_PDF);
  expect(sotto, 'sottotitolo nell\'albero').toBeTruthy();
  // Il blocco di testo: il nodo posizionato che contiene il sottotitolo.
  const blocco = nodi.find((n) => stile(n).position === 'absolute' && figli(n).includes(sotto!));
  expect(blocco, 'blocco del testo').toBeTruthy();
  const s = stile(blocco!);
  const gap = Number(s.gap || 0);
  const pezzi = figli(blocco!).filter((x): x is Nodo => typeof x !== 'string');
  const titoloN = pezzi.find((n) => Number(stile(n).fontSize) >= 60)!;
  const st = stile(titoloN);
  const corpo = Number(st.fontSize);
  const righe = righeDelNodo(titoloN, CONTENUTO);
  const altezzaTitolo = righe * corpo * Number(st.lineHeight ?? 1.04) + (righe - 1) * Number(st.rowGap || 0);
  const ss = stile(sotto!);
  const corpoSotto = Number(ss.fontSize);
  const altezzaSotto = Math.max(1, Math.ceil(em(SOTTO_PDF, 'Inter') * corpoSotto / CONTENUTO)) * corpoSotto * Number(ss.lineHeight);
  // Etichetta: pillola (28 px, padding 10, bordo 2) nel layout A, riga di 26 px nel B.
  const etichettaN = pezzi.find((n) => n !== titoloN && n !== sotto && /collo e cervicale/i.test(testoDi(n)));
  const altezzaEtichetta = etichettaN ? (layout === 'brand_pieno' ? 28 * 1.2 + 20 + 4 : 26 * 1.2) : 0;
  const altezzaBlocco = altezzaEtichetta + (etichettaN ? gap : 0) + altezzaTitolo + gap + altezzaSotto;

  let inizioTesto: number;
  let fineTesto: number;
  if (s.top !== undefined) { inizioTesto = Number(s.top); fineTesto = inizioTesto + altezzaBlocco; }
  else { fineTesto = ALTEZZA - Number(s.bottom); inizioTesto = fineTesto - altezzaBlocco; }

  // La foto.
  let fotoDa: number | null = null;
  if (layout === 'brand_pieno') {
    // Card inclinata di 3°: l'angolo alto sale di (larghezza/2)·sin 3°.
    const card = nodi.filter((n) => /rotate/.test(String(stile(n).transform || '')) && tutti(n).some((x) => x.type === 'img'));
    if (card.length) {
      const c = stile(card[0]);
      fotoDa = Number(c.top) - (Number(c.width) / 2) * Math.sin((3 * Math.PI) / 180);
    }
  } else if (layout === 'foto_editoriale') {
    // Dal 24/12/2026 nel layout B il testo sta in alto e la foto sotto, a
    // tutta larghezza fino al fondo. Il fondo pieno copre i primi 60 px della
    // foto: è da lì che la foto si comincia a vedere.
    const img = nodi.find((n) => n.type === 'img' && n.props.src === BASE.foto);
    if (img) {
      const posata = nodi.find((n) => stile(n).position === 'absolute' && Number(stile(n).top) > 0 && tutti(n).includes(img));
      if (posata) fotoDa = Number(stile(posata).top) + 60;
    }
  } else {
    const riquadro = nodi.find((n) => stile(n).bottom === 90 && stile(n).height !== undefined && tutti(n).some((x) => x.type === 'img'));
    if (riquadro) fotoDa = ALTEZZA - 90 - Number(stile(riquadro).height);
  }
  return { corpo, righe, inizioTesto, fineTesto, fotoDa };
}

const VARIANTI: Array<[string, string]> = [
  ['titolo del PDF come lo evidenzia lo strumento', evidenziaAuto(TITOLO_PDF)],
  ['titolo del PDF con la domanda evidenziata (non si spezza)', 'Stretching o rinforzo: *cosa serve al tuo collo?*'],
  ['titolo del PDF spezzato a mano su 4 righe', 'Stretching\no rinforzo:\ncosa serve\nal tuo collo?'],
];

describe('copertina con titolo su 4 righe (revisione v5): la foto non copre il sottotitolo', () => {
  for (const [nome, titolo] of VARIANTI) {
    for (const conEtichetta of [true, false]) {
      const extra = conEtichetta ? {} : { etichetta: '' };
      const caso = `${nome}${conEtichetta ? '' : ', senza etichetta'}`;

      it(`A · brand pieno — ${caso}`, () => {
        const m = misura('brand_pieno', titolo, extra);
        if (m.fotoDa !== null) expect(m.fotoDa).toBeGreaterThanOrEqual(m.fineTesto);
      });

      it(`B · foto editoriale — ${caso}`, () => {
        const m = misura('foto_editoriale', titolo, extra);
        // Il testo è ancorato in alto: la foto comincia a vedersi sotto il sottotitolo.
        expect(m.fotoDa).not.toBeNull();
        expect(m.fotoDa as number).toBeGreaterThanOrEqual(m.fineTesto);
        // E resta abbastanza foto da vedere: almeno 400 px sopra il fondo.
        expect(ALTEZZA - (m.fotoDa as number)).toBeGreaterThanOrEqual(400);
      });

      it(`C · carta clinica — ${caso}`, () => {
        const m = misura('carta_clinica', titolo, extra);
        if (m.fotoDa !== null) expect(m.fotoDa).toBeGreaterThanOrEqual(m.fineTesto);
      });
    }
  }

  it('il titolo del PDF ha ancora la foto in tutti e tre i layout (non la si toglie per stare tranquilli)', () => {
    expect(misura('brand_pieno', evidenziaAuto(TITOLO_PDF)).fotoDa).not.toBeNull();
    expect(misura('foto_editoriale', evidenziaAuto(TITOLO_PDF)).fotoDa).not.toBeNull();
    expect(misura('carta_clinica', evidenziaAuto(TITOLO_PDF)).fotoDa).not.toBeNull();
  });

  it('una frase evidenziata corta non si spezza: la stima delle righe va a capo come la slide', () => {
    // Satori non spezza «cosa serve al tuo collo?» evidenziata: la stima deve contarla come un pezzo solo.
    const libero = righeDi(TITOLO_PDF, 92, CONTENUTO);
    const evidenziato = righeDi('Stretching o rinforzo: *cosa serve al tuo collo?*', 92, CONTENUTO);
    expect(evidenziato).toBeGreaterThanOrEqual(libero);
    // Un pezzo che non si spezza e non sta nella riga fa scendere il corpo.
    expect(corpoAdatto('*cosa serve al tuo collo?*', 140, 3, CONTENUTO)).toBeLessThan(corpoAdatto('cosa serve al tuo collo?', 140, 3, CONTENUTO) + 1);
  });

  it('un titolo spezzato a mano su 4 righe resta grande (prima finiva a 36 px)', () => {
    const m = misura('brand_pieno', 'Stretching\no rinforzo:\ncosa serve\nal tuo collo?');
    expect(m.righe).toBe(4);
    expect(m.corpo).toBeGreaterThan(60);
  });
});
