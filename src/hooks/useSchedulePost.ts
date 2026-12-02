import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { messaggioErrore } from '@/lib/errors';

export interface MetaConnection {
  id: string;
  brand_id: string | null;
  instagram_username: string | null;
  instagram_business_id: string | null;
  page_name: string | null;
  is_active: boolean;
}

export interface SchedulePostInput {
  content: string;
  hashtags?: string;
  /** Storage paths inside `imageBucket` — NOT public URLs. */
  imagePaths: string[];
  imageBucket: string;
  connectionId: string;
  scheduledFor: Date;
}

export const useSchedulePost = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [scheduling, setScheduling] = useState(false);
  const [connections, setConnections] = useState<MetaConnection[] | null>(null);
  const [loadingConnections, setLoadingConnections] = useState(false);

  const loadConnections = useCallback(async () => {
    if (!user) return;
    setLoadingConnections(true);
    try {
      const { data, error } = await supabase
        .from('meta_connections')
        .select('id, brand_id, instagram_username, instagram_business_id, page_name, is_active')
        .eq('user_id', user.id)
        .eq('is_active', true);
      if (error) throw error;
      // Il profilo del brand attivo per primo: i dialoghi preselezionano il primo.
      let activeBrandId: string | null = null;
      try { activeBrandId = localStorage.getItem('fisioaccordo:active_brand_id'); } catch { /* storage bloccato */ }
      const list = ((data as MetaConnection[]) || []).slice()
        .sort((a, b) => Number(b.brand_id === activeBrandId) - Number(a.brand_id === activeBrandId));
      setConnections(list);
    } catch (err) {
      console.error('Errore caricamento connessioni Meta:', err);
      setConnections([]);
    } finally {
      setLoadingConnections(false);
    }
  }, [user]);

  const schedulePost = useCallback(async (input: SchedulePostInput): Promise<boolean> => {
    setScheduling(true);
    try {
      const { data, error } = await supabase.functions.invoke('schedule-post', {
        body: {
          content: input.content,
          hashtags: input.hashtags,
          image_paths: input.imagePaths,
          image_bucket: input.imageBucket,
          connection_id: input.connectionId,
          scheduled_for: input.scheduledFor.toISOString(),
        },
      });
      if (error || data?.error) {
        throw new Error(data?.error || error?.message || 'Programmazione non riuscita.');
      }
      toast({
        title: 'Post programmato!',
        description: `Sarà pubblicato il ${input.scheduledFor.toLocaleString('it-IT')}`,
      });
      return true;
    } catch (err) {
      // Revisione v5: niente messaggi in inglese o tecnici nella pagina.
      toast({ title: 'Il post non è stato programmato', description: messaggioErrore(err, 'Non sono riuscito a programmarlo. Riprova tra poco.'), variant: 'destructive' });
      return false;
    } finally {
      setScheduling(false);
    }
  }, [toast]);

  return { schedulePost, scheduling, connections, loadConnections, loadingConnections };
};
