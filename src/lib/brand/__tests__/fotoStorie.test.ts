import { describe, expect, it } from 'vitest';
import { assegnaFotoStorie, distrettiIn, giudicaFoto } from '../fotoStorie';
import { TAG_TESTO, TAG_VISTA, TAG_VOLTO, type FotoPool } from '../fotoBrand';

const foto = (url: string, tags: string[], caption: string | null = null): FotoPool => ({ url, tags: [TAG_VISTA, ...tags], caption });

const gamba = foto('gamba', ['gamba', 'leg', 'esercizio', 'exercise']);
const spalla = foto('spalla', ['spalla', 'shoulder', 'trattamento']);
const ritratto = foto('ritratto', ['ritratto', 'portrait', 'studio', TAG_VOLTO]);
const lettino = foto('lettino', ['lettino', 'attrezzatura']);
const copertina = foto('copertina', ['spalla', TAG_TESTO]);

describe('distretti', () => {
  it('riconosce le parti del corpo in italiano e in inglese', () => {
    expect([...distrettiIn('Proteggi la tua spalla · shoulder pain')]).toEqual(['spalla']);
    expect([...distrettiIn('woman dizzy holding head')]).toEqual([]);
    expect(distrettiIn('neck stretching').has('collo')).toBe(true);
  });
});

describe('giudicaFoto', () => {
  it('la gamba su una storia di spalla è in conflitto', () => {
    expect(giudicaFoto(gamba, 'Proteggi la tua spalla · shoulder exercise').conflitto).toBe(true);
  });
  it('il ritratto è generico', () => {
    expect(giudicaFoto(ritratto, 'Proteggi la tua spalla').generica).toBe(true);
  });
});

describe('assegnaFotoStorie (revisione v4: spalla con la foto della gamba)', () => {
  it('con «sempre» acceso la storia sulla spalla prende la foto della spalla, non la gamba mai usata', () => {
    const esito = assegnaFotoStorie([gamba, spalla], ['Proteggi la tua spalla · shoulder exercise'], true);
    expect(esito).toEqual(['spalla']);
  });

  it('nessuna foto c\'entra: con «sempre» va la generica, mai quella di un\'altra parte del corpo', () => {
    const esito = assegnaFotoStorie([gamba, ritratto], ['Il collo rigido al mattino · stiff neck'], true);
    expect(esito).toEqual(['ritratto']);
  });

  it('senza «sempre» la foto entra solo se c\'entra', () => {
    expect(assegnaFotoStorie([gamba, ritratto], ['Il collo rigido al mattino · stiff neck'], false)).toEqual([null]);
    expect(assegnaFotoStorie([spalla], ['Spalla che fa male di notte'], false)).toEqual(['spalla']);
  });

  it('mai una foto con testo sopra', () => {
    expect(assegnaFotoStorie([copertina], ['Spalla che fa male'], true)).toEqual([null]);
  });

  it('mai la stessa foto su due storie di fila: prima le pertinenti, poi la generica', () => {
    const testi = ['Spalla e sonno', 'Spalla al lavoro', 'Spalla e palestra'];
    const esito = assegnaFotoStorie([spalla, ritratto], testi, true);
    for (let i = 1; i < esito.length; i++) if (esito[i]) expect(esito[i]).not.toBe(esito[i - 1]);
    expect(esito.filter((u) => u === 'spalla').length).toBe(2);
    expect(esito).toContain('ritratto');
  });

  it('con «sempre» e senza generiche usa una foto senza parti del corpo, non la gamba', () => {
    expect(assegnaFotoStorie([gamba, lettino], ['Cosa succede in visita alla spalla'], true)).toEqual(['lettino']);
  });

  it('con una sola foto pertinente e due storie vicine, la seconda non la ripete', () => {
    const esito = assegnaFotoStorie([spalla], ['Spalla 1', 'Spalla 2'], true);
    expect(esito.filter(Boolean).length).toBe(1);
  });
});
