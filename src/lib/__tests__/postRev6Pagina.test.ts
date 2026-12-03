// Revisione dei revisori sulle correzioni v4/v5 (03/12/2026): le parti della
// pagina Post, dell'Archivio e della tenuta che non stanno in
// brand/postCaroselli. Nomi e studi di fantasia: il repository è pubblico.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(), functions: { invoke: vi.fn() } } }));

import {
  applicaVoce, semaforo,
} from '../brand/semaforo';
import { conMinacce } from '../brand/postCaroselli';
import { caroselloDaRisposta, copiaConParti, immaginiPronte, partiDellaCopia, riportaModifica, testoCarosello } from '../carouselText';
import { estensioneImmagine, scaricaInFila, PAUSA_FRA_SCARICHI_MS } from '../scaricaSlide';
import type { CarouselData } from '@/types/carousel';

const radice = path.resolve(__dirname, '../../..');
const sorgente = (f: string) => readFileSync(path.join(radice, f), 'utf8');

const carosello = (): CarouselData => ({
  titolo_carosello: 'Collo bloccato al mattino',
  hook_principale: 'Collo bloccato al mattino: da dove partire',
  slides: [
    { numero: 1, tipo: 'cover', hook: 'Collo bloccato al mattino: da dove partire', sottotitolo: 'Tre cose da sapere', titolo: '', testo: '' },
    { numero: 2, tipo: 'content', titolo: 'Il cuscino', testo: 'Senza una valutazione nel mio studio, il problema meccanico rimane lì.' },
    { numero: 3, tipo: 'cta', titolo: '', testo: '', testo_cta: 'Raccontami il tuo caso.', bottone_cta: 'Commenta COLLO' },
  ],
  cta_finale: 'Commenta COLLO',
  caption_instagram: 'Il collo bloccato al mattino è comune.',
  hashtag_suggeriti: ['collo'],
});

describe('difetto 5: testi senza slide, correzione del semaforo con un clic', () => {
  it('la correzione torna nel campo giusto della slide', () => {
    const c = carosello();
    const parti = partiDellaCopia(c);
    expect(parti.map((p) => p.chiave)).toEqual(['titolo', '0.hook', '0.sottotitolo', '1.titolo', '1.testo', '2.testo_cta', '2.bottone_cta', 'caption']);
    const testo = parti.map((p) => p.testo).join('\n\n');
    // La minaccia per far prenotare è nella riga «Promesse e promozioni».
    const righe = conMinacce(semaforo(testo, { sanitario: true }), testo, true);
    const voce = righe.find((r) => r.id === 'promesse')!.voci.find((v) => v.frase.startsWith('Senza una valutazione'))!;
    expect(voce).toBeTruthy();
    // Il pannello applica la correzione al testo unito; la pagina la riporta nella slide.
    const nuovo = applicaVoce(testo, voce, 'Una valutazione serve a capire da dove nasce il problema.');
    const nuove = riportaModifica(parti.map((p) => p.testo), nuovo)!;
    const corretto = copiaConParti(c, parti, nuove);
    expect(corretto.slides[1].testo).toBe('Una valutazione serve a capire da dove nasce il problema.');
    expect(corretto.slides[0]).toEqual(c.slides[0]);
    expect(corretto.caption_instagram).toBe(c.caption_instagram);
  });

  it('la caption corretta tiene i suoi hashtag; il titolo cambia anche nel testo salvato', () => {
    const c = carosello();
    const parti = partiDellaCopia(c);
    const nuove = parti.map((p) => (p.chiave === 'caption' ? 'Il collo bloccato è comune.\n\n#collo' : p.chiave === 'titolo' ? 'Collo rigido al mattino' : p.testo));
    const corretto = copiaConParti(c, parti, nuove);
    expect(corretto.caption_instagram).toBe('Il collo bloccato è comune.');
    expect(corretto.hashtag_suggeriti).toEqual(['#collo']);
    expect(testoCarosello(corretto)).toMatch(/^Collo rigido al mattino\n/);
    expect(testoCarosello(corretto)).toContain('Didascalia\nIl collo bloccato è comune.\n\n#collo');
  });

  it('un campo ripetuto nella stessa slide cambia insieme', () => {
    const c = carosello();
    c.slides[0].titolo = c.slides[0].hook!;
    const parti = partiDellaCopia(c);
    expect(parti.filter((p) => p.chiave.startsWith('0.')).map((p) => p.chiave)).toEqual(['0.hook', '0.sottotitolo']);
    const nuove = parti.map((p) => (p.chiave === '0.hook' ? 'Collo bloccato: cosa sapere' : p.testo));
    const corretto = copiaConParti(c, parti, nuove);
    expect(corretto.slides[0].hook).toBe('Collo bloccato: cosa sapere');
    expect(corretto.slides[0].titolo).toBe('Collo bloccato: cosa sapere');
    expect(corretto.hook_principale).toBe('Collo bloccato: cosa sapere');
  });

  it('MainContent passa testo e onCambiaTesto al pannello del riquadro', () => {
    const f = sorgente('src/components/MainContent.tsx');
    expect(f).toMatch(/<SemaforoPannello righe=\{righeTesto\(\)\} testo=\{testoAttivo\} onCambiaTesto=\{correggiTesto\}/);
    // Una correzione non rifà partire la produzione delle slide.
    expect(f).toMatch(/producedFingerprint\.current = activeVariant \+ '\|' \+ corretto\.titolo_carosello/);
  });
});

describe('difetto 6: le correzioni del server arrivano alla pagina', () => {
  it('caroselloDaRisposta tiene le correzioni', () => {
    const c = caroselloDaRisposta({
      slides: [{ hook: 'Chiusura per le feste' }],
      correzioni: ['Ho corretto «martedì 7 gennaio» in «giovedì 7 gennaio»: era il giorno della settimana sbagliato.', 3, ''],
    }, 'riserva');
    expect(c.correzioni).toEqual(['Ho corretto «martedì 7 gennaio» in «giovedì 7 gennaio»: era il giorno della settimana sbagliato.']);
    expect(caroselloDaRisposta({ slides: [] }, 'x').correzioni).toEqual([]);
  });

  it('la pagina le mostra nel riquadro avvisi che c\'è già', () => {
    expect(sorgente('src/components/MainContent.tsx')).toMatch(/<DaRivedere voci=\{avvisiFuoriSemaforo\(attivo\?\.da_rivedere\)\} corrette=\{attivo\?\.correzioni\}/);
  });
});

describe('difetto 7: scarico delle slide in Archivio e nell\'anteprima', () => {
  it('l\'estensione segue il tipo vero del file', () => {
    expect(estensioneImmagine('image/jpeg')).toBe('jpg');
    expect(estensioneImmagine('image/webp')).toBe('webp');
    expect(estensioneImmagine('image/png')).toBe('png');
    expect(estensioneImmagine('', 'https://esempio.test/slide-1.JPEG?token=abc')).toBe('jpg');
    expect(estensioneImmagine('application/octet-stream', 'https://esempio.test/slide-2.webp')).toBe('webp');
    expect(estensioneImmagine(null, 'https://esempio.test/senza-estensione')).toBe('png');
  });

  it('una slide alla volta, con una pausa fra l\'una e l\'altra, e una che manca non ferma le altre', async () => {
    const eventi: string[] = [];
    const tipi: Record<string, string> = { a: 'image/jpeg', b: 'image/webp', c: 'image/png' };
    const r = await scaricaInFila(['a', 'rotta', 'b', 'c'], (i, est) => `collo-slide-${i + 1}.${est}`, {
      prendi: async (u) => {
        eventi.push(`prendo ${u}`);
        return u === 'rotta'
          ? { ok: false, status: 404, blob: async () => new Blob() }
          : { ok: true, blob: async () => new Blob(['x'], { type: tipi[u] }) };
      },
      salva: (_b, nome) => { eventi.push(`salvo ${nome}`); },
      aspetta: async (ms) => { eventi.push(`pausa ${ms}`); },
    });
    expect(r).toEqual({ riuscite: 3, fallite: 1 });
    expect(eventi).toEqual([
      'prendo a', 'salvo collo-slide-1.jpg',
      `pausa ${PAUSA_FRA_SCARICHI_MS}`, 'prendo rotta',
      `pausa ${PAUSA_FRA_SCARICHI_MS}`, 'prendo b', 'salvo collo-slide-3.webp',
      `pausa ${PAUSA_FRA_SCARICHI_MS}`, 'prendo c', 'salvo collo-slide-4.png',
    ]);
  });

  it('Archivio e anteprima usano lo scarico in fila, mai più .png fisso', () => {
    const archivio = sorgente('src/pages/ArchivePage.tsx');
    expect(archivio).toMatch(/scaricaInFila\(urls, \(i, est\) => `\$\{nomeFile\(titolo\)\}-slide-\$\{i \+ 1\}\.\$\{est\}`\)/);
    expect(archivio).not.toMatch(/-slide-\$\{i \+ 1\}\.png/);
    const anteprima = sorgente('src/components/carousel/Nb2CarouselPreview.tsx');
    expect(anteprima).toMatch(/scaricaInFila\(/);
    expect(anteprima).not.toMatch(/slides\.forEach\(downloadSlide\)/);
  });

  it('i copioni hanno un solo semaforo, col brand', () => {
    const archivio = sorgente('src/pages/ArchivePage.tsx');
    expect(archivio).toMatch(/<CopioneView copione=\{aperto\.copione\} brand=\{activeBrand as [^}]+\} brandId=\{activeBrandId\} \/>/);
    expect(archivio).toMatch(/\{aperto && !aperto\.copione && \(\n\s+<SemaforoPannello/);
  });
});

describe('difetto 9: plurali e messaggi d\'errore delle immagini', () => {
  it('«1 immagine su 5 pronta», «3 immagini su 5 pronte»', () => {
    expect(immaginiPronte(1, 5)).toBe('1 immagine su 5 pronta');
    expect(immaginiPronte(3, 5)).toBe('3 immagini su 5 pronte');
    expect(immaginiPronte(0, 5)).toBe('0 immagini su 5 pronte');
  });

  it('i due hook usano immaginiPronte; l\'errore passa da messaggioErrore', () => {
    const anteprima = sorgente('src/hooks/useCarouselPreview.ts');
    const slide = sorgente('src/hooks/useCarouselSlides.ts');
    expect(anteprima).toMatch(/title: immaginiPronte\(successCount, carousel\.slides\.length\)/);
    expect(slide).toMatch(/title: immaginiPronte\(successCount, totalCount\)/);
    expect(anteprima + slide).not.toMatch(/immagini su \$\{/);
    expect(slide).toMatch(/import \{ messaggioErrore \} from "@\/lib\/errors";/);
    expect(slide).toMatch(/description: messaggioErrore\(err, /);
    expect(slide).not.toMatch(/extractErrorMessage/);
  });
});

describe('difetto 10: tenuta sotto sforzo', () => {
  it('expand-topic passa da invocaFunzione con lo stesso gruppo dei post e il suo tempo massimo', () => {
    const f = sorgente('src/hooks/useContentGeneration.ts');
    expect(f).toMatch(/await invocaFunzione\('expand-topic', \{/);
    expect(f).toMatch(/gruppo: gruppoPost,\n\s+nome: 'Post',\n\s+tempoMassimoMs: IDEE_MAX_MS,/);
    expect(f).not.toMatch(/supabase\.functions\.invoke\('expand-topic'/);
    // Il gruppo nasce prima delle idee, non dopo.
    expect(f.indexOf("const gruppoPost = nuovoGruppo('post');")).toBeLessThan(f.indexOf("invocaFunzione('expand-topic'"));
  });

  it('il documento non dice più che ImageEditor, CreaSlideButton e ProducedCarouselsList sono fuori dalla coda', () => {
    const doc = sorgente('docs/tenuta-sotto-sforzo.md');
    expect(doc).not.toMatch(/Componenti esclusi/);
    expect(doc).not.toMatch(/chiamano ancora le funzioni da soli/);
    for (const f of ['src/components/ImageEditor.tsx', 'src/components/carousel/CreaSlideButton.tsx', 'src/components/carousel/ProducedCarouselsList.tsx']) {
      const codice = sorgente(f);
      expect(codice, f).toMatch(/invocaFunzione\('generate-carousel-(?:images|slides)'/);
      expect(codice, f).not.toMatch(/supabase\.functions\.invoke\('generate-carousel/);
    }
    expect(doc).toMatch(/`ImageEditor\.tsx` \(`generate-carousel-images`\), `carousel\/CreaSlideButton\.tsx` e `carousel\/ProducedCarouselsList\.tsx` \(`generate-carousel-slides`\) chiamano con `invocaFunzione`/);
    expect(doc).toMatch(/`expand-topic` \(le idee dei post chiesti insieme\)/);
    expect(doc).toMatch(/--funzione generate-stories --quante 5/);
  });

  it('la prova di carico dice cosa scrive davvero e ha l\'esempio delle 30 storie', () => {
    const f = sorgente('scripts/prova-di-carico.mjs');
    expect(f).not.toMatch(/contenuti salvati, immagini su storage/);
    // Il corpo di serie di generate-content non chiede il salvataggio, e il piano lo dice.
    const corpoPost = f.slice(f.indexOf("'generate-content': (brand) => ({"), f.indexOf("'generate-stories': () => ({"));
    expect(corpoPost).not.toMatch(/archivia/);
    expect(f).toMatch(/Nei contenuti salvati e in Archivio no: il corpo di serie non lo chiede\./);
    expect(f).toMatch(/--funzione generate-stories --quante 5/);
    expect(f).toMatch(/6 storie a chiamata/);
  });
});
