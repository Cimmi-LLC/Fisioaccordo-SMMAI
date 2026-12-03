
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useActiveBrand } from "@/hooks/useActiveBrand";
import { contentService } from "@/services/contentService";
import LazyImageEditor from "@/components/LazyImageEditor";
import MainContent from "@/components/MainContent";
import SavedContents from "@/components/SavedContents";
import ErrorBoundary from "@/components/ErrorBoundary";

const Index = () => {
  const { toast } = useToast();
  const { user } = useAuth();
  // I post salvati sono quelli del brand attivo (più i vecchi senza brand).
  const { activeBrandId, loading: brandInCaricamento } = useActiveBrand();
  // A ogni rinnovo del login l'oggetto user cambia: conta solo l'id.
  const userId = user?.id ?? null;
  const giro = useRef(0);

  const [savedContents, setSavedContents] = useState<any[]>([]);
  const [loadingSavedContents, setLoadingSavedContents] = useState(false);
  const [selectedImageForEdit, setSelectedImageForEdit] = useState<string | null>(null);
  const [editingSlideIndex, setEditingSlideIndex] = useState<number | null>(null);
  const [showCopyImprover, setShowCopyImprover] = useState(false);
  const [improvedCopyFromAI, setImprovedCopyFromAI] = useState('');

  // Il primo caricamento mostra lo scheletro; dopo una generazione la lista
  // si aggiorna in silenzio, senza far sparire quella che c'è.
  const loadSavedContents = useCallback(async (silenzioso = false) => {
    const mio = ++giro.current;
    if (!silenzioso) setLoadingSavedContents(true);
    try {
      const { data, error } = await contentService.getUserContents(activeBrandId);
      if (mio === giro.current && data && !error) setSavedContents(data);
    } catch {
      toast({ title: "Contenuti salvati non caricati", description: "Non riesco a leggerli adesso: ricarica la pagina tra poco.", variant: "destructive" });
    } finally {
      if (mio === giro.current) setLoadingSavedContents(false);
    }
  }, [toast, activeBrandId]);

  useEffect(() => {
    if (userId && !brandInCaricamento) loadSavedContents();
  }, [userId, brandInCaricamento, loadSavedContents]);

  const reloadSavedContents = useCallback(() => loadSavedContents(true), [loadSavedContents]);

  const handleDeleteContent = useCallback(async (id: string) => {
    const { error } = await contentService.deleteContent(id);
    if (error) {
      toast({ title: "Non eliminato", description: "Riprova tra poco.", variant: "destructive" });
      return;
    }
    setSavedContents((prev) => prev.filter((c) => c.id !== id));
  }, [toast]);

  const handleImageEdit = (imageUrl: string, slideIndex: number) => {
    setSelectedImageForEdit(imageUrl);
    setEditingSlideIndex(slideIndex);
  };

  const handleImageUpdate = (newUrl: string) => {
    setSelectedImageForEdit(null);
    setEditingSlideIndex(null);
    toast({ title: "Immagine aggiornata!" });
  };

  const handleCopyImproved = (improvedCopy: string) => {
    setImprovedCopyFromAI(improvedCopy);
    toast({ title: "Copy ottimizzato!" });
  };

  if (selectedImageForEdit && editingSlideIndex !== null) {
    return (
      <div className="p-2 sm:p-4" style={{ backgroundColor: 'var(--bg)' }}>
        <LazyImageEditor
          imageUrl={selectedImageForEdit}
          onImageUpdate={handleImageUpdate}
          onClose={() => { setSelectedImageForEdit(null); setEditingSlideIndex(null); }}
        />
      </div>
    );
  }

  return (
    <div style={{ backgroundColor: 'var(--bg)' }}>
      <ErrorBoundary>
        <MainContent
          user={user}
          showCopyImprover={showCopyImprover}
          onCopyImproved={handleCopyImproved}
          onContentSaved={reloadSavedContents}
        />
      </ErrorBoundary>

      <div className="max-w-7xl mx-auto px-4 pb-12">
        <ErrorBoundary>
          <SavedContents savedContents={savedContents} isLoading={loadingSavedContents} onDelete={handleDeleteContent} />
        </ErrorBoundary>
      </div>
    </div>
  );
};

export default Index;
