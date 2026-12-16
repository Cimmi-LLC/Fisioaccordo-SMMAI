// Idee sicure per Trend e Analisi competitor, e il testo del Brand Kit che
// serve da «fonte» al semaforo dei copioni di Video virali.
//
// Note revisione v4 del reparto social (27/11/2026):
//   - Trend: «Storie di successo: "Ho ritrovato il sonno grazie alla
//     fisioterapia"», «Regala benessere a Natale: il voucher fisioterapia»,
//     «sollievo rapido ed efficace»; temi senza un dato dietro; pavimento
//     pelvico proposto senza dire che non è fra i servizi del Kit,
//     criptovalute ignorate senza dirlo; campo aperto su «fisioterapia e
//     riabilitazione» anche con un Kit su cervicale e vertigini.
//   - Competitor: «Storie di successo dei pazienti», «il viaggio di un
//     paziente dalla difficoltà al recupero», «sviluppare un metodo
//     proprietario», «collaborazioni con marchi di cuscini cervicali».
//
// File PURO, specchiato in supabase/functions/_shared/brand/ideeSicure.ts
// (vedi mirrorSync.test): importa solo file specchiati, con l'estensione .ts.

import { claimSanitari, coseDelBrandTrovate } from './metodoCopy.ts';
import { campoDiAltraProfessione, consigliAssoluti, esitiInRecensione, promozioniSanitarie, temaFuoriMestiere } from './semaforo.ts';
import { argomentoVideo, senzaDoppioni, type AnalisiVideo } from './virali.ts';
import type { ChiPubblica } from './profession.ts';
import { DISTRETTI, distrettiIn } from './fotoStorie.ts';

/** I campi del Brand Kit che servono qui (riga di `brands` letta con select('*')). */
export type KitPerIdee = {
  nome_business?: string | null;
  descrizione?: string | null;
  mission?: string | null;
  identita_core?: string | null;
  target_pazienti?: string | null;
  servizi?: unknown;
  categorie?: unknown;
  temi_chiave?: unknown;
  vantaggi_competitivi?: unknown;
  cta_suggerite?: unknown;
  /** Colonna in una migrazione non ancora applicata: può mancare. */
  fatti_studio?: string | null;
};

function lista(v: unknown): string[] {
  return Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean) : [];
}

function riga(etichetta: string, v: unknown): string {
  const t = Array.isArray(v) ? lista(v).join(', ') : String(v ?? '').trim();
  return t ? `${etichetta}: ${t}` : '';
}

/**
 * Il Brand Kit come testo: è la «fonte» del semaforo (i numeri che stanno qui
 * non sono inventati) e il confronto per i temi fuori mestiere.
 */
export function testoDelKit(b: KitPerIdee | null | undefined): string {
  if (!b) return '';
  return [
    riga('Studio', b.nome_business),
    riga('Descrizione', b.descrizione),
    riga('Mission', b.mission),
    riga('Identità', b.identita_core),
    riga('Pazienti', b.target_pazienti),
    riga('Servizi', b.servizi),
    riga('Categorie', b.categorie),
    riga('Temi', b.temi_chiave),
    riga('Vantaggi', b.vantaggi_competitivi),
    riga('Inviti', b.cta_suggerite),
    riga('Fatti dello studio', b.fatti_studio),
  ].filter(Boolean).join('\n');
}

const CATEGORIE_GENERICHE = /^(?:salute e benessere|studio professionale)$/i;

// ── Nicchia del Kit: corta, ma mai tagliata a metà frase ──
//
// Prova dal vivo del 01/12/2026: i temi del Kit sono spesso frasi lunghe e il
// taglio fisso a 40 caratteri lasciava nel campo dei Trend «storie di successo:
// come i nostri e strategie di posizionamento: costruire» o «esercizi e
// consigli per prevenire il». Di ogni tema si tiene la parte che dice di cosa
// parla. Nella prova sui Kit veri dello stesso giorno, a 40 caratteri anche
// temi di una riga restavano senza la parola che li completa: un tema sta
// intero fino a 55 caratteri, e due temi vanno insieme solo se non passano i 90.

const LUNGHEZZA_TEMA = 55;
const LUNGHEZZA_NICCHIA = 90;

/** Etichette che stanno prima dei due punti ma non sono il tema («Novità: …»). */
const ETICHETTA = /^(?:novit[aà]|consigli?|(?:il )?consiglio del giorno|focus|tema|rubrica|approfondimento|curiosit[aà]|domand[ae]|faq|miti?|mito o verit[aà]|serie|guida|tips?)$/i;

/** Dove una frase lunga si può fermare: «Esercizi e consigli | per prevenire il mal di testa». */
const STACCO = new Set([
  'per', 'quando', 'se', 'perché', 'perche', 'mentre', 'che', 'con', 'senza', 'durante', 'dopo', 'prima',
  'contro', 'oltre', 'grazie', 'attraverso', 'in', 'nel', 'nello', 'nella', 'nei', 'negli', 'nelle',
]);

/** Parole che non chiudono una nicchia: «… per prevenire il», «… come i nostri». */
const CODA_DEBOLE = new Set([
  'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una',
  'di', 'del', 'dello', 'della', 'dei', 'degli', 'delle', 'a', 'al', 'allo', 'alla', 'ai', 'agli', 'alle',
  'da', 'dal', 'dallo', 'dalla', 'dai', 'dagli', 'dalle', 'in', 'nel', 'nello', 'nella', 'nei', 'negli', 'nelle',
  'su', 'sul', 'sullo', 'sulla', 'sui', 'sugli', 'sulle', 'con', 'per', 'tra', 'fra',
  'e', 'ed', 'o', 'od', 'ma', 'che', 'come', 'quando', 'se', 'perché', 'perche', 'mentre', 'dove',
  'si', 'ti', 'ci', 'vi', 'mi', 'ne', 'non', 'più', 'piu', 'tuo', 'tua', 'tuoi', 'tue',
  'nostro', 'nostra', 'nostri', 'nostre', 'suo', 'sua', 'suoi', 'sue',
  'chi', 'cui', 'quale', 'quali', 'questo', 'questa', 'questi', 'queste', 'quel', 'quello', 'quella', 'quei',
  'ogni', 'tutto', 'tutta', 'tutti', 'tutte', 'molto', 'molta', 'molti', 'molte', 'anche', 'solo', 'sempre',
  'già', 'gia', 'ancora', 'è',
]);

const parolaNuda = (p: string) => p.toLocaleLowerCase('it').replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ]/gu, '');

function chiudiBene(parole: string[]): string {
  const p = [...parole];
  while (p.length > 1 && CODA_DEBOLE.has(parolaNuda(p[p.length - 1]))) p.pop();
  return p.join(' ').replace(/[,.;:]+$/, '');
}

/** Un tema del Kit ridotto a nicchia: la parte prima dei due punti, o la frase fermata dove ha ancora senso. */
function temaBreve(tema: string): string {
  const pezzi = tema.split(/\s*(?::|\(|\?|!|;|\.\s|\s[–—-]\s)\s*/).map((s) => s.trim()).filter(Boolean);
  const t = pezzi.length > 1 && ETICHETTA.test(pezzi[0]) ? pezzi[1] : pezzi[0] || tema.trim();
  const parole = t.split(/\s+/).filter(Boolean);
  if (t.length <= LUNGHEZZA_TEMA) return chiudiBene(parole);
  let fine = 0;
  for (let i = 1; i < parole.length; i++) {
    const prima = parole.slice(0, i).join(' ');
    if (prima.length > LUNGHEZZA_TEMA) break;
    if (prima.length >= 12 && STACCO.has(parolaNuda(parole[i]))) fine = i;
  }
  if (!fine) {
    while (fine < parole.length && parole.slice(0, fine + 1).join(' ').length <= LUNGHEZZA_TEMA) fine++;
  }
  return chiudiBene(parole.slice(0, Math.max(fine, 1)));
}

/** Minuscola all'inizio, ma non nelle sigle: «Tecar» → «tecar», «ATM» resta «ATM». */
function inizialeMinuscola(s: string): string {
  const prima = s.split(/\s+/)[0] || '';
  if (prima.length > 1 && prima === prima.toLocaleUpperCase('it')) return s;
  return s.charAt(0).toLocaleLowerCase('it') + s.slice(1);
}

/**
 * La nicchia del Kit per il campo dei Trend: prima i temi, poi i servizi,
 * poi le categorie specifiche («cervicale e vertigini»); se il Kit non ha
 * niente, il settore della professione. Due temi al massimo, ognuno ridotto
 * alla parte che dice di cosa parla; se insieme sono troppo lunghi, il primo.
 */
export function nicchiaDelKit(b: KitPerIdee | null | undefined, ripiego: string): string {
  const temi = lista(b?.temi_chiave);
  const servizi = lista(b?.servizi);
  const categorie = lista(b?.categorie).filter((c) => !CATEGORIE_GENERICHE.test(c));
  const visti = new Set<string>();
  const scelte = (temi.length ? temi : servizi.length ? servizi : categorie)
    .map((s) => inizialeMinuscola(temaBreve(s)))
    .filter((s) => {
      const chiave = s.toLocaleLowerCase('it');
      if (!s || visti.has(chiave)) return false;
      visti.add(chiave);
      return true;
    })
    .slice(0, 2);
  if (scelte.length < 2) return scelte[0] || ripiego;
  const [primo, secondo] = scelte;
  // Con una «e» già dentro uno dei due si legge meglio la virgola («cause e
  // sintomi della cervicalgia, esercizi e consigli»); davanti a una e, «ed».
  const insieme = /\s(?:e|ed)\s/i.test(primo) || /\s(?:e|ed)\s/i.test(secondo)
    ? `${primo}, ${secondo}`
    : `${primo} ${/^e/i.test(secondo) ? 'ed' : 'e'} ${secondo}`;
  // Due temi lunghi insieme non sono più una nicchia da cercare: resta il primo.
  return insieme.length <= LUNGHEZZA_NICCHIA ? insieme : primo;
}

// ── Parole per confrontare un tema col Kit ──

const VUOTE = new Set([
  'come', 'cosa', 'perche', 'quando', 'dove', 'della', 'delle', 'degli', 'dello', 'nella', 'nelle', 'sulla', 'sulle', 'alla', 'alle',
  'questo', 'questa', 'quale', 'quali', 'anche', 'sono', 'ogni', 'tutti', 'tutto', 'senza', 'dopo', 'prima', 'durante', 'mentre',
  'dolore', 'dolori', 'male', 'salute', 'benessere', 'esercizi', 'esercizio', 'consigli', 'consiglio', 'studio', 'trattamento',
  'trattamenti', 'terapia', 'terapie', 'fisioterapia', 'fisioterapista', 'riabilitazione', 'movimento', 'prevenzione', 'idee', 'temi',
  'tema', 'post', 'reel', 'video', 'pazienti', 'paziente', 'persone', 'vita', 'giorno', 'giorni', 'modo', 'cause', 'causa', 'sintomi',
  'with', 'your', 'that', 'this', 'from', 'pain', 'what', 'when', 'have',
  // Parole generiche dei titoli dei Trend e delle didascalie (prova dal vivo del
  // 01/12/2026): «Vertigini posizionali: capirle per gestirle meglio» si legava
  // a «Ernia lombare» e a «La posizione migliore per dormire» solo per
  // «gestire», «meglio» e «posizione».
  'capire', 'capirle', 'capirlo', 'capirla', 'capirli', 'gestire', 'gestirle', 'gestirlo', 'gestirla', 'gestirli', 'meglio', 'migliore',
  'migliori', 'migliorare', 'migliora', 'peggiorare', 'peggiora', 'peggiorano', 'fare', 'farli', 'farlo', 'farla', 'farle', 'farti',
  'fatto', 'fatti', 'importanza', 'importante', 'importanti', 'ruolo', 'aspettarsi', 'aspettare', 'aspettarti', 'necessita',
  'necessario', 'necessaria', 'segnali', 'segnale', 'segni', 'normale', 'normali', 'comune', 'comuni', 'errori', 'errore', 'falsi',
  'falso', 'miti', 'mito', 'credenze', 'verita', 'vero', 'vera', 'veri', 'vere', 'sfatiamo', 'sfatiamone', 'smontiamo', 'passi', 'passo',
  'primi', 'primo', 'prime', 'solo', 'sola', 'soli', 'soltanto', 'preoccuparsi', 'preoccuparti', 'ignorare', 'evitare', 'evita',
  'evitarli', 'prevenire', 'prevenirla', 'prevenirlo', 'proteggere', 'proteggerti', 'proteggersi', 'sapere', 'conoscere', 'iniziare',
  'tornare', 'stare', 'sentire', 'senti', 'attenzione', 'informazioni', 'informazione', 'grazie', 'storia', 'storie', 'successo',
  'problema', 'problemi', 'aiuta', 'aiutare', 'aiutano', 'aiuto', 'basta', 'questi', 'queste', 'quella', 'quello', 'quelli', 'quelle',
  'essere', 'avere', 'hanno', 'fanno', 'sempre', 'ancora', 'molto', 'molti', 'molte', 'molta', 'poco', 'tanto', 'tanti', 'tante',
  'nostro', 'nostra', 'nostri', 'nostre', 'tuoi', 'tutte', 'tutta', 'loro', 'altro', 'altri', 'altre', 'altra', 'cose', 'assolutamente',
  'davvero', 'proprio', 'subito', 'oggi', 'puoi', 'devi', 'vuoi', 'scopri', 'ecco', 'quanto', 'quanti', 'quante', 'tipo', 'tipi',
  'parte', 'nuovo', 'nuova', 'nuovi', 'semplice', 'semplici', 'facile', 'facili', 'utile', 'utili', 'delicato', 'delicata',
  'delicati', 'delicate', 'guida', 'trucchi', 'trucco', 'segreto', 'segreti', 'connessione', 'collegamento', 'legame', 'differenza',
  'differenze', 'dell', 'nell', 'sull', 'dall', 'dalla', 'dalle', 'dagli', 'dallo', 'negli', 'sugli', 'agli', 'allo', 'stesso',
  'stessa', 'cosi', 'quindi', 'pero', 'invece', 'oppure', 'circa', 'oltre', 'verso', 'contro', 'sotto', 'sopra', 'dentro', 'fuori',
  'insieme', 'deve', 'devono', 'possono', 'vuole', 'serve', 'servono', 'corpo', 'manda', 'parla', 'dice', 'succede', 'indica',
  'momento', 'tempo', 'volta', 'volte', 'anni', 'anno', 'mesi', 'mese', 'settimana', 'minuti', 'punto', 'punti', 'motivo', 'motivi',
  'fine', 'inizio', 'caso', 'casi', 'esempio', 'bene', 'buono', 'buona', 'grande', 'persona', 'posizione', 'posizioni', 'casa',
  'seduta', 'sedute', 'natale', 'natalizio', 'natalizia', 'natalizie', 'natalizi', 'feste', 'festivo', 'festive', 'vacanze', 'vacanza',
  'inverno', 'invernale', 'invernali', 'estate', 'estivo', 'estiva', 'estive', 'estivi', 'autunno', 'primavera', 'link', 'commenta',
  'scrivi', 'salva', 'condividi', 'segui', 'seguimi', 'https', 'here', 'about', 'more', 'just', 'like', 'some', 'will', 'they', 'them',
  'their', 'into', 'also', 'only', 'very', 'much', 'most', 'best', 'better', 'good', 'make', 'help', 'know', 'need', 'want', 'tips',
  'follow', 'comment', 'share', 'save',
]);

/** Radici di 5 lettere delle parole che contano (vertigine/vertigini → «verti»). */
function radici(s: unknown): string[] {
  return [...new Set(
    String(s ?? '')
      .normalize('NFD').replace(/\p{M}/gu, '')
      .toLocaleLowerCase('it')
      .split(/[^a-zA-ZÀ-ÖØ-öø-ɏ]+/u)
      .filter((w) => w.length >= 4 && !VUOTE.has(w))
      .map((w) => w.slice(0, 5)),
  )];
}

/**
 * Vero se il tema chiesto non ha nessuna parola in comune con servizi,
 * categorie, temi e descrizione del Kit («pavimento pelvico» per un Kit su
 * cervicale e vertigini). Un tema generico («fisioterapia») non è fuori.
 */
export function temaFuoriDaiServizi(tema: string, b: KitPerIdee | null | undefined): boolean {
  const T = radici(tema);
  if (T.length === 0 || !b) return false;
  const K = new Set(radici([lista(b.servizi).join(' '), lista(b.categorie).join(' '), lista(b.temi_chiave).join(' '), b.descrizione, b.target_pazienti].join(' ')));
  if (K.size === 0) return false;
  return !T.some((r) => K.has(r));
}

/**
 * Rev8 (note revisione v6): «Tema di un'altra professione» anche nei Trend,
 * come in Post, Reel e Storie, confrontato coi servizi del Kit (uno studio che
 * offre la nutrizione tratta la nutrizione). Null se il tema è del proprio campo.
 */
export function avvisoAltraProfessioneTema(tema: string, b: KitPerIdee | null | undefined, mestiere = '', chi?: ChiPubblica | null): string | null {
  const t = String(tema || '').trim();
  if (!t || !b) return null;
  const campo = campoDiAltraProfessione(t, `${mestiere}\n${testoDelKit(b)}`, lista(b.servizi), chi);
  return campo ? `«${t}» tocca ${campo}, che è il lavoro di un'altra professione sanitaria: le idee restano sul tuo campo e rimandano al professionista giusto.` : null;
}

/** La riga di avviso sopra i risultati, o null se il tema va bene. */
export function avvisoTema(tema: string, b: KitPerIdee | null | undefined, mestiere = '', chi?: ChiPubblica | null): string | null {
  const t = String(tema || '').trim();
  if (!t) return null;
  if (temaFuoriMestiere(t, `${mestiere}\n${testoDelKit(b)}`, chi, lista(b?.servizi))) {
    return `«${t}» non c'entra con il tuo lavoro: qui sotto trovi temi presi dal tuo Brand Kit.`;
  }
  const altrui = avvisoAltraProfessioneTema(t, b, mestiere, chi);
  if (altrui) return altrui;
  if (temaFuoriDaiServizi(t, b)) {
    return `«${t}» non è fra i servizi del tuo Brand Kit: le idee sono in tema, ma pubblicale solo se lo tratti davvero (oppure aggiungilo al Kit).`;
  }
  return parolaDaNonDireNelTema(t, b);
}

/** Se il tema contiene una parola che il Kit dice di non usare, l'avviso; altrimenti null. */
function parolaDaNonDireNelTema(t: string, b: KitPerIdee | null | undefined): string | null {
  const trovata = coseDelBrandTrovate(t, (b as { parole_da_evitare?: unknown } | null | undefined)?.parole_da_evitare)[0];
  return trovata ? `«${trovata.parole}»: nel tuo Brand Kit hai scritto di non dire «${trovata.voce}». Le idee che la usano le trovi fra quelle tolte.` : null;
}

/** Quante idee parlano del tema chiesto (almeno una parola in comune). */
export function ideeSulTema(tema: string, testi: string[]): number {
  const T = radici(tema);
  if (T.length === 0) return testi.length;
  return testi.filter((x) => {
    const R = new Set(radici(x));
    return T.some((r) => R.has(r));
  }).length;
}

/**
 * L'avviso sopra i risultati, coerente con quello che la lista mostra (note
 * revisione v5, 02/12/2026: per «pavimento pelvico» l'avviso diceva «le idee
 * sono in tema» e la lista parlava dei servizi del Kit). Si calcola dopo la
 * ricerca, sulle idee arrivate.
 */
export function avvisoDopoRisultati(tema: string, b: KitPerIdee | null | undefined, mestiere: string, idee: string[], chi?: ChiPubblica | null): string | null {
  const t = String(tema || '').trim();
  if (!t) return null;
  if (temaFuoriMestiere(t, `${mestiere}\n${testoDelKit(b)}`, chi, lista(b?.servizi))) {
    return `«${t}» non c'entra con il tuo lavoro: qui sotto trovi temi presi dal tuo Brand Kit.`;
  }
  const altrui = avvisoAltraProfessioneTema(t, b, mestiere, chi);
  if (altrui) return altrui;
  if (temaFuoriDaiServizi(t, b) && idee.length > 0) {
    const sul = ideeSulTema(t, idee);
    if (sul === 0) return `«${t}» non è fra i servizi del tuo Brand Kit: le idee qui sotto sono prese dal tuo Brand Kit, non da «${t}».`;
    if (sul * 2 < idee.length) {
      return `«${t}» non è fra i servizi del tuo Brand Kit: ${sul} ${sul === 1 ? 'idea parla' : 'idee parlano'} di «${t}» (pubblicale solo se lo tratti davvero), le altre vengono dal tuo Brand Kit.`;
    }
    return `«${t}» non è fra i servizi del tuo Brand Kit: le idee qui sotto parlano di «${t}», pubblicale solo se lo tratti davvero (oppure aggiungilo al Kit).`;
  }
  return avvisoTema(t, b, mestiere, chi);
}

/**
 * «Ne ho tolto 1», «Ne ho tolti 3» (note revisione v5: «Ne ho tolti 1»).
 * genere 'f' per le idee: «Ne ho tolta 1», «Ne ho tolte 3».
 */
export function fraseTolte(n: number, genere: 'm' | 'f' = 'm'): string {
  const una = n === 1;
  const finale = genere === 'f' ? (una ? 'a' : 'e') : (una ? 'o' : 'i');
  return `Ne ho tolt${finale} ${n}`;
}

// ── Idee che un sanitario non può pubblicare ──

const PROMESSE_IN_PIU = /\bsollievo\s+(?:rapido|veloce|immediato|garantito|duraturo)\b|\brisultat[oi]\s+(?:rapid[oi]|velo(?:ce|ci)|garantit[oi]|immediat[oi]|sicur[oi])\b|\brapido\s+ed\s+efficace\b/iu;
const TESTIMONIANZE = /\bstori[ae]\s+di\s+successo\b|\bcas[oi]\s+di\s+successo\b|\btestimonianz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bho\s+ritrovat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bgrazie\s+a(?:lla|l|i|gli|lle|llo)?\s+(?:fisioterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|osteopat[a-zA-ZÀ-ÖØ-öø-ɏ]*|trattament[a-zA-ZÀ-ÖØ-öø-ɏ]*|sedut[a-zA-ZÀ-ÖØ-öø-ɏ]*|nostr[a-zA-ZÀ-ÖØ-öø-ɏ]*|percors[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\bprima\s+e\s+dopo\b|\bbefore\s*(?:and|&)\s*after\b|\bviaggio\s+di\s+un\s+paziente\b|\bdalla\s+difficolt[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+al\s+recupero\b|\brecensioni?\s+(?:dei|di)\s+pazienti\b|\bpazient[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+soddisfatt[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcas[oi]\s+(?:studio|clinic[oi]|real[ei])\b|\bcase\s+stud(?:y|ies)\b/iu;
const REGALI = /\bvoucher\b|\bbuon[oi]\s+regalo\b|\bgift\s*card\b|\bcard\s+regalo\b|\bregala[a-zA-ZÀ-ÖØ-öø-ɏ]*\b|\bidea\s+regalo\b|\bpacchett[a-zA-ZÀ-ÖØ-öø-ɏ]*\b/iu;
const MARCHI = /\bcollaborazion[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+con\s+(?:marchi|brand|aziende|negozi|produttori)\b|\bsponsorizzazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpartnership\s+con\b|\bcodice\s+sconto\b|\baffiliazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmarch[io]\s+di\s+(?:cuscini|materassi|integratori|plantari|scarpe)\b|\bprodott[oi]\s+consigliat[oi]\b/iu;
const METODO = /\bmetodo\s+(?:proprietario|esclusivo|brevettato|unico\s+al\s+mondo|miracoloso)\b/iu;

/** Regola per i prompt di Trend e Competitor (si aggiunge a REGOLA_CLAIM e REGOLA_SEMAFORO). */
export const REGOLA_IDEE = `=== IDEE CHE UN SANITARIO PUÒ PUBBLICARE ===
- Niente storie di successo, testimonianze, casi di pazienti o «prima e dopo»: racconta cosa succede in visita, per chi è, cosa si può fare.
- Niente voucher, buoni regalo, pacchetti o idee regalo; niente collaborazioni con marchi, prodotti consigliati o codici sconto.
- Niente «metodo esclusivo» o «proprietario», niente «sollievo rapido», «risultati veloci» o «rapido ed efficace».`;

// Revisione v7 (08/12/2026): «Un carosello curato dal nutrizionista dello
// studio» va bene solo se la nutrizione è nel Kit. Il professionista come
// autore o come parte dello studio; il campo per chiedere al semaforo se lo
// studio ce l'ha (campoDiAltraProfessione, coi servizi del Kit).
const PROFESSIONISTI_DELLO_STUDIO: Array<[RegExp, string]> = [
  [/\b(?:curat|seguit|scritt|condott|fatt|presentat|spiegat|guidat|tenut)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:da(?:l|lla|llo)?|insieme\s+a(?:l|lla|llo)?|con\s+(?:il|la|lo))\s+(?:nostr[oa]\s+)?(?:biolog[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+)?(?:nutrizionist|dietist|dietolog)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\b(?:nutrizionist|dietist|dietolog)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:dello|del\s+nostro|della\s+nostra|del|nel\s+nostro)\s+(?:studio|centro|team|équipe|equipe)\b|\b(?:il|la|i|le)\s+nostr[oaie]\s+(?:nutrizionist|dietist|dietolog)[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu, 'dieta'],
  [/\b(?:curat|seguit|scritt|condott|fatt|presentat|spiegat|guidat|tenut)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:da(?:l|lla|llo)?|insieme\s+a(?:l|lla|llo)?|con\s+(?:il|la|lo))\s+(?:nostr[oa]\s+)?(?:psicolog|psicoterapeut)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\b(?:psicolog|psicoterapeut)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:dello|del\s+nostro|della\s+nostra|del|nel\s+nostro)\s+(?:studio|centro|team|équipe|equipe)\b|\b(?:il|la|i|le)\s+nostr[oaie]\s+(?:psicolog|psicoterapeut)[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu, 'psicologo'],
];

/**
 * L'idea mette nello studio un professionista che nel Kit non c'è («curato
 * dal nutrizionista dello studio» senza la nutrizione fra i servizi): il
 * campo, o null. `kit` è il testo del Kit col mestiere; `servizi` la lista.
 */
export function professionistaInventato(testo: string, kit: string, servizi?: unknown, chi?: ChiPubblica | null): string | null {
  const t = String(testo || '');
  for (const [re, campo] of PROFESSIONISTI_DELLO_STUDIO) {
    if (!re.test(t)) continue;
    const manca = campoDiAltraProfessione(campo, String(kit || ''), servizi, chi);
    if (manca) return manca;
  }
  return null;
}

/**
 * Il motivo per cui un'idea non si propone a un professionista sanitario,
 * o null se va bene. Per chi non è sanitario non si scarta niente.
 * `kit` e `servizi` (revisione v7): senza, il controllo sul professionista
 * dello studio non si fa.
 */
export function ideaDaScartare(testo: string, opz: { sanitario: boolean; coseDaNonDire?: unknown; kit?: string; servizi?: unknown; chi?: ChiPubblica | null }): string | null {
  const t = String(testo || '');
  // Note revisione v5: «Il ruolo della postura della testa in avanti» con
  // «postura» fra le cose che il brand non dice (anche «posturali», #postura).
  const parola = coseDelBrandTrovate(t, opz.coseDaNonDire)[0];
  if (parola) return `usa «${parola.parole}», che nel tuo Brand Kit hai scritto di non dire`;
  if (!opz.sanitario) return null;
  if (claimSanitari(t).length > 0 || PROMESSE_IN_PIU.test(t)) return 'promette un risultato';
  // Il titolo di un'idea non è la frase di un paziente: valgono solo le frasi fatte.
  if (TESTIMONIANZE.test(t) || esitiInRecensione(t, { soloFrasiFatte: true }).length > 0) return "racconta l'esito di un paziente";
  if (REGALI.test(t) || promozioniSanitarie(t).length > 0) return 'è una promozione';
  if (MARCHI.test(t)) return 'promuove prodotti o marchi';
  if (METODO.test(t)) return 'presenta un metodo «esclusivo»';
  if (consigliAssoluti(t).length > 0) return 'dà un consiglio assoluto su farmaci o presidi';
  if (opz.kit !== undefined) {
    const campo = professionistaInventato(t, opz.kit, opz.servizi, opz.chi);
    const dove = opz.chi?.luogo === 'centro' ? 'nel centro' : opz.chi?.luogo === 'palestra' ? 'in palestra' : 'nello studio';
    if (campo) return `mette ${dove} un professionista di ${campo.replace(/\s*\(.*\)$/u, '')} che nel tuo Brand Kit non c'è`;
  }
  return null;
}

/** Divide una lista di idee fra quelle che restano e quelle tolte, col motivo. */
export function filtraIdee<T>(voci: T[], testoDi: (v: T) => string, opz: { sanitario: boolean; coseDaNonDire?: unknown; kit?: string; servizi?: unknown; chi?: ChiPubblica | null }): { tenute: T[]; tolte: Array<{ voce: T; motivo: string }> } {
  const tenute: T[] = [];
  const tolte: Array<{ voce: T; motivo: string }> = [];
  for (const v of Array.isArray(voci) ? voci : []) {
    const motivo = ideaDaScartare(testoDi(v), opz);
    if (motivo) tolte.push({ voce: v, motivo });
    else tenute.push(v);
  }
  return { tenute, tolte };
}

// ── Video della libreria che dimostrano un tema ──

export type VideoPerEsempio = {
  id: string;
  handle: string;
  piattaforma: string;
  url: string;
  views: number | null;
  outlier: number | null;
  durata_s?: number | null;
  didascalia?: string | null;
  trascrizione?: string | null;
  analisi?: AnalisiVideo | null;
};

export type EsempioTema = {
  id: string;
  handle: string;
  piattaforma: string;
  url: string;
  views: number | null;
  outlier: number | null;
  argomento: string;
};

/** Dove un video dice di cosa parla: analisi, inizio della didascalia e hashtag. */
function testaDelVideo(v: VideoPerEsempio): string {
  const didascalia = String(v.didascalia || '');
  const hashtag = didascalia.match(/#[a-zA-ZÀ-ÖØ-öø-ɏ\p{N}_]+/gu) || [];
  return [v.analisi?.topic, v.analisi?.seed, didascalia.slice(0, 150), hashtag.join(' ')].join(' ');
}

/**
 * La parte del corpo di cui parla per prima un testo (la più vicina
 * all'inizio), o null. Revisione v7 (08/12/2026): sotto «compensazioni
 * posturali», cercando «mal di schiena e cervicale», c'erano due video sulla
 * caviglia che nominavano anche la schiena.
 */
export function zonaPrincipale(testo: unknown): string | null {
  const t = String(testo ?? '');
  let meglio: { nome: string; i: number } | null = null;
  for (const [nome, re] of DISTRETTI) {
    const m = re.exec(t);
    if (m && (!meglio || m.index < meglio.i)) meglio = { nome, i: m.index };
  }
  return meglio ? meglio.nome : null;
}

/**
 * Vero se il video parla per primo di una parte del corpo che né il tema né
 * la nicchia nominano. Se tema e nicchia non nominano parti del corpo
 * («Vertigini posizionali»), non si toglie niente.
 */
function fuoriZona(testaVideo: string, tema: string, nicchia: string): boolean {
  const zone = distrettiIn(`${tema}\n${nicchia}`);
  if (zone.size === 0) return false;
  const z = zonaPrincipale(testaVideo);
  return !!z && !zone.has(z);
}

/**
 * Uno o due video della libreria Video virali che parlano dello stesso tema,
 * i più sopra la media del loro canale per primi. Vuoto se nessuno ne parla.
 * Prova dal vivo del 01/12/2026, su 300 video di fisioterapia: un video vale
 * solo se dice una parola del tema in testa (analisi, inizio della didascalia,
 * hashtag), perché una parola detta per caso in fondo a una storia lunga non
 * basta; la prima parola del tema pesa di più, perché di solito è l'argomento
 * («Vertigini posizionali»). Lo stesso video su Instagram e TikTok vale uno.
 */
export function esempiPerTema(tema: string, video: VideoPerEsempio[], massimo = 2, nicchia = ''): EsempioTema[] {
  const T = radici(tema);
  if (T.length === 0) return [];
  // Revisione v6 (03/12/2026): sotto le idee sul pavimento pelvico c'erano
  // video su capelli, ernie e cervicale, legati per una parola del titolo.
  // Con la nicchia cercata, un video vale solo se ne dice almeno una parola
  // in testa; se la libreria non ha il tema, la riga non si mostra.
  const N = radici(nicchia);
  const trovati = (Array.isArray(video) ? video : [])
    .map((v) => {
      const testa = new Set(radici(testaDelVideo(v)));
      if (N.length > 0 && !N.some((r) => testa.has(r))) return { v, punti: 0, inTesta: false };
      if (fuoriZona(testaDelVideo(v), tema, nicchia)) return { v, punti: 0, inTesta: false };
      const resto = new Set(radici([v.didascalia, String(v.trascrizione || '').slice(0, 600)].join(' ')));
      let punti = 0;
      let inTesta = false;
      T.forEach((r, i) => {
        const peso = 1 / (1 + 0.5 * i);
        if (testa.has(r)) {
          punti += peso;
          inTesta = true;
        } else if (resto.has(r)) {
          punti += peso / 4;
        }
      });
      return { v, punti, inTesta };
    })
    .filter((x) => x.inTesta)
    .sort((a, b) => b.punti - a.punti || (b.v.outlier ?? 0) - (a.v.outlier ?? 0) || (b.v.views ?? 0) - (a.v.views ?? 0));
  return senzaDoppioni(trovati.map((x) => x.v))
    .slice(0, massimo)
    .map((v) => ({
      id: v.id,
      handle: v.handle,
      piattaforma: v.piattaforma,
      url: v.url,
      views: v.views,
      outlier: v.outlier,
      argomento: argomentoVideo(v, 80),
    }));
}

/**
 * Gli esempi già trovati che parlano davvero della nicchia cercata (stessa
 * regola di esempiPerTema, sull'argomento del video). Serve per le ricerche
 * già salvate e finché la funzione dei Trend non è aggiornata.
 */
export function esempiInTema<E extends { argomento?: string | null }>(esempi: E[] | null | undefined, nicchia: string, tema = ''): E[] {
  const N = radici(nicchia);
  const lista = Array.isArray(esempi) ? esempi : [];
  // Revisione v7: anche la parte del corpo (col tema dell'idea, se c'è).
  const inZona = lista.filter((e) => !fuoriZona(String(e?.argomento || ''), tema, nicchia));
  if (N.length === 0) return inZona;
  return inZona.filter((e) => {
    const A = new Set(radici(e?.argomento));
    return N.some((r) => A.has(r));
  });
}

// ── Ultima ricerca dei Trend, salvata in database per brand (revisione v6) ──
//
// Note v6: rientrando nei Trend il ripiego dal database funzionava solo con
// un brand, e dal database non tornavano né l'avviso né i temi tolti. Le
// righe di trending_topics non hanno il brand e la tabella non ha una
// colonna JSON (né il permesso di modificarle): senza migrazioni si salva
// una riga di riepilogo dell'ultima ricerca per brand, con il marcatore in
// `topic`, il brand in `source` e tutta la ricerca (nicchia, piattaforma,
// avviso, temi tolti e temi) in JSON dentro `suggested_content`. Le liste
// dei temi la saltano (eRigaUltimaRicerca).

export const RIGA_ULTIMA_RICERCA = '__ultima_ricerca__';

export type UltimaRicercaSalvata<T = unknown> = {
  brand_id: string;
  niche: string;
  platform: string;
  avviso: string | null;
  quando: string;
  tolte: Array<{ topic: string; motivo: string }>;
  trends: T[];
  /**
   * Il sito principale del brand quando la ricerca è stata fatta (revisione
   * v6): se il sito cambia, la ricerca è dello studio di prima e non si riprende.
   */
  sito?: string;
};

/** Vero se la riga è il riepilogo dell'ultima ricerca, non un tema. */
export function eRigaUltimaRicerca(r: { topic?: unknown } | null | undefined): boolean {
  return !!r && r.topic === RIGA_ULTIMA_RICERCA;
}

/** La riga di trending_topics che salva l'ultima ricerca di un brand. */
export function rigaUltimaRicerca<T>(userId: string, u: UltimaRicercaSalvata<T>): Record<string, unknown> {
  const quando = Number.isFinite(Date.parse(u.quando)) ? u.quando : new Date().toISOString();
  return {
    user_id: userId,
    topic: RIGA_ULTIMA_RICERCA,
    category: u.niche || '—',
    trend_score: -1,
    source: u.brand_id,
    suggested_content: JSON.stringify({ v: 1, ...u, quando }),
    // Non scade con i temi (7 giorni): resta finché non arriva una ricerca nuova.
    expires_at: new Date(Date.parse(quando) + 365 * 86_400_000).toISOString(),
  };
}

/** L'ultima ricerca salvata per quel brand, dalle righe di trending_topics (la più recente). */
export function leggiUltimaRicerca<T = unknown>(
  righe: Array<{ topic?: unknown; source?: unknown; suggested_content?: unknown; created_at?: unknown }> | null | undefined,
  brandId: string | null | undefined,
): UltimaRicercaSalvata<T> | null {
  if (!brandId) return null;
  const candidate = (righe || [])
    .filter((r) => eRigaUltimaRicerca(r) && r.source === brandId)
    .sort((a, b) => (Date.parse(String(b.created_at || '')) || 0) - (Date.parse(String(a.created_at || '')) || 0));
  for (const r of candidate) {
    try {
      const u = JSON.parse(String(r.suggested_content || '')) as Partial<UltimaRicercaSalvata<T>>;
      if (!u || typeof u.niche !== 'string' || !Array.isArray(u.trends)) continue;
      return {
        brand_id: brandId,
        niche: u.niche,
        platform: typeof u.platform === 'string' && u.platform ? u.platform : 'instagram',
        avviso: typeof u.avviso === 'string' && u.avviso ? u.avviso : null,
        quando: typeof u.quando === 'string' ? u.quando : String(r.created_at || ''),
        tolte: (Array.isArray(u.tolte) ? u.tolte : [])
          .map((t) => ({ topic: String(t?.topic ?? ''), motivo: String(t?.motivo ?? '') }))
          .filter((t) => t.topic),
        trends: u.trends,
        ...(typeof u.sito === 'string' ? { sito: u.sito } : {}),
      };
    } catch { /* riga rovinata: si prova la precedente */ }
  }
  return null;
}
