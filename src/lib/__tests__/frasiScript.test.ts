import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { fraseScriptInArchivio, fraseScriptNonUsciti, fraseScriptNonUscitiBreve } from '../frasiScript';

describe('script che non sono usciti, in buon italiano (note revisione v6)', () => {
  it('uno al singolare, più al plurale', () => {
    expect(fraseScriptNonUsciti(1, 5)).toBe('1 script su 5 non è uscito: genera di nuovo per averne un altro.');
    expect(fraseScriptNonUsciti(2, 5)).toBe('2 script su 5 non sono usciti: genera di nuovo per averne altri.');
    expect(fraseScriptNonUsciti(0, 5)).toBe('');
    expect(fraseScriptNonUscitiBreve(1)).toBe('1 non è uscito: riprova per averne un altro.');
    expect(fraseScriptNonUscitiBreve(3)).toBe('3 non sono usciti: riprova per averne altri.');
  });

  it('«lo ritrovi» per uno script, «li ritrovi» per più', () => {
    expect(fraseScriptInArchivio(1, 0)).toBe('Lo ritrovi anche in Archivio.');
    expect(fraseScriptInArchivio(4, 0)).toBe('Li ritrovi anche in Archivio.');
    expect(fraseScriptInArchivio(1, 1)).toMatch(/salvarlo.*copialo/);
    expect(fraseScriptInArchivio(3, 1)).toMatch(/salvarli.*copiali/);
  });

  it('la pagina Script Reel usa queste frasi', () => {
    const hook = readFileSync(resolve(__dirname, '../../hooks/useReelScript.ts'), 'utf8');
    expect(hook).not.toContain('script su ${count} non sono usciti');
    expect(hook).toContain('fraseScriptNonUsciti(falliti, count)');
    expect(hook).toContain('fraseScriptNonUscitiBreve(falliti)');
  });
});
