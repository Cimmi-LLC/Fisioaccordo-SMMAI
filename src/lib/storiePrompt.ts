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
import { REGOLA_SEMAFORO, avvisiSemaforo, esitiInRecensione, regolaData, regolaFattiStudio, tagliaEsito } from './brand/semaforo';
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
  const parti = [
    '=== BRIEF DEL BRAND ===',
    descrizione && `Chi è (serve a capire, non da riscrivere): ${descrizione}`,
    target && `A chi parli: ${target}`,
    `Persona: ${io ? 'prima persona singolare (io, il mio studio). Mai «noi».' : 'prima persona plurale (noi, il nostro studio).'}`,
    `Servizi (parla SOLO di questi): ${servizi.length ? servizi.join(' · ') : '(non indicati: non nominare servizi)'}`,
    temi.length && `Temi chiave: ${temi.join(', ')}`,
    vantaggi.length && `Prove dello studio (le uniche citabili): ${vantaggi.join(' · ')}`,
    frasi.length && `=== LE PAROLE DEI PAZIENTI (frasi vere, come le dicono loro) ===\n${frasi.map((f) => `«${f}»`).join('\n')}\n→ Usale in tutte le tipologie, non solo nei quiz: titoli e testi con il loro registro.`,
    convinzione && `=== LA CONVINZIONE DA RIBALTARE, scelta dallo studio ===\n«${convinzione}»`,
    detestato && `=== COME NON SUONARE MAI ===\nLo studio NON vuole somigliare a: ${detestato}.`,
  ];
  return parti.filter(Boolean).join('\n');
}

const LUNGHEZZE: Record<string, string> = {
  curiosita: 'curiosita: 1-2 frasi brevi (max 150 caratteri)',
  sapevi_che: 'sapevi_che: 1-2 frasi brevi (max 150 caratteri)',
  consiglio: 'consiglio: 2-3 frasi corte separate da \\n (max 200 caratteri)',
  mini_esercizio: 'mini_esercizio: 3-4 passi numerati separati da \\n, ogni passo col tu all\'imperativo («Siediti», «Inclina la testa»), mai all\'infinito («Inclinare») (max 200 caratteri)',
  mito_verita: 'mito_verita: 1 affermazione comune + la verità (max 150 caratteri)',
  domanda_aperta: 'domanda_aperta: domanda breve + invito a rispondere (max 100 caratteri)',
  cosa_succede_visita: 'cosa_succede_visita: cosa succede in visita, in 2-4 passi brevi separati da \\n (cosa ti chiedo, cosa guardo, cosa ti spiego). Durata, prezzo o esito mai, se non stanno nei fatti dello studio (max 200 caratteri)',
  quiz: 'quiz: vedi la regola dei quiz',
};

export type OpzioniPrompt = {
  cliente: ClienteStorie;
  compiti: Compito[];
  tema?: string;
  blocco?: number;
  totaleBlocchi?: number;
  oggi?: Date;
  /** Ultima riga, per chi rigenera una storia sola. */
  extra?: string;
};

/** Prompt per scrivere un blocco di storie (o una sola, per «rigenera»). */
export function promptBlocco(o: OpzioniPrompt): string {
  const c = o.cliente || {};
  const prof = c.profession || null;
  const tema = testo(o.tema);
  const tipiUsati = [...new Set(o.compiti.map((x) => x.tipo))];
  const etichetta = (id: string) => TIPI_STORIA.find((t) => t.id === id)?.label || id;
  const nomeCliente = testo(c.name) || 'lo studio';
  const blocco = o.totaleBlocchi && o.totaleBlocchi > 1
    ? `\nQuesto è il blocco ${(o.blocco ?? 0) + 1} di ${o.totaleBlocchi}: gli altri blocchi li scrive un collega in parallelo. Per non ripetervi segui l'elenco qui sotto, storia per storia.`
    : '';
  const elenco = o.compiti
    .map((x, i) => `${i + 1}. tipo "${x.tipo}" (${etichetta(x.tipo)})${x.tipo === 'quiz' ? ' = 2 card' : ''}${x.spunto ? ` — ${x.spunto}` : ''}`)
    .join('\n');
  const profBlock = prof
    ? `\nPROFESSIONE DI CHI PUBBLICA: ${prof.label} (${prof.settore}). ${prof.promptContext || ''} Chiama le persone che segue "${prof.clientePlurale}". Niente contenuti presi da un altro mestiere.`
    : '';
  const photoHint = prof?.photoExamples?.length ? `\n- Esempi coerenti con la professione: ${prof.photoExamples.slice(0, 3).join(' | ')}` : '';
  const sanitario = eSanitario(c);
  const coseBrand = regolaCoseDelBrand(c.coseDaNonDire || []);

  return `Crea ESATTAMENTE ${o.compiti.length} storie Instagram per "${nomeCliente}"${c.city ? ', ' + c.city : ''}.${blocco}
Tono: ${c.tone || 'amichevole'}.${c.focus ? '\nFocus dello studio: ' + c.focus : ''}${profBlock}

${briefStorie(c)}

${tema
    ? `=== ARGOMENTO SCELTO DA CHI PUBBLICA ===\n«${tema}»\nTutte le storie parlano di questo, ognuna da un lato diverso.`
    : '=== ARGOMENTI ===\nSolo temi dello studio (servizi e temi chiave qui sopra), uno diverso per storia.'}

=== STORIE DA SCRIVERE, IN QUEST'ORDINE ===
${elenco}

NICCHIA: parla solo dei disturbi e delle parti del corpo che lo studio tratta (servizi, temi chiave, focus${tema ? ', argomento scelto' : ''}). Niente esercizi o consigli su altre zone del corpo (es. niente schiena per uno studio di cervicale e vertigini).

TITOLI (headline):
- Dicono cosa c'è nella storia: l'argomento, la domanda, il gesto («Il collo rigido al mattino», «Cosa guardo nella prima visita»).
- Mai un esito o una promessa: vietati «Sollievo rapido…», «Addio al mal di…», «Risolvi…», «Via il dolore», «in pochi minuti», «subito».
- Niente punti esclamativi (al massimo uno in tutto il blocco).
- Massimo 50 caratteri.

LIMITI TESTO (il testo sta in un template 1080x1920):
- text: massimo 200 caratteri, frasi corte e dirette, niente paragrafi lunghi.

QUIZ: ogni quiz = 2 oggetti consecutivi:
1. cardType "quiz_domanda": headline = la domanda breve; text = "A. opzione\\nB. opzione\\nC. opzione" (massimo 25 caratteri per opzione: finiscono nell'adesivo quiz di Instagram, non nella grafica)
2. cardType "quiz_risposta": headline = "Risposta: X"; text = spiegazione breve, max 150 caratteri

LUNGHEZZA PER TIPO:
${tipiUsati.map((t) => '- ' + (LUNGHEZZE[t] || t)).join('\n')}

CAMPO "photoQuery":
- 2-4 parole INGLESI che descrivono la SCENA di QUESTA storia: la parte del corpo, il gesto o la situazione di cui parla, dentro la nicchia di chi pubblica (${prof ? prof.settore : 'salute / benessere / fisico'}${c.focus ? '; si occupa di: ' + c.focus : ''}).
- MAI scene generiche da benessere ("yoga", "healthy food", "meditation", "running") se la storia non parla proprio di quello.
- Esempi per uno studio che tratta cervicale e vertigini: "neck physiotherapy treatment", "woman dizzy holding head", "stiff neck at desk"${photoHint}
- Parole comuni da stock photography, massimo 4 parole.
- Per quiz_domanda e quiz_risposta: null.

FORMATO: SOLO un array JSON puro (niente backtick, niente markdown):
[{"type":"id della tipologia","cardType":"normal","headline":"...","text":"...","photoQuery":"... oppure null"}]
Il campo "type" è uno tra: ${tipiUsati.join(', ')}. Per i quiz "type" è "quiz" e "cardType" è "quiz_domanda" o "quiz_risposta".

NO CTA commerciali. NO prezzi. NO numeri di telefono.
${regolaData(o.oggi)}

${regolaFattiStudio(c.kit?.fatti_studio)}${sanitario ? '\n\n' + REGOLA_CLAIM + '\n\n' + REGOLA_SEMAFORO : ''}${coseBrand ? '\n\n' + coseBrand : ''}${o.extra ? '\n\n' + o.extra : ''}`;
}

type StoriaGrezza = { type?: unknown; cardType?: unknown; typeLabel?: unknown; emoji?: unknown; headline?: unknown; text?: unknown; photoQuery?: unknown };

export type Storia = {
  type: string;
  cardType: string;
  typeLabel: string;
  emoji: string;
  headline: string;
  text: string;
  photoQuery: string | null;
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
    storia.typeLabel = etichettaTipo(storia);
    if (storia.headline || storia.text) out.push(storia);
  }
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
  return [...distrettiIn(senzaPuntiDiRiferimento(testoStoria))].filter((d) => !dKit.has(d));
}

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
  const avvisi = avvisiSemaforo(corpo, {
    sanitario: eSanitario(cliente),
    coseDaNonDire: cliente?.coseDaNonDire || [],
    fonti: kit,
    oggi: o.oggi || new Date(),
  });
  if (titoloConPromessa(storia?.headline)) {
    avvisi.push(`Titolo: promette un esito («${storia.headline}») → di' cosa c'è nella storia, non il risultato.`);
  }
  for (const d of fuoriNicchia(corpo, kit)) {
    avvisi.push(`Tema: parla di ${d}, che nel Brand Kit non compare → è un tema del tuo studio?`);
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
 * La recensione senza le frasi di esito: ogni frase gialla diventa la sua
 * parte senza esito (tagliaEsito) o sparisce. Stringa vuota se non resta
 * niente di utile: allora la recensione va tolta.
 */
export function recensioneSenzaEsiti(testoRecensione: string): string {
  let t = String(testoRecensione || '').replace(/\s+/g, ' ').trim();
  for (const v of esitiInRecensione(t)) {
    const resto = tagliaEsito(v.frase);
    t = t.replace(v.frase, resto ? resto.charAt(0).toLocaleUpperCase('it') + resto.slice(1) + (/[.!?]$/.test(resto) ? '' : '.') : '');
  }
  t = t.replace(/\s{2,}/g, ' ').replace(/\s+([.,;!?])/g, '$1').replace(/^[\s.,;!?]+/, '').trim();
  return t.split(/\s+/).filter(Boolean).length >= 4 ? t : '';
}
