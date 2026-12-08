// Revisione v7 (08/12/2026): i tempi d'attesa scritti nelle pagine, rimisurati.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { TEMPO_COMPETITOR, TEMPO_COPIONE_REEL, TEMPO_SITO, TEMPO_TREND, tempoAnalisiVideo, tempoSlide } from '../tempiAttesa';

const ROOT = resolve(__dirname, '../../..');
const leggi = (f: string) => readFileSync(resolve(ROOT, f), 'utf8');

describe('tempi d\'attesa misurati l\'08/12/2026', () => {
  it('copione, Trend, competitor e sito: pochi secondi', () => {
    for (const t of [TEMPO_COPIONE_REEL, TEMPO_TREND, TEMPO_COMPETITOR, TEMPO_SITO]) expect(t).toBe('5-15 secondi');
  });

  it('video da analizzare: 20 MB in circa 22 secondi', () => {
    expect(tempoAnalisiVideo(20)).toBe('20-40 secondi');
    expect(tempoAnalisiVideo(5)).toBe('10-30 secondi');
    expect(tempoAnalisiVideo(null)).toBe('20-40 secondi');
  });

  it('slide coi layout in tutto, non «20-40 secondi a slide»', () => {
    expect(tempoSlide(5, true)).toBe('circa 5-20 secondi in tutto');
    expect(tempoSlide(5, false)).toBe('circa 20-40 secondi a slide');
  });

  it('le pagine non scrivono più i tempi vecchi', () => {
    expect(leggi('src/components/TrendExplorer.tsx')).not.toMatch(/30-60 secondi/);
    expect(leggi('src/components/CompetitorAnalysis.tsx')).not.toMatch(/30-60 secondi/);
    expect(leggi('src/components/ViralAnalyzer.tsx')).not.toMatch(/30-90 secondi/);
    expect(leggi('src/components/brand/BrandSitesCard.tsx')).not.toMatch(/fino a un minuto/);
    expect(leggi('src/components/reel/ReelScriptPreview.tsx')).not.toMatch(/un minuto e mezzo/);
    expect(leggi('src/components/carousel/CreaSlideButton.tsx')).not.toMatch(/'Ci vuole circa un minuto a slide/);
    expect(leggi('src/components/carousel/Nb2CarouselPreview.tsx')).not.toMatch(/>\s*Circa 20-40 secondi a slide/);
  });
});
