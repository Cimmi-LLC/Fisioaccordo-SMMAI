
import { useState, useCallback, useRef } from 'react';
import { useToast } from "@/hooks/use-toast";
import { useGlobalLoading } from "@/contexts/GlobalLoadingContext";
import { useContentCache } from "@/contexts/ContentCacheContext";
import { useActiveBrand } from "@/hooks/useActiveBrand";
import { contentService } from "@/services/contentService";
import { invocaFunzione } from '@/lib/invocaFunzione';
import { nuovoGruppo } from '@/lib/codaGenerazioni';
import { caroselloDaRisposta, prendiIlTurno, testoCarosello } from "@/lib/carouselText";
import { messaggioErrore } from "@/lib/errors";
import { stimaTempi } from "@/lib/brand/postCaroselli";

// Tempo massimo per il testo: oltre, la pagina lo dice invece di girare a
// vuoto (note revisione v4: 4 post arrivano in 60-127 secondi).
const TESTO_MAX_MS = 180_000;
const IDEE_MAX_MS = 60_000;
const TROPPO_LENTO = "Il testo ci sta mettendo più di 3 minuti. Riprova tra poco; se succede ancora, chiedi meno post alla volta. Se arriva dopo, lo trovi in «Caroselli prodotti».";

interface FormData {
  description: string;
  audience: string;
  length: string;
  tone: string;
  platform: string;
  postType: string;
  numSlides: string;
  numImages: string;
  numVariations?: string;
}

export const useContentGeneration = (user: any, formData: FormData, generateCarouselSlides: () => void, onSaved?: () => void) => {
  const { toast } = useToast();
  const loadingState = useGlobalLoading();
  const { cacheContent, getCachedContent } = useContentCache();
  const { activeBrandId } = useActiveBrand();
  const [generatedContent, setGeneratedContent] = useState('');
  const [lastRawResponse, setLastRawResponse] = useState<any>(null);
  const [lastRawResponses, setLastRawResponses] = useState<any[]>([]);
  // Una generazione alla volta da questa pagina: Invio o un secondo clic
  // mentre scrive non ne avviano un'altra (revisione v5).
  const turno = useRef(prendiIlTurno());

  // `opzioni.confermato`: il tema chiedeva conferma (fuori mestiere o di
  // un'altra professione) e chi pubblica ha detto di sì. Un clic su un
  // pulsante passa l'evento: si ignora.
  const generateContent = useCallback(async (opzioni?: unknown) => {
    const confermato = !!(opzioni && typeof opzioni === 'object' && (opzioni as { confermato?: unknown }).confermato === true);
    if (!formData.description.trim()) {
      toast({
        title: "Manca l'argomento",
        description: "Inserisci una descrizione per generare il contenuto",
        variant: "destructive"
      });
      return;
    }

    if (!turno.current.prendi()) {
      toast({
        title: "Sto già scrivendo",
        description: "Aspetta che finisca il post in corso: poi puoi chiederne un altro.",
      });
      return;
    }

    const numVariations = Math.max(1, Math.min(4, parseInt(formData.numVariations || '1', 10) || 1));
    const cacheKey = `${formData.description}-${formData.postType}-${formData.numSlides}-v${numVariations}`;
    // Le idee (expand-topic) e le varianti sono una generazione sola nella
    // coda della scheda: stesso gruppo, così le varianti non perdono il turno
    // dopo le idee.
    const gruppoPost = nuovoGruppo('post');

    try {
      const slidePerPost = formData.postType === 'carosello' ? parseInt(formData.numSlides || '5', 10) || 5 : 1;
      const tempi = stimaTempi(numVariations, slidePerPost);
      const finoA = tempi.testo[1] < 90 ? `${tempi.testo[1]} secondi` : `${Math.round(tempi.testo[1] / 60)} minuti`;
      loadingState.startLoading(numVariations > 1
        ? `Scrivo ${numVariations} post diversi sullo stesso argomento (fino a ${finoA})`
        : `Scrivo il post (fino a ${finoA})`
      );

      // Step 1: if multi-variation, expand the macro-topic into N distinct ideas.
      // Otherwise use the user input as-is.
      let topicsForGeneration: string[] = [formData.description];
      let ideas: Array<{ formato?: string; focus?: string }> = [];
      if (numVariations > 1) {
        loadingState.updateProgress(15, 'Cerco angoli diversi sullo stesso argomento');
        // Dalla coda della scheda, come i post: il tempo massimo parte
        // quando la chiamata parte davvero (src/lib/invocaFunzione.ts).
        const { data: expand, error: expandErr } = await invocaFunzione('expand-topic', {
          body: { topic: formData.description, count: numVariations, brandId: activeBrandId }
        }, {
          gruppo: gruppoPost,
          nome: 'Post',
          tempoMassimoMs: IDEE_MAX_MS,
          messaggioTempo: "La ricerca degli angoli diversi ci sta mettendo troppo. Riprova, oppure chiedi un post solo.",
        });
        if (expandErr || expand?.error || !expand?.ideas?.length) {
          throw new Error(expand?.error || expandErr?.message || 'Non ho trovato angoli diversi su questo argomento: riprova o chiedi un post solo.');
        }
        ideas = expand.ideas;
        topicsForGeneration = expand.ideas.map((i: any) => {
          const parts = [i.titolo];
          if (i.hook) parts.push(`Hook: ${i.hook}`);
          return parts.join('. ');
        });
      }

      loadingState.updateProgress(40, numVariations > 1 ? 'Scrivo e controllo i post' : 'Scrivo e controllo il post');

      // Ogni variante ha il suo format e la sua contrarian take, scelti da
      // expand-topic: generate-content li segue invece di sceglierli lui.
      // temaRichiesto: quello che ha scritto lo studio, anche quando il topic
      // della variante è l'angolo trovato da expand-topic (avvisi, tema foto).
      // Le varianti sono una generazione sola nella coda della scheda: partono
      // insieme; un'altra generazione aspetta che finiscano. Il tempo massimo
      // conta dal momento in cui ognuna parte (src/lib/invocaFunzione.ts).
      const promises = topicsForGeneration.map((specificTopic, i) =>
        invocaFunzione('generate-content', {
          body: {
            topic: specificTopic,
            temaRichiesto: formData.description,
            postType: formData.postType,
            numSlides: formData.numSlides,
            brandId: activeBrandId,
            formato: ideas[i]?.formato,
            angolo: ideas[i]?.focus,
            confermato,
            // La posizione fra i post chiesti insieme: il server dà a ognuno
            // una foto di copertina diversa (revisione v5).
            variante: i,
            // Revisione v5: il post lo salva il server appena è scritto, così
            // compare in Archivio e nei contenuti salvati anche se la pagina
            // si chiude prima (o se arriva dai Trend).
            archivia: { audience: formData.audience, platform: formData.platform, tone: formData.tone, length: formData.length },
          }
        }, { gruppo: gruppoPost, nome: 'Post', tempoMassimoMs: TESTO_MAX_MS, messaggioTempo: TROPPO_LENTO })
      );

      const settled = await Promise.allSettled(promises);
      const successful: any[] = [];
      const errors: string[] = [];
      settled.forEach((res, i) => {
        if (res.status === 'fulfilled') {
          const { data, error } = res.value;
          if (data?.error) errors.push(`Post ${i + 1}: ${messaggioErrore(data.error)}`);
          else if (error && !data) errors.push(`Post ${i + 1}: ${messaggioErrore(error)}`);
          else successful.push(data);
        } else {
          errors.push(`Post ${i + 1}: ${messaggioErrore(res.reason)}`);
        }
      });

      if (successful.length === 0) {
        throw new Error(errors.length === 1 ? errors[0].replace(/^Post 1: /, '') : errors.join(' | ') || 'Nessun post scritto: riprova tra poco.');
      }

      const first = successful[0];
      const personalizedContent = first?.content || first?.caption_instagram || '';

      loadingState.updateProgress(80, 'Salvo i testi; le slide le prepara il server');

      setGeneratedContent(personalizedContent);
      setLastRawResponse(first);
      setLastRawResponses(successful);
      generateCarouselSlides();

      cacheContent(cacheKey, personalizedContent, [], formData);

      // Ogni variante finisce nei contenuti salvati: senza template le slide
      // non si producono e prima i testi si perdevano ricaricando la pagina.
      // Quelle che il server ha già salvato (contentId) non si salvano due volte.
      const salvataggi = await Promise.all(successful.filter((raw) => !raw?.contentId).map((raw) => {
        const carosello = caroselloDaRisposta(raw, formData.description);
        return contentService.saveContent({
          brandId: activeBrandId,
          title: carosello.titolo_carosello,
          contentText: testoCarosello(carosello),
          topic: formData.description,
          audience: formData.audience,
          platform: formData.platform,
          postType: formData.postType,
          tone: formData.tone,
          length: formData.length,
          images: [],
        });
      }));
      if (salvataggi.some((r) => r.error)) {
        toast({ title: "Testi non salvati", description: "Li vedi qui sotto: copiali prima di ricaricare la pagina.", variant: "destructive" });
      }
      onSaved?.();

      loadingState.finishLoading(true, successful.length > 1
        ? `${successful.length} post scritti`
        : 'Post scritto'
      );

      toast({
        title: successful.length > 1 ? `${successful.length} post scritti` : "Post scritto",
        description: successful.length < numVariations
          ? `${successful.length} su ${numVariations}: ${errors.join(' | ')}`
          : "Le slide si preparano sul server: puoi anche chiudere la pagina e ritrovarle in «Caroselli prodotti»."
      });

    } catch (error: any) {
      console.error('Errore durante la generazione:', error);
      loadingState.finishLoading(false, 'Il post non è uscito');

      toast({
        title: "Il post non è uscito",
        description: messaggioErrore(error, 'Il post non è uscito. Riprova tra poco.'),
        variant: "destructive"
      });
    } finally {
      turno.current.lascia();
    }
  // CRITICAL: activeBrandId MUST be in deps. Without it the callback caches
  // the brandId from the moment it was first created → switching brand in the
  // sidebar didn't update the generation context → leaked posts across brands.
  }, [formData, activeBrandId, toast, loadingState, getCachedContent, cacheContent, generateCarouselSlides, onSaved]);

  const saveContent = async (carouselSlides: any[]) => {
    if (!generatedContent) return;

    try {
      loadingState.startLoading('Salvo il contenuto');
      
      const { error } = await contentService.saveContent({
        brandId: activeBrandId,
        title: formData.description,
        contentText: generatedContent,
        topic: formData.description,
        audience: formData.audience,
        platform: formData.platform,
        postType: formData.postType,
        tone: formData.tone,
        length: formData.length,
        images: carouselSlides.map(slide => slide.userImageUrl || slide.imageUrl || '')
      });

      if (error) {
        throw error;
      }

      loadingState.finishLoading(true, 'Contenuto salvato');
      
      toast({
        title: "Contenuto salvato",
        description: "Il post è stato aggiunto ai tuoi contenuti salvati"
      });
    } catch (error) {
      console.error('Errore durante il salvataggio:', error);
      loadingState.finishLoading(false, 'Contenuto non salvato');
      toast({
        title: "Contenuto non salvato",
        description: messaggioErrore(error, 'Non sono riuscito a salvarlo. Copia il testo e riprova tra poco.'),
        variant: "destructive"
      });
    }
  };

  return {
    generatedContent,
    setGeneratedContent,
    lastRawResponse,
    lastRawResponses,
    generateContent,
    saveContent
  };
};
