// «I miei Brand» per tutti gli account (19/12/2026): una catena paga per
// account e ha un brand per ogni centro. Nomi inventati.
import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn(), functions: { invoke: vi.fn() }, from: vi.fn() } }));
const stato = vi.hoisted(() => ({
  admin: false,
  caricamento: false,
  brands: [] as Array<Record<string, unknown>>,
}));
vi.mock('@/hooks/useIsAdmin', () => ({ useIsAdmin: () => stato.admin }));
vi.mock('@/hooks/useActiveBrand', () => ({
  useActiveBrand: () => ({
    brands: stato.brands, activeBrand: stato.brands[0] || null, activeBrandId: (stato.brands[0]?.id as string) || null,
    loading: stato.caricamento, setActiveBrand: vi.fn(), deleteBrand: vi.fn(), createBrand: vi.fn(), reload: vi.fn(),
  }),
}));
vi.mock('@/services/metaService', () => ({ MetaService: { peekConnectResult: () => null, clearConnectResult: vi.fn(), getConnections: async () => [] } }));
vi.mock('@/services/socialService', () => ({ SocialService: { peekConnectResult: () => null, clearConnectResult: vi.fn() } }));
vi.mock('@/hooks/useSocialConnections', () => ({ useSocialConnections: () => ({ forBrand: () => null, enabled: {}, reload: vi.fn() }) }));
vi.mock('@/components/BrandInstagramConnect', () => ({ default: () => null }));
vi.mock('@/components/BrandSocialConnect', () => ({ default: () => null }));

import BrandsListPage from '../BrandsListPage';
import BrandSwitcher from '@/components/BrandSwitcher';
import { VOCE_MIEI_BRAND, mostraSelettoreBrand, puoEliminareBrand, testiMieiBrand } from '@/lib/mieiBrand';

const MODENA = { id: 'b1', nome_business: 'Piede Prova Modena', citta: 'Modena', servizi: ['Plantari su misura'] };
const PARMA = { id: 'b2', nome_business: 'Piede Prova Parma', citta: 'Parma', servizi: ['Plantari su misura'] };
const pagina = () => renderToStaticMarkup(<MemoryRouter><BrandsListPage /></MemoryRouter>);
const selettore = (solo: boolean) => renderToStaticMarkup(<MemoryRouter><BrandSwitcher soloConPiuBrand={solo} /></MemoryRouter>);
const con = (admin: boolean, brands: Array<Record<string, unknown>>, caricamento = false) => { stato.admin = admin; stato.brands = brands; stato.caricamento = caricamento; };

describe('la pagina «I miei Brand»', () => {
  it('chi non è admin la vede: niente più «Funzione admin»', () => {
    con(false, [MODENA, PARMA]);
    const html = pagina();
    expect(html).not.toContain('Funzione admin');
    expect(html).not.toContain('solo per gli account admin');
    expect(html).toContain('I miei Brand');
    expect(html).toContain('Nuovo Brand');
    expect(html).toContain('Piede Prova Modena');
    expect(html).toContain('Piede Prova Parma');
  });

  it('dice che abbonamento e crediti sono dell\'account, e parla di centri e sedi', () => {
    con(false, [MODENA, PARMA]);
    const html = pagina();
    expect(html).toContain('Hai più centri o più sedi? Crea un brand per ognuno');
    expect(html).toContain('Abbonamento e crediti sono dell&#x27;account: valgono per tutti i tuoi brand.');
  });

  it('l\'admin vede la pagina di prima, senza la riga sull\'abbonamento', () => {
    con(true, [MODENA]);
    const html = pagina();
    expect(html).toContain('Gestisci i brand dei tuoi clienti.');
    expect(html).not.toContain('nota-abbonamento');
    expect(html).toContain('aria-label="Elimina Piede Prova Modena"');
  });

  it('chi non è admin non elimina l\'unico brand che ha; con due sì', () => {
    con(false, [MODENA]);
    expect(pagina()).not.toContain('aria-label="Elimina');
    con(false, [MODENA, PARMA]);
    expect(pagina().match(/aria-label="Elimina /g)).toHaveLength(2);
  });

  it('senza brand propone di creare il primo', () => {
    con(false, []);
    expect(pagina()).toContain('Crea il primo brand');
  });
});

describe('il selettore «Brand attivo» nel menu', () => {
  it('chi non è admin lo vede solo con più di un brand', () => {
    con(false, [MODENA]);
    expect(selettore(true)).toBe('');
    con(false, []);
    expect(selettore(true)).toBe('');
    con(false, [MODENA, PARMA], true);
    expect(selettore(true)).toBe('');
    con(false, [MODENA, PARMA]);
    expect(selettore(true)).toContain('Brand attivo');
    expect(selettore(true)).toContain('Piede Prova Modena');
  });

  it('per l\'admin resta com\'era: sempre', () => {
    con(true, [MODENA]);
    expect(selettore(false)).toContain('Brand attivo');
    con(true, []);
    expect(selettore(false)).toContain('Crea il tuo brand');
    con(true, [MODENA], true);
    expect(selettore(false)).toContain('Caricamento brand...');
  });
});

describe('le regole', () => {
  it('la voce del menu è la stessa per tutti', () => {
    expect(VOCE_MIEI_BRAND).toEqual({ to: '/brands', label: 'I miei Brand' });
  });
  it('selettore, eliminazione e testi', () => {
    expect(mostraSelettoreBrand(true, 0)).toBe(true);
    expect(mostraSelettoreBrand(false, 1)).toBe(false);
    expect(mostraSelettoreBrand(false, 2)).toBe(true);
    expect(mostraSelettoreBrand(false, 2, true)).toBe(false);
    expect(puoEliminareBrand(true, 1)).toBe(true);
    expect(puoEliminareBrand(false, 1)).toBe(false);
    expect(puoEliminareBrand(false, 2)).toBe(true);
    expect(testiMieiBrand(true).nota).toBeNull();
    expect(testiMieiBrand(false).nota).toMatch(/dell'account/);
  });
});
