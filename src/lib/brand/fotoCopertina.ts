// L'immagine di copertina che il modello delle immagini genera quando lo
// studio non ha una foto sua che c'entra col tema (24/12/2026).
//
// Perché esiste. Attilio, davanti a sei copertine dei caroselli: quelle con
// «solo la scritta bianca su sfondo nero» o col logo «di sottofondo» sono
// «veramente brutte»; quelle con un'immagine fatta bene («per la spalla, per
// il collo, della testa, il tenere il boccettino in mano… realistici») «fanno
// la differenza tra un contenuto che piace alle persone e un contenuto che
// non piace». Fino a quel giorno la copertina prendeva una foto solo se lo
// studio ne aveva una in tema, e quasi nessuno studio ne ha caricate: le
// copertine uscivano quasi tutte di solo testo.
//
// Cosa chiede al modello: una foto realistica della cosa di cui parla il
// post (la parte del corpo, il gesto, l'oggetto), senza testo né loghi, con
// il terzo in alto buio e vuoto perché lì va il titolo, e con una luce di
// taglio nel colore del brand. Le persone ci sono, ma mai con un viso
// riconoscibile: mani, spalle, schiena, di spalle o dal mento in giù. Così
// l'immagine non sembra il ritratto di un paziente o di un professionista
// dello studio. (Le foto generate per le storie restano senza persone: quella
// regola sta in fotoSenzaPersone.ts e questa non la cambia.)
//
// File PURO: zero import, zero API di piattaforma. Specchiato byte-identico
// in supabase/functions/_shared/brand/fotoCopertina.ts (vedi test mirrorSync).

/** Formato chiesto al modello: sta nella parte bassa della slide 4:5, sotto il titolo. */
export const FORMATO_FOTO_COPERTINA = '4:3';

/** Nome del file della foto generata, accanto alle slide del carosello. */
export const FILE_FOTO_COPERTINA = 'foto_copertina';

/**
 * Il motore che fa davvero la foto di copertina, e quindi quanto costa. Solo
 * Nano Banana lavora qui: chi ha scelto GPT Image 2 o le foto di repertorio
 * (che servono alle storie) ha la copertina da Nano Banana 2, e la paga come
 * tale (1 credito); chi ha scelto Nano Banana Pro la paga come Pro.
 */
export function motoreFotoCopertina(imageModel: unknown): 'nano-2' | 'nano-pro' {
  return imageModel === 'nano-pro' ? 'nano-pro' : 'nano-2';
}

export type DatiFotoCopertina = {
  titolo: string;
  sottotitolo?: string | null;
  /** Parole chiave del copy (keywords_stock, in inglese), se ci sono. */
  parole?: unknown;
  /** Professione dello studio (id di profession.ts). */
  professione?: string | null;
  /** Colore del brand (#rrggbb): la luce di taglio. */
  coloreLuce?: string | null;
};

const MESTIERI: Readonly<Record<string, string>> = {
  fisioterapista: 'physiotherapy practice',
  osteopata: 'osteopathy practice',
  poliambulatorio: 'medical centre',
  nutrizionista: 'nutritionist practice',
  personal_trainer: 'personal training studio',
  psicologo: 'psychology practice',
  dentista: 'dental practice',
  chiropratico: 'chiropractic practice',
  logopedista: 'speech therapy practice',
  podologo: 'podiatry practice',
  ostetrica: 'midwifery and maternity practice',
  medico_estetico: 'aesthetic medicine clinic',
  medico: 'medical practice',
};

/** «physiotherapy practice»; una professione che non conosciamo è uno studio sanitario. */
export function mestiereInInglese(professione: unknown): string {
  const id = typeof professione === 'string' ? professione : '';
  return Object.prototype.hasOwnProperty.call(MESTIERI, id) ? MESTIERI[id] : 'health practice';
}

/**
 * Il nome del colore della luce, in parole: i modelli delle immagini seguono
 * «golden yellow» meglio di «#ffd700». Grigi, bianchi e neri danno una luce
 * calda neutra.
 */
export function luceDelBrand(hex: unknown): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(typeof hex === 'string' ? hex.trim() : '');
  if (!m) return 'warm white';
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (max < 0.15 || d < 0.12 || d / max < 0.2) return 'warm white';
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h < 15 || h >= 345) return 'red';
  if (h < 40) return 'warm orange';
  if (h < 65) return 'golden yellow';
  if (h < 160) return 'green';
  if (h < 195) return 'teal';
  if (h < 250) return 'blue';
  if (h < 290) return 'violet';
  return 'magenta pink';
}

/** Testo del post dentro il prompt: una riga, senza virgolette né asterischi, mai più di `max` caratteri. */
function pulito(v: unknown, max: number): string {
  return String(v ?? '')
    .replace(/[*"“”«»`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function paroleChiave(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => pulito(x, 40)).filter(Boolean).slice(0, 6);
}

/**
 * Il prompt della foto di copertina. In inglese, perché i modelli delle
 * immagini lo seguono meglio; titolo e sottotitolo restano in italiano, così
 * come li leggerà chi guarda il post.
 */
export function promptFotoCopertina(d: DatiFotoCopertina): string {
  const titolo = pulito(d.titolo, 180);
  const sotto = pulito(d.sottotitolo, 200);
  const parole = paroleChiave(d.parole);
  return [
    `Photorealistic editorial photograph for the cover of an Italian social media post published by a ${mestiereInInglese(d.professione)}.`,
    `Post title: "${titolo}".` + (sotto ? ` Subtitle: "${sotto}".` : '') + (parole.length ? ` Keywords: ${parole.join(', ')}.` : ''),
    'Subject: the one thing the post talks about, shown in a believable real moment. Pick the body part, the gesture, the food or the object named in the title: for example the hands of a therapist working on a shoulder, a person holding the back of the neck, a hand holding a small glass bottle, a plate of fresh food on a table.',
    'People: allowed, but never a recognizable face. Frame from the chin down, from behind, or close on the hands and on the body part. Real skin, natural anatomy, hands with five fingers.',
    'Composition: landscape, 4:3. The subject fills the lower two thirds of the frame. The top third is empty and fades to an almost black background, because a headline will be placed there.',
    `Light: dark studio, one soft side light with a ${luceDelBrand(d.coloreLuce)} tint, shallow depth of field, 50 mm lens. Natural colours, fine detail, no heavy filters.`,
    'Never include: text, letters, numbers, captions, logos, watermarks, signs, screens with writing, frames, collages, split images, illustrations, 3D renders, cartoons, anatomy diagrams, needles, blood or wounds.',
  ].join('\n');
}
