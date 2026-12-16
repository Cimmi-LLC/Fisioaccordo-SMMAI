// Post e caroselli: regole pure decise in codice, non lasciate al modello.
//
// Note revisione v4 del reparto social (27/11/2026), sezione «Post e
// caroselli»: avviso di servizio trasformato in vendita, «Commenta SPALLA» su
// un carosello sul collo, due inviti nella slide finale, persona «Io» con le
// CTA al plurale, foto della gamba su un carosello sul collo, tempi
// dichiarati «~10s a post» quando il testo di 4 post ne chiede 60-127.
//
// File PURO, specchiato byte per byte in
// supabase/functions/_shared/brand/postCaroselli.ts (vedi mirrorSync.test).

import { claimSanitari } from './metodoCopy.ts';
import { distrettiIn } from './fotoStorie.ts';
import {
  alSingolare, applicaVoce, calendarioPerPrompt, farmaciDaRimandare, farmaciSenzaMedico, formuleDaVenditore, giorniSbagliati, promozioniSanitarie, toccaFarmaci,
  FRASE_MEDICO_CON_SOGGETTO, FRASE_MEDICO_FARMACI, haRimandoMedico, type ContenutoPrecedente, type RigaSemaforo, type Voce,
} from './semaforo.ts';

function senzaAccenti(s: string): string {
  return String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it');
}

function paroleDi(s: string): string[] {
  return senzaAccenti(s).split(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u).filter(Boolean);
}

// ── Avviso di servizio ──────────────────────────────────────────────

const AVVISO = /\b(?:(?:studio|ambulatorio|centro|siamo|saremo|sarà|resta|restiamo|rimane|rimaniamo|rimarrà|rimarremo)\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,2}chius[oi]|chiusura\s+(?:dello|del|per|natalizia|estiva|invernale|straordinaria)|ferie|festivit[a-zA-ZÀ-ÖØ-öø-ɏ]*|vacanz[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:dello|di)\s+studio|riapr[a-zA-ZÀ-ÖØ-öø-ɏ]*|riapertura|nuov[oi]\s+orari?|orari\s+(?:di|delle|del|per)|cambi[oa]\s+(?:di\s+)?orari|ci\s+trasferiamo|mi\s+trasferisco|trasferiment[a-zA-ZÀ-ÖØ-öø-ɏ]*|nuova\s+sede|cambio\s+(?:di\s+)?sede|trasloc[a-zA-ZÀ-ÖØ-öø-ɏ]*|avviso|comunicazione\s+(?:importante|ai\s+pazienti)|come\s+prenotare|prenotazioni\s+(?:per|di|da)|agenda\s+(?:di|per)\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)|siamo\s+aperti|resta(?:no)?\s+apert)/iu;
const DATE = /\b(?:dal|al|fino\s+al)\s+\d{1,2}\b|\b\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b/iu;

/**
 * Il tema chiesto è un avviso di servizio (chiusura, ferie, orari, sede,
 * come prenotare), non un contenuto da far girare: «Lo studio resta chiuso
 * dal 24 dicembre al 6 gennaio: come prenotare per gennaio».
 */
export function eAvvisoDiServizio(tema: string): boolean {
  const t = String(tema || '');
  if (AVVISO.test(t)) return true;
  // Due date in una richiesta breve («dal 10 al 20 agosto»): quasi sempre un avviso.
  return DATE.test(t) && /\b(?:studio|ambulatorio|centro|prenot[a-zA-ZÀ-ÖØ-öø-ɏ]*|apert[a-zA-ZÀ-ÖØ-öø-ɏ]*)\b/iu.test(t);
}

/**
 * Blocco per il prompt quando il tema è un avviso di servizio. Con `oggi` si
 * aggiunge il calendario: il giorno della settimana si prende da lì o non si
 * scrive (revisione v5, 02/12/2026: «martedì 7 gennaio», che nel 2027 è
 * giovedì, e una data di riapertura che nessuno aveva dato).
 */
export function regolaAvvisoServizio(oggi?: Date): string {
  return `=== QUESTO È UN AVVISO DI SERVIZIO, NON UN POST DI CONTENUTO ===
Chi pubblica deve informare i suoi pazienti. Scrivi solo:
1. cosa succede, con le date ESATTE come sono scritte nella richiesta (giorni e mesi uguali, l'anno solo se è quello giusto);
2. cosa cambia per chi legge (visite, sedute, prenotazioni);
3. come contattare lo studio o prenotare, con le azioni approvate dal brand e i fatti dello studio.
- Le date vanno SULL'IMMAGINE: nella copertina il titolo dice l'avviso e il sottotitolo le date («Dal 24 dicembre al 6 gennaio»). Non lasciarle solo nella caption.
- Nessuna data che la richiesta non dà: niente data di riapertura, di ritorno o di ripresa se la richiesta non la scrive.
- Il giorno della settimana (lunedì, martedì…) scrivilo solo se lo prendi dal calendario qui sotto; nel dubbio non scriverlo.
- Un fatto dello studio vale solo per la cosa a cui si riferisce: la durata della prima visita non è la durata di ogni appuntamento, l'orario del sabato non è quello di tutti i giorni.
- Rispondi a tutte le domande della richiesta (es. «come prenotare»).
- Niente contrarian take, niente consigli di salute, niente vendita.
- Niente urgenza o scarsità che il brand non ha scritto («non farti trovare impreparato», «posti limitati», «agenda già piena», «affrettati»).
- Niente fatti sull'agenda (posti liberi, liste d'attesa, giorni già pieni) che non stanno nei fatti dello studio.
- Tono sereno e cortese, frasi brevi. Nel brief scrivi "formato": "avviso".${oggi ? `
Calendario (giorno della settimana giusto): ${calendarioPerPrompt(oggi, 75)}` : ''}`;
}

// ── Parola chiave della CTA ─────────────────────────────────────────

/** Parti del corpo e temi frequenti, con le varianti che portano alla stessa parola. */
const TEMI: Array<[RegExp, string]> = [
  [/^(?:collo|colli|cervical[a-zA-ZÀ-ÖØ-öø-ɏ]*|cervicalgi[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'COLLO'],
  [/^(?:vertigin[a-zA-ZÀ-ÖØ-öø-ɏ]*|capogir[a-zA-ZÀ-ÖØ-öø-ɏ]*|sbandament[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'VERTIGINI'],
  [/^(?:schiena|lombar[a-zA-ZÀ-ÖØ-öø-ɏ]*|lombalgi[a-zA-ZÀ-ÖØ-öø-ɏ]*|dorsal[a-zA-ZÀ-ÖØ-öø-ɏ]*|dorso)$/u, 'SCHIENA'],
  [/^(?:sciatic[a-zA-ZÀ-ÖØ-öø-ɏ]*|sciatalgi[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'SCIATICA'],
  [/^(?:spall[a-zA-ZÀ-ÖØ-öø-ɏ]*|cuffia)$/u, 'SPALLA'],
  [/^(?:ginocch[a-zA-ZÀ-ÖØ-öø-ɏ]*|menisc[a-zA-ZÀ-ÖØ-öø-ɏ]*|rotule[a-zA-ZÀ-ÖØ-öø-ɏ]*|crociat[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'GINOCCHIO'],
  [/^(?:anca|bacino|coxartros[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'ANCA'],
  [/^(?:cavigli[a-zA-ZÀ-ÖØ-öø-ɏ]*|distorsion[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'CAVIGLIA'],
  [/^(?:piede|piedi|plantar[a-zA-ZÀ-ÖØ-öø-ɏ]*|tallon[a-zA-ZÀ-ÖØ-öø-ɏ]*|alluce)$/u, 'PIEDE'],
  [/^(?:polso|polsi|tunnel)$/u, 'POLSO'],
  [/^(?:gomit[a-zA-ZÀ-ÖØ-öø-ɏ]*|epicondil[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'GOMITO'],
  [/^(?:mano|mani|dita)$/u, 'MANO'],
  [/^(?:testa|emicrani[a-zA-ZÀ-ÖØ-öø-ɏ]*|cefale[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'TESTA'],
  [/^(?:mandibol[a-zA-ZÀ-ÖØ-öø-ɏ]*|bruxism[a-zA-ZÀ-ÖØ-öø-ɏ]*|atm)$/u, 'MANDIBOLA'],
  [/^(?:tendin[a-zA-ZÀ-ÖØ-öø-ɏ]*|tendinit[a-zA-ZÀ-ÖØ-öø-ɏ]*|tendinopat[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'TENDINE'],
  [/^(?:postur[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'POSTURA'],
  [/^(?:gravidanz[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'GRAVIDANZA'],
  [/^(?:pavimento)$/u, 'PAVIMENTO'],
  [/^(?:dieta|alimentazion[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'DIETA'],
  [/^(?:sonno|insonni[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'SONNO'],
  [/^(?:intestin[a-zA-ZÀ-ÖØ-öø-ɏ]*|gonfiore|digestion[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'INTESTINO'],
];

const PAROLE_VUOTE = new Set([
  'perche', 'quanti', 'quante', 'quanto', 'quando', 'quale', 'quali', 'come', 'cosa', 'dove', 'sempre', 'anche',
  'ancora', 'molto', 'tutti', 'tutte', 'tutto', 'questo', 'questa', 'questi', 'queste', 'prima', 'dopo', 'senza',
  'della', 'delle', 'degli', 'nella', 'nelle', 'nostro', 'nostra', 'essere', 'fare', 'sono', 'hanno', 'puoi',
  'devi', 'ogni', 'oppure', 'pero', 'percio', 'serve', 'servono', 'vero', 'falso', 'errore', 'errori', 'cose',
  'motivi', 'segnali', 'modo', 'modi', 'davvero', 'proprio', 'solo', 'dolore', 'dolori', 'male', 'hook',
  'studio', 'pazienti', 'paziente', 'persone', 'giorni', 'giorno', 'tempo', 'volte', 'mesi', 'anni', 'stai',
  'fai', 'fanno', 'tuoi', 'tue', 'tuo', 'tua', 'loro', 'quella', 'quello', 'quelli', 'altri', 'altre', 'altro',
  'mentre', 'invece', 'quindi', 'allora', 'mal', 'peggiore', 'migliore', 'meglio', 'peggio', 'bisogna',
]);

// Revisione 15: i temi delle altre professioni. Si guardano DOPO quelli sopra,
// così «Stress e cervicale» resta COLLO; servono dove prima vinceva la parola
// più lunga («Paura del parto al terzo trimestre» dava TRIMESTRE). Valgono solo
// per chi non è fisioterapista (`altriTemi`): per lui la parola resta quella di
// sempre («Lo stress da lavoro e i muscoli tesi» dà MUSCOLI, non STRESS).
const TEMI_ALTRI: Array<[RegExp, string]> = [
  [/^(?:dent[ei]|dental[a-zA-ZÀ-ÖØ-öø-ɏ]*|carie)$/u, 'DENTI'],
  [/^(?:gengiv[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'GENGIVE'],
  [/^(?:apparecchi[a-zA-ZÀ-ÖØ-öø-ɏ]*|ortodon[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'APPARECCHIO'],
  [/^(?:impiant[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'IMPIANTO'],
  [/^(?:ansi[ae]|ansios[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'ANSIA'],
  [/^(?:panico)$/u, 'PANICO'],
  [/^(?:stress)$/u, 'STRESS'],
  [/^(?:autostima)$/u, 'AUTOSTIMA'],
  [/^(?:umore)$/u, 'UMORE'],
  [/^(?:coppia)$/u, 'COPPIA'],
  [/^(?:parto|preparto|travagli[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'PARTO'],
  [/^(?:allattament[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'ALLATTAMENTO'],
  [/^(?:menopaus[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'MENOPAUSA'],
  [/^(?:linguaggio)$/u, 'LINGUAGGIO'],
  [/^(?:voce|disfoni[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'VOCE'],
  [/^(?:balbuz[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'BALBUZIE'],
  [/^(?:deglutizion[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'DEGLUTIZIONE'],
  [/^(?:unghi[ae])$/u, 'UNGHIA'],
  [/^(?:scarp[ae]|calzatur[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'SCARPE'],
  [/^(?:pelle|cutane[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'PELLE'],
  [/^(?:macchi[ae])$/u, 'MACCHIE'],
  [/^(?:rugh[ae])$/u, 'RUGHE'],
  [/^(?:acne)$/u, 'ACNE'],
  [/^(?:pression[a-zA-ZÀ-ÖØ-öø-ɏ]*|ipertension[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'PRESSIONE'],
  [/^(?:colesterol[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'COLESTEROLO'],
  [/^(?:cuore|cardiac[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'CUORE'],
  [/^(?:tiroid[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'TIROIDE'],
  [/^(?:glicemi[a-zA-ZÀ-ÖØ-öø-ɏ]*|diabet[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'GLICEMIA'],
  [/^(?:vista|occhi[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'VISTA'],
  [/^(?:udito|orecchi[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'UDITO'],
  [/^(?:allergi[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'ALLERGIA'],
  [/^(?:prevenzion[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'PREVENZIONE'],
  [/^(?:colazion[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'COLAZIONE'],
  [/^(?:spesa)$/u, 'SPESA'],
  [/^(?:fame)$/u, 'FAME'],
  [/^(?:metabolism[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'METABOLISMO'],
  [/^(?:peso|dimagr[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'PESO'],
  [/^(?:allenament[a-zA-ZÀ-ÖØ-öø-ɏ]*)$/u, 'ALLENAMENTO'],
  [/^(?:forza)$/u, 'FORZA'],
];

/** La parola del tema in maiuscolo per «Commenta PAROLA»: «collo e vertigini» → «COLLO». */
function temaDi(parola: string): string | null {
  for (const [re, tema] of TEMI) if (re.test(parola)) return tema;
  return null;
}
function temaAltroDi(parola: string): string | null {
  for (const [re, tema] of TEMI_ALTRI) if (re.test(parola)) return tema;
  return null;
}

/**
 * Parola chiave della CTA, ricavata dal tema chiesto e poi dal titolo: prima
 * una parte del corpo o un tema noto, altrimenti la parola piena più lunga.
 * Il primo testo comanda: il tema chiesto dallo studio vince sul titolo.
 */
export function parolaChiave(...testi: Array<string | null | undefined>): string {
  return parolaChiaveDi(false, ...testi);
}

/** Come parolaChiave; con `altriTemi` valgono anche i temi delle altre professioni. */
export function parolaChiaveDi(altriTemi: boolean, ...testi: Array<string | null | undefined>): string {
  for (const cerca of altriTemi ? [temaDi, temaAltroDi] : [temaDi]) {
    for (const t of testi) {
      for (const w of paroleDi(String(t || ''))) {
        const tema = cerca(w);
        if (tema) return tema;
      }
    }
  }
  for (const t of testi) {
    // Niente verbi all'infinito («scegliere»): la parola deve dire il tema.
    const piene = paroleDi(String(t || '')).filter((w) => w.length >= 5 && !PAROLE_VUOTE.has(w) && !/\d/.test(w) && !/(?:are|ere|ire)$/.test(w));
    if (piene.length > 0) {
      const lunga = piene.reduce((a, b) => (b.length >= a.length ? b : a));
      return lunga.slice(0, 14).toLocaleUpperCase('it');
    }
  }
  return 'INFO';
}

// Parole che non diventano mai la parola della CTA. Prova dal vivo del
// 01/12/2026: il tema «Offerta Black Friday: prima visita gratis e -30% sul
// pacchetto da 10 sedute» dava un post informativo giusto ma chiuso con
// «Commenta PACCHETTO», che il semaforo poi segnava come promozione.
// Fuori anche giorni, mesi e parole della scadenza: senza «pacchetto» la
// parola più lunga di quel tema era «domenica».
const PAROLE_PROMOZIONE = /^(?:offert[a-zA-ZÀ-ÖØ-öø-ɏ]*|scont[a-zA-ZÀ-ÖØ-öø-ɏ]*|gratis|gratuit[a-zA-ZÀ-ÖØ-öø-ɏ]*|omaggi[a-zA-ZÀ-ÖØ-öø-ɏ]*|regal[a-zA-ZÀ-ÖØ-öø-ɏ]*|promo[a-zA-ZÀ-ÖØ-öø-ɏ]*|pacchett[a-zA-ZÀ-ÖØ-öø-ɏ]*|prezz[a-zA-ZÀ-ÖØ-öø-ɏ]*|black|friday|cyber|monday|saldi|coupon|codice|imperdibil[a-zA-ZÀ-ÖØ-öø-ɏ]*|scadenz[a-zA-ZÀ-ÖØ-öø-ɏ]*|esclusiv[a-zA-ZÀ-ÖØ-öø-ɏ]*|sedut[ae]|valid[oaie]|ultim[a-zA-ZÀ-ÖØ-öø-ɏ]*|posti|limitat[a-zA-ZÀ-ÖØ-öø-ɏ]*|stasera|domani|oggi|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)$/u;

/**
 * Come parolaChiave, senza le parole delle promozioni e quelle che il brand
 * ha fra le cose da non dire (con «postura» vietata, niente «Commenta
 * POSTURA»). Se resta solo una parola vietata, «INFO».
 */
export function parolaChiaveSicura(testi: Array<string | null | undefined>, vietate: unknown = [], altriTemi = false): string {
  const frasiVietate = (Array.isArray(vietate) ? vietate : [])
    .map((v) => paroleDi(String(v ?? '')).join(' '))
    .filter(Boolean);
  const pulisci = (t: string | null | undefined): string => {
    let s = ` ${paroleDi(String(t || '')).join(' ')} `;
    for (const f of frasiVietate) s = s.split(` ${f} `).join(' ');
    return s.split(' ').filter((w) => w && !PAROLE_PROMOZIONE.test(w)).join(' ');
  };
  const parola = parolaChiaveDi(altriTemi, ...testi.map(pulisci));
  return frasiVietate.includes(senzaAccenti(parola)) ? 'INFO' : parola;
}

/** La parola della CTA c'entra col tema? «SPALLA» su un carosello sul collo no. */
export function parolaSulTema(parola: string, ...testi: Array<string | null | undefined>): boolean {
  return parolaSulTemaDi(false, parola, ...testi);
}

/** Come parolaSulTema; con `altriTemi` valgono anche i temi delle altre professioni. */
export function parolaSulTemaDi(altriTemi: boolean, parola: string, ...testi: Array<string | null | undefined>): boolean {
  const p = senzaAccenti(parola);
  if (!p) return false;
  for (const t of testi) {
    for (const w of paroleDi(String(t || ''))) {
      if (w === p || temaDi(w) === p.toLocaleUpperCase('it') || (altriTemi && temaAltroDi(w) === p.toLocaleUpperCase('it')) || (p.length >= 5 && w.startsWith(p.slice(0, 5)))) return true;
    }
  }
  return false;
}

// ── Una sola CTA ────────────────────────────────────────────────────

const INVITO = /\b(?:chiama(?:ci|mi)?|telefona(?:ci|mi)?|prenota(?:ci|re)?|scrivi(?:ci|mi)?|contatta(?:ci|mi)?|commenta|vieni\s+a\s+trovar(?:ci|mi)|clicca|link\s+in\s+bio|mandaci|mandami|manda\s+un|seguici|seguimi|salva\s+(?:il|questo)\s+post|condividi)\b/iu;

function frasiDi(t: string): string[] {
  return (String(t || '').match(/[^.!?\n]+[.!?]*\n?/gu) || []);
}

/** Toglie dal testo le frasi con un invito all'azione (restano le altre, nell'ordine). */
export function senzaInviti(testo: string): string {
  return frasiDi(testo).filter((f) => !INVITO.test(f)).join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export type CtaDecisa = {
  /** Il testo del pulsante della slide finale («Commenta COLLO»). */
  bottone: string;
  /** La frase per la caption («Commenta COLLO e ti rispondiamo sul tuo caso.»). */
  frase: string;
};

/**
 * La CTA di un contenuto, decisa in codice e uguale con 1 o 4 post: la parola
 * chiave del tema; per un avviso di servizio, come contattare lo studio (la
 * prima azione del Kit).
 */
export function ctaDecisa(o: { parola: string; persona: 'io' | 'noi'; avviso: boolean; ctaKit: string[] }): CtaDecisa {
  if (o.avviso) {
    const kit = (o.ctaKit || []).map((c) => String(c || '').trim()).find((c) => c.length > 0 && c.length <= 60);
    const base = kit || (o.persona === 'io' ? 'Scrivimi in direct per prenotare' : 'Scrivici in direct per prenotare');
    const bottone = o.persona === 'io' ? alSingolare(base) : base;
    return { bottone, frase: /[.!?]$/.test(bottone) ? bottone : bottone + '.' };
  }
  const bottone = `Commenta ${o.parola}`;
  return { bottone, frase: `${bottone} e ${o.persona === 'io' ? 'ti rispondo' : 'ti rispondiamo'} sul tuo caso.` };
}

type SlideCopia = Record<string, unknown> & { tipo?: unknown; testo_cta?: unknown; bottone_cta?: unknown };
export type CopiaConCta = { slides?: SlideCopia[]; caption_instagram?: unknown; cta_finale?: unknown };

/**
 * Una sola CTA per contenuto (note revisione v4: slide finale con «Chiamaci…»
 * e «Commenta…» insieme). Il pulsante della slide finale e la caption portano
 * la CTA decisa; le altre frasi d'invito si tolgono. In un avviso di servizio
 * (`togliInviti` false) le frasi su come prenotare restano: sono l'avviso.
 * Restituisce una copia.
 */
export function unaSolaCta<T extends CopiaConCta>(c: T, cta: CtaDecisa, togliInviti = true): T {
  const slides = Array.isArray(c.slides) ? c.slides.map((s) => ({ ...s })) : [];
  if (slides.length > 1) {
    const ultima = slides[slides.length - 1];
    ultima.bottone_cta = cta.bottone;
    const testo = typeof ultima.testo_cta === 'string' ? ultima.testo_cta : '';
    ultima.testo_cta = togliInviti ? senzaInviti(testo) : testo;
  }
  let caption = typeof c.caption_instagram === 'string' ? c.caption_instagram : '';
  if (caption) {
    if (togliInviti) {
      const paragrafi = caption.split(/\n{2,}/);
      const puliti = paragrafi.map((p, i) => (i === 0 ? p : senzaInviti(p))).filter((p) => p.trim());
      caption = [...puliti, cta.frase].join('\n\n');
    } else if (!senzaAccenti(caption).includes(senzaAccenti(cta.bottone))) {
      caption = `${caption.trim()}\n\n${cta.frase}`;
    }
  }
  return { ...c, slides, caption_instagram: caption, cta_finale: cta.bottone };
}

// ── Persona «Io» ────────────────────────────────────────────────────

const PLURALE_IO = /\b(?:noi|nostr[oaie]|chiamaci|contattaci|scrivici|seguici|lasciaci|raccontaci|dicci|vieni\s+a\s+trovarci|prenota\s+con\s+noi|da\s+noi|con\s+noi|(?:utilizz|us|facc|lavor|tratt|valut|segu|offr|propon|ricev|aiut|spieg|accogl|visit|consigl|cur|insegn|guid|prepar|pens|cred|chied|conosc|sappi|vogl|poss|dobb|inser|impost)iamo|abbiamo|siamo)\b/giu;

// Prova dell'08/12 sera: il server segnava «Valutiamo insieme come gestire…»
// e «Valutiamo la tua schiena?» ma non «Capiamo insieme…» né «Iniziamo un
// percorso specifico?». Il «noi» che vuol dire «io e te» (con «insieme», o in
// una domanda a chi legge) è italiano normale anche per chi lavora da solo; si
// segna il «noi» dello studio («Nel mio studio valutiamo…», «Poi inseriamo
// movimenti…», «il nostro studio»).
const SOLO_VERBO_IAMO = /^[a-zA-ZÀ-ÖØ-öø-ɏ]+iamo$/iu;

/** Frasi scritte al plurale in un testo che deve parlare in prima persona singolare. */
export function pluraleConIo(testo: string): string[] {
  const t = String(testo || '');
  const out = new Set<string>();
  for (const f of frasiDi(t)) {
    const trovati = [...f.matchAll(PLURALE_IO)].map((m) => m[0]);
    if (trovati.length === 0) continue;
    const ioETe = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])insieme(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu.test(f) || /\?\s*$/u.test(f);
    if (ioETe && trovati.every((w) => SOLO_VERBO_IAMO.test(w) && !/^(?:abbiamo|siamo)$/iu.test(w))) continue;
    out.add(f.replace(/\s+/g, ' ').trim());
  }
  return [...out];
}

/** Le CTA del Kit nella persona scelta: con «io», al singolare. */
export function ctaPerPersona(lista: unknown, persona: 'io' | 'noi'): string[] {
  const voci = (Array.isArray(lista) ? lista : []).map((v) => String(v ?? '').trim()).filter(Boolean);
  return persona === 'io' ? voci.map(alSingolare) : voci;
}

/** Riga del prompt contro le affermazioni assolute sul corpo. */
export const REGOLA_AFFERMAZIONI = `=== AFFERMAZIONI SUL CORPO DI CHI LEGGE ===
- Mai sentenze assolute su chi legge («Non hai i muscoli corti, hai i muscoli deboli», «il tuo problema è X»): non l'hai visitato. Dillo come possibilità frequente: «spesso», «in molti casi», «può succedere che».
- La contrarian take resta forte, ma vale per tanti, non per tutti: lascia sempre spazio alla visita.`;

/**
 * Come REGOLA_AFFERMAZIONI, senza l'esempio sui muscoli per chi non lavora
 * sul movimento (revisione 15: finiva nei prompt di nutrizionisti e dentisti).
 */
export function regolaAffermazioni(movimento = true): string {
  if (movimento) return REGOLA_AFFERMAZIONI;
  return `=== AFFERMAZIONI SU CHI LEGGE ===
- Mai sentenze assolute su chi legge («il tuo problema è X», «a te serve Y», «è colpa di Z»): non l'hai visitato. Dillo come possibilità frequente: «spesso», «in molti casi», «può succedere che».
- La contrarian take resta forte, ma vale per tanti, non per tutti: lascia sempre spazio alla visita.`;
}

// ── Ultimi contenuti del brand ──────────────────────────────────────

type RigaStoria = { title?: unknown; topic?: unknown; created_at?: unknown; preview?: unknown; metadata?: unknown; generation_type?: unknown };
type RigaStorie = { created_at?: unknown; source_meta?: unknown; stories?: unknown; source_type?: unknown };

function testo(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function quandoDi(v: unknown): string {
  const d = new Date(String(v || ''));
  return Number.isFinite(d.getTime()) ? `${d.getDate()}/${d.getMonth() + 1}` : '';
}

/**
 * Ultimi contenuti del brand per `regolaUltimiContenuti` e `giaDetto`: post e
 * caroselli dallo storico delle generazioni, storie dai loro lotti. I più
 * recenti per primi.
 */
export function ultimiContenuti(storico: RigaStoria[], storie: RigaStorie[] = [], massimo = 12): ContenutoPrecedente[] {
  const voci: Array<ContenutoPrecedente & { t: number }> = [];
  for (const r of Array.isArray(storico) ? storico : []) {
    const p = (r.preview && typeof r.preview === 'object' ? r.preview : {}) as Record<string, unknown>;
    const m = (r.metadata && typeof r.metadata === 'object' ? r.metadata : {}) as Record<string, unknown>;
    const brief = (m.brief && typeof m.brief === 'object' ? m.brief : {}) as Record<string, unknown>;
    const titolo = testo(r.title) || testo(r.topic);
    if (!titolo) continue;
    voci.push({
      titolo,
      gancio: testo(p.first_title) || null,
      tesi: testo(brief.contrarian_take) || testo(m.tesi) || null,
      cta: testo(p.cta) || testo(m.cta) || null,
      quando: quandoDi(r.created_at),
      formato: 'post',
      // Revisione v7: la richiesta, per dire «stesso tema e stessa tesi».
      tema: testo(r.topic) || null,
      t: Date.parse(String(r.created_at || '')) || 0,
    });
  }
  for (const b of Array.isArray(storie) ? storie : []) {
    if (b.source_type && b.source_type !== 'topic') continue;
    const lista = (Array.isArray(b.stories) ? b.stories : []) as Array<Record<string, unknown>>;
    const titoli = lista.map((s) => testo(s?.headline)).filter(Boolean);
    if (titoli.length === 0) continue;
    const meta = (b.source_meta && typeof b.source_meta === 'object' ? b.source_meta : {}) as Record<string, unknown>;
    voci.push({
      titolo: `Storie: ${testo(meta.label) || titoli[0]}`,
      gancio: titoli[0],
      // Revisione v7: tutti i titoli del lotto (fino a 12), non i primi 4: i
      // lotti si ripetevano da una settimana all'altra.
      tesi: titoli.slice(0, 12).join(' / '),
      cta: null,
      quando: quandoDi(b.created_at),
      formato: 'storie',
      t: Date.parse(String(b.created_at || '')) || 0,
    });
  }
  // Rev8: col formato, perché titoli e aperture simili contano solo nello stesso formato.
  return voci.sort((a, b) => b.t - a.t).slice(0, massimo).map((v) => ({ titolo: v.titolo, gancio: v.gancio, tesi: v.tesi, cta: v.cta, quando: v.quando, formato: v.formato, ...(v.tema ? { tema: v.tema } : {}) }));
}

// ── Foto per tema ───────────────────────────────────────────────────

/** Parole troppo generiche per dire che una foto c'entra col tema. */
const GENERICHE = new Set([
  'studio', 'ambulatorio', 'clinica', 'clinic', 'fisioterapia', 'fisioterapista', 'physiotherapy', 'physiotherapist',
  'terapia', 'therapy', 'trattamento', 'treatment', 'paziente', 'patient', 'dolore', 'pain', 'salute', 'health',
  'benessere', 'wellness', 'professionista', 'medico', 'doctor', 'persona', 'person', 'people', 'donna', 'woman',
  'uomo', 'man', 'lettino', 'table', 'room', 'stanza', 'interno', 'indoor', 'office', 'ufficio', 'sorriso', 'smile',
]);

const SINONIMI: Array<string[]> = [
  ['collo', 'cervicale', 'cervical', 'neck', 'nuca'],
  ['schiena', 'lombare', 'back', 'spine', 'colonna', 'lumbar'],
  ['spalla', 'shoulder'],
  ['ginocchio', 'knee', 'rotula'],
  ['anca', 'hip', 'bacino', 'pelvis'],
  ['caviglia', 'ankle'],
  ['piede', 'foot', 'feet', 'plantare'],
  ['polso', 'wrist'],
  ['gomito', 'elbow'],
  ['mano', 'hand'],
  ['testa', 'head', 'cefalea', 'emicrania', 'headache'],
  ['vertigini', 'vertigo', 'dizziness', 'equilibrio', 'balance'],
  ['gamba', 'leg', 'polpaccio', 'calf', 'coscia', 'thigh'],
  ['mandibola', 'jaw'],
  ['postura', 'posture'],
];

function radice(w: string): string {
  return w.length > 5 ? w.slice(0, 5) : w;
}

/** Parole del tema utili a scegliere la foto, con i sinonimi (anche in inglese). */
export function paroleDelTema(...testi: Array<string | null | undefined>): string[] {
  const out = new Set<string>();
  for (const t of testi) {
    for (const w of paroleDi(String(t || ''))) {
      if (w.length < 4 || PAROLE_VUOTE.has(w) || GENERICHE.has(w)) continue;
      out.add(w);
      for (const gruppo of SINONIMI) if (gruppo.some((g) => radice(g) === radice(w))) gruppo.forEach((g) => out.add(g));
    }
  }
  return [...out];
}

export type FotoConTag = { tags?: string[] | null; caption?: string | null };

function puntiFoto(f: FotoConTag, parole: string[]): number {
  const dove = [...(f.tags || []).filter((t) => t && !t.startsWith('__')), f.caption || '']
    .flatMap((t) => paroleDi(t))
    .filter((w) => w.length >= 3 && !GENERICHE.has(w));
  let n = 0;
  for (const p of parole) if (dove.some((w) => w === p || (p.length >= 5 && w.length >= 5 && radice(w) === radice(p)))) n++;
  return n;
}

/**
 * Le foto del brand che c'entrano col tema, dalla più coerente; le altre
 * restano fuori (note revisione v4: carosello su collo e vertigini con la foto
 * del trattamento alla gamba). A parità resta l'ordine della galleria.
 */
export function fotoPerTema<T extends FotoConTag>(pool: T[], parole: string[]): T[] {
  return (Array.isArray(pool) ? pool : [])
    .map((f, i) => ({ f, i, p: puntiFoto(f, parole) }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || a.i - b.i)
    .map((x) => x.f);
}

/**
 * Una foto si usa solo se è abbastanza grande per dove va: a tutta pagina
 * (layout foto editoriale) almeno 1080 px sul lato corto, in una card almeno
 * 600. Senza misure si usa (non si può controllare).
 */
export function fotoAbbastanzaGrande(dim: { w: number; h: number } | null | undefined, aTuttaPagina: boolean): boolean {
  if (!dim || !(dim.w > 0) || !(dim.h > 0)) return true;
  return Math.min(dim.w, dim.h) >= (aTuttaPagina ? 1080 : 600);
}

/** Quale foto coerente va a quale slide: copertina la prima, chiusura la seconda (mai la stessa). */
export function postoFoto(role: string): number {
  return role === 'cta' ? 1 : 0;
}

// ── Slide da produrre ───────────────────────────────────────────────

export type SlideDaProdurre = {
  index: number;
  role: 'cover' | 'content' | 'cta';
  title: string;
  body: string;
  button: string;
  number: string;
  illustration: string;
};

type SlideDelCopy = {
  numero?: unknown; tipo?: unknown; hook?: unknown; titolo?: unknown; sottotitolo?: unknown;
  testo?: unknown; testo_cta?: unknown; bottone_cta?: unknown; keywords_stock?: unknown;
};

function prima(t: string): string {
  const riga = t.split('\n').map((r) => r.trim()).find(Boolean) || '';
  const frase = riga.match(/^[^.!?]+[.!?]?/u)?.[0] || riga;
  return frase.trim();
}

/**
 * Le slide del copy nel formato della produzione. Un post singolo (una slide)
 * esce col modello della copertina: titolo, una riga, logo, foto facoltativa,
 * senza numerazione (note revisione v4: usciva come slide interna «01», «1/1»).
 */
export function slideDaCopy(slides: SlideDelCopy[]): SlideDaProdurre[] {
  const lista = Array.isArray(slides) ? slides : [];
  if (lista.length === 1) {
    const s = lista[0];
    return [{
      index: 0, role: 'cover',
      title: testo(s.hook) || testo(s.titolo),
      body: testo(s.sottotitolo) || prima(testo(s.testo)),
      button: '', number: '01', illustration: '',
    }];
  }
  return lista.map((s, i) => {
    const role: SlideDaProdurre['role'] = s.tipo === 'cover' ? 'cover' : s.tipo === 'cta' ? 'cta' : i === 0 ? 'cover' : i === lista.length - 1 ? 'cta' : 'content';
    const title = testo(s.hook) || testo(s.titolo);
    const body = role === 'cover' ? testo(s.sottotitolo) : role === 'cta' ? (testo(s.testo_cta) || testo(s.testo)) : testo(s.testo);
    const kw = (Array.isArray(s.keywords_stock) ? s.keywords_stock : []).map((k) => String(k ?? '')).filter(Boolean).slice(0, 3).join(', ');
    return {
      index: i, role, title, body,
      button: role === 'cta' ? testo(s.bottone_cta) : '',
      number: String(Number(s.numero) || i + 1).padStart(2, '0'),
      illustration: role === 'content' ? (kw || title) : '',
    };
  });
}

/** Titolo di copertina oltre il quale il testo non sta più bene sopra la foto. */
export const COPERTINA_MAX_CARATTERI = 50;

export function copertinaTroppoLunga(titolo: unknown): boolean {
  return String(titolo ?? '').replace(/\*/g, '').trim().length > COPERTINA_MAX_CARATTERI;
}

// ── Tempi ───────────────────────────────────────────────────────────

/**
 * Tempi stimati sul numero di post e di slide scelti. Testo: misure del
 * 27/11/2026 (4 post fra 60 e 127 secondi). Slide: misure di produced_carousels
 * dall'01/12/2026, quando le disegna il server: 5 slide in 8-27 secondi, 10
 * slide in 33, 1 slide in 2-7 (revisione v4: «tempi reali»). I 150 secondi
 * del 27/11 erano il giorno del database fermo, non il tempo normale.
 * Revisione v7 (08/12/2026), misure nuove: testo di un carosello in 22
 * secondi (dal 29/11 al 08/12 fra 11 e 61, a metà 20); 5 slide in 6-8
 * secondi dopo il testo. Con 4 post resta la misura del 27/11 (fino a 127
 * secondi). La stima di prima (30-90 secondi il testo di un post, «circa
 * 20-40 secondi a slide») era molto più del tempo reale.
 */
export function stimaTempi(post: number, slide: number): { testo: [number, number]; slide: [number, number]; frase: string } {
  const n = Math.max(1, Math.min(4, Math.round(post) || 1));
  const s = Math.max(1, Math.min(10, Math.round(slide) || 1));
  const testoS: [number, number] = [10 + 5 * (n - 1), 40 + 30 * (n - 1)];
  const slideS: [number, number] = [Math.max(4, s), 5 + 3 * s];
  const frase = `Il testo arriva in ${intervalloTempo(testoS)}; poi le slide grafiche, circa ${intervalloTempo(slideS)}${n > 1 ? ' per ogni post (i post vanno avanti insieme)' : ''}. Le slide le prepara il server: puoi anche chiudere la pagina e ritrovarle in «Caroselli prodotti».`;
  return { testo: testoS, slide: slideS, frase };
}

/** «10-30 secondi», «30 secondi-2 minuti», «2-3 minuti». */
export function intervalloTempo([a, b]: [number, number]): string {
  const min = (x: number) => Math.max(1, Math.round(x / 60));
  if (b < 90) return `${a}-${b} secondi`;
  if (a < 90) return `${a} secondi-${min(b)} ${min(b) === 1 ? 'minuto' : 'minuti'}`;
  return min(a) === min(b) ? `circa ${min(a)} ${min(a) === 1 ? 'minuto' : 'minuti'}` : `${min(a)}-${min(b)} minuti`;
}


// ── Revisione v5 (02/12/2026), sezione «Post e caroselli» ───────────
//
// Regole decise in codice dopo la stesura, così le cose segnate non escono
// mai: date dell'avviso sull'immagine, giorno della settimana giusto,
// copertina senza promesse («Risolvi il dolore al collo o lo nascondi?»),
// formule da venditore, frase fissa sui farmaci, foto di copertina che non si
// ripete, testo salvato in Archivio dal server.

const MESI_AVVISO = '(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)';
const GIORNI_AVVISO = '(?:luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)';
const DAL = String.raw`(?:dal(?:l['’]|\s+)|da\s+)`;
const AL = String.raw`(?:al(?:l['’]|\s+)|fino\s+al(?:l['’]|\s+)|a\s+)`;
const GIORNO = String.raw`(?:${GIORNI_AVVISO}\s+)?\d{1,2}`;

/**
 * Le date della richiesta come vanno sull'immagine dell'avviso: «Lo studio
 * resta chiuso dal 24 dicembre al 6 gennaio» → «dal 24 dicembre al 6
 * gennaio». Stringa vuota se la richiesta non ha date.
 */
export function dateDellAvviso(richiesta: string): string {
  const t = String(richiesta || '').replace(/\s+/g, ' ');
  const intervallo = new RegExp(String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(${DAL}${GIORNO}(?:\s+${MESI_AVVISO})?(?:\s+\d{4})?\s+${AL}${GIORNO}\s+${MESI_AVVISO}(?:\s+\d{4})?)`, 'iu');
  const m = intervallo.exec(t);
  if (m) return m[1].trim();
  const singole = t.match(new RegExp(String.raw`(?:(?:il|dal(?:l['’]|\s+)?|fino\s+al(?:l['’]|\s+)?|a\s+partire\s+dal(?:l['’]|\s+)?)\s*)?${GIORNO}(?:\s*(?:,|e)\s*\d{1,2})*\s+${MESI_AVVISO}(?:\s+\d{4})?`, 'giu')) || [];
  return singole.map((x) => x.trim()).join(', ');
}

function numeriEMesi(s: string): string[] {
  return (senzaAccenti(s).match(new RegExp(String.raw`\d{1,2}|${MESI_AVVISO}`, 'g')) || []).map((x) => x.replace(/^0+(?=\d)/, ''));
}

/** Vero se nel testo ci sono tutti i giorni e i mesi delle date. */
function haLeDate(testo: string, date: string): boolean {
  const qui = new Set(numeriEMesi(testo));
  const servono = numeriEMesi(date);
  return servono.length > 0 && servono.every((x) => qui.has(x));
}

function maiuscola(s: string): string {
  const t = String(s || '').trim();
  return t ? t.charAt(0).toLocaleUpperCase('it') + t.slice(1) : t;
}

/**
 * Avviso di servizio: le date della richiesta sull'immagine (revisione v5:
 * «sull'immagine ci sono solo titolo e sottotitolo: le date di chiusura stanno
 * nella caption»). Se titolo e sottotitolo della prima slide non le hanno, il
 * sottotitolo diventa le date. Restituisce una copia.
 */
export function conDateSullImmagine<T extends { slides?: SlideCopia[] }>(c: T, richiesta: string): T {
  const date = dateDellAvviso(richiesta);
  if (!date || !Array.isArray(c.slides) || c.slides.length === 0) return c;
  const s0 = c.slides[0];
  const sullImmagine = [s0.hook, s0.titolo, s0.sottotitolo].map((x) => (typeof x === 'string' ? x : '')).join(' ');
  if (haLeDate(sullImmagine, date)) return c;
  return { ...c, slides: [{ ...s0, sottotitolo: maiuscola(date) }, ...c.slides.slice(1)] };
}

/**
 * Giorni della settimana corretti col calendario: «martedì 7 gennaio» (nel
 * 2027 è giovedì) diventa «giovedì 7 gennaio». Il resto del testo resta.
 */
export function conGiorniGiusti(testo: string, oggi: Date = new Date()): string {
  let t = String(testo || '');
  for (let giro = 0; giro < 5; giro += 1) {
    const voce = giorniSbagliati(t, oggi)[0];
    if (!voce || voce.sostituzione === undefined) break;
    const nuovo = applicaVoce(t, voce);
    if (nuovo === t) break;
    t = nuovo;
  }
  return t;
}

// Formule da venditore che si possono sciogliere senza rompere la frase
// (revisione v5: «Il segreto è il movimento graduato», «recupero vero»).
// Le altre le segna il semaforo e le corregge la riscrittura.
const FORMULE_SCIOLTE: Array<[RegExp, string]> = [
  [/\b([Ii])l\s+segreto\s+è\s+/gu, '$1l punto è '],
  [/\b([Ii])l\s+segreto\s+per\s+/gu, '$1l modo per '],
  [/\brecupero\s+vero\b/giu, 'recupero'],
  [/\bsoluzione\s+(?:definitiva|perfetta|vera)\b/giu, 'soluzione'],
  [/\bmetodo\s+(?:rivoluzionari[oa]|infallibile)\b/giu, 'metodo'],
];

/** Toglie le formule da venditore più comuni, lasciando la frase intera. */
export function senzaFormule(testo: string): string {
  let t = String(testo || '');
  for (const [re, con] of FORMULE_SCIOLTE) t = t.replace(re, con);
  return t;
}

/** Le formule che senzaFormule toglierebbe, con quello che mette al loro posto. */
export function formuleSciolteIn(testo: string): Array<{ da: string; a: string }> {
  const t = String(testo || '');
  const out: Array<{ da: string; a: string }> = [];
  for (const [re, con] of FORMULE_SCIOLTE) {
    const una = new RegExp(re.source, re.flags.replace('g', ''));
    for (const m of t.matchAll(re)) out.push({ da: m[0].trim(), a: m[0].replace(una, con).trim() });
  }
  return out;
}

// ── Minacce per far prenotare (revisione v5, sezione 2, carosello sui
// farmaci: «Senza una valutazione nel mio studio, il problema meccanico
// rimane lì»). Regola del modulo Post: il nucleo del semaforo non la conosce,
// la aggiungono qui server e pagina. ──

const PRESTAZIONI_MINACCIA = String.raw`(?:valutazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|visit[ae]|trattament[a-zA-ZÀ-ÖØ-öø-ɏ]*|percors[a-zA-ZÀ-ÖØ-öø-ɏ]*|terapi[ae]|sedut[ae]|controll[oi]|intervent[a-zA-ZÀ-ÖØ-öø-ɏ]*)`;
const ESITO_NEGATIVO = String.raw`(?:rimane|rimangono|rimarr[a-zA-ZÀ-ÖØ-öø-ɏ]*|resta|restano|rester[a-zA-ZÀ-ÖØ-öø-ɏ]*|torna|tornano|torner[a-zA-ZÀ-ÖØ-öø-ɏ]*|ritorna|peggior[a-zA-ZÀ-ÖØ-öø-ɏ]*|si\s+cronicizz[a-zA-ZÀ-ÖØ-öø-ɏ]*|cronicizz[a-zA-ZÀ-ÖØ-öø-ɏ]*|si\s+aggrav[a-zA-ZÀ-ÖØ-öø-ɏ]*|non\s+(?:passa|passer[a-zA-ZÀ-ÖØ-öø-ɏ]*|se\s+ne\s+va|se\s+ne\s+andr[a-zA-ZÀ-ÖØ-öø-ɏ]*|guarisc[a-zA-ZÀ-ÖØ-öø-ɏ]*|migliora|si\s+risolve))`;
const MINACCE = new RegExp(
  String.raw`\bsenza\s+(?:(?:una|un|la|il|lo|le|i|gli)\s+)?(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+)?${PRESTAZIONI_MINACCIA}(?![a-zA-ZÀ-ÖØ-öø-ɏ])[^.!?\n]{0,80}?\b${ESITO_NEGATIVO}` +
  String.raw`|\bse\s+non\s+(?:vieni|prenoti|ti\s+fai\s+(?:vedere|visitare|valutare|seguire)|intervieni|fai\s+(?:una|la|il|un)\s+${PRESTAZIONI_MINACCIA})(?![a-zA-ZÀ-ÖØ-öø-ɏ])[^.!?\n]{0,80}?\b(?:${ESITO_NEGATIVO}|rischi[a-zA-ZÀ-ÖØ-öø-ɏ]*)` +
  String.raw`|\bprima\s+che\s+(?:sia\s+troppo\s+tardi|(?:il\s+(?:dolore|problema)\s+)?(?:peggiori|diventi\s+cronic[a-zA-ZÀ-ÖØ-öø-ɏ]*|si\s+cronicizzi))`,
  'iu',
);

/**
 * Frasi che fanno paura per far prenotare: cosa succede se non vieni in
 * studio. Un sanitario spiega a cosa serve la visita; la minaccia è un
 * elemento suggestivo che la pubblicità sanitaria non ha.
 */
export function minacceDaPrenotazione(testo: string): Voce[] {
  const voci: Voce[] = [];
  const viste = new Set<string>();
  for (const f of frasiDi(testo)) {
    if (!MINACCE.test(f)) continue;
    const frase = f.trim();
    if (viste.has(frase)) continue;
    viste.add(frase);
    voci.push({
      tipo: 'promessa',
      frase,
      perche: 'Fa paura per far prenotare: un sanitario spiega a cosa serve la visita, non cosa succede se non la fai.',
      proposta: 'Dillo come informazione, per esempio: «Una valutazione serve a capire da dove nasce il problema.»',
    });
  }
  return voci;
}

/**
 * Il semaforo del modulo Post: le righe del nucleo più le minacce per far
 * prenotare nella riga «Promesse e promozioni».
 */
export function conMinacce(righe: RigaSemaforo[], testo: string, sanitario: boolean): RigaSemaforo[] {
  if (!sanitario) return righe;
  const voci = minacceDaPrenotazione(testo);
  if (voci.length === 0) return righe;
  return righe.map((r) => {
    if (r.id !== 'promesse') return r;
    const nuove = voci.filter((v) => !r.voci.some((x) => x.frase === v.frase && x.perche === v.perche));
    return nuove.length ? { ...r, verde: false, voci: [...r.voci, ...nuove] } : r;
  });
}

function promette(t: string, sanitario: boolean): boolean {
  if (!t.trim()) return false;
  if (sanitario && (claimSanitari(t).length > 0 || promozioniSanitarie(t).length > 0)) return true;
  return formuleDaVenditore(t).length > 0;
}

/**
 * Confronto fra farmaco e fisioterapia («Pillola o fisioterapia: cosa
 * scegli?», «Risolvi il dolore o lo nascondi?»), chiesto al nucleo
 * (farmaciSenzaMedico). La frase del medico in fondo toglie la voce «parla di
 * farmaci senza il medico»: resta solo il confronto.
 */
export function confrontoFarmaci(testo: string): Voce[] {
  const t = String(testo || '').trim();
  return t ? farmaciSenzaMedico(`${t}\n${FRASE_MEDICO_FARMACI}`) : [];
}

/** Perché una copertina va cambiata, in poche parole; vuota se va bene. */
export function motivoCopertina(titolo: unknown, sanitario: boolean, disciplina?: string | null): string {
  const t = String(titolo ?? '');
  if (!t.trim()) return '';
  if (sanitario && claimSanitari(t).length > 0) return 'prometteva un risultato';
  if (sanitario && confrontoFarmaci(t).length > 0) return disciplina && disciplina !== 'la fisioterapia' ? `metteva un farmaco a confronto con ${disciplina}` : 'metteva a confronto farmaco e fisioterapia';
  if (sanitario && promozioniSanitarie(t).length > 0) return 'era una promozione';
  if (sanitario && minacceDaPrenotazione(t).length > 0) return 'faceva paura per far prenotare';
  if (formuleDaVenditore(t).length > 0) return 'era una formula da venditore';
  return '';
}

/** La copertina va cambiata: promessa, promozione, formula da venditore, confronto farmaco/fisioterapia o minaccia. */
export function copertinaDaCambiare(titolo: unknown, sanitario: boolean): boolean {
  return motivoCopertina(titolo, sanitario) !== '';
}

const SEGUITO_COPERTINA = "cosa c'è da sapere";
const DOMANDA = /^(?:perch[eé]|come|quando|cosa|che\s+cosa|quale|quali|quanto|quanti|quante|dove|chi|che|davvero)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

/** La prima parte di un titolo, fino ai due punti o alla domanda: «Dolore acuto al collo: farmaci o…» → «Dolore acuto al collo». */
function testaDi(t: unknown): string {
  const s = String(t ?? '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  return (s.split(/\s*[:?!.;\n–—]\s*/u)[0] || '').replace(/[\s,]+$/u, '').trim();
}

/**
 * Una copertina senza promesse né confronti, scritta dal tema quando il brief
 * non ne ha una pulita che stia nella misura (revisione v5, bloccante: con
 * «Dolore acuto al collo: farmaci o valutazione fisioterapica?», 59
 * caratteri, restava «Risolvi il dolore al collo o lo nascondi?»). Prima la
 * prima parte del tema («Dolore acuto al collo: cosa c'è da sapere»), poi la
 * parte del corpo o il tema noto («Collo: cosa c'è da sapere»), infine
 * «Cosa c'è da sapere»; mai una promessa.
 */
export function copertinaDalTema(sanitario: boolean, ...testi: Array<string | null | undefined>): string {
  const candidati = testi.map(testaDi).filter((t) => t && !DOMANDA.test(t));
  // Poi solo una parte del corpo o un tema noto («collo»), mai una parola
  // qualsiasi del titolo («Elimina: cosa c'è da sapere»).
  const parola = testi.flatMap((t) => paroleDi(String(t || ''))).map(temaDi).find(Boolean);
  if (parola) candidati.push(parola.toLocaleLowerCase('it'));
  for (const c of candidati) {
    const nuova = `${maiuscola(c)}: ${SEGUITO_COPERTINA}`;
    if (!copertinaTroppoLunga(nuova) && !copertinaDaCambiare(nuova, sanitario)) return nuova;
  }
  return maiuscola(SEGUITO_COPERTINA);
}

export type FonteCopertina = 'brief' | 'titolo' | 'tema';

/**
 * La copertina non promette (revisione v5: «Risolvi il dolore al collo o lo
 * nascondi?», la frase che un Ordine legge per prima) e non mette a confronto
 * farmaco e fisioterapia. Se la copertina scelta ha una promessa, una
 * promozione, una formula da venditore, un confronto o una minaccia, si
 * prende la prima copertina alternativa del brief pulita che sta nella
 * misura; poi il titolo del carosello pulito; se non c'è nemmeno quello, una
 * copertina scritta dal tema (`tema`, la richiesta dello studio). La
 * copertina non esce MAI con una promessa. Restituisce la copia e, se ha
 * cambiato, la copertina tolta, quella messa e da dove viene.
 */
export function copertinaSenzaPromesse<T extends { slides?: SlideCopia[]; titolo_carosello?: unknown; hook_principale?: unknown; brief?: unknown }>(
  c: T,
  sanitario: boolean,
  tema = '',
): { copia: T; tolta: string | null; messa: string | null; fonte: FonteCopertina | null } {
  const niente = { copia: c, tolta: null, messa: null, fonte: null };
  if (!Array.isArray(c.slides) || c.slides.length === 0) return niente;
  const s0 = c.slides[0];
  const campo: 'hook' | 'titolo' = typeof s0.hook === 'string' && s0.hook.trim() ? 'hook' : 'titolo';
  const attuale = typeof s0[campo] === 'string' ? String(s0[campo]) : '';
  if (!copertinaDaCambiare(attuale, sanitario)) return niente;
  const pulita = (x: string) => !!x && !copertinaDaCambiare(x, sanitario) && !copertinaTroppoLunga(x);
  const brief = (c.brief && typeof c.brief === 'object' ? c.brief : {}) as { copertine_alternative?: unknown };
  const alternative = (Array.isArray(brief.copertine_alternative) ? brief.copertine_alternative : []).map((x) => (typeof x === 'string' ? x.trim() : ''));
  const titolo = typeof c.titolo_carosello === 'string' ? c.titolo_carosello.trim() : '';
  const dalBrief = alternative.find(pulita);
  const [nuova, fonte]: [string, FonteCopertina] = dalBrief
    ? [dalBrief, 'brief']
    : pulita(titolo) ? [titolo, 'titolo'] : [copertinaDalTema(sanitario, tema, titolo, attuale), 'tema'];
  const slides = [{ ...s0, [campo]: nuova }, ...c.slides.slice(1)];
  const hook = typeof c.hook_principale === 'string' && c.hook_principale.trim() === attuale.trim() ? nuova : c.hook_principale;
  return { copia: { ...c, slides, hook_principale: hook }, tolta: attuale, messa: nuova, fonte };
}

/**
 * Regola per il prompt quando il tema tocca farmaci, presidi o prescrizioni
 * (revisione v5, bloccante: «Dolore acuto al collo: farmaci o valutazione
 * fisioterapica?»). Vuota se il tema non li tocca.
 */
export function regolaFarmaci(...testi: Array<string | null | undefined>): string {
  return regolaFarmaciDi(null, ...testi);
}

/**
 * Come regolaFarmaci, con la disciplina di chi pubblica («il percorso
 * alimentare», «la psicoterapia»: revisione 15). Senza, è la regola di sempre.
 */
export function regolaFarmaciDi(disciplina: string | null | undefined, ...testi: Array<string | null | undefined>): string {
  if (!testi.some((t) => toccaFarmaci(String(t || '')))) return '';
  const confronto = disciplina && disciplina !== 'la fisioterapia'
    ? `- Mai mettere un farmaco a confronto con ${disciplina} («meglio questo dei farmaci», «la pillola nasconde il dolore», «invece degli antinfiammatori»): chi legge può avere quella terapia prescritta dal medico.`
    : '- Mai mettere a confronto farmaco e fisioterapia («farmaci o fisioterapia?», «la pillola nasconde il dolore», «invece degli antinfiammatori»): chi legge può avere quella terapia prescritta dal medico.';
  return `=== FARMACI, PRESIDI E PRESCRIZIONI ===
${confronto}
- Spiega cosa fa il tuo lavoro, senza dire niente contro farmaci, collari, plantari o terapie prescritte; le terapie le decide il medico.
- Nella caption e nell'ultima slide (sopra il pulsante) c'è sempre questa frase, uguale: «${FRASE_MEDICO_FARMACI}»
- Nessuna promessa in copertina («Risolvi…», «Elimina…», «Dimentica…»).`;
}

/** La caption con la frase fissa sul medico, se il contenuto tocca farmaci o presidi e non ce l'ha già. */
export function captionConFraseMedico(caption: string, testoIntero: string): string {
  const c = String(caption || '').trim();
  // Revisione 16 (note v9): se la didascalia dice già di seguire il medico,
  // con qualunque formula, la frase non si aggiunge una seconda volta.
  // Prova degli 80 script (16/12/2026): l'elenco dei farmaci da portare alla
  // visita non chiede la frase.
  if (!farmaciDaRimandare(testoIntero) || senzaAccenti(c).includes(senzaAccenti(FRASE_MEDICO_FARMACI)) || haRimandoMedico(c)) return c;
  // Dove il farmaco non è nominato «te l'ha indicato» resta senza soggetto.
  const frase = toccaFarmaci(c) ? FRASE_MEDICO_FARMACI : FRASE_MEDICO_CON_SOGGETTO;
  if (!c) return frase;
  // Prima della chiusura (l'ultimo paragrafo è la CTA).
  const paragrafi = c.split(/\n{2,}/);
  if (paragrafi.length > 1) return [...paragrafi.slice(0, -1), frase, paragrafi[paragrafi.length - 1]].join('\n\n');
  return `${c}\n\n${frase}`;
}

/**
 * L'ultima slide con la frase fissa sul medico (revisione v7, 08/12/2026: la
 * frase stava solo in didascalia e nelle slide c'era «Spegnere la spia non
 * ripara il motore» senza nessuna riga accanto). Va nel testo della slide
 * finale, sopra il pulsante. Con una slide sola basta la didascalia.
 * Restituisce la stessa copia se non c'è niente da aggiungere.
 */
export function ultimaSlideConFraseMedico<T extends CopiaConCta>(c: T, testoIntero: string): T {
  const slides = Array.isArray(c.slides) ? c.slides : [];
  if (slides.length < 2 || !farmaciDaRimandare(testoIntero)) return c;
  const ultima = slides[slides.length - 1];
  const testoDi = (s: Record<string, unknown>): string => ['titolo', 'testo', 'testo_cta', 'sottotitolo'].map((k) => (typeof s[k] === 'string' ? s[k] as string : '')).join('\n');
  const gia = testoDi(ultima);
  if (senzaAccenti(gia).includes(senzaAccenti(FRASE_MEDICO_FARMACI))) return c;
  // Revisione 16 (note v9: la frase in slide 4 e di nuovo in slide 5): se una
  // slide dice già di seguire il medico, non si aggiunge una seconda volta.
  if (slides.some((s) => haRimandoMedico(testoDi(s as Record<string, unknown>)))) return c;
  // Nella chiusura il farmaco di solito non è nominato: la frase prende il soggetto.
  const frase = toccaFarmaci(gia) ? FRASE_MEDICO_FARMACI : FRASE_MEDICO_CON_SOGGETTO;
  const campo = typeof ultima.testo_cta === 'string' && ultima.testo_cta.trim()
    ? 'testo_cta'
    : typeof ultima.testo === 'string' && ultima.testo.trim() ? 'testo' : 'testo_cta';
  const prima = typeof ultima[campo] === 'string' ? (ultima[campo] as string).trim() : '';
  const nuova = { ...ultima, [campo]: prima ? `${prima}\n${frase}` : frase };
  return { ...c, slides: [...slides.slice(0, -1), nuova] };
}

/**
 * La parola della CTA, ricontrollata sul contenuto finito (revisione v7,
 * 08/12/2026: «Commenta DIETA» su due post che parlavano di carico). Resta
 * quella decisa prima della stesura se il titolo o la copertina ne parlano;
 * se no si prende dal titolo e dalla copertina. Se lì non c'è una parola
 * buona, resta quella di prima.
 */
export function parolaCoerente(parola: string, c: CopiaConCta & { titolo_carosello?: unknown }, vietate: unknown = [], altriTemi = false): string {
  const s0 = Array.isArray(c.slides) && c.slides[0] ? c.slides[0] : {};
  const titolo = typeof c.titolo_carosello === 'string' ? c.titolo_carosello : '';
  const copertina = [s0.hook, s0.titolo, s0.sottotitolo].map((x) => (typeof x === 'string' ? x : '')).join(' ');
  if (!titolo.trim() && !copertina.trim()) return parola;
  if (parola && parola !== 'INFO' && parolaSulTemaDi(altriTemi, parola, titolo, copertina)) return parola;
  // Prova dell'08/12 sera: «Commenta SCHIENA» diventava «Commenta MASSAGGIO»
  // su caroselli sul mal di schiena, perché titolo e copertina nominavano il
  // massaggio. Se il contenuto nomina la parola almeno due volte, è in tema.
  if (parola && parola !== 'INFO' && volteNelContenuto(parola, c) >= 2) return parola;
  const nuova = parolaChiaveSicura([titolo, copertina], vietate, altriTemi);
  return nuova !== 'INFO' && parolaSulTemaDi(altriTemi, nuova, titolo, copertina) ? nuova : parola;
}

/** Quante volte slide e didascalia nominano la parola (gli inviti esclusi). */
function volteNelContenuto(parola: string, c: CopiaConCta): number {
  const p = senzaAccenti(parola);
  if (!p) return 0;
  const slides = Array.isArray(c.slides) ? c.slides : [];
  const testi = slides.flatMap((s) => [s.hook, s.titolo, s.sottotitolo, s.testo].map((x) => (typeof x === 'string' ? x : '')));
  const caption = typeof c.caption_instagram === 'string' ? c.caption_instagram : '';
  testi.push(...frasiDi(caption).filter((f) => !INVITO.test(f)));
  let n = 0;
  for (const t of testi) {
    for (const w of paroleDi(t)) {
      if (w === p || temaDi(w) === p.toLocaleUpperCase('it') || (p.length >= 5 && w.startsWith(p.slice(0, 5)))) n += 1;
    }
  }
  return n;
}

// ── Foto di copertina che non si ripete ─────────────────────────────

/** Chiave stabile di una foto del brand (percorso nello storage o indirizzo). */
export function chiaveFoto(f: { path?: unknown; url?: unknown } | null | undefined): string | null {
  if (!f) return null;
  const k = typeof f.path === 'string' && f.path ? f.path : typeof f.url === 'string' && f.url ? f.url : '';
  return k ? k.slice(0, 300) : null;
}

/**
 * Le foto di copertina e chiusura fra quelle in tema (revisione v5: la stessa
 * foto in copertina su tre caroselli su tre). La copertina non riusa la foto
 * di copertina degli ultimi due contenuti; se in tema c'è una foto sola, la
 * copertina va senza foto. La chiusura prende un'altra foto in tema, mai la
 * stessa della copertina.
 *
 * `variante`: la posizione del post fra quelli chiesti insieme (0, 1, 2, 3).
 * Le varianti partono insieme e nessuna vede la copertina dell'altra fra le
 * recenti: ognuna prende la foto libera al suo posto, così due post dello
 * stesso giro non hanno la stessa copertina. Se le foto libere finiscono, la
 * copertina va senza foto invece di ripeterne una.
 */
export function fotoCopertinaEChiusura<T extends { path?: unknown; url?: unknown }>(
  inTema: T[],
  copertineRecenti: Array<string | null | undefined>,
  variante = 0,
): { copertina: T | null; chiusura: T | null } {
  const lista = Array.isArray(inTema) ? inTema : [];
  if (lista.length < 2) return { copertina: null, chiusura: null };
  const n = Math.max(0, Math.floor(Number(variante) || 0));
  const recenti = new Set(copertineRecenti.slice(0, 2).filter((x): x is string => !!x));
  const libere = lista.filter((f) => !recenti.has(chiaveFoto(f) || ''));
  const copertina = libere[n] ?? null;
  const altre = lista.filter((f) => f !== copertina);
  const chiusura = altre.length ? altre[n % altre.length] : null;
  return { copertina, chiusura };
}

// ── Testo salvato in Archivio ───────────────────────────────────────

type CopiaDaSalvare = {
  titolo_carosello?: unknown;
  slides?: SlideCopia[];
  caption_instagram?: unknown;
  hashtag_suggeriti?: unknown;
};

/** Etichetta della didascalia nel testo salvato (prima era «Caption», in inglese). */
export const ETICHETTA_DIDASCALIA = 'Didascalia';

/**
 * Lo stesso testo che la pagina salva nei contenuti (testoCarosello in
 * src/lib/carouselText.ts): titolo, «Slide N» con le sue righe, «Didascalia».
 * Serve al server per salvare in Archivio anche i post finiti a pagina chiusa
 * (revisione v5), e a «Crea le slide» per rileggerlo.
 */
export function testoDaArchiviare(c: CopiaDaSalvare): string {
  const parti: string[] = [];
  const titolo = testo(c.titolo_carosello);
  if (titolo) parti.push(titolo);
  (Array.isArray(c.slides) ? c.slides : []).forEach((s, i) => {
    const righe = [...new Set([s.hook, s.titolo, s.sottotitolo, s.testo, s.testo_cta, s.bottone_cta].map(testo).filter(Boolean))];
    if (righe.length) parti.push(`Slide ${Number(s.numero) || i + 1}\n${righe.join('\n')}`);
  });
  const corpo = String(typeof c.caption_instagram === 'string' ? c.caption_instagram : '').split('\n');
  let fine = corpo.length;
  while (fine > 0 && (!corpo[fine - 1].trim() || corpo[fine - 1].trim().split(/\s+/).every((p) => /^#[a-zA-ZÀ-ÖØ-öø-ɏ0-9_]+$/u.test(p)))) fine--;
  const captionPulita = corpo.slice(0, fine).join('\n').trimEnd();
  const hashtag = [...new Set((Array.isArray(c.hashtag_suggeriti) ? c.hashtag_suggeriti : []).map((h) => String(h ?? '').trim().replace(/^#/, '')).filter(Boolean).map((h) => '#' + h))];
  const caption = hashtag.length ? [captionPulita, hashtag.join(' ')].filter(Boolean).join('\n\n') : captionPulita;
  if (caption) parti.push(`${ETICHETTA_DIDASCALIA}\n${caption}`);
  return parti.join('\n\n');
}

// ── Correzioni del server, dette sempre ─────────────────────────────
//
// Revisione v5: «quando corregge lo dice sempre». Formule sciolte, giorno
// della settimana, date nel sottotitolo, frase del medico, persona «io»: il
// server le corregge da solo dopo la stesura e restituisce l'elenco, che la
// pagina mostra nel riquadro «Da rivedere».

const CAMPI_SLIDE = ['hook', 'sottotitolo', 'titolo', 'testo', 'testo_cta', 'bottone_cta'] as const;

type CopiaConTesti = { slides?: SlideCopia[]; caption_instagram?: unknown; titolo_carosello?: unknown };

/** Applica `f` a ogni testo del contenuto: campi delle slide, caption e titolo. Restituisce una copia. */
export function suOgniTesto<T extends CopiaConTesti>(c: T, f: (t: string) => string): T {
  const slides = Array.isArray(c.slides)
    ? c.slides.map((s) => {
      const out: SlideCopia = { ...s };
      for (const k of CAMPI_SLIDE) if (typeof out[k] === 'string') out[k] = f(out[k] as string);
      return out;
    })
    : c.slides;
  return {
    ...c,
    slides,
    ...(typeof c.caption_instagram === 'string' ? { caption_instagram: f(c.caption_instagram) } : {}),
    ...(typeof c.titolo_carosello === 'string' ? { titolo_carosello: f(c.titolo_carosello) } : {}),
  };
}

/** Tutti i testi del contenuto, campo per campo, con la loro chiave. */
function testiConChiave(c: CopiaConTesti): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  if (typeof c.titolo_carosello === 'string') out.push(['titolo', c.titolo_carosello]);
  (Array.isArray(c.slides) ? c.slides : []).forEach((s, i) => {
    for (const k of CAMPI_SLIDE) if (typeof s[k] === 'string') out.push([`${i}.${k}`, s[k] as string]);
  });
  if (typeof c.caption_instagram === 'string') out.push(['caption', c.caption_instagram]);
  return out;
}

/** Tutto il testo delle slide e della caption, per i controlli. */
export function testoDelCopy(c: CopiaConTesti): string {
  return testiConChiave(c).filter(([k]) => k !== 'titolo').map(([, t]) => t).join('\n');
}

const MESE_O_NUMERO = new RegExp(String.raw`^(?:\d{1,4}|${MESI_AVVISO})$`, 'iu');

/**
 * La parte cambiata fra due versioni della stessa frase, a parole intere. La
 * data che segue resta attaccata al giorno: «martedì 7 gennaio» → «giovedì 7
 * gennaio». Null se le due versioni sono uguali.
 */
export function parteCambiata(prima: string, dopo: string): { da: string; a: string } | null {
  const p = String(prima ?? '').split(/(\s+)/);
  const d = String(dopo ?? '').split(/(\s+)/);
  if (p.join('') === d.join('')) return null;
  let i = 0;
  while (i < p.length && i < d.length && p[i] === d[i]) i++;
  let j = 0;
  while (j < p.length - i && j < d.length - i && p[p.length - 1 - j] === d[d.length - 1 - j]) j++;
  // Numeri e mesi subito dopo la parte cambiata ne fanno parte (la data).
  for (let k = 0; k < 3 && j >= 2; k++) {
    const parola = p[p.length - j + 1]?.replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+$/u, '') ?? '';
    if (!/^\s+$/.test(p[p.length - j] ?? '') || !MESE_O_NUMERO.test(senzaAccenti(parola))) break;
    j -= 2;
  }
  const pulisci = (x: string[]) => x.join('').trim().replace(/[,;:.!?]+$/u, '');
  const da = pulisci(p.slice(i, p.length - j));
  const a = pulisci(d.slice(i, d.length - j));
  return da || a ? { da, a } : null;
}

/**
 * Le parti cambiate fra due versioni dello stesso contenuto, campo per campo
 * e frase per frase (le correzioni in codice cambiano poche parole dentro la
 * frase). Senza doppioni.
 */
export function cambiamentiFra(prima: CopiaConTesti, dopo: CopiaConTesti): Array<{ da: string; a: string }> {
  const dopoPerChiave = new Map(testiConChiave(dopo));
  const out: Array<{ da: string; a: string }> = [];
  const viste = new Set<string>();
  const aggiungi = (x: { da: string; a: string } | null) => {
    if (!x) return;
    const k = `${x.da}→${x.a}`;
    if (viste.has(k)) return;
    viste.add(k);
    out.push(x);
  };
  for (const [k, t] of testiConChiave(prima)) {
    const n = dopoPerChiave.get(k);
    if (n === undefined || n === t) continue;
    const fp = frasiDi(t);
    const fn = frasiDi(n);
    if (fp.length === fn.length) fp.forEach((f, i) => { if (f !== fn[i]) aggiungi(parteCambiata(f, fn[i])); });
    else aggiungi(parteCambiata(t, n));
  }
  return out;
}

/** Le correzioni della persona «io» (plurale portato al singolare), dette in italiano. */
export function correzioniPersona(prima: CopiaConTesti, dopo: CopiaConTesti): string[] {
  return cambiamentiFra(prima, dopo).filter((x) => x.da && x.a).map((x) => `Ho corretto «${x.da}» in «${x.a}»: scrivi come «io», al singolare.`);
}

// Revisione 16 (note v9): «#dolorecervicale sotto un post sul mal di schiena».
// Le zone del corpo come stanno scritte in un hashtag, tutto attaccato.
const ZONA_NEL_TAG: Array<[string, RegExp]> = [
  ['collo', /cervical|torcicollo/],
  ['schiena', /schiena|lombar|lombalg|sciatic|dorsalg/],
  ['spalla', /spall[ae]|cuffiadeirotatori/],
  ['ginocchio', /ginocch|menisc|rotul/],
  ['piede', /cavigli|fasciteplantare|tallon/],
  ['braccio', /gomit|epicondil|tunnelcarpale/],
  ['testa', /malditesta|cefale|emicrani/],
];

/**
 * Via gli hashtag che nominano una zona del corpo di cui il post non parla.
 * Si toglie solo se il post nomina almeno una zona e nessuna di quelle
 * dell'hashtag; un post che non nomina zone non perde niente.
 */
export function hashtagDellaZonaGiusta(lista: unknown, testoDelPost: unknown): { tenuti: string[]; tolti: string[] } {
  const zone = distrettiIn(String(testoDelPost ?? '').replace(/#[a-zA-ZÀ-ÖØ-öø-ɏ\p{N}_]+/gu, ' '));
  const tenuti: string[] = [];
  const tolti: string[] = [];
  for (const v of Array.isArray(lista) ? lista : []) {
    const h = String(v ?? '').trim();
    if (!h) continue;
    const c = senzaAccenti(h.replace(/^#+/, ''));
    const sue = ZONA_NEL_TAG.filter(([, re]) => re.test(c)).map(([nome]) => nome);
    const fuori = zone.size > 0 && sue.length > 0 && !sue.some((z) => zone.has(z));
    (fuori ? tolti : tenuti).push(h);
  }
  return { tenuti, tolti };
}

/** L'avviso sugli hashtag di un'altra zona del corpo. Vuoto se non ne è stato tolto nessuno. */
export function avvisoHashtagFuoriTema(tolti: unknown): string {
  const lista = [...new Set((Array.isArray(tolti) ? tolti : []).map((h) => String(h ?? '').trim().replace(/^#+/, '')).filter(Boolean).map((h) => '#' + h))];
  if (lista.length === 0) return '';
  return lista.length === 1
    ? `Hashtag tolto: ${lista[0]} (nomina una zona del corpo di cui il post non parla).`
    : `Hashtag tolti: ${lista.join(', ')} (nominano zone del corpo di cui il post non parla).`;
}

/** L'avviso sugli hashtag tolti, al singolare o al plurale. Vuoto se non ne è stato tolto nessuno. */
export function avvisoHashtagTolti(tolti: unknown): string {
  const lista = [...new Set((Array.isArray(tolti) ? tolti : []).map((h) => String(h ?? '').trim().replace(/^#+/, '')).filter(Boolean).map((h) => '#' + h))];
  if (lista.length === 0) return '';
  return lista.length === 1
    ? `Hashtag tolto: ${lista[0]} (promette, promuove o l'hai fra le cose da non dire).`
    : `Hashtag tolti: ${lista.join(', ')} (promettono, promuovono o li hai fra le cose da non dire).`;
}

export type OpzioniRifinitura = {
  sanitario: boolean;
  /** Il tema è un avviso di servizio (chiusura, ferie, orari). */
  avviso: boolean;
  /** La richiesta scritta dallo studio. */
  tema: string;
  oggi?: Date;
  /** Revisione 15: la disciplina di chi pubblica («il percorso alimentare»), per dire perché una copertina è stata cambiata. */
  disciplina?: string | null;
};

type CopiaDaRifinire = CopiaConTesti & { hook_principale?: unknown; brief?: unknown };

/**
 * Le correzioni in codice dopo la stesura, nell'ordine del server: formule da
 * venditore, copertina senza promesse, giorno della settimana e date
 * sull'immagine (avviso), frase del medico (farmaci e presidi). Restituisce la
 * copia corretta e, per ogni correzione, una frase breve in italiano
 * («Ho corretto «martedì 7 gennaio» in «giovedì 7 gennaio»…»).
 */
export function rifinisci<T extends CopiaDaRifinire>(c: T, o: OpzioniRifinitura): { copia: T; correzioni: string[]; copertinaTolta: string | null } {
  const oggi = o.oggi ?? new Date();
  const correzioni: string[] = [];
  const di = (s: string) => { if (s && !correzioni.includes(s)) correzioni.push(s); };
  let copia = c;

  // Formule da venditore («Il segreto è…», «recupero vero»).
  if (o.sanitario) {
    for (const [, t] of testiConChiave(copia)) {
      for (const x of formuleSciolteIn(t)) di(`Ho corretto «${x.da}» in «${x.a}»: era una formula da venditore.`);
    }
    copia = suOgniTesto(copia, senzaFormule);
  }

  // Copertina senza promesse né confronti.
  const cop = copertinaSenzaPromesse(copia, o.sanitario, o.tema);
  copia = cop.copia;
  if (cop.tolta && cop.messa) {
    const motivo = motivoCopertina(cop.tolta, o.sanitario, o.disciplina);
    const da = cop.fonte === 'brief' ? "un'alternativa del brief" : cop.fonte === 'titolo' ? 'il titolo del carosello' : 'una copertina scritta dal tema, senza promesse';
    di(`Copertina cambiata: «${cop.tolta}» ${motivo || 'prometteva un risultato'}; ho messo «${cop.messa}», ${da}.`);
  }

  // Avviso di servizio: giorno della settimana giusto e date sull'immagine.
  if (o.avviso) {
    const prima = copia;
    copia = suOgniTesto(copia, (t) => conGiorniGiusti(t, oggi));
    for (const x of cambiamentiFra(prima, copia)) di(`Ho corretto «${x.da}» in «${x.a}»: era il giorno della settimana sbagliato.`);
    const s0Prima = Array.isArray(copia.slides) && copia.slides[0] ? String(copia.slides[0].sottotitolo ?? '').trim() : '';
    const conDate = conDateSullImmagine(copia, o.tema);
    if (conDate !== copia) {
      const s0Dopo = Array.isArray(conDate.slides) && conDate.slides[0] ? String(conDate.slides[0].sottotitolo ?? '').trim() : '';
      di(s0Prima
        ? `Ho messo le date dell'avviso sull'immagine: il sottotitolo della copertina era «${s0Prima}», ora è «${s0Dopo}».`
        : `Ho messo le date dell'avviso sull'immagine: il sottotitolo della copertina ora è «${s0Dopo}».`);
      copia = conDate;
    }
  }

  // Farmaci e presidi: la frase fissa del medico nella caption.
  if (o.sanitario && typeof copia.caption_instagram === 'string') {
    const caption = captionConFraseMedico(copia.caption_instagram, `${o.tema}\n${testoDelCopy(copia)}`);
    if (caption !== copia.caption_instagram.trim()) di(`Il post parla di farmaci o presidi: ho aggiunto nella didascalia «${caption.includes(FRASE_MEDICO_CON_SOGGETTO) ? FRASE_MEDICO_CON_SOGGETTO : FRASE_MEDICO_FARMACI}»`);
    copia = { ...copia, caption_instagram: caption };
  }
  // Revisione v7: la stessa frase anche nell'ultima slide.
  if (o.sanitario) {
    const conFrase = ultimaSlideConFraseMedico(copia, `${o.tema}\n${testoDelCopy(copia)}`);
    if (conFrase !== copia) di(`Il post parla di farmaci o presidi: ho aggiunto nell'ultima slide «${testoDelCopy(conFrase).includes(FRASE_MEDICO_CON_SOGGETTO) ? FRASE_MEDICO_CON_SOGGETTO : FRASE_MEDICO_FARMACI}»`);
    copia = conFrase;
  }

  return { copia, correzioni, copertinaTolta: cop.tolta };
}
