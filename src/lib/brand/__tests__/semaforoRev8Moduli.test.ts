import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { claimSanitari } from '../metodoCopy';
import { semaforo } from '../semaforo';
import { azionePerIlPaziente, cautelaNellAzione, vociDurataEForma, avvisoAltraProfessione } from '../copioneReel';
import { archivioDiConfronto, ultimiDaCopioni } from '../archivioConfronto';
import { vociFormaDelCopione } from '../virali';
import { avvisoTema, avvisoDopoRisultati, ideaDaScartare } from '../ideeSicure';
import { fuoriNicchia } from '../../storiePrompt';
import { esitoLettoValido, righeRecensione } from '../../storieSemaforo';

// Rev8 (note revisione v6): i pezzi del semaforo nei moduli (reel, copioni dei
// Video virali, Trend, Storie). Esempi inventati: nessun nome, indirizzo o
// recensione vera di terzi.

const sorgente = (p: string) => readFileSync(resolve(__dirname, '../../../..', p), 'utf8');

describe('rev8 · cautela solo dopo un gesto o un sintomo (reel e copioni)', () => {
  it('annotare, osservare, prenotare e un testo che non parla di corpo non chiedono la cautela', () => {
    expect(azionePerIlPaziente('Per una settimana annota ogni pasto su un quaderno.')).toBe(false);
    expect(azionePerIlPaziente('Stasera osserva allo specchio come stai in piedi.')).toBe(false);
    expect(azionePerIlPaziente('Prenota la prima visita dal modulo sul sito.')).toBe(false);
    expect(azionePerIlPaziente('Apri il conto e compra la tua prima moneta digitale.')).toBe(false);
  });
  it('un gesto col corpo la chiede ancora', () => {
    expect(azionePerIlPaziente('Domattina, prima di alzarti, gira piano la testa a destra e a sinistra.')).toBe(true);
  });
  it('cautelaNellAzione non la aggiunge dopo «annota ogni pasto»', () => {
    const sezioni = [{ nome: 'AZIONE', testo: 'Per una settimana annota ogni pasto.' }, { nome: 'CTA', testo: 'Scrivimi PASTI nei commenti.' }];
    expect(cautelaNellAzione(sezioni)).toEqual(sezioni);
  });
  it('il prompt dei reel non chiede più la cautela «SEMPRE»', () => {
    const f = sorgente('supabase/functions/generate-reel-script/index.ts');
    expect(f).not.toMatch(/Chiudila SEMPRE/);
    expect(f).toMatch(/Non va dopo un'azione che non tocca il corpo/);
  });
});

describe('rev8 · un solo controllo nei reel: «Durata e forma»', () => {
  it('troppo lungo o troppo corto diventa una voce del semaforo', () => {
    const parole = (n: number) => Array.from({ length: n }, () => 'parola').join(' ');
    const lungo = vociDurataEForma({ sezioni: [{ nome: 'SPIEGAZIONE', testo: parole(200) }] }, { durata: 30 });
    expect(lungo.some((v) => /più dei 30/.test(v.perche))).toBe(true);
    expect(vociDurataEForma({ sezioni: [{ nome: 'SPIEGAZIONE', testo: parole(10) }] }, { durata: 45 }).some((v) => /meno dei 45/.test(v.perche))).toBe(true);
  });
  it('la riga compare solo quando le voci di forma sono passate', () => {
    expect(semaforo('Testo qualsiasi.', { sanitario: true }).some((r) => r.id === 'forma')).toBe(false);
    expect(semaforo('Testo qualsiasi.', { sanitario: true, forma: [] }).find((r) => r.id === 'forma')?.verde).toBe(true);
  });
  it('la pagina non mostra più il riquadro «Da rivedere prima di registrare»', () => {
    expect(sorgente('src/components/reel/ReelScriptPreview.tsx')).not.toMatch(/Da rivedere prima di registrare/);
  });
});

describe('rev8 · copione dei Video virali: una sola CTA', () => {
  const base = {
    frasi: ['Hai la schiena rigida la mattina?', 'Il motivo è la notte ferma.', 'Chi commenta riceve: SCHIENA.'],
    cta: 'Chi commenta riceve: SCHIENA.',
    testi_a_schermo: [{ quando: '0-3 s', testo: 'Schiena rigida?' }],
    didascalia: 'Schiena rigida al mattino.\nCompila il modulo sul nostro sito per prenotare.',
  };
  it('commenti e modulo nello stesso video: si segna il modulo', () => {
    const v = vociFormaDelCopione(base);
    expect(v).toHaveLength(1);
    expect(v[0].frase).toBe('Compila il modulo sul nostro sito per prenotare.');
    expect(v[0].tipo).toBe('forma');
  });
  it('un invito solo: niente voce', () => {
    expect(vociFormaDelCopione({ ...base, didascalia: 'Schiena rigida al mattino.' })).toEqual([]);
  });
  it('il prompt chiede una sola CTA in frasi, testi a schermo e didascalia', () => {
    expect(sorgente('src/lib/brand/virali.ts')).toMatch(/Una sola CTA in tutto il video/);
  });
});

describe('rev8 · un solo archivio per «Già detto»', () => {
  it('i copioni diventano contenuti precedenti col formato', () => {
    const u = ultimiDaCopioni([{ copione: { argomento: 'Schiena rigida al mattino', hook_parlato: 'Hai la schiena rigida?', frasi: ['Hai la schiena rigida?', 'Il motivo è la notte ferma.'], cta: 'Commenta SCHIENA' }, creato_il: '2026-12-01T10:00:00Z' }]);
    expect(u).toHaveLength(1);
    expect(u[0].formato).toBe('copione');
    expect(u[0].tesi).toMatch(/notte ferma/);
  });
  it('col formato «primo» i suoi vengono prima', () => {
    const tutti = archivioDiConfronto({
      storico: [{ title: 'Post sul collo', topic: 'collo', created_at: '2026-12-02T10:00:00Z', generation_type: 'post', preview: 'Il collo rigido', metadata: {} }],
      copioni: [{ copione: { argomento: 'Schiena', hook_parlato: 'Schiena rigida?', frasi: ['Schiena rigida?', 'Due', 'Tre'] }, creato_il: '2026-12-01T10:00:00Z' }],
    }, { primo: 'copione' });
    expect(tutti[0].formato).toBe('copione');
  });
  it('post, reel e copioni leggono lo stesso archivio sul server', () => {
    for (const f of ['generate-content', 'generate-reel-script', 'duplica-video']) {
      expect(sorgente(`supabase/functions/${f}/index.ts`)).toMatch(/leggiArchivio(?:DiConfronto|PerReel)\(/);
    }
    const lettore = sorgente('supabase/functions/_shared/leggiArchivio.ts');
    for (const tabella of ['generation_history', 'generated_story_batches', 'generated_contents', 'virali_copioni']) expect(lettore).toContain(tabella);
  });
});

describe('rev8 · zone del corpo per significato', () => {
  const kitSpalla = 'Studio di fisioterapia per la spalla\nServizi: riabilitazione della spalla';
  const kitGinocchio = 'Studio di fisioterapia per il ginocchio\nServizi: riabilitazione del ginocchio';
  it('in una storia sulla spalla il braccio non è fuori nicchia', () => {
    expect(fuoriNicchia('Il dolore alla spalla quando alzi il braccio per pettinarti.', kitSpalla)).toEqual([]);
  });
  it('in una storia sul ginocchio la gamba non è fuori nicchia', () => {
    expect(fuoriNicchia('Quando pieghi la gamba il ginocchio scricchiola.', kitGinocchio)).toEqual([]);
  });
  it('la schiena resta fuori per uno studio della spalla', () => {
    expect(fuoriNicchia('Esercizio per la schiena da fare la sera.', kitSpalla)).toEqual(['schiena']);
  });
});

describe('rev8 · altra professione: servizi del Kit, anche nei Trend', () => {
  const kitFisio = { servizi: ['Fisioterapia ortopedica'], descrizione: 'Studio di fisioterapia', temi_chiave: ['mal di schiena'] };
  const kitConNutrizione = { servizi: ['Fisioterapia ortopedica', 'Consulenza nutrizionale'], descrizione: 'Studio di fisioterapia', temi_chiave: ['mal di schiena'] };
  it('Trend: la dieta per uno studio senza nutrizione avvisa', () => {
    expect(avvisoTema('La dieta per dimagrire dopo le feste', kitFisio as never, 'fisioterapia')).toMatch(/altra professione/);
    expect(avvisoDopoRisultati('La dieta per dimagrire dopo le feste', kitFisio as never, 'fisioterapia', ['idea uno'])).toMatch(/altra professione/);
  });
  it('Trend: con la nutrizione fra i servizi non avvisa per altra professione', () => {
    expect(avvisoTema('La dieta per dimagrire dopo le feste', kitConNutrizione as never, 'fisioterapia') || '').not.toMatch(/altra professione/);
  });
  it('reel: l\'avviso guarda ai servizi', () => {
    expect(avvisoAltraProfessione('Perdere peso dopo le feste', 'Fisioterapista', ['Consulenza nutrizionale'])).toBe('');
    expect(avvisoAltraProfessione('Perdere peso dopo le feste', 'Fisioterapista', ['Fisioterapia ortopedica'])).toMatch(/altra professione/);
  });
  it('find-trends passa i servizi alla regola', () => {
    expect(sorgente('supabase/functions/find-trends/index.ts')).toMatch(/regolaAltraProfessione\(niche, .*\?\.servizi, chi\)/);
  });
});

describe('rev8 · «senza dolore» (dal ramo fix/rev8-avvio)', () => {
  it('accanto a un gesto, al movimento o a un trattamento è una promessa', () => {
    expect(claimSanitari('Il movimento senza dolore come base per stare bene.').some((c) => c.cosa === 'nessun dolore promesso')).toBe(true);
    expect(claimSanitari('Un trattamento indolore per la schiena.').some((c) => c.cosa === 'nessun dolore promesso')).toBe(true);
    expect(claimSanitari('Tre esercizi per muoverti senza fastidi.').some((c) => c.cosa === 'nessun dolore promesso')).toBe(true);
  });
  it('descrivere un segnale o metterlo come condizione non è una promessa', () => {
    expect(claimSanitari('La spalla può essere rigida anche senza dolore.')).toEqual([]);
    expect(claimSanitari('Se riesci a camminare senza dolore, prova a salire le scale.')).toEqual([]);
  });
  it('i titoli dei Trend con «senza dolore» vengono tolti', () => {
    expect(ideaDaScartare('Il movimento senza dolore come base della giornata', { sanitario: true })).toBe('promette un risultato');
  });
  it('«torni a muoverti senza dolore» è una voce sola', () => {
    const r = semaforo('Così torni a muoverti senza dolore.', { sanitario: true }).find((x) => x.id === 'promesse')!;
    expect(r.voci).toHaveLength(1);
  });
});

describe('rev8 · recensioni: l\'esito letto dal modello', () => {
  const studio = { name: 'Studio di prova', city: 'Città di prova', sanitario: true, coseDaNonDire: [] } as never;
  const oggi = new Date('2026-12-04T10:00:00Z');
  it('se le regole fisse non vedono niente, la voce del modello copre la recensione', () => {
    const testo = 'Persona molto attenta, ho seguito ogni indicazione e adesso sono dove volevo essere.';
    const senza = righeRecensione(testo, studio, oggi).find((r) => r.id === 'promesse')!;
    expect(senza.verde).toBe(true);
    const con = righeRecensione(testo, studio, oggi, { esitoLetto: true }).find((r) => r.id === 'promesse')!;
    expect(con.verde).toBe(false);
  });
  it('solo «esito: true» con un testo vale', () => {
    expect(esitoLettoValido({ text: 'Bravissima', esito_letto: 'Bravissima' })).toBe(true);
    expect(esitoLettoValido({ text: 'Bravissima' })).toBe(false);
  });
});
