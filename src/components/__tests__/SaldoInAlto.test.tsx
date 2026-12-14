// Saldo in alto, avviso prima di generare e tetto in Admin (revisione v7, 03/12/2026).
import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn(), functions: { invoke: vi.fn() }, from: vi.fn() } }));
const brandAttivo = vi.hoisted(() => ({ valore: { image_model: 'nano-2', genome: { stile_pilota: 'x' } } as Record<string, unknown> | null }));
vi.mock('@/hooks/useActiveBrand', () => ({ useActiveBrand: () => ({ activeBrand: brandAttivo.valore }) }));
const saldo = vi.hoisted(() => ({ valore: { stato: 'non_disponibile' } as Record<string, unknown> }));
vi.mock('@/hooks/useSaldoCrediti', () => ({ useSaldoCrediti: () => saldo.valore }));

import { SaldoInAltoVista } from '../SaldoInAlto';
import ContentForm from '../ContentForm';
import CostoStimato from '../settings/CostoStimato';
import { TETTO_NON_ANCORA_ATTIVO, TettiCreditiVista } from '../admin/TettiCrediti';
import type { StatoSaldo } from '@/lib/crediti';

const inAlto = (s: StatoSaldo, compatto = false) => renderToStaticMarkup(<MemoryRouter><SaldoInAltoVista saldo={s} compatto={compatto} /></MemoryRouter>);

describe('saldo in alto', () => {
  it('col tetto «Saldo: X crediti», senza «Speso questo mese: X crediti»', () => {
    const conTetto = inAlto({ stato: 'pronto', speso: 13, tetto: 50 });
    expect(conTetto).toContain('Saldo: 37 crediti');
    expect(conTetto).toContain('>Su 50 questo mese<');
    expect(conTetto).toContain('href="/settings"');
    expect(inAlto({ stato: 'pronto', speso: 2, tetto: null })).toContain('Speso questo mese: 2 crediti');
  });

  it('sul telefono una riga sola', () => {
    const html = inAlto({ stato: 'pronto', speso: 13, tetto: 50 }, true);
    expect(html).toContain('Saldo: 37 crediti');
    expect(html).not.toContain('>Su 50 questo mese<');
  });

  it('senza migrazione non compare nulla, come prima', () => {
    expect(inAlto({ stato: 'non_disponibile' })).toBe('');
    expect(inAlto({ stato: 'caricamento' })).toBe('');
  });

  it('il menu a sinistra lo mostra in alto, sotto il logo, e accanto al menu sul telefono', async () => {
    const { readFileSync } = await import('node:fs');
    const path = await import('node:path');
    const f = readFileSync(path.resolve(__dirname, '../Sidebar.tsx'), 'utf8');
    expect(f.indexOf('<SaldoInAlto />')).toBeGreaterThan(f.indexOf('alt="Fisioaccordo Polipartner'));
    expect(f.indexOf('<SaldoInAlto />')).toBeLessThan(f.indexOf('<nav'));
    expect(f).toMatch(/isMobile && !mobileOpen && \(\s*<div[\s\S]*?<SaldoInAlto compatto \/>/);
  });
});

const formData = {
  description: 'Collo rigido al mattino', audience: '', length: '', tone: '', platform: 'instagram',
  postType: 'carosello', numSlides: '6', numImages: '1', numVariations: '1', visualTemplate: '',
};
const paginaPost = () => renderToStaticMarkup(
  <ContentForm formData={formData} onInputChange={() => {}} isGenerating={false} onGenerate={() => {}} basePhoto={null} onPhotoUpload={() => {}} onPhotoRemove={() => {}} />,
);

describe('avviso prima di generare (pagina Post)', () => {
  it('costo oltre il saldo: avviso chiaro, il pulsante resta attivo', () => {
    brandAttivo.valore = { image_model: 'nano-2', genome: { stile_pilota: 'x' } };
    saldo.valore = { stato: 'pronto', speso: 26, tetto: 30 };
    const html = paginaPost();
    expect(html).toContain('data-testid="avviso-saldo"');
    expect(html).toContain('Attenzione: questa generazione costa circa 6 crediti e questo mese ti restano 4 crediti. Compra altri crediti dalle Impostazioni');
    expect(html).toContain('Costo stimato: 6 immagini × 0,10 € = 0,60 € (6 crediti). Questo mese ti restano 4 crediti.');
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*>[^<]*<svg[^>]*>[\s\S]*?Genera/);
  });

  it('costo dentro il saldo o senza tetto: nessun avviso', () => {
    saldo.valore = { stato: 'pronto', speso: 2, tetto: 30 };
    expect(paginaPost()).not.toContain('avviso-saldo');
    saldo.valore = { stato: 'pronto', speso: 200, tetto: null };
    const html = paginaPost();
    expect(html).not.toContain('avviso-saldo');
    expect(html).toContain('(6 crediti). Questo mese hai speso 200 crediti.');
  });

  it('senza migrazione la frase di prima e nessun avviso', () => {
    saldo.valore = { stato: 'non_disponibile' };
    const html = paginaPost();
    expect(html).toContain('Costo stimato: 6 immagini × 0,10 € = 0,60 € (6 crediti). Il saldo dei crediti non è ancora disponibile.');
    expect(html).not.toContain('avviso-saldo');
  });

  it('slide gratis: nessun avviso anche a saldo zero', () => {
    brandAttivo.valore = { image_model: 'nano-2', genome: { layout: 'brand_pieno' } };
    saldo.valore = { stato: 'pronto', speso: 30, tetto: 30 };
    expect(paginaPost()).not.toContain('avviso-saldo');
  });
});

describe('avviso prima di generare (Storie)', () => {
  it('il costo delle storie è un massimo: «può costare fino a»', () => {
    brandAttivo.valore = { image_model: 'nano-pro', genome: null };
    saldo.valore = { stato: 'pronto', speso: 10, tetto: 20 };
    const html = renderToStaticMarkup(<CostoStimato immagini={5} almassimo />);
    expect(html).toContain('Costo stimato: 5 immagini × 0,30 € = 1,50 €');
    expect(html).toContain('Attenzione: questa generazione può costare fino a 15 crediti e questo mese ti restano 10 crediti.');
  });

  it('senza migrazione solo il costo, come prima', () => {
    saldo.valore = { stato: 'non_disponibile' };
    const html = renderToStaticMarkup(<CostoStimato immagini={5} almassimo />);
    expect(html).toContain('Costo stimato: 5 immagini × 0,30 € = 1,50 €');
    expect(html).not.toContain('Attenzione');
  });

  it('le foto delle storie dicono al server che sono per le storie', async () => {
    const { readFileSync } = await import('node:fs');
    const path = await import('node:path');
    const f = readFileSync(path.resolve(__dirname, '../stories/StoriesApp.jsx'), 'utf8');
    expect(f).toMatch(/invocaConTempo\('generate-carousel-images',\{\s*slides:\[\{tipo:'content',keywords_stock:\[q\],numero:1\}\],\s*singleIndex:0,\s*\/\/[^\n]*\n\s*origine:'storie',/);
    expect(f).toContain('<CostoStimato immagini={immaginiMassime} almassimo/>');
  });
});

describe('tetto in Admin', () => {
  const righe = [
    { user_id: 'u-1', email: 'studio-uno@esempio.invalid', studi: 'Studio Uno', speso_mese: 12, tetto_mensile: 10 },
    { user_id: 'u-2', email: 'studio-due@esempio.invalid', studi: null, speso_mese: 0, tetto_mensile: null },
  ];

  it('con il conteggio dei crediti: spesa del mese e campo del tetto attivo', () => {
    const html = renderToStaticMarkup(<TettiCreditiVista disponibile righe={righe} />);
    expect(html).toContain('12 crediti');
    expect(html).toContain('oltre il tetto');
    expect(html).toContain('value="10"');
    expect(html).toContain('placeholder="nessun tetto"');
    expect(html).not.toContain('disabled');
    expect(html).not.toContain(TETTO_NON_ANCORA_ATTIVO.slice(0, 40));
  });

  it('senza migrazione: campo disattivato e la frase che dice perché', () => {
    const html = renderToStaticMarkup(<TettiCreditiVista disponibile={false} righe={righe.map((r) => ({ ...r, email: null, tetto_mensile: null }))} />);
    expect(html).toContain("Il tetto si potrà impostare quando il database avrà il conteggio dei crediti: l&#x27;aggiornamento è pronto ma non è ancora stato applicato.");
    expect(html.match(/<input[^>]*disabled/g)).toHaveLength(2);
    expect(html.match(/<button[^>]*disabled/g)).toHaveLength(2);
  });

  it('la pagina Admin ha la scheda Crediti', async () => {
    const { readFileSync } = await import('node:fs');
    const path = await import('node:path');
    const f = readFileSync(path.resolve(__dirname, '../../pages/AdminPage.tsx'), 'utf8');
    expect(f).toContain("{ id: 'crediti' as const, label: 'Crediti'");
    expect(f).toContain('<TettiCrediti utentiDiRiserva={users} />');
  });
});
