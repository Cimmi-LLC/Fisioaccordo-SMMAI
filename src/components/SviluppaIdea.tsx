import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowRight, Film, Layers, MessageSquare } from 'lucide-react';

/**
 * Pulsanti «Sviluppa» di un'idea: aprono il generatore di reel, carosello o
 * post con l'argomento già scritto. Usato dai Trend e dall'Analisi competitor
 * (note revisione v4: nel competitor le idee non si potevano sviluppare).
 */

export type DevTarget = 'reel' | 'carosello' | 'post';

/**
 * Dal formato suggerito (testo libero del modello) alla pagina giusta.
 * null se non è chiaro: allora si mostrano tutti i pulsanti.
 * «storia» non c'è di proposito: /storie genera a gruppi per tipo, non da un argomento.
 */
export function inferTarget(format?: string | null): DevTarget | null {
  if (!format) return null;
  const f = format.toLowerCase();
  if (f.includes('reel') || f.includes('video')) return 'reel';
  if (f.includes('carosell') || f.includes('carousel')) return 'carosello';
  if (f.includes('post') || f.includes('foto')) return 'post';
  return null;
}

export const TARGET_META: Record<DevTarget, { label: string; icon: React.ComponentType<{ className?: string }>; path: string; typeParam?: string }> = {
  reel:      { label: 'Reel',      icon: Film,           path: '/reel' },
  carosello: { label: 'Carosello', icon: Layers,         path: '/posts',  typeParam: 'carosello' },
  post:      { label: 'Post',      icon: MessageSquare,  path: '/posts',  typeParam: 'post-singolo' },
};

/** L'indirizzo del generatore con l'argomento già scritto. */
export function linkSviluppo(topic: string, target: DevTarget): string {
  const meta = TARGET_META[target];
  const params = new URLSearchParams({ topic, auto: '1' });
  if (meta.typeParam) params.set('type', meta.typeParam);
  return `${meta.path}?${params.toString()}`;
}

const SviluppaIdea: React.FC<{ topic: string; formato?: string | null }> = ({ topic, formato }) => {
  const navigate = useNavigate();
  const target = inferTarget(formato);
  if (target) {
    const meta = TARGET_META[target];
    const Icon = meta.icon;
    return (
      <Button
        size="sm"
        className="text-xs h-8 gap-1.5"
        style={{ backgroundColor: 'var(--rosa)' }}
        onClick={() => navigate(linkSviluppo(topic, target))}
        aria-label={`Sviluppa come ${meta.label.toLowerCase()}: ${topic}`}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden="true" /> Sviluppa {meta.label.toLowerCase()}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label={`Sviluppa «${topic}» come`}>
      <span className="text-[10px] font-semibold self-center" style={{ color: 'var(--ink3)' }} aria-hidden="true">
        Sviluppa come:
      </span>
      {(Object.keys(TARGET_META) as DevTarget[]).map((t) => {
        const meta = TARGET_META[t];
        const Icon = meta.icon;
        return (
          <Button
            key={t}
            size="sm"
            variant="outline"
            className="text-[11px] h-7 gap-1"
            onClick={() => navigate(linkSviluppo(topic, t))}
            aria-label={`Sviluppa come ${meta.label.toLowerCase()}: ${topic}`}
          >
            <Icon className="h-3 w-3" aria-hidden="true" /> {meta.label}
          </Button>
        );
      })}
    </div>
  );
};

export default SviluppaIdea;
