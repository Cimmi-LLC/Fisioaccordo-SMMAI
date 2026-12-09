import React, { useState, useEffect, useRef, useId } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { brandDaRiga, payloadDaSalvare, haDatiDelSito, senzaDatiDelSito, stessoSito } from '@/lib/brandKit';
import { testiScelteDaRiscrivere, type ChiaveVoce } from '@/lib/analisiSito';
import { EVENTO_BRAND_ATTIVO } from '@/hooks/useActiveBrand';
import { azzeraUltimaRicercaTrend } from '@/services/trendUltima';
import { analyzeWebsite, type SiteAnalysis } from '@/services/siteAnalysis';
import { markAnalyzed, type BrandSite } from '@/services/brandSites';
import { snapshotFromDatabase } from '@/services/brandVersions';
import { pickSnapshot, diffSnapshot, FIELD_LABELS, type BrandSnapshot } from '@/lib/brandSnapshot';
import BrandSitesCard from '@/components/brand/BrandSitesCard';
import SiteAnalysisDialog from '@/components/brand/SiteAnalysisDialog';
import AvvisoPiuProfessioni from '@/components/brand/AvvisoPiuProfessioni';
import { piuProfessioni, temiDaiServizi } from '@/lib/piuProfessioni';
import BrandVersionsCard from '@/components/brand/BrandVersionsCard';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Save, X, Plus, Pencil, Globe, Palette, Type, Upload, Image as ImageIcon, MapPin, User2, RefreshCw } from 'lucide-react';
import { BrandProfile, EMPTY_BRAND, TONO_OPTIONS, PERSONA_OPTIONS, FONT_OPTIONS, categorieOptionsFor } from '@/types/brand';
import { detectProfession, isProfessionId, getProfession } from '@/lib/brand/profession';
import { chiDelBrand } from '@/lib/semaforoBrand';
import ProfessionSelect from '@/components/brand/ProfessionSelect';
import { POST_TEMPLATES, POST_TEMPLATE_NONE, POST_TEMPLATE_RANDOM } from '@/data/postTemplates';
import PostTemplateOverlay from '@/components/carousel/PostTemplateOverlay';
import SinglePhotoUpload from '@/components/brand/SinglePhotoUpload';
import BrandPhotoGallery from '@/components/brand/BrandPhotoGallery';
import FotoPrimaSwitch from '@/components/brand/FotoPrimaSwitch';
import MetodoContenutiCard from '@/components/brand/MetodoContenutiCard';
import FrasiDaRiscrivere from '@/components/brand/FrasiDaRiscrivere';
import NomeStudioField from '@/components/brand/NomeStudioField';
import CaricamentoBloccato from '@/components/CaricamentoBloccato';
import { useTempoScaduto } from '@/hooks/useTempoScaduto';
import { frasiDaRiscrivere, applicaRiscrittura, type FraseDaRiscrivere, type CampoKit } from '@/lib/brand/kitPulito';
import { alSingolare, eAlPlurale, esempioTono } from '@/lib/brand/semaforo';
import { messaggioErrore } from '@/lib/errors';
import { avvisoFotoPiccola } from '@/lib/fotoMisura';

/* ── Editable Field wrapper ── */
/* Etichetta collegata al campo (htmlFor/id): le letture vocali dicono cosa si scrive. */
const EditableField: React.FC<{ label: string; htmlFor?: string; children: React.ReactNode; avviso?: boolean }> = ({ label, htmlFor, children, avviso }) => (
  <div className="group">
    <div className="flex items-center gap-2 mb-1.5">
      <label htmlFor={htmlFor} className="text-[10px] font-black uppercase" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>{label}</label>
      {avviso && <span className="text-[10px] font-bold px-1.5 rounded" style={{ backgroundColor: 'rgba(245,158,11,0.18)', color: '#92400e' }}>da riscrivere</span>}
    </div>
    <div className={`rounded-lg transition-all ${avviso ? 'ring-2 ring-amber-400' : 'group-hover:ring-1 group-hover:ring-[var(--viola)] group-hover:ring-opacity-30'}`}>
      {children}
    </div>
  </div>
);

/* ── Tag Input ── */
const TagInput: React.FC<{ tags: string[]; onChange: (t: string[]) => void; placeholder?: string; id?: string; nome?: string; gialle?: string[] }> = ({ tags, onChange, placeholder, id, nome, gialle = [] }) => {
  const [input, setInput] = useState('');
  const addTag = (t: string) => { const v = t.trim(); if (v && !tags.includes(v)) onChange([...tags, v]); setInput(''); };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {tags.map((tag, i) => (
          <Badge key={i} variant="secondary" className="text-[11px] pl-2 pr-1 py-0.5 gap-1"
            style={gialle.includes(tag) ? { backgroundColor: 'rgba(245,158,11,0.22)', color: '#92400e' } : undefined}
            title={gialle.includes(tag) ? 'Da riscrivere: vedi il riquadro giallo' : undefined}>
            {tag}
            <button type="button" onClick={() => onChange(tags.filter((_, j) => j !== i))} className="hover:text-red-500" aria-label={`Togli «${tag}»`}><X className="h-3 w-3" aria-hidden="true" /></button>
          </Badge>
        ))}
      </div>
      <div className="flex gap-1.5">
        <Input id={id} aria-label={id ? undefined : (nome || placeholder)} value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(input); } }} onBlur={() => { if (input.trim()) addTag(input); }} placeholder={placeholder} className="text-xs h-8" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: '8px' }} />
        <button type="button" onClick={() => addTag(input)} disabled={!input.trim()} aria-label={nome ? `Aggiungi a ${nome}` : 'Aggiungi'} className="px-2 h-8 rounded-lg text-xs font-bold disabled:opacity-30" style={{ backgroundColor: 'var(--viola-dim)', color: 'var(--viola)', border: 'none', cursor: 'pointer' }}><Plus className="h-3.5 w-3.5" aria-hidden="true" /></button>
      </div>
    </div>
  );
};

/* ── Color Picker ── */
const ColorField: React.FC<{ label: string; sublabel: string; value: string; onChange: (v: string) => void }> = ({ label, sublabel, value, onChange }) => (
  <div className="flex items-center gap-3">
    <label className="relative cursor-pointer">
      <div style={{ width: 40, height: 40, borderRadius: '50%', backgroundColor: value, border: '2px solid var(--line)' }} />
      <input type="color" value={value} onChange={e => onChange(e.target.value)} aria-label={`Colore ${label.toLowerCase()} (${sublabel.toLowerCase()})`} className="absolute inset-0 opacity-0 cursor-pointer" />
    </label>
    <div>
      <div className="text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>{label}</div>
      <div className="text-[11px] font-mono" style={{ color: 'var(--ink3)' }}>{value.toUpperCase()}</div>
    </div>
  </div>
);

/* ── Photo Upload Grid ── */
const PhotoGrid: React.FC<{ photos: string[]; onChange: (p: string[]) => void; max?: number; nome?: string }> = ({ photos, onChange, max = 20, nome = 'foto' }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  // Misura vera di ogni foto, per avvisare quando è troppo piccola per una slide.
  const [misure, setMisure] = useState<Record<string, { w: number; h: number }>>({});
  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string' && photos.length < max) {
        onChange([...photos, reader.result]);
      }
    };
    reader.readAsDataURL(file);
    if (inputRef.current) inputRef.current.value = '';
  };
  return (
    <div className="flex flex-wrap gap-3">
      {photos.length < max && (
        <label className="flex flex-col items-center justify-center cursor-pointer" style={{ width: 100, height: 100, border: '2px dashed var(--line)', borderRadius: 12 }}>
          <Upload className="h-5 w-5 mb-1" style={{ color: 'var(--ink3)' }} />
          <span className="text-[10px] font-semibold" style={{ color: 'var(--ink3)' }}>Carica</span>
          <input ref={inputRef} type="file" accept="image/*" onChange={handleUpload} className="hidden" aria-label={`Carica ${nome}`} />
        </label>
      )}
      {photos.map((url, i) => {
        const m = misure[url];
        const avviso = m ? avvisoFotoPiccola(m.w, m.h) : null;
        return (
          <div key={i} style={{ width: 100 }}>
            <div className="relative group" style={{ width: 100, height: 100, borderRadius: 12, overflow: 'hidden', border: avviso ? '2px solid #f59e0b' : '1px solid var(--line)' }}>
              <img src={url} alt={`${nome} ${i + 1}`} className="w-full h-full object-cover"
                onLoad={e => { const im = e.currentTarget; setMisure(prev => ({ ...prev, [url]: { w: im.naturalWidth, h: im.naturalHeight } })); }} />
              <button type="button" onClick={() => onChange(photos.filter((_, j) => j !== i))} aria-label={`Togli ${nome} ${i + 1}`} className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 focus:opacity-100 bg-red-500 text-white rounded-full p-0.5 transition-opacity"><X className="h-3 w-3" aria-hidden="true" /></button>
            </div>
            {avviso && <p className="text-[9px] leading-tight mt-1" style={{ color: '#92400e' }}>{avviso}</p>}
          </div>
        );
      })}
    </div>
  );
};

/* ── Persona «Io» con CTA al plurale: proposta al singolare, si conferma ── */
const CtaAlSingolare: React.FC<{ cta: string[]; onConferma: () => void; onLascia: () => void }> = ({ cta, onConferma, onLascia }) => (
  <div className="rounded-xl p-3 space-y-2" role="alert" style={{ backgroundColor: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.45)' }}>
    <p className="text-[12px] font-semibold" style={{ color: 'var(--ink)' }}>
      Scrivi come «Io», ma {cta.length === 1 ? 'questa CTA è' : 'queste CTA sono'} al plurale. Le riscrivo al singolare?
    </p>
    <ul className="text-[12px] space-y-0.5" style={{ color: 'var(--ink2)' }}>
      {cta.map((c) => <li key={c}>«{c}» → <strong style={{ color: 'var(--ink)' }}>«{alSingolare(c)}»</strong></li>)}
    </ul>
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={onConferma} className="text-[11px] font-bold px-3 py-1.5 rounded-lg text-white" style={{ backgroundColor: 'var(--viola)', border: 'none', cursor: 'pointer' }}>Sì, riscrivile</button>
      <button type="button" onClick={onLascia} className="text-[11px] font-semibold px-3 py-1.5 rounded-lg" style={{ backgroundColor: 'transparent', color: 'var(--ink3)', border: '1px solid var(--line)', cursor: 'pointer' }}>Lasciale così</button>
    </div>
  </div>
);

/* ════════════════════════════════════════════════ */
/* ── MAIN COMPONENT ── */
/* ════════════════════════════════════════════════ */
const BrandPage = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [brand, setBrand] = useState<BrandProfile>({ ...EMPTY_BRAND });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  // «?tab=preferenze» apre direttamente la scheda con le parole dei pazienti e le cose da non dire;
  // «?tab=galleria» la Galleria (dall'avviso delle storie con la Galleria vuota).
  const [activeTab, setActiveTab] = useState<'brand' | 'gallery' | 'preferences'>(() => {
    const tab = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tab') : null;
    return tab === 'preferenze' ? 'preferences' : tab === 'galleria' ? 'gallery' : 'brand';
  });
  // Ultimo stato salvato (o caricato): serve ad "Annulla modifiche".
  const [savedBrand, setSavedBrand] = useState<BrandProfile | null>(null);
  // Rianalisi di un sito collegato: risultato, sito, e stato del modulo prima
  // di applicarla (per "Annulla" subito dopo).
  const [analyzingSiteId, setAnalyzingSiteId] = useState<string | null>(null);
  const [siteResult, setSiteResult] = useState<SiteAnalysis | null>(null);
  const [analyzedSite, setAnalyzedSite] = useState<BrandSite | null>(null);
  const [preApply, setPreApply] = useState<{ brand: BrandProfile; label: string; messaggio?: string } | null>(null);
  // Motivo da scrivere nello storico al prossimo salvataggio.
  const [pendingReason, setPendingReason] = useState<string>('');
  const [refreshKey, setRefreshKey] = useState(0);
  // Caricamento: oltre 10 secondi si dice «Non riusciamo a collegarci».
  const [loadAttempt, setLoadAttempt] = useState(0);
  const loadSlow = useTempoScaduto(loading, loadAttempt);
  // Frasi gialle che l'utente ha deciso di lasciare (solo per questa visita).
  const [ignorate, setIgnorate] = useState<Set<string>>(new Set());
  // Persona «Io» con CTA al plurale: la proposta resta finché non si risponde.
  const [ctaSingolareChiusa, setCtaSingolareChiusa] = useState(false);
  // Revisione v6: sito principale cambiato con logo e testi dello studio di
  // prima ancora nel Kit. La domanda resta finché non si risponde, e la
  // finestra dell'analisi aspetta la risposta.
  const [domandaSito, setDomandaSito] = useState<{ url: string; prima: string; site: BrandSite | null } | null>(null);
  // Brand cambiato dal menu con modifiche non salvate: si chiede cosa fare.
  const [cambioBrand, setCambioBrand] = useState<string | null>(null);
  const idCampo = useId();
  const userId = user?.id ?? null;
  // Valori di adesso per chi li legge da fuori (eventi del browser, schede figlie).
  const brandRef = useRef(brand);
  brandRef.current = brand;
  const hasChangesRef = useRef(hasChanges);
  hasChangesRef.current = hasChanges;

  const analyzeSite = async (site: BrandSite) => {
    setAnalyzingSiteId(site.id);
    try {
      const res = await analyzeWebsite(site.url);
      setAnalyzedSite(site);
      setSiteResult(res);
      await markAnalyzed(site.id, res.siteColors);
      setRefreshKey((k) => k + 1);
    } catch (e: any) {
      toast({ title: 'Analisi non riuscita', description: messaggioErrore(e), variant: 'destructive' });
    } finally {
      setAnalyzingSiteId(null);
    }
  };

  const applyAnalysis = (patch: Partial<BrandProfile>, labels: string[], chiavi: ChiaveVoce[] = []) => {
    const label = `i dati di ${analyzedSite?.label || analyzedSite?.url?.replace(/^https?:\/\//, '') || 'sito'} (${labels.join(', ')})`;
    // Testi con frasi da riscrivere: dopo l'importazione le riscrive il riquadro giallo (revisione v6).
    const daRiscrivere = siteResult ? testiScelteDaRiscrivere(siteResult, chiavi) : [];
    setPreApply({ brand, label });
    setBrand((prev) => ({ ...prev, ...patch }));
    setHasChanges(true);
    setPendingReason(`Prima di applicare ${label}`);
    setSiteResult(null);
    if (chiavi.includes('persona')) setCtaSingolareChiusa(false);
    toast(daRiscrivere.length
      ? { title: 'Dati portati nel modulo', description: `${daRiscrivere.join(' e ')}: ci sono frasi da riscrivere, le trovi nel riquadro giallo in cima. Poi premi "Salva modifiche".` }
      : { title: 'Dati portati nel modulo', description: 'Controllali e premi "Salva modifiche". Puoi ancora annullare.' });
  };

  const undoApply = () => {
    if (!preApply) return;
    setBrand(preApply.brand);
    setPreApply(null);
    setPendingReason('');
    const stillChanged = savedBrand ? diffSnapshot(pickSnapshot(preApply.brand as any), pickSnapshot(savedBrand as any)).length > 0 : false;
    setHasChanges(stillChanged);
    toast({ title: 'Annullato', description: 'Il modulo è tornato com\'era prima.' });
  };

  const discardChanges = () => {
    if (!savedBrand) return;
    if (!window.confirm('Annullare tutte le modifiche non salvate? Il Brand Kit torna all\'ultimo salvataggio.')) return;
    setBrand(savedBrand);
    setPreApply(null);
    setPendingReason('');
    setHasChanges(false);
  };

  const restoreVersion = (snap: BrandSnapshot, when: string) => {
    setPreApply({ brand, label: `la versione del ${when}` });
    setBrand((prev) => ({ ...prev, ...(snap as Partial<BrandProfile>) }));
    setHasChanges(true);
    setPendingReason(`Prima di ripristinare la versione del ${when}`);
    toast({ title: `Versione del ${when} caricata`, description: 'Premi "Salva modifiche" per confermarla, oppure annulla.' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /**
   * Il sito principale è cambiato dalla scheda Siti (già salvato nel
   * database). Revisione v6: se è un altro sito, la ricerca dei Trend dello
   * studio di prima si azzera e, se nel Kit ci sono logo e testi, si chiede se
   * tenerli (col secondo e il terzo brand restavano quelli dello studio di prima).
   */
  const handlePrimaryChange = (url: string | null, site: BrandSite | null = null) => {
    const attuale = brandRef.current;
    const prima = attuale.website_url || '';
    setBrand((prev) => ({ ...prev, website_url: url || '' }));
    setSavedBrand((prev) => (prev ? { ...prev, website_url: url || '' } : prev));
    if (stessoSito(prima, url)) return;
    if (attuale.id && user) void azzeraUltimaRicercaTrend(attuale.id, user.id, url);
    if (url && haDatiDelSito(attuale)) setDomandaSito({ url, prima, site });
  };

  const togliDatiDelSito = () => {
    const d = domandaSito;
    setDomandaSito(null);
    const daDove = d?.prima ? `di ${d.prima.replace(/^https?:\/\//, '').replace(/\/$/, '')}` : 'del sito di prima';
    setPreApply({ brand, label: '', messaggio: `Hai tolto dal modulo logo e testi ${daDove}. Non è ancora salvato.` });
    setBrand((prev) => senzaDatiDelSito(prev));
    setHasChanges(true);
    setPendingReason(`Prima di togliere logo e testi ${daDove}`);
    // «Rendi principale»: il Kit ora è vuoto, si legge il sito nuovo (con «Collega» parte già da sola).
    if (d?.site && !analyzingSiteId && !siteResult) void analyzeSite(d.site);
    toast({ title: 'Logo e testi tolti dal modulo', description: 'Premi "Salva modifiche" per confermare. Puoi ancora tornare a com\'era.' });
  };

  /**
   * Legge il brand: quello chiesto, altrimenti quello attivo dell'utente.
   * Revisione v6: la pagina segue anche il brand scelto dal menu (prima
   * restava sul brand di prima, e logo e testi si cambiavano a quello).
   */
  const caricaBrand = async (idVoluto: string | null) => {
    if (!user) return;
    setLoading(true);
    try {
      let activeId = idVoluto;
      if (!activeId) {
        const { data: settings } = await supabase
          .from('user_settings')
          .select('active_brand_id')
          .eq('user_id', user.id)
          .maybeSingle();
        activeId = (settings as any)?.active_brand_id ?? null;
      }

      let query = supabase.from('brands').select('*').eq('user_id', user.id);
      if (activeId) query = query.eq('id', activeId);
      const { data, error } = await query.order('created_at', { ascending: true }).limit(1).maybeSingle();
      if (error) throw error;

      if (data) {
        const loaded = brandDaRiga(data as Record<string, unknown>);
        setBrand(loaded);
        setSavedBrand(loaded);
      }
      // Niente della visita al brand di prima resta in pagina.
      setHasChanges(false);
      setPreApply(null);
      setPendingReason('');
      setSiteResult(null);
      setAnalyzedSite(null);
      setIgnorate(new Set());
      setCtaSingolareChiusa(false);
      setDomandaSito(null);
      setCambioBrand(null);
      setRefreshKey((k) => k + 1);
      setLoading(false);
    } catch (e) {
      // Resta in caricamento: dopo 10 secondi compare «Riprova».
      console.warn('[brand kit] lettura non riuscita:', e);
    }
  };

  // Conta solo l'id dell'utente: a ogni rinnovo del login l'oggetto `user`
  // cambia, e prima il Kit si ricaricava perdendo le modifiche non salvate.
  useEffect(() => {
    if (!userId) return;
    void caricaBrand(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, loadAttempt]);

  // Brand cambiato dal menu: si passa a quello; con modifiche non salvate si chiede prima.
  useEffect(() => {
    if (typeof window === 'undefined' || !userId) return;
    const sente = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (typeof id !== 'string' || !id || id === brandRef.current.id) return;
      if (hasChangesRef.current) setCambioBrand(id);
      else void caricaBrand(id);
    };
    window.addEventListener(EVENTO_BRAND_ATTIVO, sente);
    return () => window.removeEventListener(EVENTO_BRAND_ATTIVO, sente);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Modifiche non salvate: il browser chiede conferma prima di chiudere o
  // ricaricare (il 18/11 Persona e Cose da non dire si perdevano così).
  useEffect(() => {
    if (!hasChanges) return;
    const avvisa = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', avvisa);
    return () => window.removeEventListener('beforeunload', avvisa);
  }, [hasChanges]);

  const update = (field: string, value: any) => {
    setBrand(prev => ({ ...prev, [field]: value }));
    setHasChanges(true);
  };

  /** Salva il Kit; vero se è salvato e verificato. */
  const handleSave = async (): Promise<boolean> => {
    if (!user || !brand.id) return false;
    setSaving(true);
    try {
      // 1. La versione attuale del database va nello storico, prima di sovrascriverla.
      try {
        await snapshotFromDatabase(brand.id, user.id, pendingReason || 'Prima del salvataggio');
      } catch (e) {
        console.warn('versione non salvata nello storico:', e);
      }
      // 2. Salvataggio: un campo vuoto si salva vuoto (revisione v6).
      const payload = payloadDaSalvare(brand);
      // Update by brand id (not user_id) to avoid touching other brands of the same user
      let { error } = await supabase.from('brands').update(payload as any).eq('id', brand.id);
      // «Fatti dello studio» è una colonna nuova (migrazione 20261201120000):
      // finché non c'è nel database si salva il resto e si avvisa.
      let fattiInAttesa = false;
      if (error && 'fatti_studio' in payload && /fatti_studio/.test(String(error.message || ''))) {
        delete (payload as Record<string, unknown>).fatti_studio;
        fattiInAttesa = true;
        ({ error } = await (supabase as any).from('brands').update(payload).eq('id', brand.id));
      }
      if (error) throw error;
      // 3. Verifica: rileggo dal database e confronto i campi del Brand Kit.
      const { data: check, error: readErr } = await (supabase as any).from('brands').select('*').eq('id', brand.id).single();
      if (readErr || !check) throw new Error(readErr?.message || 'Non riesco a rileggere il brand');
      const diff = diffSnapshot(pickSnapshot(check as any), pickSnapshot(payload as any));
      if (diff.length > 0) throw new Error('Alcuni campi non risultano salvati: ' + diff.map((f) => FIELD_LABELS[f]).join(', ') + '. Riprova.');
      const fresh = brandDaRiga(check as Record<string, unknown>);
      // Il testo dei fatti resta nel modulo, così non si perde.
      if (fattiInAttesa) fresh.fatti_studio = brand.fatti_studio;
      setBrand(fresh);
      setSavedBrand(fresh);
      setHasChanges(false);
      setPreApply(null);
      setPendingReason('');
      setRefreshKey((k) => k + 1);
      toast(fattiInAttesa
        ? { title: 'Salvato, tranne i «Fatti dello studio»', description: 'Questo campo sarà attivo a breve: il testo resta nel modulo finché non chiudi la pagina, salvalo di nuovo più avanti. Il resto è salvato e verificato.' }
        : { title: 'Salvato e verificato', description: 'La versione precedente è nello storico in fondo alla pagina.' });
      return true;
    } catch (err: any) {
      toast({ title: 'Errore nel salvataggio', description: messaggioErrore(err), variant: 'destructive' });
      return false;
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <CaricamentoBloccato lento={loadSlow} onRiprova={() => setLoadAttempt((n) => n + 1)} />;
  }

  // Professione: scelta esplicita o rilevata dai campi; guida le categorie proposte.
  const professionSignals = {
    nome_business: brand.nome_business,
    descrizione: brand.descrizione,
    categorie: brand.categorie,
    servizi: brand.servizi,
    target_pazienti: brand.target_pazienti,
    temi_chiave: brand.temi_chiave,
    mission: brand.mission,
    identita_core: brand.identita_core,
    website_url: brand.website_url,
  };
  const chosenProfession = isProfessionId(brand.professione) ? brand.professione : null;
  const effectiveProfession = chosenProfession ?? detectProfession(professionSignals)?.id ?? null;
  const temiMancanti = effectiveProfession === 'poliambulatorio' ? temiDaiServizi(brand.servizi, brand.temi_chiave) : [];
  // Categorie: quelle scelte restano sempre visibili e si tolgono con la X;
  // i suggerimenti arrivano dalla professione (mai le voci di fisioterapia
  // imposte a chi fa un altro mestiere) e se ne possono scrivere di proprie.
  const CATEGORIE_GENERICHE = ['Salute e Benessere', 'Studio Professionale'];
  const categorieSuggerite = (effectiveProfession ? categorieOptionsFor(effectiveProfession) : CATEGORIE_GENERICHE)
    .filter(c => !brand.categorie.includes(c));
  const etichettaProfessione = effectiveProfession
    ? (effectiveProfession === 'altro' && brand.professione_custom ? brand.professione_custom : getProfession(effectiveProfession).label)
    : '';

  // Frasi del Kit da riscrivere (promesse e promozioni prese dal sito).
  const sanitario = effectiveProfession !== 'altro';
  const vociGialle = frasiDaRiscrivere(brand as unknown as Partial<Record<CampoKit, unknown>>, { sanitario, persona: brand.persona_scrittura })
    .filter((v) => !ignorate.has(`${v.campo}|${v.frase}`));
  const gialleDi = (...campi: CampoKit[]) => vociGialle.filter((v) => campi.includes(v.campo));
  const frasiGialle = (campo: CampoKit) => gialleDi(campo).map((v) => v.frase);
  // `nuova` è la frase intera riscritta e riletta (revisione v5); senza, vale
  // la proposta veloce della voce.
  const applicaVoce = (v: FraseDaRiscrivere, nuova?: string) => {
    const testo = nuova ?? v.proposta;
    update(v.campo, applicaRiscrittura((brand as unknown as Record<string, unknown>)[v.campo], v, testo));
    toast({ title: testo ? 'Proposta portata nel modulo' : 'Tolta dal modulo', description: 'Premi «Salva modifiche» per tenerla.' });
  };
  const testiDelKit = { descrizione: brand.descrizione, mission: brand.mission, identita_core: brand.identita_core };
  const ignoraVoce = (v: FraseDaRiscrivere) => setIgnorate((prev) => new Set(prev).add(`${v.campo}|${v.frase}`));
  // Persona «Io» con CTA scritte al plurale («Chiamaci», «il nostro trattamento»).
  const ctaAlPlurale = brand.persona_scrittura === 'io' ? brand.cta_suggerite.filter((c) => eAlPlurale(c)) : [];
  // Revisione 15: l'esempio del tono è della professione scelta nel Kit.
  const tono = esempioTono(brand.tono_voce, chiDelBrand(brand).esempi);

  const tabs = [
    { id: 'brand' as const, label: 'Brand Kit' },
    { id: 'gallery' as const, label: 'Galleria' },
    { id: 'preferences' as const, label: 'Preferenze' },
  ];

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6" key={brand.id || 'brand'}>
      {cambioBrand && (
        <div className="rounded-xl p-3 mb-4 space-y-2" role="alert" data-testid="cambio-brand"
          style={{ backgroundColor: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.45)' }}>
          <p className="text-[12px] font-semibold" style={{ color: 'var(--ink)' }}>
            Hai scelto un altro brand dal menu, ma qui ci sono modifiche non salvate di «{brand.nome_business || 'questo brand'}».
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={saving}
              onClick={async () => { const id = cambioBrand; if (await handleSave()) void caricaBrand(id); }}
              className="text-[11px] font-bold px-3 py-1.5 rounded-lg text-white disabled:opacity-50" style={{ backgroundColor: 'var(--viola)', border: 'none', cursor: 'pointer' }}>
              Salva e passa all'altro brand
            </button>
            <button type="button" disabled={saving}
              onClick={() => { void caricaBrand(cambioBrand); }}
              className="text-[11px] font-semibold px-3 py-1.5 rounded-lg" style={{ backgroundColor: 'transparent', color: 'var(--ink2)', border: '1px solid var(--line)', cursor: 'pointer' }}>
              Passa senza salvare
            </button>
          </div>
        </div>
      )}
      {/* Tab bar */}
      <div className="flex gap-0 mb-8" role="tablist" aria-label="Sezioni del brand" style={{ borderBottom: '1.5px solid var(--line)' }}>
        {tabs.map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            onClick={() => setActiveTab(t.id)}
            className="px-5 pb-3 pt-1 text-[13px] font-semibold relative"
            style={{
              color: activeTab === t.id ? 'var(--viola)' : 'var(--ink3)',
              background: 'transparent', border: 'none', cursor: 'pointer',
            }}
          >
            {t.label}
            {activeTab === t.id && <span className="absolute bottom-[-1.5px] left-0 right-0 h-[2px] rounded-t" style={{ backgroundColor: 'var(--viola)' }} />}
          </button>
        ))}
      </div>

      {/* ══════════════════════════════════════════ */}
      {/* TAB: Brand Kit */}
      {/* ══════════════════════════════════════════ */}
      {activeTab === 'brand' && (
        <div className="space-y-8">
          {preApply && (
            <div className="rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-2" data-testid="undo-banner"
              style={{ backgroundColor: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.4)' }}>
              <p className="text-[12px] flex-1" style={{ color: 'var(--ink)' }}>
                {preApply.messaggio || `Hai portato nel modulo ${preApply.label}. Non è ancora salvato.`}
              </p>
              <button type="button" onClick={undoApply}
                className="text-[11px] font-bold px-3 py-1.5 rounded-lg flex-shrink-0"
                style={{ backgroundColor: 'transparent', color: '#b45309', border: '1px solid #b45309', cursor: 'pointer' }}>
                ← Torna a com'era
              </button>
            </div>
          )}
          {/* Title */}
          <div>
            <h1 className="text-2xl font-black mb-1" style={{ color: 'var(--ink)', letterSpacing: '-0.5px' }}>
              Profilo del Brand di {brand.nome_business || 'Il tuo Studio'}
            </h1>
            <p className="text-[13px]" style={{ color: 'var(--ink3)' }}>
              Mantieni questa sezione aggiornata per ricevere post sempre coerenti con la tua professione, identità, servizi e clienti.
            </p>
          </div>

          <FrasiDaRiscrivere voci={gialleDi('descrizione', 'mission', 'identita_core', 'servizi', 'vantaggi_competitivi')} onApplica={applicaVoce} onIgnora={ignoraVoce} brandId={brand.id} testi={testiDelKit} />

          {/* Panoramica */}
          <div className="rounded-2xl p-4 sm:p-6 space-y-5" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
            <h2 className="text-lg font-black" style={{ color: 'var(--ink)' }}>Panoramica del Brand</h2>

            {/* A 390 px il logo va sopra e il nome ha tutta la larghezza (revisione v5). */}
            <div className="flex flex-col sm:flex-row gap-4 sm:gap-6">
              <div className="flex-shrink-0 self-start">
                <p className="text-[10px] text-center mb-1" style={{ color: 'var(--ink3)' }}>Logo</p>
                <SinglePhotoUpload url={brand.logo_url} onChange={v => update('logo_url', v)} autoCleanBackground removeLabel="Togli il logo" />
              </div>
              <div className="flex-1 min-w-0 space-y-4">
                <EditableField label="Nome Business" htmlFor={`${idCampo}-nome`}>
                  <NomeStudioField id={`${idCampo}-nome`} value={brand.nome_business} onChange={v => update('nome_business', v)} />
                </EditableField>

                <ProfessionSelect
                  value={chosenProfession}
                  custom={brand.professione_custom}
                  signals={professionSignals}
                  onChange={(professione, professione_custom) => {
                    setBrand(prev => ({ ...prev, professione, professione_custom }));
                    setHasChanges(true);
                  }}
                />

                {brand.id && user && (
                  <BrandSitesCard
                    brandId={brand.id}
                    userId={user.id}
                    onPrimaryChange={handlePrimaryChange}
                    onAnalyze={analyzeSite}
                    analyzingId={analyzingSiteId}
                    refreshKey={refreshKey}
                  />
                )}
                {domandaSito && (
                  <div className="rounded-xl p-3 space-y-2" role="alert" data-testid="domanda-sito"
                    style={{ backgroundColor: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.45)' }}>
                    <p className="text-[12px] font-semibold" style={{ color: 'var(--ink)' }}>
                      Il sito principale ora è {domandaSito.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}. Nel Brand Kit ci sono ancora il logo e i testi {domandaSito.prima ? `di ${domandaSito.prima.replace(/^https?:\/\//, '').replace(/\/$/, '')}` : 'di prima'}. Li tieni?
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--ink2)' }}>
                      Se li togli si svuotano logo, nome, descrizione, mission, identità, servizi, target, vantaggi, temi, call to action, categorie, città e fatti dello studio. Colori, caratteri, foto e preferenze restano. Niente è salvato finché non premi «Salva modifiche».
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={togliDatiDelSito}
                        className="text-[11px] font-bold px-3 py-1.5 rounded-lg" style={{ backgroundColor: 'transparent', color: '#b45309', border: '1px solid #b45309', cursor: 'pointer' }}>
                        Togli logo e testi
                      </button>
                      <button type="button" onClick={() => setDomandaSito(null)}
                        className="text-[11px] font-bold px-3 py-1.5 rounded-lg" style={{ backgroundColor: 'transparent', color: 'var(--ink2)', border: '1px solid var(--line)', cursor: 'pointer' }}>
                        Tieni logo e testi
                      </button>
                    </div>
                  </div>
                )}

                <EditableField label="Descrizione" htmlFor={`${idCampo}-descrizione`} avviso={gialleDi('descrizione').length > 0}>
                  <Textarea id={`${idCampo}-descrizione`} value={brand.descrizione} onChange={e => update('descrizione', e.target.value)} rows={3} className="text-sm" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 9 }} />
                </EditableField>
              </div>
            </div>

            {/* Categorie */}
            <div className="pt-2 space-y-2">
              <label className="text-[10px] font-black uppercase block" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>Categorie</label>
              <div className="flex flex-wrap gap-1.5">
                {brand.categorie.length === 0 && (
                  <span className="text-[11px]" style={{ color: 'var(--ink3)' }}>Nessuna categoria: aggiungine dai suggerimenti o scrivila tu.</span>
                )}
                {brand.categorie.map(cat => (
                  <span key={cat} className="inline-flex items-center gap-1 text-[11px] font-medium pl-3 pr-1 py-1 rounded-full"
                    style={{ border: '1px solid var(--viola)', backgroundColor: 'var(--viola-dim)', color: 'var(--viola)' }}>
                    {cat}
                    <button type="button" title="Togli categoria" aria-label={`Togli la categoria «${cat}»`} onClick={() => update('categorie', brand.categorie.filter(c => c !== cat))}
                      className="rounded-full p-0.5" style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--viola)' }}>
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              {categorieSuggerite.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-semibold mr-1" style={{ color: 'var(--ink3)' }}>
                    {etichettaProfessione ? `Suggerite per ${etichettaProfessione}:` : 'Suggerite:'}
                  </span>
                  {categorieSuggerite.map(cat => (
                    <button key={cat} onClick={() => update('categorie', [...brand.categorie, cat])}
                      className="inline-flex items-center gap-1 text-[11px] font-medium px-3 py-1 rounded-full transition-all"
                      style={{ border: '1px dashed var(--line)', backgroundColor: 'transparent', color: 'var(--ink3)', cursor: 'pointer' }}>
                      <Plus className="h-3 w-3" /> {cat}
                    </button>
                  ))}
                </div>
              )}
              <div className="max-w-sm">
                <TagInput tags={[]} nome="Categorie" onChange={v => { const nuova = (v[0] || '').trim(); if (nuova && !brand.categorie.includes(nuova)) update('categorie', [...brand.categorie, nuova]); }} placeholder="Scrivi una categoria tua e premi Invio" />
              </div>
            </div>
          </div>

          {/* Colori + Tipografia */}
          <div className="grid grid-cols-2 gap-6">
            <div className="rounded-2xl p-6 space-y-4" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4" style={{ color: 'var(--ink3)' }} />
                <h2 className="text-[14px] font-bold" style={{ color: 'var(--ink)' }}>Colori del Brand</h2>
              </div>
              <ColorField label="Primario" sublabel="Colore principale" value={brand.colore_primario} onChange={v => update('colore_primario', v)} />
              <ColorField label="Secondario" sublabel="Accento" value={brand.colore_secondario} onChange={v => update('colore_secondario', v)} />
              <ColorField label="Terziario" sublabel="Sfondo/testo" value={brand.colore_terziario} onChange={v => update('colore_terziario', v)} />
            </div>

            <div className="rounded-2xl p-6 space-y-4" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
              <div className="flex items-center gap-2">
                <Type className="h-4 w-4" style={{ color: 'var(--ink3)' }} />
                <h2 className="text-[14px] font-bold" style={{ color: 'var(--ink)' }}>Tipografia</h2>
              </div>
              <div>
                <label id={`${idCampo}-font-titoli`} className="text-[10px] font-black uppercase mb-1.5 block" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>Font Intestazioni</label>
                <Select value={brand.font_intestazioni} onValueChange={v => update('font_intestazioni', v)}>
                  <SelectTrigger aria-labelledby={`${idCampo}-font-titoli`} className="h-12 text-base" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 9, fontFamily: brand.font_intestazioni }}><SelectValue /></SelectTrigger>
                  <SelectContent>{FONT_OPTIONS.map(f => <SelectItem key={f} value={f} style={{ fontFamily: f }}>{f}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <label id={`${idCampo}-font-testo`} className="text-[10px] font-black uppercase mb-1.5 block" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>Font Body</label>
                <Select value={brand.font_body} onValueChange={v => update('font_body', v)}>
                  <SelectTrigger aria-labelledby={`${idCampo}-font-testo`} className="h-12 text-base" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 9, fontFamily: brand.font_body }}><SelectValue /></SelectTrigger>
                  <SelectContent>{FONT_OPTIONS.map(f => <SelectItem key={f} value={f} style={{ fontFamily: f }}>{f}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Stile sfondo post */}
          <div className="rounded-2xl p-6 space-y-4" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
            <div className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4" style={{ color: 'var(--ink3)' }} />
              <h2 className="text-[14px] font-bold" style={{ color: 'var(--ink)' }}>Stile sfondo post</h2>
            </div>
            <p className="text-[12px]" style={{ color: 'var(--ink3)' }}>
              Sfondo grafico professionale applicato a ogni post di questo brand.
            </p>

            <div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                {/* None */}
                <button
                  type="button"
                  aria-pressed={!brand.post_template_id || brand.post_template_id === POST_TEMPLATE_NONE}
                  aria-label="Sfondo: nessuno"
                  onClick={() => update('post_template_id', POST_TEMPLATE_NONE)}
                  className="aspect-[1080/1350] rounded-md flex items-center justify-center transition-all"
                  style={{
                    border: (!brand.post_template_id || brand.post_template_id === POST_TEMPLATE_NONE) ? '2px solid var(--rosa)' : '1px solid var(--line)',
                    backgroundColor: '#ffffff',
                    cursor: 'pointer',
                  }}
                >
                  <span className="text-[10px]" style={{ color: 'var(--ink3)' }}>Nessuno</span>
                </button>
                {/* Random */}
                <button
                  type="button"
                  aria-pressed={brand.post_template_id === POST_TEMPLATE_RANDOM}
                  aria-label="Sfondo: casuale"
                  onClick={() => update('post_template_id', POST_TEMPLATE_RANDOM)}
                  className="aspect-[1080/1350] rounded-md flex items-center justify-center transition-all"
                  style={{
                    border: brand.post_template_id === POST_TEMPLATE_RANDOM ? '2px solid var(--rosa)' : '1px solid var(--line)',
                    backgroundColor: 'var(--viola-dim)',
                    cursor: 'pointer',
                  }}
                >
                  <span className="text-[10px] font-bold" style={{ color: 'var(--viola)' }}>🎲<br />Casuale</span>
                </button>
                {/* Templates */}
                {POST_TEMPLATES.map((tpl) => {
                  const active = brand.post_template_id === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      aria-pressed={active}
                      aria-label={`Sfondo: ${tpl.name}`}
                      onClick={() => update('post_template_id', tpl.id)}
                      title={`${tpl.name} — ${tpl.description}`}
                      className="aspect-[1080/1350] rounded-md overflow-hidden relative transition-all"
                      style={{
                        border: active ? '2px solid var(--rosa)' : '1px solid var(--line)',
                        cursor: 'pointer',
                      }}
                    >
                      <PostTemplateOverlay
                        templateId={tpl.id}
                        colors={{
                          primary: brand.colore_primario || '#554697',
                          secondary: brand.colore_secondario || '#E6007E',
                          terziario: brand.colore_terziario || '#1a1a2e',
                        }}
                      />
                      <div style={{
                        position: 'absolute', bottom: 0, left: 0, right: 0,
                        padding: '4px 6px', fontSize: 9, fontWeight: 700,
                        background: 'rgba(255,255,255,0.85)',
                        color: 'var(--ink)',
                        textAlign: 'center',
                        zIndex: 2,
                      }}>
                        {tpl.name}
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] mt-2" style={{ color: 'var(--ink3)' }}>
                "Casuale" sceglie un template diverso a ogni slide. "Nessuno" lascia lo sfondo bianco.
              </p>
            </div>
          </div>

          {/* Posizionamento e Identità */}
          <div className="rounded-2xl p-6 space-y-4" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black" style={{ color: 'var(--ink)' }}>Posizionamento e Identità</h2>
              <Pencil className="h-3.5 w-3.5" style={{ color: 'var(--ink3)' }} aria-hidden="true" />
            </div>
            {/* Revisione v6: la Mission ha il suo campo. Prima «Identità Core» mostrava
                la Mission quando era vuoto, e svuotarlo non la toglieva mai. */}
            <EditableField label="Mission" htmlFor={`${idCampo}-mission`} avviso={gialleDi('mission').length > 0}>
              <Textarea id={`${idCampo}-mission`} value={brand.mission} onChange={e => update('mission', e.target.value)} rows={3} className="text-sm" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 9 }} placeholder="Perché lo studio fa questo lavoro, in una o due frasi." />
            </EditableField>
            <EditableField label="Identità Core" htmlFor={`${idCampo}-identita`} avviso={gialleDi('identita_core').length > 0}>
              <Textarea id={`${idCampo}-identita`} value={brand.identita_core} onChange={e => update('identita_core', e.target.value)} rows={4} className="text-sm" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 9 }} placeholder="Descrivi cosa rende unico il tuo studio..." />
            </EditableField>
            <EditableField label="Servizi offerti" htmlFor={`${idCampo}-servizi`} avviso={gialleDi('servizi').length > 0}>
              <TagInput id={`${idCampo}-servizi`} nome="Servizi offerti" gialle={frasiGialle('servizi')} tags={brand.servizi} onChange={v => update('servizi', v)} placeholder="Aggiungi servizio" />
            </EditableField>
            <EditableField label="Target (pazienti / clienti)" htmlFor={`${idCampo}-target`}>
              <Input id={`${idCampo}-target`} value={brand.target_pazienti} onChange={e => update('target_pazienti', e.target.value)} className="text-sm" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 9 }} />
            </EditableField>
            <EditableField label="Città / Località" htmlFor={`${idCampo}-citta`}>
              <Input id={`${idCampo}-citta`} value={brand.citta || ''} onChange={e => update('citta', e.target.value)} placeholder="es. Milano" className="text-sm" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 9 }} />
            </EditableField>
            <EditableField label="Vantaggi competitivi" htmlFor={`${idCampo}-vantaggi`} avviso={gialleDi('vantaggi_competitivi').length > 0}>
              <TagInput id={`${idCampo}-vantaggi`} nome="Vantaggi competitivi" gialle={frasiGialle('vantaggi_competitivi')} tags={brand.vantaggi_competitivi} onChange={v => update('vantaggi_competitivi', v)} placeholder="Aggiungi vantaggio" />
            </EditableField>
            <EditableField label="Fatti dello studio" htmlFor={`${idCampo}-fatti`}>
              <p id={`${idCampo}-fatti-aiuto`} className="text-[11px] mb-2" style={{ color: 'var(--ink3)' }}>
                Le cose vere e concrete dello studio: quanto dura la prima visita, come si prenota, orari, dove si parcheggia.
                Sono gli unici numeri sullo studio che i post possono citare: quello che non scrivi qui, lo strumento non lo inventa.
              </p>
              <Textarea
                id={`${idCampo}-fatti`}
                aria-describedby={`${idCampo}-fatti-aiuto`}
                value={brand.fatti_studio || ''}
                onChange={e => update('fatti_studio', e.target.value)}
                rows={3}
                placeholder="es. La prima visita dura 50 minuti. Si prenota al telefono o su WhatsApp. Aperti dal lunedì al venerdì, 8-20."
                className="text-sm"
                style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 9 }}
              />
            </EditableField>
          </div>
          {brand.id && (
            <BrandVersionsCard brandId={brand.id} current={brand as any} onRestore={restoreVersion} refreshKey={refreshKey} />
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════ */}
      {/* TAB: Galleria */}
      {/* ══════════════════════════════════════════ */}
      {activeTab === 'gallery' && (
        <div className="space-y-8">
          <p className="text-[13px]" style={{ color: 'var(--ink3)' }}>
            Qui ci sono le foto che lo strumento usa per i tuoi post e le tue storie. Di base entrano solo quando c'entrano col contenuto;
            con l'opzione «usa prima le mie foto, sempre» entrano in ogni slide. Per non farle sgranare, carica foto di almeno 1080 pixel sul lato corto.
          </p>

          {/* Un elenco solo: le foto per post e storie e le immagini per lo stile (revisione v4) */}
          <div className="rounded-2xl p-6" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
            <BrandPhotoGallery
              brandId={brand.id || null}
              immaginiStile={brand.gallery_photos}
              onImmaginiStile={v => update('gallery_photos', v)}
            />
            <FotoPrimaSwitch brandId={brand.id || null} />
          </div>

          {/* Avatar */}
          <div className="rounded-2xl p-6" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
            <div className="flex items-center gap-2 mb-2">
              <User2 className="h-4 w-4" style={{ color: 'var(--ink3)' }} aria-hidden="true" />
              <h2 className="text-[14px] font-bold" style={{ color: 'var(--ink)' }}>Avatar</h2>
            </div>
            <p className="text-[12px] mb-4" style={{ color: 'var(--ink3)' }}>
              Foto a mezzo busto col volto ben visibile. Serve all'analisi dello stile quando crei il template
              (colori, atmosfera) e non viene mai usata per generare immagini della tua persona. Se accendi
              «Usa prima le mie foto, sempre», questa foto, così com'è, va sulla copertina dei caroselli.
            </p>
            <SinglePhotoUpload url={brand.avatar_url} onChange={v => update('avatar_url', v)} shape="circle" />
          </div>

          {/* Location */}
          <div className="rounded-2xl p-6" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
            <div className="flex items-center gap-2 mb-2">
              <MapPin className="h-4 w-4" style={{ color: 'var(--ink3)' }} />
              <h2 className="text-[14px] font-bold" style={{ color: 'var(--ink)' }}>Location</h2>
            </div>
            <p className="text-[12px] mb-4" style={{ color: 'var(--ink3)' }}>
              Foto degli interni, preferibilmente senza persone (max 3). Servono SOLO all'analisi dello stile quando
              crei il template: non vengono usate per generare immagini sintetiche dei tuoi spazi.
            </p>
            <PhotoGrid nome="foto degli interni" photos={brand.location_photos} onChange={v => update('location_photos', v)} max={3} />
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════ */}
      {/* TAB: Preferenze */}
      {/* ══════════════════════════════════════════ */}
      {activeTab === 'preferences' && (
        <div className="space-y-8">
          {/* Preferenze contenuti */}
          <div className="rounded-2xl p-6 space-y-5" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black" style={{ color: 'var(--ink)' }}>Preferenze per i Contenuti</h2>
              <Pencil className="h-3.5 w-3.5" style={{ color: 'var(--ink3)' }} aria-hidden="true" />
            </div>

            <FrasiDaRiscrivere voci={gialleDi('cta_suggerite', 'temi_chiave')} onApplica={applicaVoce} onIgnora={ignoraVoce} brandId={brand.id} />

            <EditableField label="Temi Chiave" htmlFor={`${idCampo}-temi`} avviso={gialleDi('temi_chiave').length > 0}>
              <TagInput id={`${idCampo}-temi`} nome="Temi chiave" gialle={frasiGialle('temi_chiave')} tags={brand.temi_chiave} onChange={v => update('temi_chiave', v)} placeholder="Aggiungi tema" />
              {/* Revisione 16 (note v9): per un centro, un tema per ogni servizio del Kit:
                  senza, le storie senza argomento non parlano mai di quelle specialità. */}
              {effectiveProfession === 'poliambulatorio' && temiMancanti.length > 0 && (
                <div role="note" data-testid="temi-dai-servizi" className="mt-2 rounded-lg p-2.5 text-[11px]" style={{ backgroundColor: 'var(--viola-dim)', color: 'var(--ink2)' }}>
                  Le storie e i contenuti senza argomento partono dai Temi chiave. Fra i temi mancano questi servizi del centro: {temiMancanti.slice(0, 6).join(', ')}{temiMancanti.length > 6 ? ` e altri ${temiMancanti.length - 6}` : ''}.
                  <button
                    type="button"
                    onClick={() => update('temi_chiave', [...(brand.temi_chiave || []), ...temiMancanti])}
                    className="ml-2 font-bold"
                    style={{ color: 'var(--viola)', background: 'transparent', border: 'none', padding: 0, cursor: 'pointer' }}
                  >
                    {temiMancanti.length === 1 ? 'Aggiungi il tema' : `Aggiungi ${temiMancanti.length} temi`}
                  </button>
                </div>
              )}
            </EditableField>

            <EditableField label="Call to Action" htmlFor={`${idCampo}-cta`} avviso={gialleDi('cta_suggerite').length > 0 || ctaAlPlurale.length > 0}>
              <TagInput id={`${idCampo}-cta`} nome="Call to action" gialle={[...frasiGialle('cta_suggerite'), ...ctaAlPlurale]} tags={brand.cta_suggerite} onChange={v => update('cta_suggerite', v)} placeholder="Aggiungi CTA" />
            </EditableField>
            {ctaAlPlurale.length > 0 && !ctaSingolareChiusa && (
              <CtaAlSingolare cta={ctaAlPlurale}
                onConferma={() => {
                  update('cta_suggerite', brand.cta_suggerite.map((c) => alSingolare(c)));
                  toast({ title: 'CTA riscritte al singolare', description: 'Premi «Salva modifiche» per tenerle.' });
                }}
                onLascia={() => setCtaSingolareChiusa(true)} />
            )}

            <EditableField label="Cose da non dire" htmlFor={`${idCampo}-da-non-dire`}>
              <p className="text-[11px] mb-2" style={{ color: 'var(--ink3)' }}>
                Parole, frasi o promesse che non devono comparire in post, storie, script e copioni (es. «low cost», «metodo esclusivo»).
                Le promesse sanitarie sono già escluse per tutti: guarigione, risultati garantiti o duraturi, «senza farmaci», sintomi che spariscono, tempi o numero di sedute promessi.
              </p>
              <TagInput id={`${idCampo}-da-non-dire`} nome="Cose da non dire" tags={brand.parole_da_evitare} onChange={v => update('parole_da_evitare', v)} placeholder="Aggiungi parola o frase" />
            </EditableField>
          </div>

          {/* Campi del metodo contenuti (parole dei pazienti, contrarian take) */}
          <MetodoContenutiCard
            professione={chosenProfession}
            frasi={brand.frasi_pazienti || []}
            convinzione={brand.convinzione_da_ribaltare || ''}
            profilo={brand.profilo_detestato || ''}
            onChange={(campo, valore) => update(campo, valore)}
          />

          {/* Tono di voce */}
          <div className="rounded-2xl p-6 space-y-4" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
            <h2 id={`${idCampo}-tono`} className="text-lg font-black" style={{ color: 'var(--ink)' }}>Tono di voce</h2>
            <Select value={brand.tono_voce} onValueChange={v => update('tono_voce', v)}>
              <SelectTrigger aria-labelledby={`${idCampo}-tono`} className="h-10 text-sm" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 9 }}><SelectValue /></SelectTrigger>
              <SelectContent>{TONO_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
            {/* Cosa cambia davvero nei testi con questo tono: le regole e una frase d'esempio. */}
            <div className="rounded-xl p-3 space-y-1.5" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)' }} data-testid="esempio-tono">
              <div className="text-[11px] font-bold" style={{ color: 'var(--ink2)' }}>Con questo tono i testi seguono queste regole:</div>
              <ul className="text-[12px] list-disc pl-5" style={{ color: 'var(--ink2)' }}>
                {tono.regole.map((r) => <li key={r}>{r}</li>)}
              </ul>
              <div className="text-[12px]" style={{ color: 'var(--ink)' }}>
                <span className="font-semibold">Esempio: </span><em>«{tono.esempio}»</em>
              </div>
              {/* Revisione v5 (02/12/2026): l'esempio finiva pari pari nei contenuti. */}
              <p className="text-[11px]" style={{ color: 'var(--ink3)' }} data-testid="esempio-tono-nota">
                Questa frase serve solo a farti vedere lo stile. Il generatore non la riceve: gli arrivano altri esempi, solo come stile e con il divieto di copiarne le parole. Se una frase d'esempio compare uguale in un testo, il semaforo la segnala.
              </p>
            </div>
          </div>

          {/* Persona di scrittura */}
          <div className="rounded-2xl p-6 space-y-3" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
            <h2 id={`${idCampo}-persona`} className="text-lg font-black" style={{ color: 'var(--ink)' }}>Persona di scrittura</h2>
            <div role="radiogroup" aria-labelledby={`${idCampo}-persona`} className="space-y-3">
            {PERSONA_OPTIONS.map(o => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={brand.persona_scrittura === o.value}
                onClick={() => { update('persona_scrittura', o.value); if (o.value === 'io') setCtaSingolareChiusa(false); }}
                className="w-full text-left p-3 rounded-xl text-sm transition-all"
                style={{
                  border: brand.persona_scrittura === o.value ? '2px solid var(--viola)' : '1px solid var(--line)',
                  backgroundColor: brand.persona_scrittura === o.value ? 'var(--viola-dim)' : 'var(--bg)',
                  color: 'var(--ink)',
                  cursor: 'pointer',
                  fontWeight: brand.persona_scrittura === o.value ? 600 : 400,
                }}
              >
                <span className="inline-flex items-center gap-2">
                  <span style={{
                    width: 16, height: 16, borderRadius: '50%',
                    border: brand.persona_scrittura === o.value ? '5px solid var(--viola)' : '2px solid var(--line)',
                    display: 'inline-block',
                  }} />
                  {o.label}
                </span>
              </button>
            ))}
            </div>
          </div>

          {/* Pubblicazione automatica */}
          <div className="rounded-2xl p-6" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
            <h2 className="text-lg font-black mb-2" style={{ color: 'var(--ink)' }}>Pubblicazione</h2>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[14px] font-bold" style={{ color: 'var(--ink)' }}>Pubblicazione automatica</div>
                <div className="text-[12px]" style={{ color: 'var(--ink3)' }}>Connetti almeno un account social per abilitare.</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={!!brand.pubblicazione_automatica}
                aria-label="Pubblicazione automatica"
                onClick={() => update('pubblicazione_automatica', !brand.pubblicazione_automatica)}
                style={{
                  width: 44, height: 24, borderRadius: 12, padding: 2,
                  backgroundColor: brand.pubblicazione_automatica ? 'var(--viola)' : 'var(--line)',
                  border: 'none', cursor: 'pointer', transition: 'background-color 0.2s',
                  display: 'flex', alignItems: 'center',
                }}
              >
                <span style={{
                  width: 20, height: 20, borderRadius: '50%', backgroundColor: '#fff',
                  transition: 'transform 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                  transform: brand.pubblicazione_automatica ? 'translateX(20px)' : 'translateX(0)',
                }} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Risultato della rianalisi di un sito: confronto campo per campo */}
      <SiteAnalysisDialog
        result={domandaSito ? null : siteResult}
        current={brand}
        onCancel={() => { setSiteResult(null); setAnalyzedSite(null); }}
        onApply={applyAnalysis}
        avviso={siteResult && (
          // Studi con più professioni (note v6, priorità 3): non sono nella
          // prima consegna, lo si dice qui, una volta.
          <AvvisoPiuProfessioni
            esito={piuProfessioni([siteResult.profile, brand], { professionisti: siteResult.professionisti, professione: effectiveProfession })}
            professione={effectiveProfession}
            professioneCustom={brand.professione_custom}
            chiave={brand.id || 'kit'}
          />
        )}
      />

      {/* Barra di salvataggio fissa in basso, visibile appena c'è una modifica
          (prima stava solo in fondo alla pagina: «sticky» non teneva). */}
      {hasChanges && <div aria-hidden="true" style={{ height: 88 }} />}
      {hasChanges && (
        <div className="fixed bottom-4 left-4 right-4 md:left-[236px] z-30" role="region" aria-label="Modifiche non salvate">
        <div className="max-w-4xl mx-auto flex gap-2 items-center rounded-2xl p-2" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)', boxShadow: '0 8px 30px rgba(0,0,0,0.12)' }}>
          <span className="hidden sm:block text-[12px] font-semibold px-2" style={{ color: 'var(--ink2)' }}>Modifiche non salvate</span>
          <button
            onClick={discardChanges}
            disabled={saving}
            type="button"
            className="flex-shrink-0 flex items-center justify-center gap-1.5 text-[12px] font-bold uppercase py-3 px-4 rounded-xl disabled:opacity-50"
            style={{ backgroundColor: 'var(--surface)', color: 'var(--ink2)', border: '1px solid var(--line)', cursor: 'pointer' }}
          >
            <X className="h-4 w-4" aria-hidden="true" /> Annulla modifiche
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            type="button"
            className="flex-1 flex items-center justify-center gap-2 text-[13px] font-black uppercase py-3 rounded-xl text-white disabled:opacity-50"
            style={{ backgroundColor: 'var(--rosa)', border: 'none', cursor: 'pointer', letterSpacing: '0.5px', boxShadow: '0 4px 20px rgba(230,0,126,0.3)' }}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salva modifiche
          </button>
        </div>
        </div>
      )}
    </div>
  );
};

export default BrandPage;
