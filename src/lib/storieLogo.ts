// Il logo del brand sulle storie (revisione v7, 08/12/2026).
//
// Note v7: «Sulle storie il logo non esce», mentre sulle slide sì. Le storie
// non lo disegnavano proprio; e un logo salvato come collegamento al sito
// dello studio il browser non lo può disegnare sulla tela (il sito non lo
// permette: CORS), mentre le slide si disegnano sul server, che lo scarica.
// Qui il logo si carica per la tela: diretto se si può (data URL, storage,
// siti che lo permettono), altrimenti copiato dal server (scrape-website con
// `logo`), una volta sola per pagina.
import { supabase } from '@/integrations/supabase/client';
import { logoEsterno } from '@/lib/brand/logoDaSito';

const caricati = new Map<string, Promise<HTMLImageElement | null>>();

function immagine(src: string, perLaTela: boolean): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = new Image();
    // Con crossOrigin un sito che non permette il disegno non carica: si passa alla copia.
    if (perLaTela && /^https?:/i.test(src)) img.crossOrigin = 'anonymous';
    img.onload = () => res((img.naturalWidth || img.width) > 0 ? img : null);
    img.onerror = () => res(null);
    img.src = src;
  });
}

/** Il logo pronto per la tela delle storie, o null se non c'è o non si carica. */
export function caricaLogoStorie(url: unknown): Promise<HTMLImageElement | null> {
  const u = String(url ?? '').trim();
  if (!u) return Promise.resolve(null);
  let p = caricati.get(u);
  if (!p) {
    p = (async () => {
      const diretto = await immagine(u, true);
      if (diretto || !logoEsterno(u)) return diretto;
      try {
        const { data } = await supabase.functions.invoke('scrape-website', { body: { logo: u } });
        const copia = data && data.success && typeof data.logoDataUrl === 'string' ? data.logoDataUrl : '';
        return copia ? await immagine(copia, false) : null;
      } catch {
        return null;
      }
    })();
    caricati.set(u, p);
  }
  return p;
}

/** Le misure del logo per l'impaginazione, o null. */
export function misureLogo(img: { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number } | null | undefined): { w: number; h: number } | null {
  if (!img) return null;
  const w = img.naturalWidth || img.width || 0;
  const h = img.naturalHeight || img.height || 0;
  return w > 0 && h > 0 ? { w, h } : null;
}

/** Solo per i test: dimentica i loghi caricati. */
export function dimenticaLoghi(): void {
  caricati.clear();
}
