import { describe, expect, it, vi, beforeEach } from 'vitest';

const invoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } } }));

import { impaginaRecensioni, impaginaStoria, riquadroLogoStoria, type Elemento, type Misura } from '../storieDisegno';
import { caricaLogoStorie, dimenticaLoghi, misureLogo } from '../storieLogo';
import { linkPubblico, logoComeDataUrl, logoDaProporre, logoEsterno, tipoImmagine, LOGO_MAX_BYTE } from '@/lib/brand/logoDaSito';
import { risultatoAnalisi } from '@/lib/analisiSito';

// Revisione v7 (08/12/2026): «Sulle storie il logo non esce», mentre sulle
// slide sì. Siti e loghi inventati.

const misura: Misura = (t, font) => t.length * Number((/(\d+)px/.exec(font) || [])[1] || 40) * 0.56;
const W = 1080, H = 1920;
const base = { W, H, font: "'Montserrat', sans-serif", primary: '#2d6a2d', secondary: '#c2410c', misura, conFoto: false };
const storia = { typeLabel: 'Consiglio', headline: 'Lo schermo all\'altezza degli occhi', text: 'Il collo lavora meno.' };
const loghi = (el: Elemento[]) => el.filter((e) => e.tipo === 'logo');

describe('il logo nelle storie', () => {
  it('in alto al centro, con le sue proporzioni, dentro 300×110', () => {
    const largo = riquadroLogoStoria(W, H, { w: 1200, h: 300 });
    expect(largo).toEqual({ x: (W - 300) / 2, y: Math.round(H * 0.105), w: 300, h: 75 });
    const alto = riquadroLogoStoria(W, H, { w: 400, h: 400 });
    expect(alto.w).toBe(110);
    expect(alto.h).toBe(110);
  });

  it('senza template il logo c\'è e il testo parte sotto il logo', () => {
    const { elementi, zona, blocco } = impaginaStoria(storia, { ...base, conTemplate: false, logo: { w: 400, h: 400 } });
    const [logo] = loghi(elementi);
    expect(logo).toBeTruthy();
    const fine = (logo as { y: number; h: number }).y + (logo as { h: number }).h;
    expect(zona.alto).toBeGreaterThanOrEqual(fine + 40);
    expect(blocco.alto).toBeGreaterThanOrEqual(fine + 40);
  });

  it('con un template caricato (che ha già il logo) o senza logo, niente logo e impaginazione di prima', () => {
    expect(loghi(impaginaStoria(storia, { ...base, conTemplate: true, logo: { w: 400, h: 400 } }).elementi)).toEqual([]);
    const senza = impaginaStoria(storia, { ...base, conTemplate: false });
    expect(loghi(senza.elementi)).toEqual([]);
    expect(senza.zona.alto).toBe(Math.round(H * 0.12));
  });

  it('anche sulle recensioni, col titolo sotto il logo', () => {
    const { elementi } = impaginaRecensioni([{ name: 'M. R.', text: 'Molto gentili e puntuali.', stars: 5 }], {
      W, H, conTemplate: false, font: base.font, misura, logo: { w: 600, h: 200 },
      colori: { titolo: '#111', autore: '#111', testo: '#222', p1: '#2d6a2d', p2: '#c2410c', card: '#fff', stellaVuota: '#ddd', pillolaTitolo: '#fff' },
    });
    const [logo] = loghi(elementi) as Array<{ y: number; h: number }>;
    expect(logo).toBeTruthy();
    const titolo = elementi.find((e) => e.tipo === 'testo' && /Cosa dicono/.test(e.testo)) as { y: number } | undefined;
    expect(titolo!.y - 52).toBeGreaterThanOrEqual(logo.y + logo.h + 20);
  });
});

describe('logoDaSito', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

  it('logoEsterno: i link ad altri siti sì, data URL e storage no', () => {
    expect(logoEsterno('https://studio-prova.example/wp-content/logo.png')).toBe(true);
    expect(logoEsterno('data:image/png;base64,AAAA')).toBe(false);
    expect(logoEsterno('https://abcdefgh.supabase.co/storage/v1/object/public/brand/logo.png')).toBe(false);
    expect(logoEsterno('')).toBe(false);
  });

  it('linkPubblico: niente rete interna', () => {
    expect(linkPubblico('https://studio-prova.example/logo.png')).toBe(true);
    for (const u of ['http://localhost/logo.png', 'http://127.0.0.1/x', 'http://10.0.0.5/x', 'http://192.168.1.2/x', 'http://172.20.0.1/x', 'http://169.254.169.254/latest', 'ftp://studio-prova.example/x', 'file:///etc/passwd', 'http://[::1]/x', 'http://utente:pw@studio-prova.example/x', 'non un link']) {
      expect(linkPubblico(u)).toBe(false);
    }
  });

  it('tipoImmagine e logoComeDataUrl', () => {
    expect(tipoImmagine(png)).toBe('image/png');
    expect(tipoImmagine(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(tipoImmagine(new TextEncoder().encode('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBe('image/svg+xml');
    expect(tipoImmagine(new TextEncoder().encode('<!doctype html><html>'))).toBeNull();
    expect(logoComeDataUrl(png)).toMatch(/^data:image\/png;base64,/);
    expect(logoComeDataUrl(new TextEncoder().encode('<html>'))).toBeNull();
    expect(logoComeDataUrl(new Uint8Array(LOGO_MAX_BYTE + 1))).toBeNull();
  });

  it('logoDaProporre: la copia se è lo stesso logo, altrimenti il link', () => {
    const letto = { logoUrl: 'https://studio-prova.example/logo.png', logoDataUrl: 'data:image/png;base64,AAAA' };
    expect(logoDaProporre('https://studio-prova.example/logo.png', letto)).toBe(letto.logoDataUrl);
    expect(logoDaProporre('', letto)).toBe(letto.logoDataUrl);
    expect(logoDaProporre('https://altro.example/marchio.png', letto)).toBe('https://altro.example/marchio.png');
    expect(logoDaProporre('', { logoUrl: 'https://studio-prova.example/logo.png' })).toBe('https://studio-prova.example/logo.png');
  });

  it('l\'analisi del sito propone il logo copiato', () => {
    const r = risultatoAnalisi({
      url: 'https://studio-prova.example',
      scrape: { bodyText: 'Studio di prova.', logoUrl: 'https://studio-prova.example/logo.png', logoDataUrl: 'data:image/png;base64,AAAA' },
      brandProfile: { nome_business: 'Studio Prova', logo_url: 'https://studio-prova.example/logo.png' },
    });
    expect(r.profile.logo_url).toBe('data:image/png;base64,AAAA');
  });
});

describe('caricaLogoStorie', () => {
  // Un'immagine finta: i siti esterni con crossOrigin non caricano (niente CORS), il resto sì.
  class ImmagineFinta {
    crossOrigin = '';
    naturalWidth = 0; naturalHeight = 0; width = 0; height = 0;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(v: string) {
      setTimeout(() => {
        const bloccata = this.crossOrigin === 'anonymous' && /studio-prova\.example/.test(v);
        if (bloccata) { this.onerror?.(); return; }
        this.naturalWidth = this.width = 400; this.naturalHeight = this.height = 200;
        this.onload?.();
      }, 0);
    }
  }
  beforeEach(() => {
    dimenticaLoghi();
    invoke.mockReset();
    vi.stubGlobal('Image', ImmagineFinta);
  });

  it('un logo collegato a un altro sito che non permette il disegno passa dalla copia del server', async () => {
    invoke.mockResolvedValue({ data: { success: true, logoDataUrl: 'data:image/png;base64,AAAA' }, error: null });
    const img = await caricaLogoStorie('https://studio-prova.example/logo.png');
    expect(img).toBeTruthy();
    expect(invoke).toHaveBeenCalledWith('scrape-website', { body: { logo: 'https://studio-prova.example/logo.png' } });
    expect(misureLogo(img)).toEqual({ w: 400, h: 200 });
    // Una volta sola per pagina.
    await caricaLogoStorie('https://studio-prova.example/logo.png');
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('un logo salvato come immagine si carica diretto', async () => {
    const img = await caricaLogoStorie('data:image/png;base64,AAAA');
    expect(img).toBeTruthy();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('senza logo, o se nemmeno la copia riesce, nessun logo', async () => {
    expect(await caricaLogoStorie('')).toBeNull();
    invoke.mockResolvedValue({ data: { success: false, error: 'logo' }, error: null });
    expect(await caricaLogoStorie('https://studio-prova.example/rotto.png')).toBeNull();
  });
});
