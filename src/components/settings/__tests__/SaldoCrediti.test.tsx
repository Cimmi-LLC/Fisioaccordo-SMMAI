import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() }, from: vi.fn() } }));
const brandAttivo = vi.hoisted(() => ({ valore: { image_model: 'nano-pro', genome: { stile_pilota: 'x' } } as Record<string, unknown> }));
vi.mock('@/hooks/useActiveBrand', () => ({ useActiveBrand: () => ({ activeBrand: brandAttivo.valore }) }));

import SaldoCrediti, { SaldoCreditiVista } from '../SaldoCrediti';
import { costoStimato, fraseCostoPost, immaginiAPagamento, immaginiDeiPost } from '@/lib/costiImmagini';

const pilota = { image_model: 'nano-2', genome: { stile_pilota: 'x' } };
const normale = { image_model: 'nano-2', genome: { layout: 'brand_pieno' } };

describe('Crediti in cima alle Impostazioni (revisione v5)', () => {
  it('dice che il saldo arriverà, senza inventare un numero, e mostra il costo per tipo (brand del pilota)', () => {
    const html = renderToStaticMarkup(<SaldoCreditiVista brand={pilota} />);
    expect(html).toContain('Saldo crediti: arriverà con il conteggio dei crediti');
    expect(html).toContain('Un post con un&#x27;immagine: <strong>1 immagine × 0,10 € = 0,10 € (1 credito)</strong>');
    expect(html).toContain('Un carosello da 6 slide: <strong>6 immagini × 0,10 € = 0,60 € (6 crediti)</strong>');
    expect(html).toContain('5 storie con immagine: <strong>5 immagini × 0,10 € = 0,50 € (5 crediti)</strong>');
  });

  it('usa il motore dello studio attivo', () => {
    brandAttivo.valore = { image_model: 'nano-pro', genome: { stile_pilota: 'x' } };
    const html = renderToStaticMarkup(<SaldoCrediti />);
    expect(html).toContain('Nano Banana Pro');
    expect(html).toContain('6 immagini × 0,30 € = 1,80 €');
  });
});

describe('una fonte sola per i costi (revisione dei revisori, 03/12/2026)', () => {
  it('fuori dal pilota le Impostazioni dicono «gratis» come la pagina Post, non «6 immagini × 0,10 € = 0,60 €»', () => {
    brandAttivo.valore = normale;
    const html = renderToStaticMarkup(<SaldoCrediti />);
    expect(html).not.toContain('6 immagini × 0,10 € = 0,60 €');
    expect(html).toContain('Un carosello da 6 slide: <strong>gratis, perché le slide le disegna lo strumento con le foto dello studio, senza immagini generate</strong>');
    expect(html).toContain('Un post con un&#x27;immagine: <strong>gratis, perché');
    // Le storie generano le loro immagini per tutti.
    expect(html).toContain('5 storie con immagine: <strong>5 immagini × 0,10 € = 0,50 € (5 crediti)</strong>');
    // La pagina Post, con lo stesso brand, dice la stessa cosa.
    expect(fraseCostoPost(costoStimato(normale.image_model, immaginiAPagamento(normale, immaginiDeiPost(1, 6)))))
      .toBe('Costo stimato: gratis, perché le slide le disegna lo strumento con le foto dello studio, senza immagini generate.');
  });

  it('niente più «Costo stimato: Gratis: …» con due volte i due punti', () => {
    const frase = fraseCostoPost(costoStimato('nano-2', 0));
    expect(frase).not.toMatch(/Gratis:/);
    expect(frase.match(/:/g)).toHaveLength(1);
  });
});

describe('saldo vero (revisione v7)', () => {
  it('col tetto: «Saldo: X crediti» e quanto resta', () => {
    const html = renderToStaticMarkup(<SaldoCreditiVista brand={pilota} saldo={{ stato: 'pronto', speso: 13, tetto: 50 }} />);
    expect(html).toContain('Saldo: 37 crediti');
    expect(html).toContain('Questo mese hai usato 13 crediti su un tetto di 50: te ne restano 37 crediti.');
    expect(html).not.toContain('arriverà con il conteggio');
    // Il listino resta.
    expect(html).toContain('Un carosello da 6 slide: <strong>6 immagini × 0,10 € = 0,60 € (6 crediti)</strong>');
  });

  it('senza tetto: «Speso questo mese: X crediti»', () => {
    const html = renderToStaticMarkup(<SaldoCreditiVista brand={pilota} saldo={{ stato: 'pronto', speso: 1, tetto: null }} />);
    expect(html).toContain('Speso questo mese: 1 credito');
    expect(html).toContain('Non c&#x27;è un tetto mensile');
  });

  it('oltre il tetto lo dice e lascia generare', () => {
    const html = renderToStaticMarkup(<SaldoCreditiVista brand={pilota} saldo={{ stato: 'pronto', speso: 55, tetto: 50 }} />);
    expect(html).toContain('Saldo: 0 crediti');
    expect(html).toContain('sei oltre di 5 crediti. Puoi continuare a generare');
  });

  it('senza migrazione (o mentre carica) il messaggio di prima', () => {
    for (const saldo of [{ stato: 'non_disponibile' }, { stato: 'caricamento' }] as const) {
      const html = renderToStaticMarkup(<SaldoCreditiVista brand={pilota} saldo={saldo} />);
      expect(html).toContain('Saldo crediti: arriverà con il conteggio dei crediti');
      expect(html).toContain('Oggi lo strumento non tiene ancora il conto dei crediti usati');
    }
  });
});

describe('i costi scritti in un modo solo (revisione v7, 08/12/2026)', () => {
  it('euro e crediti insieme in ogni riga, «1 credito = 0,10 €» col simbolo', () => {
    const html = renderToStaticMarkup(<SaldoCreditiVista brand={pilota} />);
    expect(html).toContain('1 credito = 0,10 €');
    expect(html).not.toContain('0,10 euro');
    for (const riga of html.match(/<strong>[^<]*<\/strong>/g) || []) expect(riga).toMatch(/€ \(\d+ credit[oi]\)|gratis/);
  });

  it('con le foto di repertorio le storie sono gratis per il motivo giusto', () => {
    const html = renderToStaticMarkup(<SaldoCreditiVista brand={{ image_model: 'stock', genome: { layout: 'brand_pieno' } }} />);
    expect(html).toContain('5 storie con immagine: <strong>gratis, perché le foto di repertorio non usano crediti</strong>');
    expect(html).not.toMatch(/5 storie con immagine: <strong>gratis, perché le slide/);
  });
});

describe('Generatore di immagini: lo stesso modo di scrivere i costi (revisione v7)', () => {
  it('voci del motore «0,10 € a immagine (1 credito)» e «1 credito = 0,10 €» col simbolo', async () => {
    brandAttivo.valore = { image_model: 'nano-2', genome: { layout: 'brand_pieno' } };
    const { default: ImageModelCard } = await import('../ImageModelCard');
    const html = renderToStaticMarkup(<ImageModelCard />);
    expect(html).toContain('0,10 € a immagine (1 credito)');
    expect(html).toContain('0,30 € a immagine (3 crediti)');
    expect(html).toContain('1 credito = 0,10 €.');
    expect(html).not.toContain('euro');
    expect(html).not.toContain('credito ·');
  });
});
