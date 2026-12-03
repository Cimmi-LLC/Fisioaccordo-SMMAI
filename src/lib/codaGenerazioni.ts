// Coda delle generazioni lunghe, lato sito (note revisione v4 del reparto
// social, riga 1 «Tenuta sotto sforzo»; v5, priorità 2).
//
// Il 27/11/2026, dopo l'ora più carica della giornata (caroselli, immagini e
// storie lanciati insieme), il database sul piano Nano è rimasto senza
// memoria e la piattaforma è rimasta bianca per circa due ore
// (docs/tenuta-sotto-sforzo.md). Qui ogni scheda del browser fa partire al
// massimo UNA generazione lunga alla volta: le altre aspettano in coda, in
// ordine di arrivo, con il messaggio «In coda: parte appena finisce quella in
// corso».
//
// Una generazione può fare più chiamate insieme (i blocchi delle storie, le
// varianti dei post): le chiamate con lo stesso `gruppo` sono la stessa
// generazione e partono subito, fino a un tetto di TETTO_CHIAMATE.
// Il posto resta al gruppo finché ha chiamate in corso e per PAUSA_DOPO_MS
// dopo l'ultima, così il passo successivo della stessa generazione non perde
// il turno. Una chiamata ferma da più di FERMA_DOPO_MS non tiene più il
// posto: la coda non si blocca mai per una risposta che non arriva.
//
// File puro: niente client Supabase né interfaccia (li aggancia
// src/lib/invocaFunzione.ts), così lo provano i test vitest.

/** Dopo l'ultima chiamata di una generazione il posto resta suo per questo tempo. */
export const PAUSA_DOPO_MS = 1_500;

/** Chiamate lunghe al massimo insieme, anche dentro la stessa generazione. */
export const TETTO_CHIAMATE = 6;

/** Oltre questo tempo una chiamata non tiene più il posto (il server chiude a 150 s). */
export const FERMA_DOPO_MS = 200_000;

export const MESSAGGIO_IN_CODA = 'In coda: parte appena finisce quella in corso';

/** Le funzioni del server che generano a lungo, con il nome da mostrare. */
export const FUNZIONI_LUNGHE: Readonly<Record<string, string>> = {
  'generate-stories': 'Storie',
  'generate-content': 'Post',
  // Le idee dei post chiesti insieme: passo della stessa generazione dei post
  // (revisione v5, «expand-topic fuori dalla coda»).
  'expand-topic': 'Idee per i post',
  'generate-carousel-slides': 'Carosello',
  'generate-carousel-images': 'Immagini',
  'generate-reel-script': 'Copione del reel',
  'duplica-video': 'Video da rifare',
  'find-trends': 'Tendenze',
  'analyze-competitors': 'Analisi dei concorrenti',
};

/**
 * Vero se la chiamata è una generazione lunga. L'etichettatura delle foto del
 * brand passa da generate-carousel-images ma dura pochi secondi: resta fuori.
 */
export function eGenerazioneLunga(funzione: string, body?: unknown): boolean {
  if (!Object.prototype.hasOwnProperty.call(FUNZIONI_LUNGHE, funzione)) return false;
  const azione = (body as { action?: unknown } | null | undefined)?.action;
  return azione !== 'etichetta';
}

let contatoreGruppi = 0;

/** Un gruppo nuovo: tutte le chiamate di una generazione lo condividono. */
export function nuovoGruppo(prefisso = 'generazione'): string {
  contatoreGruppi += 1;
  return `${prefisso}-${Date.now().toString(36)}-${contatoreGruppi}`;
}

export interface OpzioniLavoro {
  /** Stesso gruppo = stessa generazione: le chiamate partono insieme. Di serie, uno nuovo. */
  gruppo?: string;
  /** Nome per i messaggi («Storie», «Post»…). */
  nome?: string;
  /** Se si chiude mentre la chiamata aspetta, esce dalla coda senza partire. */
  segnale?: AbortSignal;
  /** Chiamata nel momento in cui la chiamata parte davvero (per i tempi massimi). */
  alPartire?: () => void;
}

export interface StatoCoda {
  /** Nome della generazione che tiene il posto, o null. */
  inCorso: string | null;
  /** Nomi delle generazioni che aspettano, in ordine di arrivo. */
  inAttesa: string[];
  /** Chiamate lunghe in corso che contano (le ferme no). */
  chiamateAttive: number;
}

/** Avviso «in coda»: può restituire una funzione che lo chiude quando la generazione parte. */
export type Avviso = (info: { nome: string; inCorso: string }) => (() => void) | void;

export interface OpzioniCoda {
  pausaDopoMs?: number;
  tetto?: number;
  fermaDopoMs?: number;
  avvisa?: Avviso;
}

interface Attesa {
  gruppo: string;
  nome: string;
  parti: () => void;
  rifiuta: (e: unknown) => void;
  segnale?: AbortSignal;
  viaSegnale?: () => void;
}

interface Attiva {
  gruppo: string;
  ferma: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

function erroreAnnullato(): Error {
  const e = new Error('Generazione annullata prima di partire');
  e.name = 'AbortError';
  return e;
}

export class CodaGenerazioni {
  private readonly pausaDopoMs: number;
  private readonly tetto: number;
  private readonly fermaDopoMs: number;
  private readonly avvisa?: Avviso;

  private posto: { gruppo: string; nome: string } | null = null;
  private readonly attive = new Map<number, Attiva>();
  private attesa: Attesa[] = [];
  private rilascio?: ReturnType<typeof setTimeout>;
  private readonly avvisi = new Map<string, (() => void) | void>();
  private readonly ascoltatori = new Set<(s: StatoCoda) => void>();
  private prossimoId = 1;

  constructor(opz: OpzioniCoda = {}) {
    this.pausaDopoMs = opz.pausaDopoMs ?? PAUSA_DOPO_MS;
    this.tetto = Math.max(1, opz.tetto ?? TETTO_CHIAMATE);
    this.fermaDopoMs = opz.fermaDopoMs ?? FERMA_DOPO_MS;
    this.avvisa = opz.avvisa;
  }

  /** Esegue `lavoro` appena tocca a lui; la promessa è quella del lavoro. */
  esegui<T>(lavoro: () => Promise<T>, o: OpzioniLavoro = {}): Promise<T> {
    const gruppo = o.gruppo ?? nuovoGruppo('sola');
    const nome = o.nome ?? 'Generazione';
    if (o.segnale?.aborted) return Promise.reject(erroreAnnullato());

    return new Promise<T>((risolvi, rifiuta) => {
      const parti = () => {
        const id = this.prossimoId++;
        const a: Attiva = { gruppo, ferma: false };
        a.timer = setTimeout(() => {
          a.ferma = true;
          this.dopoCambio();
        }, this.fermaDopoMs);
        this.attive.set(id, a);
        try {
          o.alPartire?.();
        } catch {
          /* chi ascolta non deve fermare la chiamata */
        }
        let p: Promise<T>;
        try {
          p = Promise.resolve(lavoro());
        } catch (e) {
          p = Promise.reject(e);
        }
        p.then(risolvi, rifiuta).finally(() => this.fine(id));
      };

      const voce: Attesa = { gruppo, nome, parti, rifiuta, segnale: o.segnale };
      if (o.segnale) {
        voce.viaSegnale = () => this.togli(voce);
        o.segnale.addEventListener('abort', voce.viaSegnale, { once: true });
      }
      this.attesa.push(voce);
      this.avanza();
      this.avvisaChiAspetta();
      this.notifica();
    });
  }

  stato(): StatoCoda {
    const inAttesa: string[] = [];
    const visti = new Set<string>();
    for (const v of this.attesa) {
      if (v.gruppo === this.posto?.gruppo || visti.has(v.gruppo)) continue;
      visti.add(v.gruppo);
      inAttesa.push(v.nome);
    }
    return { inCorso: this.posto?.nome ?? null, inAttesa, chiamateAttive: this.viveTotali() };
  }

  /** Avvisa a ogni cambio della coda; restituisce la funzione per smettere. */
  iscriviti(fn: (s: StatoCoda) => void): () => void {
    this.ascoltatori.add(fn);
    return () => {
      this.ascoltatori.delete(fn);
    };
  }

  // ── interno ──────────────────────────────────────────────────────────

  private vive(gruppo: string): number {
    let n = 0;
    for (const a of this.attive.values()) if (a.gruppo === gruppo && !a.ferma) n++;
    return n;
  }

  private viveTotali(): number {
    let n = 0;
    for (const a of this.attive.values()) if (!a.ferma) n++;
    return n;
  }

  /** Fa partire tutto quello che può partire adesso, in ordine di arrivo. */
  private avanza(): void {
    let i = 0;
    while (i < this.attesa.length && this.viveTotali() < this.tetto) {
      const v = this.attesa[i];
      if (this.posto === null) this.posto = { gruppo: v.gruppo, nome: v.nome };
      if (v.gruppo !== this.posto.gruppo) {
        i++;
        continue;
      }
      this.attesa.splice(i, 1);
      if (v.segnale && v.viaSegnale) v.segnale.removeEventListener('abort', v.viaSegnale);
      if (this.rilascio !== undefined) {
        clearTimeout(this.rilascio);
        this.rilascio = undefined;
      }
      this.chiudiAvviso(v.gruppo);
      v.parti();
    }
  }

  private dopoCambio(): void {
    this.avanza();
    if (this.posto && this.vive(this.posto.gruppo) === 0) this.programmaRilascio();
    this.avvisaChiAspetta();
    this.notifica();
  }

  private fine(id: number): void {
    const a = this.attive.get(id);
    if (!a) return;
    if (a.timer !== undefined) clearTimeout(a.timer);
    this.attive.delete(id);
    this.dopoCambio();
  }

  private programmaRilascio(): void {
    if (this.rilascio !== undefined) return;
    this.rilascio = setTimeout(() => {
      this.rilascio = undefined;
      if (this.posto && this.vive(this.posto.gruppo) === 0) this.posto = null;
      this.avanza();
      if (this.posto && this.vive(this.posto.gruppo) === 0) this.programmaRilascio();
      this.avvisaChiAspetta();
      this.notifica();
    }, this.pausaDopoMs);
  }

  private togli(voce: Attesa): void {
    const i = this.attesa.indexOf(voce);
    if (i < 0) return;
    this.attesa.splice(i, 1);
    if (!this.attesa.some((v) => v.gruppo === voce.gruppo)) this.chiudiAvviso(voce.gruppo);
    voce.rifiuta(erroreAnnullato());
    this.notifica();
  }

  /**
   * Avvisa chi aspetta il turno di un'altra generazione che sta lavorando:
   * un avviso per gruppo. Niente avviso se aspetta solo il tetto della sua
   * stessa generazione, o la pausa di un secondo e mezzo dopo la fine di
   * quella prima (il passo dopo di una generazione non deve far lampeggiare
   * il messaggio).
   */
  private avvisaChiAspetta(): void {
    for (const v of this.attesa) this.avvisaSeServe(v);
  }

  private avvisaSeServe(voce: Attesa): void {
    if (!this.posto || this.posto.gruppo === voce.gruppo || this.avvisi.has(voce.gruppo)) return;
    if (this.vive(this.posto.gruppo) === 0) return;
    let chiudi: (() => void) | void = undefined;
    try {
      chiudi = this.avvisa?.({ nome: voce.nome, inCorso: this.posto.nome });
    } catch {
      /* un avviso che fallisce non ferma la coda */
    }
    this.avvisi.set(voce.gruppo, chiudi);
  }

  private chiudiAvviso(gruppo: string): void {
    if (!this.avvisi.has(gruppo)) return;
    const chiudi = this.avvisi.get(gruppo);
    this.avvisi.delete(gruppo);
    try {
      if (typeof chiudi === 'function') chiudi();
    } catch {
      /* ignora */
    }
  }

  private notifica(): void {
    if (this.ascoltatori.size === 0) return;
    const s = this.stato();
    for (const fn of this.ascoltatori) {
      try {
        fn(s);
      } catch {
        /* un ascoltatore rotto non ferma la coda */
      }
    }
  }
}
