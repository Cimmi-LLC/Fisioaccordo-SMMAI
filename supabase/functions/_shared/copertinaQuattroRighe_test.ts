// Copertina con il titolo su 4 righe, disegnata davvero (revisione dei
// revisori, 03/12/2026: «oggi c'è solo un test con le larghezze stimate»).
//
// Qui la slide la disegnano Satori e Resvg, gli stessi motori e gli stessi
// font di _shared/layoutRender.ts, con una foto tutta rossa. Poi si guarda
// l'immagine: nessun pixel della foto dentro il sottotitolo (allargato di 12
// px, il bordo bianco della card è di 5 px). Le posizioni delle parole del
// sottotitolo e delle righe del titolo le dà Satori stesso (SVG con il testo
// come <text>, embedFont: false), con gli stessi font: non sono stime.
//
// Serve la rete (font e motore da jsdelivr, come in produzione):
//   cd supabase/functions && npx -y deno@2.1.4 test --node-modules-dir=none --no-lock --allow-net --allow-read --allow-env _shared/copertinaQuattroRighe_test.ts
// Nomi di fantasia: il repository è pubblico.

import { assert, assertEquals } from "jsr:@std/assert@1";
import satori from "npm:satori@0.12.2";
import { Resvg, initWasm } from "npm:@resvg/resvg-wasm@2.6.2";
import { ALTEZZA, LARGHEZZA, alberoSlide, coloriLayout, evidenziaAuto, type InputSlide, type LayoutId } from "./brand/layouts.ts";

const INTER = "https://cdn.jsdelivr.net/npm/@fontsource/inter@5.0.18/files/inter-latin";
const FRAUNCES = "https://cdn.jsdelivr.net/npm/@fontsource/fraunces@5.0.20/files/fraunces-latin";
type Peso = 500 | 600 | 700 | 800 | 900;

async function font(base: string, name: string, weight: Peso) {
  const r = await fetch(`${base}-${weight}-normal.woff`);
  if (!r.ok) throw new Error(`Font ${name} ${weight}: ${r.status}`);
  return { name, data: await r.arrayBuffer(), weight, style: "normal" as const };
}

let pronti: Promise<Awaited<ReturnType<typeof font>>[]> | null = null;
function prepara() {
  if (!pronti) {
    pronti = (async () => {
      await initWasm(fetch("https://cdn.jsdelivr.net/npm/@resvg/resvg-wasm@2.6.2/index_bg.wasm"));
      return await Promise.all([
        ...([500, 600, 700, 800, 900] as const).map((w) => font(INTER, "Inter", w)),
        font(FRAUNCES, "Fraunces", 600),
      ]);
    })();
  }
  return pronti;
}

// Una foto 8×8 tutta rossa (255, 0, 0): nell'immagine si riconosce a colpo d'occhio.
const FOTO_ROSSA = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC";
const TITOLO_PDF = "Stretching o rinforzo: cosa serve al tuo collo?";
const SOTTO_PDF = "Scorri: ti spiego cosa cambia davvero per il collo che si blocca";
const MARGINE = 12;

const BASE: Omit<InputSlide, "layout" | "role" | "titolo"> = {
  colori: coloriLayout("#0f766e", "#f4a261"),
  nome: "Studio di prova",
  logo: null,
  foto: FOTO_ROSSA,
  fotoDim: { w: 1200, h: 1600 },
  etichetta: "Collo e cervicale",
  testo: SOTTO_PDF,
  indice: 0,
  totale: 6,
};

type Parola = { testo: string; x: number; y: number; w: number; corpo: number };

function parole(svg: string): Parola[] {
  const num = (attr: string, s: string) => Number((s.match(new RegExp(`\\s${attr}="([^"]+)"`)) || [])[1]);
  return [...svg.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)].map((m) => ({
    testo: m[2].replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"'),
    x: num("x", m[1]),
    y: num("y", m[1]),
    w: num("width", m[1]),
    corpo: num("font-size", m[1]),
  }));
}

const piano = (s: string) => s.replace(/\s+/g, "");

/** Le parole del sottotitolo: la fila di <text> che, unita, fa il sottotitolo. */
function paroleDelSottotitolo(tutte: Parola[]): Parola[] {
  const cerca = piano(SOTTO_PDF);
  for (let i = 0; i < tutte.length; i++) {
    let unito = "";
    for (let j = i; j < tutte.length; j++) {
      unito += piano(tutte[j].testo);
      if (!cerca.startsWith(unito)) break;
      if (unito === cerca) return tutte.slice(i, j + 1).filter((p) => p.testo.trim());
    }
  }
  return [];
}

function rosso(px: Uint8Array, x: number, y: number): boolean {
  const k = (y * LARGHEZZA + x) * 4;
  return px[k] > 180 && px[k + 1] < 80 && px[k + 2] < 80;
}

async function disegna(layout: LayoutId, titolo: string, extra: Partial<InputSlide> = {}) {
  const fonts = await prepara();
  const albero = alberoSlide({ ...BASE, ...extra, layout, role: "cover", titolo });
  // deno-lint-ignore no-explicit-any
  const svgTesto = await satori(albero as any, { width: LARGHEZZA, height: ALTEZZA, fonts, embedFont: false });
  // deno-lint-ignore no-explicit-any
  const svg = await satori(albero as any, { width: LARGHEZZA, height: ALTEZZA, fonts });
  const immagine = new Resvg(svg, { fitTo: { mode: "width", value: LARGHEZZA } }).render();
  const px = immagine.pixels;
  const tutte = parole(svgTesto);
  const sotto = paroleDelSottotitolo(tutte);
  // Le righe del titolo: le parole grandi (60 px e oltre), per altezza.
  const righeTitolo = new Set(tutte.filter((p) => p.corpo >= 60 && p.testo.trim()).map((p) => Math.round(p.y))).size;
  let rossiNelSottotitolo = 0;
  for (const p of sotto) {
    // Il riquadro della parola: dalla cima delle lettere alla coda delle discendenti.
    const x0 = Math.max(0, Math.floor(p.x - MARGINE));
    const x1 = Math.min(LARGHEZZA - 1, Math.ceil(p.x + p.w + MARGINE));
    const y0 = Math.max(0, Math.floor(p.y - 0.97 * p.corpo - MARGINE));
    const y1 = Math.min(ALTEZZA - 1, Math.ceil(p.y + 0.25 * p.corpo + MARGINE));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (rosso(px, x, y)) rossiNelSottotitolo++;
  }
  let rossiInTutto = 0;
  for (let y = 0; y < ALTEZZA; y += 2) for (let x = 0; x < LARGHEZZA; x += 2) if (rosso(px, x, y)) rossiInTutto++;
  return { sotto, righeTitolo, rossiNelSottotitolo, rossiInTutto };
}

const VARIANTI: Array<[string, string]> = [
  ["titolo del PDF come lo evidenzia lo strumento", evidenziaAuto(TITOLO_PDF)],
  ["titolo del PDF con la domanda evidenziata", "Stretching o rinforzo: *cosa serve al tuo collo?*"],
  ["titolo del PDF spezzato a mano su 4 righe", "Stretching\no rinforzo:\ncosa serve\nal tuo collo?"],
];
const LAYOUT: LayoutId[] = ["brand_pieno", "foto_editoriale", "carta_clinica"];

for (const layout of LAYOUT) {
  for (const [nome, titolo] of VARIANTI) {
    for (const conEtichetta of [true, false]) {
      Deno.test(`copertina disegnata · ${layout} · ${nome}${conEtichetta ? "" : ", senza etichetta"}: la foto non copre il sottotitolo`, async () => {
        const r = await disegna(layout, titolo, conEtichetta ? {} : { etichetta: "" });
        assert(r.sotto.length >= 5, `sottotitolo non trovato nel disegno (${r.sotto.length} parole)`);
        assertEquals(r.rossiNelSottotitolo, 0, `pixel della foto dentro il sottotitolo: ${r.rossiNelSottotitolo}`);
      });
    }
  }
}

Deno.test("copertina disegnata · titolo spezzato a mano: esce davvero su 4 righe, con la foto", async () => {
  for (const layout of LAYOUT) {
    const r = await disegna(layout, "Stretching\no rinforzo:\ncosa serve\nal tuo collo?");
    assertEquals(r.righeTitolo, 4, `${layout}: righe del titolo`);
    // La foto c'è ancora: non la si toglie per stare tranquilli.
    assert(r.rossiInTutto > 5_000, `${layout}: foto non disegnata (${r.rossiInTutto} pixel rossi campionati)`);
    assertEquals(r.rossiNelSottotitolo, 0, `${layout}: pixel della foto dentro il sottotitolo`);
  }
});
