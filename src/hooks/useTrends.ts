import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { invocaFunzione } from '@/lib/invocaFunzione';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { messaggioErrore } from '@/lib/errors';
import { fraseTolte, type EsempioTema } from '@/lib/brand/ideeSicure';

export interface TrendingTopic {
  id: string;
  topic: string;
  category: string;
  trend_score: number;
  source: string | null;
  suggested_content: string | null;
  expires_at: string;
  created_at: string;
  suggested_format?: string | null;
  /** 1-2 video della libreria Video virali che parlano dello stesso tema. */
  esempi?: EsempioTema[];
}

/** Un tema tolto dal filtro, col motivo (note revisione v4 e v5: non spariscono in silenzio). */
export interface TemaTolto {
  topic: string;
  motivo: string;
}

/** L'ultima ricerca salvata in database: temi della stessa nicchia, cercati insieme. */
export interface RicercaDalDatabase {
  niche: string;
  quando: string;
  trends: TrendingTopic[];
}

export const useTrends = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [trends, setTrends] = useState<TrendingTopic[]>([]);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  // Se la pagina ha già rimesso l'ultima ricerca del brand, i trend del
  // database (di tutti i brand) non la sovrascrivono.
  const ripristinato = useRef(false);

  const fetchTrends = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('trending_topics')
        .select('*')
        .gte('expires_at', new Date().toISOString())
        .order('trend_score', { ascending: false });
      if (error) throw error;
      if (!ripristinato.current) setTrends((data as any[]) || []);
    } catch (err) {
      console.error('Error fetching trends:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { fetchTrends(); }, [fetchTrends]);

  const findTrends = useCallback(async (niche: string, platform: string, append = false, contesto = '', brandId: string | null = null) => {
    if (!user) return null;
    setSearching(true);
    try {
      const excludeTopics = append ? trends.map(t => t.topic) : [];

      const { data, error } = await invocaFunzione('find-trends', {
        body: { niche, platform, count: 10, excludeTopics, contesto, brandId }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const newTrends = data.trends || [];

      // Save to DB (non-blocking)
      for (const trend of newTrends) {
        try {
          await supabase.from('trending_topics').insert({
            user_id: user.id,
            topic: trend.topic,
            category: niche,
            trend_score: trend.trend_score,
            source: trend.why_trending,
            suggested_content: trend.content_idea
          } as any);
        } catch {}
      }

      const enrichedTrends = newTrends.map((t: any) => ({
        id: Math.random().toString(36).slice(2),
        topic: t.topic,
        category: niche,
        trend_score: t.trend_score,
        source: t.why_trending,
        suggested_content: t.content_idea,
        suggested_format: t.suggested_format,
        esempi: Array.isArray(t.esempi) ? t.esempi : [],
        expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
        created_at: new Date().toISOString(),
      }));

      if (append) {
        setTrends(prev => [...prev, ...enrichedTrends]);
      } else {
        setTrends(enrichedTrends);
      }

      const tolteDettaglio: TemaTolto[] = (Array.isArray(data.tolte_dettaglio) ? data.tolte_dettaglio : [])
        .map((t: { topic?: unknown; motivo?: unknown }) => ({ topic: String(t?.topic ?? ''), motivo: String(t?.motivo ?? '') }))
        .filter((t: TemaTolto) => t.topic);
      const tolte = Math.max(Number(data.tolte) || 0, tolteDettaglio.length);
      toast({
        title: `${newTrends.length} ${newTrends.length === 1 ? 'tema' : 'temi'} per ${niche}`,
        description: tolte ? `${fraseTolte(tolte)}: ${tolte === 1 ? 'lo trovi' : 'li trovi'} in fondo alla lista, col motivo.` : undefined,
      });
      return { trends: append ? null : enrichedTrends, nuovi: enrichedTrends as TrendingTopic[], tolte, tolteDettaglio };
    } catch (err) {
      toast({ title: 'Temi non trovati', description: messaggioErrore(err), variant: 'destructive' });
      return null;
    } finally {
      setSearching(false);
    }
  }, [user, toast, trends]);

  /**
   * Toglie un trend dalla lista e dal database. I trend appena trovati hanno
   * un id locale, quindi in database li cerco per argomento + nicchia.
   */
  const removeTrend = useCallback(async (trend: TrendingTopic): Promise<boolean> => {
    if (!user) return false;
    const { error } = await supabase
      .from('trending_topics')
      .delete()
      .eq('user_id', user.id)
      .eq('topic', trend.topic)
      .eq('category', trend.category);
    if (error) {
      toast({ title: 'Non riesco a toglierlo', description: messaggioErrore(error), variant: 'destructive' });
      return false;
    }
    setTrends(prev => prev.filter(t => t.id !== trend.id));
    return true;
  }, [user, toast]);

  /** Rimette in pagina l'ultima ricerca salvata (per brand, nel browser). */
  const ripristina = useCallback((salvati: TrendingTopic[]) => {
    ripristinato.current = true;
    setTrends(salvati);
  }, []);

  /**
   * L'ultima ricerca salvata in database (note revisione v5: rientrando la
   * pagina era vuota). Le righe di trending_topics non hanno il brand: la
   * si usa solo per chi ha un brand solo. Temi della stessa nicchia salvati
   * entro 10 minuti dall'ultimo.
   */
  const ultimaDalDatabase = useCallback(async (): Promise<RicercaDalDatabase | null> => {
    if (!user) return null;
    const { data, error } = await supabase
      .from('trending_topics')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(40);
    if (error || !data?.length) return null;
    const righe = data as TrendingTopic[];
    const prima = righe[0];
    const ultimo = Date.parse(prima.created_at);
    const stessa = righe.filter((r) => r.category === prima.category && ultimo - Date.parse(r.created_at) <= 10 * 60_000);
    return { niche: prima.category, quando: prima.created_at, trends: stessa.reverse() };
  }, [user]);

  return { trends, loading, searching, findTrends, removeTrend, ripristina, ultimaDalDatabase, refetch: fetchTrends };
};
