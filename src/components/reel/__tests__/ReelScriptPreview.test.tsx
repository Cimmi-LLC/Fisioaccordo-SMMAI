import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));

import ReelScriptPreview from '../ReelScriptPreview';
import { righeDelloScript } from '../semaforoReel';
import { FRASE_CAUTELA, avvisiSemaforo } from '@/lib/brand/semaforo';
import type { ReelScript } from '@/types/reel';

// Revisione v4 e v5 del reparto social: il semaforo nei Reel, sotto lo
// script e prima di Copia e Pubblica. Brand di prova inventato.

const BRAND = {
  professione: 'fisioterapista',
  nome_business: 'Studio di prova',
  servizi: ['Terapia manuale', 'Vertigini da cervicale'],
  fatti_studio: 'La prima visita dura 45 minuti. Si prenota su WhatsApp.',
  parole_da_evitare: [],
} as never;

const SCRIPT: ReelScript = {
  titolo_reel: 'La prima visita, passo per passo',
  durata_stimata: '30 secondi detti (75 parole)',
  sezioni: [
    { nome: 'GANCIO', testo: 'Ti chiedi cosa succede alla prima visita?', testo_a_schermo: 'Prima visita: cosa succede', inquadratura: 'Primo piano', timing: '0-3 s' },
    { nome: 'RISPOSTA', testo: 'La prima visita dura 45 minuti e parte da come ti muovi.', testo_a_schermo: '45 minuti', inquadratura: '', timing: '3-7 s' },
    { nome: 'AZIONE', testo: `Prima di venire, per due minuti segna su un foglio quando senti il fastidio. ${FRASE_CAUTELA}`, testo_a_schermo: 'Segna quando', inquadratura: '', timing: '7-20 s' },
    { nome: 'CTA', testo: 'Scrivimi VISITA nei commenti e ti dico come prenotare su WhatsApp.', testo_a_schermo: 'Scrivi VISITA', inquadratura: '', timing: '20-30 s' },
  ],
  script_completo: '',
  caption_instagram: 'Cosa succede alla prima visita?\n\n👉 Scrivimi VISITA',
  hashtag_suggeriti: ['fisioterapia', 'terapiamanuale'],
  da_rivedere: [
    ...avvisiSemaforo('Ogni settimana in studio vedo persone con questo problema.', { sanitario: true, fonti: '' }),
    'frase che fa sembrare insicuro chi parla: «Forse ci dici»',
  ],
};

describe('semaforo dello script reel', () => {
  it('v5: costo e parcheggio chiesti e non nei Fatti dello studio sono detti sotto lo script', () => {
    const righe = righeDelloScript(SCRIPT, BRAND, { tema: 'La prima visita: quanto dura, quanto costa e dove si parcheggia', ultimi: [] });
    const fatti = righe.find((r) => r.id === 'fatti')!;
    expect(fatti.voci.map((v) => v.perche)).toContain('Non ho parlato di costo e parcheggio perché non sono nei Fatti dello studio: aggiungili nel Brand Kit.');
    // I 45 minuti stanno nei Fatti e i «due minuti» sono la dose del gesto: non sono fatti inventati.
    expect(fatti.voci.some((v) => /45 minuti|due minuti/.test(v.frase))).toBe(false);
    // La cautela c'è già: la riga è verde.
    expect(righe.find((r) => r.id === 'cautele')!.verde).toBe(true);
  });

  it('un numero a schermo che il parlato non dice resta giallo', () => {
    const s = { ...SCRIPT, sezioni: SCRIPT.sezioni.map((x, i) => (i === 1 ? { ...x, testo_a_schermo: '60 minuti' } : x)) };
    const fatti = righeDelloScript(s, BRAND, { tema: 'La prima visita', ultimi: [] }).find((r) => r.id === 'fatti')!;
    expect(fatti.verde).toBe(false);
    expect(fatti.voci.some((v) => v.frase === '60 minuti')).toBe(true);
  });

  it('«Ogni settimana in studio vedo persone…» detto nello script resta giallo', () => {
    const s = { ...SCRIPT, sezioni: SCRIPT.sezioni.map((x, i) => (i === 0 ? { ...x, testo: 'Ogni settimana in studio vedo persone che arrivano senza sapere cosa aspettarsi.' } : x)) };
    const fatti = righeDelloScript(s, BRAND, { tema: 'La prima visita', ultimi: [] }).find((r) => r.id === 'fatti')!;
    expect(fatti.voci.some((v) => v.frase.startsWith('Ogni settimana in studio vedo persone'))).toBe(true);
  });
});

describe('anteprima dello script', () => {
  const righe = righeDelloScript(SCRIPT, BRAND, { tema: 'La prima visita: quanto dura, quanto costa e dove si parcheggia', ultimi: [] });

  it('il pannello del semaforo sta sotto lo script, prima di Copia e Pubblica', () => {
    const html = renderToStaticMarkup(
      <ReelScriptPreview
        script={SCRIPT}
        generating={false}
        onRegenerate={() => {}}
        onCopyScript={() => {}}
        onCopyCaption={() => {}}
        onPublish={() => {}}
        semaforo={{ righe, testo: 'x', onCambiaTesto: () => {} }}
      />,
    );
    const semaforo = html.indexOf('Semaforo prima di registrare e pubblicare');
    expect(semaforo).toBeGreaterThan(html.indexOf('Caption Instagram'));
    expect(semaforo).toBeLessThan(html.indexOf('Copia Script'));
    expect(html).toContain('Non ho parlato di costo e parcheggio');
  });

  it('rev8, un solo controllo: niente riquadro «Da rivedere», la durata è una voce del semaforo', () => {
    const html = renderToStaticMarkup(
      <ReelScriptPreview script={SCRIPT} generating={false} onRegenerate={() => {}} onCopyScript={() => {}} onCopyCaption={() => {}} />,
    );
    expect(html).not.toContain('Da rivedere prima di registrare');
    expect(html).not.toContain('Forse ci dici');
    // Lo script dice circa 20 secondi: con 30 scelti la riga «Durata e forma» è gialla.
    const conDurata = righeDelloScript({ ...SCRIPT, durata_scelta: 30 }, BRAND, { tema: 'La prima visita', ultimi: [] });
    const forma = conDurata.find((r) => r.id === 'forma')!;
    expect(forma.verde).toBe(false);
    expect(forma.voci[0].perche).toMatch(/meno dei 30 scelti/);
    // Senza durata nota la riga c'è ma non inventa niente.
    expect(righeDelloScript(SCRIPT, BRAND, { tema: 'La prima visita', ultimi: [] }).find((r) => r.id === 'forma')!.verde).toBe(true);
  });

  it('caption o hashtag mancanti non fanno sparire la pagina', () => {
    const rotto = { ...SCRIPT, caption_instagram: undefined, hashtag_suggeriti: undefined, sezioni: undefined } as unknown as ReelScript;
    expect(() => renderToStaticMarkup(
      <ReelScriptPreview script={rotto} generating={false} onRegenerate={() => {}} onCopyScript={() => {}} onCopyCaption={() => {}} />,
    )).not.toThrow();
  });
});

describe('PR #61: la stessa spiegazione di un reel di prima', () => {
  const tesi = 'La prima visita dura 45 minuti e parte da come ti muovi.';
  it('la riga «Già detto» dice in quale reel era', () => {
    const riga = (ultimi: never[]) => righeDelloScript(SCRIPT, BRAND, { tema: 'prima visita', ultimi }).find((r) => r.id === 'gia_detto')!;
    expect(riga([{ titolo: 'Il primo incontro', gancio: 'Un altro inizio.', tesi, formato: 'reel' }] as never[]).voci.map((v) => v.perche))
      .toContain('Questa frase c\'è già, quasi uguale, nel reel «Il primo incontro».');
    expect(riga([]).verde).toBe(true);
  });
});
