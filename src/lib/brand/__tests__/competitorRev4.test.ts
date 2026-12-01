// Note revisione v4 del reparto social (27/11/2026), sezione Competitor.
import { describe, it, expect } from 'vitest';
import { notaLetti, numeriDaiPost, numeriVeri, parlaDiCoseNonLette, pulisciAnalisiCompetitor } from '../analisiCompetitor';

describe('due numeri veri al posto del punteggio', () => {
  it('visualizzazioni medie e frequenza', () => {
    const n = numeriDaiPost([{ views: 1000, likes: 10 }, { views: 3000, likes: 20 }, { views: 2000, likes: 30 }], 'circa 3 post a settimana');
    expect(n).toEqual({ post_letti: 3, views_medie: 2000, like_medi: 20, commenti_medi: null, frequenza: 'circa 3 post a settimana' });
    expect(numeriVeri({ numeri: n })).toEqual([
      { etichetta: 'Visualizzazioni medie per video', valore: '2000' },
      { etichetta: 'Quanto pubblica', valore: 'circa 3 post a settimana' },
    ]);
  });

  it('senza visualizzazioni i like medi; le analisi vecchie funzionano', () => {
    expect(numeriVeri({ scraped_metrics: { avg_likes: 1520, posts_analyzed: 12 }, content_strategy: { posting_frequency: 'circa un post al giorno' }, overall_score: 82 }))
      .toEqual([
        { etichetta: 'Like medi per post', valore: (1520).toLocaleString('it-IT') },
        { etichetta: 'Quanto pubblica', valore: 'circa un post al giorno' },
      ]);
    expect(numeriVeri({})).toEqual([]);
  });

  it('like a zero su tutti i video = dato che manca', () => {
    expect(numeriDaiPost([{ likes: 0 }, { likes: 0 }, { likes: 0 }], null).like_medi).toBeNull();
  });

  it('dice su cosa si basa', () => {
    expect(notaLetti({ numeri: { post_letti: 12 } })).toMatch(/ultimi 12 post: didascalie e numeri/);
    expect(notaLetti({ data_source: 'virali', scraped_metrics: { posts_analyzed: 8 } })).toMatch(/8 video della libreria/);
    expect(notaLetti({})).toBeNull();
  });
});

describe('solo su quello che si è letto', () => {
  it('fuori storie, bio, grafica e risposte ai commenti', () => {
    expect(parlaDiCoseNonLette('Usa molto le storie con sondaggi')).toBe(true);
    expect(parlaDiCoseNonLette('Bio poco chiara, manca il link')).toBe(true);
    expect(parlaDiCoseNonLette('Grafiche curate e coerenti')).toBe(true);
    expect(parlaDiCoseNonLette('Risponde ai commenti in modo puntuale')).toBe(true);
    expect(parlaDiCoseNonLette('Didascalie lunghe che spiegano il perché del dolore')).toBe(false);
    expect(parlaDiCoseNonLette('I reel sul collo fanno il triplo dei like')).toBe(false);
  });

  it('pulizia completa: niente punteggio, idee filtrate', () => {
    const a = pulisciAnalisiCompetitor({
      overall_score: 78,
      engagement_rate: 'alto',
      strengths: ['Didascalie chiare e lunghe', 'Highlight ben organizzati', 'Storie di successo dei pazienti'],
      weaknesses: ['Feed poco curato', 'Pochi video sul ginocchio'],
      opportunities: ['Sviluppare un metodo proprietario', 'Parlare di cervicale da scrivania'],
      content_ideas: [
        { idea: 'Il viaggio di un paziente dalla difficoltà al recupero', format: 'reel', why: 'emoziona' },
        { idea: 'Collaborazioni con marchi di cuscini cervicali', format: 'post', why: 'visibilità' },
        { idea: 'Tre posizioni da evitare al computer', format: 'carosello', why: 'tema richiesto' },
      ],
    }, { sanitario: true });
    expect(a).not.toHaveProperty('overall_score');
    expect(a).not.toHaveProperty('engagement_rate');
    expect(a.strengths).toEqual(['Didascalie chiare e lunghe']);
    expect(a.weaknesses).toEqual(['Pochi video sul ginocchio']);
    expect(a.opportunities).toEqual(['Parlare di cervicale da scrivania']);
    expect(a.content_ideas.map((i: { idea: string }) => i.idea)).toEqual(['Tre posizioni da evitare al computer']);
    expect(a.tolte).toBe(6);
  });

  // Analisi salvata il 18/07/2026, riletta nella prova dal vivo del 01/12/2026.
  it('analisi salvate prima della v4: fuori le voci «ipotetiche» e i casi studio dei pazienti', () => {
    const a = pulisciAnalisiCompetitor({
      strengths: ['Contenuti educativi chiari', 'Capacità di interagire con la community tramite domande e risposte (ipotetico)'],
      content_strategy: { best_format: 'Reel', main_topics: ['Esercizi pratici per la postura', 'Storie di successo e testimonianze (ipotetiche)'] },
      opportunities: ['Creare rubriche fisse', 'Approfondire casi studio reali (anonimizzati) dei pazienti'],
    }, { sanitario: true });
    expect(a.strengths).toEqual(['Contenuti educativi chiari']);
    expect(a.content_strategy.main_topics).toEqual(['Esercizi pratici per la postura']);
    expect(a.content_strategy.best_format).toBe('Reel');
    expect(a.opportunities).toEqual(['Creare rubriche fisse']);
    expect(a.tolte).toBe(3);
    const altro = pulisciAnalisiCompetitor({ content_strategy: { main_topics: ['Storie di successo dei clienti', 'Tendenze (ipotetiche)'] } }, { sanitario: false });
    expect(altro.content_strategy.main_topics).toEqual(['Storie di successo dei clienti']);
  });
});
