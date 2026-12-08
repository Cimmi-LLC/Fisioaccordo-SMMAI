import { describe, it, expect, vi, afterEach } from 'vitest';
import { rinviaConAnnulla, eseguiAzioniInAttesa } from '../conAnnulla';
import { tempoMassimo, fetchConTempo, TEMPO_LETTURA_MS } from '../fetchConTempo';
import { fotoPiccola, avvisoFotoPiccola } from '../fotoMisura';

afterEach(() => { vi.useRealTimers(); });

describe('conAnnulla', () => {
  it('fa partire l\'azione dopo 10 secondi', () => {
    vi.useFakeTimers();
    const esegui = vi.fn();
    rinviaConAnnulla(esegui);
    vi.advanceTimersByTime(9_999);
    expect(esegui).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(esegui).toHaveBeenCalledTimes(1);
  });

  it('«Annulla» la ferma, e dopo che è partita non si annulla più', () => {
    vi.useFakeTimers();
    const esegui = vi.fn();
    const a = rinviaConAnnulla(esegui);
    expect(a.annulla()).toBe(true);
    vi.advanceTimersByTime(20_000);
    expect(esegui).not.toHaveBeenCalled();
    const b = rinviaConAnnulla(esegui);
    vi.advanceTimersByTime(10_000);
    expect(b.annulla()).toBe(false);
    expect(esegui).toHaveBeenCalledTimes(1);
  });

  it('se la pagina si chiude le azioni in attesa partono subito, una volta sola', () => {
    vi.useFakeTimers();
    const esegui = vi.fn();
    rinviaConAnnulla(esegui);
    eseguiAzioniInAttesa();
    vi.advanceTimersByTime(20_000);
    expect(esegui).toHaveBeenCalledTimes(1);
  });
});

describe('fetchConTempo', () => {
  const BASE = 'https://x.supabase.co';
  it('le Edge Functions non hanno limite, il database sì', () => {
    expect(tempoMassimo(`${BASE}/functions/v1/generate-content`, 'POST')).toBeNull();
    expect(tempoMassimo(`${BASE}/rest/v1/brands?select=*`)).toBe(TEMPO_LETTURA_MS);
    expect(tempoMassimo(`${BASE}/auth/v1/token`, 'POST')).toBeGreaterThan(TEMPO_LETTURA_MS);
    expect(tempoMassimo(`${BASE}/storage/v1/object/user-photos/a.jpg`, 'POST')).toBeGreaterThan(60_000);
  });

  it('chiude una richiesta appesa al database', async () => {
    vi.useFakeTimers();
    const appesa = vi.fn((_: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
    }));
    const f = fetchConTempo(appesa as unknown as typeof fetch);
    const p = f(`${BASE}/rest/v1/brands`);
    vi.advanceTimersByTime(TEMPO_LETTURA_MS);
    await expect(p).rejects.toMatchObject({ name: 'TimeoutError' });
  });

  it('non tocca le chiamate alle Edge Functions', async () => {
    const base = vi.fn(async () => new Response('ok'));
    const f = fetchConTempo(base as unknown as typeof fetch);
    await f(`${BASE}/functions/v1/generate-carousel-slides`, { method: 'POST' });
    expect((base.mock.calls[0] as unknown[])[1]).toEqual({ method: 'POST' });
  });
});

describe('fotoMisura', () => {
  it('avvisa sotto i 1080 pixel sul lato corto', () => {
    expect(fotoPiccola(420, 280)).toBe(true);
    expect(fotoPiccola(400, 461)).toBe(true);
    expect(fotoPiccola(1080, 1350)).toBe(false);
    expect(fotoPiccola(0, 0)).toBe(false);
    expect(avvisoFotoPiccola(420, 280)).toContain('420×280');
    expect(avvisoFotoPiccola(2000, 1500)).toBeNull();
  });
});

import { costoStimato, inEuro } from '../costiImmagini';

describe('costiImmagini', () => {
  it('stima il costo prima di generare', () => {
    expect(costoStimato('nano-2', 6)).toMatchObject({ crediti: 6, euro: 0.6, testo: '6 immagini × 0,10 € = 0,60 €' });
    expect(costoStimato('nano-pro', 1).testo).toBe('1 immagine × 0,30 € = 0,30 €');
    expect(costoStimato('gpt-2', 6).euro).toBe(3);
    expect(costoStimato('stock', 6).testo).toBe('Gratis');
    expect(costoStimato(undefined, 2).crediti).toBe(2);
    expect(inEuro(0.5)).toBe('0,50 €');
  });
});

describe('costi scritti in un modo solo (revisione v7, 08/12/2026)', () => {
  it('testoCosto, prezzoDelMotore e CREDITO_IN_EURO', async () => {
    const { testoCosto, prezzoDelMotore, CREDITO_IN_EURO, costoStimato: costo } = await import('@/lib/costiImmagini');
    expect(testoCosto(costo('nano-2', 6))).toBe('6 immagini × 0,10 € = 0,60 € (6 crediti)');
    expect(testoCosto(costo('nano-pro', 1))).toBe('1 immagine × 0,30 € = 0,30 € (3 crediti)');
    expect(testoCosto(costo('stock', 6))).toBe('gratis');
    expect(prezzoDelMotore('nano-2')).toBe('0,10 € a immagine (1 credito)');
    expect(prezzoDelMotore('gpt-2')).toBe('0,50 € a immagine (5 crediti)');
    expect(prezzoDelMotore('stock')).toBe('Gratis');
    expect(CREDITO_IN_EURO).toBe('1 credito = 0,10 €');
  });
});
