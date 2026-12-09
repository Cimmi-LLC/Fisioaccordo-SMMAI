import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { signedUrl } from '@/lib/storage';
import { daGuardare, tagConFuocoAMano, ePiccola, tagConMisura } from '@/lib/brand/fotoBrand';
import { messaggioErrore } from '@/lib/errors';

export interface BrandPhoto {
  id: string;
  brand_id: string;
  user_id: string;
  /** Signed URL minted on read. In DB la colonna `url` è legacy: '' per le righe nuove. */
  url: string;
  storage_path: string | null;
  caption: string | null;
  tags: string[];
  created_at: string;
}

// Reuse the existing `user-photos` bucket — it has working RLS and was created
// when useUserPhotos was introduced. Brand photos sit in a sub-prefix so they
// can be queried by brand_id from the DB row, regardless of storage path.
const BUCKET = 'user-photos';
const PREFIX = 'brand-pool';

export const useBrandPhotos = (brandId: string | null) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [photos, setPhotos] = useState<BrandPhoto[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user || !brandId) {
      setPhotos([]);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('brand_photos')
        .select('*')
        .eq('brand_id', brandId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      // Mint signed URLs for display from storage_path.
      const enriched = await Promise.all(
        ((data || []) as BrandPhoto[]).map(async (p) => ({
          ...p,
          url: p.storage_path ? await signedUrl(BUCKET, p.storage_path) : (p.url || ''),
        }))
      );
      setPhotos(enriched);
    } catch (e: any) {
      console.error('[useBrandPhotos] load failed:', e);
      toast({ title: 'Foto non caricate', description: messaggioErrore(e), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [user, brandId, toast]);

  useEffect(() => { load(); }, [load]);

  // Pulizia dei file orfani lasciati dal vecchio bug dell'upload (file nello
  // storage senza riga in brand_photos): una volta per sessione, si confronta
  // la cartella dell'utente con TUTTE le sue righe (ogni brand) e si tolgono
  // i file non referenziati più vecchi di un'ora (quelli recenti potrebbero
  // essere upload in corso da un'altra scheda).
  const sweepDone = useRef(false);
  useEffect(() => {
    if (!user || sweepDone.current) return;
    sweepDone.current = true;
    (async () => {
      try {
        const { data: files } = await supabase.storage.from(BUCKET).list(`${user.id}/${PREFIX}`, { limit: 1000 });
        if (!files || files.length === 0) return;
        const { data: rows } = await supabase
          .from('brand_photos')
          .select('storage_path')
          .eq('user_id', user.id);
        const referenced = new Set((rows || []).map((r: { storage_path: string | null }) => r.storage_path).filter(Boolean));
        const unOraFa = Date.now() - 60 * 60 * 1000;
        const orphans = files
          .filter(f => f.name && !referenced.has(`${user.id}/${PREFIX}/${f.name}`))
          .filter(f => !f.created_at || Date.parse(f.created_at) < unOraFa)
          .map(f => `${user.id}/${PREFIX}/${f.name}`);
        if (orphans.length > 0) {
          await supabase.storage.from(BUCKET).remove(orphans);
          console.log(`[useBrandPhotos] rimossi ${orphans.length} file orfani`);
        }
      } catch (e) {
        console.warn('[useBrandPhotos] pulizia orfani saltata:', e);
      }
    })();
  }, [user]);

  // Etichette automatiche: le foto non ancora guardate dal modello (cosa
  // mostrano, se hanno testo sopra, se c'è un volto) si mandano a etichettare
  // poco dopo il caricamento. Al massimo 3 giri per pagina aperta: se il
  // servizio non risponde non si insiste.
  const giriEtichette = useRef(0);
  const daEtichettare = photos.filter((p) => daGuardare(p.tags)).length;
  useEffect(() => {
    if (!brandId || daEtichettare === 0 || giriEtichette.current >= 3) return;
    const attesa = setTimeout(async () => {
      giriEtichette.current++;
      try {
        const { data, error } = await supabase.functions.invoke('generate-carousel-images', {
          body: { action: 'etichetta', brandId },
        });
        if (!error && (data?.etichettate || 0) > 0) await load();
      } catch (e) {
        console.warn('[useBrandPhotos] etichette saltate:', e);
      }
    }, 2500);
    return () => clearTimeout(attesa);
  }, [brandId, daEtichettare, load]);

  const addFromFile = useCallback(async (file: File, caption?: string, tags?: string[]) => {
    if (!user || !brandId) {
      console.warn('[useBrandPhotos] addFromFile: missing user or brandId', { user: !!user, brandId });
      toast({ title: 'Nessuno studio scelto', description: 'Salva prima il brand, poi carica le foto.', variant: 'destructive' });
      return null;
    }
    console.log('[useBrandPhotos] uploading', file.name, file.size, 'user:', user.id, 'brand:', brandId);
    setBusy(true);
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
      // Path: userId/brand-pool/timestamp_rand.ext
      // First folder = userId so existing user-photos RLS policy matches.
      const path = `${user.id}/${PREFIX}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
      console.log('[useBrandPhotos] storage path:', path);

      const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, {
        contentType: file.type || 'image/jpeg',
        cacheControl: '3600',
        upsert: false,
      });
      if (upErr) {
        console.error('[useBrandPhotos] storage upload failed:', upErr);
        throw upErr;
      }
      console.log('[useBrandPhotos] storage upload OK');

      // Rule: don't persist full URLs in DB. Generate signed URL on read.
      const signed = await signedUrl(BUCKET, path);

      // `url` in produzione è NOT NULL (migrazione 20260501100000): con null
      // l'insert falliva SEMPRE con 23502 e il file restava orfano nello
      // storage. Si scrive '' finché la migrazione che la rende nullable
      // non viene applicata; la lettura usa comunque storage_path.
      const { data: row, error: insErr } = await supabase
        .from('brand_photos')
        .insert({
          brand_id: brandId,
          user_id: user.id,
          url: '',
          storage_path: path,
          caption: caption || null,
          tags: tags || [],
        })
        .select()
        .single();
      if (insErr) {
        console.error('[useBrandPhotos] DB insert failed:', insErr);
        // Niente riga nel DB = foto invisibile per sempre: il file appena
        // caricato va tolto subito, altrimenti resta orfano nello storage.
        await supabase.storage.from(BUCKET).remove([path]).catch(() => {});
        throw insErr;
      }
      console.log('[useBrandPhotos] DB insert OK', row);

      const withUrl = { ...(row as BrandPhoto), url: signed };
      setPhotos(prev => [withUrl, ...prev]);
      toast({ title: 'Foto caricata', description: file.name });
      return withUrl;
    } catch (e: any) {
      console.error('[useBrandPhotos] addFromFile failed:', e);
      toast({ title: 'Foto non caricata', description: messaggioErrore(e), variant: 'destructive' });
      return null;
    } finally {
      setBusy(false);
    }
  }, [user, brandId, toast]);

  const remove = useCallback(async (photo: BrandPhoto) => {
    if (!user) return;
    setBusy(true);
    try {
      if (photo.storage_path) {
        await supabase.storage.from(BUCKET).remove([photo.storage_path]);
      }
      const { error } = await supabase.from('brand_photos').delete().eq('id', photo.id);
      if (error) throw error;
      setPhotos(prev => prev.filter(p => p.id !== photo.id));
    } catch (e: any) {
      console.error('[useBrandPhotos] remove failed:', e);
      toast({ title: 'Foto non eliminata', description: messaggioErrore(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  }, [user, toast]);

  const updateMeta = useCallback(async (photo: BrandPhoto, patch: { caption?: string; tags?: string[] }) => {
    setBusy(true);
    try {
      const { data, error } = await supabase
        .from('brand_photos')
        .update(patch)
        .eq('id', photo.id)
        .select()
        .single();
      if (error) throw error;
      // La riga del database ha url '' (si firma alla lettura): l'indirizzo firmato resta quello di prima.
      setPhotos(prev => prev.map(p => (p.id === photo.id ? { ...(data as BrandPhoto), url: p.url } : p)));
    } catch (e: any) {
      console.error('[useBrandPhotos] updateMeta failed:', e);
      toast({ title: 'Didascalia non salvata', description: messaggioErrore(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  }, [toast]);

  /**
   * Punto focale scelto a mano (revisione v4: «ritaglio sul volto che funzioni
   * sempre»). Sta nei tag di servizio della foto e vince su quello calcolato
   * al caricamento.
   */
  const setFuoco = useCallback(async (photo: BrandPhoto, punto: { x: number; y: number }) => {
    const tags = tagConFuocoAMano(photo.tags, punto);
    try {
      // brand_photos non è nei tipi generati.
      const tabella = (supabase as unknown as { from: (t: string) => { update: (v: unknown) => { eq: (k: string, v: string) => PromiseLike<{ error: unknown }> } } }).from('brand_photos');
      const { error } = await tabella.update({ tags }).eq('id', photo.id);
      if (error) throw error;
      setPhotos(prev => prev.map(p => (p.id === photo.id ? { ...p, tags } : p)));
      return true;
    } catch (e: any) {
      console.error('[useBrandPhotos] setFuoco failed:', e);
      toast({ title: 'Punto focale non salvato', description: messaggioErrore(e), variant: 'destructive' });
      return false;
    }
  }, [toast]);

  /**
   * Revisione 16 (note v9): la misura letta nel browser si salva nei tag di
   * servizio. Una foto segnalata come piccola non entra nei contenuti finché
   * non viene sostituita. Senza avvisi: se non si salva, si riprova alla
   * prossima apertura della Galleria.
   */
  const segnaMisura = useCallback(async (photo: BrandPhoto, piccola: boolean) => {
    if (ePiccola(photo.tags) === piccola) return;
    const tags = tagConMisura(photo.tags, piccola);
    try {
      const tabella = (supabase as unknown as { from: (t: string) => { update: (v: unknown) => { eq: (k: string, v: string) => PromiseLike<{ error: unknown }> } } }).from('brand_photos');
      const { error } = await tabella.update({ tags }).eq('id', photo.id);
      if (error) throw error;
      setPhotos(prev => prev.map(p => (p.id === photo.id ? { ...p, tags } : p)));
    } catch (e) {
      console.warn('[useBrandPhotos] misura non salvata:', e);
    }
  }, []);

  return { photos, loading, busy, reload: load, addFromFile, remove, updateMeta, setFuoco, segnaMisura };
};
