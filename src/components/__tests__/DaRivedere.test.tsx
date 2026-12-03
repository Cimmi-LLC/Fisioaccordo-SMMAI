// Il riquadro «Da rivedere» mostra anche le correzioni fatte dal server
// (revisione v5: «quando corregge lo dice sempre»).
import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import DaRivedere from '../DaRivedere';

const CORREZIONE = 'Ho corretto «martedì 7 gennaio» in «giovedì 7 gennaio»: era il giorno della settimana sbagliato.';

describe('DaRivedere con le correzioni del server', () => {
  it('solo correzioni: il riquadro c\'è e le elenca', () => {
    const html = renderToStaticMarkup(<DaRivedere voci={[]} corrette={[CORREZIONE]} />);
    expect(html).toContain('Già corretto dallo strumento');
    expect(html).toContain(CORREZIONE);
    expect(html).not.toContain('Da rivedere prima di');
  });

  it('avvisi e correzioni nello stesso riquadro', () => {
    const html = renderToStaticMarkup(<DaRivedere voci={['Hashtag tolto: #postura (promette, promuove o l\'hai fra le cose da non dire).']} corrette={[CORREZIONE]} />);
    expect(html.indexOf('Da rivedere prima di pubblicare')).toBeLessThan(html.indexOf('Già corretto dallo strumento'));
  });

  it('niente avvisi e niente correzioni: niente riquadro (come prima)', () => {
    expect(renderToStaticMarkup(<DaRivedere voci={[]} />)).toBe('');
    expect(renderToStaticMarkup(<DaRivedere voci={null} corrette={null} />)).toBe('');
  });
});
