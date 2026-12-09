import React, { useEffect, useId, useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TrendingUp, Loader2, Sparkles, Search, X, AlertTriangle, ExternalLink } from 'lucide-react';
import { useTrends, type TemaTolto, type TrendingTopic } from '@/hooks/useTrends';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { useToast } from '@/hooks/use-toast';
import { resolveProfession } from '@/lib/brand/profession';
import { chiDelBrand } from '@/lib/semaforoBrand';
import { avvisoDopoRisultati, avvisoTema, esempiInTema, nicchiaDelKit, testoDelKit, type KitPerIdee } from '@/lib/brand/ideeSicure';
import { chiaveUltima, ricercaDelSito, rigaSopraIlCampo, sitoDellaRicerca, type OrigineDelTema } from '@/services/trendUltima';
import { numeroBreve } from '@/lib/brand/virali';
import SviluppaIdea from '@/components/SviluppaIdea';
import { TEMPO_TREND } from '@/lib/tempiAttesa';

interface TrendExplorerProps {
  onUseTrend?: (topic: string) => void;
}

/**
 * Ultima ricerca del brand, salvata nel browser (note revisione v4: si perdeva
 * cambiando pagina). Revisione v5: con la data («quando») e i temi tolti.
 */
type UltimaRicerca = { niche: string; platform: string; avviso: string | null; trends: TrendingTopic[]; quando?: string; tolte?: TemaTolto[]; sito?: string };

function dataOra(iso: string | null | undefined): string {
  if (!iso || !Number.isFinite(Date.parse(iso))) return '';
  return new Date(iso).toLocaleString('it-IT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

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
  const { trends, searching, findTrends, removeTrend, ripristina, ultimaDalDatabase, salvaUltimaRicerca } = useTrends();
  const { activeBrand, activeBrandId, brands } = useActiveBrand();
  const { toast } = useToast();
  const kit = activeBrand as (KitPerIdee & Parameters<typeof resolveProfession>[0]) | null;
  const settore = activeBrand ? resolveProfession(kit).profile.settore : '';
  // Revisione v6: la ricerca salvata vale solo per il sito principale di adesso.
  const sitoAdesso = sitoDellaRicerca((activeBrand as { website_url?: string | null } | null)?.website_url);
  const [niche, setNiche] = useState('');
  const [platform, setPlatform] = useState('instagram');
  const [lastNiche, setLastNiche] = useState('');
  // Revisione v7: da dove viene il testo del campo (Kit, ultima ricerca, scritto).
  const [origine, setOrigine] = useState<OrigineDelTema>('scritto');
  const [lastPlatform, setLastPlatform] = useState('');
  const [avviso, setAvviso] = useState<string | null>(null);
  const [pronto, setPronto] = useState<string | null>(null);
  const [quando, setQuando] = useState<string | null>(null);
  const [tolte, setTolte] = useState<TemaTolto[]>([]);
  // Una ricerca partita dopo l'apertura: la lettura dal database non la sovrascrive.
  const cercatoQui = useRef(false);
  // L'ultima ricerca già scritta in database, per brand: non si riscrive uguale.
  const salvataNelDb = useRef<Record<string, string>>({});
  const idCampo = useId();
  const idAvviso = useId();

  // A ogni brand: l'ultima ricerca salvata, altrimenti la nicchia del Brand Kit
  // («cervicale e vertigini», non «fisioterapia e riabilitazione»).
  useEffect(() => {
    if (!activeBrand || pronto === activeBrandId) return;
    setPronto(activeBrandId);
    const salvata = leggiUltima(activeBrandId);
    // Ricerca dello studio di prima (il sito principale è cambiato): non si riprende.
    const u = salvata && ricercaDelSito(salvata, sitoAdesso) ? salvata : null;
    if (salvata && !u && activeBrandId) {
      try { window.localStorage.removeItem(chiaveUltima(activeBrandId)); } catch { /* niente */ }
    }
    if (u) {
      setNiche(u.niche);
      setOrigine('ultima');
      setPlatform(u.platform || 'instagram');
      setLastNiche(u.niche);
      setLastPlatform(u.platform || 'instagram');
      setAvviso(u.avviso);
      setQuando(u.quando || u.trends[0]?.created_at || null);
      setTolte(Array.isArray(u.tolte) ? u.tolte : []);
      ripristina(u.trends);
    } else {
      // Nessuna ricerca per questo brand: lista vuota. Prima restavano in
      // pagina, e si salvavano come sue, le ricerche del brand di prima o
      // quelle del database, che non sa di quale brand siano (prova del 01/12/2026).
      setNiche(nicchiaDelKit(kit, settore));
      setOrigine('kit');
      setLastNiche('');
      setLastPlatform('');
      setAvviso(null);
      setQuando(null);
      setTolte([]);
      ripristina([]);
      // Note revisione v5 (02/12/2026): rientrando, la pagina era vuota.
      // Nel browser non c'era niente (ricerca fatta prima del salvataggio nel
      // browser, o da un altro computer): si riprende l'ultima ricerca dal
      // database. Revisione v6: per il brand attivo, con qualunque numero di
      // brand, e con avviso e temi tolti. Le ricerche salvate prima del
      // 03/12/2026 non hanno il brand: quelle valgono solo con un brand solo.
      const brandAllaRichiesta = activeBrandId;
      void ultimaDalDatabase(activeBrandId, brands.length === 1).then((r) => {
        if (!r || !r.trends.length || cercatoQui.current || brandAllaRichiesta !== activeBrandId || !ricercaDelSito(r, sitoAdesso)) return;
        const piattaforma = r.platform || 'instagram';
        if (brandAllaRichiesta) {
          salvataNelDb.current[brandAllaRichiesta] = JSON.stringify({ niche: r.niche, platform: piattaforma, avviso: r.avviso ?? null, quando: r.quando, tolte: r.tolte || [], trends: r.trends });
        }
        setNiche(r.niche);
        setOrigine('ultima');
        setPlatform(piattaforma);
        setLastNiche(r.niche);
        setLastPlatform(piattaforma);
        setAvviso(r.avviso ?? null);
        setQuando(r.quando);
        setTolte(r.tolte || []);
        ripristina(r.trends);
      });
    }
  }, [activeBrand, activeBrandId, brands.length, kit, settore, sitoAdesso, pronto, ripristina, ultimaDalDatabase]);

  // Ogni cambio della lista (ricerca, «Generane altri», tema tolto) si salva
  // nel browser e, poco dopo, in database (revisione v6: così si ritrova da
  // un altro computer e con più brand).
  useEffect(() => {
    if (!lastNiche || pronto !== activeBrandId) return;
    const u = { niche: lastNiche, platform: lastPlatform || platform, avviso, trends, quando: quando || undefined, tolte, sito: sitoAdesso };
    salvaUltima(activeBrandId, u);
    if (!activeBrandId) return;
    const perDb = { niche: u.niche, platform: u.platform, avviso: avviso ?? null, quando: quando || '', tolte, trends, sito: sitoAdesso };
    const json = JSON.stringify(perDb);
    if (salvataNelDb.current[activeBrandId] === json) return;
    const brand = activeBrandId;
    const t = window.setTimeout(() => {
      salvataNelDb.current[brand] = json;
      void salvaUltimaRicerca(brand, perDb).then((ok) => { if (!ok) delete salvataNelDb.current[brand]; });
    }, 1200);
    return () => window.clearTimeout(t);
  }, [trends, lastNiche, lastPlatform, platform, avviso, activeBrandId, pronto, quando, tolte, sitoAdesso, salvaUltimaRicerca]);

  const cerca = async (testo: string, piattaforma: string, append: boolean, chiesto = testo) => {
    cercatoQui.current = true;
    const r = await findTrends(testo, piattaforma, append, testoDelKit(kit), activeBrandId);
    if (!r) return;
    setQuando(new Date().toISOString());
    setTolte((prima) => (append ? [...prima, ...r.tolteDettaglio] : r.tolteDettaglio));
    if (!append) {
      ripristina(r.nuovi);
      // L'avviso dice quello che la lista mostra davvero (note revisione v5:
      // «pavimento pelvico» diceva «le idee sono in tema» sopra idee del Kit).
      if (activeBrand) setAvviso(avvisoDopoRisultati(chiesto, kit, settore, r.nuovi.map((t) => `${t.topic} ${t.suggested_content || ''}`), chiDelBrand(activeBrand, chiesto).chi));
    }
  };

  const handleSearch = () => {
    const chiesto = niche.trim();
    if (!chiesto) return;
    // Tema fuori dal mestiere (es. criptovalute) o fuori dai servizi del Kit:
    // lo si dice in una riga; se è fuori mestiere si cerca sulla nicchia del Kit.
    const riga = activeBrand ? avvisoTema(chiesto, kit, settore, chiDelBrand(activeBrand, chiesto).chi) : null;
    setAvviso(riga);
    const fuoriMestiere = !!riga && riga.includes("non c'entra con il tuo lavoro");
    const daCercare = fuoriMestiere ? nicchiaDelKit(kit, settore) : chiesto;
    setLastNiche(daCercare);
    setLastPlatform(platform);
    setOrigine('ultima');
    cerca(daCercare, platform, false, chiesto);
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
              placeholder={activeBrand ? chiDelBrand(activeBrand).esempi.segnaposto.trend : "es: cervicale e vertigini, mal di schiena, alimentazione in gravidanza…"}
              value={niche}
              onChange={e => { setNiche(e.target.value); setOrigine('scritto'); }}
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
          {/* Revisione v6: «Già scritto dal tuo Brand Kit» solo quando è vero.
              Revisione v7: conta da dove viene il testo, non se è uguale a quello del Kit. */}
          {activeBrand && rigaSopraIlCampo(niche, origine, lastNiche) === 'kit' ? (
            <p className="text-[11px]" style={{ color: 'var(--ink3)' }} data-testid="tema-dal-kit">Già scritto dal tuo Brand Kit: cambialo se vuoi un altro tema.</p>
          ) : rigaSopraIlCampo(niche, origine, lastNiche) === 'ultima' ? (
            <p className="text-[11px]" style={{ color: 'var(--ink3)' }} data-testid="tema-ultima-ricerca">È il tema della tua ultima ricerca: cambialo se vuoi un altro tema.</p>
          ) : null}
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
            Cerco i temi e i video di esempio nella libreria: ci vogliono {TEMPO_TREND}, resta su questa pagina.
          </p>
        )}
        {!searching && trends.length > 0 && lastNiche && quando && (
          <p className="text-[11px]" style={{ color: 'var(--ink3)' }}>
            Ultima ricerca: «{lastNiche}», del {dataOra(quando)}.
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
                {/* Revisione v6: la riga c'è solo se un video parla davvero del tema cercato. */}
                {esempiInTema(trend.esempi, lastNiche, trend.topic).length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold" style={{ color: 'var(--ink3)' }}>Ne parlano nella libreria Video virali:</div>
                    {esempiInTema(trend.esempi, lastNiche, trend.topic).map((e) => (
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
                Ci vogliono {TEMPO_TREND}, resta su questa pagina.
              </p>
            )}
          </div>
        )}
        {/* Note revisione v4 e v5: le idee tolte non spariscono in silenzio. */}
        {tolte.length > 0 && (
          <details className="rounded-lg px-3 py-2 text-xs" style={{ border: '1px solid var(--line)' }}>
            <summary className="cursor-pointer font-semibold" style={{ color: 'var(--ink)' }}>
              {tolte.length === 1 ? 'Tema tolto: 1' : `Temi tolti: ${tolte.length}`}, col motivo
            </summary>
            <ul className="mt-2 space-y-1">
              {tolte.map((t, i) => (
                <li key={`${t.topic}-${i}`}>
                  <span className="font-medium">{t.topic}</span>
                  <span style={{ color: 'var(--ink3)' }}> · {t.motivo}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </CardContent>
    </Card>
  );
};

export default TrendExplorer;
