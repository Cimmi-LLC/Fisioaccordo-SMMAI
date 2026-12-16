// Il semaforo di uno script reel col Brand Kit attivo, sul testo di adesso
// (revisione v4 e v5 del reparto social): promesse e promozioni, fatti (anche
// i dati chiesti che i Fatti dello studio non hanno: «Non ho parlato di costo
// e parcheggio perché non sono nei Fatti dello studio: aggiungili»), cautele,
// già detto negli ultimi script in Archivio.

import { contraddizioniCon, frasiGiaDette, pezziDelloScript, testoDelloScript, vociDurataEForma } from '@/lib/brand/copioneReel';
import { testoDelKit } from '@/lib/brand/ideeSicure';
import type { ContenutoPrecedente, RigaSemaforo } from '@/lib/brand/semaforo';
import { chiDelBrand, semaforoDelBrand } from '@/lib/semaforoBrand';
import type { BrandProfile } from '@/types/brand';
import type { ReelScript } from '@/types/reel';

/**
 * Un numero del testo a schermo che ripete quello detto nella stessa sezione
 * («45 minuti» sotto «La prima visita dura 45 minuti»): da solo non ha il
 * contesto che il semaforo cerca, ma il controllo vero lo fa il parlato.
 */
function ripeteIlParlato(frase: string, sezioni: ReelScript['sezioni']): boolean {
  const f = String(frase || '').trim().toLocaleLowerCase('it');
  if (!f) return false;
  const sez = (sezioni || []).find((x) => String(x.testo_a_schermo || '').trim().toLocaleLowerCase('it') === f);
  if (!sez) return false;
  const parlato = String(sez.testo || '').toLocaleLowerCase('it');
  const numeri = f.match(/\d+(?:[.,]\d+)?/g) || [];
  return numeri.length > 0 ? numeri.every((n) => parlato.includes(n)) : parlato.includes(f);
}

/**
 * Le righe del semaforo per uno script (rev8: anche «Durata e forma»). I numeri del gesto proposto
 * (AZIONE: «per cinque secondi», «due minuti») sono dosi, non fatti sullo
 * studio, e quelli della richiesta li ha scritti chi chiede: si passano a
 * parte (`dosi`), come fa il server, perché il resto dell'AZIONE non conta
 * come scritto nel Kit.
 */
export function righeDelloScript(
  s: ReelScript,
  brand: Partial<BrandProfile> | null,
  opz: {
    tema: string; ultimi: ContenutoPrecedente[]; durata?: number;
    /**
     * Revisione 16 (note v9): gli altri script dello stesso lotto, col nome da
     * mostrare («lo script 1»). Due tesi in contrasto nel lotto uscivano tutte
     * e due verdi quando la riscrittura non riusciva.
     */
    lotto?: { testo: string; nome: string }[];
  },
): RigaSemaforo[] {
  const pezzi = pezziDelloScript(s.sezioni || []);
  const righe = semaforoDelBrand(testoDelloScript(s), brand, {
    fonti: testoDelKit(brand as never),
    dosi: pezzi.azione,
    richiesta: opz.tema,
    ultimi: opz.ultimi,
    nuovo: { titolo: s.titolo_reel, gancio: pezzi.gancio, cta: pezzi.cta, formato: 'reel' },
    // Rev8: la durata è una voce del semaforo (riga «Durata e forma»).
    // 09/12/2026: anche la persona sbagliata («lavoriamo» con «io»).
    // 09/12/2026, dopo: anche il femminile a chi ascolta con un target misto.
    forma: vociDurataEForma(s, { durata: s.durata_scelta ?? opz.durata, campoAltrui: s.campo_altrui, persona: brand?.persona_scrittura, target: brand ? (brand.target_pazienti ?? '') : undefined, tema: opz.tema, chi: brand ? chiDelBrand(brand, opz.tema).chi : null }),
  });
  const parlato = (s.sezioni || []).map((x) => String(x.testo || '')).join(' ');
  const inContrasto = contraddizioniCon(parlato, opz.lotto || []);
  // Prova dal vivo del 16/12/2026, PR #60: la stessa spiegazione in 4 visite su 5.
  const ripetute = frasiGiaDette(s.sezioni || [], opz.ultimi || []);
  return righe.map((r) => {
    if (r.id === 'gia_detto' && (inContrasto.length || ripetute.length)) {
      const voci = [
        ...r.voci,
        ...inContrasto.slice(0, 2).map((c) => ({
          tipo: 'gia_detto' as const,
          frase: '',
          perche: `Questo script ${c}: nello stesso lotto ci sono due tesi in contrasto.`,
          proposta: 'Tieni una sola versione: riscrivi questa frase oppure togli uno dei due script.',
        })),
        ...ripetute.slice(0, 2).map((x) => ({
          tipo: 'gia_detto' as const,
          frase: x.frase,
          perche: `Questa frase c'è già, quasi uguale, nel reel «${x.titolo}».`,
          proposta: 'Dilla in un altro modo, oppure spiega un\'altra cosa.',
        })),
      ];
      return { ...r, voci, verde: false };
    }
    if (r.id !== 'fatti') return r;
    const voci = r.voci.filter((v) => !ripeteIlParlato(v.frase, s.sezioni));
    return { ...r, voci, verde: voci.length === 0 };
  });
}
