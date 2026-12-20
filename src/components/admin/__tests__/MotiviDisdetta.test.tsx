import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));

import { DISDETTE_NON_ANCORA_ATTIVE, MotiviDisdettaVista } from '../MotiviDisdetta';
import type { RigaDisdetta } from '@/lib/disdetta';

// Tutti i dati sono inventati.
const righe: RigaDisdetta[] = [
  { id: '1', user_id: 'utente-uno', motivo: 'costa_troppo', dettaglio: 'Per uno studio piccolo è tanto', offerta_mostrata: true, esito: 'disdetta', creata_il: '2026-12-20T10:00:00Z' },
  { id: '2', user_id: 'utente-due', motivo: 'la_uso_poco', dettaglio: '', offerta_mostrata: true, esito: 'mese_regalato', creata_il: '2026-12-19T10:00:00Z' },
];

describe('Admin, scheda «Disdette»', () => {
  it('mostra i numeri, i motivi e l\'elenco con il nome dell\'utente', () => {
    const html = renderToStaticMarkup(<MotiviDisdettaVista disponibile righe={righe} nomi={{ 'utente-uno': 'studio-prova@esempio.invalid' }} />);
    expect(html).toContain('Hanno disdetto');
    expect(html).toContain('1 su 2');
    expect(html).toContain('<strong>1</strong> · Costa troppo per me');
    expect(html).toContain('studio-prova@esempio.invalid');
    expect(html).toContain('Per uno studio piccolo è tanto');
    expect(html).toContain('Ha accettato il mese in regalo');
    expect(html).toContain('20 dic 2026');
  });

  it('senza risposte lo dice; senza la tabella spiega perché', () => {
    expect(renderToStaticMarkup(<MotiviDisdettaVista disponibile righe={[]} />)).toContain('Nessuno ha ancora provato a disdire dall&#x27;app');
    expect(renderToStaticMarkup(<MotiviDisdettaVista disponibile={false} righe={[]} />)).toContain(DISDETTE_NON_ANCORA_ATTIVE.replace("'", '&#x27;'));
  });
});
