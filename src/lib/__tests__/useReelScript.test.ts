// Prova dal vivo del 16/12/2026 sulla PR #60: 29 script su 30, uno perso perché
// la funzione finiva il suo tempo di calcolo. Uno script perso in un lotto si
// chiede ancora una volta da solo. Brand e testi sono inventati.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stati: Record<number, unknown> = {};
let quale = 0;
vi.mock('react', () => ({
  useState: (v: unknown) => {
    const i = quale++;
    stati[i] = v;
    return [v, (n: unknown) => { stati[i] = typeof n === 'function' ? (n as (x: unknown) => unknown)(stati[i]) : n; }];
  },
  useCallback: (f: unknown) => f,
  useRef: (v: unknown) => ({ current: v }),
}));
const invoca = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/invocaFunzione', () => ({ invocaFunzione: (...a: unknown[]) => invoca(...a) }));
vi.mock('@/lib/codaGenerazioni', () => ({ nuovoGruppo: () => 'g' }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/hooks/useActiveBrand', () => ({ useActiveBrand: () => ({ activeBrandId: 'b', activeBrand: { persona_scrittura: 'noi' } }) }));
vi.mock('@/services/archiveService', () => ({ archiveContent: vi.fn(async () => 'id') }));

import { useReelScript } from '@/hooks/useReelScript';

const TEMI = [
  ['Le luci basse', 'Durante il controllo la stanza resta in penombra.', 'Con poca luce i grigi sul monitor si distinguono meglio.', 'LUCE'],
  ['I vecchi referti', 'Hai lasciato le carte in un cassetto?', 'Il confronto con gli anni passati racconta cosa è cambiato.', 'CARTE'],
  ['Come vestirsi', 'Ti chiedi quali abiti mettere quel giorno?', 'Una maglia comoda si toglie in un attimo e non ti fa aspettare.', 'ABITI'],
];
const scriptDi = (i: number) => ({
  titolo_reel: TEMI[i][0],
  sezioni: [
    { nome: 'GANCIO', testo: TEMI[i][1], testo_a_schermo: TEMI[i][0] },
    { nome: 'SPIEGAZIONE', testo: TEMI[i][2], testo_a_schermo: TEMI[i][0] },
    { nome: 'CTA', testo: `Scrivi ${TEMI[i][3]} nei commenti.`, testo_a_schermo: `Scrivi ${TEMI[i][3]}` },
  ],
  caption_instagram: TEMI[i][1], hashtag_suggeriti: [], script_completo: '', avvisi: [],
});
const limite = () => Object.assign(new Error('Edge Function returned a non-2xx status code'), { context: { status: 546 } });

describe('Uno script perso nel lotto', () => {
  beforeEach(() => { quale = 0; invoca.mockReset(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });

  const prova = async (fallimenti: number) => {
    let falliti = 0;
    const corpi: Record<string, unknown>[] = [];
    invoca.mockImplementation(async (_f: string, { body }: { body: Record<string, unknown> }) => {
      corpi.push(body);
      if (body.fase === 'angoli') return { data: { angoli: [], avvisi: [] }, error: null };
      const i = Number(body.variante);
      if (i === 1 && falliti < fallimenti) { falliti++; return { data: null, error: limite() }; }
      return { data: scriptDi(i), error: null };
    });
    await useReelScript().generateScripts('Come si svolge il controllo', 3);
    const script = Object.values(stati).find((v) => Array.isArray(v) && v[0]?.sezioni) as { titolo_reel: string }[];
    return { script, corpi: corpi.filter((c) => c.variante === 1) };
  };

  it('si chiede ancora una volta da solo, sapendo cosa dicono gli altri, e torna al suo posto', async () => {
    const { script, corpi } = await prova(3);
    expect(script.map((s) => s.titolo_reel)).toEqual(['Le luci basse', 'I vecchi referti', 'Come vestirsi']);
    expect(corpi).toHaveLength(4);
    expect((corpi[3].altri as { titolo: string }[]).map((x) => x.titolo)).toEqual(['Le luci basse', 'Come vestirsi']);
  });

  it('se non arriva nemmeno così, gli altri escono lo stesso', async () => {
    const { script, corpi } = await prova(99);
    expect(script.map((s) => s.titolo_reel)).toEqual(['Le luci basse', 'Come vestirsi']);
    expect(corpi).toHaveLength(4);
  });
});
