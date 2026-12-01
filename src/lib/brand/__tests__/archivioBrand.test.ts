import { describe, it, expect, vi } from 'vitest';
import { brandValido, creaConBrand, filtroDelBrand, mancaColonnaBrand } from '../archivioBrand';

const ID = '674adee5-df03-4a40-a3d2-289aaae8b399';

describe('archivio per brand (prova dal vivo del 01/12/2026)', () => {
  it('accetta solo uuid veri, che finiscono dentro un filtro', () => {
    expect(brandValido(ID)).toBe(ID);
    expect(brandValido(` ${ID.toUpperCase()} `)).toBe(ID);
    expect(brandValido(`${ID},brand_id.is.null`)).toBeNull();
    expect(brandValido('')).toBeNull();
    expect(brandValido(null)).toBeNull();
    expect(brandValido(undefined)).toBeNull();
  });

  it('il filtro tiene i contenuti del brand e quelli senza brand', () => {
    expect(filtroDelBrand(ID)).toBe(`brand_id.eq.${ID},brand_id.is.null`);
  });

  it('riconosce gli errori della colonna che manca, in lettura e in scrittura', () => {
    expect(mancaColonnaBrand({ code: '42703', message: 'column generated_contents.brand_id does not exist' })).toBe(true);
    expect(mancaColonnaBrand({ code: 'PGRST204', message: "Could not find the 'brand_id' column of 'generated_contents' in the schema cache" })).toBe(true);
    expect(mancaColonnaBrand({ code: '42703', message: 'column generated_contents.altro does not exist' })).toBe(false);
    expect(mancaColonnaBrand({ code: '42501', message: 'new row violates row-level security policy' })).toBe(false);
    expect(mancaColonnaBrand(null)).toBe(false);
  });

  it('senza la colonna rifà la richiesta senza brand, e dopo non la prova più', async () => {
    const conBrand = creaConBrand();
    const richiesta = vi.fn(async (brand: string | null) => (brand
      ? { data: null, error: { code: 'PGRST204', message: "Could not find the 'brand_id' column" } }
      : { data: [1], error: null }));
    const prima = await conBrand(ID, richiesta);
    expect(prima).toEqual({ data: [1], error: null });
    expect(richiesta.mock.calls.map((c) => c[0])).toEqual([ID, null]);
    await conBrand(ID, richiesta);
    expect(richiesta.mock.calls.map((c) => c[0])).toEqual([ID, null, null]);
  });

  it('con la colonna, una sola richiesta col brand; gli altri errori restano', async () => {
    const conBrand = creaConBrand();
    const ok = vi.fn(async (brand: string | null) => ({ data: brand, error: null }));
    expect((await conBrand(ID, ok)).data).toBe(ID);
    expect(ok).toHaveBeenCalledTimes(1);
    const rls = vi.fn(async () => ({ data: null, error: { code: '42501', message: 'row-level security' } }));
    expect((await conBrand(ID, rls)).error?.code).toBe('42501');
    expect(rls).toHaveBeenCalledTimes(1);
  });

  it('senza brand valido parte subito senza brand', async () => {
    const conBrand = creaConBrand();
    const richiesta = vi.fn(async (brand: string | null) => ({ data: brand, error: null }));
    await conBrand(null, richiesta);
    await conBrand('non-un-id', richiesta);
    expect(richiesta.mock.calls.map((c) => c[0])).toEqual([null, null]);
  });
});
