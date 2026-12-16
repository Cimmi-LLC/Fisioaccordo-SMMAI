import type { ReelInArchivio } from '@/lib/brand/ripetizioniReel';
import type { ContenutoPrecedente } from '@/lib/brand/semaforo';

export interface ReelSection {
  nome: string;
  timing: string;
  testo: string;
  inquadratura: string;
  /** Testo in sovrimpressione (massimo 7 parole): molti guardano senza audio. */
  testo_a_schermo?: string;
  /** Revisione 16: il nome da mostrare al posto di `nome` («Cosa aspettarti» per l'AZIONE di un reel su una visita o un esame). */
  etichetta?: string;
}

export interface ReelScript {
  titolo_reel: string;
  durata_stimata: string;
  sezioni: ReelSection[];
  script_completo: string;
  caption_instagram: string;
  hashtag_suggeriti: string[];
  /** Promesse sanitarie o cose che il brand non dice, rimaste nello script dopo la riscrittura. */
  da_rivedere?: string[];
  /** Rev8: la durata scelta (30, 45, 60) per la riga «Durata e forma» del semaforo. */
  durata_scelta?: number;
  /** Rev8: il tema è di un'altra professione (confermato): la CTA non invita su quel campo. */
  campo_altrui?: boolean;
  /** Tipo di gancio usato (Domanda, Lista, Esperienza…): con più script cambia per ognuno. */
  tipo_gancio?: string;
  /** L'angolo scelto per questo script nel lotto (una riga). */
  angolo?: string;
  /** Avvisi da mostrare in testa (richiesta riscritta, promozione, altra professione, fatti dello studio da compilare). */
  avvisi?: string[];
  /** Gli ultimi script del brand in Archivio, per la riga «Già detto» del semaforo. */
  ultimi?: ContenutoPrecedente[];
  /** Gli ultimi 30 reel con quello che raccontano: stessa spiegazione o stesso paragone nella riga «Già detto». */
  reel_fatti?: ReelInArchivio[];
}

/**
 * Risposta della funzione quando chiede una conferma prima di generare. Il
 * codice è lo stesso per i due casi; `motivo` dice se il tema è fuori dal
 * mestiere o di un'altra professione sanitaria (revisione v5).
 */
export interface DomandaReel {
  codice: 'TEMA_FUORI_MESTIERE';
  /** Revisione v7: «fuori_regole» è un tema di medicina estetica (temaFuoriRegole del semaforo). */
  motivo?: 'fuori_mestiere' | 'altra_professione' | 'fuori_regole' | 'tema_medico';
  messaggio: string;
}

export const SECTION_COLORS: Record<string, string> = {
  'GANCIO': '#EF4444',
  'PROBLEMA': '#F97316',
  'PROMESSA': '#3B82F6',
  'RISPOSTA': '#F97316',
  'SPIEGAZIONE': '#3B82F6',
  'AZIONE': '#22C55E',
  'CTA': '#8B5CF6',
  'CONTENUTO': '#22C55E',
  'CHIUSURA + CTA': '#8B5CF6',
  'CHIUSURA': '#8B5CF6',
};
