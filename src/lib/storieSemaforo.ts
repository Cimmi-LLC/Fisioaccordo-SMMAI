// Storie: le cinque righe del semaforo comune (src/lib/brand/semaforo.ts)
// calcolate sul testo attuale di ogni storia, anche dopo le modifiche a mano.
//
// Revisione v4 (27/11/2026) e v5 (02/12/2026): il semaforo prima di Copia,
// Scarica e Programma, con la riga Foto alimentata (tema, misura, volto,
// ripetizione). Qui ci sono le regole che valgono solo per le storie, messe
// sulle cinque righe del semaforo comune:
// - Promesse: titolo con promessa («Sollievo rapido per il collo»);
// - Fatti: tema fuori nicchia, etichetta che non combacia, «nei commenti»,
//   commento di un sondaggio che dà ragione a un'opzione (v6);
// - Cautele: diagnosi dentro un quiz, gesto senza la frase di cautela;
// - Foto: fuori tema, piccola per il riquadro, volto tagliato, stessa foto
//   della storia vicina;
// - Già detto: doppioni nel lotto, smentite degli ultimi contenuti.

import {
  FRASE_CAUTELA, semaforo, vociFoto,
  type ContenutoPrecedente, type RigaSemaforo, type Voce,
} from './brand/semaforo';
import { giudicaFoto } from './brand/fotoStorie';
import { etichettaTipo, titoloConPromessa } from './storie';
import {
  avvisiDoppioni, chiDelleStorie, conCautelaStoria, diagnosiNelQuiz, eSanitario, esitiDellaRecensione, frasiCheScelgono, fuoriNicchia, opzioniDelQuiz,
  recensioneSenzaEsiti, senzaCommenti, serviziDelCliente, testoDelKit, tipoCheCombacia, titoloSenzaEtichetta, type ClienteStorie,
} from './storiePrompt';
import { riquadroFotoStoria, voltoTagliato, type Fuoco } from './storieDisegno';

export type StoriaPerSemaforo = {
  type?: string | null;
  cardType?: string | null;
  typeLabel?: string | null;
  headline?: string | null;
  text?: string | null;
  photoQuery?: string | null;
  sondaggio?: boolean;
};

export type ContestoStorie = {
  cliente: ClienteStorie | null | undefined;
  tema?: string;
  oggi?: Date;
  ultimi?: ContenutoPrecedente[];
};

/** La foto messa in una storia, com'è stata disegnata. */
export type FotoInStoria = {
  /** id della foto del brand, o l'indirizzo per le altre. */
  id?: string | null;
  url?: string | null;
  tags?: string[] | null;
  caption?: string | null;
  larghezza?: number | null;
  altezza?: number | null;
  fuoco?: Fuoco | null;
  /** Foto del brand (le altre sono di repertorio o generate per la storia). */
  delBrand?: boolean;
};

/** Il testo della storia come lo legge e lo corregge il semaforo: il titolo sulla prima riga, poi il testo. */
export function testoStoria(s: StoriaPerSemaforo | null | undefined): string {
  return `${String(s?.headline || '').trim()}\n${String(s?.text || '').trim()}`;
}

/** La storia con il testo corretto dal semaforo (prima riga = titolo). */
export function storiaDaTesto<T extends StoriaPerSemaforo>(s: T, nuovo: string): T {
  const t = String(nuovo || '');
  const a = t.indexOf('\n');
  if (a < 0) {
    // La correzione ha tolto il titolo intero (e il suo a capo).
    return String(s?.text || '').trim() ? { ...s, headline: '', text: t.trim() } : { ...s, headline: t.trim() };
  }
  return { ...s, headline: t.slice(0, a).trim(), text: t.slice(a + 1).trim() };
}

/** Testo che descrive la storia per scegliere e giudicare la foto. */
export const testoFotoStoria = (s: StoriaPerSemaforo | null | undefined): string =>
  [s?.headline, s?.photoQuery, s?.text].filter(Boolean).join(' · ');

const frasiDi = (t: string): string[] => (String(t || '').match(/[^.!?\n]+[.!?]*/gu) || []).map((x) => x.trim()).filter(Boolean);

const COMMENTI = /(?:^|[^\p{L}])(?:nei|nel|tra\s+i|fra\s+i)\s+comment[oi](?![\p{L}])|(?:^|[^\p{L}])commenta(?:te)?(?![\p{L}])|(?:^|[^\p{L}])scriv\p{L}*\s+(?:qui\s+)?sotto(?![\p{L}])/iu;

/**
 * Le voci della riga Foto di una storia. `vicine` sono le foto delle storie
 * subito prima e subito dopo (id o indirizzo).
 */
export function vociFotoStoria(foto: FotoInStoria | null | undefined, storia: StoriaPerSemaforo, opz: { vicine?: Array<string | null | undefined> } = {}): Voce[] {
  if (!foto) return [];
  const voci: Voce[] = [];
  const box = riquadroFotoStoria();
  if (foto.delBrand && Array.isArray(foto.tags)) {
    const g = giudicaFoto({ url: String(foto.url || ''), tags: foto.tags, caption: foto.caption ?? null }, testoFotoStoria(storia));
    if (g.conflitto) {
      const tags = foto.tags.filter((t) => t && !t.startsWith('__')).slice(0, 3).join(', ');
      voci.push({
        tipo: 'foto',
        frase: '',
        perche: `La foto${tags ? ` (${tags})` : ''} mostra un'altra parte del corpo: non c'entra con questa storia.`,
        proposta: 'Premi «Riprova la foto» o passa a «Solo testo»; in Galleria controlla le parole chiave della foto.',
      });
    }
  }
  const fw = Number(foto.larghezza) || 0;
  const fh = Number(foto.altezza) || 0;
  if (fw > 0 && fh > 0) {
    // Ingrandita più del 20% per riempire il riquadro: si vede sgranata.
    if (Math.max(box.w / fw, box.h / fh) > 1.2) {
      voci.push({
        tipo: 'foto',
        frase: '',
        perche: `La foto è piccola (${fw}×${fh} px) per il riquadro della storia: esce sgranata.`,
        proposta: `Carica in Galleria una foto più grande (almeno ${box.w}×${box.h} px).`,
      });
    }
    if (voltoTagliato(fw, fh, box.w, box.h, foto.fuoco)) voci.push(...vociFoto({ voltoTagliato: true }));
  }
  const chiave = foto.id || foto.url;
  if (chiave && (opz.vicine || []).includes(chiave)) {
    voci.push({
      tipo: 'foto',
      frase: '',
      perche: 'La stessa foto è anche nella storia subito prima o subito dopo: chi guarda le vede di fila.',
      proposta: 'Premi «Riprova la foto» su una delle due, o aggiungi foto in Galleria.',
    });
  }
  return voci;
}

export type ExtraStoria = {
  /** Avvisi di doppione nel lotto (avvisiDoppioni). */
  doppioni?: string[];
  /** L'altra card del quiz (risposta per la domanda, domanda per la risposta). */
  coppia?: StoriaPerSemaforo | null;
  /** Voci della riga Foto (vociFotoStoria). */
  foto?: Voce[];
  /** Le tipologie scelte da chi genera. */
  tipi?: string[];
};

function aggiungi(righe: RigaSemaforo[], id: RigaSemaforo['id'], v: Voce): void {
  const r = righe.find((x) => x.id === id);
  if (!r) return;
  // La stessa frase segnata due volte per lo stesso motivo: una volta sola.
  if (v.frase && r.voci.some((x) => x.frase && (x.frase.includes(v.frase) || v.frase.includes(x.frase)) && x.tipo === v.tipo)) return;
  r.voci.push(v);
  r.verde = false;
}

/** Le cinque righe del semaforo su una storia, col suo testo di adesso. */
export function righeStoria(storia: StoriaPerSemaforo, ctx: ContestoStorie, extra: ExtraStoria = {}): RigaSemaforo[] {
  const cliente = ctx.cliente;
  const sanitario = eSanitario(cliente);
  const kit = testoDelKit(cliente, ctx.tema);
  const L = chiDelleStorie(cliente, ctx.tema);
  const testo = testoStoria(storia);
  const titolo = String(storia?.headline || '').trim();
  const righe = semaforo(testo, {
    sanitario,
    coseDaNonDire: cliente?.coseDaNonDire || [],
    fonti: kit,
    oggi: ctx.oggi || new Date(),
    ultimi: ctx.ultimi || [],
    nuovo: titolo && storia?.cardType !== 'quiz_risposta' ? { titolo, formato: 'storie' } : undefined,
    foto: extra.foto || [],
    // Revisione v7: coi servizi del Kit il semaforo dice quando il
    // nutrizionista dello studio è mandato fuori o un servizio è l'errore.
    servizi: serviziDelCliente(cliente),
    // Revisione 15: i messaggi parlano del luogo e della disciplina di chi pubblica.
    ...(L.chi ? { chi: L.chi } : {}),
  });

  // Revisione 16 (note v9): in una storia «Mito o Verità?» il titolo è il mito
  // che la storia smentisce («Il cuscino risolve la cervicale»): non si
  // controlla come promessa. Si controlla la risposta, cioè il testo.
  const mito = String((storia as { type?: unknown })?.type || '') === 'mito_verita';
  if (mito && titolo) {
    const corpo = String(storia?.text || '');
    const promesse = righe.find((r) => r.id === 'promesse');
    if (promesse) {
      promesse.voci = promesse.voci.filter((v) => !(v.frase && titolo.includes(v.frase) && !corpo.includes(v.frase)));
      promesse.verde = promesse.voci.length === 0;
    }
  }

  // Promesse: il titolo che promette un esito.
  if (sanitario && !mito && titoloConPromessa(titolo)) {
    aggiungi(righe, 'promesse', {
      tipo: 'promessa',
      frase: titolo,
      perche: `Il titolo promette un esito («${titolo}»).`,
      proposta: 'Di\' cosa c\'è nella storia (l\'argomento, la domanda, il gesto), non il risultato.',
    });
  }

  // Fatti: fuori nicchia, etichetta, commenti.
  for (const d of fuoriNicchia(testo, kit)) {
    aggiungi(righe, 'fatti', {
      tipo: 'fatto',
      frase: '',
      perche: `Parla di ${d}, che nel Brand Kit non compare: è un tema ${L.luogo === 'palestra' ? 'della tua palestra' : `del tuo ${L.luogo}`}?`,
      proposta: 'Rigenera la storia: resta sulle zone che tratti.',
    });
  }
  // Dopo la generazione l'etichetta si cambia da sola (rifinisciStorie) se la
  // tipologia giusta è fra quelle scelte; qui resta quando non si può.
  const tipo = tipoCheCombacia(storia);
  if (tipo) {
    aggiungi(righe, 'fatti', {
      tipo: 'fatto',
      frase: '',
      perche: `L'etichetta «${etichettaTipo(storia)}» non combacia col contenuto (sembra «${etichettaTipo({ type: tipo })}»).`,
      proposta: extra.tipi && extra.tipi.length && !extra.tipi.includes(tipo)
        ? 'Rigenera la storia: la tipologia giusta non è fra quelle che hai scelto.'
        : 'Rigenera la storia o cambia il titolo.',
    });
  }
  // Revisione v7: il titolo che ripete l'etichetta («Lo sapevi che...» sotto
  // «Lo Sapevi Che?»). Dopo la generazione si corregge da solo
  // (rifinisciStorie); qui resta se il titolo è stato scritto a mano così o se
  // non c'era niente con cui sostituirlo.
  const senzaEtichetta = titoloSenzaEtichetta(storia || {});
  if (senzaEtichetta !== null) {
    aggiungi(righe, 'fatti', {
      tipo: 'fatto',
      frase: titolo,
      perche: `Il titolo ripete l'etichetta «${etichettaTipo(storia)}», che la grafica mette già sopra.`,
      proposta: senzaEtichetta ? `Scrivi direttamente il contenuto: «${senzaEtichetta}».` : 'Scrivi nel titolo il dato, la convinzione o il gesto della storia.',
      ...(senzaEtichetta ? { sostituzione: senzaEtichetta } : {}),
    });
  }
  for (const f of frasiDi(testo)) {
    if (!COMMENTI.test(f)) continue;
    const nuova = senzaCommenti(f);
    aggiungi(righe, 'fatti', {
      tipo: 'fatto',
      frase: f,
      perche: 'Le storie non hanno commenti: chi guarda risponde alla storia o con l\'adesivo domande.',
      proposta: '«Rispondi a questa storia» oppure «Usa l\'adesivo domande qui sotto».',
      ...(nuova !== f ? { sostituzione: nuova } : {}),
    });
  }

  // Revisione v6: il commento dopo un sondaggio non dà ragione a nessuna
  // opzione («Girare il busto protegge il collo.» dopo «A. Giro tutto il busto»).
  if (storia?.cardType === 'quiz_risposta' && storia.sondaggio && extra.coppia?.cardType === 'quiz_domanda') {
    for (const f of frasiCheScelgono(String(storia.text || ''), opzioniDelQuiz(String(extra.coppia.text || '')))) {
      aggiungi(righe, 'fatti', {
        tipo: 'fatto',
        frase: f,
        perche: 'Un sondaggio non ha una risposta giusta: questa frase dà ragione (o torto) a una delle opzioni.',
        proposta: 'Togli la frase, oppure scrivi un commento che non scelga fra le opzioni.',
        sostituzione: '',
      });
    }
  }

  // Cautele: diagnosi nel quiz, gesto senza la frase di cautela.
  if (sanitario && (storia?.cardType === 'quiz_domanda' || storia?.cardType === 'quiz_risposta')) {
    const domanda = storia.cardType === 'quiz_domanda' ? storia : extra.coppia;
    const risposta = storia.cardType === 'quiz_risposta' ? storia : extra.coppia;
    const diagnosi = diagnosiNelQuiz(domanda, risposta);
    if (diagnosi) {
      const riga = String(storia.text || '').split('\n').map((x) => x.trim()).find((x) => x && diagnosi.endsWith(x.replace(/^[A-D][.)]\s*/u, ''))) || '';
      aggiungi(righe, 'cautele', {
        tipo: 'cautela',
        frase: riga,
        perche: `Il quiz mette una diagnosi fra le risposte («${diagnosi}»): la diagnosi la fa la visita, non un quiz.`,
        proposta: 'Rigenera il quiz con opzioni che sono fatti generali, oppure fallo diventare un sondaggio sulle abitudini.',
      });
    }
  }
  // La stessa regola di rifinisciStorie: il centro che ha fra i servizi chi
  // lavora sul movimento tiene la cautela in ogni Mini Esercizio.
  const cauto = conCautelaStoria(storia, sanitario, L.cautelaEsercizio);
  const attuale = String(storia?.text || '').trim();
  if (cauto !== attuale && !righe.find((r) => r.id === 'cautele')?.voci.some((v) => (v.proposta || '').includes(FRASE_CAUTELA))) {
    const ultima = attuale.split('\n').map((x) => x.trim()).filter(Boolean).pop() || '';
    aggiungi(righe, 'cautele', {
      tipo: 'cautela',
      frase: ultima,
      perche: 'Propone un gesto da fare senza la frase di cautela.',
      proposta: `Aggiungi: «${FRASE_CAUTELA}»`,
      ...(ultima ? { sostituzione: `${ultima}\n${FRASE_CAUTELA}` } : {}),
    });
  }

  // Già detto: doppioni nel lotto e smentite dei contenuti recenti.
  for (const d of extra.doppioni || []) {
    aggiungi(righe, 'gia_detto', { tipo: 'gia_detto', frase: '', perche: d.replace(/\s*→.*$/u, '.').replace(/^Doppione:\s*/u, ''), proposta: 'Rigenera questa storia.' });
  }
  // Le smentite dei contenuti recenti le trova ora il semaforo comune (rev8),
  // per tutti i formati.

  return righe;
}

/** Le righe di tutte le storie di un lotto, con doppioni e coppie dei quiz. */
export function righeDelLotto(
  storie: StoriaPerSemaforo[],
  ctx: ContestoStorie,
  foto: Array<Voce[] | null | undefined> = [],
  tipi?: string[],
): RigaSemaforo[][] {
  const doppi = avvisiDoppioni(storie);
  return storie.map((s, i) => {
    const coppia = s?.cardType === 'quiz_domanda' && storie[i + 1]?.cardType === 'quiz_risposta'
      ? storie[i + 1]
      : s?.cardType === 'quiz_risposta' && storie[i - 1]?.cardType === 'quiz_domanda' ? storie[i - 1] : null;
    return righeStoria(s, ctx, { doppioni: doppi[i], coppia, foto: foto[i] || [], tipi });
  });
}

/**
 * Le righe di più storie insieme (per «Scarica Tutte» e «Programma»): ogni
 * voce dice di quale storia è.
 */
export function unisciRighe(lista: RigaSemaforo[][], nome: (i: number) => string = (i) => `Storia ${i + 1}`): RigaSemaforo[] {
  const prima = lista[0] || semaforo('', { sanitario: false });
  // Revisione 16: una riga che la prima storia non ha («Tema da medico», «Tema
  // fuori dalle regole») non si perde quando ce l'ha un'altra storia del lotto.
  const inPiu: RigaSemaforo[] = [];
  for (const righe of lista) for (const r of righe) if (!prima.some((x) => x.id === r.id) && !inPiu.some((x) => x.id === r.id)) inPiu.push(r);
  const base = [...prima, ...inPiu];
  return base.map((r0) => {
    const voci: Voce[] = [];
    lista.forEach((righe, i) => {
      const r = righe.find((x) => x.id === r0.id);
      for (const v of r?.voci || []) voci.push({ ...v, perche: `${nome(i)}: ${v.perche}` });
    });
    return { ...r0, voci, verde: voci.length === 0 };
  });
}

/**
 * Le righe su una recensione messa in grafica (esiti, farmaci, confronti con
 * altri professionisti). Rev8: conta il senso, non le parole. Le regole fisse
 * prendono le forme note; `esitoLetto` è il giudizio del modello che ha letto
 * le recensioni (campo «esito» dell'estrazione), valido solo finché il testo
 * è quello letto: se la recensione racconta un risultato con parole che le
 * regole non conoscono, la riga Promesse diventa gialla lo stesso.
 */
export function righeRecensione(
  testo: string,
  cliente: ClienteStorie | null | undefined,
  oggi: Date = new Date(),
  opz: { esitoLetto?: boolean } = {},
): RigaSemaforo[] {
  const t = String(testo || '');
  const sanitario = eSanitario(cliente);
  const righe = semaforo(t, {
    sanitario,
    coseDaNonDire: cliente?.coseDaNonDire || [],
    oggi,
    recensioni: true,
  });
  if (sanitario && opz.esitoLetto && t.trim() && !righe.find((r) => r.id === 'promesse')?.voci.some((v) => v.tipo === 'recensione')) {
    aggiungi(righe, 'promesse', {
      tipo: 'recensione',
      frase: t.trim(),
      perche: 'Racconta un risultato del paziente, anche se con parole diverse da «guarito» o «sparito»: pubblicato dallo studio diventa una promessa.',
      proposta: 'Tieni la parte sull\'esperienza in studio (accoglienza, spiegazioni, attenzione), togli il risultato.',
    });
  }
  return righe;
}

/**
 * Cosa propone la scheda di una recensione gialla (note revisione v9,
 * tassativo 1: «Taglia l'esito» lasciava «Dopo una sola visita il problema era
 * risolto» e «ho smesso di prendere le gocce per dormire»).
 * - `frasi`: le frasi con un esito, un tempo di cura, un farmaco smesso o un
 *   confronto, da mostrare come «Da togliere».
 * - `proposta`: il testo senza quelle frasi, solo se ripassato dallo stesso
 *   controllo della scheda resta verde nella riga Promesse; altrimenti vuota.
 * - `togli`: la riga è gialla per un esito e non c'è una proposta pulita: il
 *   tasto è «Togli questa recensione».
 */
export function taglioRecensione(
  testo: string,
  cliente: ClienteStorie | null | undefined,
  opz: { esitoLetto?: boolean; oggi?: Date } = {},
): { frasi: string[]; proposta: string; togli: boolean } {
  const t = String(testo || '').replace(/\s+/g, ' ').trim();
  const oggi = opz.oggi || new Date();
  const gialla = (righe: RigaSemaforo[]) => !!righe.find((r) => r.id === 'promesse')?.voci.some((v) => v.tipo === 'recensione');
  const frasi = esitiDellaRecensione(t);
  let proposta = frasi.length ? recensioneSenzaEsiti(t) : '';
  // Il testo proposto è nuovo: il giudizio del modello sul testo di prima non
  // vale più, quindi qui contano le regole, e devono dare verde.
  if (proposta && gialla(righeRecensione(proposta, cliente, oggi))) proposta = '';
  const esito = frasi.length > 0 || gialla(righeRecensione(t, cliente, oggi, { esitoLetto: opz.esitoLetto }));
  return { frasi, proposta, togli: esito && !proposta };
}

/**
 * Il giudizio «esito» del modello vale finché il testo è quello che ha letto
 * (una correzione lo rende vecchio). `esito_letto` è il testo al momento
 * della lettura.
 */
export function esitoLettoValido(r: { text?: unknown; esito_letto?: unknown } | null | undefined): boolean {
  const letto = typeof r?.esito_letto === 'string' ? r.esito_letto.replace(/\s+/g, ' ').trim() : '';
  const ora = typeof r?.text === 'string' ? r.text.replace(/\s+/g, ' ').trim() : '';
  return !!letto && letto === ora;
}
