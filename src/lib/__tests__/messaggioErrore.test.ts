import { describe, it, expect } from 'vitest';
import { messaggioErrore } from '../errors';

describe('errori in italiano', () => {
  it('traduce i messaggi tecnici visti nel test v4', () => {
    expect(messaggioErrore(new Error('Edge Function returned a non-2xx status code'))).toMatch(/^Il server/);
    expect(messaggioErrore('Richiede la chiave OpenAI configurata')).toMatch(/non è ancora attiva/);
    expect(messaggioErrore(new TypeError('Failed to fetch'))).toMatch(/collegarci/);
  });

  it('lascia passare un messaggio già scritto per le persone', () => {
    expect(messaggioErrore(new Error('Il brand non ha ancora un sito collegato: aggiungilo nel Brand Kit.'))).toMatch(/^Il brand/);
  });

  it('nasconde nomi di campo', () => {
    expect(messaggioErrore(new Error('hook_parlato missing'))).toBe('Qualcosa non è andato. Riprova tra poco.');
  });
});

// Revisione v5 (02/12/2026): ancora «Errore analisi. Edge Function returned a
// non-2xx status code» in Analisi post e l'errore in inglese del file finto.
describe('errori in italiano, revisione v5', () => {
  it('traduce anche dentro una frase che comincia in italiano', () => {
    expect(messaggioErrore('Errore analisi. Edge Function returned a non-2xx status code')).toMatch(/^Il server/);
  });

  it('traduce gli errori di Gemini, del file e del login', () => {
    expect(messaggioErrore(new Error('Gemini API error: 503'))).toMatch(/^Il server/);
    expect(messaggioErrore(new Error('Gemini API error: 429'))).toMatch(/molte richieste/);
    expect(messaggioErrore('GEMINI_API_KEY non configurata')).toMatch(/non è ancora attiva/);
    expect(messaggioErrore('Unsupported MIME type: application/octet-stream')).toMatch(/leggere questo file/);
    expect(messaggioErrore('Request contains an invalid argument.')).toMatch(/leggere questo file/);
    expect(messaggioErrore(new Error('Invalid login credentials'))).toMatch(/password non corrette/);
    expect(messaggioErrore(new Error('User already registered'))).toMatch(/già un account/);
    expect(messaggioErrore(new Error('new row violates row-level security policy for table "brands"'))).toMatch(/permesso/);
    expect(messaggioErrore(new TypeError('Load failed'))).toMatch(/collegarci/);
    expect(messaggioErrore('Aggiungi crediti al tuo workspace Lovable')).toMatch(/limite di spesa/);
  });

  it('un messaggio italiano già chiaro resta com\'è, anche con dei numeri', () => {
    const m = 'Video troppo grande. Max 20 MB. Comprimi il video o usa un reel più corto.';
    expect(messaggioErrore(new Error(m))).toBe(m);
    expect(messaggioErrore('Puoi scrivere al massimo 500 caratteri: accorcia il testo.')).toMatch(/^Puoi scrivere/);
  });

  it('nasconde gli errori di programma in inglese', () => {
    expect(messaggioErrore(new TypeError("Cannot read properties of undefined (reading 'map')"))).toBe('Qualcosa non è andato. Riprova tra poco.');
  });
});
