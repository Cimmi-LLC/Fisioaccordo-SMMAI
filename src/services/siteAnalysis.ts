// Analisi del sito del cliente (scrape + analisi AI), riusabile fuori
// dall'onboarding: serve al Brand Kit per "Rianalizza il sito" quando il
// cliente cambia link o la prima analisi aveva preso dati sbagliati.
import { supabase } from '@/integrations/supabase/client';
import { cleanWebsiteUrl } from '@/utils/url';
import { siteGroundedColors } from '@/lib/siteColors';
import { risultatoAnalisi, type SiteAnalysis } from '@/lib/analisiSito';

export { siteGroundedColors };
export type { SiteAnalysis };

const SCRAPE_ERRORS: Record<string, string> = {
  unreachable: 'Non riusciamo a raggiungere questo sito. Controlla l\'indirizzo.',
  timeout: 'Il sito non ha risposto in tempo. Riprova tra poco.',
  empty: 'Il sito contiene pochissimo testo da analizzare.',
  invalid_url: 'L\'indirizzo inserito non è valido.',
};

export async function analyzeWebsite(rawUrl: string): Promise<SiteAnalysis> {
  const url = cleanWebsiteUrl(rawUrl);
  if (!url) throw new Error('Inserisci prima l\'indirizzo del sito.');

  const { data: scrape, error: scrapeErr } = await supabase.functions.invoke('scrape-website', { body: { url } });
  if (scrapeErr || !scrape?.success) {
    throw new Error(SCRAPE_ERRORS[scrape?.error] || 'Non sono riuscito a leggere il sito. Riprova.');
  }
  const { data: analysis, error: analyzeErr } = await supabase.functions.invoke('analyze-brand', { body: { scrapedData: scrape } });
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
