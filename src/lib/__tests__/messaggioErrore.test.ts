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
    // Revisione v6: il servizio carico e le troppe richieste hanno una frase loro.
    expect(messaggioErrore(new Error('Gemini API error: 503'))).toBe('Il servizio di scrittura è molto carico in questo momento. Riprova tra 30 secondi.');
    expect(messaggioErrore(new Error('Gemini API error: 429'))).toMatch(/^Troppe richieste.*riprova tra qualche minuto/);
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

// Revisione v6 (03/12/2026): messaggi che nominano un fornitore o un codice
// tecnico passavano com'erano perché «sembravano italiano».
describe('errori in italiano, revisione v6', () => {
  const CARICO = 'Il servizio di scrittura è molto carico in questo momento. Riprova tra 30 secondi.';
  it('503 e sovraccarico', () => {
    expect(messaggioErrore('Gemini non ha scritto il copione (503)')).toBe(CARICO);
    expect(messaggioErrore(new Error('Gemini è temporaneamente sovraccarico. Riprova tra 30 secondi.'))).toBe(CARICO);
    expect(messaggioErrore(new Error('The model is overloaded. Please try again later.'))).toBe(CARICO);
  });
  it('429: troppe richieste', () => {
    expect(messaggioErrore('Freepik: troppe richieste (429)')).toMatch(/^Troppe richieste.*riprova tra qualche minuto/);
    expect(messaggioErrore(new Error('Too Many Requests'))).toMatch(/riprova tra qualche minuto/);
  });
  it('gli altri casi con un fornitore o un codice tra parentesi', () => {
    expect(messaggioErrore('Apify non ha restituito i post del profilo')).toBe('Il servizio non ha risposto, riprova tra poco.');
    expect(messaggioErrore(new Error('Errore Supabase nel salvataggio'))).toBe('Il servizio non ha risposto, riprova tra poco.');
    expect(messaggioErrore('Generazione non riuscita (500)')).toBe('Il servizio non ha risposto, riprova tra poco.');
    expect(messaggioErrore('Freepik non ha generato l\'immagine')).toBe('Il servizio non ha risposto, riprova tra poco.');
    expect(messaggioErrore('Edge Function returned a non-2xx status code')).toMatch(/^Il server non è riuscito/);
  });
  it('niente falso allarme sui messaggi già scritti per le persone', () => {
    expect(messaggioErrore('Il brand non ha ancora un sito collegato: aggiungilo nel Brand Kit.')).toMatch(/^Il brand/);
    expect(messaggioErrore('Puoi scrivere al massimo 500 caratteri: accorcia il testo.')).toMatch(/^Puoi scrivere/);
    // Le frasi nuove restano uguali se ripassano dal filtro.
    expect(messaggioErrore(CARICO)).toBe(CARICO);
    expect(messaggioErrore('Il servizio non ha risposto, riprova tra poco.')).toBe('Il servizio non ha risposto, riprova tra poco.');
  });
});
