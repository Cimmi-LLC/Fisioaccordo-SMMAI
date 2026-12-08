// Tasto «Crea le slide» per un contenuto salvato che non le ha (note
// revisione v4, 27/11/2026: chiudendo la pagina a metà il testo restava
// salvato ma le slide non c'erano più, e non c'era modo di rifarle).
//
// Il testo salvato (scritto da testoCarosello) torna carosello; se per quel
// titolo esiste già una riga in «Caroselli prodotti» si rifanno solo le slide
// che mancano, altrimenti si lancia la produzione intera. Lavora il server:
// la pagina si può chiudere. Si può montare anche nell'Archivio.

import React, { useState } from 'react';
import { Images, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { messaggioErrore } from '@/lib/errors';
import { tempoSlide } from '@/lib/tempiAttesa';
import { slideDaCopy } from '@/lib/brand/postCaroselli';
import { CAROSELLI_AGGIORNATI, caroselloDaTesto, daRiprendere } from '@/lib/carouselText';

import { invocaFunzione } from '@/lib/invocaFunzione';
interface CreaSlideButtonProps {
  titolo: string;
  testo: string;
  className?: string;
}

type RigaEsistente = { id: string; status: string; ok_count: number; total: number; updated_at?: string | null };

const CreaSlideButton: React.FC<CreaSlideButtonProps> = ({ titolo, testo, className }) => {
  const { toast } = useToast();
  const { activeBrandId } = useActiveBrand();
  const [lavoro, setLavoro] = useState(false);

  const carosello = caroselloDaTesto(testo, titolo);
  // Testo libero (senza «Slide 1», «Slide 2»…): non c'è niente da disegnare.
  if (!carosello) return null;

  const crea = async () => {
    if (!activeBrandId) {
      toast({ title: 'Nessuno studio attivo', description: 'Scegli lo studio in alto e riprova.', variant: 'destructive' });
      return;
    }
    setLavoro(true);
    try {
      const { data: righe } = await (supabase as any)
        .from('produced_carousels')
        .select('id, status, ok_count, total, updated_at')
        .eq('brand_id', activeBrandId)
        .eq('title', carosello.titolo_carosello)
        .order('created_at', { ascending: false })
        .limit(1);
      const esistente = (righe as RigaEsistente[] | null)?.[0];

      if (esistente && !daRiprendere(esistente)) {
        toast({
          title: esistente.status === 'producing' ? 'Le slide si stanno già preparando' : 'Le slide ci sono già',
          description: 'Le trovi in «Caroselli prodotti».',
        });
        return;
      }

      const { data, error } = await invocaFunzione('generate-carousel-slides', {
        body: esistente
          ? { action: 'riprendi', brandId: activeBrandId, carouselId: esistente.id }
          : {
              action: 'generate',
              brandId: activeBrandId,
              slides: slideDaCopy(carosello.slides),
              copy: carosello,
              title: carosello.titolo_carosello,
            },
      }, { nome: 'Carosello' });
      if (error || data?.error) throw new Error(data?.error || error?.message);
      window.dispatchEvent(new Event(CAROSELLI_AGGIORNATI));
      toast({
        title: 'Preparo le slide',
        // Revisione v7: le slide coi layout arrivano in pochi secondi (era «circa un minuto a slide»).
        description: `Ci vogliono ${tempoSlide(Array.isArray(carosello.slides) ? carosello.slides.length : 5, true)}. Puoi anche chiudere la pagina: le ritrovi in «Caroselli prodotti».`,
      });
    } catch (e) {
      toast({ title: 'Le slide non sono partite', description: messaggioErrore(e), variant: 'destructive' });
    } finally {
      setLavoro(false);
    }
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      className={className ?? 'h-7 px-2 text-xs hover:text-primary'}
      onClick={crea}
      disabled={lavoro}
      aria-label={`Crea le slide di «${carosello.titolo_carosello}»`}
    >
      {lavoro ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Images className="h-3 w-3 mr-1" />}
      Crea le slide
    </Button>
  );
};

export default CreaSlideButton;
