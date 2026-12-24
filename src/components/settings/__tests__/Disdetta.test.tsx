import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() }, from: vi.fn(), rpc: vi.fn() } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: '00000000-0000-4000-8000-000000000001', email: 'studio-prova@esempio.invalid' } }) }));
const accesso = vi.hoisted(() => ({ valore: { stato: 'pronto', consentito: true, motivo: 'abbonamento', provaFine: null, periodoFine: '2027-01-12T09:00:00.000Z' } as Record<string, unknown> }));
vi.mock('@/hooks/useAccesso', () => ({ useAccesso: () => ({ ...accesso.valore, ricarica: () => {} }) }));
const disdetta = vi.hoisted(() => ({ valore: {} as object }));
vi.mock('@/hooks/useDisdetta', () => ({ useDisdetta: () => ({ ...disdetta.valore, caricato: true, ricarica: () => {} }), chiamaDisdetta: vi.fn() }));

import Abbonamento from '../Abbonamento';
import { PassiDisdetta, RigaDisdetta } from '../Disdetta';
import { Dialog } from '@/components/ui/dialog';
import { DISDETTA_NON_DISPONIBILE, type StatoDisdetta } from '@/lib/disdetta';

// Tutti i dati sono inventati.
const FINE = '2027-01-12T09:00:00.000Z';
const abbonato: StatoDisdetta = { configurato: true, abbonato: true, come: 'fine_periodo', disdettaDal: null, periodoFine: FINE, offerta: true };
const nellaFinestra = (el: React.ReactElement) => renderToStaticMarkup(<Dialog open>{el}</Dialog>);

describe('la riga della disdetta nel riquadro «Abbonamento»', () => {
  it('chi è abbonato vede il pulsante «Disdici l\'abbonamento», non più l\'email', () => {
    const html = renderToStaticMarkup(<RigaDisdetta stato={abbonato} linkGestione="https://esempio.invalid/portale" conEmail />);
    expect(html).toContain('Disdici l&#x27;abbonamento</button>');
    expect(html).toContain('Carta e fatture dell&#x27;abbonamento');
    expect(html).not.toContain('Per disdire scrivi a');
  });

  it('se il server non è pronto resta l\'email di prima', () => {
    const html = renderToStaticMarkup(<RigaDisdetta stato={DISDETTA_NON_DISPONIBILE} linkGestione={null} conEmail />);
    expect(html).toContain('Per disdire scrivi a');
    expect(html).toContain('mailto:teamcimmi@gmail.com');
    expect(html).not.toContain('<button');
  });

  it('chi ha già disdetto legge fino a quando resta attivo e può riattivare', () => {
    const html = renderToStaticMarkup(<RigaDisdetta stato={{ ...abbonato, disdettaDal: FINE, offerta: false }} linkGestione={null} conEmail />);
    expect(html).toContain('<strong>Abbonamento disdetto.</strong> Resta attivo fino al 12 gennaio 2027, poi si chiude e non paghi più niente.');
    expect(html).toContain('Riattiva l&#x27;abbonamento');
    expect(html).not.toContain('Disdici l&#x27;abbonamento');
  });

  it('senza abbonamento da disdire e senza link non mostra niente', () => {
    const html = renderToStaticMarkup(<RigaDisdetta stato={{ ...abbonato, abbonato: false, come: null, offerta: false }} linkGestione={null} conEmail />);
    expect(html).toBe('');
  });
});

describe('la finestra della disdetta, passo per passo', () => {
  it('primo passo: una domanda con gli otto motivi e il campo libero; con l\'offerta il pulsante è «Continua»', () => {
    const html = nellaFinestra(<PassiDisdetta passo="motivo" stato={abbonato} motivo={null} dettaglio="" />);
    expect(html).toContain('Perché vuoi disdire?');
    expect(html.match(/type="radio"/g)).toHaveLength(8);
    expect(html).toContain('Costa troppo per me');
    expect(html).toContain('Cosa possiamo migliorare? (facoltativo)');
    expect(html).toContain('Continua</button>');
    expect(html).toContain('Resto abbonato');
    // Finché non sceglie un motivo non si va avanti.
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Continua<\/button>/);
  });

  it('senza offerta (dalla seconda volta) il primo passo è anche l\'ultimo: motivo e «Disdici»', () => {
    const html = nellaFinestra(<PassiDisdetta passo="motivo" stato={{ ...abbonato, offerta: false }} motivo="costa_troppo" dettaglio="" />);
    expect(html).toContain('Disdici l&#x27;abbonamento</button>');
    expect(html).not.toContain('Continua</button>');
    expect(html).toContain('resta attivo fino al 12 gennaio 2027, il periodo che hai già pagato');
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Disdici/);
  });

  it('secondo passo, solo la prima volta: il mese in regalo', () => {
    const html = nellaFinestra(<PassiDisdetta passo="offerta" stato={abbonato} motivo="la_uso_poco" dettaglio="" />);
    expect(html).toContain('Prima di andare: il prossimo mese te lo regaliamo');
    expect(html).toContain('Al rinnovo del 12 gennaio 2027 non paghi niente');
    expect(html).toContain('Sì, accetto il mese in regalo');
    expect(html).toContain('No, disdico lo stesso');
    expect(html).toContain('Se disdici: l&#x27;abbonamento resta attivo fino al 12 gennaio 2027');
  });

  it('a cose fatte dice com\'è finita; un errore si legge senza chiudere la finestra', () => {
    const fatto = nellaFinestra(<PassiDisdetta passo="fatto" stato={abbonato} motivo="altro" dettaglio="" esito={{ esito: 'disdetta', come: 'fine_periodo', finoAl: FINE }} />);
    expect(fatto).toContain('Abbonamento disdetto');
    expect(fatto).toContain('Resta attivo fino al 12 gennaio 2027');
    const regalo = nellaFinestra(<PassiDisdetta passo="fatto" stato={abbonato} motivo="altro" dettaglio="" esito={{ esito: 'mese_regalato', prossimoRinnovo: FINE }} />);
    expect(regalo).toContain('Fatto: il prossimo mese è in regalo');
    const errore = nellaFinestra(<PassiDisdetta passo="conferma" stato={{ ...abbonato, offerta: false }} motivo="altro" dettaglio="" errore="Riprova tra poco: non è cambiato nulla." />);
    expect(errore).toContain('role="alert"');
    expect(errore).toContain('Riprova tra poco: non è cambiato nulla.');
    // Con un errore resta la strada di prima: l'email.
    expect(errore).toContain('Se il problema continua, scrivi a');
    expect(errore).toContain('mailto:teamcimmi@gmail.com');
    expect(errore).toContain('Confermi la disdetta?');
  });
});

describe('il riquadro «Abbonamento» con la disdetta', () => {
  it('abbonato: stato, pulsante per disdire, nessuna email', () => {
    disdetta.valore = abbonato;
    const html = renderToStaticMarkup(<Abbonamento />);
    expect(html).toContain('Abbonamento attivo, si rinnova il 12 gennaio.');
    expect(html).toContain('Disdici l&#x27;abbonamento');
    expect(html).not.toContain('Per disdire scrivi a');
  });

  it('già disdetto: non dice più «si rinnova»', () => {
    disdetta.valore = { ...abbonato, disdettaDal: FINE, offerta: false };
    const html = renderToStaticMarkup(<Abbonamento />);
    expect(html).not.toContain('si rinnova');
    expect(html).toContain('Abbonamento disdetto.');
    expect(html).toContain('Riattiva l&#x27;abbonamento');
  });

  it('server non pronto: tutto come prima, con l\'email', () => {
    disdetta.valore = DISDETTA_NON_DISPONIBILE;
    const html = renderToStaticMarkup(<Abbonamento />);
    expect(html).toContain('Abbonamento attivo, si rinnova il 12 gennaio.');
    expect(html).toContain('Per disdire scrivi a');
  });

  it('pagamento fallito: oltre ad aggiornare il pagamento si può disdire', () => {
    accesso.valore = { stato: 'pronto', consentito: false, motivo: 'pagamento_fallito', provaFine: null, periodoFine: FINE };
    disdetta.valore = { ...abbonato, come: 'subito', offerta: false };
    const html = renderToStaticMarkup(<Abbonamento />);
    expect(html).toContain('Aggiorna il pagamento');
    expect(html).toContain('Disdici l&#x27;abbonamento');
  });

  it('in prova non c\'è niente da disdire', () => {
    accesso.valore = { stato: 'pronto', consentito: true, motivo: 'prova', provaFine: '2027-01-02T00:00:00Z', periodoFine: null };
    disdetta.valore = { ...DISDETTA_NON_DISPONIBILE, configurato: true };
    const html = renderToStaticMarkup(<Abbonamento />);
    expect(html).toContain('Attiva l&#x27;abbonamento');
    expect(html).not.toContain('Disdici');
    expect(html).not.toContain('Per disdire');
  });
});
