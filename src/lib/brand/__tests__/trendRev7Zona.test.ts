import { describe, it, expect } from 'vitest';

import { esempiPerTema, esempiInTema, zonaPrincipale } from '../ideeSicure';

// Revisione v7 (08/12/2026), Trend: sotto «compensazioni posturali», cercando
// «mal di schiena e cervicale», c'erano due video sulla caviglia che
// nominavano anche la schiena. Video inventati.

const libreria = [
  { id: 'caviglia', handle: 'a', piattaforma: 'instagram', url: 'u1', views: 90000, outlier: 7, didascalia: 'Distorsione alla caviglia: come cambia la postura fino alla schiena #compensazioni' },
  { id: 'piede', handle: 'b', piattaforma: 'tiktok', url: 'u2', views: 60000, outlier: 5, didascalia: 'Piede piatto e compensazioni posturali che arrivano alla schiena' },
  { id: 'schiena', handle: 'c', piattaforma: 'instagram', url: 'u3', views: 4000, outlier: 1.2, didascalia: 'Mal di schiena: le compensazioni posturali di chi sta seduto' },
  { id: 'cervicale', handle: 'd', piattaforma: 'instagram', url: 'u4', views: 3000, outlier: 1.1, didascalia: 'Cervicale e compensazioni posturali al computer' },
];

describe('zonaPrincipale: la parte del corpo nominata per prima', () => {
  it('la prima nominata vince, anche se dopo se ne nominano altre', () => {
    expect(zonaPrincipale('Distorsione alla caviglia: come cambia la postura fino alla schiena')).toBe('piede');
    expect(zonaPrincipale('Mal di schiena e cervicale')).toBe('schiena');
    expect(zonaPrincipale('Vertigini posizionali')).toBeNull();
    expect(zonaPrincipale(undefined)).toBeNull();
  });
});

describe('video di esempio sulla stessa parte del corpo della ricerca', () => {
  it('sotto «compensazioni posturali» cercando schiena e cervicale niente video sulla caviglia o sul piede', () => {
    const ids = esempiPerTema('Compensazioni posturali', libreria, 4, 'mal di schiena e cervicale').map((e) => e.id);
    expect(ids).not.toContain('caviglia');
    expect(ids).not.toContain('piede');
    expect(ids).toEqual(expect.arrayContaining(['schiena', 'cervicale']));
  });

  it('se tema e nicchia non nominano parti del corpo non si toglie niente', () => {
    const ids = esempiPerTema('Compensazioni posturali', libreria, 4).map((e) => e.id);
    expect(ids).toEqual(expect.arrayContaining(['caviglia', 'piede', 'schiena', 'cervicale']));
  });

  it('se è il tema a nominare la caviglia, il video sulla caviglia resta', () => {
    const ids = esempiPerTema('Compensazioni posturali dopo una distorsione alla caviglia', libreria, 4).map((e) => e.id);
    expect(ids).toContain('caviglia');
    expect(ids).not.toContain('cervicale');
  });

  it('gli esempi già salvati si rileggono con la stessa regola, col tema dell\'idea', () => {
    const esempi = [
      { id: '1', argomento: 'Distorsione alla caviglia: come cambia la postura fino alla schiena' },
      { id: '2', argomento: 'Mal di schiena: le compensazioni posturali di chi sta seduto' },
    ];
    expect(esempiInTema(esempi, 'mal di schiena e cervicale', 'Compensazioni posturali').map((e) => e.id)).toEqual(['2']);
    // Senza nicchia né tema con parti del corpo, come prima.
    expect(esempiInTema(esempi, '').map((e) => e.id)).toEqual(['1', '2']);
  });
});
