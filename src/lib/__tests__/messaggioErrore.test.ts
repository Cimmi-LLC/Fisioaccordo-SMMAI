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
