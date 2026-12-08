// Analisi del sito del cliente (scrape + analisi AI), riusabile fuori
// dall'onboarding: serve al Brand Kit per "Rianalizza il sito" quando il
// cliente cambia link o la prima analisi aveva preso dati sbagliati.
import { supabase } from '@/integrations/supabase/client';
import { cleanWebsiteUrl } from '@/utils/url';
import { siteGroundedColors } from '@/lib/siteColors';
import { risultatoAnalisi, type SiteAnalysis } from '@/lib/analisiSito';
import { analisiDaRiusare, improntaDelSito, ricordaAnalisi, type AnalisiRicordata } from '@/lib/brand/analisiStabile';

export { siteGroundedColors };
export type { SiteAnalysis };

const SCRAPE_ERRORS: Record<string, string> = {
  unreachable: 'Non riusciamo a raggiungere questo sito. Controlla l\'indirizzo.',
  timeout: 'Il sito non ha risposto in tempo. Riprova tra poco.',
  empty: 'Il sito contiene pochissimo testo da analizzare.',
  invalid_url: 'L\'indirizzo inserito non è valido.',
};

// Revisione v7 (08/12/2026): due analisi dello stesso sito davano testi
// diversi. Le ultime analisi restano nel browser con l'impronta di quello
// che il sito ha mandato al modello: se il sito non è cambiato, la risposta è
// la stessa di prima (e la finestra del Kit propone solo le differenze vere).
const CHIAVE_ANALISI = 'analisi-brand:ultime';
const ANALISI_RICORDATE = 8;

function analisiRicordate(): AnalisiRicordata[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(CHIAVE_ANALISI) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RispostaAnalisi = { brandProfile?: Record<string, any>; testiDalSito?: Record<string, unknown> | null; riscritte?: any; error?: unknown; success?: boolean };

/**
 * analyze-brand sui dati del sito (o del profilo Instagram), riusando la
 * risposta di prima se quello che si manda al modello è identico.
 * Restituisce la risposta come `supabase.functions.invoke`.
 */
export async function analizzaIlBrand(scrapedData: Record<string, unknown>): Promise<{ data: RispostaAnalisi | null; error: unknown; riusata: boolean }> {
  const impronta = improntaDelSito(scrapedData);
  for (const r of analisiRicordate()) {
    const prima = analisiDaRiusare<RispostaAnalisi>(r, impronta);
    if (prima?.brandProfile) return { data: prima, error: null, riusata: true };
  }
  const { data, error } = await supabase.functions.invoke('analyze-brand', { body: { scrapedData } });
  if (!error && data && !data.error && data.brandProfile && impronta) {
    try {
      const altre = analisiRicordate().filter((r) => r?.impronta !== impronta);
      window.localStorage.setItem(CHIAVE_ANALISI, JSON.stringify([ricordaAnalisi(impronta, data), ...altre].slice(0, ANALISI_RICORDATE)));
    } catch { /* navigazione privata o spazio pieno: si analizza di nuovo la prossima volta */ }
  }
  return { data: data ?? null, error, riusata: false };
}

export async function analyzeWebsite(rawUrl: string): Promise<SiteAnalysis> {
  const url = cleanWebsiteUrl(rawUrl);
  if (!url) throw new Error('Inserisci prima l\'indirizzo del sito.');

  const { data: scrape, error: scrapeErr } = await supabase.functions.invoke('scrape-website', { body: { url } });
  if (scrapeErr || !scrape?.success) {
    throw new Error(SCRAPE_ERRORS[scrape?.error] || 'Non sono riuscito a leggere il sito. Riprova.');
  }
  // Il logo copiato (revisione v7) non serve al modello: resta per il Kit.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { logoDataUrl: _logo, ...perAnalisi } = scrape;
  const { data: analysis, error: analyzeErr } = await analizzaIlBrand(perAnalisi);
  if (analyzeErr || analysis?.error || !analysis?.brandProfile) {
    throw new Error('Ho letto il sito ma l\'analisi non è riuscita. Riprova tra un minuto.');
  }
  // Revisione v6: contatti, fatti dello studio e persona letti dal sito; le
  // regole del Kit passate su ogni voce (anche con la funzione di analisi
  // vecchia, che non manda ancora testi originali e riscritture).
  return risultatoAnalisi({
    url,
    scrape,
    brandProfile: analysis.brandProfile,
    testiDalSito: analysis.testiDalSito,
    riscritte: analysis.riscritte,
  });
}
