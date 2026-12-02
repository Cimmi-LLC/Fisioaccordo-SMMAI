import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import RisultatoAnalisi from '../RisultatoAnalisi';

// Risultato come lo scriveva il modello nella v5: chiavi e testi con il gergo inglese.
const vecchio = {
  score: 85,
  analysis: 'Il voiceover è chiaro e l\'hook ferma lo scorrimento.',
  patterns: {
    hook_type: 'Visual stopper con domanda',
    cta_style: 'Call to action a commentare',
    hashtag_strategy: 'Pochi hashtag di nicchia',
    emotional_triggers: ['Curiosità', 'Trigger di paura'],
    structure: ['Hook: domanda', 'Takeaway finale'],
  },
  visual_analysis: 'Testo on-screen sempre visibile.',
  audio_analysis: 'Voiceover calmo.',
  takeaways: ['Usa un hook visivo'],
};

describe('RisultatoAnalisi', () => {
  it('niente etichette né testi inglesi, anche sulle analisi salvate prima', () => {
    const html = renderToStaticMarkup(<RisultatoAnalisi result={vecchio} onNuovoScript={() => {}} />);
    expect(html).not.toMatch(/\b(Hook|Takeaway|Trigger|Voiceover|Pattern|on-screen|Visual stopper|Call to action)\b/i);
    expect(html).toContain('Gancio');
    expect(html).toContain('Da portare nei tuoi reel');
    expect(html).toContain('rifalla per vedere da dove vengono i punti');
    expect(html).toContain('Scrivi uno script da questo reel');
  });

  it('punteggio voce per voce, con cosa ha tolto punti, e cosa migliorare', () => {
    const html = renderToStaticMarkup(
      <RisultatoAnalisi
        onNuovoScript={() => {}}
        result={{
          ...vecchio,
          score: 99,
          punteggio_voci: [
            { chiave: 'gancio', punti: 22, motivo: 'Domanda nei primi 2 secondi.' },
            { chiave: 'chiarezza', punti: 18, motivo: 'Chiaro.' },
            { chiave: 'ritmo', punti: 14, motivo: 'Tre secondi fermi a metà.' },
            { chiave: 'testi_audio', punti: 15, motivo: 'Sottotitoli sempre.' },
            { chiave: 'chiusura', punti: 6, motivo: 'Due inviti insieme.' },
            { chiave: 'credibilita', punti: 10, motivo: 'Esempio concreto.' },
          ],
          cosa_migliorare: ['Taglia i tre secondi fermi a 0:12.', 'Chiudi con un solo invito.'],
        }}
      />,
    );
    expect(html).toContain('>85<');
    expect(html).toContain('14/20');
    expect(html).toContain('Meno 6: ');
    expect(html).toContain('Cosa migliorare');
    expect(html).toContain('Taglia i tre secondi fermi a 0:12.');
    expect(html).not.toContain('rifalla per vedere');
  });
});
