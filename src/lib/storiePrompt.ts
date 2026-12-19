// Storie: il prompt di un blocco, il brief del brand e i controlli su ogni
// storia (funzioni pure, provate nei test).
//
// Note revisione v4 del reparto social (27/11/2026):
// - titoli con promessa («Sollievo rapido per il collo!») e punto esclamativo
//   quasi ovunque;
// - temi fuori nicchia (esercizio per la schiena su uno studio di cervicale e
//   vertigini);
// - le frasi dei pazienti e la convinzione da ribaltare del Brand Kit
//   comparivano solo in un quiz.
// Ora le storie leggono gli stessi campi del brief dei caroselli, ogni blocco
// riceve l'elenco delle sue storie con lo spunto di ognuna, e ogni storia
// passa dal semaforo comune (src/lib/brand/semaforo.ts).

import { REGOLA_CLAIM, regolaCoseDelBrand, senzaClaim } from './brand/metodoCopy';
import {
  FRASE_CAUTELA, regolaSemaforo, autotestSenzaCautela, avvisiSemaforo, esitiInRecensione, haAzionePerIlPaziente,
  recensioneSenzaEsiti as recensioneSenzaEsitiNucleo, regolaCampoDelloStudio, regolaData, regolaFattiStudio, regolaUltimiContenuti,
  type ContenutoPrecedente,
} from './brand/semaforo';
import { regolaServiziDelloStudio } from './brand/serviziDelloStudio';
import { getProfession, type ChiPubblica, type ProfessionEsempi, type ResolvedProfession } from './brand/profession';
import { bloccoChiPubblica, centroDaMovimento, delMovimento, profiloDelTema } from './brand/specialisti';
import { distrettiIn } from './brand/fotoStorie';
import { TIPI_STORIA, etichettaTipo, limitaEsclamativi, titoloConPromessa } from './storie';

/** Campi del Brand Kit che servono alle storie (gli stessi del brief dei caroselli). */
export type KitStorie = {
  descrizione?: string | null;
  mission?: string | null;
  identita_core?: string | null;
  target_pazienti?: string | null;
  servizi?: string[] | null;
  temi_chiave?: string[] | null;
  vantaggi_competitivi?: string[] | null;
  cta_suggerite?: string[] | null;
  frasi_pazienti?: string[] | null;
  convinzione_da_ribaltare?: string | null;
  profilo_detestato?: string | null;
  /** Colonna in una migrazione non ancora applicata: vuota se manca. */
  fatti_studio?: string | null;
  persona_scrittura?: string | null;
};

export type ProfessioneStorie = {
  label: string;
  settore: string;
  promptContext?: string;
  clientePlurale: string;
  photoExamples?: string[];
  /** La professione risolta dal Brand Kit (revisione 15): esempi, luogo e, per un centro, lo specialista del tema. */
  resolved?: ResolvedProfession | null;
};

export type ClienteStorie = {
  name?: string | null;
  city?: string | null;
  tone?: string | null;
  focus?: string | null;
  profession?: ProfessioneStorie | null;
  sanitario?: boolean;
  coseDaNonDire?: string[] | null;
  kit?: KitStorie | null;
  clientInfo?: { description?: string | null; services?: string[] | null; target_pazienti?: string | null; error?: unknown } | null;
};

/** Una storia da scrivere: la tipologia e, se c'è, lo spunto dal Brand Kit. */
export type Compito = { tipo: string; spunto?: string };

const lista = (v: unknown): string[] => (Array.isArray(v) ? v : []).map((x) => String(x ?? '').trim()).filter(Boolean);
const testo = (v: unknown): string => String(v ?? '').trim();
export const eSanitario = (c: ClienteStorie | null | undefined): boolean => c?.sanitario !== false;

/**
 * Le storie di tutto il lotto, una per una: tipologie a rotazione, le frasi
 * dei pazienti sparse su tutto il lotto (non tutte in un blocco), la
 * convinzione da ribaltare su un «mito o verità» se c'è, e per le altre un
 * tema dello studio diverso, così i blocchi scritti insieme non si ripetono.
 */
export function compitiDelLotto(qty: number, tipi: string[], cliente: ClienteStorie | null | undefined, tema = ''): Compito[] {
  const n = Math.max(1, Math.round(qty));
  const ammessi = tipi.filter((t) => TIPI_STORIA.some((x) => x.id === t));
  const giro = ammessi.length ? ammessi : ['curiosita'];
  const compiti: Compito[] = Array.from({ length: n }, (_, i) => ({ tipo: giro[i % giro.length] }));
  const kit = cliente?.kit || {};

  const frasi = lista(kit.frasi_pazienti);
  if (frasi.length) {
    const passo = Math.max(1, Math.floor(n / frasi.length));
    frasi.forEach((f, j) => {
      const i = j * passo;
      if (i < n) compiti[i].spunto = `parti dalle parole di un paziente: «${f}»${tema ? ' (se c\'entrano con l\'argomento)' : ''}`;
    });
  }
  const convinzione = testo(kit.convinzione_da_ribaltare);
  if (convinzione) {
    const libero = (i: number) => !compiti[i].spunto && compiti[i].tipo !== 'quiz';
    let i = compiti.findIndex((c, k) => c.tipo === 'mito_verita' && libero(k));
    if (i < 0) i = compiti.findIndex((_, k) => libero(k));
    if (i < 0) i = compiti.findIndex((c) => !c.spunto);
    if (i >= 0) compiti[i].spunto = `ribalta la convinzione che lo studio vuole smontare: «${convinzione}»`;
  }
  if (!tema) {
    const temi = [...new Set([...lista(kit.temi_chiave), ...lista(kit.servizi), ...lista(cliente?.clientInfo?.services)])];
    if (temi.length) {
      let k = 0;
      for (const c of compiti) if (!c.spunto) c.spunto = `tema: ${temi[k++ % temi.length]}`;
    }
  } else {
    // Con un argomento scelto ogni storia ne prende un lato diverso, contato
    // su tutto il lotto: i blocchi scritti in parallelo non si vedono fra
    // loro. Prova dal vivo del 01/12/2026: su 14 storie «Mal di testa: è
    // solo stress?» è uscita uguale nel primo e nel terzo blocco.
    compiti.forEach((c, i) => {
      if (c.spunto?.startsWith('ribalta')) return;
      const lato = `lato dell'argomento: ${LATI_DEL_TEMA[i % LATI_DEL_TEMA.length]}`;
      c.spunto = c.spunto ? `${c.spunto}; ${lato}` : lato;
    });
  }
  return compiti;
}

/** I lati di un argomento, uno per storia (10 lati × 8 tipologie: nessuna coppia si ripete fino a 40 storie). */
export const LATI_DEL_TEMA = [
  'da dove nasce nella vita di tutti i giorni',
  'un\'abitudine della giornata che lo peggiora',
  'una convinzione diffusa che non è vera',
  'un gesto semplice da provare',
  'quando è il caso di farsi vedere',
  'cosa guardi tu in visita',
  'chi ne soffre più spesso',
  'il momento della giornata in cui si sente di più',
  'cosa evitare',
  'le domande che ti fanno più spesso',
];

/** «Mal di testa: è solo stress?» → «mal di testa e solo stress». */
function titoloPiano(s: unknown): string {
  return String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/**
 * Per ogni storia del lotto, l'avviso se il titolo è uguale a quello di una
 * storia prima (le risposte dei quiz, «Risposta: B», non contano).
 */
export function avvisiDoppioni(storie: Array<{ headline?: string | null; cardType?: string | null }>): string[][] {
  const visti = new Map<string, number>();
  return storie.map((s, i) => {
    if (s?.cardType === 'quiz_risposta') return [];
    const t = titoloPiano(s?.headline);
    if (!t) return [];
    const prima = visti.get(t);
    if (prima === undefined) {
      visti.set(t, i);
      return [];
    }
    return [`Doppione: stesso titolo della storia ${prima + 1} («${s.headline}») → rigenera questa storia.`];
  });
}

export type ChiDelleStorie = {
  resolved: ResolvedProfession | null;
  chi: ChiPubblica | null;
  /** Gli esempi per le storie della professione (o dello specialista del tema, in un centro). */
  S: ProfessionEsempi['storie'];
  /** Vero se chi parla lavora sul corpo e sul movimento: valgono zone del corpo, esercizi e frase di cautela. */
  movimento: boolean;
  /**
   * Vero se il Mini Esercizio prende sempre la frase di cautela: chi lavora
   * sul movimento, chi non ha una professione, e il centro che ha fra i
   * servizi chi lavora sul movimento (o non dice i servizi), su ogni argomento.
   */
  cautelaEsercizio: boolean;
  luogo: string;
  ilLuogo: string;
  delLuogo: string;
  ilMio: string;
  ilNostro: string;
  /** «dallo studio», «dal centro», «dalla palestra». */
  dalLuogo: string;
};

/**
 * Chi pubblica le storie (revisione 15, 09/12/2026): esempi, luogo e campo
 * della professione del Brand Kit; per un centro, quelli dello specialista
 * che parla sul tema. Senza professione risolta restano gli esempi storici.
 */
export function chiDelleStorie(c: ClienteStorie | null | undefined, tema = ''): ChiDelleStorie {
  const R = c?.profession?.resolved || null;
  const k = lista(c?.kit?.servizi);
  const servizi = k.length ? k : lista(c?.clientInfo?.services);
  const pt = R ? profiloDelTema(R, { tema, servizi }) : null;
  const luogo = R?.profile.luogo || 'studio';
  const palestra = luogo === 'palestra';
  // Senza professione indicata vale il movimento, come sempre: il Mini
  // Esercizio tiene la frase di cautela (revisione della PR #54).
  const movimento = R ? delMovimento(R, { tema, servizi }) : true;
  return {
    resolved: R,
    chi: pt?.chi || null,
    S: (pt?.esempi || getProfession('fisioterapista').esempi).storie,
    movimento,
    cautelaEsercizio: movimento || (R?.id === 'poliambulatorio' && centroDaMovimento(servizi)),
    luogo,
    ilLuogo: palestra ? 'la palestra' : luogo === 'centro' ? 'il centro' : 'lo studio',
    delLuogo: palestra ? 'della palestra' : luogo === 'centro' ? 'del centro' : 'dello studio',
    ilMio: palestra ? 'la mia palestra' : `il mio ${luogo}`,
    ilNostro: palestra ? 'la nostra palestra' : `il nostro ${luogo}`,
    dalLuogo: palestra ? 'dalla palestra' : luogo === 'centro' ? 'dal centro' : 'dallo studio',
  };
}

/** Testo del Brand Kit (le «fonti» del semaforo: i numeri che stanno qui non sono inventati). */
export function testoDelKit(cliente: ClienteStorie | null | undefined, tema = ''): string {
  const k = cliente?.kit || {};
  return [
    tema, cliente?.focus, k.descrizione, k.mission, k.identita_core, k.target_pazienti, k.convinzione_da_ribaltare, k.fatti_studio,
    cliente?.clientInfo?.description, cliente?.clientInfo?.target_pazienti,
    ...lista(k.servizi), ...lista(k.temi_chiave), ...lista(k.vantaggi_competitivi), ...lista(k.cta_suggerite), ...lista(k.frasi_pazienti),
    ...lista(cliente?.clientInfo?.services),
  ].map(testo).filter(Boolean).join('\n');
}

/** Il brief del brand con gli stessi campi dei caroselli (generate-content). */
export function briefStorie(cliente: ClienteStorie | null | undefined): string {
  const k = cliente?.kit || {};
  const sanitario = eSanitario(cliente);
  const servizi = lista(k.servizi).length ? lista(k.servizi) : lista(cliente?.clientInfo?.services);
  const vantaggi = sanitario ? senzaClaim(lista(k.vantaggi_competitivi)).tenute : lista(k.vantaggi_competitivi);
  const temi = lista(k.temi_chiave);
  const frasi = lista(k.frasi_pazienti);
  const convinzione = testo(k.convinzione_da_ribaltare);
  const detestato = testo(k.profilo_detestato);
  const target = testo(k.target_pazienti) || testo(cliente?.clientInfo?.target_pazienti);
  const descrizione = testo(k.descrizione) || testo(cliente?.clientInfo?.description);
  const io = testo(k.persona_scrittura) === 'io';
  const L = chiDelleStorie(cliente);
  const parti = [
    '=== BRIEF DEL BRAND ===',
    descrizione && `Chi è (serve a capire, non da riscrivere): ${descrizione}`,
    target && `A chi parli: ${target}`,
    `Persona: ${io ? `prima persona singolare (io, ${L.ilMio}). Mai «noi».` : `prima persona plurale (noi, ${L.ilNostro}).`}`,
    `Servizi (parla SOLO di questi): ${servizi.length ? servizi.join(' · ') : '(non indicati: non nominare servizi)'}`,
    temi.length && `Temi chiave: ${temi.join(', ')}`,
    vantaggi.length && `Prove ${L.delLuogo} (le uniche citabili): ${vantaggi.join(' · ')}`,
    frasi.length && `=== LE PAROLE DEI PAZIENTI (frasi vere, come le dicono loro) ===\n${frasi.map((f) => `«${f}»`).join('\n')}\n→ Usale in tutte le tipologie, non solo nei quiz: titoli e testi con il loro registro.`,
    convinzione && `=== LA CONVINZIONE DA RIBALTARE, scelta ${L.dalLuogo} ===\n«${convinzione}»`,
    detestato && `=== COME NON SUONARE MAI ===\n${L.ilLuogo.charAt(0).toLocaleUpperCase('it')}${L.ilLuogo.slice(1)} NON vuole somigliare a: ${detestato}.`,
  ];
  return parti.filter(Boolean).join('\n');
}

const LUNGHEZZE: Record<string, string> = {
  curiosita: 'curiosita: 1-2 frasi brevi (max 150 caratteri)',
  sapevi_che: 'sapevi_che: 1-2 frasi brevi (max 150 caratteri)',
  consiglio: 'consiglio: 2-3 frasi corte separate da \\n (max 200 caratteri)',
  mini_esercizio: 'mini_esercizio: 3-4 passi numerati separati da \\n, ogni passo col tu all\'imperativo («Siediti», «Inclina la testa»), mai all\'infinito («Inclinare») (max 200 caratteri). Solo sulla zona che lo studio tratta. Per un profilo sanitario l\'ultima riga è la frase di cautela (non conta nei 200 caratteri)',
  mito_verita: 'mito_verita: 1 affermazione comune + la verità (max 150 caratteri)',
  domanda_aperta: 'domanda_aperta: domanda breve + «Rispondi a questa storia» oppure «Usa l\'adesivo domande qui sotto» (max 100 caratteri). Mai «nei commenti»: le storie non hanno commenti',
  cosa_succede_visita: 'cosa_succede_visita: cosa succede in visita, in 2-4 passi brevi separati da \\n (cosa ti chiedo, cosa guardo, cosa ti spiego). Durata, prezzo o esito mai, se non stanno nei fatti dello studio (max 200 caratteri)',
  quiz: 'quiz: vedi la regola dei quiz',
};

/** La riga del Mini Esercizio con i passi e la zona di chi pubblica (revisione 15). */
function lunghezzaMiniEsercizio(L: ChiDelleStorie): string {
  if (L.movimento && L.S.passi[0] === 'Siediti' && L.luogo === 'studio') return LUNGHEZZE.mini_esercizio;
  // In un centro che ha anche chi lavora sul movimento la cautela resta in
  // ogni Mini Esercizio, anche quando l'argomento è di un altro specialista.
  const cautela = `Per un profilo sanitario l'ultima riga è la frase di cautela (non conta nei 200 caratteri)`;
  const dove = L.movimento
    ? `Solo sulla zona che ${L.ilLuogo} tratta. ${cautela}`
    : L.cautelaEsercizio
      ? `Solo su quello di cui ${L.ilLuogo} si occupa. ${cautela}`
      : `Solo su quello di cui ${L.ilLuogo} si occupa: un gesto semplice, che non sostituisce la visita`;
  return `mini_esercizio: 3-4 passi numerati separati da \\n, ogni passo col tu all'imperativo («${L.S.passi[0]}», «${L.S.passi[1]}»), mai all'infinito («${L.S.infinito}») (max 200 caratteri). ${dove}`;
}

export type OpzioniPrompt = {
  cliente: ClienteStorie;
  compiti: Compito[];
  tema?: string;
  blocco?: number;
  totaleBlocchi?: number;
  oggi?: Date;
  /** Ultima riga, per chi rigenera una storia sola. */
  extra?: string;
  /**
   * Il lotto intero e dove comincia questo blocco: ogni blocco vede le
   * tipologie e i temi già dati agli altri (revisione v5: nel lotto da 18
   * etichette che non combaciavano e un esercizio fuori nicchia).
   */
  lotto?: { compiti: Compito[]; inizio: number };
  /** Ultimi contenuti del brand (caroselli, post, reel, storie): da non ripetere e non smentire (v4). */
  ultimi?: ContenutoPrecedente[];
  /** La richiesta del terapista conteneva una promessa o una promozione (richiestaRiscritta del nucleo). */
  richiestaRiscritta?: string | null;
  /** Regola per un tema di un'altra professione confermato (regolaAltraProfessione del nucleo). */
  regolaTema?: string;
  /**
   * Revisione v7 (08/12/2026): i titoli delle storie dei lotti precedenti
   * dello stesso brand (titoliDeiLotti). I lotti si ripetevano da una
   * settimana all'altra («Mobilità della spalla», «Dove avverti più tensione
   * posturale?»).
   */
  titoliUsati?: string[];
};

/** Cosa deve essere una storia di ogni tipologia: l'etichetta deve combaciare col contenuto. */
const COSA_E: Record<string, string> = {
  quiz: 'una domanda con 3 opzioni (vedi la regola dei quiz)',
  curiosita: 'un fatto interessante sul corpo o sul disturbo',
  mito_verita: 'parte da una convinzione diffusa e dice come stanno le cose',
  consiglio: 'un consiglio pratico per la giornata',
  // Revisione v7: il titolo non ripete l'etichetta («Lo sapevi che...» sotto
  // «Lo Sapevi Che?»): l'etichetta la mette già la grafica.
  sapevi_che: 'un dato o un meccanismo poco conosciuto; il titolo dice il dato, non «Lo sapevi che…»',
  domanda_aperta: 'una domanda a chi guarda, che risponde alla storia',
  mini_esercizio: 'un gesto da fare in pochi passi',
  cosa_succede_visita: 'racconta un momento della visita (cosa chiedi, cosa guardi, cosa spieghi); non smonta miti e non dà consigli',
};

/** Le zone del corpo nominate nel Brand Kit, per tenere gli esercizi in nicchia. */
function zoneDelKit(c: ClienteStorie): string[] {
  return [...distrettiIn(testoDelKit(c))];
}

/** I servizi del Kit (o, senza Kit, quelli letti dal sito). */
export function serviziDelCliente(c: ClienteStorie | null | undefined): string[] {
  const k = lista(c?.kit?.servizi);
  return k.length ? k : lista(c?.clientInfo?.services);
}

/**
 * Revisione v7 (08/12/2026), come nei post: il nutrizionista fra i servizi
 * del Kit è «il nutrizionista del nostro studio» (regolaCampoDelloStudio del
 * semaforo) e un servizio del Kit non è mai l'errore. Chi è già nutrizionista
 * o psicologo non rimanda a sé stesso.
 */
export function regoleDelloStudio(c: ClienteStorie | null | undefined, tema = ''): string {
  const servizi = serviziDelCliente(c);
  if (servizi.length === 0) return '';
  const L = chiDelleStorie(c, tema);
  // Revisione 15: con la professione risolta, chi scrive per sé lo sa il
  // semaforo (da chi pubblica); senza, e per il fisioterapista, vale la regola
  // di prima, parola per parola. Il fisioterapista che si chiama «centro»
  // (19/12/2026) prende le regole col suo luogo.
  const diSempre = L.chi?.professione === 'fisioterapista' && L.chi.indicata !== false && L.luogo === 'studio';
  if (L.resolved && !diSempre) {
    return [
      regolaCampoDelloStudio(tema, testoDelKit(c), servizi, L.chi),
      regolaServiziDelloStudio(servizi, { luogo: L.luogo, movimento: L.movimento }),
    ].filter(Boolean).join('\n\n');
  }
  const proprio = /nutrizionist|dietist|dietolog|psicolog|psicoterap/iu.test(`${c?.profession?.label || ''} ${c?.focus || ''}`);
  return [proprio ? '' : regolaCampoDelloStudio(tema, testoDelKit(c), servizi), regolaServiziDelloStudio(servizi)].filter(Boolean).join('\n\n');
}

type LottoArchiviato = { source_type?: unknown; created_at?: unknown; stories?: unknown };

/**
 * I titoli delle storie dei lotti precedenti dello stesso brand, dal più
 * recente, senza doppioni: al massimo `lotti` lotti e `massimo` titoli. Fuori
 * le seconde card dei quiz («Risposta: A», «Cosa ne pensiamo»), che hanno un
 * titolo fisso per costruzione.
 */
export function titoliDeiLotti(archivio: LottoArchiviato[] | null | undefined, lotti = 8, massimo = 60): string[] {
  const visti = new Set<string>();
  const out: string[] = [];
  const ordinati = (Array.isArray(archivio) ? archivio : [])
    .filter((b) => b && (b.source_type === undefined || b.source_type === 'topic'))
    .sort((a, b) => (Date.parse(String(b.created_at || '')) || 0) - (Date.parse(String(a.created_at || '')) || 0))
    .slice(0, lotti);
  for (const b of ordinati) {
    for (const st of Array.isArray(b.stories) ? b.stories : []) {
      const x = (st || {}) as { headline?: unknown; cardType?: unknown };
      if (x.cardType === 'quiz_risposta') continue;
      const h = testo(x.headline);
      const k = h.toLocaleLowerCase('it').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      if (!k || visti.has(k)) continue;
      visti.add(k);
      out.push(h);
      if (out.length >= massimo) return out;
    }
  }
  return out;
}

// ── Titolo uguale all'etichetta (revisione v7) ──────────────────────────
//
// «Lo sapevi che...» sotto l'etichetta «Lo Sapevi Che?», «Mito o Verità sulla
// cervicale» sotto «Mito o Verità?»: la grafica mette già l'etichetta sopra.

const PREFISSI_ETICHETTA: Record<string, RegExp> = {
  sapevi_che: /^\s*(?:lo\s+)?sapevi\s+che(?![\p{L}])[\s.…:,!?–-]*/iu,
  mito_verita: /^\s*(?:mito\s+o\s+verit[àa]|vero\s+o\s+falso|falso\s+mito)(?![\p{L}])\s*[?:,–-]?\s*/iu,
  curiosita: /^\s*(?:una\s+)?curiosit[àa](?![\p{L}])\s*[:,–-]\s*/iu,
  consiglio: /^\s*(?:il\s+)?consiglio(?:\s+del\s+giorno)?(?![\p{L}])\s*[:,–-]\s*/iu,
  domanda_aperta: /^\s*domanda(?:\s+aperta)?(?![\p{L}])\s*[:,–-]\s*/iu,
  mini_esercizio: /^\s*(?:mini[\s-]+)?esercizio(?![\p{L}])\s*[:,–-]\s*/iu,
  cosa_succede_visita: /^\s*cosa\s+succede\s+in\s+visita(?![\p{L}])\s*[?:,–-]?\s*/iu,
};
// «sulla cervicale» resta «la cervicale».
const SU_ARTICOLO: Array<[RegExp, string]> = [
  [/^sull['’]\s*/iu, "l'"], [/^sulla\s+/iu, 'la '], [/^sullo\s+/iu, 'lo '], [/^sul\s+/iu, 'il '],
  [/^sugli\s+/iu, 'gli '], [/^sulle\s+/iu, 'le '], [/^sui\s+/iu, 'i '], [/^su\s+/iu, ''], [/^di\s+/iu, ''],
];

const normale = (t: string): string => t.toLocaleLowerCase('it').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Il titolo senza l'etichetta della tipologia davanti, o null se non la
 * ripete. Se dopo l'etichetta resta poco (meno di 16 caratteri: «la
 * cervicale»), il titolo viene dalla prima frase
 * del testo (al massimo 50 caratteri); se neanche quella va, '' (da segnalare).
 */
export function titoloSenzaEtichetta(s: { type?: unknown; cardType?: unknown; headline?: unknown; text?: unknown; typeLabel?: unknown }): string | null {
  if (s.cardType === 'quiz_domanda' || s.cardType === 'quiz_risposta') return null;
  const tipo = testo(s.type);
  const h = testo(s.headline);
  if (!h) return null;
  const etichetta = TIPI_STORIA.find((x) => x.id === tipo)?.label || testo(s.typeLabel);
  const uguale = !!etichetta && normale(h) === normale(etichetta);
  const re = PREFISSI_ETICHETTA[tipo];
  if (!uguale && !(re && re.test(h))) return null;
  let resto = uguale ? '' : h.replace(re!, '').trim();
  for (const [da, a] of SU_ARTICOLO) if (da.test(resto)) { resto = resto.replace(da, a); break; }
  resto = resto.replace(/^[\s.…:,–-]+/u, '').replace(/[\s.…]+$/u, '').trim();
  // «Lo sapevi che il collo pesa 5 kg?»: tolta l'etichetta, non è più una domanda.
  if (tipo === 'sapevi_che') resto = resto.replace(/\?+$/u, '').trim();
  if (resto.length >= 16) return resto.charAt(0).toLocaleUpperCase('it') + resto.slice(1);
  const primaFrase = (testo(s.text).replace(PREFISSI_ETICHETTA.sapevi_che, '').match(/^[^.!?\n]+[.!?]?/u) || [''])[0].replace(/[.]+$/u, '').trim();
  if (primaFrase.length >= 12 && primaFrase.length <= 50) return primaFrase.charAt(0).toLocaleUpperCase('it') + primaFrase.slice(1);
  if (resto.length >= 4) return resto.charAt(0).toLocaleUpperCase('it') + resto.slice(1);
  return '';
}

/** Prompt per scrivere un blocco di storie (o una sola, per «rigenera»). */
export function promptBlocco(o: OpzioniPrompt): string {
  const c = o.cliente || {};
  const prof = c.profession || null;
  const tema = testo(o.tema);
  const tipiUsati = [...new Set(o.compiti.map((x) => x.tipo))];
  const etichetta = (id: string) => TIPI_STORIA.find((t) => t.id === id)?.label || id;
  const L = chiDelleStorie(c, tema);
  const S = L.S;
  const io = testo(c.kit?.persona_scrittura) === 'io';
  const nomeCliente = testo(c.name) || L.ilLuogo;
  const blocco = o.totaleBlocchi && o.totaleBlocchi > 1
    ? `\nQuesto è il blocco ${(o.blocco ?? 0) + 1} di ${o.totaleBlocchi}: gli altri blocchi li scrive un collega in parallelo. Per non ripetervi segui l'elenco qui sotto, storia per storia.`
    : '';
  const zone = zoneDelKit(c);
  const elenco = o.compiti
    .map((x, i) => `${i + 1}. tipo "${x.tipo}" (${etichetta(x.tipo)}: ${COSA_E[x.tipo] || 'storia'})${x.tipo === 'quiz' ? ' = 2 card' : ''}${x.spunto ? ` — ${x.spunto}` : ''}${x.tipo === 'mini_esercizio' && L.movimento && zone.length ? ` — esercizio solo per: ${zone.join(', ')}` : ''}`)
    .join('\n');
  const altri = o.lotto && o.lotto.compiti.length > o.compiti.length
    ? o.lotto.compiti
      .map((x, i) => ({ x, n: i + 1 }))
      .filter(({ n }) => n <= o.lotto!.inizio || n > o.lotto!.inizio + o.compiti.length)
      .map(({ x, n }) => `- storia ${n}: ${etichetta(x.tipo)}${x.spunto ? ` — ${x.spunto}` : ''}`)
      .join('\n')
    : '';
  const ultimi = regolaUltimiContenuti(o.ultimi || []);
  // Revisione 15: un centro riceve la regola del centro (chi parla sul tema,
  // i colleghi dei servizi del Kit); chi non ha indicato la professione non
  // riceve «fisioterapista».
  const profBlock = !prof
    ? ''
    : L.resolved?.id === 'poliambulatorio'
      ? `\n\n${bloccoChiPubblica(L.resolved, { tema, servizi: serviziDelCliente(c), io })}\nNiente contenuti presi da un mestiere che nel centro non c'è.`
      : L.resolved?.source === 'default'
        ? `\nCHI PUBBLICA: un professionista della salute e del benessere (la professione non è indicata nel Brand Kit: resta sui servizi e sui temi qui sotto). Chiama le persone che segue "${prof.clientePlurale}".`
        : `\nPROFESSIONE DI CHI PUBBLICA: ${prof.label} (${prof.settore}). ${prof.promptContext || ''} Chiama le persone che segue "${prof.clientePlurale}". Niente contenuti presi da un altro mestiere.`;
  const photoHint = prof?.photoExamples?.length && L.resolved?.source !== 'default' ? `\n- Esempi coerenti con la professione: ${prof.photoExamples.slice(0, 3).join(' | ')}` : '';
  const sanitario = eSanitario(c);
  const coseBrand = regolaCoseDelBrand(c.coseDaNonDire || []);
  const studio = sanitario ? regoleDelloStudio(c, tema) : '';

  return `Crea ESATTAMENTE ${o.compiti.length} storie Instagram per "${nomeCliente}"${c.city ? ', ' + c.city : ''}.${blocco}
Tono: ${c.tone || 'amichevole'}.${c.focus ? `\nFocus ${L.delLuogo}: ` + c.focus : ''}${profBlock}

${briefStorie(c)}

${tema
    ? `=== ARGOMENTO SCELTO DA CHI PUBBLICA ===\n«${tema}»\nTutte le storie parlano di questo, ognuna da un lato diverso.`
    : `=== ARGOMENTI ===\nSolo temi ${L.delLuogo} (servizi e temi chiave qui sopra), uno diverso per storia.`}

=== STORIE DA SCRIVERE, IN QUEST'ORDINE ===
${elenco}
Ogni storia è della sua tipologia: titolo e testo devono combaciare con l'etichetta (un «Cosa succede in visita» non parla di falsi miti; un «Mini Esercizio» propone un gesto).${altri ? `

=== LE STORIE DEGLI ALTRI BLOCCHI (le scrive un collega: non ripeterne temi e titoli) ===
${altri}` : ''}${ultimi ? `

${ultimi}` : ''}

${L.movimento
    ? `NICCHIA: parla solo dei disturbi e delle parti del corpo che ${L.ilLuogo} tratta (servizi, temi chiave, focus${tema ? ', argomento scelto' : ''}). Niente esercizi o consigli su altre zone del corpo (es. ${S.fuoriNicchia}).`
    : `NICCHIA: parla solo di quello di cui ${L.ilLuogo} si occupa (servizi, temi chiave, focus${tema ? ', argomento scelto' : ''}). Niente consigli fuori da quel campo (es. ${S.fuoriNicchia}).`}

TITOLI (headline):
- Dicono cosa c'è nella storia: l'argomento, la domanda, il gesto («${S.titolo}», «Cosa ${io ? 'guardo' : 'guardiamo'} nella prima visita»).
- Mai un esito o una promessa: vietati «Sollievo rapido…», «Addio al mal di…», «Risolvi…», «Via il dolore», «in pochi minuti», «subito».
- Niente punti esclamativi (al massimo uno in tutto il blocco).
- Massimo 50 caratteri.
- Il titolo non ripete l'etichetta della tipologia, che la grafica mette già sopra: niente «Lo sapevi che…» sotto «Lo Sapevi Che?», niente «${S.mito}» sotto «Mito o Verità?», niente «Curiosità:» o «Consiglio:» davanti. Scrivi direttamente il dato, la convinzione, il gesto.${o.titoliUsati && o.titoliUsati.length ? `

=== TITOLI GIÀ USATI NELLE STORIE DI QUESTO BRAND (non riusarli, nemmeno con parole quasi uguali: trova un altro lato del tema) ===
${o.titoliUsati.map((t) => `- ${t}`).join('\n')}` : ''}

LIMITI TESTO (il testo sta in un template 1080x1920):
- text: massimo 200 caratteri, frasi corte e dirette, niente paragrafi lunghi.

QUIZ E SONDAGGI: ogni quiz = 2 oggetti consecutivi:
1. cardType "quiz_domanda": headline = SEMPRE una domanda che finisce con «?» («${S.quiz}»), mai un'etichetta («${S.etichette[0]}», «${S.etichette[1]}»); text = "A. opzione\\nB. opzione\\nC. opzione", con lo spazio dopo il punto («${S.opzione}»), massimo 25 caratteri per opzione: finiscono nell'adesivo di Instagram, non nella grafica.
2. cardType "quiz_risposta": headline = "Risposta: X"; text = spiegazione breve, max 150 caratteri.
- La risposta giusta c'è solo se le opzioni sono fatti generali (una è vera, le altre no).
- Se le opzioni sono abitudini, esperienze o preferenze di chi guarda («${S.sondaggio[0]}», «${S.sondaggio[1]}»): è un SONDAGGIO. Metti "sondaggio": true su tutte e due le card; la seconda non ha «Risposta: X» ma un titolo come «${testo(c.kit?.persona_scrittura) === 'io' ? 'Cosa ne penso' : 'Cosa ne pensiamo'}» e un commento che non dà ragione a nessuna opzione (mai «${S.commento}» dopo «A. ${S.sondaggio[0]}»): un sondaggio non ha una risposta giusta.
- Mai una diagnosi come risposta né come opzione («${S.diagnosi[0]}», «${S.diagnosi[1]}», «${S.diagnosi[2]}»): una diagnosi la fa la visita, non un quiz.

STORIE E RISPOSTE: le storie non hanno commenti. Mai «nei commenti», «commenta», «scrivi qui sotto»: per far rispondere scrivi «Rispondi a questa storia» oppure «Usa l'adesivo domande qui sotto».

PAROLE DEI PAZIENTI: quando le usi, mettile tra caporali con la maiuscola («${S.frase}») e di' chi le dice («me lo dicono in tanti»), oppure riformulale con parole tue. Mai incollate nel testo come fossero tue.

LUNGHEZZA PER TIPO:
${tipiUsati.map((t) => '- ' + (t === 'mini_esercizio' ? lunghezzaMiniEsercizio(L) : LUNGHEZZE[t] || t)).join('\n')}

CAMPO "photoQuery":
- 2-4 parole INGLESI che descrivono la SCENA di QUESTA storia: ${L.movimento ? 'la parte del corpo, il gesto' : 'la persona, il gesto, l\'oggetto'} o la situazione di cui parla, dentro la nicchia di chi pubblica (${prof && L.resolved?.source !== 'default' ? prof.settore : 'salute / benessere / fisico'}${c.focus ? '; si occupa di: ' + c.focus : ''}).
- MAI scene generiche da benessere ("yoga", "healthy food", "meditation", "running") se la storia non parla proprio di quello.
- Esempi per ${S.fotoPer}: ${S.foto.map((f) => `"${f}"`).join(', ')}${photoHint}
- Parole comuni da stock photography, massimo 4 parole.
- Per quiz_domanda e quiz_risposta: null.

FORMATO: SOLO un array JSON puro (niente backtick, niente markdown):
[{"type":"id della tipologia","cardType":"normal","headline":"...","text":"...","photoQuery":"... oppure null"}]
Il campo "type" è uno tra: ${tipiUsati.join(', ')}. Per i quiz "type" è "quiz" e "cardType" è "quiz_domanda" o "quiz_risposta" (più "sondaggio": true se è un sondaggio).

NO CTA commerciali. NO prezzi. NO numeri di telefono.
${regolaData(o.oggi)}

${regolaFattiStudio(c.kit?.fatti_studio)}${sanitario ? '\n\n' + REGOLA_CLAIM + '\n\n' + regolaSemaforo(L.chi) : ''}${coseBrand ? '\n\n' + coseBrand : ''}${studio ? '\n\n' + studio : ''}${o.richiestaRiscritta ? `\n\n=== LA RICHIESTA VA RISCRITTA ===\nLa richiesta contiene una promessa o una promozione: non ripeterla in nessuna storia. Scrivi cosa fai, per chi e come, senza esiti, tempi, sedute, prezzi o scadenze.` : ''}${o.regolaTema ? '\n\n' + o.regolaTema : ''}${o.extra ? '\n\n' + o.extra : ''}`;
}

type StoriaGrezza = { type?: unknown; cardType?: unknown; typeLabel?: unknown; emoji?: unknown; headline?: unknown; text?: unknown; photoQuery?: unknown; sondaggio?: unknown };

export type Storia = {
  type: string;
  cardType: string;
  typeLabel: string;
  emoji: string;
  headline: string;
  text: string;
  photoQuery: string | null;
  /** Quiz senza risposta giusta: adesivo sondaggio. */
  sondaggio?: boolean;
  /** Cosa è stato sistemato da solo dopo la generazione (si dice sempre, v5). */
  corretto?: string[];
  da_rivedere?: string[];
};

/**
 * Pulisce le storie di un blocco: solo le tipologie scelte, etichetta e emoji
 * prese dalla tipologia (mai vuote), photoQuery null sui quiz.
 */
export function normalizzaBlocco(grezze: unknown, tipiAmmessi: string[]): Storia[] {
  const ammessi = new Set(tipiAmmessi);
  const out: Storia[] = [];
  for (const g of (Array.isArray(grezze) ? grezze : []) as StoriaGrezza[]) {
    if (!g || typeof g !== 'object') continue;
    const cardType = String(g.cardType || 'normal');
    const quiz = cardType === 'quiz_domanda' || cardType === 'quiz_risposta';
    const type = quiz ? 'quiz' : String(g.type || '').replace(/_(domanda|risposta)$/, '');
    if (!(quiz ? ammessi.has('quiz') : ammessi.has(type))) continue;
    const tipo = TIPI_STORIA.find((t) => t.id === type);
    const storia: Storia = {
      type,
      cardType: quiz ? cardType : 'normal',
      typeLabel: '',
      emoji: tipo?.emoji || String(g.emoji || ''),
      headline: testo(g.headline),
      text: testo(g.text),
      photoQuery: quiz ? null : (testo(g.photoQuery) && testo(g.photoQuery) !== 'null' ? testo(g.photoQuery) : null),
    };
    if (quiz && g.sondaggio === true) storia.sondaggio = true;
    storia.typeLabel = etichettaTipo(storia);
    if (storia.headline || storia.text) out.push(storia);
  }
  return out;
}

/**
 * Revisione 16 (note v9): «due titoli su sette erano identici a quelli di un
 * lotto dello stesso giorno. Il semaforo lo dice, il generatore riparte dagli
 * stessi titoli». I titoli già usati stanno nel prompt, ma nessuno guardava
 * il risultato. Qui le storie (non i quiz, che hanno due card) col titolo già
 * uscito: quelle si riscrivono una volta.
 */
export function storieConTitoloUsato(storie: Array<{ headline?: string | null; cardType?: string | null }>, titoliUsati: string[]): number[] {
  const parole = (s: unknown): string[] => String(s ?? '').toLocaleLowerCase('it').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
  const usati = (Array.isArray(titoliUsati) ? titoliUsati : []).map(parole).filter((p) => p.length > 0);
  const out: number[] = [];
  (Array.isArray(storie) ? storie : []).forEach((s, i) => {
    if (!s || String(s.cardType || 'normal') !== 'normal') return;
    const mie = parole(s.headline);
    if (mie.length === 0) return;
    const lunghe = new Set(mie.filter((w) => w.length >= 4));
    const uguale = usati.some((u) => {
      if (u.join(' ') === mie.join(' ')) return true;
      const sue = new Set(u.filter((w) => w.length >= 4));
      if (Math.min(lunghe.size, sue.size) < 2) return false;
      let comuni = 0;
      for (const w of lunghe) if (sue.has(w)) comuni++;
      return comuni / Math.max(lunghe.size, sue.size) >= 0.75;
    });
    if (uguale) out.push(i);
  });
  return out;
}

/** Il lotto intero (tutti i blocchi insieme): al massimo un punto esclamativo nei titoli. */
export function rifinisciLotto<T extends { headline?: string | null }>(storie: T[]): T[] {
  return limitaEsclamativi(storie, 1);
}

/**
 * Parti del corpo nominate nella storia che nel Brand Kit non ci sono
 * (esercizio per la schiena su uno studio di cervicale e vertigini). Se il Kit
 * non nomina nessuna parte del corpo non si controlla niente.
 */
export function fuoriNicchia(testoStoria: string, kit: string): string[] {
  const dKit = distrettiIn(kit);
  if (dKit.size === 0) return [];
  // Rev8 (note revisione v6): le zone si guardano per significato. «Parla di
  // braccio, che nel Brand Kit non compare» usciva su una storia sulla spalla,
  // «Parla di gamba» su una storia sul ginocchio: una zona vicina a una del
  // Kit è della stessa nicchia.
  const vicineAlKit = new Set([...dKit].flatMap((d) => [d, ...(ZONE_VICINE[d] || [])]));
  return [...distrettiIn(senzaPuntiDiRiferimento(testoStoria))].filter((d) => !vicineAlKit.has(d));
}

/** Zone che stanno insieme: chi tratta la spalla parla anche del braccio,
 * chi tratta il ginocchio parla anche della gamba (rev8, note v6). Il collo
 * non porta con sé la spalla: uno studio per la cervicale che parla di spalla
 * è fuori dal suo tema (prova del 01/12/2026). */
const ZONE_VICINE: Record<string, string[]> = {
  spalla: ['braccio'],
  braccio: ['spalla'],
  ginocchio: ['gamba'],
  gamba: ['ginocchio', 'anca', 'piede'],
  anca: ['gamba', 'schiena'],
  piede: ['gamba'],
  collo: ['testa'],
  testa: ['collo'],
  schiena: ['anca'],
};

// Parti del corpo nominate come punto di riferimento di un gesto, non come
// tema. Prova dal vivo del 01/12/2026: «Siedi dritto, spalle rilassate.
// Inclina la testa verso la spalla» (esercizio per il collo) era segnato
// «parla di spalla».
const PARTI = String.raw`(?:spall\p{L}*|bracci\p{L}*|gomit\p{L}*|pols\p{L}*|schien\p{L}*|anc[ah]\p{L}*|fianc\p{L}*|gamb\p{L}*|ginocch\p{L}*|pied\p{L}*)`;
const ART = String.raw`(?:(?:la|le|il|lo|i|gli)\s+|l')?`;
const PUNTI_DI_RIFERIMENTO = [
  new RegExp(String.raw`(?:verso|sopra|sotto|dietro|davanti\s+a|vicino\s+a|lungo|tra|fra)\s+${ART}${PARTI}`, 'giu'),
  new RegExp(String.raw`spall[ae]\s+(?:rilassat\p{L}*|bass\p{L}*|giù|indietro|ferm\p{L}*|dritt\p{L}*|morbid\p{L}*|apert\p{L}*|lontan\p{L}*|abbassat\p{L}*)`, 'giu'),
  new RegExp(String.raw`(?:rilassa|abbassa|ammorbidisci|porta\s+indietro|tieni\s+ferme)\s+(?:bene\s+)?le\s+spalle`, 'giu'),
  new RegExp(String.raw`pied[ei]\s+(?:a\s+terra|appoggiat\p{L}*|parallel\p{L}*|unit\p{L}*|piatt\p{L}*)`, 'giu'),
  new RegExp(String.raw`bracci[ao]\s+(?:rilassat\p{L}*|distes\p{L}*|incrociat\p{L}*|lungo\s+i\s+fianchi)`, 'giu'),
];

function senzaPuntiDiRiferimento(testo: string): string {
  let t = String(testo || '');
  for (const re of PUNTI_DI_RIFERIMENTO) t = t.replace(re, ' ');
  return t;
}

export type OpzioniAvvisi = { tema?: string; oggi?: Date };

/** Il semaforo comune su una storia, più titolo con promessa e tema fuori nicchia. */
export function avvisiStoria(
  storia: { headline?: string | null; text?: string | null },
  cliente: ClienteStorie | null | undefined,
  o: OpzioniAvvisi = {},
): string[] {
  const corpo = [storia?.headline, storia?.text].filter(Boolean).join('\n');
  const kit = testoDelKit(cliente, o.tema);
  const L = chiDelleStorie(cliente, o.tema);
  const avvisi = avvisiSemaforo(corpo, {
    sanitario: eSanitario(cliente),
    coseDaNonDire: cliente?.coseDaNonDire || [],
    fonti: kit,
    oggi: o.oggi || new Date(),
    ...(L.chi ? { chi: L.chi } : {}),
  });
  if (titoloConPromessa(storia?.headline)) {
    avvisi.push(`Titolo: promette un esito («${storia.headline}») → di' cosa c'è nella storia, non il risultato.`);
  }
  for (const d of fuoriNicchia(corpo, kit)) {
    avvisi.push(`Tema: parla di ${d}, che nel Brand Kit non compare → è un tema ${L.luogo === 'palestra' ? 'della tua palestra' : `del tuo ${L.luogo}`}?`);
  }
  return avvisi;
}

/** Il semaforo su una recensione messa in grafica (esiti, tempi, sedute). */
export function avvisiRecensione(testoRecensione: string, cliente: ClienteStorie | null | undefined, oggi: Date = new Date()): string[] {
  return avvisiSemaforo(String(testoRecensione || ''), {
    sanitario: eSanitario(cliente),
    coseDaNonDire: cliente?.coseDaNonDire || [],
    oggi,
    recensioni: true,
  });
}

/** Le frasi di una recensione che raccontano un esito, un tempo o un numero di sedute. */
export function esitiDellaRecensione(testoRecensione: string): string[] {
  return esitiInRecensione(String(testoRecensione || '').replace(/\s+/g, ' ')).map((v) => v.frase);
}

/**
 * La recensione senza le frasi di esito: ogni frase con un esito, un tempo di
 * cura, un farmaco smesso o un confronto con un altro professionista sparisce
 * tutta (recensioneSenzaEsiti del semaforo comune; v5: dopo il taglio
 * restavano «Non prendo più antidolorifici.» e «molto meglio dell'ortopedico»).
 * Stringa vuota se non resta niente di utile: allora la recensione va tolta.
 */
export function recensioneSenzaEsiti(testoRecensione: string): string {
  const t = recensioneSenzaEsitiNucleo(String(testoRecensione || '').replace(/\s+/g, ' ').trim());
  return t.split(/\s+/).filter(Boolean).length >= 4 ? t : '';
}

// ── Dopo la generazione: quello che si sistema da solo (e si dice) ──────
//
// Revisione v5 (02/12/2026), sezione Storie: refuso «C.calo di pressione»;
// quiz che non sono domande («Capita al risveglio», «La paura in macchina»
// con «Risposta: A» su tre abitudini); una diagnosi come risposta giusta;
// frasi dei pazienti incollate senza virgolette e con la minuscola;
// «Raccontami nei commenti» (le storie non hanno commenti); la cautela che
// mancava nel Mini Esercizio; «Cosa succede in visita: Falsi miti sulla
// cervicale». Ogni correzione fatta da sola finisce in `corretto`, che la
// pagina mostra sotto la storia.

/** «C.calo di pressione» → «C. Calo di pressione»; «b) riposo» → «B. Riposo». */
export function sistemaOpzioni(testoStoria: string): string {
  return String(testoStoria || '')
    .split('\n')
    .map((r) => r.replace(/^\s*([A-Da-d])\s*[.)]\s*(\S)/u, (_, l: string, p: string) => `${l.toUpperCase()}. ${p.toLocaleUpperCase('it')}`))
    .join('\n');
}

/** Le opzioni scritte nel testo di una domanda di quiz («A. …»). */
export function opzioniDelQuiz(testoStoria: string): Array<{ lettera: string; testo: string }> {
  return String(testoStoria || '')
    .split('\n')
    .map((r) => r.trim().match(/^([A-D])[.)]\s*(.+)$/u))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => ({ lettera: m[1], testo: m[2].trim() }));
}

// Prima persona del presente o risposte di frequenza: l'opzione è un'abitudine di chi guarda.
const ABITUDINE = /^(?:(?:non|mi|ti|ci|lo|la|li|le|ne|lo|quasi|solo)\s+)*(?:giro|guido|evito|faccio|dormo|prendo|uso|cammino|sto|vado|resto|lavoro|mangio|bevo|corro|sento|aspetto|chiedo|cerco|tengo|metto|alzo|ignoro|continuo|smetto|provo|sopporto|chiamo|cambio|leggo|guardo|controllo|massaggio|respiro|ruoto|piego|blocco|freno|parcheggio|rinuncio|scendo|salgo|esco|torno|rallento|accendo|spengo|fermo|riposo|allungo|appoggio|stringo|apro|chiudo|preferisco|scelgo)\b|^(?:sì|si|no|a volte|spesso|mai|sempre|raramente|ogni giorno|qualche volta|dipende|quasi mai|quasi sempre)(?![\p{L}])/iu;

/** Vero se almeno due opzioni su tre sono abitudini o esperienze di chi guarda: allora non c'è una risposta giusta. */
export function opzioniSonoAbitudini(opzioni: Array<{ testo: string }>): boolean {
  if (opzioni.length < 2) return false;
  const n = opzioni.filter((o) => ABITUDINE.test(o.testo)).length;
  return n >= Math.max(2, Math.ceil(opzioni.length * 0.6));
}

const DIAGNOSI = /\bvertigin\p{L}*\s+(?:da|di\s+origine)\s+\p{L}+|\bcervicale\s+infiammat\p{L}*|\bern(?:ia|ie)\b|\berniat\p{L}*|\bprotrusion\p{L}*|\bartros\p{L}*|\bartrit\p{L}*|\blabirintit\p{L}*|\botolit\p{L}*|\bcristalli\b|\bsciatic\p{L}*|\blombosciatalgi\p{L}*|\btendinit\p{L}*|\btendinopati\p{L}*|\bborsit\p{L}*|\bfascit\p{L}*|\bcervicalgi\p{L}*|\blombalgi\p{L}*|\bdiscopati\p{L}*|\bstenosi\b|\bscoliosi\b|\bfibromialgi\p{L}*|\bemicrani\p{L}*|\bcolpo\s+di\s+frusta\b|\bsindrome\s+(?:del|della|di)\s+\p{L}+|\btunnel\s+carpale\b|\bepicondilit\p{L}*|\bcapsulit\p{L}*|\bspalla\s+congelata\b|\bmenisc\p{L}*\s+rott\p{L}*|\blesione\s+(?:del|della|al|alla)\s+\p{L}+/iu;

/** Vero se il testo nomina una diagnosi (ernia, artrosi, «vertigini da cervicale»…). */
export function nominaDiagnosi(t: string): boolean {
  return DIAGNOSI.test(String(t || ''));
}

/** La lettera della risposta giusta («Risposta: A» → «A»). */
export function letteraRisposta(headline: string | null | undefined): string | null {
  const m = String(headline || '').match(/^\s*risposta\s*:?\s*([A-D])\b/iu);
  return m ? m[1].toUpperCase() : null;
}

/**
 * Le storie non hanno commenti: «Raccontami nei commenti» diventa «Raccontami
 * rispondendo a questa storia», «Commenta qui sotto» diventa «Rispondi a
 * questa storia».
 */
export function senzaCommenti(t: string): string {
  let s = String(t || '');
  // «Commenta qui sotto la tua esperienza» → «Scrivi la tua esperienza rispondendo a questa storia».
  s = s.replace(/\b([Cc])ommenta(?:te)?(?:\s+(?:qui\s+)?sotto)?(?![\p{L}])(?:[ \t]+([^.!?\n]*[\p{L}\d][^.!?\n]*))?/gu, (_, c: string, resto?: string) => {
    const r = String(resto || '').trim();
    if (!r) return c === 'C' ? 'Rispondi a questa storia' : 'rispondi a questa storia';
    return `${c === 'C' ? 'Scrivi' : 'scrivi'} ${r} rispondendo a questa storia`;
  });
  s = s.replace(/\s*(?:qui\s+sotto\s+)?(?:nei|nel|tra\s+i|fra\s+i)\s+comment[oi](?:\s+(?:qui\s+)?sotto)?(?![\p{L}])/giu, ' rispondendo a questa storia');
  s = s.replace(/\b(scriv\p{L}*|lasci\p{L}*)\s+(?:qui\s+)?sotto(?![\p{L}])/giu, '$1 rispondendo a questa storia');
  return s.replace(/[ \t]{2,}/g, ' ');
}

const SENZA_SEGNI = (f: string) => String(f || '').replace(/^[\s«»"“”']+|[\s«»"“”'.!?…]+$/gu, '').trim();
const PRIMA_MAIUSCOLA = (f: string) => f.charAt(0).toLocaleUpperCase('it') + f.slice(1);
const regexDa = (frase: string) => new RegExp(frase.split(/\s+/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'iu');

/**
 * Le parole dei pazienti del Brand Kit dentro una storia: tra caporali e con
 * la maiuscola, se il modello le ha incollate nude. Se il modello ha cambiato
 * la fine della frase, si cercano le prime cinque parole e si chiude il
 * caporale alla prima virgola o al primo punto.
 */
export function frasiPazientiTraVirgolette(t: string, frasi: unknown): string {
  let s = String(t || '');
  for (const grezza of lista(frasi)) {
    const f = SENZA_SEGNI(grezza);
    if (f.split(/\s+/).length < 3) continue;
    let m = s.match(regexDa(f));
    if (!m) {
      const inizio = f.split(/\s+/).slice(0, 5).join(' ');
      if (inizio.split(/\s+/).length < 4) continue;
      const m2 = s.match(regexDa(inizio));
      if (!m2 || m2.index === undefined) continue;
      const fine = s.slice(m2.index).search(/[,.;!?\n]/u);
      const lunghezza = fine >= 0 ? fine : s.length - m2.index;
      m = Object.assign([s.slice(m2.index, m2.index + lunghezza)], { index: m2.index, input: s }) as RegExpMatchArray;
    }
    if (m.index === undefined) continue;
    const prima = s.slice(0, m.index).replace(/\s+$/u, '');
    if (/[«"“']$/u.test(prima)) continue;
    const pezzo = m[0].replace(/[\s,.;!?]+$/u, '');
    s = `${s.slice(0, m.index)}«${PRIMA_MAIUSCOLA(pezzo)}»${s.slice(m.index + pezzo.length)}`;
  }
  return s;
}

/**
 * La frase di cautela su ogni storia che propone un gesto (Mini Esercizio
 * compreso, qualunque sia il testo), in una riga a sé: la grafica la disegna
 * sempre in fondo (storieDisegno.separaCautela). «C'è già» lo decide il
 * semaforo comune (autotestSenzaCautela), così storia e semaforo non si
 * contraddicono.
 */
export function conCautelaStoria(storia: { type?: string | null; cardType?: string | null; headline?: string | null; text?: string | null }, sanitario: boolean, movimento = true): string {
  const t = String(storia?.text || '').trim();
  if (!sanitario || storia?.cardType === 'quiz_domanda' || storia?.cardType === 'quiz_risposta' || storia?.type === 'quiz') return t;
  const corpo = `${storia?.headline || ''}\n${t}`;
  // Revisione 15: il «Mini Esercizio» di chi non lavora sul movimento (un
  // foglio da scrivere, il filo fra i denti) prende la cautela solo se il
  // testo la chiede davvero, come ogni altra storia.
  const manca = storia?.type === 'mini_esercizio' && movimento
    ? autotestSenzaCautela(`Mini esercizio.\n${corpo}`).length > 0
    : autotestSenzaCautela(corpo).length > 0;
  return manca ? `${t}\n${FRASE_CAUTELA}` : t;
}

const MITO = /\bfals[oi]\s+mit[oi]\b|\bmit[oi]\b|(?:^|[^\p{L}])verità(?![\p{L}])|(?:^|[^\p{L}])è\s+vero\s+che\b|\bnon\s+è\s+vero\b|\bsi\s+dice\s+che\b|\bcredenz\p{L}*/iu;
const VISITA = /\bvisit\p{L}*|\bti\s+chiedo\b|\bguardo\b|\bvaluto\b|\bvalutazion\p{L}*|\bti\s+spiego\b|\bin\s+studio\b|\bsul\s+lettino\b/iu;
const PASSI = /^\s*\d+[.)]\s/mu;

/**
 * La tipologia che combacia col contenuto. «Cosa succede in visita: Falsi
 * miti sulla cervicale» diventa «Mito o Verità?»; un «Mini Esercizio» senza
 * nessun gesto diventa «Consiglio». Null se va bene così.
 */
export function tipoCheCombacia(storia: { type?: string | null; cardType?: string | null; headline?: string | null; text?: string | null }): string | null {
  if (!storia || storia.cardType === 'quiz_domanda' || storia.cardType === 'quiz_risposta') return null;
  const titolo = String(storia.headline || '');
  const corpo = `${titolo}\n${storia.text || ''}`;
  const tipo = String(storia.type || '');
  if (tipo !== 'mito_verita' && MITO.test(titolo) && !(tipo === 'cosa_succede_visita' && VISITA.test(titolo))) return 'mito_verita';
  if (tipo === 'cosa_succede_visita' && MITO.test(corpo) && !VISITA.test(corpo)) return 'mito_verita';
  if (tipo === 'mini_esercizio' && !haAzionePerIlPaziente(corpo) && !PASSI.test(String(storia.text || ''))) return 'consiglio';
  return null;
}

type PerRifinire = Storia & { corretto?: string[] };

/**
 * Tutte le correzioni automatiche su un lotto, nell'ordine in cui le storie si
 * vedono (i quiz sono coppie domanda + risposta). Ogni storia corretta ha in
 * `corretto` la frase che lo dice.
 */
export function rifinisciStorie<T extends PerRifinire>(storie: T[], cliente: ClienteStorie | null | undefined, opz: { tipi?: string[]; tema?: string } = {}): T[] {
  const ammessi = opz.tipi && opz.tipi.length ? new Set(opz.tipi) : null;
  const sanitario = eSanitario(cliente);
  const frasi = cliente?.kit?.frasi_pazienti || [];
  const io = testo(cliente?.kit?.persona_scrittura) === 'io';
  const out = storie.map((s) => ({ ...s, corretto: [...(s.corretto || [])] }));
  const nota = (s: PerRifinire, frase: string) => { if (!s.corretto!.includes(frase)) s.corretto!.push(frase); };
  // La cautela del Mini Esercizio: la decide chi pubblica e, per chi parla di
  // movimento solo su certi temi, l'argomento del lotto. Il centro che ha fra
  // i servizi chi lavora sul movimento la tiene sempre (centroDaMovimento).
  const cautelaEsercizio = chiDelleStorie(cliente, opz.tema || '').cautelaEsercizio;

  for (const s of out) {
    const prima = { headline: s.headline, text: s.text };
    s.headline = senzaCommenti(s.headline);
    s.text = senzaCommenti(s.text);
    if (s.headline !== prima.headline || s.text !== prima.text) nota(s, 'Le storie non hanno commenti: «nei commenti» è diventato «rispondendo a questa storia».');
    const virgolette = frasiPazientiTraVirgolette(s.text, frasi);
    if (virgolette !== s.text) { s.text = virgolette; nota(s, 'Le parole del paziente sono tra caporali, con la maiuscola.'); }
    if (s.cardType === 'quiz_domanda') {
      const opz = sistemaOpzioni(s.text);
      if (opz !== s.text) { s.text = opz; nota(s, 'Opzioni del quiz scritte con lo spazio dopo la lettera («C. calo»).'); }
    }
    const tipo = tipoCheCombacia(s);
    // Solo verso una tipologia scelta da chi genera; altrimenti lo segnala il semaforo.
    if (tipo && (!ammessi || ammessi.has(tipo))) {
      const da = etichettaTipo(s);
      s.type = tipo;
      const t = TIPI_STORIA.find((x) => x.id === tipo);
      if (t) s.emoji = t.emoji;
      s.typeLabel = etichettaTipo(s);
      nota(s, `L'etichetta «${da}» non combaciava col contenuto: ora è «${s.typeLabel}».`);
    }
    const cauto = conCautelaStoria(s, sanitario, cautelaEsercizio);
    if (cauto !== String(s.text || '').trim()) { s.text = cauto; nota(s, 'Aggiunta la frase di cautela: la storia propone un gesto da fare.'); }
    // Revisione v7: il titolo non ripete l'etichetta.
    const senza = titoloSenzaEtichetta(s);
    if (senza) {
      nota(s, `Il titolo «${s.headline}» ripeteva l'etichetta «${etichettaTipo(s)}»: ora è «${senza}».`);
      s.headline = senza;
    }
  }

  for (let i = 0; i < out.length; i++) {
    const d = out[i];
    if (d.cardType !== 'quiz_domanda') continue;
    const r = out[i + 1]?.cardType === 'quiz_risposta' ? out[i + 1] : null;
    const titoloPensiero = io ? 'Cosa ne penso' : 'Cosa ne pensiamo';

    // Revisione v6: «Capita al risveglio» con «Risposta: A. Vertigini da
    // cervicale» restava un quiz, col solo giallo nella riga Cautele. Una
    // diagnosi non resta mai fra le opzioni; se era la risposta giusta il
    // quiz non ha più una risposta giusta e diventa un sondaggio.
    const diagnosi = senzaDiagnosiNelQuiz(d, r);
    if (diagnosi) {
      d.text = diagnosi.domanda.text;
      d.headline = diagnosi.domanda.headline;
      if (diagnosi.sondaggio) {
        d.sondaggio = true;
        d.typeLabel = etichettaTipo(d);
        if (r) {
          r.sondaggio = true;
          r.headline = titoloPensiero;
          r.text = TESTO_DOPO_DIAGNOSI;
          r.typeLabel = etichettaTipo(r);
        }
        nota(d, `Una diagnosi non può essere la risposta di un quiz: tolta ${diagnosi.tolte}. Ora è un sondaggio senza risposta giusta, rileggilo.`);
      } else {
        if (r && diagnosi.lettera) r.headline = `Risposta: ${diagnosi.lettera}`;
        nota(d, `Tolta la diagnosi ${diagnosi.tolte} dalle opzioni: la diagnosi la fa la visita, non un quiz.`);
      }
    }

    if (!/\?\s*$/u.test(d.headline)) {
      const domanda = String(d.text || '').split('\n').map((x) => x.trim()).find((x) => /\?$/u.test(x) && !/^[A-D][.)]/u.test(x));
      const opz = opzioniDelQuiz(d.text);
      if (domanda) {
        d.headline = domanda;
        d.text = String(d.text).split('\n').filter((x) => x.trim() !== domanda).join('\n');
      } else {
        // «La paura in macchina» → «La paura in macchina: tu cosa fai?»;
        // «Capita al risveglio» → «Ti capita al risveglio?» (v6: niente più
        // «…: qual è quella giusta?», poco naturale).
        d.headline = titoloComeDomanda(d.headline, d.sondaggio === true || opzioniSonoAbitudini(opz) ? 'sondaggio' : 'quiz');
      }
      nota(d, 'Il titolo del quiz non era una domanda: ora finisce con il punto di domanda, rileggilo.');
    }
    const opzioni = opzioniDelQuiz(d.text);
    const sondaggio = d.sondaggio === true || opzioniSonoAbitudini(opzioni);
    if (sondaggio && r) {
      const conLettera = !!letteraRisposta(r.headline);
      const daCambiare = !d.sondaggio || conLettera;
      d.sondaggio = true;
      r.sondaggio = true;
      d.typeLabel = etichettaTipo(d);
      if (conLettera) r.headline = titoloPensiero;
      r.text = String(r.text || '').replace(/^\s*(?:la\s+)?risposta(?:\s+giusta)?\s*(?:è)?\s*:?\s*[A-D]\b[.:,]?\s*/iu, '').trim();
      r.typeLabel = etichettaTipo(r);
      if (daCambiare) nota(d, 'Le opzioni sono abitudini, non c\'è una risposta giusta: è diventato un sondaggio (adesivo sondaggio).');
      // Revisione v6: «Girare il busto protegge il collo.» dava ancora ragione
      // all'opzione A. Un sondaggio non ha una risposta giusta, neanche nel commento.
      const neutro = commentoNeutro(r.text, opzioni, io);
      if (neutro !== r.text) {
        r.text = neutro;
        nota(r, 'Il commento dava ragione a una delle opzioni: in un sondaggio non c\'è una risposta giusta, ora è neutro.');
      }
    }
  }
  return out;
}

// ── Quiz e sondaggi: titolo, diagnosi, commento (revisione v6) ──────────

/** Le opzioni di un sondaggio sulla frequenza, quando le opzioni erano diagnosi. */
export const OPZIONI_FREQUENZA = ['Sì, spesso', 'A volte', 'Mai'];

/** Il commento dopo un sondaggio nato da un quiz con la diagnosi come risposta. */
export const TESTO_DOPO_DIAGNOSI = 'Può dipendere da tante cose: se ti capita spesso, da cosa dipende nel tuo caso si capisce in visita, non con un quiz.';

/** Il commento dopo un sondaggio quando quello scritto dava ragione a un'opzione. */
export function commentoSondaggio(io: boolean): string {
  return `Non c'è una risposta giusta: ognuno ha le sue abitudini. Rispondi a questa storia e ${io ? 'raccontami' : 'raccontaci'} la tua.`;
}

// Domande che chiedono il perché o il come («Da cosa dipende…», «Qual è…»).
const DOMANDA_APERTA = /^(?:da\s+cosa|di\s+cosa|a\s+cosa|perch[eé]|per\s+quale|qual(?:e|\s+è|')?|cosa|che\s+cosa|come|quando|quanto|quant[ie]|dove|chi)(?![\p{L}])/iu;
// Frasi che sono già una domanda a chi guarda, manca solo il punto («Ti capita…», «Hai mai…»).
const DOMANDA_A_TE = /^(?:ti|hai|sei|senti|riesci|fai|usi|dormi|lavori|guidi|soffri|conosci|sai)(?![\p{L}])/iu;
const CAPITA = /^(capit[ao]|succed[ea])(?![\p{L}])(.*)$/iu;

/**
 * Il titolo di un quiz che non era una domanda, riscritto come domanda
 * naturale: «Capita al risveglio» → «Ti capita al risveglio?»; «La paura in
 * macchina» → «La paura in macchina: tu cosa fai?» (sondaggio); un'etichetta
 * di un quiz → «…: secondo te?»; per un sondaggio sulla frequenza «…: ti capita?».
 */
export function titoloComeDomanda(titolo: string | null | undefined, modo: 'quiz' | 'sondaggio' | 'frequenza'): string {
  const base = String(titolo || '').trim().replace(/[.!:;?…\s]+$/u, '');
  if (!base) return modo === 'sondaggio' ? 'Tu cosa fai?' : modo === 'frequenza' ? 'Ti capita?' : 'Secondo te, qual è la risposta?';
  if (DOMANDA_APERTA.test(base) || DOMANDA_A_TE.test(base)) return `${PRIMA_MAIUSCOLA(base)}?`;
  const capita = base.match(CAPITA);
  if (capita && modo !== 'sondaggio') {
    if (/(?:^|[^\p{L}])a\s+te(?![\p{L}])/iu.test(base)) return `${PRIMA_MAIUSCOLA(base)}?`;
    return `Ti ${capita[1].toLocaleLowerCase('it')}${capita[2]}?`;
  }
  if (modo === 'sondaggio') return `${base}: tu cosa fai?`;
  if (modo === 'frequenza') return `${base}: ti capita?`;
  return `${base}: secondo te?`;
}

/** Il testo della domanda con queste opzioni al posto delle vecchie (le altre righe restano). */
function conOpzioni(testoDomanda: string, opzioni: string[]): string {
  const altre = String(testoDomanda || '').split('\n').filter((x) => x.trim() && !/^\s*[A-D][.)]/u.test(x));
  return [...altre, ...opzioni.map((o, k) => `${'ABCD'[k]}. ${o}`)].join('\n');
}

export type QuizSenzaDiagnosi = {
  domanda: { headline: string; text: string };
  /** Vero se il quiz non ha più una risposta giusta. */
  sondaggio: boolean;
  /** La nuova lettera della risposta giusta (le opzioni sono state rinumerate). */
  lettera: string | null;
  /** Le diagnosi tolte, per dirlo: «A. Vertigini da cervicale». */
  tolte: string;
};

/**
 * Il quiz senza diagnosi fra le opzioni («Capita al risveglio» → «A. Vertigini
 * da cervicale»). Se la diagnosi era la risposta giusta, o restano meno di due
 * opzioni, il quiz diventa un sondaggio: sul perché («Da cosa dipende…?») con
 * le opzioni rimaste, altrimenti sulla frequenza («Ti capita al risveglio?» ·
 * Sì, spesso · A volte · Mai). Null se non c'è nessuna diagnosi.
 */
export function senzaDiagnosiNelQuiz(
  domanda: { headline?: string | null; text?: string | null; sondaggio?: boolean },
  risposta: { headline?: string | null } | null | undefined,
): QuizSenzaDiagnosi | null {
  const opzioni = opzioniDelQuiz(String(domanda?.text || ''));
  const diagnosi = opzioni.filter((o) => nominaDiagnosi(o.testo));
  if (!diagnosi.length) return null;
  const restano = opzioni.filter((o) => !nominaDiagnosi(o.testo));
  const lettera = letteraRisposta(risposta?.headline);
  const tolte = diagnosi.map((o) => `«${o.lettera}. ${o.testo}»`).join(', ');
  const titolo = String(domanda?.headline || '').trim();
  const giustaTolta = !!lettera && diagnosi.some((o) => o.lettera === lettera);
  const giusta = lettera ? restano.findIndex((o) => o.lettera === lettera) : -1;
  if (!giustaTolta && !domanda?.sondaggio && restano.length >= 2) {
    return {
      domanda: { headline: titolo, text: conOpzioni(String(domanda?.text || ''), restano.map((o) => o.testo)) },
      sondaggio: false,
      lettera: giusta >= 0 ? 'ABCD'[giusta] : null,
      tolte,
    };
  }
  const base = titolo.replace(/[.!:;?…\s]+$/u, '');
  if (DOMANDA_APERTA.test(base) && restano.length >= 2) {
    // «Da cosa dipende il giramento al risveglio?»: sondaggio sulle opinioni.
    return {
      domanda: { headline: `${PRIMA_MAIUSCOLA(base)}?`, text: conOpzioni(String(domanda?.text || ''), restano.map((o) => o.testo)) },
      sondaggio: true,
      lettera: null,
      tolte,
    };
  }
  // Una domanda sì/no resta com'è; un'etichetta diventa «Ti capita…?».
  const siNo = /\?\s*$/u.test(titolo) && !DOMANDA_APERTA.test(base);
  return {
    domanda: { headline: siNo ? titolo : titoloComeDomanda(base, 'frequenza'), text: conOpzioni(String(domanda?.text || ''), OPZIONI_FREQUENZA) },
    sondaggio: true,
    lettera: null,
    tolte,
  };
}

const NORMALE = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it');
const PAROLE_VUOTE = new Set([
  'anche', 'ancora', 'sempre', 'spesso', 'molto', 'molti', 'molte', 'tutto', 'tutti', 'tutte', 'tutta', 'solo', 'sola', 'soltanto',
  'questo', 'questa', 'questi', 'queste', 'quello', 'quella', 'quelli', 'quelle', 'della', 'delle', 'dello', 'degli', 'nella',
  'nelle', 'nello', 'negli', 'dalla', 'dalle', 'dallo', 'dagli', 'alla', 'alle', 'allo', 'agli', 'sulla', 'sulle', 'sullo',
  'sugli', 'sono', 'essere', 'fare', 'hanno', 'come', 'perche', 'dopo', 'prima', 'mentre', 'senza', 'ogni', 'altro', 'altra',
  'altri', 'altre', 'proprio', 'cosa', 'cose', 'cosi', 'bene', 'quando', 'volte', 'volta', 'mai', 'nostro', 'nostra', 'vostro',
  'vostra', 'tuo', 'tua', 'tuoi', 'tue', 'mio', 'mia', 'miei', 'loro', 'ognuno', 'ognuna', 'nessuno', 'qualcuno', 'possono',
  'puoi', 'puo', 'deve', 'devi', 'serve', 'servono', 'risposta', 'risposte', 'storia', 'storie', 'sondaggio',
]);
const PAROLE = (s: string) => (NORMALE(s).match(/\p{L}+/gu) || []).filter((w) => w.length >= 4 && !PAROLE_VUOTE.has(w));
// Stessa radice: le prime quattro lettere uguali («guido» e «guidare», «busto» e «busto»).
const STESSA_RADICE = (a: string, b: string) => a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4);
const VERDETTO = /(?:^|[^\p{L}])(?:[Gg]iust[aoie]|[Cc]orrett[aoie]|[Ss]bagliat[aoie]|[Ee]satt[aoie]|[Mm]iglior[ei]?|[Pp]eggior[ei]?|ha\s+ragione|[Vv]incente|la\s+scelta)(?![\p{L}])|(?:^|[^\p{L}])(?:[Ll]a|[Ll]'|[Oo]pzione|[Rr]isposta)\s*[A-D](?![\p{L}])/u;

/**
 * Le frasi del commento dopo un sondaggio che danno ragione (o torto) a una
 * delle opzioni: parlano di una cosa nominata in un'opzione («Girare il busto
 * protegge il collo.» su «A. Giro tutto il busto»), danno un verdetto
 * («è la scelta giusta», «la A») o nominano una diagnosi.
 */
export function frasiCheScelgono(commento: string, opzioni: Array<{ testo: string }>): string[] {
  const radici = opzioni.flatMap((o) => PAROLE(o.testo));
  const frasi = String(commento || '').match(/[^.!?\n]+[.!?]*/gu) || [];
  return frasi.map((f) => f.trim()).filter((f) => {
    if (!f) return false;
    if (/(?:^|[^\p{L}])non\s+c'è\s+una\s+risposta\s+giusta/iu.test(f)) return false;
    if (VERDETTO.test(f) || nominaDiagnosi(f)) return true;
    return PAROLE(f).some((w) => radici.some((r) => STESSA_RADICE(w, r)));
  });
}

/** Il commento del sondaggio senza le frasi che scelgono un'opzione; se non resta niente, una frase neutra. */
export function commentoNeutro(commento: string | null | undefined, opzioni: Array<{ testo: string }>, io: boolean): string {
  const t = String(commento || '').trim();
  if (t === TESTO_DOPO_DIAGNOSI) return t;
  const via = frasiCheScelgono(t, opzioni);
  if (!via.length) return t || commentoSondaggio(io);
  let resto = t;
  for (const f of via) resto = resto.replace(f, ' ');
  resto = resto.replace(/[ \t]{2,}/g, ' ').replace(/^\s+|\s+$/g, '');
  return resto.split(/\s+/).filter(Boolean).length >= 4 ? resto : commentoSondaggio(io);
}

/**
 * La voce per un quiz che dà una diagnosi come risposta giusta («Capita al
 * risveglio» → «A. Vertigini da cervicale»). Si guarda la coppia: domanda e
 * risposta.
 */
export function diagnosiNelQuiz(domanda: { text?: string | null } | null | undefined, risposta: { headline?: string | null; text?: string | null; sondaggio?: boolean } | null | undefined): string | null {
  const opzioni = opzioniDelQuiz(String(domanda?.text || ''));
  const lettera = letteraRisposta(risposta?.headline);
  const giusta = lettera ? opzioni.find((o) => o.lettera === lettera) : null;
  if (giusta && nominaDiagnosi(giusta.testo)) return `${giusta.lettera}. ${giusta.testo}`;
  const conDiagnosi = opzioni.find((o) => nominaDiagnosi(o.testo));
  return conDiagnosi ? `${conDiagnosi.lettera}. ${conDiagnosi.testo}` : null;
}
