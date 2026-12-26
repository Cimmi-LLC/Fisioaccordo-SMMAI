// Revisione v4 e v5 (02/12/2026), pagina Post e caroselli: le parti della
// pagina che non stanno in brand/postCaroselli (testo unito del semaforo,
// costo prima di generare, Archivio, pertinenza del tema, messaggi).
// Nomi e studi di fantasia: il repository è pubblico.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(), functions: { invoke: vi.fn() } } }));

import { avvisiFuoriSemaforo, kitPerPertinenza, riportaModifica } from '../carouselText';
import {
  SALDO_NON_DISPONIBILE, costoDeiPost, costoStimato, fraseCostoPost, immaginiDeiPost, testoCrediti,
} from '../costiImmagini';
import { abbinaCaroselli, haImmagini, idCaroselloDi, type CaroselloProdotto } from '@/services/archiveService';
import { richiestaRiscritta, temaDaConfermare, regolaAltraProfessione, regolaTono, esempioTono } from '../brand/semaforo';
import { intervalloTempo, stimaTempi } from '../brand/postCaroselli';

const radice = path.resolve(__dirname, '../../..');
const sorgente = (f: string) => readFileSync(path.join(radice, f), 'utf8');

describe('semaforo sul testo unito: la correzione torna nella parte giusta', () => {
  const parti = ['Collo rigido al mattino: da dove partire', 'Il segreto è il movimento graduato.', 'Scrivici in direct.'];

  it('una frase corretta nella seconda slide cambia solo la seconda slide', () => {
    const nuovo = parti.join('\n\n').replace('Il segreto è il movimento graduato.', 'Il punto è il movimento graduato.');
    expect(riportaModifica(parti, nuovo)).toEqual([parti[0], 'Il punto è il movimento graduato.', parti[2]]);
  });

  it('frase tolta del tutto («Togli la frase»): la parte resta, vuota', () => {
    const nuovo = parti.join('\n\n').replace('Scrivici in direct.', '');
    expect(riportaModifica(parti, nuovo)).toEqual([parti[0], parti[1], '']);
  });

  it('nessuna modifica: le parti tornano uguali', () => {
    expect(riportaModifica(parti, parti.join('\n\n'))).toBe(parti);
  });

  it('una modifica a cavallo di due parti non si può riportare: null', () => {
    const nuovo = parti.join('\n\n').replace('partire\n\nIl segreto', 'partire. Il segreto');
    expect(riportaModifica(parti, nuovo)).toBeNull();
  });

  it('le note del server già coperte dal semaforo non si ripetono sopra il risultato', () => {
    const voci = [
      'Promesse e promozioni: «Risolvi il dolore al collo» promette un esito.',
      'Già detto: il titolo è quasi uguale a un contenuto di ieri.',
      'Copertina cambiata: il titolo prometteva un esito, ho usato «Collo rigido al mattino: da dove partire».',
      'Ho tolto 2 hashtag fuori tema.',
      42,
    ];
    expect(avvisiFuoriSemaforo(voci)).toEqual([voci[2], voci[3]]);
    expect(avvisiFuoriSemaforo(null)).toEqual([]);
  });
});

describe('costo in crediti prima di generare (revisione v4; dal 24/12/2026 si paga la sola copertina)', () => {
  const pilota = { genome: { stile_pilota: 'x' }, image_model: 'nano-2' };
  const normale = { genome: { layout: 'brand_pieno' }, image_model: 'nano-2' };

  it('un post costa 0,10 €, e un carosello costa uguale: le slide dopo la copertina le disegna lo strumento', () => {
    expect(costoDeiPost(normale, 1).testo).toBe('1 immagine × 0,10 € = 0,10 €');
    expect(immaginiDeiPost(1)).toBe(1);
    expect(immaginiDeiPost(3)).toBe(3);
    expect(costoDeiPost(normale, 3).testo).toBe('3 immagini × 0,10 € = 0,30 €');
    expect(immaginiDeiPost(0)).toBe(0);
  });

  it('crediti scritti in italiano, col singolare', () => {
    expect(testoCrediti({ crediti: 6 })).toBe('6 crediti');
    expect(testoCrediti({ crediti: 1 })).toBe('1 credito');
    expect(testoCrediti({ crediti: 0 })).toBe('');
  });

  it('il saldo non esiste nei dati: la riga lo dice invece di inventarlo', () => {
    expect(fraseCostoPost(costoDeiPost(normale, 1))).toBe(`Costo stimato: 1 immagine × 0,10 € = 0,10 € (1 credito), per l'immagine di copertina. ${SALDO_NON_DISPONIBILE}`);
  });

  it('il brand del pilota paga come tutti gli altri: una copertina, non più sei slide', () => {
    expect(costoDeiPost(pilota, 1)).toMatchObject({ immagini: 1, crediti: 1 });
    expect(costoDeiPost(null, 1)).toMatchObject({ immagini: 1, crediti: 1 });
    // Il motore: solo Nano Banana Pro resta Pro; gli altri la copertina la fanno con Nano Banana 2.
    expect(costoDeiPost({ image_model: 'nano-pro' }, 1).crediti).toBe(3);
    expect(costoDeiPost({ image_model: 'gpt-2' }, 1).crediti).toBe(1);
    expect(costoDeiPost({ image_model: 'stock' }, 1).crediti).toBe(1);
    expect(fraseCostoPost(costoStimato('nano-2', 0))).toBe('Costo stimato: gratis.');
  });
});

describe('tempi veri (revisione v4: «tempi reali nel tour»)', () => {
  it('le slide di un carosello da 5 in 10-30 secondi, come misurato dall\'01/12', () => {
    expect(intervalloTempo(stimaTempi(1, 5).slide)).toBe('5-20 secondi');
    expect(intervalloTempo([30, 90])).toBe('30 secondi-2 minuti');
    expect(intervalloTempo([120, 180])).toBe('2-3 minuti');
  });

  it('il tour usa la stessa stima del tasto Genera, non numeri scritti a mano', () => {
    const tour = sorgente('src/components/OnboardingTour.tsx');
    expect(tour).toMatch(/stimaTempi\(1, 5\)/);
    expect(tour).not.toMatch(/~10\s?s|40-60 secondi/);
  });
});

describe('Archivio: il post finito si ritrova, slide comprese (revisione v5)', () => {
  const prodotto = (id: string, title: string, created_at: string, path: string | null = 'u/1.png'): CaroselloProdotto => ({
    id, title, created_at, storage_bucket: 'produced-carousels', slides: [{ index: 0, path }],
  });

  it('l\'id del carosello salvato nella riga', () => {
    expect(idCaroselloDi([{ carousel_id: 'c1' }])).toBe('c1');
    expect(idCaroselloDi(['https://x/1.png', { carousel_id: 'c2' }])).toBe('c2');
    expect(idCaroselloDi(null)).toBeNull();
    expect(idCaroselloDi([{ carousel_id: '' }])).toBeNull();
  });

  it('un id del carosello non è un\'immagine: la riga va ancora a cercare le slide', () => {
    expect(haImmagini([{ carousel_id: 'c1' }])).toBe(false);
    expect(haImmagini(['https://x/1.png'])).toBe(true);
    expect(haImmagini([])).toBe(false);
  });

  it('si abbina prima per id, poi per titolo; vale anche per il post singolo', () => {
    const prodotti = [
      prodotto('c-vecchio', 'Collo rigido al mattino', '2026-11-30T10:00:00Z'),
      prodotto('c-nuovo', 'Collo rigido al mattino', '2026-12-02T10:00:00Z'),
      prodotto('c-singolo', 'Orari di dicembre', '2026-12-02T11:00:00Z'),
      prodotto('c-vuoto', 'Senza slide', '2026-12-02T12:00:00Z', null),
    ];
    const righe = [
      { id: 'r1', title: 'Collo rigido al mattino', post_type: 'carosello', images: [{ carousel_id: 'c-vecchio' }] },
      { id: 'r2', title: 'Collo  rigido al MATTINO', post_type: 'carosello', images: [] },
      { id: 'r3', title: 'Orari di dicembre', post_type: 'post-singolo', images: [{ carousel_id: 'c-singolo' }] },
      { id: 'r4', title: 'Senza slide', post_type: 'carosello', images: [{ carousel_id: 'c-vuoto' }] },
      { id: 'r5', title: 'Collo rigido al mattino', post_type: 'reel', images: [] },
    ];
    const a = abbinaCaroselli(righe, prodotti);
    expect(a.r1?.id).toBe('c-vecchio'); // l'id vince sul titolo più recente
    expect(a.r2?.id).toBe('c-nuovo'); // senza id: lo stesso titolo, il più recente
    expect(a.r3?.id).toBe('c-singolo');
    expect(a.r4).toBeUndefined(); // un carosello senza slide riuscite non si apre
    expect(a.r5).toBeUndefined(); // i reel non hanno slide
  });

  it('il server salva il post finito in Archivio col brand, il testo completo e l\'id del carosello', () => {
    const f = sorgente('supabase/functions/generate-content/index.ts');
    expect(f).toMatch(/salvaNeiContenuti\(db, \{/);
    expect(f).toMatch(/brand_id: brandData\.id/);
    expect(f).toMatch(/content_text: testoDaArchiviare\(copia\)/);
    expect(f).toMatch(/images: carouselId \? \[\{ carousel_id: carouselId \}\] : \[\]/);
    // La pagina non lo salva una seconda volta.
    expect(sorgente('src/hooks/useContentGeneration.ts')).toMatch(/contentId/);
  });
});

describe('pertinenza del tema prima di generare (revisione v4 e v5)', () => {
  const studio = {
    professione: 'fisioterapista',
    nome_business: 'Studio di prova',
    servizi: ['Terapia manuale', 'Esercizio terapeutico'],
    temi_chiave: ['cervicale', 'lombalgia'],
  };
  const kit = kitPerPertinenza(studio);

  it('il testo del Kit ha la professione e i servizi', () => {
    expect(kit).toMatch(/fisioterap/i);
    expect(kit).toMatch(/Terapia manuale/);
  });

  it('«La dieta giusta per dimagrire dopo le feste» chiede conferma: è un\'altra professione', () => {
    const t = temaDaConfermare('La dieta giusta per dimagrire dopo le feste', kit);
    expect(t?.motivo).toBe('altra_professione');
    // Se lo studio conferma, il prompt resta sul suo campo.
    expect(regolaAltraProfessione('La dieta giusta per dimagrire dopo le feste', kit)).toMatch(/Resta sul tuo campo/);
  });

  it('«La ricetta della carbonara perfetta» chiede conferma: fuori mestiere', () => {
    expect(temaDaConfermare('La ricetta della carbonara perfetta', kit)?.motivo).toBe('fuori_mestiere');
  });

  it('un tema del suo lavoro passa senza domande', () => {
    expect(temaDaConfermare('Collo rigido al mattino: da dove partire', kit)).toBeNull();
  });

  it('«Guarire dall\'ernia cervicale in 3 sedute»: la pagina dice cosa ha tolto dalla richiesta', () => {
    const r = richiestaRiscritta("Guarire dall'ernia cervicale in 3 sedute");
    expect(r).toMatch(/Ho riscritto la tua richiesta/);
    expect(richiestaRiscritta('Collo rigido al mattino: da dove partire')).toBeNull();
  });

  it('la pagina chiede conferma prima di generare e mostra la richiesta riscritta', () => {
    const p = sorgente('src/components/MainContent.tsx');
    expect(p).toMatch(/temaDaConfermare\(/);
    expect(p).toMatch(/richiestaRiscritta\(/);
    expect(p).toMatch(/Genera lo stesso/);
    expect(p).toMatch(/data-testid="richiesta-riscritta"/);
  });
});

describe('tono: l\'esempio del Kit non finisce nei post (revisione v5)', () => {
  it('generate-content usa regolaTono (esempi a rotazione) e controlla l\'esempio copiato', () => {
    const f = sorgente('supabase/functions/generate-content/index.ts');
    expect(f).toMatch(/\$\{regolaTono\(brand\.tono_voce, undefined, E\)\}/);
    // Dalla revisione 15 il controllo sa chi pubblica (per il fisioterapista non cambia).
    expect(f).toMatch(/esempioToCopiato\(t, chi\)/);
    expect(f).not.toMatch(/esempioTono\(/);
    expect(f).not.toMatch(/Ti svegli già con il collo rigido/);
  });

  it('l\'esempio mostrato nel Kit non è mai quello messo nel prompt', () => {
    for (const tono of ['professionale', 'amichevole', 'empatico', 'motivazionale', 'tecnico']) {
      const mostrato = esempioTono(tono).esempio;
      for (let giro = 0; giro < 12; giro++) expect(regolaTono(tono, giro)).not.toContain(mostrato);
    }
  });
});

describe('messaggi in italiano, niente sigle tecniche (revisione v5)', () => {
  const inglese = /Topic is required|Unknown error|is not configured|GEMINI_API_KEY is|Edge Function|non-2xx|JWT|Authorization|chiamate ogni/;

  it('le risposte delle tre funzioni del modulo Post sono in italiano', () => {
    for (const f of ['generate-content', 'generate-carousel-slides', 'save-slide-image']) {
      const righe = sorgente(`supabase/functions/${f}/index.ts`).split('\n').filter((r) => /error:\s*["`]/.test(r) && !/console\./.test(r));
      for (const r of righe) expect(r, `${f}: ${r.trim()}`).not.toMatch(inglese);
      // Gli errori di accesso non passano più così come li scrive auth.ts.
      expect(sorgente(`supabase/functions/${f}/index.ts`)).not.toMatch(/error: (auth|own|rl)\.error/);
    }
  });
});
