
import { supabase } from '@/integrations/supabase/client';
import { filtroDelBrand } from '@/lib/brand/archivioBrand';
import { brandDaSalvare, conBrand } from '@/services/brandArchivio';

export interface SaveContentParams {
  title: string;
  contentText: string;
  topic: string;
  audience?: string;
  platform: string;
  postType: string;
  tone: string;
  length: string;
  images: string[];
  /** Brand del contenuto; se non si passa, il brand attivo del menu. */
  brandId?: string | null;
}

export interface GeneratedContent {
  id: string;
  user_id: string;
  title: string;
  content_text: string;
  topic: string;
  audience?: string;
  platform: string;
  post_type: string;
  tone: string;
  length: string;
  images: string[];
  created_at: string;
  updated_at: string;
  is_published: boolean;
  published_at?: string;
  engagement_stats?: any;
}

export class ContentService {
  async saveContent(params: SaveContentParams): Promise<{ data: any; error: any }> {
    try {
      console.log('💾 Salvando contenuto nel database...');
      
      // Ottieni l'utente corrente
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        return { data: null, error: { message: 'Utente non autenticato' } };
      }

      // Tabella diretta: la RLS lascia scrivere solo le proprie righe.
      const riga = {
        user_id: user.id,
        title: params.title,
        content_text: params.contentText,
        topic: params.topic,
        audience: params.audience || '',
        platform: params.platform,
        post_type: params.postType,
        tone: params.tone,
        length: params.length,
        images: params.images,
      };
      const { data, error } = await conBrand(brandDaSalvare(params.brandId), (brand) => supabase
        .from('generated_contents')
        .insert(brand ? { ...riga, brand_id: brand } : riga)
        .select()
        .single());

      if (error) {
        console.error('❌ Errore salvataggio:', error);
        return { data: null, error };
      }

      console.log('✅ Contenuto salvato con successo');
      return { data, error: null };
    } catch (error) {
      console.error('🚫 Errore servizio contenuti:', error);
      return { data: null, error };
    }
  }

  /** Contenuti salvati del brand passato (più quelli senza brand); senza brand, tutti. */
  async getUserContents(brandId?: string | null): Promise<{ data: any[] | null; error: any }> {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        return { data: null, error: { message: 'Utente non autenticato' } };
      }

      const { data, error } = await conBrand(brandId, (brand) => {
        let q = supabase
          .from('generated_contents')
          .select('*')
          .eq('user_id', user.id);
        if (brand) q = q.or(filtroDelBrand(brand));
        return q.order('created_at', { ascending: false });
      });

      return { data, error };
    } catch (error) {
      console.error('🚫 Errore caricamento contenuti:', error);
      return { data: null, error };
    }
  }

  async deleteContent(id: string): Promise<{ error: any }> {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        return { error: { message: 'Utente non autenticato' } };
      }

      const { error } = await supabase
        .from('generated_contents')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);

      return { error };
    } catch (error) {
      console.error('🚫 Errore eliminazione contenuto:', error);
      return { error };
    }
  }

  async markAsPublished(id: string): Promise<{ error: any }> {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        return { error: { message: 'Utente non autenticato' } };
      }

      const { error } = await supabase.rpc('mark_content_published', {
        p_content_id: id,
        p_user_id: user.id
      });

      return { error };
    } catch (error) {
      console.error('🚫 Errore aggiornamento stato:', error);
      return { error };
    }
  }
}

export const contentService = new ContentService();
