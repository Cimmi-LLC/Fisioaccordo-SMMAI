import React, { useEffect, useId, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TrendingUp, Loader2, Sparkles, Search, X, AlertTriangle, ExternalLink } from 'lucide-react';
import { useTrends, type TrendingTopic } from '@/hooks/useTrends';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { useToast } from '@/hooks/use-toast';
import { resolveProfession } from '@/lib/brand/profession';
import { avvisoTema, nicchiaDelKit, testoDelKit, type KitPerIdee } from '@/lib/brand/ideeSicure';
import { numeroBreve } from '@/lib/brand/virali';
import SviluppaIdea from '@/components/SviluppaIdea';

interface TrendExplorerProps {
  onUseTrend?: (topic: string) => void;
}

/** Ultima ricerca del brand, salvata nel browser (note revisione v4: si perdeva cambiando pagina). */
type UltimaRicerca = { niche: string; platform: string; avviso: string | null; trends: TrendingTopic[] };

const chiaveUltima = (brandId: string) => `trend:ultima:${brandId}`;

function leggiUltima(brandId: string | null): UltimaRicerca | null {
  if (!brandId) return null;
  try {
    const raw = window.localStorage.getItem(chiaveUltima(brandId));
    if (!raw) return null;
    const u = JSON.parse(raw) as UltimaRicerca;
    return u && typeof u.niche === 'string' && Array.isArray(u.trends) ? u : null;
  } catch {
    return null;
  }
}

function salvaUltima(brandId: string | null, u: UltimaRicerca) {
  if (!brandId) return;
  try {
    window.localStorage.setItem(chiaveUltima(brandId), JSON.stringify(u));
  } catch { /* spazio pieno o navigazione privata: si perde solo la comodità */ }
}

const TrendExplorer: React.FC<TrendExplorerProps> = ({ onUseTrend }) => {
  const { trends, searching, findTrends, removeTrend, ripristina } = useTrends();
  const { activeBrand, activeBrandId } = useActiveBrand();
  const { toast } = useToast();
  const kit = activeBrand as (KitPerIdee & Parameters<typeof resolveProfession>[0]) | null;
  const settore = activeBrand ? resolveProfession(kit).profile.settore : '';
  const [niche, setNiche] = useState('');
  const [platform, setPlatform] = useState('instagram');
  const [lastNiche, setLastNiche] = useState('');
  const [lastPlatform, setLastPlatform] = useState('');
  const [avviso, setAvviso] = useState<string | null>(null);
  const [pronto, setPronto] = useState<string | null>(null);
  const idCampo = useId();
  const idAvviso = useId();

  // A ogni brand: l'ultima ricerca salvata, altrimenti la nicchia del Brand Kit
  // («cervicale e vertigini», non «fisioterapia e riabilitazione»).
  useEffect(() => {
    if (!activeBrand || pronto === activeBrandId) return;
    setPronto(activeBrandId);
    const u = leggiUltima(activeBrandId);
    if (u) {
      setNiche(u.niche);
      setPlatform(u.platform || 'instagram');
      setLastNiche(u.niche);
      setLastPlatform(u.platform || 'instagram');
      setAvviso(u.avviso);
      ripristina(u.trends);
    } else {
      // Nessuna ricerca per questo brand: lista vuota. Prima restavano in
      // pagina, e si salvavano come sue, le ricerche del brand di prima o
      // quelle del database, che non sa di quale brand siano (prova del 01/12/2026).
      setNiche(nicchiaDelKit(kit, settore));
      setLastNiche('');
      setLastPlatform('');
      setAvviso(null);
      ripristina([]);
    }
  }, [activeBrand, activeBrandId, kit, settore, pronto, ripristina]);

  // Ogni cambio della lista (ricerca, «Generane altri», tema tolto) si salva.
  useEffect(() => {
    if (!lastNiche || pronto !== activeBrandId) return;
    salvaUltima(activeBrandId, { niche: lastNiche, platform: lastPlatform || platform, avviso, trends });
  }, [trends, lastNiche, lastPlatform, platform, avviso, activeBrandId, pronto]);

  const cerca = async (testo: string, piattaforma: string, append: boolean) => {
    const r = await findTrends(testo, piattaforma, append, testoDelKit(kit), activeBrandId);
    if (r && !append) ripristina(r.nuovi);
  };

  const handleSearch = () => {
    const chiesto = niche.trim();
    if (!chiesto) return;
    // Tema fuori dal mestiere (es. criptovalute) o fuori dai servizi del Kit:
    // lo si dice in una riga; se è fuori mestiere si cerca sulla nicchia del Kit.
    const riga = activeBrand ? avvisoTema(chiesto, kit, settore) : null;
    setAvviso(riga);
    const fuoriMestiere = !!riga && riga.includes("non c'entra con il tuo lavoro");
    const daCercare = fuoriMestiere ? nicchiaDelKit(kit, settore) : chiesto;
    setLastNiche(daCercare);
    setLastPlatform(platform);
    cerca(daCercare, platform, false);
  };

  // I trend in pagina possono arrivare dal database (ricerche dei giorni
  // prima): in quel caso `lastNiche` è vuota e fino al 09/11/2026 il tasto
  // non faceva nulla, senza dirlo. Si riparte dalla nicchia dei trend
  // mostrati, poi da quella scritta nel campo.
  const handleLoadMore = () => {
    const nicchia = lastNiche || trends.find((t) => t.category)?.category || niche.trim();
    if (!nicchia) {
      toast({ title: 'Scrivi la tua nicchia', description: 'Serve per cercare altri temi: scrivila nel campo in alto.' });
      return;
    }
    const piattaforma = lastPlatform || platform;
    setLastNiche(nicchia);
    setLastPlatform(piattaforma);
    cerca(nicchia, piattaforma, true);
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <TrendingUp className="h-5 w-5" aria-hidden="true" /> Trend del Momento
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1">
          <label htmlFor={idCampo} className="block text-xs font-bold" style={{ color: 'var(--ink)' }}>
            Di cosa vuoi parlare
          </label>
          <div className="flex gap-2">
            <Input
              id={idCampo}
              aria-describedby={avviso ? idAvviso : undefined}
              placeholder="es: cervicale e vertigini, mal di schiena, alimentazione in gravidanza…"
              value={niche}
              onChange={e => setNiche(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSearch()}
            />
            <Select value={platform} onValueChange={setPlatform}>
              <SelectTrigger className="w-32" aria-label="Piattaforma"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="instagram">Instagram</SelectItem>
                <SelectItem value="tiktok">TikTok</SelectItem>
                <SelectItem value="linkedin">LinkedIn</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={handleSearch} disabled={searching || !niche.trim()} aria-label="Cerca i temi">
              {searching ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
            </Button>
          </div>
          <p className="text-[11px]" style={{ color: 'var(--ink3)' }}>Già scritto dal tuo Brand Kit: cambialo se vuoi un altro tema.</p>
        </div>
        {avviso && (
          <div
            id={idAvviso}
            role="status"
            className="flex items-start gap-2 rounded-lg px-3 py-2 text-xs"
            style={{ backgroundColor: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.45)', color: 'var(--ink)' }}
          >
            <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" style={{ color: '#b45309' }} aria-hidden="true" /> {avviso}
          </div>
        )}
        {searching && (
          <p role="status" className="text-xs text-muted-foreground">
            Cerco i temi e i video di esempio nella libreria: ci vogliono 30-60 secondi, resta su questa pagina.
          </p>
        )}

        {trends.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">Cerca i temi del momento per il tuo studio.</p>
        ) : (
          <div className="space-y-2">
            {trends.map(trend => (
              <div key={trend.id} className="p-3 rounded-lg bg-muted/50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-sm">{trend.topic}</span>
                  <div className="flex items-center gap-2">
                    {trend.suggested_format && (
                      <Badge variant="outline" className="text-[10px]">{trend.suggested_format}</Badge>
                    )}
                    {/* Niente punteggi inventati: il «perché adesso» sta sotto il titolo. */}
                    <button
                      title="Togli questo tema"
                      aria-label={`Togli il tema «${trend.topic}»`}
                      onClick={() => removeTrend(trend)}
                      className="p-1 rounded-md hover:bg-red-50"
                      style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#dc2626' }}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                {trend.source && <p className="text-xs text-muted-foreground">Perché adesso: {trend.source}</p>}
                {trend.suggested_content && (
                  <p className="text-xs text-foreground/80">{trend.suggested_content}</p>
                )}

                {/* 1-2 video della libreria Video virali che parlano di questo tema. */}
                {trend.esempi && trend.esempi.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold" style={{ color: 'var(--ink3)' }}>Ne parlano nella libreria Video virali:</div>
                    {trend.esempi.map((e) => (
                      <a
                        key={e.id}
                        href={e.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-[11px] hover:underline min-w-0"
                        style={{ color: 'var(--viola)' }}
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="font-semibold shrink-0">@{e.handle}</span>
                        {e.outlier ? <span className="shrink-0">· {e.outlier.toFixed(1).replace('.', ',')} volte la sua media</span> : null}
                        {e.views ? <span className="shrink-0">· {numeroBreve(e.views)} visualizzazioni</span> : null}
                        {e.argomento ? <span className="truncate" style={{ color: 'var(--ink3)' }}>· {e.argomento}</span> : null}
                      </a>
                    ))}
                  </div>
                )}

                <SviluppaIdea topic={trend.topic} formato={trend.suggested_format} />

                {onUseTrend && (
                  <Button size="sm" variant="ghost" className="text-xs h-7" onClick={() => onUseTrend(trend.topic)}>
                    Genera post su questo trend (legacy)
                  </Button>
                )}
              </div>
            ))}

            {/* Load more button */}
            <button
              onClick={handleLoadMore}
              disabled={searching}
              className="w-full flex items-center justify-center gap-2 py-3 text-[12px] font-bold rounded-lg transition-colors"
              style={{ border: '1px solid var(--line)', color: 'var(--viola)', background: 'transparent', cursor: searching ? 'not-allowed' : 'pointer' }}
            >
              {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
              {searching ? 'Cerco altri temi…' : 'Generane altri'}
            </button>
            {searching && (
              <p className="text-xs text-muted-foreground text-center">
                Ci vogliono 30-60 secondi, resta su questa pagina.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default TrendExplorer;
