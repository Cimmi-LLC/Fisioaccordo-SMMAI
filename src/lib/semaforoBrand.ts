// Il semaforo comune visto dal sito: le opzioni prese dal Brand Kit attivo e
// la chiamata alla riscrittura con un clic.
//
// Revisione v4 (27/11/2026) e v5 (02/12/2026), «Proposta: il semaforo prima di
// pubblicare»: un controllo unico, lo stesso per tutti i moduli, eseguito prima
// di Copia, Scarica o Programma, con cinque righe verde/giallo (promesse e
// promozioni, fatti, cautele, foto, già detto). Si ricalcola a ogni modifica a
// mano, perché parte dal testo che c'è adesso, non da quello generato.

import { supabase } from '@/integrations/supabase/client';
import { semaforo, type ContenutoPrecedente, type OpzioniSemaforo, type RigaSemaforo, type Voce } from '@/lib/brand/semaforo';
import { testoDelKit } from '@/lib/brand/ideeSicure';
import type { BrandProfile } from '@/types/brand';

/** Vero se il brand è di un professionista sanitario (tutti tranne «altro»). */
export function brandSanitario(brand: Partial<BrandProfile> | null | undefined): boolean {
  return String(brand?.professione ?? '') !== 'altro';
}

/** Le opzioni del semaforo dal Brand Kit: sanitario, cose da non dire, fonti, fatti. */
export function opzioniDalBrand(
  brand: Partial<BrandProfile> | null | undefined,
  extra: Partial<OpzioniSemaforo> = {},
): OpzioniSemaforo {
  const b = (brand || {}) as Record<string, unknown>;
  return {
    sanitario: brandSanitario(brand),
    coseDaNonDire: Array.isArray(b.parole_da_evitare) ? b.parole_da_evitare : [],
    fonti: testoDelKit(b as never),
    fattiStudio: b.fatti_studio ?? '',
    ...extra,
  };
}

/** Il semaforo di un contenuto col Brand Kit attivo. */
export function semaforoDelBrand(
  testo: string,
  brand: Partial<BrandProfile> | null | undefined,
  extra: Partial<OpzioniSemaforo> & { nuovo?: ContenutoPrecedente; ultimi?: ContenutoPrecedente[] } = {},
): RigaSemaforo[] {
  return semaforo(testo, opzioniDalBrand(brand, extra));
}

export interface EsitoRiscrittura {
  frase?: string;
  avviso?: string | null;
  errore?: string;
}

/**
 * Riscrittura con un clic di una frase segnata (funzione riscrivi-frase): il
 * modello riscrive la frase intera e il server la ripassa dal semaforo.
 */
export async function riscriviFrase(voce: Voce, opz: { brandId?: string | null; contesto?: string }): Promise<EsitoRiscrittura> {
  try {
    const { data, error } = await supabase.functions.invoke('riscrivi-frase', {
      body: { frase: voce.frase, perche: voce.perche, proposta: voce.proposta, contesto: opz.contesto?.slice(0, 1500), brandId: opz.brandId || undefined },
    });
    if (error) return { errore: 'La riscrittura non è disponibile adesso. Correggi la frase a mano o riprova tra poco.' };
    if (data?.error) return { errore: String(data.error) };
    if (!data?.frase) return { errore: 'Non sono riuscito a riscrivere la frase. Correggila a mano.' };
    return { frase: String(data.frase), avviso: data.avviso ?? null };
  } catch {
    return { errore: 'La riscrittura non è disponibile adesso. Correggi la frase a mano o riprova tra poco.' };
  }
}
