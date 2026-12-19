import React, { useState, useEffect } from 'react';
import { cleanWebsiteUrl } from '@/utils/url';
import { siteGroundedColors } from '@/lib/siteColors';
import { sembraInstagram, nomeUtenteInstagram } from '@/lib/brand/instagramProfile';
import { COLORI_PARTENZA } from '@/lib/brand/skipGenesis';
import { checkBrandGate, type BrandGate } from '@/lib/brandGate';
import AccountStrip from '@/components/AccountStrip';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Globe, Instagram, X, Plus, CheckCircle2 } from 'lucide-react';
import { BrandProfile, EMPTY_BRAND, TONO_OPTIONS, PERSONA_OPTIONS, categorieOptionsFor } from '@/types/brand';
import { detectProfession, getProfession, isProfessionId } from '@/lib/brand/profession';
import { kitSenzaPromesse } from '@/lib/brand/kitPulito';
import { risultatoAnalisi, haPiuSedi, ETICHETTA_PERSONA } from '@/lib/analisiSito';
import { contattiPerSede, fattiDalSito, fattiCambiandoSede, type ContattiSito, type SedeSito } from '@/lib/brand/datiDelSito';
import SceltaSede from '@/components/brand/SceltaSede';
import { analizzaIlBrand } from '@/services/siteAnalysis';
import logo from '@/assets/logo-fisioaccordo.png';
import SinglePhotoUpload from '@/components/brand/SinglePhotoUpload';
import ProfessionSelect from '@/components/brand/ProfessionSelect';
import AvvisoPiuProfessioni from '@/components/brand/AvvisoPiuProfessioni';
import { piuProfessioni, spostaAvvisoChiuso } from '@/lib/piuProfessioni';
import { messaggioErrore } from '@/lib/errors';

const LOADING_MESSAGES = [
  "Sto visitando il tuo sito o il tuo profilo...",
  "Sto leggendo i tuoi servizi...",
  "Sto capendo che professione fai e a chi ti rivolgi...",
  "Sto raccogliendo l'identità del tuo brand...",
  "Sto costruendo il tuo profilo...",
];

/* ── Tag Input Component ── */
const TagInput: React.FC<{
  label: string;
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  suggestions?: string[];
}> = ({ label, tags, onChange, placeholder, suggestions }) => {
  const [input, setInput] = useState('');

  const addTag = (tag: string) => {
    const trimmed = tag.trim();
    if (trimmed && !tags.includes(trimmed)) {
      onChange([...tags, trimmed]);
    }
    setInput('');
  };

  return (
    <div>
      <label className="block text-[10px] font-black uppercase mb-1.5" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>
        {label}
      </label>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {tags.map((tag, i) => (
          <Badge key={i} variant="secondary" className="text-[11px] pl-2 pr-1 py-0.5 gap-1">
            {tag}
            <button onClick={() => onChange(tags.filter((_, j) => j !== i))} className="hover:text-red-500">
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
      </div>
      <div className="flex gap-1.5">
        <Input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(input); } }}
          placeholder={placeholder || 'Aggiungi e premi Invio'}
          className="text-xs h-8"
          style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: '8px' }}
        />
        <button
          onClick={() => addTag(input)}
          disabled={!input.trim()}
          className="px-2 h-8 rounded-lg text-xs font-bold disabled:opacity-30"
          style={{ backgroundColor: 'var(--viola-dim)', color: 'var(--viola)', border: 'none', cursor: 'pointer' }}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
      {suggestions && suggestions.length > 0 && tags.length === 0 && (
        <div className="flex flex-wrap gap-1 mt-1.5">
          {suggestions.filter(s => !tags.includes(s)).slice(0, 5).map((s, i) => (
            <button
              key={i}
              onClick={() => addTag(s)}
              className="text-[10px] px-2 py-0.5 rounded-full"
              style={{ backgroundColor: 'var(--viola-dim)', color: 'var(--viola)', border: 'none', cursor: 'pointer' }}
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/** Il tono proposto dall'analisi ("empatico e motivazionale"...) ricondotto alle 4 opzioni del menu. */
function normalizeTono(raw: unknown): string {
  const t = String(raw || '').toLowerCase();
  if (TONO_OPTIONS.some(o => o.value === t)) return t;
  if (t.includes('empat') || t.includes('caldo') || t.includes('accogl')) return 'empatico';
  if (t.includes('inform') || t.includes('amichev') || t.includes('colloq')) return 'informale';
  if (t.includes('tecnic') || t.includes('scientif')) return 'tecnico';
  return 'professionale';
}

/* ── Main Onboarding Component ── */
const Onboarding = () => {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [url, setUrl] = useState('');
  // Chi non ha un sito (o non lo vuole dare) parte dal profilo Instagram.
  const [fonte, setFonte] = useState<'sito' | 'instagram'>('sito');
  // Nel campo Instagram la @ e gia scritta: si tiene solo il nome. Se
  // qualcuno incolla il link del profilo, lo trasformiamo subito nel nome.
  const scriviNomeInstagram = (valore: string) => {
    const t = valore.trim();
    if (sembraInstagram(t) && !t.startsWith('@')) {
      const nome = nomeUtenteInstagram(t);
      if (nome) { setUrl(nome); return; }
    }
    setUrl(valore.replace(/^\s*@+/, '').replace(/\s+/g, ''));
  };
  const [nuovaCategoria, setNuovaCategoria] = useState('');
  const [loadingMsgIndex, setLoadingMsgIndex] = useState(0);
  const [brand, setBrand] = useState<BrandProfile>({ ...EMPTY_BRAND });
  const [saving, setSaving] = useState(false);
  // Revisione v6: cosa ho cambiato dal sito (frasi riscritte) e perché la persona è quella.
  const [noteAnalisi, setNoteAnalisi] = useState<string[]>([]);
  const [motivoPersona, setMotivoPersona] = useState('');
  // Professionisti con nome sul sito: con più professioni vicine (fisioterapia e
  // osteopatia) dicono che lo studio ne ha più d'una (avviso, note v6 priorità 3).
  const [professionistiSito, setProfessionistiSito] = useState(0);
  // Catene e centri con più sedi (19/12/2026): le sedi lette dal sito, quella
  // scelta e i contatti del sito da cui si ricavano quelli della sede.
  const [sediSito, setSediSito] = useState<{ sedi: SedeSito[]; scelta: number | null; contatti: ContattiSito } | null>(null);

  // ?new=1 → adding a secondary brand (skip "already has brand" redirect)
  const isNewBrandMode = typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('new') === '1';

  // Revisione v6 (03/12/2026): la bozza del «nuovo brand» era una sola per
  // tutti i brand nuovi. Un secondo brand lasciato a metà tornava fuori col
  // terzo, con logo e testi dell'altro studio. Ora ogni brand nuovo ha la sua
  // bozza, legata a questa pagina (?bozza=… nell'indirizzo, così si ritrova
  // anche ricaricando).
  const [bozzaId] = useState(() => {
    if (!isNewBrandMode || typeof window === 'undefined') return '';
    const b = new URLSearchParams(window.location.search).get('bozza') || '';
    return /^[a-z0-9]{6,24}$/i.test(b) ? b : Math.random().toString(36).slice(2, 12);
  });
  useEffect(() => {
    if (!bozzaId || typeof window === 'undefined') return;
    const p = new URLSearchParams(window.location.search);
    if (p.get('bozza') === bozzaId) return;
    p.set('bozza', bozzaId);
    window.history.replaceState(window.history.state, '', `${window.location.pathname}?${p.toString()}`);
  }, [bozzaId]);

  // Auth guard
  useEffect(() => {
    if (!authLoading && !user) navigate('/auth');
  }, [user, authLoading, navigate]);

  // First-onboarding redirect: skip if we're explicitly adding a new brand.
  // The form shows only once the server has said "zero brands": before, a
  // user already registered saw the site field for a few seconds and then
  // got sent away mid-typing.
  const [gate, setGate] = useState<'checking' | BrandGate>(isNewBrandMode ? 'none' : 'checking');
  const [gateAttempt, setGateAttempt] = useState(0);
  useEffect(() => {
    if (!user || isNewBrandMode) return;
    let cancelled = false;
    setGate('checking');
    checkBrandGate((signal) =>
      supabase.from('brands').select('id', { count: 'exact', head: true }).eq('user_id', user.id).abortSignal(signal),
    ).then((g) => {
      if (cancelled) return;
      if (g === 'has') navigate('/');
      else setGate(g);
    });
    return () => { cancelled = true; };
  }, [user, navigate, isNewBrandMode, gateAttempt]);

  // Bozza dell'onboarding: il profilo analizzato (un minuto di attesa) viveva
  // solo in memoria. Con Indietro, ricarica o scheda chiusa si perdeva tutto e
  // bisognava rifare l'analisi. Ora resta salvato sul dispositivo per 7 giorni.
  const draftKey = user ? `fisioaccordo:onboarding_draft:${user.id}${isNewBrandMode ? `:new:${bozzaId}` : ''}` : null;
  // L'avviso sulle più professioni si chiude per questa bozza (poi passa al brand salvato).
  const chiaveAvviso = bozzaId ? `bozza:${bozzaId}` : 'primo-brand';
  const clearDraft = () => { try { if (draftKey) localStorage.removeItem(draftKey); } catch { /* ignore */ } };
  const [draftChecked, setDraftChecked] = useState(false);
  useEffect(() => {
    if (!draftKey || draftChecked) return;
    setDraftChecked(true);
    try {
      // La bozza condivisa di prima (…:new) è quella che passava logo e testi
      // da un brand all'altro: si toglie. Via anche le bozze scadute.
      if (user && isNewBrandMode) {
        const base = `fisioaccordo:onboarding_draft:${user.id}:new`;
        localStorage.removeItem(base);
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (!k || !k.startsWith(`${base}:`) || k === draftKey) continue;
          try {
            const vecchia = JSON.parse(localStorage.getItem(k) || '{}') as { savedAt?: number };
            if (Date.now() - (vecchia.savedAt || 0) > 7 * 86400000) localStorage.removeItem(k);
          } catch { localStorage.removeItem(k); }
        }
      }
      const raw = localStorage.getItem(draftKey);
      if (!raw) return;
      const d = JSON.parse(raw) as { brand: BrandProfile; url: string; savedAt: number; sedi?: { sedi: SedeSito[]; scelta: number | null; contatti: ContattiSito } | null };
      if (!d?.brand || Date.now() - (d.savedAt || 0) > 7 * 86400000) { localStorage.removeItem(draftKey); return; }
      setBrand({ ...EMPTY_BRAND, ...d.brand });
      setUrl(d.url || '');
      if (d.sedi && Array.isArray(d.sedi.sedi) && d.sedi.sedi.length > 1 && d.sedi.contatti) setSediSito(d.sedi);
      setStep(2);
      toast({ title: 'Ho ripreso il profilo che avevi analizzato', description: 'Controllalo e premi "Tutto corretto, iniziamo!".' });
    } catch { /* bozza illeggibile: si riparte da zero */ }
  }, [draftKey, draftChecked, toast]);
  useEffect(() => {
    if (!draftKey || step !== 2) return;
    try { localStorage.setItem(draftKey, JSON.stringify({ brand, url, sedi: sediSito, savedAt: Date.now() })); } catch { /* quota piena: pazienza */ }
  }, [draftKey, step, brand, url, sediSito]);

  // Loading messages rotation
  useEffect(() => {
    if (step !== 1) return;
    const interval = setInterval(() => {
      setLoadingMsgIndex(i => (i + 1) % LOADING_MESSAGES.length);
    }, 3000);
    return () => clearInterval(interval);
  }, [step]);

  // Step 1: Scrape + Analyze
  const handleAnalyze = async () => {
    // Un link Instagram incollato nel campo del sito vale come Instagram.
    if (fonte === 'instagram' || sembraInstagram(url)) return handleAnalyzeInstagram();
    // Link pulito: niente ?utm_source=ig&fbclid=... copiati dalla bio di Instagram.
    const trimmedUrl = cleanWebsiteUrl(url.trim());
    if (!trimmedUrl) return;

    // Basic URL validation
    try {
      new URL(trimmedUrl.startsWith('http') ? trimmedUrl : 'https://' + trimmedUrl);
    } catch {
      toast({ title: 'Indirizzo non valido', description: 'Scrivi l\'indirizzo completo del sito, per esempio https://www.tuostudio.it', variant: 'destructive' });
      return;
    }

    setStep(1);
    setLoadingMsgIndex(0);

    try {
      // Scrape
      const { data: scrapeData, error: scrapeErr } = await supabase.functions.invoke('scrape-website', {
        body: { url: trimmedUrl.startsWith('http') ? trimmedUrl : 'https://' + trimmedUrl }
      });

      if (scrapeErr || !scrapeData?.success) {
        const errorMessages: Record<string, string> = {
          unreachable: 'Non riusciamo a raggiungere questo sito. Controlla l\'indirizzo.',
          timeout: 'Il sito non ha risposto in tempo. Riprova.',
          empty: 'Il sito ha pochissimo testo da leggere: compila i campi a mano o prova con il profilo Instagram.',
          invalid_url: 'L\'indirizzo del sito non è valido: controllalo e riprova.',
          url_required: 'Scrivi l\'indirizzo del sito e riprova.',
        };
        toast({
          title: 'Problema con il sito',
          description: errorMessages[scrapeData?.error] || 'Non riesco a leggere il sito adesso. Riprova tra poco o compila manualmente.',
          variant: 'destructive',
        });
        setStep(0);
        return;
      }

      await analyzeAndFill(scrapeData, trimmedUrl.startsWith('http') ? trimmedUrl : 'https://' + trimmedUrl);
    } catch (err: any) {
      toast({ title: 'Analisi non riuscita', description: messaggioErrore(err), variant: 'destructive' });
      setStep(0);
    }
  };

  // Step 1 da Instagram: bio, didascalie, foto profilo e colori dei post.
  const handleAnalyzeInstagram = async () => {
    const handle = nomeUtenteInstagram(url);
    if (!handle) {
      toast({ title: 'Profilo non valido', description: 'Scrivi il nome del profilo (es. @tuoprofilo) o incolla il link del profilo, non di un post.', variant: 'destructive' });
      return;
    }
    setStep(1);
    setLoadingMsgIndex(0);
    try {
      const { data: scrapeData, error: scrapeErr } = await supabase.functions.invoke('scrape-instagram', {
        body: { instagram: handle },
      });
      if (scrapeErr || !scrapeData?.success) {
        const errorMessages: Record<string, string> = {
          not_found: `Non trovo il profilo @${handle}. Controlla che sia scritto preciso, con punti e trattini bassi.`,
          private: `Il profilo @${handle} è privato: rendilo pubblico o compila a mano.`,
          rate_limited: 'Troppe letture in poco tempo. Riprova tra un\'ora o compila a mano.',
          invalid_handle: 'Il nome del profilo non è valido: scrivilo come compare su Instagram, senza spazi.',
        };
        toast({
          title: 'Problema con Instagram',
          description: errorMessages[scrapeData?.error] || 'Non riesco a leggere il profilo adesso. Puoi compilare manualmente.',
          variant: 'destructive',
        });
        setStep(0);
        return;
      }
      await analyzeAndFill(scrapeData, cleanWebsiteUrl(scrapeData.externalUrl || ''));
    } catch (err: any) {
      toast({ title: 'Analisi non riuscita', description: messaggioErrore(err), variant: 'destructive' });
      setStep(0);
    }
  };

  // Analisi AI e riempimento del profilo, uguale per sito e Instagram.
  // websiteUrl: il sito analizzato, o il link in bio per Instagram ('' se manca).
  const analyzeAndFill = async (scrapeData: any, websiteUrl: string) => {
    const daInstagram = scrapeData?.source === 'instagram';
    // Analyze (la foto profilo in base64 resta qui: all'AI non serve)
    const { logoDataUrl, ...scrapedForAi } = scrapeData;
    // Revisione v7: se il sito non è cambiato, la stessa analisi di prima.
    const { data: analyzeData, error: analyzeErr } = await analizzaIlBrand(scrapedForAi);

    if (analyzeErr || analyzeData?.error || !analyzeData?.brandProfile) {
      toast({
        title: 'Analisi parziale',
        description: 'Abbiamo trovato poche informazioni. Completa i campi manualmente.',
      });
      setBrand({ ...EMPTY_BRAND, website_url: websiteUrl, logo_url: (daInstagram && logoDataUrl) || '' });
      setNoteAnalisi([]);
      setMotivoPersona('');
      setProfessionistiSito(0);
      setSediSito(null);
      setStep(2);
      return;
    }

    // Success — populate brand (preserve EMPTY_BRAND defaults for unset fields)
    // Revisione v6: città, indirizzo, telefono, WhatsApp e orari letti dal
    // sito (anche nelle pagine dei servizi), «Fatti dello studio» già scritti,
    // persona presa da come parla il sito.
    const analisi = risultatoAnalisi({
      url: websiteUrl,
      // Dal sito anche il logo copiato (revisione v7); da Instagram è la foto profilo, a parte.
      scrape: daInstagram ? scrapedForAi : { ...scrapedForAi, logoDataUrl },
      brandProfile: analyzeData.brandProfile,
      testiDalSito: analyzeData.testiDalSito,
      riscritte: analyzeData.riscritte,
    });
    // Promesse e promozioni del sito riscritte o tolte anche qui, nel caso la
    // funzione di analisi non sia ancora quella aggiornata (kitPulito.ts). Qui
    // non c'è il riquadro giallo del Kit: anche i testi si riscrivono subito,
    // e si dice quali frasi.
    const pulito = kitSenzaPromesse(analisi.profile, {
      sanitario: String(analyzeData.brandProfile?.professione || '') !== 'altro',
      persona: analisi.profile.persona_scrittura,
    });
    const profile = pulito.profilo as Record<string, any>;
    setNoteAnalisi([
      ...Object.values(analisi.note).flat().filter((n): n is string => !!n && !n.startsWith('Da riscrivere')),
      ...pulito.riscritte.map((r) => (r.proposta ? `Sul sito: «${r.frase}». Riscritta: «${r.proposta}».` : `Sul sito: «${r.frase}». Tolta, perché prometteva un risultato.`)),
    ]);
    setMotivoPersona(analisi.persona ? `${ETICHETTA_PERSONA[analisi.persona.valore]}: ${analisi.persona.motivo}` : '');
    setProfessionistiSito(analisi.professionisti || 0);
    setSediSito(haPiuSedi(analisi) && analisi.contattiSito ? { sedi: analisi.sedi!, scelta: analisi.sedeScelta ?? null, contatti: analisi.contattiSito } : null);
    // Process logo: if it has a white background, strip it and re-upload as PNG
    // Da Instagram il logo e la foto profilo (data URL: i link del CDN scadono).
    let processedLogo = daInstagram ? (logoDataUrl || '') : (profile.logo_url || '');
    if (processedLogo && !daInstagram) {
      try {
        const { processLogoIfNeeded } = await import('@/utils/processLogo');
        processedLogo = await processLogoIfNeeded(processedLogo, user?.id);
      } catch (err) {
        console.warn('Logo processing failed, using original:', err);
      }
    }
    // Professione: lo slug dell'analisi se valido, altrimenti il
    // rilevamento sui campi appena estratti; null = resta automatica.
    const analyzedProfession = isProfessionId(profile.professione)
      ? profile.professione
      : (detectProfession({
          nome_business: profile.nome_business,
          descrizione: profile.descrizione,
          categorie: profile.categorie,
          servizi: profile.servizi,
          temi_chiave: profile.temi_chiave,
          website_url: websiteUrl,
        })?.id ?? null);
    // Si parte sempre dal modulo vuoto: un brand nuovo non eredita niente da
    // un'analisi di prima (revisione v6: città, identità e fatti restavano).
    setBrand({
      ...EMPTY_BRAND,
      nome_business: profile.nome_business || '',
      professione: analyzedProfession,
      professione_custom: analyzedProfession === 'altro' ? (profile.professione_label || '') : '',
      descrizione: profile.descrizione || '',
      categorie: profile.categorie || [],
      servizi: profile.servizi || [],
      target_pazienti: profile.target_pazienti || '',
      tono_voce: normalizeTono(profile.tono_voce),
      vantaggi_competitivi: profile.vantaggi_competitivi || [],
      mission: profile.mission || '',
      temi_chiave: profile.temi_chiave || [],
      cta_suggerite: profile.cta_suggerite || [],
      persona_scrittura: profile.persona_scrittura === 'io' ? 'io' : 'noi',
      citta: analisi.contatti.citta || '',
      fatti_studio: analisi.fatti || '',
      // Solo colori realmente presenti sul sito (niente colori inventati o di WordPress).
      // Da Instagram: i colori ricorrenti nelle immagini del profilo.
      ...siteGroundedColors(profile, (scrapeData.cssColors || []) as string[], {
        primario: COLORI_PARTENZA.colore_primario,
        secondario: COLORI_PARTENZA.colore_secondario,
        terziario: COLORI_PARTENZA.colore_terziario,
      }),
      logo_url: processedLogo,
      website_url: websiteUrl,
      raw_analysis: profile,
    });
    setStep(2);
  };

  // La sede scelta fra quelle del sito: città e «Fatti dello studio» passano a
  // quelli della sede nuova; le righe scritte a mano restano.
  const scegliSede = (indice: number | null) => {
    if (!sediSito) return;
    const prima = contattiPerSede(sediSito.contatti, sediSito.sedi, sediSito.scelta);
    const dopo = contattiPerSede(sediSito.contatti, sediSito.sedi, indice);
    setSediSito({ ...sediSito, scelta: indice });
    setBrand((b) => ({
      ...b,
      // «Nessuna di queste» non cancella una città scritta a mano.
      citta: indice == null && (b.citta || '') !== prima.citta ? b.citta : dopo.citta,
      fatti_studio: fattiCambiandoSede(b.fatti_studio, fattiDalSito(prima), fattiDalSito(dopo)),
    }));
  };

  // Step 3: Save brand
  const handleSave = async () => {
    if (!user) return;
    if (!brand.nome_business.trim()) {
      toast({ title: 'Nome richiesto', description: 'Inserisci il nome del tuo brand o studio.', variant: 'destructive' });
      return;
    }

    setSaving(true);
    setStep(3);

    try {
      const riga: Record<string, unknown> = {
        user_id: user.id,
        website_url: brand.website_url || null,
        nome_business: brand.nome_business,
        professione: brand.professione || null,
        professione_custom: brand.professione === 'altro' ? (brand.professione_custom || '') : '',
        descrizione: brand.descrizione,
        categorie: brand.categorie,
        servizi: brand.servizi,
        target_pazienti: brand.target_pazienti,
        citta: brand.citta || '',
        tono_voce: brand.tono_voce,
        vantaggi_competitivi: brand.vantaggi_competitivi,
        mission: brand.mission,
        temi_chiave: brand.temi_chiave,
        cta_suggerite: brand.cta_suggerite,
        persona_scrittura: brand.persona_scrittura,
        identita_core: brand.identita_core || '',
        colore_primario: brand.colore_primario,
        colore_secondario: brand.colore_secondario,
        colore_terziario: brand.colore_terziario,
        font_intestazioni: brand.font_intestazioni,
        font_body: brand.font_body,
        logo_url: brand.logo_url || '',
        fatti_studio: brand.fatti_studio || '',
        raw_analysis: brand.raw_analysis || {},
      };
      // «Fatti dello studio» è una colonna nuova (migrazione 20261201120000):
      // finché non c'è nel database si salva il resto, come nel Brand Kit.
      const inserisci = () => (supabase as any).from('brands').insert(riga).select().single() as Promise<{ data: { id?: string } | null; error: { message?: string } | null }>;
      let { data: inserted, error } = await inserisci();
      if (error && /fatti_studio/.test(String(error.message || ''))) {
        delete riga.fatti_studio;
        ({ data: inserted, error } = await inserisci());
      }

      if (error) throw error;
      // L'avviso sulle più professioni chiuso nella bozza resta chiuso nel brand.
      if (inserted?.id) spostaAvvisoChiuso(chiaveAvviso, inserted.id);

      // Set this brand as active (so generation/preview pick it up immediately)
      if (inserted?.id) {
        await supabase
          .from('user_settings')
          .upsert(
            { user_id: user.id, active_brand_id: inserted.id, updated_at: new Date().toISOString() },
            { onConflict: 'user_id' }
          );
        if (typeof window !== 'undefined') {
          localStorage.setItem('fisioaccordo:active_brand_id', inserted.id);
        }
      }

      toast({
        title: isNewBrandMode ? 'Brand aggiunto!' : 'Profilo salvato!',
        description: isNewBrandMode
          ? 'Il nuovo brand è ora attivo. Puoi generare contenuti per questo cliente.'
          : 'Il tuo brand è pronto. Iniziamo a creare contenuti!',
      });
      clearDraft();
      // Dopo il salvataggio del brand si entra nel Template Genesis,
      // che si puo saltare («Salta e configura dopo»).
      navigate(inserted?.id ? `/onboarding/template?brand=${inserted.id}` : (isNewBrandMode ? '/brands' : '/posts'));
    } catch (err: any) {
      toast({ title: 'Errore nel salvataggio', description: messaggioErrore(err), variant: 'destructive' });
      setStep(2);
    } finally {
      setSaving(false);
    }
  };

  // Segnali per il rilevamento della professione e categorie coerenti con essa.
  const professionSignals = {
    nome_business: brand.nome_business,
    descrizione: brand.descrizione,
    categorie: brand.categorie,
    servizi: brand.servizi,
    target_pazienti: brand.target_pazienti,
    temi_chiave: brand.temi_chiave,
    mission: brand.mission,
    website_url: brand.website_url,
  };
  const effectiveProfession = brand.professione ?? detectProfession(professionSignals)?.id ?? null;
  // Revisione 15 (09/12/2026): gli esempi nei campi sono della professione
  // scelta o riconosciuta (un centro medico non legge «fisioterapia sportiva»).
  const profiloScelto = effectiveProfession ? getProfession(effectiveProfession) : null;
  const segnaposto = profiloScelto?.esempi.segnaposto || null;
  const delLuogoScelto = profiloScelto?.luogo === 'palestra' ? 'della palestra' : profiloScelto?.luogo === 'centro' ? 'del centro' : 'dello studio';
  const delTuoLuogo = profiloScelto?.luogo === 'palestra' ? 'della tua palestra' : profiloScelto?.luogo === 'centro' ? 'del tuo centro' : 'del tuo studio';
  // Senza professione riconosciuta non propongo le categorie di fisioterapia:
  // solo quelle generiche, piu quelle gia scelte o scritte dall'utente.
  const categorieOptions = effectiveProfession
    ? categorieOptionsFor(effectiveProfession, brand.categorie)
    : Array.from(new Set(['Salute e Benessere', 'Studio Professionale', ...brand.categorie]));
  const aggiungiCategoria = () => {
    const c = nuovaCategoria.trim();
    if (c && !brand.categorie.includes(c)) setBrand({ ...brand, categorie: [...brand.categorie, c] });
    setNuovaCategoria('');
  };

  if (gate === 'error') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ backgroundColor: 'var(--bg)' }}>
        <div className="max-w-sm text-center space-y-4">
          <p className="text-lg font-bold" style={{ color: 'var(--ink)' }}>Il server non risponde</p>
          <p className="text-sm" style={{ color: 'var(--ink)', opacity: 0.75 }}>
            I tuoi dati sono al sicuro: il problema è solo di collegamento. Riprova tra qualche secondo.
          </p>
          <button
            onClick={() => setGateAttempt((n) => n + 1)}
            className="px-5 py-2 rounded-lg font-semibold text-white"
            style={{ background: 'var(--rosa)' }}
          >
            Riprova
          </button>
        </div>
      </div>
    );
  }

  if (authLoading || gate === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: 'var(--bg)' }}>
        <Loader2 className="h-8 w-8 animate-spin" style={{ color: 'var(--viola)' }} />
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: 'var(--bg)' }}>
      <AccountStrip />
      <div style={{ maxWidth: 640, margin: '0 auto', padding: '40px 20px' }}>
        {/* Logo */}
        <div className="text-center mb-10">
          <img src={logo} alt="Logo" className="h-12 w-auto mx-auto mb-4" />
        </div>

        {/* ── STEP 0: URL Input ── */}
        {step === 0 && (
          <div className="text-center" style={{ animation: 'fadeSlideUp .4s ease' }}>
            <div
              className="rounded-2xl p-8"
              style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)', boxShadow: '0 2px 12px rgba(85,70,151,0.07)' }}
            >
              {/* Sito o Instagram: chi non ha un sito parte dal profilo */}
              <div className="flex justify-center gap-2 mb-6">
                {([
                  { id: 'sito' as const, label: 'Sito web', Icon: Globe },
                  { id: 'instagram' as const, label: 'Instagram', Icon: Instagram },
                ]).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    onClick={() => { if (id !== fonte) setUrl(''); setFonte(id); }}
                    className="inline-flex items-center gap-1.5 text-[12px] font-black uppercase px-4 py-2 rounded-xl"
                    style={{
                      letterSpacing: '0.5px', cursor: 'pointer',
                      color: fonte === id ? '#fff' : 'var(--viola)',
                      backgroundColor: fonte === id ? 'var(--viola)' : 'transparent',
                      border: '1.5px solid var(--viola)',
                    }}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                ))}
              </div>

              <div className="mb-6">
                {fonte === 'sito'
                  ? <Globe className="h-12 w-12 mx-auto mb-4" style={{ color: 'var(--viola)' }} />
                  : <Instagram className="h-12 w-12 mx-auto mb-4" style={{ color: 'var(--viola)' }} />}
                <h1 className="text-xl font-black mb-2" style={{ color: 'var(--ink)', letterSpacing: '-0.5px' }}>
                  {fonte === 'sito' ? 'Analizziamo il tuo sito web' : 'Analizziamo il tuo profilo Instagram'}
                </h1>
                <p className="text-[13px]" style={{ color: 'var(--ink3)' }}>
                  {fonte === 'sito'
                    ? "Incolla il link del tuo sito. Ci pensiamo noi a scoprire tutto quello che c'è da sapere sul tuo brand."
                    : 'Scrivi il nome del tuo profilo dopo la @. Da bio, post e foto ricaviamo chi sei, cosa offri, i colori e il logo. Il profilo deve essere pubblico.'}
                </p>
              </div>

              <div className="space-y-4">
                {fonte === 'sito' ? (
                  <Input
                    value={url}
                    onChange={e => setUrl(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleAnalyze(); }}
                    placeholder="https://www.tuostudio.it"
                    className="text-center text-sm h-12"
                    style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: '12px', fontSize: '14px' }}
                  />
                ) : (
                  <>
                    <div className="relative">
                      <span
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-[16px] font-black pointer-events-none"
                        style={{ color: 'var(--viola)' }}
                      >
                        @
                      </span>
                      <Input
                        value={url}
                        onChange={e => scriviNomeInstagram(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') handleAnalyze(); }}
                        placeholder="nomeprofilo"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        className="text-sm h-12 pl-9"
                        style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: '12px', fontSize: '16px' }}
                      />
                    </div>
                    <p className="text-[12px] text-left" style={{ color: 'var(--ink2)' }}>
                      Scrivilo preciso, lettera per lettera, con punti e trattini bassi (_) se ci sono. Senza spazi.
                    </p>
                    <details className="text-left rounded-xl px-4 py-3" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)' }}>
                      <summary className="text-[12px] font-bold" style={{ color: 'var(--viola)', cursor: 'pointer' }}>
                        Dove trovo il nome del mio profilo?
                      </summary>
                      <ol className="mt-2 space-y-1 text-[12px] list-decimal pl-5" style={{ color: 'var(--ink2)' }}>
                        <li>Apri l'app Instagram sul telefono.</li>
                        <li>Tocca la tua foto in basso a destra: si apre il tuo profilo.</li>
                        <li>Il nome è scritto in alto, sopra la foto (per esempio <b>studio.rossi_fisio</b>). Scrivilo qui uguale.</li>
                      </ol>
                      <p className="mt-2 text-[12px]" style={{ color: 'var(--ink3)' }}>
                        Più comodo: nel tuo profilo tocca «Condividi profilo», poi «Copia link», e incollalo qui. Il nome lo prendiamo noi dal link.
                      </p>
                    </details>
                  </>
                )}
                <button
                  onClick={handleAnalyze}
                  disabled={!url.trim()}
                  className="w-full text-white text-[13px] font-black uppercase py-3.5 rounded-xl disabled:opacity-50 flex items-center justify-center gap-2"
                  style={{ backgroundColor: 'var(--viola)', border: 'none', cursor: url.trim() ? 'pointer' : 'not-allowed', letterSpacing: '0.5px' }}
                >
                  {fonte === 'instagram' || sembraInstagram(url) ? 'Analizza il mio profilo' : 'Analizza il mio sito'}
                </button>
              </div>

              <div className="mt-6">
                <button
                  onClick={() => { setBrand({ ...EMPTY_BRAND }); setStep(2); }}
                  className="text-[12px] font-semibold"
                  style={{ color: 'var(--ink3)', background: 'transparent', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}
                >
                  Preferisci scrivere tu? Compila il profilo manualmente
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── STEP 1: Loading ── */}
        {step === 1 && (
          <div className="text-center py-12" style={{ animation: 'fadeSlideUp .4s ease' }}>
            {/* Animated scanning visual */}
            <div style={{ position: 'relative', width: 200, height: 200, margin: '0 auto 32px' }}>
              {/* Outer ring */}
              <div className="onb-ring" style={{
                position: 'absolute', inset: 0, borderRadius: '50%',
                border: '2px solid var(--line)',
              }} />
              {/* Spinning arc */}
              <div className="onb-spin" style={{
                position: 'absolute', inset: -2, borderRadius: '50%',
                border: '3px solid transparent',
                borderTopColor: 'var(--viola)',
                borderRightColor: 'var(--rosa)',
              }} />
              {/* Pulsing inner circle */}
              <div className="onb-pulse" style={{
                position: 'absolute', inset: 30, borderRadius: '50%',
                backgroundColor: 'var(--viola-dim)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                {/* Icon that changes with message */}
                <span style={{ fontSize: 40, lineHeight: 1 }}>
                  {['🔍', '📖', '🎯', '🎨', '✨'][loadingMsgIndex]}
                </span>
              </div>
              {/* Floating dots */}
              {[0, 1, 2, 3, 4, 5].map(i => (
                <div key={i} className="onb-dot" style={{
                  position: 'absolute',
                  width: 6, height: 6, borderRadius: '50%',
                  backgroundColor: i % 2 === 0 ? 'var(--viola)' : 'var(--rosa)',
                  top: `${20 + Math.sin(i * 1.05) * 40}%`,
                  left: `${20 + Math.cos(i * 1.05) * 40}%`,
                  opacity: 0.5,
                  animationDelay: `${i * 0.3}s`,
                }} />
              ))}
              {/* Scan line */}
              <div className="onb-scan" style={{
                position: 'absolute', left: '15%', right: '15%', height: 2,
                background: 'linear-gradient(90deg, transparent, var(--viola), var(--rosa), transparent)',
                borderRadius: 1,
              }} />
            </div>

            {/* Message with fade transition */}
            <div style={{ minHeight: 50 }}>
              <p key={loadingMsgIndex} className="onb-msg text-[16px] font-bold mb-2" style={{ color: 'var(--ink)' }}>
                {LOADING_MESSAGES[loadingMsgIndex]}
              </p>
              <p className="text-[12px]" style={{ color: 'var(--ink3)' }}>
                {fonte === 'instagram' ? 'Stiamo analizzando il tuo profilo Instagram...' : 'Stiamo analizzando il tuo sito web...'}
              </p>
            </div>

            {/* Progress bar */}
            <div style={{ maxWidth: 300, margin: '20px auto 0', height: 4, backgroundColor: 'var(--line)', borderRadius: 2, overflow: 'hidden' }}>
              <div className="onb-progress" style={{
                height: '100%', borderRadius: 2,
                background: 'linear-gradient(90deg, var(--viola), var(--rosa))',
                width: `${((loadingMsgIndex + 1) / LOADING_MESSAGES.length) * 100}%`,
                transition: 'width 0.8s ease',
              }} />
            </div>
          </div>
        )}

        {/* ── STEP 2: Review & Edit ── */}
        {step === 2 && (
          <div style={{ animation: 'fadeSlideUp .4s ease' }}>
            <div className="text-center mb-6">
              <h1 className="text-xl font-black mb-2" style={{ color: 'var(--ink)', letterSpacing: '-0.5px' }}>
                Controlla quello che abbiamo trovato
              </h1>
              <p className="text-[13px]" style={{ color: 'var(--ink3)' }}>
                I contenuti social che genereremo si baseranno su queste informazioni. Modifica quello che vuoi.
              </p>
            </div>

            {brand.raw_analysis && (
              <div className="flex items-center gap-2 p-3 rounded-xl mb-6" style={{ backgroundColor: 'var(--viola-dim)', border: '1px solid rgba(85,70,151,0.15)' }}>
                <CheckCircle2 className="h-4 w-4 flex-shrink-0" style={{ color: 'var(--viola)' }} />
                <p className="text-[11px] flex-1" style={{ color: 'var(--ink2)' }}>
                  Abbiamo analizzato il tuo sito e trovato queste informazioni. Puoi modificare qualsiasi campo.
                </p>
                <button
                  onClick={() => { clearDraft(); setBrand({ ...EMPTY_BRAND }); setNoteAnalisi([]); setMotivoPersona(''); setProfessionistiSito(0); setSediSito(null); setStep(0); }}
                  className="text-[11px] font-bold flex-shrink-0"
                  style={{ color: 'var(--viola)', background: 'transparent', border: '1px solid var(--viola)', borderRadius: 8, padding: '4px 10px', cursor: 'pointer' }}
                >
                  Rianalizza un altro sito
                </button>
              </div>
            )}

            {noteAnalisi.length > 0 && (
              <div className="rounded-xl p-3 mb-6 space-y-1" data-testid="note-analisi" style={{ backgroundColor: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.4)' }}>
                <p className="text-[12px] font-semibold" style={{ color: 'var(--ink)' }}>
                  Ho riscritto alcune frasi del sito: promettevano un risultato o un vanto che il paziente non può controllare.
                </p>
                <ul className="text-[11px] list-disc pl-4 space-y-0.5" style={{ color: '#92400e' }}>
                  {noteAnalisi.map((n, i) => <li key={i}>{n}</li>)}
                </ul>
              </div>
            )}

            {/* Studi con più professioni: per ora non sono nella prima consegna (note v6, priorità 3). */}
            <AvvisoPiuProfessioni
              className="mb-6"
              esito={piuProfessioni([brand], { professionisti: professionistiSito, professione: effectiveProfession })}
              professione={effectiveProfession}
              professioneCustom={brand.professione_custom}
              chiave={chiaveAvviso}
            />

            <div
              className="rounded-2xl p-6 space-y-5"
              style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}
            >
              {/* Logo */}
              <div>
                <label className="block text-[10px] font-black uppercase mb-1.5" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>
                  Logo {brand.logo_url ? '' : '(consigliato)'}
                </label>
                <div className="flex items-center gap-3">
                  <SinglePhotoUpload
                    url={brand.logo_url}
                    onChange={v => setBrand(prev => ({ ...prev, logo_url: v }))}
                    autoCleanBackground
                    removeLabel="Togli il logo"
                  />
                  <p className="text-[11px] flex-1" style={{ color: 'var(--ink3)' }}>
                    {brand.logo_url
                      ? 'Logo estratto automaticamente. Sostituiscilo se necessario — sfondo bianco rimosso in automatico, esportato come PNG trasparente.'
                      : 'Carica il logo (PNG/JPG). Lo useremo nelle storie e nei post; lo sfondo bianco viene rimosso in automatico.'}
                  </p>
                </div>
              </div>

              {/* Nome business */}
              <div>
                <label className="block text-[10px] font-black uppercase mb-1.5" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>
                  Nome del brand o dello studio *
                </label>
                <Input
                  value={brand.nome_business}
                  onChange={e => setBrand({ ...brand, nome_business: e.target.value })}
                  placeholder="Es. Studio Rossi"
                  className="text-sm"
                  style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: '9px' }}
                />
              </div>

              {/* Professione: rilevata dal sito/dai campi, modificabile */}
              <ProfessionSelect
                value={brand.professione}
                custom={brand.professione_custom}
                signals={professionSignals}
                onChange={(professione, professione_custom) => setBrand({ ...brand, professione, professione_custom })}
              />

              {/* Descrizione */}
              <div>
                <label className="block text-[10px] font-black uppercase mb-1.5" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>
                  Descrizione
                </label>
                <Textarea
                  value={brand.descrizione}
                  onChange={e => setBrand({ ...brand, descrizione: e.target.value })}
                  placeholder={`Breve descrizione ${delTuoLuogo}...`}
                  rows={3}
                  className="text-sm"
                  style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: '9px' }}
                />
              </div>

              {/* Categorie */}
              <div>
                <label className="block text-[10px] font-black uppercase mb-1.5" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>
                  Categorie
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {categorieOptions.map(cat => {
                    const active = brand.categorie.includes(cat);
                    return (
                      <button
                        key={cat}
                        onClick={() => setBrand({
                          ...brand,
                          categorie: active ? brand.categorie.filter(c => c !== cat) : [...brand.categorie, cat],
                        })}
                        className="text-[11px] font-semibold px-3 py-1.5 rounded-lg transition-all"
                        style={{
                          border: active ? '1px solid var(--viola)' : '1px solid var(--line)',
                          backgroundColor: active ? 'var(--viola-dim)' : 'var(--bg)',
                          color: active ? 'var(--viola)' : 'var(--ink3)',
                          cursor: 'pointer',
                        }}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-1.5 mt-2 max-w-sm">
                  <Input
                    value={nuovaCategoria}
                    onChange={e => setNuovaCategoria(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); aggiungiCategoria(); } }}
                    placeholder="Non c'è la tua? Scrivila e premi Invio"
                    maxLength={60}
                    className="text-xs h-8"
                    style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: '8px' }}
                  />
                  <button
                    onClick={aggiungiCategoria}
                    disabled={!nuovaCategoria.trim()}
                    className="px-2 h-8 rounded-lg text-xs font-bold disabled:opacity-30"
                    style={{ backgroundColor: 'var(--viola-dim)', color: 'var(--viola)', border: 'none', cursor: 'pointer' }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Servizi */}
              <TagInput
                label="Servizi offerti"
                tags={brand.servizi}
                onChange={servizi => setBrand({ ...brand, servizi })}
                placeholder={segnaposto?.servizi || "Es. Fisioterapia sportiva, piani alimentari, personal training"}
              />

              {/* Target */}
              <div>
                <label className="block text-[10px] font-black uppercase mb-1.5" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>
                  Target (pazienti / clienti)
                </label>
                <Input
                  value={brand.target_pazienti}
                  onChange={e => setBrand({ ...brand, target_pazienti: e.target.value })}
                  placeholder={segnaposto?.target || "Es. Sportivi, anziani, lavoratori in ufficio"}
                  className="text-sm"
                  style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: '9px' }}
                />
              </div>

              {/* Tono + Persona row */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-black uppercase mb-1.5" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>
                    Tono di voce
                  </label>
                  <Select value={brand.tono_voce} onValueChange={v => setBrand({ ...brand, tono_voce: v })}>
                    <SelectTrigger className="h-9 text-xs" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: '9px' }}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TONO_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase mb-1.5" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>
                    Persona di scrittura
                  </label>
                  <Select value={brand.persona_scrittura} onValueChange={v => setBrand({ ...brand, persona_scrittura: v })}>
                    <SelectTrigger className="h-9 text-xs" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: '9px' }}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PERSONA_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {motivoPersona && <p className="text-[10px] mt-1" style={{ color: 'var(--ink3)' }} data-testid="motivo-persona">Proposta: {motivoPersona}</p>}
                </div>
              </div>

              {/* Più sedi sul sito: quale sei (catene, 19/12/2026) */}
              {sediSito && <SceltaSede sedi={sediSito.sedi} scelta={sediSito.scelta} onScelta={scegliSede} />}

              {/* Città e fatti dello studio, letti dal sito (revisione v6) */}
              <div>
                <label htmlFor="onb-citta" className="block text-[10px] font-black uppercase mb-1.5" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>
                  Città / Località
                </label>
                <Input
                  id="onb-citta"
                  value={brand.citta || ''}
                  onChange={e => setBrand({ ...brand, citta: e.target.value })}
                  placeholder={`Es. la città ${delLuogoScelto}`}
                  className="text-sm"
                  style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: '9px' }}
                />
              </div>
              <div>
                <label htmlFor="onb-fatti" className="block text-[10px] font-black uppercase mb-1.5" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>
                  Fatti dello studio
                </label>
                <p className="text-[11px] mb-1.5" style={{ color: 'var(--ink3)' }}>
                  Le cose vere dello studio: dove si trova, come si prenota, orari. Sono gli unici dati sullo studio che i post possono citare.
                </p>
                <Textarea
                  id="onb-fatti"
                  value={brand.fatti_studio || ''}
                  onChange={e => setBrand({ ...brand, fatti_studio: e.target.value })}
                  placeholder="Es. Si prenota al telefono o su WhatsApp. Aperti dal lunedì al venerdì, 8-20."
                  rows={3}
                  className="text-sm"
                  style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: '9px' }}
                />
              </div>

              {/* Vantaggi */}
              <TagInput
                label="Vantaggi competitivi"
                tags={brand.vantaggi_competitivi}
                onChange={v => setBrand({ ...brand, vantaggi_competitivi: v })}
                placeholder="Es. Tecnologia all'avanguardia"
              />

              {/* Mission */}
              <div>
                <label className="block text-[10px] font-black uppercase mb-1.5" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>
                  Mission / Valori
                </label>
                <Textarea
                  value={brand.mission}
                  onChange={e => setBrand({ ...brand, mission: e.target.value })}
                  placeholder={`La mission ${delTuoLuogo}...`}
                  rows={2}
                  className="text-sm"
                  style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: '9px' }}
                />
              </div>

              {/* Temi chiave */}
              <TagInput
                label="Temi chiave per i post"
                tags={brand.temi_chiave}
                onChange={t => setBrand({ ...brand, temi_chiave: t })}
                placeholder={profiloScelto && effectiveProfession !== "fisioterapista" ? `Es. ${profiloScelto.temiEsempio[0]}` : "Es. Prevenzione infortuni"}
              />

              {/* CTA */}
              <TagInput
                label="Call to action suggerite"
                tags={brand.cta_suggerite}
                onChange={c => setBrand({ ...brand, cta_suggerite: c })}
                placeholder="Es. Prenota una valutazione"
              />
            </div>

            {/* Actions */}
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => { clearDraft(); setBrand({ ...EMPTY_BRAND }); setNoteAnalisi([]); setMotivoPersona(''); setProfessionistiSito(0); setSediSito(null); setStep(0); }}
                className="flex-shrink-0 text-[12px] font-semibold py-3 px-5 rounded-xl"
                style={{ border: '1px solid var(--line)', color: 'var(--ink3)', background: 'transparent', cursor: 'pointer' }}
              >
                Analizza un altro sito
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !brand.nome_business.trim()}
                className="flex-1 text-white text-[13px] font-black uppercase py-3 rounded-xl disabled:opacity-50 flex items-center justify-center gap-2"
                style={{ backgroundColor: 'var(--rosa)', border: 'none', cursor: 'pointer', letterSpacing: '0.5px' }}
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Tutto corretto, iniziamo!
              </button>
            </div>
          </div>
        )}

        {/* ── STEP 3: Saving ── */}
        {step === 3 && (
          <div className="text-center py-20" style={{ animation: 'fadeSlideUp .4s ease' }}>
            <Loader2 className="h-12 w-12 animate-spin mx-auto mb-6" style={{ color: 'var(--rosa)' }} />
            <p className="text-[15px] font-bold" style={{ color: 'var(--ink)' }}>
              Stiamo salvando il tuo profilo...
            </p>
          </div>
        )}
      </div>

      <style>{`
        @keyframes fadeSlideUp { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes onbSpin { to { transform: rotate(360deg); } }
        @keyframes onbPulse { 0%, 100% { transform: scale(1); opacity: 0.9; } 50% { transform: scale(1.06); opacity: 1; } }
        @keyframes onbDot { 0%, 100% { transform: scale(0.5); opacity: 0.2; } 50% { transform: scale(1.4); opacity: 0.7; } }
        @keyframes onbScan { 0% { top: 15%; opacity: 0; } 20% { opacity: 1; } 80% { opacity: 1; } 100% { top: 85%; opacity: 0; } }
        @keyframes onbMsg { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        .onb-spin { animation: onbSpin 2s linear infinite; }
        .onb-pulse { animation: onbPulse 2.5s ease-in-out infinite; }
        .onb-dot { animation: onbDot 2s ease-in-out infinite; }
        .onb-scan { animation: onbScan 2.5s ease-in-out infinite; }
        .onb-msg { animation: onbMsg 0.5s ease; }
      `}</style>
    </div>
  );
};

export default Onboarding;
