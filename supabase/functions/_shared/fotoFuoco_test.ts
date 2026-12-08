// Punto focale della foto nelle slide dei caroselli, disegnato davvero
// (revisione v7: «il volto non deve uscire tagliato»). Satori non applica
// objectPosition: la foto si sposta con i margini (brand/layouts.ts,
// posizioneFoto). Qui la disegnano Satori e Resvg, gli stessi motori e gli
// stessi font di _shared/layoutRender.ts, con una foto verticale finta:
// striscia rossa in alto (il «volto», primo 20%) e blu sotto. Col punto
// focale sulla striscia il rosso si vede; col ritaglio al centro no.
//
// Serve la rete (font e motore da jsdelivr, come in produzione):
//   cd supabase/functions && npx -y deno@2.1.4 test --node-modules-dir=none --no-lock --allow-net --allow-read --allow-env _shared/fotoFuoco_test.ts
// Nomi di fantasia: il repository è pubblico.

import { assert } from "jsr:@std/assert@1";
import satori from "npm:satori@0.12.2";
import { Resvg, initWasm } from "npm:@resvg/resvg-wasm@2.6.2";
import { ALTEZZA, LARGHEZZA, alberoSlide, coloriLayout, type InputSlide, type LayoutId } from "./brand/layouts.ts";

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

// Foto 10×20: righe 0-3 rosse (255, 0, 0), le altre blu (0, 0, 255).
const FOTO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAUCAIAAAA7jDsBAAAAGElEQVR42mP4z8CABzHQVJrGxo9KDy5pANbExzmzOVpRAAAAAElFTkSuQmCC";

const BASE: Omit<InputSlide, "layout" | "role"> = {
  colori: coloriLayout("#0f766e", "#f4a261"),
  nome: "Studio di prova",
  logo: null,
  foto: FOTO,
  fotoDim: { w: 10, h: 20 },
  etichetta: "Spalla",
  titolo: "La spalla che fa male di notte",
  testo: "Scorri: tre cose da sapere",
  indice: 0,
  totale: 6,
};

async function colori(i: InputSlide): Promise<{ rossi: number; blu: number }> {
  const fonts = await prepara();
  // deno-lint-ignore no-explicit-any
  const svg = await satori(alberoSlide(i) as any, { width: LARGHEZZA, height: ALTEZZA, fonts });
  const px = new Resvg(svg, { fitTo: { mode: "width", value: LARGHEZZA } }).render().pixels;
  let rossi = 0, blu = 0;
  for (let y = 0; y < ALTEZZA; y += 2) {
    for (let x = 0; x < LARGHEZZA; x += 2) {
      const k = (y * LARGHEZZA + x) * 4;
      if (px[k] > 180 && px[k + 1] < 80 && px[k + 2] < 80) rossi++;
      if (px[k + 2] > 180 && px[k] < 80 && px[k + 1] < 80) blu++;
    }
  }
  return { rossi, blu };
}

const CASI: Array<[LayoutId, "cover" | "cta"]> = [
  ["brand_pieno", "cover"], ["brand_pieno", "cta"],
  ["foto_editoriale", "cover"], ["foto_editoriale", "cta"],
  ["carta_clinica", "cover"], ["carta_clinica", "cta"],
];

for (const [layout, role] of CASI) {
  Deno.test(`punto focale disegnato · ${layout} · ${role}: col punto sul «volto» in alto si vede, al centro no`, async () => {
    const centro = await colori({ ...BASE, layout, role });
    if (centro.blu === 0) return; // questa slide non mette la foto (testo lungo o layout senza foto)
    const conFuoco = await colori({ ...BASE, layout, role, fotoFuoco: { x: 0.5, y: 0.1 } });
    // Nei riquadri bassi il centro non mostra niente del «volto»; in quelli
    // alti (foto a tutta pagina) ne mostra un filo: col punto deve vedersene molto di più.
    assert(conFuoco.rossi > centro.rossi + 1000, `col punto focale il «volto» non si vede: ${conFuoco.rossi} pixel rossi contro ${centro.rossi} al centro`);
    assert(conFuoco.blu > 0, "col punto focale la foto deve restare piena (niente vuoti)");
  });
}
