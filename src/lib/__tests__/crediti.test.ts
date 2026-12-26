// Regola dei crediti, saldo, avviso prima di generare e ripiego senza la
// migrazione (revisione v7, 03/12/2026).
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn(), from: vi.fn(), functions: { invoke: vi.fn() } } }));

import {
  FASI_CON_IMMAGINI, IMMAGINI_MASSIME_PER_RIGA, USD_PER_IMMAGINE_REGISTRATA,
  avvisoSaldo, creditiDellaGenerazione, creditiRimasti, fraseSaldoDopoCosto,
  leggiElencoCrediti, leggiRispostaSaldo, leggiTetto, nCrediti, prossimoRinnovoCrediti, quadroCrediti,
  rigaCreditiCorta, rigaRimasti, rigaUsati, spiegazioneCrediti, type QuadroCrediti, type StatoSaldo,
} from '@/lib/crediti';
import { CREDITI_PER_IMMAGINE, MOTORE_PREDEFINITO, costoStimato, fraseCostoPost } from '@/lib/costiImmagini';
import { azzeraSaldoPerProve, ricaricaSaldoCrediti, saldoAttuale } from '@/hooks/useSaldoCrediti';

const RADICE = path.resolve(__dirname, '../../..');
const MIGRAZIONE = readFileSync(path.join(RADICE, 'supabase/migrations/20261203120000_crediti_registro.sql'), 'utf8').replace(/\r\n/g, '\n');
const CASI = JSON.parse(readFileSync(path.join(__dirname, 'crediti-casi.json'), 'utf8')) as {
  impronta_regola_sql: string;
  casi: Array<{ nome: string; metadata: unknown; motore_brand: string | null; sql: { immagini: number; motore: string; crediti: number } | null }>;
};

/** Il blocco della regola SQL: lo stesso che legge scripts/verifica-crediti-sql.mjs. */
function bloccoRegola(): string {
  const inizio = MIGRAZIONE.indexOf('-- >>> REGOLA DEI CREDITI');
  const fine = MIGRAZIONE.indexOf('-- <<< REGOLA DEI CREDITI');
  expect(inizio).toBeGreaterThanOrEqual(0);
  expect(fine).toBeGreaterThan(inizio);
  return MIGRAZIONE.slice(inizio, fine);
}

describe('la regola del sito e quella SQL danno gli stessi numeri', () => {
  it('i risultati SQL nel file dei casi sono stati presi dalla regola SQL di oggi', () => {
    // Se fallisce: la regola SQL è cambiata. Rieseguire scripts/verifica-crediti-sql.mjs.
    expect(createHash('sha256').update(bloccoRegola()).digest('hex')).toBe(CASI.impronta_regola_sql);
  });

  it.each(CASI.casi.map((c) => [c.nome, c] as const))('%s', (_nome, caso) => {
    expect(caso.sql).not.toBeNull();
    expect(creditiDellaGenerazione(caso.metadata, caso.motore_brand)).toEqual(caso.sql);
  });

  it('i casi coprono testo gratis, layout gratis, ogni motore e le righe nuove', () => {
    const crediti = CASI.casi.map((c) => c.sql?.crediti);
    expect(crediti).toContain(0);
    expect(CASI.casi.some((c) => c.sql?.motore === 'gpt-2' && c.sql.crediti > 0)).toBe(true);
    expect(CASI.casi.some((c) => (c.metadata as { phase?: string } | null)?.phase === 'foto-storie')).toBe(true);
    expect(CASI.casi.length).toBeGreaterThanOrEqual(20);
  });

  it('listino, fasi, 0,04 $ e tetto per riga: uguali nei due posti', () => {
    const blocco = bloccoRegola();
    const listino = blocco.slice(blocco.indexOf('crediti_per_immagine'), blocco.indexOf('crediti_motore'));
    const sqlListino = Object.fromEntries([...listino.matchAll(/WHEN '([\w-]+)' THEN (\d+)/g)].map((m) => [m[1], Number(m[2])]));
    expect(sqlListino).toEqual(CREDITI_PER_IMMAGINE);
    // Motore sconosciuto: il predefinito.
    expect(listino).toMatch(new RegExp(`ELSE ${CREDITI_PER_IMMAGINE[MOTORE_PREDEFINITO]} --`));
    const fasi = blocco.match(/NOT IN \(([^)]*)\) THEN 0/)?.[1].match(/'([\w-]+)'/g)?.map((f) => f.slice(1, -1));
    expect(fasi).toEqual([...FASI_CON_IMMAGINI]);
    expect(blocco).toContain(`/ ${USD_PER_IMMAGINE_REGISTRATA}`);
    expect(blocco.match(/least\((\d+),/g)).toEqual([`least(${IMMAGINI_MASSIME_PER_RIGA},`, `least(${IMMAGINI_MASSIME_PER_RIGA},`]);
    const motori = [...blocco.matchAll(/IN \(('nano-2'[^)]*)\)/g)].map((m) => m[1].match(/'([\w-]+)'/g)?.map((x) => x.slice(1, -1)).sort());
    expect(motori.length).toBe(2);
    for (const m of motori) expect(m).toEqual(Object.keys(CREDITI_PER_IMMAGINE).sort());
  });

  it('la migrazione è solo proposta: nessuna scrittura per il sito, il trigger non blocca lo storico', () => {
    expect(MIGRAZIONE).toMatch(/PROPOSTA, NON APPLICATA/);
    expect(MIGRAZIONE).toMatch(/REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public\.crediti_registro FROM PUBLIC, anon, authenticated/);
    expect(MIGRAZIONE).not.toMatch(/FOR (INSERT|UPDATE|DELETE|ALL)/);
    expect(MIGRAZIONE).toMatch(/EXCEPTION WHEN OTHERS THEN\s+-- Il registro non deve mai far perdere una riga dello storico\.\s+RAISE WARNING/);
    expect(MIGRAZIONE).not.toMatch(/REFERENCES public\.generation_history/);
  });
});

describe('la regola, caso per caso', () => {
  it('le generazioni di solo testo sono gratis', () => {
    expect(creditiDellaGenerazione({ postType: 'carosello', numSlides: 6 }, 'gpt-2').crediti).toBe(0);
    expect(creditiDellaGenerazione({}, 'gpt-2').crediti).toBe(0);
    expect(creditiDellaGenerazione(null, 'gpt-2').crediti).toBe(0);
  });

  it('le slide disegnate dallo strumento sono gratis, quelle del modello no', () => {
    expect(creditiDellaGenerazione({ phase: 'produce-slides', layout: true, estimated_cost_usd: 0 }, 'nano-2').crediti).toBe(0);
    expect(creditiDellaGenerazione({ phase: 'produce-slides', layout: false, estimated_cost_usd: 0.2 }, 'nano-2')).toEqual({ immagini: 5, motore: 'nano-2', crediti: 5 });
  });

  it('il motore scritto nella riga vince su quello del brand; senza, vale il brand o il predefinito', () => {
    expect(creditiDellaGenerazione({ phase: 'foto-storie', immagini: 2, image_model: 'gpt-2' }, 'nano-2').crediti).toBe(10);
    expect(creditiDellaGenerazione({ phase: 'foto-storie', immagini: 2 }, 'nano-pro').crediti).toBe(6);
    expect(creditiDellaGenerazione({ phase: 'foto-storie', immagini: 2 }, undefined).motore).toBe('nano-2');
    expect(creditiDellaGenerazione({ phase: 'foto-storie', immagini: 2, image_model: 'constructor' }, 'hasOwnProperty').motore).toBe('nano-2');
  });

  it('il template del brand non costa', () => {
    expect(creditiDellaGenerazione({ phase: 'generate', ok: 9, estimated_cost_usd: 0.362 }, 'nano-2').crediti).toBe(0);
  });

  it('costoStimato non scambia «toString» per un motore', () => {
    expect(costoStimato('toString', 2).crediti).toBe(2);
  });
});

const pronto = (speso: number, tetto: number | null): StatoSaldo => ({ stato: 'pronto', speso, tetto });

describe('saldo', () => {
  // Il riquadro di prima diceva «Speso questo mese: 10 crediti» e basta:
  // «10 crediti su quanti?» (titolare, 20/12/2026).
  const quadro = (s: StatoSaldo): QuadroCrediti => quadroCrediti(s) as QuadroCrediti;

  it('col limite si leggono sempre usati, compresi e rimasti', () => {
    const q = quadro(pronto(10, 200));
    expect(q).toEqual({ usati: 10, compresi: 200, comprati: 0, rimasti: 190, percentuale: 5, finiti: false, quasiFiniti: false });
    expect(rigaUsati(q)).toBe('Usati 10 su 200');
    expect(rigaRimasti(q)).toBe('Te ne restano 190');
    expect(rigaCreditiCorta(q)).toBe('Usati 10 su 200 crediti');
    expect(rigaRimasti(quadro(pronto(199, 200)))).toBe('Te ne resta 1');
  });

  it('senza limite (account amministratore) solo gli usati, e lo dice', () => {
    const q = quadro(pronto(10, null));
    expect(q).toMatchObject({ usati: 10, compresi: null, rimasti: null, finiti: false });
    expect(rigaUsati(q)).toBe('Usati 10');
    expect(rigaRimasti(q)).toBe('Nessun limite mensile');
    expect(rigaCreditiCorta(q)).toBe('Usati 10 crediti');
    expect(rigaCreditiCorta(quadro(pronto(1, null)))).toBe('Usati 1 credito');
  });

  it('finiti e quasi finiti', () => {
    expect(quadro(pronto(200, 200))).toMatchObject({ usati: 200, rimasti: 0, percentuale: 100, finiti: true, quasiFiniti: false });
    expect(rigaRimasti(quadro(pronto(200, 200)))).toBe('Crediti finiti');
    expect(quadro(pronto(185, 200))).toMatchObject({ rimasti: 15, percentuale: 93, finiti: false, quasiFiniti: true });
    expect(quadro(pronto(170, 200)).quasiFiniti).toBe(false);
  });

  it('oltre il limite gli usati del mese non superano i compresi e i rimasti non vanno sotto zero', () => {
    expect(creditiRimasti(pronto(55, 50))).toBe(0);
    expect(quadro(pronto(55, 50))).toMatchObject({ usati: 50, compresi: 50, rimasti: 0, percentuale: 100, finiti: true });
    expect(quadro(pronto(0, 0))).toMatchObject({ usati: 0, compresi: 0, rimasti: 0, percentuale: 100, finiti: true });
  });

  it('i crediti del mese ripartono il 1° del mese dopo, ora di Roma', () => {
    expect(prossimoRinnovoCrediti(new Date('2026-12-20T10:00:00Z'))).toBe('1° gennaio');
    expect(prossimoRinnovoCrediti(new Date('2027-01-15T10:00:00Z'))).toBe('1° febbraio');
    // Il 31 gennaio alle 23:30 UTC a Roma è già febbraio.
    expect(prossimoRinnovoCrediti(new Date('2027-01-31T23:30:00Z'))).toBe('1° marzo');
    expect(prossimoRinnovoCrediti(new Date('2027-01-31T22:30:00Z'))).toBe('1° febbraio');
  });

  it('la frase delle Impostazioni dice i numeri a parole', () => {
    expect(spiegazioneCrediti(quadro(pronto(10, 200)), '1° gennaio'))
      .toBe('Hai usato 10 crediti su 200: te ne restano 190. I crediti del mese ripartono il 1° gennaio.');
    expect(spiegazioneCrediti(quadro(pronto(10, null)), '1° gennaio'))
      .toBe('Dal 1° del mese hai usato 10 crediti. Il tuo è un account amministratore: non ha un limite mensile. Il conteggio riparte il 1° gennaio.');
    expect(spiegazioneCrediti(quadro(pronto(200, 200)), '1° gennaio'))
      .toBe('Hai usato tutti i 200 crediti del mese. I testi restano gratis; per generare altre immagini compra dei crediti qui sotto, oppure aspetta il 1° gennaio, quando ripartono.');
    // Dall'11/12/2026 senza crediti le immagini non si generano: non si dice più «puoi continuare a generare».
    expect(spiegazioneCrediti(quadro(pronto(200, 200)), '1° gennaio')).not.toMatch(/continuare a generare/);
  });

  it('senza registro dei crediti non c\'è nessun numero', () => {
    for (const s of [{ stato: 'caricamento' }, { stato: 'non_disponibile' }] as StatoSaldo[]) {
      expect(quadroCrediti(s)).toBeNull();
      expect(fraseSaldoDopoCosto(s)).toBeNull();
      expect(avvisoSaldo(100, s)).toBeNull();
    }
  });

  it('la frase sotto «Genera» prende il posto di «non ancora disponibile» solo quando il saldo c\'è', () => {
    const costo = costoStimato('nano-2', 6);
    expect(fraseCostoPost(costo)).toBe('Costo stimato: 6 immagini × 0,10 € = 0,60 € (6 crediti), per le immagini di copertina. Il saldo dei crediti non è ancora disponibile.');
    expect(fraseCostoPost(costo, fraseSaldoDopoCosto({ stato: 'non_disponibile' }))).toBe(fraseCostoPost(costo));
    expect(fraseCostoPost(costo, fraseSaldoDopoCosto(pronto(10, 30)))).toBe('Costo stimato: 6 immagini × 0,10 € = 0,60 € (6 crediti), per le immagini di copertina. Questo mese ti restano 20 crediti.');
    expect(fraseCostoPost(costo, fraseSaldoDopoCosto(pronto(29, 30)))).toMatch(/ti resta 1 credito\.$/);
    expect(fraseCostoPost(costo, fraseSaldoDopoCosto(pronto(4, null)))).toMatch(/Questo mese hai speso 4 crediti\.$/);
    expect(nCrediti(1)).toBe('1 credito');
  });
});

describe('avviso prima di generare', () => {
  it('compare solo se il costo supera il saldo, e dice di comprare crediti', () => {
    expect(avvisoSaldo(6, pronto(10, 30))).toBeNull();
    expect(avvisoSaldo(20, pronto(10, 30))).toBeNull();
    expect(avvisoSaldo(0, pronto(30, 30))).toBeNull();
    expect(avvisoSaldo(6, pronto(26, 30))).toBe(
      'Attenzione: questa generazione costa circa 6 crediti e questo mese ti restano 4 crediti. Compra altri crediti dalle Impostazioni per generare le immagini.',
    );
    expect(avvisoSaldo(1, pronto(30, 30))).toMatch(/costa circa 1 credito e questo mese non ti restano crediti\./);
    expect(avvisoSaldo(5, pronto(29, 30), { almassimo: true })).toMatch(/può costare fino a 5 crediti e questo mese ti resta 1 credito\./);
  });

  it('i crediti comprati si sommano a quelli del mese', () => {
    const conComprati: StatoSaldo = { stato: 'pronto', speso: 200, tetto: 200, acquistati: 500 };
    expect(creditiRimasti(conComprati)).toBe(500);
    const q = quadroCrediti(conComprati) as QuadroCrediti;
    expect(q).toMatchObject({ usati: 200, compresi: 200, comprati: 500, rimasti: 500, finiti: false, quasiFiniti: false });
    expect(rigaRimasti(q)).toBe('Te ne restano 500, di cui 500 comprati');
    expect(spiegazioneCrediti(q, '1° gennaio'))
      .toBe('Hai usato tutti i 200 crediti del mese: ora usi quelli comprati, che non scadono. Te ne restano 500. I crediti del mese ripartono il 1° gennaio.');
    const inParte = quadroCrediti({ stato: 'pronto', speso: 10, tetto: 200, acquistati: 500 }) as QuadroCrediti;
    expect(rigaRimasti(inParte)).toBe('Te ne restano 690, di cui 500 comprati');
    expect(spiegazioneCrediti(inParte, '1° gennaio'))
      .toBe('Hai usato 10 crediti su 200 del mese: te ne restano 190. In più hai 500 crediti comprati, che non scadono: si usano quando finiscono quelli del mese. I crediti del mese ripartono il 1° gennaio.');
    expect(avvisoSaldo(6, conComprati)).toBeNull();
    expect(avvisoSaldo(6, { stato: 'pronto', speso: 50, tetto: 200, acquistati: 0 })).toBeNull();
    expect(leggiRispostaSaldo({ data: [{ speso_mese: 210, tetto_mensile: 200, acquistati_residui: 90, rimasti: 90 }] }))
      .toEqual({ stato: 'pronto', speso: 210, tetto: 200, acquistati: 90 });
    expect(leggiRispostaSaldo({ data: [{ speso_mese: 10, tetto_mensile: 200, acquistati_residui: 0 }] })).toEqual(pronto(10, 200));
  });

  it('senza tetto nessun avviso', () => {
    expect(avvisoSaldo(500, pronto(1000, null))).toBeNull();
  });
});

describe('risposta del database', () => {
  it('funzione o tabella che non esistono ancora: «non disponibile», senza errori', () => {
    expect(leggiRispostaSaldo({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.crediti_saldo' } })).toEqual({ stato: 'non_disponibile' });
    expect(leggiRispostaSaldo({ data: null, error: { code: '42P01', message: 'relation "public.crediti_registro" does not exist' } })).toEqual({ stato: 'non_disponibile' });
    expect(leggiRispostaSaldo(null)).toEqual({ stato: 'non_disponibile' });
    expect(leggiRispostaSaldo({ data: [] })).toEqual({ stato: 'non_disponibile' });
    expect(leggiRispostaSaldo({ data: [{ speso_mese: 'tanti' }] })).toEqual({ stato: 'non_disponibile' });
  });

  it('una riga: crediti spesi e tetto (vuoto = nessun tetto)', () => {
    expect(leggiRispostaSaldo({ data: [{ speso_mese: 17, tetto_mensile: null, dal: '2026-11-30T23:00:00Z' }], error: null })).toEqual(pronto(17, null));
    expect(leggiRispostaSaldo({ data: [{ speso_mese: '17', tetto_mensile: 50 }] })).toEqual(pronto(17, 50));
    expect(leggiRispostaSaldo({ data: { speso_mese: 0, tetto_mensile: 0 } })).toEqual(pronto(0, 0));
  });

  it('elenco della pagina Admin: senza la funzione il tetto non si imposta', () => {
    expect(leggiElencoCrediti({ data: null, error: { code: 'PGRST202' } })).toEqual({ disponibile: false, righe: [] });
    expect(leggiElencoCrediti({ data: [{ user_id: 'u1', email: 'a@esempio.invalid', studi: 'Studio Uno', speso_mese: 4, tetto_mensile: null }, { email: 'senza-id' }] })).toEqual({
      disponibile: true,
      righe: [{ user_id: 'u1', email: 'a@esempio.invalid', studi: 'Studio Uno', speso_mese: 4, tetto_mensile: null }],
    });
  });

  it('il campo del tetto: vuoto = nessun tetto, solo interi da 0 a 1.000.000', () => {
    expect(leggiTetto('')).toEqual({ ok: true, tetto: null });
    expect(leggiTetto('  ')).toEqual({ ok: true, tetto: null });
    expect(leggiTetto('250')).toEqual({ ok: true, tetto: 250 });
    expect(leggiTetto('1.000')).toEqual({ ok: true, tetto: 1000 });
    expect(leggiTetto('0')).toEqual({ ok: true, tetto: 0 });
    expect(leggiTetto('-3')).toMatchObject({ ok: false });
    expect(leggiTetto('2,5')).toMatchObject({ ok: false });
    expect(leggiTetto('dieci')).toMatchObject({ ok: false });
    expect(leggiTetto('2000000')).toEqual({ ok: false, errore: 'Il tetto va da 0 a 1.000.000 crediti.' });
  });
});

describe('ripiego senza migrazione (useSaldoCrediti)', () => {
  beforeEach(() => azzeraSaldoPerProve());

  it('se crediti_saldo non esiste il saldo è «non disponibile», senza eccezioni', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }) };
    await expect(ricaricaSaldoCrediti(client)).resolves.toBeUndefined();
    expect(client.rpc).toHaveBeenCalledWith('crediti_saldo');
    expect(saldoAttuale()).toEqual({ stato: 'non_disponibile' });
  });

  it('anche una chiamata che lancia un errore torna a «non disponibile»', async () => {
    const client = { rpc: vi.fn().mockRejectedValue(new Error('Failed to fetch')) };
    await ricaricaSaldoCrediti(client);
    expect(saldoAttuale()).toEqual({ stato: 'non_disponibile' });
  });

  it('dopo la migrazione il saldo arriva; un errore dopo tiene l\'ultimo numero', async () => {
    await ricaricaSaldoCrediti({ rpc: vi.fn().mockResolvedValue({ data: [{ speso_mese: 8, tetto_mensile: 20 }], error: null }) });
    expect(saldoAttuale()).toEqual(pronto(8, 20));
    await ricaricaSaldoCrediti({ rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } }) });
    expect(saldoAttuale()).toEqual(pronto(8, 20));
  });

  it('due letture insieme fanno una chiamata sola', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: [{ speso_mese: 1, tetto_mensile: null }], error: null }) };
    await Promise.all([ricaricaSaldoCrediti(client), ricaricaSaldoCrediti(client)]);
    expect(client.rpc).toHaveBeenCalledTimes(1);
  });
});
