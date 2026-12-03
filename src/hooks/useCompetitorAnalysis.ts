import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { invocaFunzione } from '@/lib/invocaFunzione';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { messaggioErrore } from '@/lib/errors';
import { creaConBrand, filtroDelBrand } from '@/lib/brand/archivioBrand';
import { brandDaSalvare } from '@/services/brandArchivio';

// Storico separato per brand (prova dal vivo del 01/12/2026): sotto il brand
// di prova compariva l'analisi fatta per FisioAccordo, con le sue
// «Opportunità per te». La colonna brand_id arriva con la migrazione
// 20261201160000_archivio_per_brand; prima di allora si vede tutto, come prima.
const conBrand = creaConBrand();

export interface CompetitorAnalysisResult {
  id: string;
  competitor_name: string;
  competitor_url: string | null;
  platform: string;
  analysis_data: any;
  analysis_text: string | null;
  score: number;
  created_at: string;
}

export const useCompetitorAnalysis = () => {
  const { user } = useAuth();
  const { activeBrandId, loading: brandInCaricamento } = useActiveBrand();
  const { toast } = useToast();
  const [analyses, setAnalyses] = useState<CompetitorAnalysisResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  // L'ultimo errore resta a schermo (profilo non trovato, quota finita…): il toast sparisce.
  const [errore, setErrore] = useState<string | null>(null);
  // Cambiando brand in fretta vale solo l'ultima lettura.
  const giro = useRef(0);

  const fetchAnalyses = useCallback(async () => {
    if (!user || brandInCaricamento) return;
    const mio = ++giro.current;
    setLoading(true);
    try {
      const { data, error } = await conBrand(activeBrandId, (brand) => {
        let q = (supabase as any).from('competitor_analysis').select('*');
        if (brand) q = q.or(filtroDelBrand(brand));
        return q.order('created_at', { ascending: false }).limit(20);
      });
      if (mio === giro.current && !error) setAnalyses((data as any[]) || []);
    } catch (err) {
      console.error('Error fetching competitor analyses:', err);
    } finally {
      if (mio === giro.current) setLoading(false);
    }
  }, [user, activeBrandId, brandInCaricamento]);

  useEffect(() => { fetchAnalyses(); }, [fetchAnalyses]);

  const analyzeCompetitor = useCallback(async (input: { username: string; platform: string; manualInfo?: string; brandId?: string | null }) => {
    if (!user) return null;
    setAnalyzing(true);
    setErrore(null);
    try {
      const { data, error } = await invocaFunzione('analyze-competitors', { body: input });
      if (error) {
        console.error('Competitor analysis invoke error:', error);
        let testo = '';
        const ctx = (error as { context?: Response }).context;
        if (ctx && typeof ctx.json === 'function') {
          try { testo = String((await ctx.json())?.error || ''); } catch { /* corpo non JSON */ }
        }
        throw new Error(testo || error.message || 'Errore nella chiamata. Riprova.');
      }
      if (data?.error) throw new Error(data.error);

      // Save to database (non-blocking — don't fail if table doesn't exist yet)
      try {
        const riga = {
          user_id: user.id,
          competitor_name: data.competitor_name || input.username,
          competitor_url: input.username ? `https://instagram.com/${input.username.replace('@', '')}` : null,
          platform: input.platform,
          analysis_data: data,
          analysis_text: data.summary || '',
          // Il punteggio non c'è più (revisione v4): la colonna resta a 0.
          score: 0,
        };
        const { data: saved, error: saveErr } = await conBrand(brandDaSalvare(input.brandId), (brand) =>
          (supabase as any).from('competitor_analysis').insert({ ...riga, ...(brand ? { brand_id: brand } : {}) }).select().single());

        if (!saveErr && saved) {
          setAnalyses(prev => [saved as any, ...prev]);
          // Id della riga: serve alla UI per modificare o eliminare subito il risultato.
          (data as any)._rowId = (saved as any).id;
        }
      } catch (dbErr) {
        console.warn('Could not save competitor analysis:', dbErr);
      }

      toast({ title: 'Analisi pronta', description: data.competitor_name ? `Ecco cosa fa ${data.competitor_name}.` : undefined });
      return data;
    } catch (err) {
      const testo = messaggioErrore(err);
      setErrore(testo);
      toast({ title: 'Analisi non riuscita', description: testo, variant: 'destructive' });
      return null;
    } finally {
      setAnalyzing(false);
    }
  }, [user, toast]);

  /** Elimina un'analisi dallo storico (RLS: solo le proprie). */
  const deleteAnalysis = useCallback(async (id: string): Promise<boolean> => {
    const { error } = await (supabase as any).from('competitor_analysis').delete().eq('id', id);
    if (error) {
      toast({ title: 'Non riesco a eliminarla', description: messaggioErrore(error), variant: 'destructive' });
      return false;
    }
    setAnalyses(prev => prev.filter(a => a.id !== id));
    toast({ title: 'Analisi eliminata' });
    return true;
  }, [toast]);

  /**
   * Modifica nome e sintesi di un'analisi. La sintesi vive sia in
   * analysis_text sia dentro analysis_data.summary: aggiorno entrambe e
   * rileggo la riga, cosi la modifica e verificata e non solo a schermo.
   */
  const updateAnalysis = useCallback(async (
    id: string,
    patch: { competitor_name?: string; summary?: string }
  ): Promise<CompetitorAnalysisResult | null> => {
    const current = analyses.find(a => a.id === id);
    if (!current) return null;
    const name = patch.competitor_name !== undefined ? patch.competitor_name.trim() : current.competitor_name;
    const summary = patch.summary !== undefined ? patch.summary.trim() : (current.analysis_text || '');
    const analysis_data = { ...(current.analysis_data || {}), competitor_name: name, summary };
    const { data, error } = await (supabase as any)
      .from('competitor_analysis')
      .update({ competitor_name: name, analysis_text: summary, analysis_data })
      .eq('id', id)
      .select()
      .single();
    if (error || !data) {
      toast({ title: 'Modifica non salvata', description: error ? messaggioErrore(error) : 'Riprova.', variant: 'destructive' });
      return null;
    }
    setAnalyses(prev => prev.map(a => (a.id === id ? (data as any) : a)));
    toast({ title: 'Analisi aggiornata' });
    return data as CompetitorAnalysisResult;
  }, [analyses, toast]);

  return { analyses, loading, analyzing, errore, analyzeCompetitor, deleteAnalysis, updateAnalysis, refetch: fetchAnalyses };
};
