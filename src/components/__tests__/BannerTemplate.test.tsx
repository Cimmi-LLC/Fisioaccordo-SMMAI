import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BannerTemplate, leggiRicordoBanner, scriviRicordoBanner, testiSegnaposto } from '@/components/BannerTemplate';
import { testiTemplate } from '@/lib/templateStato';

describe('ricordo del riquadro del template (revisione v4, pagina Post)', () => {
  it('«0» vuol dire niente riquadro l’ultima volta: nessun posto tenuto', () => {
    expect(leggiRicordoBanner('0')).toBeNull();
  });

  it('prima visita, vecchio «1» o ricordo rovinato: posto coi testi di serie', () => {
    for (const v of [null, '1', '{rotto']) {
      expect(leggiRicordoBanner(v)).toEqual({ stato: null, vecchio: false });
    }
  });

  it('il ricordo scritto si rilegge uguale', () => {
    const r = { stato: 'awaiting_approval', vecchio: false };
    expect(leggiRicordoBanner(scriviRicordoBanner(r))).toEqual(r);
    expect(leggiRicordoBanner(scriviRicordoBanner({ stato: 'locked', vecchio: true }))).toEqual({ stato: 'locked', vecchio: true });
    expect(scriviRicordoBanner(null)).toBe('0');
  });

  it('il segnaposto usa gli stessi testi del riquadro dell’ultima volta', () => {
    const r = { stato: 'generating', vecchio: false };
    expect(testiSegnaposto(r)).toEqual(testiTemplate('generating', { templateVecchio: false }));
  });
});

describe('BannerTemplate', () => {
  const testi = testiTemplate('awaiting_approval', { templateVecchio: false });

  it('il segnaposto ha lo stesso contenuto, nascosto e fuori dalla tastiera', () => {
    const html = renderToStaticMarkup(<BannerTemplate testi={testi} segnaposto />);
    expect(html).toContain('data-testid="posto-banner"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('visibility:hidden');
    expect(html).toContain(testi.titolo);
    if (testi.bottone) expect(html).toContain('tabindex="-1"');
  });

  it('il riquadro vero è visibile e il bottone si può usare', () => {
    const html = renderToStaticMarkup(<BannerTemplate testi={testi} />);
    expect(html).toContain('data-testid="banner-template"');
    expect(html).not.toContain('aria-hidden');
    expect(html).not.toContain('visibility');
    expect(html).not.toContain('tabindex');
  });

  it('segnaposto e riquadro vero hanno la stessa struttura (stessa altezza)', () => {
    const togli = (h: string) => h
      .replace(/ animate-pulse/, '')
      .replace(/ aria-hidden="true"/, '')
      .replace(/data-testid="[^"]+"/, '')
      .replace(/;visibility:hidden/, '')
      .replace(/ tabindex="-1"/, '');
    expect(togli(renderToStaticMarkup(<BannerTemplate testi={testi} segnaposto />)))
      .toBe(togli(renderToStaticMarkup(<BannerTemplate testi={testi} />)));
  });
});
