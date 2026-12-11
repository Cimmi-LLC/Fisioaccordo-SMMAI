import { describe, expect, it } from 'vitest';
import {
  LINK_STRIPE, avvisoAccesso, giorniDiProva, leggiRispostaAccesso, linkConUtente, linkDellAvviso, type StatoAccesso,
} from '@/lib/abbonamento';

const ORA = Date.parse('2026-12-11T10:00:00Z');
const pronto = (motivo: string, consentito: boolean, provaFine: string | null = null): StatoAccesso =>
  leggiRispostaAccesso({ data: [{ consentito, motivo, prova_fine: provaFine, periodo_fine: null }] });

describe('stato dell\'accesso', () => {
  it('legge la risposta del database', () => {
    expect(pronto('prova', true, '2026-12-25T10:00:00Z')).toEqual({
      stato: 'pronto', consentito: true, motivo: 'prova', provaFine: '2026-12-25T10:00:00Z', periodoFine: null,
    });
  });

  it('funzione mancante, errore o motivo sconosciuto: non disponibile', () => {
    expect(leggiRispostaAccesso({ data: null, error: { code: 'PGRST202' } })).toEqual({ stato: 'non_disponibile' });
    expect(leggiRispostaAccesso({ data: [] })).toEqual({ stato: 'non_disponibile' });
    expect(leggiRispostaAccesso({ data: [{ consentito: 'si', motivo: 'prova' }] })).toEqual({ stato: 'non_disponibile' });
    expect(leggiRispostaAccesso({ data: [{ consentito: true, motivo: 'boh' }] })).toEqual({ stato: 'non_disponibile' });
  });

  it('giorni di prova arrotondati per eccesso, mai sotto zero', () => {
    expect(giorniDiProva('2026-12-25T10:00:00Z', ORA)).toBe(14);
    expect(giorniDiProva('2026-12-11T12:00:00Z', ORA)).toBe(1);
    expect(giorniDiProva('2026-12-01T10:00:00Z', ORA)).toBe(0);
    expect(giorniDiProva(null, ORA)).toBe(0);
    expect(giorniDiProva('non è una data', ORA)).toBe(0);
  });
});

describe('avviso in alto', () => {
  it('nessun avviso con abbonamento attivo, admin o esente', () => {
    for (const m of ['abbonamento', 'pagamento_in_corso', 'admin', 'esente']) expect(avvisoAccesso(pronto(m, true), ORA)).toBeNull();
    expect(avvisoAccesso({ stato: 'non_disponibile' }, ORA)).toBeNull();
    expect(avvisoAccesso({ stato: 'caricamento' }, ORA)).toBeNull();
  });

  it('prova: giorni che restano e prezzo dopo', () => {
    const a = avvisoAccesso(pronto('prova', true, '2026-12-25T10:00:00Z'), ORA);
    expect(a?.tono).toBe('info');
    expect(a?.testo).toBe('Prova gratuita: ti restano 14 giorni. Poi 49 € al mese, con 200 crediti compresi.');
    expect(avvisoAccesso(pronto('prova', true, '2026-12-11T20:00:00Z'), ORA)?.testo).toMatch(/^Ultimo giorno di prova gratuita\./);
  });

  it('prova finita, pagamento fallito, abbonamento chiuso: allarme', () => {
    expect(avvisoAccesso(pronto('prova_finita', false), ORA)?.tono).toBe('allarme');
    const fallito = avvisoAccesso(pronto('pagamento_fallito', false), ORA);
    expect(fallito?.tono).toBe('allarme');
    expect(fallito?.link).toBe('gestione');
    expect(avvisoAccesso(pronto('abbonamento_chiuso', false), ORA)?.pulsante).toBe("Riattiva l'abbonamento");
  });

  it('col pagamento fallito non si apre mai un secondo abbonamento', () => {
    const fallito = avvisoAccesso(pronto('pagamento_fallito', false), ORA)!;
    // Solo il portale clienti (cambio carta), mai il link di un abbonamento nuovo.
    const link = linkDellAvviso(fallito, 'u-1', 'a@b.it');
    expect(link).toMatch(/^https:\/\/billing\.stripe\.com\/p\/login\//);
    expect(link).toContain('prefilled_email=a%40b.it');
    expect(link).not.toContain('buy.stripe.com');
  });
});

describe('link di pagamento', () => {
  it('aggiunge utente ed email', () => {
    expect(linkConUtente('https://buy.stripe.com/test_abc', '11111111-2222-3333-4444-555555555555', 'studio@prova.it'))
      .toBe('https://buy.stripe.com/test_abc?client_reference_id=11111111-2222-3333-4444-555555555555&prefilled_email=studio%40prova.it');
  });

  it('i link veri sono di Stripe', () => {
    const { gestione, ...pagamenti } = LINK_STRIPE;
    for (const v of Object.values(pagamenti)) expect(v).toMatch(/^https:\/\/buy\.stripe\.com\/\w+$/);
    expect(gestione).toMatch(/^https:\/\/billing\.stripe\.com\/p\/login\/\w+$/);
  });

  it('senza link o senza utente niente pulsante', () => {
    expect(linkConUtente('', 'u-1')).toBeNull();
    expect(linkConUtente('https://buy.stripe.com/test_abc', null)).toBeNull();
    expect(linkConUtente('non un url', 'u-1')).toBeNull();
  });
});
