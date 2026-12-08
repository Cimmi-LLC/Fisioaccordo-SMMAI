// Storie: ricerca delle foto e messaggi d'errore (funzioni pure, provate nei test).
//
// Perché esiste. Test del reparto social del 09/11/2026: 10 storie hanno fatto
// 100 chiamate alla funzione delle foto (la pagina rilanciava la ricerca a
// ogni aggiornamento, e una ricerca già in corso non veniva riconosciuta), il
// server è andato in 401/504 e l'unica scritta a schermo era «Errore.
// Riprova.». Qui: una chiamata per foto, poche insieme, un tempo massimo, una
// pausa dopo un errore, e il motivo detto in italiano.

import { contrasto } from './brand/layouts';
import { extractErrorMessage, messaggioErrore } from './errors';

export type MotivoFoto = 'tempo' | 'errore' | 'nessuna';

export type EsitoFoto = { url: string | null; motivo: MotivoFoto | null };

/** Risposta di chi cerca davvero la foto (la funzione edge). */
export type RispostaFoto = { url?: string | null; errore?: string | null };

/**
 * Posto di una storia nel piano delle foto della sua generazione: le query
 * di tutte le storie con foto (nell'ordine in cui si vedono) e quale è la
 * sua. Il server spartisce le foto del brand sull'intero piano, così la
 * stessa foto non finisce su tutte le storie (prova del 18/11/2026: 7 su 10).
 */
export type PostoNelPiano = { id: string; query: string[]; indice: number };

/** Storie con foto per piano: oltre questo numero si apre un piano nuovo (il server ne accetta 40). */
export const FOTO_PER_PIANO = 40;

/**
 * Piano delle foto di una generazione: per ogni storia il suo posto, o null
 * se la storia non ha foto. Si fa una volta, quando arrivano le storie: chi
 * rigenera una storia tiene il posto (e la foto del brand) che aveva.
 */
export function pianoFotoStorie<T extends { photoQuery?: string | null }>(
  storie: T[],
  conFoto: (storia: T) => boolean,
  id: string,
  /** Testo della storia per il piano (titolo + ricerca): di serie la sola ricerca. */
  testoPiano: (storia: T) => string = (s) => String(s?.photoQuery || '').trim(),
): Array<PostoNelPiano | null> {
  const posti: number[] = [];
  storie.forEach((s, i) => { if (conFoto(s) && String(s?.photoQuery || '').trim()) posti.push(i); });
  const esito: Array<PostoNelPiano | null> = storie.map(() => null);
  for (let da = 0; da < posti.length; da += FOTO_PER_PIANO) {
    const blocco = posti.slice(da, da + FOTO_PER_PIANO);
    const query = blocco.map((i) => testoPiano(storie[i]).slice(0, 120));
    const idBlocco = `${id}/${da / FOTO_PER_PIANO}`;
    blocco.forEach((i, k) => { esito[i] = { id: idBlocco, query, indice: k }; });
  }
  return esito;
}

export type OpzioniCercaFoto = {
  /** `segnale` si chiude allo scadere del tempo massimo: la richiesta va chiusa davvero. */
  chiama: (query: string, brandId: string | null, piano?: PostoNelPiano | null, segnale?: AbortSignal) => Promise<RispostaFoto>;
  /** Ricerche in corso insieme (le altre aspettano il loro turno). */
  inParallelo?: number;
  /** Oltre questo tempo la storia esce senza foto. */
  tempoMassimoMs?: number;
  /** Dopo un errore la stessa ricerca non riparte da sola per questo tempo. */
  riposoErroreMs?: number;
  adesso?: () => number;
};

export const FOTO_IN_PARALLELO = 3;
export const FOTO_TEMPO_MASSIMO_MS = 75_000;
export const FOTO_RIPOSO_ERRORE_MS = 60_000;

/** Frase breve da mostrare sulla storia rimasta senza foto. */
export function fraseSenzaFoto(motivo: MotivoFoto | null): string {
  if (motivo === 'tempo') return 'La foto non è arrivata in tempo';
  if (motivo === 'nessuna') return 'Nessuna foto adatta trovata';
  return 'La foto non è arrivata';
}

/**
 * Cercatore di foto con memoria: una chiamata per ricerca, riusata da chi la
 * chiede mentre è in corso e dopo che è riuscita.
 */
export function creaCercaFoto(opzioni: OpzioniCercaFoto) {
  const inParallelo = Math.max(1, opzioni.inParallelo ?? FOTO_IN_PARALLELO);
  const tempoMassimo = opzioni.tempoMassimoMs ?? FOTO_TEMPO_MASSIMO_MS;
  const riposo = opzioni.riposoErroreMs ?? FOTO_RIPOSO_ERRORE_MS;
  const adesso = opzioni.adesso ?? (() => Date.now());

  const riuscite = new Map<string, string>();
  const fallite = new Map<string, { quando: number; motivo: MotivoFoto }>();
  const inCorso = new Map<string, Promise<EsitoFoto>>();
  const coda: Array<() => void> = [];
  let attive = 0;

  const turno = (): Promise<void> => {
    if (attive < inParallelo) { attive++; return Promise.resolve(); }
    return new Promise((via) => coda.push(() => { attive++; via(); }));
  };
  const libera = () => {
    attive--;
    const prossimo = coda.shift();
    if (prossimo) prossimo();
  };

  const unaRicerca = async (query: string, brandId: string | null, piano: PostoNelPiano | null): Promise<EsitoFoto> => {
    await turno();
    let sveglia: ReturnType<typeof setTimeout> | undefined;
    const ctrl = new AbortController();
    try {
      const scaduto = new Promise<EsitoFoto>((r) => {
        sveglia = setTimeout(() => { ctrl.abort(); r({ url: null, motivo: 'tempo' }); }, tempoMassimo);
      });
      const chiamata = opzioni.chiama(query, brandId, piano, ctrl.signal).then<EsitoFoto, EsitoFoto>(
        (r) => (r?.url ? { url: r.url, motivo: null } : { url: null, motivo: r?.errore ? 'errore' : 'nessuna' }),
        () => ({ url: null, motivo: 'errore' }),
      );
      return await Promise.race([chiamata, scaduto]);
    } finally {
      if (sveglia) clearTimeout(sveglia);
      libera();
    }
  };

  /**
   * `forza`: riprova anche se la stessa ricerca è appena fallita («Riprova la foto»).
   * `piano`: posto della storia nel piano delle foto; due storie con la stessa
   * query ma posti diversi sono due ricerche diverse.
   */
  const cerca = (
    query: string | null | undefined,
    brandId?: string | null,
    opz: { forza?: boolean; piano?: PostoNelPiano | null } = {},
  ): Promise<EsitoFoto> => {
    const q = (query || '').trim();
    if (!q) return Promise.resolve({ url: null, motivo: 'nessuna' });
    const piano = opz.piano || null;
    const chiave = `${brandId || '-'}::${q}${piano ? `::${piano.id}#${piano.indice}` : ''}`;
    const pronta = riuscite.get(chiave);
    if (pronta) return Promise.resolve({ url: pronta, motivo: null });
    const corso = inCorso.get(chiave);
    if (corso) return corso;
    const fallita = fallite.get(chiave);
    if (fallita && !opz.forza && adesso() - fallita.quando < riposo) {
      return Promise.resolve({ url: null, motivo: fallita.motivo });
    }
    const p = unaRicerca(q, brandId || null, piano).then((esito) => {
      inCorso.delete(chiave);
      if (esito.url) { riuscite.set(chiave, esito.url); fallite.delete(chiave); }
      else fallite.set(chiave, { quando: adesso(), motivo: esito.motivo || 'errore' });
      return esito;
    });
    inCorso.set(chiave, p);
    return p;
  };

  return { cerca };
}

/** Il servizio che scrive le storie è pieno di richieste (503 dal modello). */
export const SERVIZIO_CARICO = 'Il servizio di scrittura è molto carico in questo momento. Riprova tra 30 secondi.';
/** Il servizio che scrive le storie ha finito la sua quota (429 dal modello). */
export const SERVIZIO_QUOTA = 'Il servizio di scrittura ha ricevuto troppe richieste. Riprova tra qualche minuto.';

// Nomi di modelli e fornitori: non si mostrano mai a chi usa la piattaforma.
const NOME_TECNICO = /\b(?:gemini|gpt|openai|claude|anthropic|llm|ai api|api error)\b/i;

/**
 * Messaggio per chi ha premuto «Genera le Storie» e non le ha avute: la
 * traduzione comune degli errori (src/lib/errors.ts). Le frasi del server già
 * in italiano passano così come sono. Revisione v4: niente più «di solito al
 * secondo tentativo passa», che a 18 e a 30 storie non era vero. Revisione
 * v6: «Gemini è temporaneamente sovraccarico…» si leggeva a vista; il nome del
 * modello non si mostra, anche finché la funzione pubblicata è quella vecchia.
 */
export function messaggioErroreStorie(err: unknown): string {
  const m = extractErrorMessage(err, '');
  if (NOME_TECNICO.test(m)) {
    if (/sovraccaric|overload|\b503\b|unavailable/i.test(m)) return SERVIZIO_CARICO;
    if (/quota|\b429\b|rate.?limit|resource.?exhausted/i.test(m)) return SERVIZIO_QUOTA;
    return 'Le storie non sono arrivate. Riprova fra un minuto; se succede ancora, scrivici.';
  }
  return messaggioErrore(err, 'Le storie non sono arrivate. Riprova fra un minuto.');
}

/**
 * Il numero con la parola giusta: 1 → «1 storia», 3 → «3 storie».
 * Revisione v6: «Scrivo 1 storie», «1 storie scaricate!».
 */
export function conNumero(n: number, singolare: string, plurale: string): string {
  return `${n} ${n === 1 ? singolare : plurale}`;
}

/** «1 storia», «6 storie». */
export const nStorie = (n: number): string => conNumero(n, 'storia', 'storie');
/** «1 recensione», «3 recensioni». */
export const nRecensioni = (n: number): string => conNumero(n, 'recensione', 'recensioni');

/**
 * Quando un lotto arriva a metà: «Sono arrivate 5 storie su 6. 1 non è
 * arrivata: <motivo> Quelle arrivate restano qui sotto.» (v6: «Sono arrivate 1
 * storie su 6»).
 */
export function fraseStorieArrivate(arrivate: number, chieste: number, mancanti: number, motivo: string): string {
  const su = arrivate === 1 ? `È arrivata 1 storia su ${chieste}.` : `Sono arrivate ${arrivate} storie su ${chieste}.`;
  const non = mancanti === 1 ? '1 non è arrivata' : `${mancanti} non sono arrivate`;
  const resto = arrivate === 1 ? 'Quella arrivata resta qui sotto.' : 'Quelle arrivate restano qui sotto.';
  return `${su} ${non}: ${String(motivo || '').trim()} ${resto}`.replace(/\s{2,}/g, ' ');
}

/** true quando conviene ritentare da soli una volta (risposta non leggibile). */
export function rispostaNonLeggibile(err: unknown): boolean {
  const t = err instanceof Error ? err.message : '';
  return /no json array|unexpected token|unexpected end|is not valid json/i.test(t);
}

/** Inchiostro usato al posto di un colore del brand troppo chiaro. */
export const INCHIOSTRO_STORIE = '#1f2430';

/**
 * Colore per testi e pulsanti delle storie, che hanno il fondo chiaro: un
 * colore del brand che sul bianco non si legge (giallo, menta, azzurro
 * pallido) lascia il posto all'inchiostro. Prova del 10/11/2026: le storie
 * di un brand giallo uscivano con il testo giallo su fondo chiaro.
 */
export function coloreLeggibile(hex: string | null | undefined, minimo = 2.2): string {
  const c = String(hex || '').trim();
  if (!/^#[0-9a-f]{6}$/i.test(c)) return INCHIOSTRO_STORIE;
  return contrasto(c, '#ffffff') >= minimo ? c : INCHIOSTRO_STORIE;
}

// ── Tipologie ───────────────────────────────────────────────────────────

export type TipoStoria = { id: string; label: string; emoji: string };

/**
 * Tipologie delle storie. Revisione v4 (27/11/2026): «Prima e Dopo» è
 * diventata «Cosa succede in visita» (il prima/dopo per un sanitario è una
 * promessa di risultato).
 */
export const TIPI_STORIA: TipoStoria[] = [
  { id: 'quiz', label: 'Quiz (2 card)', emoji: '❓' },
  { id: 'curiosita', label: 'Curiosità', emoji: '💡' },
  { id: 'mito_verita', label: 'Mito o Verità?', emoji: '🔍' },
  { id: 'consiglio', label: 'Consiglio', emoji: '🌿' },
  { id: 'sapevi_che', label: 'Lo Sapevi Che?', emoji: '🧠' },
  { id: 'domanda_aperta', label: 'Domanda Aperta', emoji: '💬' },
  { id: 'mini_esercizio', label: 'Mini Esercizio', emoji: '🏃' },
  { id: 'cosa_succede_visita', label: 'Cosa succede in visita', emoji: '🩺' },
];

/** Tipologie (e card) che possono avere la foto. I quiz no: c'è l'adesivo. */
export const TIPI_CON_FOTO = ['curiosita', 'consiglio', 'mini_esercizio', 'mito_verita', 'sapevi_che', 'domanda_aperta', 'cosa_succede_visita', 'prima_dopo'];

/** Solo le tipologie che esistono ancora (una scelta salvata può avere «prima_dopo»). */
export function tipiValidi(scelti: unknown): string[] {
  const ids = new Set(TIPI_STORIA.map((t) => t.id));
  const lista = (Array.isArray(scelti) ? scelti : []).map((x) => (x === 'prima_dopo' ? 'cosa_succede_visita' : String(x))).filter((x) => ids.has(x));
  return [...new Set(lista)];
}

type ConTipo = { type?: string | null; cardType?: string | null; typeLabel?: string | null; sondaggio?: boolean | null };

/**
 * Scritta della tipologia sulla storia. Revisione v4: in «Solo testo»
 * l'etichetta restava un pallino vuoto quando il modello non scriveva
 * typeLabel. Ora la scritta viene dal tipo, sempre.
 */
export function etichettaTipo(s: ConTipo | null | undefined): string {
  if (s?.cardType === 'quiz_domanda') return s?.sondaggio ? 'Sondaggio' : 'Quiz';
  if (s?.cardType === 'quiz_risposta') return s?.sondaggio ? 'Dopo il sondaggio' : 'Risposta del quiz';
  if (s?.type === 'prima_dopo') return 'Cosa succede in visita';
  const t = TIPI_STORIA.find((x) => x.id === s?.type);
  if (t) return t.label.replace(/\s*\(.*\)$/, '');
  const scritta = String(s?.typeLabel || '').trim();
  return scritta || 'Storia';
}

// ── Generazione a blocchi ───────────────────────────────────────────────
//
// Revisione v4: oltre le 12 storie non usciva niente. A 30 la risposta
// arrivava troncata (tutte le storie in una chiamata sola, «formato che non
// riesco a leggere»), a 18 il server non rispondeva in tempo. Ora si chiede
// un blocco da 6 per chiamata, tutti insieme; i blocchi riusciti restano e si
// ritenta solo quello fallito.

/**
 * Recensioni in grafica: una per storia. Revisione v5 (02/12/2026): tre
 * recensioni corte finivano in una sola storia; ora ognuna ha la sua, così il
 * semaforo e il taglio dell'esito valgono per quella recensione sola.
 */
export function unaRecensionePerStoria<T>(recensioni: T[] | null | undefined): T[] {
  return (Array.isArray(recensioni) ? recensioni : []).filter(Boolean);
}

export const STORIE_PER_BLOCCO = 6;
/** Il massimo che la generazione a blocchi sa fare (serve alla prova a 30). */
export const STORIE_MASSIMO = 30;
/**
 * Il massimo del cursore. Revisione v5 (02/12/2026): la prova a 30 storie, dopo
 * cui il 27/11 la piattaforma si era fermata per tutti, non è ancora stata
 * ripetuta: «Finché non è fatta, fermare il cursore a 18». Si riporta a
 * STORIE_MASSIMO solo dopo la prova con lo sviluppatore e i log aperti.
 */
export const STORIE_CURSORE_MASSIMO = 18;
/**
 * La riga sotto il cursore, scritta per il terapista. Revisione v6: diceva
 * «oltre, la prova con 30 storie non è ancora stata fatta», cioè lo stato dei
 * nostri test; il limite a 18 resta, la frase dice cosa ci guadagna chi genera.
 */
export const RIGA_CURSORE = `Al massimo ${STORIE_CURSORE_MASSIMO} storie per volta: così arrivano tutte in tempi brevi.`;
/** Oltre questo tempo un blocco si chiude (il server si ferma prima, a 100 s). */
export const BLOCCO_TEMPO_MASSIMO_MS = 120_000;

/** Quante storie per blocco: 14 → [6, 6, 2]. */
export function dividiInBlocchi(qty: number, dimensione = STORIE_PER_BLOCCO): number[] {
  const n = Math.max(1, Math.min(STORIE_MASSIMO, Math.round(Number(qty) || 1)));
  const d = Math.max(1, Math.round(dimensione));
  const out: number[] = [];
  for (let resto = n; resto > 0; resto -= d) out.push(Math.min(d, resto));
  return out;
}

export type EsitoBlocchi<T> = {
  /** Le storie arrivate, nell'ordine dei blocchi. */
  storie: T[];
  /** Per ogni blocco le sue storie, o null se non è arrivato. */
  blocchi: Array<T[] | null>;
  /** Contenuti chiesti dai blocchi non arrivati. */
  mancanti: number;
  /** L'ultimo errore di ogni blocco non arrivato. */
  errori: unknown[];
};

export type OpzioniBlocchi = {
  dimensione?: number;
  /** Tentativi in più per un blocco fallito (gli altri non si rifanno). */
  ritentativi?: number;
  pausaMs?: number;
  /** Avvisa a ogni blocco arrivato (pronti, totale). */
  avanzamento?: (pronti: number, totale: number) => void;
};

/**
 * Genera `qty` contenuti a blocchi, tutti i blocchi insieme. Un blocco che
 * fallisce (o torna vuoto) si ritenta da solo; quelli riusciti restano.
 */
export async function generaABlocchi<T>(
  qty: number,
  genera: (n: number, indice: number, totale: number) => Promise<T[]>,
  opz: OpzioniBlocchi = {},
): Promise<EsitoBlocchi<T>> {
  const misure = dividiInBlocchi(qty, opz.dimensione);
  const ritentativi = Math.max(0, opz.ritentativi ?? 1);
  const pausa = Math.max(0, opz.pausaMs ?? 1500);
  const blocchi: Array<T[] | null> = misure.map(() => null);
  const errori: Array<unknown> = misure.map(() => null);
  let pronti = 0;
  await Promise.all(misure.map(async (n, k) => {
    for (let tentativo = 0; tentativo <= ritentativi; tentativo++) {
      if (tentativo > 0 && pausa) await new Promise((r) => setTimeout(r, pausa));
      try {
        const lista = await genera(n, k, misure.length);
        if (!Array.isArray(lista) || lista.length === 0) throw new Error('Nessuna storia nel blocco');
        blocchi[k] = lista;
        errori[k] = null;
        pronti++;
        opz.avanzamento?.(pronti, misure.length);
        return;
      } catch (e) {
        errori[k] = e;
      }
    }
  }));
  return {
    storie: blocchi.flatMap((b) => b || []),
    blocchi,
    mancanti: misure.reduce((tot, n, k) => tot + (blocchi[k] ? 0 : n), 0),
    errori: errori.filter((e) => e !== null),
  };
}

/** Contenuti in una lista di card: un quiz (domanda + risposta) vale uno. */
export function contaContenuti(storie: Array<{ cardType?: string | null }>): number {
  return (storie || []).filter((s) => s?.cardType !== 'quiz_risposta').length;
}

/**
 * Tempo d'attesa stimato sul numero chiesto: i blocchi vanno insieme, quindi
 * conta il blocco più grande più un po' per ogni blocco in più.
 * Revisione v7 (08/12/2026): misurate 6 storie in 5 secondi e 18 storie (21
 * card) in 5 secondi; la stima di prima diceva 30-55 secondi per 6.
 */
export function stimaTempo(qty: number): { min: number; max: number; testo: string } {
  const misure = dividiInBlocchi(qty);
  const grande = Math.max(...misure);
  const tondo = (x: number) => Math.max(5, Math.round(x / 5) * 5);
  const min = 5;
  const max = Math.max(10, tondo(8 + grande + (misure.length - 1) * 2));
  const testo = max < 90 ? `${min}-${max} secondi` : `${Math.max(1, Math.round(min / 60))}-${Math.ceil(max / 60)} minuti`;
  return { min, max, testo };
}

/**
 * Legge l'array JSON delle storie. Se la risposta è arrivata a metà tiene le
 * storie complete che ci sono (meglio 5 storie che nessuna).
 */
export function leggiArrayStorie<T = Record<string, unknown>>(raw: string): T[] {
  const pulito = String(raw || '').replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  const s = pulito.indexOf('[');
  if (s === -1) throw new Error('No JSON array');
  const e = pulito.lastIndexOf(']');
  if (e > s) {
    try { return JSON.parse(pulito.slice(s, e + 1)); } catch { /* troncato o sporco: sotto */ }
  }
  let fine = pulito.lastIndexOf('}');
  for (let giri = 0; fine > s && giri < 60; giri++) {
    try {
      const lista = JSON.parse(pulito.slice(s, fine + 1) + ']');
      if (Array.isArray(lista)) return lista;
    } catch { /* prova la graffa prima */ }
    fine = pulito.lastIndexOf('}', fine - 1);
  }
  throw new Error('No JSON array');
}

// ── Titoli ──────────────────────────────────────────────────────────────

/**
 * Al massimo `massimo` punti esclamativi nei titoli di un lotto (revisione v4:
 * c'erano in quasi tutti). Gli altri diventano un punto o spariscono.
 */
export function limitaEsclamativi<T extends { headline?: string | null }>(storie: T[], massimo = 1): T[] {
  let usati = 0;
  return (storie || []).map((s) => {
    const h = String(s?.headline || '');
    if (!h.includes('!')) return s;
    if (usati < massimo) {
      usati++;
      return { ...s, headline: h.replace(/!{2,}/g, '!').replace(/!(?=.*!)/g, '.') };
    }
    const nuovo = h.replace(/\s*!+\s*$/, '').replace(/!+/g, '.').replace(/\s+\./g, '.').trim();
    return { ...s, headline: nuovo };
  });
}

const TITOLO_PROMESSA = /\bsollievo\b|\baddio\b|\bvia\s+(?:il|la|lo|i|le|gli)\b|\bbasta\s+(?:con\s+)?(?:il|la|lo|i|le|gli)?\s*(?:dolor|mal|fastidi)\p{L}*|\brisolv\p{L}*|\bguari\p{L}*|\belimin\p{L}*|\bliberat\p{L}*\s+da\b|\bliberati\b|\bin\s+pochi\s+(?:giorni|minuti|secondi)\b|\bsubito\b|\brapid[oaie]\b|\bveloce\b|\bimmediat\p{L}*|\bper\s+sempre\b|\bdefinitiv\p{L}*|\bmiracol\p{L}*|\bsenza\s+(?:più\s+)?dolore\b/iu;

/** Il titolo promette un esito («Sollievo rapido per il collo!») invece di dire cosa c'è nella storia. */
export function titoloConPromessa(titolo: string | null | undefined): boolean {
  return TITOLO_PROMESSA.test(String(titolo || ''));
}

// ── Recensioni ──────────────────────────────────────────────────────────

/**
 * Nome da mettere in grafica: con «solo iniziali» (di serie) «Maria Rossi»
 * diventa «M. R.» (revisione v4: in grafica c'erano nome e cognome).
 */
export function nomeInGrafica(nome: string | null | undefined, soloIn: boolean, iniziali: (n: string) => string): string {
  const n = String(nome || '').trim();
  if (!n) return '';
  return soloIn ? iniziali(n) : n;
}
