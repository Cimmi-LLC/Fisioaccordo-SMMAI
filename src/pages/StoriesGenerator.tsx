import React, { useMemo } from 'react';
import ErrorBoundary from '@/components/ErrorBoundary';
import StoriesApp from '@/components/stories/StoriesApp';
import { fisioaccordoClient } from '@/data/fisioaccordoStoryConfig';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { resolveProfession } from '@/lib/brand/profession';
import { useLayoutDelBrand, type BrandPerLayout } from '@/hooks/useLayoutDelBrand';
import { stileStoriaDaPost } from '@/lib/storieComeIPost';

const isLightHex = (hex: string): boolean => {
  const h = hex.replace('#', '');
  if (h.length !== 6) return false;
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  // Perceived brightness (ITU-R BT.601)
  return (r * 299 + g * 587 + b * 114) / 1000 > 155;
};

const StoriesGenerator = () => {
  const { activeBrand } = useActiveBrand();
  // Grafica dei caroselli del brand: lo sfondo «Come i post» delle storie la
  // riprende (revisione v6, stessa grafica per post e storie).
  const layoutPost = useLayoutDelBrand(activeBrand as BrandPerLayout);
  const stilePost = useMemo(
    () => (activeBrand && !layoutPost.pilota ? stileStoriaDaPost(layoutPost.layout, layoutPost.colori) : null),
    [activeBrand, layoutPost.pilota, layoutPost.layout, layoutPost.colori],
  );

  const client = useMemo(() => {
    if (!activeBrand) return fisioaccordoClient;
    // Professione del brand: entra nel prompt delle storie (lessico, foto).
    const prof = resolveProfession(activeBrand);
    const colors = [
      activeBrand.colore_primario || '#554697',
      activeBrand.colore_secondario || '#E6007E',
      activeBrand.colore_terziario || '#ffffff',
    ];
    return {
      ...fisioaccordoClient,
      id: activeBrand.id || 'active-brand',
      name: activeBrand.nome_business || 'Brand',
      city: activeBrand.citta || fisioaccordoClient.city,
      tone: activeBrand.tono_voce || fisioaccordoClient.tone,
      focus: (activeBrand.servizi || []).slice(0, 3).join(', ') || (prof.source === 'default' ? '' : prof.profile.settore),
      brandFont: activeBrand.font_intestazioni || fisioaccordoClient.brandFont,
      brandColors: colors,
      bgIsLight: isLightHex(colors[0]),
      // MAI il logo come sfondo a tutta pagina (revisione 03/11: la prima
      // storia generata era illeggibile, testo sopra il logo ingrandito).
      // Senza template caricato si usano gli sfondi di default coi colori
      // del brand; il logo resta il logo.
      templateDataUrl: null,
      logoUrl: activeBrand.logo_url || null,
      // Sfondo «Come i post»: layout e colori del Kit dei caroselli.
      stilePost,
      profession: {
        label: prof.label,
        settore: prof.profile.settore,
        cliente: prof.profile.cliente,
        clientePlurale: prof.profile.clientePlurale,
        promptContext: prof.profile.promptContext,
        photoExamples: prof.profile.keywordExamples,
        // Revisione 15: la professione risolta, per esempi, luogo e specialista del tema.
        resolved: prof,
      },
      // Cose da non dire: per i profili sanitari vale la lista di base delle
      // promesse (metodoCopy.ts), più le voci scritte dal brand nel Kit.
      sanitario: prof.id !== 'altro',
      coseDaNonDire: (activeBrand as { parole_da_evitare?: string[] | null }).parole_da_evitare || [],
      // «Usa prima le mie foto, sempre» (Brand Kit): le storie scelgono le
      // foto del brand guardando il testo di ognuna (src/lib/brand/fotoStorie.ts).
      fotoMieSempre: (activeBrand as { foto_mie_sempre?: boolean | null }).foto_mie_sempre === true,
      // Brief delle storie: gli stessi campi dei caroselli (revisione v4).
      // fatti_studio sta in una migrazione non ancora applicata: se la
      // colonna manca resta vuoto (il brand si legge con select('*')).
      kit: {
        descrizione: activeBrand.descrizione || '',
        mission: activeBrand.mission || '',
        identita_core: (activeBrand as { identita_core?: string | null }).identita_core || '',
        target_pazienti: activeBrand.target_pazienti || '',
        servizi: activeBrand.servizi || [],
        temi_chiave: (activeBrand as { temi_chiave?: string[] | null }).temi_chiave || [],
        vantaggi_competitivi: (activeBrand as { vantaggi_competitivi?: string[] | null }).vantaggi_competitivi || [],
        cta_suggerite: (activeBrand as { cta_suggerite?: string[] | null }).cta_suggerite || [],
        frasi_pazienti: (activeBrand as { frasi_pazienti?: string[] | null }).frasi_pazienti || [],
        convinzione_da_ribaltare: (activeBrand as { convinzione_da_ribaltare?: string | null }).convinzione_da_ribaltare || '',
        profilo_detestato: (activeBrand as { profilo_detestato?: string | null }).profilo_detestato || '',
        fatti_studio: (activeBrand as { fatti_studio?: string | null }).fatti_studio || '',
        persona_scrittura: (activeBrand as { persona_scrittura?: string | null }).persona_scrittura || '',
      },
      clientInfo: {
        nome_business: activeBrand.nome_business,
        descrizione: activeBrand.descrizione,
        // StoriesApp legge description/services: tenuti entrambi i nomi.
        description: activeBrand.descrizione,
        services: activeBrand.servizi,
        target_pazienti: activeBrand.target_pazienti,
        servizi: activeBrand.servizi,
        mission: activeBrand.mission,
      },
    };
  }, [activeBrand, stilePost]);

  // Warn the user explicitly when brand colors are missing (fallback Fisioaccordo)
  const usingFallbackColors = !!activeBrand && (
    !activeBrand.colore_primario || !activeBrand.colore_secondario
  );

  return (
    <div style={{ backgroundColor: 'var(--bg)', minHeight: '100%' }}>
      {usingFallbackColors && (
        <div style={{
          margin: '12px 24px 0', padding: '10px 14px', borderRadius: 10,
          background: 'rgba(230,0,126,0.08)', border: '1px solid rgba(230,0,126,0.3)',
          color: 'var(--ink)', fontSize: 12, fontWeight: 500,
        }}>
          ⚠️ Questo brand non ha i colori configurati. Stai vedendo i colori di default (Fisioaccordo).
          {' '}<a href="/brand" style={{ color: 'var(--rosa)', textDecoration: 'underline', fontWeight: 700 }}>Configurali nel Brand Kit →</a>
        </div>
      )}
      <ErrorBoundary>
        {/* key changes only on actual brand switch — initial null→brand transition
            keeps the same key to avoid wiping state mid-load */}
        <StoriesApp key={activeBrand?.id || 'pending'} client={client} />
      </ErrorBoundary>
    </div>
  );
};

export default StoriesGenerator;
