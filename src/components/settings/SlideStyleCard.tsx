import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Palette } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { useToast } from '@/hooks/use-toast';
import { messaggioErrore } from '@/lib/errors';
import { LAYOUT_IDS, LAYOUT_INFO, type LayoutId } from '@/lib/brand/layouts';
import { genomaConLayout } from '@/lib/brand/layoutScelto';
import { fraseLayoutAttuale, nomeLayout } from '@/lib/layoutDelBrand';
import { useLayoutDelBrand, type BrandPerLayout } from '@/hooks/useLayoutDelBrand';

// Grafica delle slide dei caroselli (note revisione v6, 04/12/2026). Prima
// qui c'erano quattro stili salvati in brands.slide_style che le slide non
// guardavano: «Fotografico» selezionato e slide nere. Ora si sceglie uno
// dei 3 layout veri (src/lib/brand/layouts.ts) e la scheda dice con quale
// escono davvero, calcolato con la stessa funzione del server
// (layoutDelleSlide in src/lib/brand/layoutScelto.ts).

const SlideStyleCard: React.FC = () => {
  const { activeBrand, activeBrandId, reload } = useActiveBrand();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const brand = activeBrand as BrandPerLayout;
  const stato = useLayoutDelBrand(brand);

  const salva = async (layout: LayoutId | null) => {
    if (!activeBrandId) {
      toast({ title: 'Nessuno studio attivo', description: 'Seleziona prima uno studio.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    const genome = genomaConLayout(brand?.genome, layout);
    const { error } = await (supabase as unknown as {
      from: (t: string) => { update: (v: Record<string, unknown>) => { eq: (k: string, v: string) => PromiseLike<{ error: unknown }> } };
    }).from('brands').update({ genome }).eq('id', activeBrandId);
    setSaving(false);
    if (error) {
      toast({ title: 'Errore nel salvataggio', description: messaggioErrore(error), variant: 'destructive' });
      return;
    }
    toast({
      title: layout ? 'Grafica scelta: ' + nomeLayout(layout) : 'Torni al template approvato',
      description: 'Vale dai prossimi caroselli. Quelli già fatti restano come sono.',
    });
    reload();
  };

  return (
    <Card className="panel-card">
      <CardHeader style={{ padding: '22px 24px', borderBottom: '1px solid var(--line)' }}>
        <CardTitle className="flex items-center gap-2" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--ink)' }}>
          <Palette className="h-4 w-4" style={{ color: 'var(--viola)' }} />
          Grafica delle slide
        </CardTitle>
      </CardHeader>
      <CardContent style={{ padding: '22px 24px' }}>
        <p className="text-xs mb-4" style={{ color: 'var(--ink3)' }}>
          Scegli come escono le slide dei caroselli. Colori e logo sono sempre quelli del tuo Brand Kit.
        </p>
        {stato.pilota ? (
          <p className="text-xs" style={{ color: 'var(--ink2)' }}>
            Questo studio ha un template disegnato su misura: le slide restano quelle.
          </p>
        ) : (
          <>
            <div className="space-y-2" role="radiogroup" aria-label="Grafica delle slide">
              {LAYOUT_IDS.map((id) => {
                const info = LAYOUT_INFO[id];
                const active = stato.layout === id;
                const senzaFoto = id === 'foto_editoriale' && !stato.haFoto && stato.pronto;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={saving || senzaFoto || (active && stato.scelto === id)}
                    onClick={() => salva(id)}
                    className="w-full text-left rounded-lg transition-all"
                    style={{
                      padding: '12px 14px',
                      border: active ? '2px solid var(--rosa)' : '1px solid var(--line)',
                      backgroundColor: active ? 'rgba(230,0,126,0.06)' : 'transparent',
                      cursor: saving ? 'wait' : senzaFoto ? 'not-allowed' : 'pointer',
                      opacity: senzaFoto ? 0.6 : 1,
                    }}
                  >
                    <span className="block text-[12px] font-black uppercase" style={{ color: active ? 'var(--rosa)' : 'var(--ink2)', letterSpacing: '0.5px' }}>
                      {active ? '● ' : '○ '}{info.lettera} · {info.nome}
                    </span>
                    <span className="block text-[11px] mt-1" style={{ color: 'var(--ink3)' }}>
                      {info.descrizione}
                      {senzaFoto ? ' Serve almeno una foto vera nella Galleria.' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] mt-3" role="status" style={{ color: 'var(--ink2)' }}>
              {fraseLayoutAttuale(stato.layout, stato.motivo)}
            </p>
            {stato.scelto && stato.variante && stato.variante !== stato.scelto && (
              <button
                type="button"
                disabled={saving}
                onClick={() => salva(null)}
                className="text-[11px] mt-2 underline"
                style={{ color: 'var(--viola)', background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontWeight: 700 }}
              >
                Torna al template approvato ({nomeLayout(stato.variante)})
              </button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default SlideStyleCard;
