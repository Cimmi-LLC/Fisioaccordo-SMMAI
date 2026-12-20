import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DISDETTA_NON_DISPONIBILE, ERRORE_DISDETTA, MOTIVI_DISDETTA, cosaSuccede, etichettaMotivo, giornoLungo,
  leggiEsito, leggiStatoDisdetta, messaggioDisdetta, riepilogoDisdette, testoFatto, testoOfferta,
  type RigaDisdetta,
} from '../disdetta';

// Tutti i dati sono inventati.
const FINE = '2027-01-12T09:00:00.000Z';

describe('disdetta dall\'app: i motivi', () => {
  it('i codici sono gli stessi del server e della migrazione, nello stesso numero', () => {
    const codici = MOTIVI_DISDETTA.map((m) => m.codice);
    const radice = resolve(__dirname, '../../..');
    const server = readFileSync(resolve(radice, 'supabase/functions/_shared/disdetta.ts'), 'utf8');
    const elenco = server.slice(server.indexOf('export const MOTIVI_DISDETTA = ['), server.indexOf('] as const;'));
    expect([...elenco.matchAll(/"([a-z_]+)"/g)].map((m) => m[1])).toEqual(codici);
    const sql = readFileSync(resolve(radice, 'supabase/migrations/20261220100000_disdetta_abbonamento.sql'), 'utf8');
    const check = sql.slice(sql.indexOf('CHECK (motivo IN ('), sql.indexOf('-- Il testo libero'));
    expect([...check.matchAll(/'([a-z_]+)'/g)].map((m) => m[1])).toEqual(codici);
  });

  it('ogni motivo ha una frase da leggere, e un codice sconosciuto non rompe niente', () => {
    for (const m of MOTIVI_DISDETTA) expect(m.etichetta.length).toBeGreaterThan(4);
    expect(etichettaMotivo('costa_troppo')).toBe('Costa troppo per me');
    expect(etichettaMotivo('codice_nuovo')).toBe('codice_nuovo');
  });
});

describe('disdetta dall\'app: lo stato che dà il server', () => {
  it('legge lo stato di chi può disdire, con l\'offerta', () => {
    expect(leggiStatoDisdetta({ configurato: true, abbonato: true, come: 'fine_periodo', disdettaDal: null, periodoFine: FINE, offerta: true }))
      .toEqual({ configurato: true, abbonato: true, come: 'fine_periodo', disdettaDal: null, periodoFine: FINE, offerta: true });
  });

  it('senza la chiave dei pagamenti, o con una risposta strana, vale «non disponibile» (resta l\'email)', () => {
    expect(leggiStatoDisdetta({ configurato: false, abbonato: true, come: 'fine_periodo', offerta: true })).toEqual(DISDETTA_NON_DISPONIBILE);
    expect(leggiStatoDisdetta(null)).toEqual(DISDETTA_NON_DISPONIBILE);
    expect(leggiStatoDisdetta('errore')).toEqual(DISDETTA_NON_DISPONIBILE);
    expect(leggiStatoDisdetta({})).toEqual(DISDETTA_NON_DISPONIBILE);
  });

  it('senza un modo di disdire non c\'è né abbonamento né offerta, e una data rotta si scarta', () => {
    const s = leggiStatoDisdetta({ configurato: true, abbonato: true, come: 'boh', offerta: true, disdettaDal: 'ieri', periodoFine: 12 });
    expect(s).toEqual({ configurato: true, abbonato: false, come: null, disdettaDal: null, periodoFine: null, offerta: false });
  });
});

describe('disdetta dall\'app: le frasi', () => {
  it('scrive il giorno per intero, con l\'ora di Roma', () => {
    expect(giornoLungo(FINE)).toBe('12 gennaio 2027');
    // Le 23:30 di Greenwich del 31 dicembre sono già il 1° gennaio a Roma.
    expect(giornoLungo('2026-12-31T23:30:00Z')).toBe('1 gennaio 2027');
    expect(giornoLungo(null)).toBeNull();
    expect(giornoLungo('non una data')).toBeNull();
  });

  it('dice cosa succede prima di confermare', () => {
    expect(cosaSuccede({ come: 'fine_periodo', periodoFine: FINE })).toBe("L'abbonamento resta attivo fino al 12 gennaio 2027, il periodo che hai già pagato. Poi si chiude e non paghi più niente.");
    expect(cosaSuccede({ come: 'fine_periodo', periodoFine: null })).toContain('fino alla fine del periodo che hai già pagato');
    expect(cosaSuccede({ come: 'subito', periodoFine: FINE })).toBe("L'abbonamento si chiude subito e non ti addebitiamo più niente.");
  });

  it('l\'offerta dice il giorno del rinnovo, che non si paga, e il prezzo di dopo', () => {
    const t = testoOfferta(FINE);
    expect(t.titolo).toBe('Prima di andare: il prossimo mese te lo regaliamo');
    expect(t.testo).toContain('Al rinnovo del 12 gennaio 2027 non paghi niente');
    expect(t.testo).toContain('continua a 49 € al mese');
    expect(testoOfferta(null).testo).toContain('Al prossimo rinnovo non paghi niente');
  });

  it('a cose fatte dice com\'è finita', () => {
    expect(testoFatto({ esito: 'mese_regalato', prossimoRinnovo: FINE }).testo).toContain('Al rinnovo del 12 gennaio 2027 non paghi niente');
    expect(testoFatto({ esito: 'disdetta', come: 'fine_periodo', finoAl: FINE }).testo).toContain('Resta attivo fino al 12 gennaio 2027, poi si chiude');
    expect(testoFatto({ esito: 'disdetta', come: 'fine_periodo', finoAl: FINE }).testo).toContain('lo riattivi da questa pagina con un clic');
    expect(testoFatto({ esito: 'disdetta', come: 'subito', finoAl: null }).testo).toBe("L'abbonamento è chiuso e non ti addebitiamo più niente.");
    expect(testoFatto({ esito: 'annullata' }).titolo).toBe('Abbonamento riattivato');
  });

  it('legge l\'esito delle azioni e scarta quello che non capisce', () => {
    expect(leggiEsito({ ok: true, esito: 'mese_regalato', prossimoRinnovo: FINE })).toEqual({ esito: 'mese_regalato', prossimoRinnovo: FINE });
    expect(leggiEsito({ ok: true, esito: 'disdetta', come: 'subito', finoAl: FINE })).toEqual({ esito: 'disdetta', come: 'subito', finoAl: FINE });
    expect(leggiEsito({ ok: true, esito: 'disdetta', come: 'fine_periodo', finoAl: 'boh' })).toEqual({ esito: 'disdetta', come: 'fine_periodo', finoAl: null });
    expect(leggiEsito({ ok: true, esito: 'annullata' })).toEqual({ esito: 'annullata' });
    expect(leggiEsito({ esito: 'disdetta' })).toBeNull();
    expect(leggiEsito({ ok: true, esito: 'altro' })).toBeNull();
    expect(leggiEsito(null)).toBeNull();
  });

  it('l\'errore del server si mostra com\'è (è già in italiano); senza, la frase generica', () => {
    expect(messaggioDisdetta({ error: "L'abbonamento è già disdetto.", codice: 'gia_disdetto' })).toBe("L'abbonamento è già disdetto.");
    expect(messaggioDisdetta(null)).toBe(ERRORE_DISDETTA);
    expect(messaggioDisdetta({ error: '  ' })).toBe(ERRORE_DISDETTA);
  });
});

describe('Admin: il riepilogo delle disdette', () => {
  const riga = (cambi: Partial<RigaDisdetta>): RigaDisdetta => ({
    id: 'r', user_id: 'u', motivo: 'costa_troppo', dettaglio: '', offerta_mostrata: false, esito: 'disdetta', creata_il: '2026-12-20T10:00:00Z', ...cambi,
  });

  it('conta disdette, mesi regalati e motivi dal più frequente', () => {
    const r = riepilogoDisdette([
      riga({ id: '1', motivo: 'la_uso_poco', offerta_mostrata: true, esito: 'mese_regalato' }),
      riga({ id: '2', motivo: 'costa_troppo', offerta_mostrata: true, esito: 'disdetta' }),
      riga({ id: '3', motivo: 'costa_troppo', esito: 'disdetta' }),
      riga({ id: '4', motivo: 'altro', offerta_mostrata: true, esito: 'in_sospeso' }),
    ]);
    expect(r.disdette).toBe(2);
    expect(r.mesiRegalati).toBe(1);
    expect(r.inSospeso).toBe(1);
    // Chi si è fermato prima non ha ancora risposto all'offerta.
    expect(r.offerteViste).toBe(2);
    expect(r.motivi).toEqual([
      { codice: 'costa_troppo', etichetta: 'Costa troppo per me', quanti: 2 },
      { codice: 'altro', etichetta: 'Altro', quanti: 1 },
      { codice: 'la_uso_poco', etichetta: 'La uso poco, non ho tempo', quanti: 1 },
    ]);
  });

  it('senza righe è tutto a zero', () => {
    expect(riepilogoDisdette([])).toEqual({ disdette: 0, mesiRegalati: 0, inSospeso: 0, offerteViste: 0, motivi: [] });
  });
});
