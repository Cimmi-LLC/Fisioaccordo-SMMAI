import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() }, from: vi.fn() } }));
const brandAttivo = vi.hoisted(() => ({ valore: { image_model: 'nano-pro', genome: { stile_pilota: 'x' } } as Record<string, unknown> }));
vi.mock('@/hooks/useActiveBrand', () => ({ useActiveBrand: () => ({ activeBrand: brandAttivo.valore }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: '00000000-0000-4000-8000-000000000001', email: 'studio-prova@esempio.invalid' } }) }));

import SaldoCrediti, { SaldoCreditiVista } from '../SaldoCrediti';
import { costoDeiPost, costoStimato, fraseCostoPost } from '@/lib/costiImmagini';

const pilota = { image_model: 'nano-2', genome: { stile_pilota: 'x' } };
const normale = { image_model: 'nano-2', genome: { layout: 'brand_pieno' } };

describe('Crediti in cima alle Impostazioni (revisione v5)', () => {
  it('dice che il saldo arriverà, senza inventare un numero, e mostra il costo per tipo', () => {
    const html = renderToStaticMarkup(<SaldoCreditiVista brand={pilota} />);
    expect(html).toContain('Saldo crediti: arriverà con il conteggio dei crediti');
    expect(html).toContain('Un post singolo: <strong>1 immagine × 0,10 € = 0,10 € (1 credito)</strong>');
    // Dal 24/12/2026 un carosello paga la sola copertina, quante che siano le slide.
    expect(html).toContain('Un carosello, con quante slide vuoi: <strong>1 immagine × 0,10 € = 0,10 € (1 credito)</strong>');
    expect(html).not.toContain('6 immagini × 0,10 € = 0,60 €');
    expect(html).toContain('5 storie con immagine: <strong>5 immagini × 0,10 € = 0,50 € (5 crediti)</strong>');
  });

  it('usa il motore dello studio attivo', () => {
    brandAttivo.valore = { image_model: 'nano-pro', genome: { stile_pilota: 'x' } };
    const html = renderToStaticMarkup(<SaldoCrediti />);
    expect(html).toContain('Nano Banana Pro');
    expect(html).toContain('Un post singolo: <strong>1 immagine × 0,30 € = 0,30 € (3 crediti)</strong>');
    expect(html).toContain('5 storie con immagine: <strong>5 immagini × 0,30 € = 1,50 € (15 crediti)</strong>');
  });
});

describe('una fonte sola per i costi (revisione dei revisori, 03/12/2026)', () => {
  it('le Impostazioni e la pagina Post dicono lo stesso costo: la sola immagine di copertina', () => {
    brandAttivo.valore = normale;
    const html = renderToStaticMarkup(<SaldoCrediti />);
    expect(html).not.toContain('6 immagini × 0,10 € = 0,60 €');
    expect(html).not.toContain('gratis, perché le slide le disegna lo strumento');
    expect(html).toContain('Un carosello, con quante slide vuoi: <strong>1 immagine × 0,10 € = 0,10 € (1 credito)</strong>');
    expect(html).toContain('Un post singolo: <strong>1 immagine × 0,10 € = 0,10 € (1 credito)</strong>');
    // Le storie generano le loro immagini per tutti.
    expect(html).toContain('5 storie con immagine: <strong>5 immagini × 0,10 € = 0,50 € (5 crediti)</strong>');
    // La pagina Post, con lo stesso brand, dice la stessa cosa.
    expect(fraseCostoPost(costoDeiPost(normale, 1)))
      .toBe('Costo stimato: 1 immagine × 0,10 € = 0,10 € (1 credito), per l\'immagine di copertina. Il saldo dei crediti non è ancora disponibile.');
  });

  it('foto di repertorio: le storie non usano crediti, la copertina dei post sì (la fa Nano Banana 2)', () => {
    brandAttivo.valore = { image_model: 'stock' };
    const html = renderToStaticMarkup(<SaldoCrediti />);
    expect(html).toContain('5 storie con immagine: <strong>gratis, perché le foto di repertorio non usano crediti</strong>');
    expect(html).toContain('Un post singolo: <strong>1 immagine × 0,10 € = 0,10 € (1 credito)</strong>');
  });

  it('niente più «Costo stimato: Gratis: …» con due volte i due punti', () => {
    const frase = fraseCostoPost(costoStimato('nano-2', 0));
    expect(frase).not.toMatch(/Gratis:/);
    expect(frase.match(/:/g)).toHaveLength(1);
  });
});

describe('saldo vero (revisione v7; riquadro rifatto il 20/12/2026)', () => {
  const vista = (saldo: Parameters<typeof SaldoCreditiVista>[0]['saldo'], altro: Partial<Parameters<typeof SaldoCreditiVista>[0]> = {}) =>
    renderToStaticMarkup(<SaldoCreditiVista brand={pilota} saldo={saldo} rinnovo="1° gennaio" {...altro} />);

  it('col limite: tre numeri (usati, rimasti, compresi), la barra e la frase', () => {
    const html = vista({ stato: 'pronto', speso: 13, tetto: 50 });
    expect(html).toContain('id="crediti"');
    expect(html).toContain('>I tuoi crediti<');
    expect(html).toMatch(/Usati questo mese<\/p><p[^>]*>13<\/p><p[^>]*>su 50</);
    expect(html).toMatch(/Te ne restano<\/p><p[^>]*>37</);
    expect(html).toMatch(/Compresi ogni mese<\/p><p[^>]*>50<\/p><p[^>]*>ripartono il 1° gennaio</);
    expect(html).toMatch(/role="progressbar"[^>]*aria-valuenow="26"/);
    expect(html).toContain('Hai usato 13 crediti su 50: te ne restano 37. I crediti del mese ripartono il 1° gennaio.');
    expect(html).not.toContain('arriverà con il conteggio');
    // Il listino resta.
    expect(html).toContain('Un carosello, con quante slide vuoi: <strong>1 immagine × 0,10 € = 0,10 € (1 credito)</strong>');
  });

  it('senza limite (account amministratore): gli usati e «Limite del mese: Nessuno»', () => {
    const html = vista({ stato: 'pronto', speso: 1, tetto: null });
    expect(html).toMatch(/Usati questo mese<\/p><p[^>]*>1</);
    expect(html).toMatch(/Limite del mese<\/p><p[^>]*>Nessuno<\/p><p[^>]*>account amministratore</);
    expect(html).toContain('Dal 1° del mese hai usato 1 credito. Il tuo è un account amministratore: non ha un limite mensile.');
    expect(html).not.toContain('progressbar');
    expect(html).not.toContain('Speso questo mese');
  });

  it('crediti finiti: lo dice e manda ai pacchetti, senza dire che si può continuare', () => {
    const html = vista({ stato: 'pronto', speso: 55, tetto: 50 });
    expect(html).toMatch(/Te ne restano<\/p><p[^>]*>0</);
    expect(html).toContain('Hai usato tutti i 50 crediti del mese. I testi restano gratis; per generare altre immagini compra dei crediti qui sotto');
    expect(html).not.toContain('Puoi continuare a generare');
  });

  it('i pacchetti per comprare altri crediti stanno qui, col link che porta l\'utente', () => {
    const pacchetti = [{ crediti: 100, euro: 10, href: 'https://esempio.invalid/100' }, { crediti: 1000, euro: 80, href: 'https://esempio.invalid/1000' }];
    const html = vista({ stato: 'pronto', speso: 13, tetto: 50 }, { pacchetti });
    expect(html).toContain('Ti servono più crediti?');
    expect(html).toContain('<a href="https://esempio.invalid/100"');
    expect(html).toContain('100 crediti a 10 €');
    expect(html).toContain('1000 crediti a 80 €');
    expect(vista({ stato: 'pronto', speso: 13, tetto: 50 })).not.toContain('Ti servono più crediti?');
    // Collegato: i tre pacchetti veri, con l'utente nel link.
    const collegato = renderToStaticMarkup(<SaldoCrediti />);
    expect(collegato.match(/client_reference_id=00000000-0000-4000-8000-000000000001/g)).toHaveLength(3);
  });

  it('al ritorno dal pagamento lo dice in alto', () => {
    expect(vista({ stato: 'pronto', speso: 13, tetto: 50 }, { avviso: 'Pagamento ricevuto: i crediti arrivano in pochi secondi.' }))
      .toContain('Pagamento ricevuto: i crediti arrivano in pochi secondi.');
  });

  it('senza migrazione (o mentre carica) il messaggio di prima', () => {
    for (const saldo of [{ stato: 'non_disponibile' }, { stato: 'caricamento' }] as const) {
      const html = vista(saldo);
      expect(html).toContain('Saldo crediti: arriverà con il conteggio dei crediti');
      expect(html).toContain('Oggi lo strumento non tiene ancora il conto dei crediti usati');
    }
  });

  it('nelle Impostazioni i crediti vengono prima dell\'abbonamento, e la pagina va al riquadro chiesto', async () => {
    const { readFileSync } = await import('node:fs');
    const path = await import('node:path');
    const f = readFileSync(path.resolve(__dirname, '../../../pages/Settings.tsx'), 'utf8');
    expect(f.indexOf('<SaldoCrediti />')).toBeGreaterThan(0);
    expect(f.indexOf('<SaldoCrediti />')).toBeLessThan(f.indexOf('<Abbonamento />'));
    expect(f).toContain("document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView(");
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
