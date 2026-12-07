import { hasWhiteBackground, removeWhiteBackground } from './removeWhiteBackground';

/** Lato massimo del logo ripulito (px): nelle slide e nelle storie il logo è piccolo. */
export const LATO_MASSIMO_LOGO = 800;

/**
 * Process a logo so it ends up with a transparent background.
 *
 *  1. If `src` doesn't have a white background, return it unchanged.
 *  2. Otherwise remove the white background via canvas and return the
 *     resulting PNG as a data URL (at most LATO_MASSIMO_LOGO px per side).
 *
 * Revisione v6 (07/12/2026): prima il PNG pulito si caricava con
 * save-slide-image, che restituisce un link firmato valido UN'ORA. Quel link
 * finiva in brands.logo_url e dopo un'ora il logo spariva da slide e storie
 * (2 brand su 20 il 07/12). Il data URL non scade: il server lo legge già
 * (layoutRender, `data:image/`), come per i loghi caricati a mano.
 * Falls back gracefully to the original if anything fails.
 */
export async function processLogoIfNeeded(src: string, _userId?: string): Promise<string> {
  if (!src) return '';
  try {
    const whiteBg = await hasWhiteBackground(src);
    if (!whiteBg) return src;
    return await removeWhiteBackground(src, { maxLato: LATO_MASSIMO_LOGO });
  } catch (err) {
    console.warn('processLogoIfNeeded: failed, returning original', err);
    return src;
  }
}
