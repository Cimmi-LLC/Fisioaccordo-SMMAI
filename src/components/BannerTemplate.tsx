import React from 'react';
import { Sparkles } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { testiTemplate, type TestiTemplate } from '@/lib/templateStato';

/**
 * Il riquadro del template nella pagina Post. Revisione v4 del reparto
 * social: «Un banner che compare in ritardo sposta la pagina mentre stai per
 * cliccare. Come si risolve: riservare lo spazio del banner dal caricamento».
 *
 * Mentre il brand si carica si disegna lo stesso riquadro con i testi
 * dell'ultima volta, nascosti: ha la stessa altezza di quello vero a ogni
 * larghezza dello schermo, quindi quando arriva non sposta niente.
 */
export const BannerTemplate: React.FC<{ testi: TestiTemplate; onApri?: () => void; segnaposto?: boolean }> = ({ testi, onApri, segnaposto = false }) => (
  <Card
    className={`panel-card mb-6${segnaposto ? ' animate-pulse' : ''}`}
    aria-hidden={segnaposto || undefined}
    data-testid={segnaposto ? 'posto-banner' : 'banner-template'}
  >
    <CardContent style={{ padding: 20, visibility: segnaposto ? 'hidden' : undefined }}>
      <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
        <Sparkles className="h-8 w-8 shrink-0" style={{ color: 'var(--rosa)' }} />
        <div className="flex-1">
          <p className="text-[14px] font-black" style={{ color: 'var(--ink)' }}>
            {testi.titolo}
          </p>
          <p className="text-[12px]" style={{ color: 'var(--ink3)' }}>
            {testi.testo}
          </p>
        </div>
        {testi.bottone && (
          <button
            onClick={onApri}
            tabIndex={segnaposto ? -1 : undefined}
            className="text-white text-[12px] font-black uppercase px-6 py-3 rounded-xl shrink-0"
            style={{ backgroundColor: 'var(--rosa)', border: 'none', cursor: 'pointer', letterSpacing: '0.5px' }}
          >
            {testi.bottone}
          </button>
        )}
      </div>
    </CardContent>
  </Card>
);

// ── Il ricordo del riquadro, per browser ──
//
// «0» = l'ultima volta il riquadro non c'era: niente posto tenuto.
// {"stato":…,"vecchio":…} = c'era, con quei testi: si tiene il posto giusto.
// Niente ricordo (prima visita) o il vecchio «1»: si tiene il posto coi
// testi di serie, perché chi arriva nuovo il template non l'ha ancora.

export const CHIAVE_BANNER = 'smm:post-banner-template';

export type RicordoBanner = { stato: string | null; vecchio: boolean } | null;

export function leggiRicordoBanner(valore: string | null): RicordoBanner {
  if (valore === '0') return null;
  if (valore && valore.startsWith('{')) {
    try {
      const o = JSON.parse(valore);
      return { stato: typeof o?.stato === 'string' ? o.stato : null, vecchio: o?.vecchio === true };
    } catch { /* ricordo rovinato: posto coi testi di serie */ }
  }
  return { stato: null, vecchio: false };
}

export function scriviRicordoBanner(r: RicordoBanner): string {
  return r ? JSON.stringify({ stato: r.stato, vecchio: r.vecchio }) : '0';
}

export function ricordoBanner(): RicordoBanner {
  try { return leggiRicordoBanner(window.localStorage.getItem(CHIAVE_BANNER)); } catch { return { stato: null, vecchio: false }; }
}

export function ricordaBanner(r: RicordoBanner): void {
  try { window.localStorage.setItem(CHIAVE_BANNER, scriviRicordoBanner(r)); } catch { /* niente memoria: la prossima volta si tiene il posto */ }
}

/** I testi del segnaposto: quelli del riquadro dell'ultima volta. */
export function testiSegnaposto(r: NonNullable<RicordoBanner>): TestiTemplate {
  return testiTemplate(r.stato, { templateVecchio: r.vecchio });
}
