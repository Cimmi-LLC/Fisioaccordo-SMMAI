
import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useGlobalLoading } from "@/contexts/GlobalLoadingContext";
import { useToast } from "@/hooks/use-toast";
import IdeaGenerator from "./IdeaGenerator";
import ContentForm from "./ContentForm";
import Nb2CarouselPreview from "./carousel/Nb2CarouselPreview";
import ProducedCarouselsList from "./carousel/ProducedCarouselsList";
import CarouselCopyView from "./carousel/CarouselCopyView";
import DaRivedere from "./DaRivedere";
import { avvisiFuoriSemaforo, caroselloDaRisposta, copiaConParti, kitPerPertinenza, partiDellaCopia, riportaModifica } from "@/lib/carouselText";
import { conMinacce } from "@/lib/brand/postCaroselli";
import { SemaforoPannello } from "./semaforo/Semaforo";
import { brandSanitario, semaforoDelBrand } from "@/lib/semaforoBrand";
import { richiestaRiscritta, temaDaConfermare, type ContenutoPrecedente, type TemaDaConfermare } from "@/lib/brand/semaforo";
import { costoStimato, fraseCostoPost, immaginiAPagamento } from "@/lib/costiImmagini";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { testiTemplate } from "@/lib/templateStato";
import type { CarouselData } from "@/types/carousel";
import EnhancedProgress from "./ui/enhanced-progress";
import { useContentGeneration } from "@/hooks/useContentGeneration";
import { useNb2Carousel } from "@/hooks/useNb2Carousel";
import { useActiveBrand } from "@/hooks/useActiveBrand";
import { resolveProfession } from "@/lib/brand/profession";
import { templateVecchio } from "@/lib/brand/layouts";
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Coins, Lightbulb, Sparkles } from 'lucide-react';

interface MainContentProps {
  user: any;
  showCopyImprover: boolean;
  onCopyImproved: (improvedCopy: string) => void;
  onOpenSocialModal?: () => void;
  /** Chiamata dopo che i testi generati sono stati salvati. */
  onContentSaved?: () => void;
}

export type { MainContentProps };

// Revisione v4: il riquadro del template arriva dopo il brand e spostava giù
// la pagina. Si ricorda se l'ultima volta c'era, così il posto si tiene
// solo quando serve (un ricordo per browser: se manca, si tiene il posto).
const CHIAVE_BANNER = 'smm:post-banner-template';
function bannerVistoPrima(): boolean {
  try { return window.localStorage.getItem(CHIAVE_BANNER) !== '0'; } catch { return true; }
}
function ricordaBanner(c: boolean) {
  try { window.localStorage.setItem(CHIAVE_BANNER, c ? '1' : '0'); } catch { /* niente memoria: si tiene il posto */ }
}

const MainContent: React.FC<MainContentProps> = React.memo(({ user, onContentSaved }) => {
  const loadingState = useGlobalLoading();
  const { toast } = useToast();

  const [ideaInput, setIdeaInput] = useState('');
  const [formData, setFormData] = useState({
    description: '',
    audience: '',
    length: 'medio',
    tone: 'professionale',
    platform: 'instagram',
    postType: 'carosello',
    numSlides: '5',
    numImages: '1',
    numVariations: '1',
    visualTemplate: 'default',
    canvaTemplate: null as any,
    selectedPlatforms: ['instagram'] as string[],
    scheduleDate: '',
  });

  const [ideaOpen, setIdeaOpen] = useState(false);
  const [carouselDataList, setCarouselDataList] = useState<CarouselData[]>([]);
  // Riga produced_carousels già lanciata dal server per ogni variante (null:
  // non partita, la produce la pagina come prima).
  const [carouselIds, setCarouselIds] = useState<(string | null)[]>([]);
  // Cambia quando nasce un carosello nuovo: la lista «Caroselli prodotti» si ricarica.
  const [listaAggiornata, setListaAggiornata] = useState(0);
  const [activeVariant, setActiveVariant] = useState(0);
  // Gli ultimi contenuti del brand per variante (dal server), per «Già detto».
  const [ultimiList, setUltimiList] = useState<ContenutoPrecedente[][]>([]);
  // La richiesta da cui sono nati i post a vista (null per un carosello riaperto).
  const [richiestaUsata, setRichiestaUsata] = useState<string | null>(null);
  // Tema che chiede conferma prima di generare (revisione v5: pertinenza).
  const [daConfermare, setDaConfermare] = useState<TemaDaConfermare | null>(null);

  const noopFn = useCallback(() => {}, []);
  const { generatedContent, setGeneratedContent, lastRawResponses, generateContent } = useContentGeneration(user, formData, noopFn, onContentSaved);

  // ── Template Genesis: gating + produzione NB2 ──
  const navigate = useNavigate();
  const { activeBrand, loading: brandLoading } = useActiveBrand();
  const brandRecord = activeBrand as (typeof activeBrand & { genesis_status?: string; genome?: unknown }) | null;
  // Professione del brand attivo: idee rapide e placeholder nel suo linguaggio.
  const brandProfession = resolveProfession(activeBrand);
  const genesisLocked = brandRecord?.genesis_status === 'locked';
  // Template approvato del tipo vecchio (disegnato dal modello): non comanda
  // più le slide, e la pagina lo dice.
  const tplVecchio = templateVecchio(brandRecord?.genesis_status, brandRecord?.genome);
  const nb2 = useNb2Carousel(brandRecord?.id ?? null, brandRecord?.genome ?? null);
  const producedFingerprint = useRef('');

  /** Avvio manuale della produzione (fallback se l'automatico non e partito). */
  const produceNow = useCallback(() => {
    const carousel = carouselDataList[activeVariant];
    if (!carousel || !brandRecord?.id) return;
    producedFingerprint.current = activeVariant + '|' + carousel.titolo_carosello + '|' + carousel.slides.length;
    void nb2.produce(carousel).then((id) => { if (id) setListaAggiornata((n) => n + 1); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carouselDataList, activeVariant, brandRecord?.id]);

  /** Riapre un carosello prodotto in precedenza (senza rigenerare nulla). */
  const handleReopen = useCallback(async (rowId: string) => {
    const copy = await nb2.reopen(rowId);
    if (copy) {
      // Fingerprint impostato PRIMA di settare la lista: il riaprire non
      // deve mai far ripartire una produzione (costerebbe di nuovo).
      producedFingerprint.current = '0|' + copy.titolo_carosello + '|' + copy.slides.length;
      setCarouselIds([rowId]);
      setUltimiList([]);
      setRichiestaUsata(null);
      setCarouselDataList([copy]);
      setActiveVariant(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nb2.reopen]);

  // Prima di generare: il tema c'entra col mestiere? (revisione v5: «La
  // dieta giusta per dimagrire dopo le feste» e «La ricetta della carbonara
  // perfetta» passavano senza domanda). Se sì si genera subito, se no si
  // chiede conferma; confermando, il server resta sul campo dello studio.
  const kitTesto = kitPerPertinenza(activeBrand);
  const chiediGenera = useCallback(() => {
    const desc = formData.description.trim();
    if (!desc) { void generateContent(); return; }
    const t = temaDaConfermare(desc, kitTesto);
    if (t) { setDaConfermare(t); return; }
    setRichiestaUsata(desc);
    void generateContent();
  }, [formData.description, kitTesto, generateContent]);
  const generaConfermato = useCallback(() => {
    setDaConfermare(null);
    setRichiestaUsata(formData.description.trim());
    void generateContent({ confermato: true });
  }, [formData.description, generateContent]);

  // Deep-link from Trend page (?topic=…&type=carosello&auto=1):
  //   1) prefill description
  //   2) set postType if provided
  //   3) flag for auto-trigger; the actual generate fires in the next effect
  //      after formData has been committed (otherwise generateContent would
  //      see the stale closure description and send an empty topic).
  const [searchParams, setSearchParams] = useSearchParams();
  const consumedParamsRef = useRef(false);
  const [pendingAuto, setPendingAuto] = useState(false);
  useEffect(() => {
    if (consumedParamsRef.current) return;
    const incoming = (searchParams.get('topic') || '').trim();
    const type = (searchParams.get('type') || '').trim();
    const auto = searchParams.get('auto') === '1';
    if (!incoming && !type) return;
    consumedParamsRef.current = true;
    setFormData(prev => ({
      ...prev,
      description: incoming || prev.description,
      postType: type || prev.postType,
    }));
    setSearchParams({}, { replace: true });
    if (auto && incoming) setPendingAuto(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fires generate AFTER setFormData has been committed (formData.description
  // matches the value we set above). One-shot.
  useEffect(() => {
    if (!pendingAuto) return;
    if (!formData.description) return;
    // Il brand serve per il controllo di pertinenza: si aspetta che arrivi.
    if (brandLoading) return;
    setPendingAuto(false);
    chiediGenera();
  }, [pendingAuto, formData.description, brandLoading, chiediGenera]);

  // Build CarouselData[] from raw AI responses
  React.useEffect(() => {
    if (!lastRawResponses || lastRawResponses.length === 0) {
      setCarouselDataList([]);
      setCarouselIds([]);
      setUltimiList([]);
      return;
    }
    const valide = lastRawResponses.filter((r) => r && r.slides);
    const list: CarouselData[] = valide.map((raw) => {
      const c = caroselloDaRisposta(raw, formData.description);
      return { ...c, caption_instagram: c.caption_instagram || generatedContent };
    });
    const ids = valide.map((raw) => (typeof raw.carouselId === 'string' ? raw.carouselId : null));
    setCarouselIds(ids);
    setUltimiList(valide.map((raw) => (Array.isArray(raw.ultimi) ? raw.ultimi : [])));
    setCarouselDataList(list);
    setActiveVariant(0);
    if (ids.some(Boolean)) setListaAggiornata((n) => n + 1);
  }, [lastRawResponses]);

  // Produzione delle slide: quando arriva un carosello (o si cambia
  // variante), genera le slide reali. Dal 01/12/2026 di solito le ha già
  // lanciate il server (carouselIds): la pagina le segue e basta, così
  // chiuderla non le ferma più. Parte anche senza template approvato:
  // il server usa il layout di base nei colori del brand (prima si fermava
  // qui e chi non aveva logo né template non vedeva mai un'immagine).
  // Fingerprint per non riprodurre lo stesso contenuto a ogni re-render.
  useEffect(() => {
    const carousel = carouselDataList[activeVariant];
    if (!carousel) return;
    if (!brandRecord?.id) {
      // Non deve mai fallire in silenzio: il fallback visibile in colonna
      // preview offre l'avvio manuale, qui lasciamo traccia per il debug.
      console.warn('Produzione slide non avviata: nessun brand attivo', { brandLoading });
      return;
    }
    const fingerprint = activeVariant + '|' + carousel.titolo_carosello + '|' + carousel.slides.length;
    if (producedFingerprint.current === fingerprint) return;
    producedFingerprint.current = fingerprint;
    const giaLanciato = carouselIds[activeVariant];
    if (giaLanciato) {
      void nb2.segui(giaLanciato);
      return;
    }
    void nb2.produce(carousel).then((id) => { if (id) setListaAggiornata((n) => n + 1); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carouselDataList, activeVariant, brandRecord?.id]);

  // Slide rimaste a metà (produzione fermata, pagina chiusa): un tasto le rifà.
  const mancanoSlide = !!nb2.carouselId && !nb2.producing && nb2.slides.some((s) => !s.path);

  // La caption cambiata a mano resta anche cambiando variante.
  const cambiaCaption = useCallback((t: string) => {
    setCarouselDataList((l) => l.map((c, i) => (i === activeVariant ? { ...c, caption_instagram: t, hashtag_suggeriti: [] } : c)));
  }, [activeVariant]);

  const handleInputChange = useCallback((field: string, value: string | string[]) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  }, []);

  const handleIdeaGenerated = useCallback((idea: string) => {
    setFormData(prev => ({ ...prev, description: idea }));
    setIdeaOpen(false);
  }, []);

  // Senza template approvato la pagina resta aperta e le slide escono nello
  // stile di base: il riquadro propone il template su misura come un di più.
  // Prima era un blocco a tutta pagina e chi saltava l'onboarding restava fuori.
  const goToGenesis = () => brandRecord && navigate(`/onboarding/template?brand=${brandRecord.id}`);
  const testiTpl = testiTemplate(brandRecord?.genesis_status, { templateVecchio: tplVecchio });
  const conBanner = !!brandRecord && (!genesisLocked || tplVecchio);
  const [postoBanner] = useState(bannerVistoPrima);
  useEffect(() => { if (brandRecord) ricordaBanner(conBanner); }, [brandRecord, conBanner]);
  const caricandoBrand = !brandRecord && brandLoading;

  const attivo = carouselDataList[activeVariant];
  const avvisoRichiesta = attivo && richiestaUsata ? richiestaRiscritta(richiestaUsata, brandSanitario(activeBrand)) : null;
  // Il semaforo dei testi senza slide lavora sulle parti del carosello
  // (titolo, campi delle slide, caption): una correzione con un clic torna
  // nel campo giusto, come nell'anteprima delle slide (revisione dei
  // revisori, 03/12/2026). Le minacce per far prenotare sono una regola del
  // modulo Post (postCaroselli), non del nucleo.
  const partiAttivo = useMemo(() => (attivo ? partiDellaCopia(attivo) : []), [attivo]);
  const testoAttivo = useMemo(() => partiAttivo.map((p) => p.testo).join('\n\n'), [partiAttivo]);
  const righeTesto = useCallback(
    () => conMinacce(semaforoDelBrand(testoAttivo, activeBrand, {
      ...(richiestaUsata ? { richiesta: richiestaUsata } : { senzaRichiesta: true }),
      ultimi: ultimiList[activeVariant]?.length ? ultimiList[activeVariant] : undefined,
      nuovo: attivo ? { titolo: attivo.titolo_carosello, gancio: attivo.slides[0]?.hook || attivo.slides[0]?.titolo || null, cta: attivo.cta_finale || null } : undefined,
    }), testoAttivo, brandSanitario(activeBrand)),
    [attivo, testoAttivo, activeBrand, richiestaUsata, ultimiList, activeVariant],
  );
  const correggiTesto = useCallback((nuovo: string) => {
    if (!attivo) return;
    const nuove = riportaModifica(partiAttivo.map((p) => p.testo), nuovo);
    if (!nuove) {
      toast({ title: 'Correggila a mano', description: 'La frase è divisa fra due parti del carosello: cambiala nel testo della slide o nella caption.' });
      return;
    }
    const corretto = copiaConParti(attivo, partiAttivo, nuove);
    // Una correzione non deve far ripartire la produzione delle slide (si
    // pagherebbe di nuovo): l'impronta segue il titolo nuovo.
    const prima = activeVariant + '|' + attivo.titolo_carosello + '|' + attivo.slides.length;
    if (producedFingerprint.current === prima) {
      producedFingerprint.current = activeVariant + '|' + corretto.titolo_carosello + '|' + corretto.slides.length;
    }
    setCarouselDataList((l) => l.map((c, i) => (i === activeVariant ? corretto : c)));
  }, [attivo, partiAttivo, activeVariant, toast]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8" style={{ paddingTop: '44px' }}>

      {/* Hero */}
      <div className="text-center mb-8">
        <h1
          className="text-[32px] leading-tight"
          style={{ fontWeight: 900, color: 'var(--ink)', letterSpacing: '-1.5px', lineHeight: '1.1' }}
        >
          Crea i <span style={{ color: 'var(--rosa)' }}>contenuti</span> del tuo studio
        </h1>
      </div>

      {/* Mentre il brand si carica il posto del riquadro resta tenuto: prima
          compariva dopo e spostava giù tutta la pagina. */}
      {caricandoBrand && postoBanner && (
        <div className="panel-card mb-6 rounded-xl animate-pulse" style={{ minHeight: 92, backgroundColor: 'var(--surface)' }} aria-hidden="true" data-testid="posto-banner" />
      )}
      {conBanner && (
        <Card className="panel-card mb-6">
          <CardContent style={{ padding: 20 }}>
            <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
              <Sparkles className="h-8 w-8 shrink-0" style={{ color: 'var(--rosa)' }} />
              <div className="flex-1">
                <p className="text-[14px] font-black" style={{ color: 'var(--ink)' }}>
                  {testiTpl.titolo}
                </p>
                <p className="text-[12px]" style={{ color: 'var(--ink3)' }}>
                  {testiTpl.testo}
                </p>
              </div>
              {testiTpl.bottone && (
                <button
                  onClick={goToGenesis}
                  className="text-white text-[12px] font-black uppercase px-6 py-3 rounded-xl shrink-0"
                  style={{ backgroundColor: 'var(--rosa)', border: 'none', cursor: 'pointer', letterSpacing: '0.5px' }}
                >
                  {testiTpl.bottone}
                </button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Loading progress */}
      {loadingState.isLoading && (
        <div className="mb-6">
          <Card>
            <CardContent className="p-6">
              <EnhancedProgress value={loadingState.progress} status={loadingState.status} message={loadingState.message} size="md" />
            </CardContent>
          </Card>
        </div>
      )}

      {/* Idea Generator */}
      <Collapsible open={ideaOpen} onOpenChange={setIdeaOpen} className="mb-5">
        <CollapsibleTrigger asChild>
          <button
            className="flex items-center gap-2 text-[11px] font-black uppercase transition-colors"
            style={{ color: ideaOpen ? 'var(--rosa)' : 'var(--ink3)', letterSpacing: '0.5px' }}
          >
            <Lightbulb className="h-3.5 w-3.5" />
            Ispirazione rapida
            <ChevronDown className="h-3 w-3 transition-transform duration-200" style={{ transform: ideaOpen ? 'rotate(180deg)' : 'rotate(0deg)' }} />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-3">
          <IdeaGenerator
            ideaInput={ideaInput}
            setIdeaInput={setIdeaInput}
            onIdeaGenerated={handleIdeaGenerated}
            ideas={brandProfession.profile.temiEsempio}
            placeholder={`Inserisci un argomento (es. ${brandProfession.profile.temiEsempio.slice(0, 2).map(t => t.toLowerCase()).join(', ')})`}
          />
        </CollapsibleContent>
      </Collapsible>

      {/* Main grid: Form + Preview. min-w-0 sulle colonne: senza, un contenuto
          largo (slide, barre) sfonda la griglia e la pagina scorre in
          orizzontale da telefono (revisione 03/11). */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="space-y-4 min-w-0">
          {/* Revisione v5: l'argomento resta a vista mentre il post si scrive
              (prima il modulo spariva sotto il caricamento, anche dai Trend). */}
          <ContentForm
            formData={formData}
            onInputChange={handleInputChange}
            isGenerating={loadingState.isLoading}
            onGenerate={chiediGenera}
            basePhoto={null}
            onPhotoUpload={() => {}}
            onPhotoRemove={() => {}}
          />
          {/* I campi del metodo ci sono dal 03/11 ma stanno in una scheda che
              pochi aprono: finché sono vuoti, la pagina lo ricorda. */}
          {brandRecord && !((brandRecord as { frasi_pazienti?: string[] | null }).frasi_pazienti?.length) && (
            <p className="text-[12px] mt-3" style={{ color: 'var(--ink3)' }}>
              Oggi il copy parte da quello che c'è scritto sul tuo sito. Per farlo parlare come i tuoi pazienti, scrivi 3 frasi che ti dicono loro:{' '}
              <button
                type="button"
                onClick={() => navigate('/brand?tab=preferenze')}
                style={{ background: 'none', border: 'none', padding: 0, color: 'var(--viola)', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
              >
                Brand Kit, scheda Preferenze
              </button>.
            </p>
          )}
        </div>
        <div className="min-w-0">
          {carouselDataList.length > 1 && (
            <div className="flex gap-1.5 mb-3 overflow-x-auto pb-1">
              {carouselDataList.map((_, i) => {
                const isActive = i === activeVariant;
                return (
                  <button
                    key={i}
                    onClick={() => setActiveVariant(i)}
                    className="flex-shrink-0 text-[11px] font-bold px-3 py-2 rounded-lg transition-all"
                    style={{
                      backgroundColor: isActive ? 'var(--rosa)' : 'var(--surface)',
                      color: isActive ? '#fff' : 'var(--ink3)',
                      border: isActive ? 'none' : '1px solid var(--line)',
                      cursor: 'pointer',
                      letterSpacing: '0.5px',
                    }}
                  >
                    Variante {i + 1}
                  </button>
                );
              })}
            </div>
          )}
          {/* Richiesta riscritta (revisione v5): si dice cosa è stato tolto. */}
          {avvisoRichiesta && (
            <p className="mb-4 rounded-xl p-3 text-[12px]" style={{ backgroundColor: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.45)', color: 'var(--ink)' }} data-testid="richiesta-riscritta">
              {avvisoRichiesta}
            </p>
          )}
          {/* Le note del server che il semaforo non ricalcola già. */}
          <DaRivedere voci={avvisiFuoriSemaforo(attivo?.da_rivedere)} corrette={attivo?.correzioni} className="mb-4" />
          {attivo && (nb2.slides.length > 0 || nb2.producing) && (
            <Nb2CarouselPreview
              key={`${activeVariant}|${carouselIds[activeVariant] || ''}|${attivo.titolo_carosello}`}
              carousel={attivo}
              format={nb2.format}
              slides={nb2.slides}
              producing={nb2.producing}
              regenerating={nb2.regenerating}
              onRegenerate={(index, override) => nb2.regenerateSlide(index, override)}
              tema={richiestaUsata ?? undefined}
              ultimi={ultimiList[activeVariant]}
              onCambiaCaption={cambiaCaption}
            />
          )}
          {carouselDataList[activeVariant] && mancanoSlide && (
            <div className="mt-3 flex flex-col sm:flex-row items-center gap-3 p-3 rounded-xl" style={{ border: '1px solid var(--line)', backgroundColor: 'var(--surface)' }}>
              <p className="text-[12px] flex-1" style={{ color: 'var(--ink3)' }}>
                Alcune slide non sono arrivate. Le rifà il server, solo quelle che mancano.
              </p>
              <button
                type="button"
                onClick={() => { void nb2.riprendi(); }}
                className="text-white text-[12px] font-black uppercase px-5 py-2.5 rounded-xl shrink-0"
                style={{ backgroundColor: 'var(--rosa)', border: 'none', cursor: 'pointer', letterSpacing: '0.5px' }}
              >
                Crea le slide che mancano
              </button>
            </div>
          )}
          {/* Fallback: copy pronto ma slide non prodotte (produzione fallita
              o saltata). Mai lasciare la colonna vuota senza spiegazione. */}
          {carouselDataList[activeVariant] && nb2.slides.length === 0 && !nb2.producing && (
            <Card className="panel-card">
              <CardContent style={{ padding: 24 }}>
                <div className="text-center space-y-3">
                  <p className="text-[14px] font-bold" style={{ color: 'var(--ink)' }}>
                    "{carouselDataList[activeVariant].titolo_carosello}"
                  </p>
                  {/* I testi si vedono sempre: prima senza template restava
                      solo il titolo e il copy scritto dall'AI non compariva. */}
                  <CarouselCopyView carousel={carouselDataList[activeVariant]} righeSemaforo={righeTesto} />
                  <SemaforoPannello righe={righeTesto()} testo={testoAttivo} onCambiaTesto={correggiTesto} brandId={brandRecord?.id ?? null} compatto />
                  <p className="text-[12px] pt-2" style={{ color: 'var(--ink3)' }}>
                    I testi sono pronti e salvati nei tuoi contenuti; le slide grafiche non sono ancora state prodotte.
                  </p>
                  {brandRecord?.id ? (
                    <>
                      {/* Anche senza template: le slide escono nello stile di base. */}
                      <button
                        onClick={produceNow}
                        className="text-white text-[12px] font-black uppercase px-6 py-3 rounded-xl"
                        style={{ backgroundColor: 'var(--rosa)', border: 'none', cursor: 'pointer', letterSpacing: '0.5px' }}
                      >
                        Crea le slide
                      </button>
                      <p className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--ink3)' }}>
                        <Coins className="h-3 w-3 flex-shrink-0" aria-hidden="true" />
                        {fraseCostoPost(costoStimato(
                          (brandRecord as { image_model?: string } | null)?.image_model,
                          immaginiAPagamento(brandRecord, carouselDataList[activeVariant].slides.length),
                        ))}
                      </p>
                      {(!genesisLocked || tplVecchio) && (
                        <p className="text-[12px]" style={{ color: 'var(--ink3)' }}>
                          {testiTpl.sottoCarosello}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-[12px]" style={{ color: '#b45309' }}>
                      {brandLoading
                        ? 'Sto caricando il brand attivo, un attimo…'
                        : 'Nessun brand attivo trovato: ricarica la pagina o seleziona un brand.'}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
          {!carouselDataList[activeVariant] && (
            <Card className="panel-card">
              <CardContent style={{ padding: 24 }}>
                <div className="py-12 text-center">
                  <p className="text-[12px]" style={{ color: 'var(--ink3)' }}>
                    Scrivi un argomento e clicca "Genera Contenuto"
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <AlertDialog open={!!daConfermare} onOpenChange={(o) => { if (!o) setDaConfermare(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{daConfermare?.motivo === 'altra_professione' ? "Tema di un'altra professione" : 'Tema lontano dal tuo lavoro'}</AlertDialogTitle>
            <AlertDialogDescription>{daConfermare?.messaggio}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cambio argomento</AlertDialogCancel>
            <AlertDialogAction onClick={generaConfermato}>Genera lo stesso</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Caroselli gia prodotti: persistono e si riaprono senza rigenerare */}
      <ProducedCarouselsList
        brandId={brandRecord?.id ?? null}
        activeId={nb2.carouselId}
        onOpen={handleReopen}
        aggiorna={listaAggiornata}
      />
    </div>
  );
});

MainContent.displayName = 'MainContent';
export default MainContent;
