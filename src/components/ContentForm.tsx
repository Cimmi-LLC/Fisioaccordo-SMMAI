
import React, { useId, useState } from 'react';
import { stimaTempi } from "@/lib/brand/postCaroselli";
import { invioAvviaGenerazione, numSlideCarosello } from "@/lib/carouselText";
import { costoStimato, fraseCostoPost, immaginiAPagamento, immaginiDeiPost } from "@/lib/costiImmagini";
import { useActiveBrand } from "@/hooks/useActiveBrand";
import { useSaldoCrediti } from "@/hooks/useSaldoCrediti";
import { avvisoSaldo, fraseSaldoDopoCosto } from "@/lib/crediti";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Sparkles, ChevronDown, ChevronUp, Coins } from "lucide-react";

interface FormData {
  description: string;
  audience: string;
  length: string;
  tone: string;
  platform: string;
  postType: string;
  numSlides: string;
  numImages: string;
  numVariations: string;
  visualTemplate: string;
  canvaTemplate?: any;
  selectedPlatforms?: string[];
  scheduleDate?: string;
}

interface ContentFormProps {
  formData: FormData;
  onInputChange: (field: string, value: string | string[]) => void;
  isGenerating: boolean;
  onGenerate: () => void;
  basePhoto: string | null;
  onPhotoUpload: (photo: string) => void;
  onPhotoRemove: () => void;
  onPublish?: (platforms: string[]) => void;
  /** Revisione 16 (note v9): l'esempio nel campo segue la professione del Kit. */
  segnapostoTema?: string;
}

const FieldLabel: React.FC<{ children: React.ReactNode; id?: string }> = ({ children, id }) => (
  <div className="label-field mb-1.5" id={id}>{children}</div>
);

const ContentForm: React.FC<ContentFormProps> = ({
  formData,
  onInputChange,
  isGenerating,
  onGenerate,
  segnapostoTema,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const uid = useId();
  const idDescrizione = `${uid}-descrizione`;
  const idQuanti = `${uid}-quanti`;
  const idTipo = `${uid}-tipo`;
  const idSlide = `${uid}-slide`;
  // Tempi calcolati su quanti post e quante slide (prima «~10s a post» e
  // «30-90 secondi», qualunque fosse la scelta).
  const nPost = parseInt(formData.numVariations || '1', 10) || 1;
  const nSlide = formData.postType === 'carosello' ? parseInt(formData.numSlides || '5', 10) || 5 : 1;
  const tempi = stimaTempi(nPost, nSlide);
  // Revisione v4: il costo in crediti prima di generare (un'immagine per
  // slide). Revisione v7: accanto al costo il saldo del mese, e un avviso se
  // il costo lo supera (non blocca). Senza il registro dei crediti nel
  // database la riga dice, come prima, che il saldo non è disponibile.
  const { activeBrand } = useActiveBrand();
  const saldo = useSaldoCrediti();
  // Si contano solo le immagini generate: le slide disegnate dal server sono gratis.
  const brandCosto = activeBrand as { image_model?: string; genome?: unknown } | null;
  const immagini = immaginiAPagamento(brandCosto, immaginiDeiPost(nPost, nSlide));
  const costo = costoStimato(brandCosto?.image_model, immagini);
  const fraseCosto = fraseCostoPost(costo, fraseSaldoDopoCosto(saldo));
  const avviso = avvisoSaldo(costo.crediti, saldo);

  // Invio mentre il post si scrive non avvia un secondo giro (revisione dei
  // revisori, 03/12/2026); lo blocca anche useContentGeneration.
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (invioAvviaGenerazione(e, formData.description, isGenerating)) {
      e.preventDefault();
      onGenerate();
    }
  };

  return (
    <Card className="panel-card">
      <CardContent style={{ padding: '24px' }}>
        <div className="space-y-4">
          {/* Main input */}
          <div data-tour="post-input">
            <label htmlFor={idDescrizione} className="block text-[13px] font-bold mb-2" style={{ color: 'var(--ink)' }}>
              Di cosa vuoi parlare?
            </label>
            <textarea
              id={idDescrizione}
              value={formData.description}
              onChange={(e) => onInputChange('description', e.target.value)}
              onKeyDown={handleKeyDown}
              // Revisione v5: l'argomento resta visibile mentre il post si
              // scrive (prima spariva sotto il caricamento), ma non si cambia.
              readOnly={isGenerating}
              aria-busy={isGenerating}
              placeholder={segnapostoTema || "es. mal di schiena da scrivania, esercizi per la cervicale, come prevenire gli infortuni sportivi..."}
              rows={3}
              style={{
                width: '100%', backgroundColor: 'var(--bg)', border: '1px solid var(--line)',
                borderRadius: '12px', color: 'var(--ink)', fontSize: '14px', fontWeight: 500,
                padding: '14px 16px', outline: 'none', fontFamily: 'Montserrat, sans-serif',
                resize: 'vertical', transition: 'border-color 0.15s',
              }}
              onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--rosa)'; }}
              onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--line)'; }}
            />
            <p className="text-[11px] mt-1.5" style={{ color: 'var(--ink3)' }}>
              Tono, target e servizi vengono presi automaticamente dal tuo Brand Kit.
            </p>
          </div>

          {/* Variations selector */}
          <div data-tour="post-quantity">
            <div id={idQuanti} className="block text-[12px] font-bold mb-2" style={{ color: 'var(--ink)' }}>
              Quanti post diversi generare?
            </div>
            <div className="grid grid-cols-4 gap-2" role="group" aria-labelledby={idQuanti}>
              {(['1', '2', '3', '4'] as const).map((n) => {
                const isActive = (formData.numVariations || '1') === n;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onInputChange('numVariations', n)}
                    aria-label={n === '1' ? 'Un post' : `${n} post diversi`}
                    aria-pressed={isActive}
                    className="text-[14px] font-black py-2.5 rounded-lg transition-all"
                    style={{
                      backgroundColor: isActive ? 'var(--rosa)' : 'var(--bg)',
                      color: isActive ? '#fff' : 'var(--ink3)',
                      border: isActive ? 'none' : '1px solid var(--line)',
                      cursor: 'pointer',
                    }}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] mt-1.5" style={{ color: 'var(--ink3)' }}>
              Da 2 in su l'AI trova angoli diversi sullo stesso argomento (es. esercizi, segnali, miti, errori).
            </p>
          </div>

          {/* Generate button */}
          <button
            data-tour="post-generate"
            type="button"
            onClick={onGenerate}
            disabled={isGenerating || !formData.description.trim()}
            className="w-full text-white text-[13px] font-black uppercase py-4 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            style={{
              backgroundColor: 'var(--rosa)', borderRadius: '12px', letterSpacing: '0.6px',
              border: 'none', cursor: isGenerating || !formData.description.trim() ? 'not-allowed' : 'pointer',
            }}
          >
            {isGenerating ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Generazione in corso...</>
            ) : (
              <>Genera {parseInt(formData.numVariations || '1') > 1 ? `${formData.numVariations} Post Diversi` : 'Contenuto'}</>
            )}
          </button>
          <p className="text-[11px] -mt-2 text-center" style={{ color: 'var(--ink3)' }}>
            {tempi.frase}
          </p>
          <p className="text-[11px] -mt-2 text-center" style={{ color: 'var(--ink3)' }} data-testid="costo-post">
            <span className="inline-flex items-center gap-1">
              <Coins className="h-3 w-3 flex-shrink-0" aria-hidden="true" />
              {fraseCosto}
            </span>
          </p>
          {avviso && (
            <p
              role="status"
              data-testid="avviso-saldo"
              className="text-[12px] font-semibold rounded-[10px]"
              style={{ color: '#92400e', background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.55)', padding: '10px 14px', lineHeight: 1.45 }}
            >
              {avviso}
            </p>
          )}

          {/* Advanced options toggle */}
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            aria-expanded={showAdvanced}
            className="w-full flex items-center justify-center gap-1.5 text-[11px] font-semibold py-1"
            style={{ color: 'var(--ink3)', background: 'transparent', border: 'none', cursor: 'pointer' }}
          >
            {showAdvanced ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            Personalizza (n. slide, tipo post)
          </button>

          {/* Advanced options — only slides and post type */}
          {showAdvanced && (
            <div className="grid grid-cols-2 gap-3 p-4 rounded-xl" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)' }}>
              <div>
                <FieldLabel id={idTipo}>Tipo</FieldLabel>
                <Select value={formData.postType} onValueChange={(v) => {
                  onInputChange('postType', v);
                  if (v === 'post-singolo' || v === 'reel') onInputChange('numSlides', '1');
                  // Tornando al carosello il menu Slide restava su «1», che non c'è fra le scelte.
                  else if (v === 'carosello') onInputChange('numSlides', numSlideCarosello(formData.numSlides));
                }}>
                  <SelectTrigger aria-labelledby={idTipo} className="h-9 text-xs font-medium" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '9px', color: 'var(--ink)' }}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="carosello">Carosello</SelectItem>
                    <SelectItem value="post-singolo">Post Singolo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {formData.postType === 'carosello' && (
              <div>
                <FieldLabel id={idSlide}>Slide</FieldLabel>
                <Select value={formData.numSlides} onValueChange={(v) => onInputChange('numSlides', v)}>
                  <SelectTrigger aria-labelledby={idSlide} className="h-9 text-xs font-medium" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '9px', color: 'var(--ink)' }}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="3">3</SelectItem>
                    <SelectItem value="5">5</SelectItem>
                    <SelectItem value="7">7</SelectItem>
                    <SelectItem value="10">10</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default ContentForm;
