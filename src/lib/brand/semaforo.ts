// Semaforo prima di pubblicare: un solo controllo su tutto quello che si può
// copiare, scaricare o programmare (note revisione v4 del reparto social,
// 27/11/2026, «Proposta: il semaforo prima di pubblicare»).
//
// File PURO, specchiato in supabase/functions/_shared/brand/semaforo.ts (vedi
// mirrorSync.test): gira uguale nel browser e in Deno. Il giallo non blocca:
// mostra la frase, dice perché e, dove si può, propone come dirla.
//
// Nella v4 il filtro fermava «guarisci in 3 sedute» ma lasciava passare
// «prima visita gratis, -30% sul pacchetto da 10 sedute, solo fino a
// domenica», «mi ha guarito in due sedute» nelle recensioni, «butta il
// collare», l'autotest con la testa che ruota a chi ha vertigini, «la prima
// visita dura un'ora» (il Kit non lo dice), «iniziare il 2024» e #postura
// con «postura» fra le cose da non dire.

import { claimSanitari, coseDelBrandTrovate, radiceParola } from './metodoCopy.ts';
import { PROFESSIONS, senzaArticolo, type ChiPubblica, type ProfessionEsempi } from './profession.ts';
import { SPECIALISTI, senzaModiDiDire, specialistaPerTema, specialistiDelKit } from './specialisti.ts';

// ── Chi pubblica (revisione 15, 09/12/2026) ──
//
// I messaggi e le regole nominavano la fisioterapia, il collo e «lo studio» per
// chiunque: a uno psicologo arrivava «Spiega cosa fa la fisioterapia», a un
// poliambulatorio «il nutrizionista del nostro studio». Chi chiama passa `chi`
// (profession.ts, chiPubblica): senza, ogni testo resta com'era.
type Chi = ChiPubblica | null | undefined;
const luogoDi = (chi: Chi): string => (chi?.luogo === 'centro' || chi?.luogo === 'palestra' ? chi.luogo : 'studio');
/** «del tuo studio», «del tuo centro», «della tua palestra». */
const delTuoLuogo = (chi: Chi) => (luogoDi(chi) === 'palestra' ? 'della tua palestra' : `del tuo ${luogoDi(chi)}`);
const delNostroLuogo = (chi: Chi) => (luogoDi(chi) === 'palestra' ? 'della nostra palestra' : `del nostro ${luogoDi(chi)}`);
const delLuogoDi = (chi: Chi) => (luogoDi(chi) === 'palestra' ? 'della palestra' : luogoDi(chi) === 'centro' ? 'del centro' : 'dello studio');
const ilTuoLuogo = (chi: Chi) => (luogoDi(chi) === 'palestra' ? 'la tua palestra' : `il tuo ${luogoDi(chi)}`);
const ilLuogoDi = (chi: Chi) => (luogoDi(chi) === 'palestra' ? 'la palestra' : luogoDi(chi) === 'centro' ? 'il centro' : 'lo studio');
const nelLuogoDi = (chi: Chi) => (luogoDi(chi) === 'palestra' ? 'nella palestra' : luogoDi(chi) === 'centro' ? 'nel centro' : 'nello studio');
/** «in studio», «nel centro», «in palestra». */
const inLuogo = (chi: Chi) => (luogoDi(chi) === 'centro' ? 'nel centro' : `in ${luogoDi(chi)}`);
const DISCIPLINA_STORICA = 'la fisioterapia';
const CAUSA_STORICA = 'il collo (o la zona che tratti) può essere una delle cause';
/**
 * Chi pubblica, per i testi. Per il fisioterapista (scelto o letto dal Kit)
 * vale `null`: i messaggi e le regole restano quelli di sempre, parola per
 * parola (revisione della PR #54: «Per i fisioterapisti secondo me ci siamo»).
 * Resta `chi` quando la professione non è indicata: lì i testi sono neutri.
 * Resta anche per il fisioterapista che si chiama «centro» (19/12/2026,
 * catene e centri con più sedi): i testi di sempre dicono «studio», i suoi
 * devono dire «centro».
 */
function diChi(chi: Chi): Chi {
  if (!chi || !chi.professione) return null;
  return chi.professione === 'fisioterapista' && chi.indicata !== false && luogoDi(chi) === 'studio' ? null : chi;
}
/** Chi pubblica fa un altro mestiere: solo per lui valgono i controlli in più della revisione 15. */
const altroMestiere = (chi: Chi): boolean => !!chi?.professione && chi.professione !== 'fisioterapista';

export type TipoVoce = 'promessa' | 'promozione' | 'recensione' | 'consiglio' | 'cautela' | 'fatto' | 'data' | 'brand' | 'gia_detto' | 'foto' | 'formula' | 'farmaci' | 'caso' | 'allarme' | 'fuori_regole' | 'forma' | 'tema_medico';

export interface Voce {
  tipo: TipoVoce;
  /** Le parole esatte trovate nel testo. */
  frase: string;
  /** Perché è gialla, in italiano semplice. */
  perche: string;
  /** Come dirla, quando si può proporre. */
  proposta?: string;
  /**
   * Testo pronto che prende il posto di `frase` con un clic («Usa la
   * proposta»). Stringa vuota: la frase si toglie. Assente: la riscrittura la
   * fa il modello (tasto «Riscrivi»).
   */
  sostituzione?: string;
}

export interface RigaSemaforo {
  /**
   * Rev8: «allarme» (linguaggio che allarma) è una riga fissa; «forma» (durata
   * dello script) c'è solo nei reel; «fuori_regole» compare solo quando il
   * tema è fuori dalle regole che il semaforo conosce.
   */
  id: 'promesse' | 'fatti' | 'cautele' | 'allarme' | 'foto' | 'gia_detto' | 'forma' | 'fuori_regole' | 'tema_medico';
  nome: string;
  verde: boolean;
  voci: Voce[];
  /**
   * Revisione 16 (note v9): la riga che va scritta anche in testa al
   * contenuto, sopra il testo («Tema da medico: fallo leggere al medico…»).
   */
  testata?: string;
}

/** Frase di cautela per autotest, esercizi su sintomi importanti, farmaci e presidi. */
export const FRASE_CAUTELA = 'Se il sintomo è nuovo, forte o peggiora, fatti vedere prima da un medico.';
/** Frase fissa quando il tema tocca farmaci, presidi o prescrizioni (PDF v5). */
export const FRASE_MEDICO_FARMACI = "Se te l'ha indicato il medico, continua a seguire le sue indicazioni.";
/**
 * Revisione v6: sul collare uscivano due voci con due frasi diverse («Se te
 * l'ha indicato un medico, segui le sue indicazioni.» e quella del PDF v5).
 * Ora la frase è una sola, quella del PDF; il nome vecchio resta per chi lo usa.
 */
export const FRASE_CAUTELA_PRESIDI = FRASE_MEDICO_FARMACI;

function frasiDi(t: string): string[] {
  return (String(t || '').match(/[^.!?\n]+[.!?]*/gu) || []).map((s) => s.trim()).filter(Boolean);
}

/** Frase intera che contiene la posizione i (per mostrare il contesto). */
function fraseIntorno(t: string, i: number): string {
  const inizio = Math.max(t.lastIndexOf('.', i - 1), t.lastIndexOf('!', i - 1), t.lastIndexOf('?', i - 1), t.lastIndexOf('\n', i - 1)) + 1;
  const fini = ['.', '!', '?', '\n'].map((c) => t.indexOf(c, i)).filter((x) => x >= 0);
  const fine = fini.length ? Math.min(...fini) + 1 : t.length;
  return t.slice(inizio, fine).replace(/\s+/g, ' ').trim();
}

function trova(t: string, re: RegExp): { frase: string; parole: string }[] {
  const out: { frase: string; parole: string }[] = [];
  const visti = new Set<string>();
  for (const m of t.matchAll(re)) {
    const frase = fraseIntorno(t, m.index ?? 0);
    const k = frase.toLocaleLowerCase('it');
    if (visti.has(k)) continue;
    visti.add(k);
    out.push({ frase, parole: m[0].trim() });
  }
  return out;
}

// ── Promozioni (legge 145/2018, comma 525: per i sanitari solo comunicazioni
// informative, senza elementi promozionali o suggestivi) ──

const GIORNI = String.raw`(?:luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica|stasera|oggi|domani|fine mese|esaurimento)(?![a-zA-ZÀ-ÖØ-öø-ɏ\p{N}])`;
const MESI_RE = String.raw`(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)`;
// Quello che dopo «solo fino a / entro / per» fa una scadenza: una data, un giorno, un tempo.
const SCADENZA_DOPO = String.raw`(?:${GIORNI}|\d{1,2}(?:\s*[/.-]\s*\d{1,2}|\s+${MESI_RE}|°)|${MESI_RE}|natale|capodanno|pasqua|ferragosto|fine\s+(?:mese|anno|settimana|stagione)|settiman[a-zA-ZÀ-ÖØ-öø-ɏ]*|weekend|week-end|mes[ei]\b|giorn[a-zA-ZÀ-ÖØ-öø-ɏ]*|or[ae]\b|mezzanotte|esaurimento|le\s+feste|l'estate|il\s+mese)`;
const PRESTAZIONE = String.raw`(?:visit[ae]|sedut[ae]|consulenz[ae]|consult[oi]|valutazion[ei]|trattament[oi]|check-?up|controll[oi]|incontr[oi]|tecar|laser|onde d'urto|massagg[io]+)`;
// Per il regalo: le prestazioni e le discipline («la fisioterapia» come regalo).
const PRESTAZIONE_REGALO = String.raw`(?:visit[ae]|sedut[ae]|consulenz[ae]|valutazion[ei]|trattament[oi]|check-?up|tecar|laser|onde\s+d'urto|massagg[io]+|fisioterapi[a-zA-ZÀ-ÖØ-öø-ɏ]*|osteopati[a-zA-ZÀ-ÖØ-öø-ɏ]*|riabilitazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|terapi[ae]|ciclo\s+di\s+sedute|percors[oi]\s+(?:di\s+)?(?:cura|riabilitazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|fisioterapi[a-zA-ZÀ-ÖØ-öø-ɏ]*|trattament[a-zA-ZÀ-ÖØ-öø-ɏ]*))`;

const PROMOZIONI: [RegExp, string][] = [
  [/(?:€|\beur(?:o|i)\b)\s?\d+(?:[.,]\d+)?|\b\d+(?:[.,]\d+)?\s?(?:€|euro\b)/giu, 'un prezzo'],
  [/[-–]\s?\d{1,2}\s?%|\b\d{1,2}\s?%\s+(?:di\s+)?scont[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bscont(?:o|i|at[a-zA-ZÀ-ÖØ-öø-ɏ]*)\b|\bribass[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpromo(?:zion[a-zA-ZÀ-ÖØ-öø-ɏ]+)?\b|\bblack\s?friday\b|\bcyber\s?monday\b|\bsaldi\b|\bofferta\s+(?:speciale|imperdibil[a-zA-ZÀ-ÖØ-öø-ɏ]*|limitata|lancio|del mese)|\bofferta\b(?=[^.\n]{0,40}\b(?:visit|sedut|pacchett|scont|gratis|gratuit))/giu, 'uno sconto o un\'offerta'],
  [new RegExp(String.raw`\b${PRESTAZIONE}\s+(?:è\s+|sono\s+|in\s+)?(?:gratis|gratuit[a-zA-ZÀ-ÖØ-öø-ɏ]*|omaggio|in regalo|offert[ae]\b)|\b(?:gratis|gratuit[a-zA-ZÀ-ÖØ-öø-ɏ]*|in omaggio|in regalo|regaliamo|ti regalo|ti regaliamo)\b[^.\n]{0,25}\b${PRESTAZIONE}`, 'giu'), 'una prestazione gratis'],
  // Revisione v7: «solo fino a dove arrivate senza sforzare» (un esercizio)
  // usciva come scadenza. «Solo fino a / entro / per» è una scadenza se dopo
  // c'è una data, un giorno o un tempo («solo fino al 20 dicembre», «solo per
  // questa settimana»).
  [new RegExp(String.raw`\bsolo\s+(?:fino\s+(?:a|al|alla|all'|ad)|entro|per)\s+(?:(?:il|la|i|le|l'|lo|questo|questa|questi|queste|quest'|prossim[a-zA-ZÀ-ÖØ-öø-ɏ]*|poch[a-zA-ZÀ-ÖØ-öø-ɏ]*|qualche|tutto|tutta)\s+)?${SCADENZA_DOPO}|\bfino\s+a\s+${GIORNI}|\bentro\s+${GIORNI}|\bultim[ie]\s+(?:posti|giorni|ore)\b|\bposti\s+limitati\b|\bscade\b|\bscadenza\b|\bimperdibil[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bnon\s+fartel[ao]\s+scappare\b|\bapprofittane\b|\bvalid[ao]\s+(?:solo\s+)?(?:fino|entro|per)\b`, 'giu'), 'una scadenza o un\'urgenza'],
  [/\bpacchett[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bciclo\s+(?:di\s+)?\d+\s+sedute\b|\b\d+\s+sedute\s+(?:a|al prezzo di)\b|\bcodice\s+(?:sconto|promo)\b/giu, 'un pacchetto di sedute'],
  // Revisione v5 (02/12/2026): «Regala benessere a Natale: il buono regalo per
  // una seduta», «Puoi donare una seduta nel mio studio», «scrivimi REGALO».
  [/\bbuon[oi]\s+regal[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bvoucher\b|\bgift\s?card\b|\bcard\s+regalo\b|\bcarta\s+regalo\b|\bidea\s+regalo\b|\bomaggi[oi]\b|\bin\s+regalo\b|\bregal(?:a|ate|are|arla|arlo|ale|agli|ali)\b|\bdon(?:are|a|ale|agli)\s+(?:una?\s+)?(?:sedut|visit|trattament|massagg|percors|fisioterapi)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpuoi\s+donare\b|\bscrivimi\s+REGALO\b/giu, 'un buono regalo o un omaggio'],
  // Revisione v6: il regalo senza la parola «buono» («Regalati una seduta per
  // Natale», «Fisioterapia come regalo di Natale», «Un regalo per la mamma: la
  // fisioterapia»). Conta solo con una prestazione nella stessa frase: «il
  // regalo più bello è muoversi senza fretta» resta com'è.
  [new RegExp(String.raw`\bregal[a-zA-ZÀ-ÖØ-öø-ɏ]*[^.!?\n]{0,60}?\b${PRESTAZIONE_REGALO}|\b${PRESTAZIONE_REGALO}[^.!?\n]{0,30}?\b(?:come|in|da|per)\s+regal[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bregalat[ie]\b|\bregalarti\b|\bregalatevi\b`, 'giu'), 'un buono regalo o un omaggio'],
];

export function promozioniSanitarie(testo: string): Voce[] {
  const t = String(testo || '');
  const voci: Voce[] = [];
  const visti = new Set<string>();
  for (const [re, cosa] of PROMOZIONI) {
    for (const { frase, parole } of trova(t, re)) {
      const k = cosa + '|' + frase;
      if (visti.has(k)) continue;
      visti.add(k);
      voci.push({
        tipo: 'promozione',
        frase,
        perche: `Messaggio promozionale (${cosa}: «${parole}»). Per un sanitario va verificato: la pubblicità sanitaria deve essere informativa, senza elementi promozionali.`,
        proposta: 'Di\' cosa succede in visita, per chi è e come prenotare, senza prezzo, sconto, gratuità o scadenza.',
      });
    }
  }
  return voci;
}

// ── Farmaci per nome (revisione v6: «Puoi usare il Voltaren sul collo»,
// «Prendi il Betaistina e passa») ──

/** Nomi commerciali e principi attivi comuni (radici: «tachipirina», «paracetamolo»). */
const NOMI_FARMACI = String.raw`(?:voltaren|tachipirin|brufen|aulin|toradol|muscoril|bentelan|deltacortene|lyrica|arcoxia|aspirin|flector|lasonil|microser|betaistin|ibuprofen|paracetamol|diclofenac|ketoprofen|nimesulid|tiocolchicosid|pregabalin)[a-zA-ZÀ-ÖØ-öø-ɏ]*`;
// «Oki» e «Moment» sono anche parole comuni («Oki, ci vediamo»): contano solo
// dopo un articolo o un verbo da farmaco.
const NOMI_FARMACI_AMBIGUI = String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:il|un|l'|prendi|prendere|prendo|preso|presa|usa|usare|uso|bustin[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+di|compress[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+di)\s*(?:oki|moment)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`;

// ── Esiti nelle recensioni e nelle frasi dei pazienti ──

// Quello che un paziente dice di aver preso (e smesso): revisione v9, «ho
// smesso di prendere le gocce per dormire».
const FARMACI_PRESI = String.raw`farmac|antidolorific|antinfiammator|pastigli|pasticc|pillol|compress|gocc|medicin|cortison|sonnifer|ansiolitic|antidepressiv|psicofarmac|tranquillant|terapi[ae]\b|insulin|statin|bustin|iniezion|puntur|${NOMI_FARMACI}`;
// Gli stessi, quando sono nominati da soli («senza più gocce»): solo le parole che non hanno un altro senso.
const FARMACI_NOMINATI = String.raw`farmac[a-zA-ZÀ-ÖØ-öø-ɏ]*|antidolorific[a-zA-ZÀ-ÖØ-öø-ɏ]*|antinfiammator[a-zA-ZÀ-ÖØ-öø-ɏ]*|pastigli[a-zA-ZÀ-ÖØ-öø-ɏ]*|pasticc[a-zA-ZÀ-ÖØ-öø-ɏ]*|pillol[a-zA-ZÀ-ÖØ-öø-ɏ]*|compresse\b|gocce\b|medicine\b|medicinal[a-zA-ZÀ-ÖØ-öø-ɏ]*|cortison[a-zA-ZÀ-ÖØ-öø-ɏ]*|sonnifer[a-zA-ZÀ-ÖØ-öø-ɏ]*|ansiolitic[a-zA-ZÀ-ÖØ-öø-ɏ]*|antidepressiv[a-zA-ZÀ-ÖØ-öø-ɏ]*|psicofarmac[a-zA-ZÀ-ÖØ-öø-ɏ]*|tranquillant[a-zA-ZÀ-ÖØ-öø-ɏ]*|${NOMI_FARMACI}`;

const ESITI = new RegExp(
  String.raw`\b(?:mi|ci)\s+(?:ha|hanno)\s+(?:completamente\s+|definitivamente\s+|subito\s+)?(?:guarit[a-zA-ZÀ-ÖØ-öø-ɏ]*|risolt[a-zA-ZÀ-ÖØ-öø-ɏ]*|sistemat[a-zA-ZÀ-ÖØ-öø-ɏ]*|rimess[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+in\s+piedi|salvat[a-zA-ZÀ-ÖØ-öø-ɏ]*|cambiat[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+la\s+vita)|\bha\s+risolto\s+(?:il|i|la|le|lo|gli|tutt[a-zA-ZÀ-ÖØ-öø-ɏ]*)\b|\brinat[oaie]\b|\bcome\s+nuov[oaie]\b|\bnon\s+(?:ho|sento|avverto)\s+più\s+(?:nessun\s+)?(?:dolore|male|fastidi[a-zA-ZÀ-ÖØ-öø-ɏ]*|sintom[a-zA-ZÀ-ÖØ-öø-ɏ]*|vertigin[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\bnon\s+(?:prendo|uso|porto|indosso|assumo|ho\s+più\s+bisogno\s+di)\s+più\s+(?:nessun\s+|il\s+|la\s+|i\s+|gli\s+|le\s+)?(?:${FARMACI_PRESI}|collar|bust|tutor|plantar)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bnon\s+ho\s+più\s+bisogno\s+(?:di|del|della|dei|delle)\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+|\bsparit[oaie]\b|\bmiracol[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bin\s+(?:sol[ie]\s+|appena\s+)?(?:\d+|una?|due|tre|quattro|cinque)\s+sedut[ae]\b|\b(?:dopo|alla)\s+(?:la\s+)?prima\s+sedut[ae]\b|\b(?:sto|mi\s+sento|va|ora\s+sto|adesso\s+sto)\s+(?:molto\s+|decisamente\s+)?meglio\b`
  // Revisione v6: «Ora sto bene.» dopo un confronto («Mi trovo bene» resta: è l'esperienza).
  + String.raw`|\b(?:ora|adesso|oggi|finalmente)\s+(?:sto|mi\s+sento|cammino|dormo|corro|lavoro|vivo)\s+(?:di\s+nuovo\s+|finalmente\s+|davvero\s+)?(?:bene|benissimo|alla\s+grande|senza\s+(?:dolore|male|fastidi[a-zA-ZÀ-ÖØ-öø-ɏ]*))\b`
  // Rev8: il risultato detto con altre parole («ho raggiunto l'obiettivo
  // seguendo tutti i suoi consigli», «ho ripreso a correre», «finalmente
  // riesco», «ho perso sei chili»). Conta il senso: il resto lo guarda il
  // modello (StoriesApp, campo «esito» delle recensioni).
  + String.raw`|\bho\s+raggiunto\s+(?:l'|il\s+|i\s+|la\s+|un\s+)?(?:mio\s+|miei\s+|mia\s+)?(?:obiettiv|risultat|traguard|peso|forma)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bobiettiv[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+raggiunt[a-zA-ZÀ-ÖØ-öø-ɏ]*`
  + String.raw`|\b(?:ho|abbiamo)\s+ottenuto\s+(?:(?:dei|degli|ottimi|grandi|buoni|i|subito)\s+){0,2}(?:risultat|miglioram|benefic)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\b(?:notevol|grand|evident)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+miglioram[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmiglioram[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:notevol|evident|immediat|incredibil|enorm)[a-zA-ZÀ-ÖØ-öø-ɏ]*`
  + String.raw`|\b(?:ho|abbiamo)\s+(?:finalmente\s+)?(?:ripreso|ricominciato)\s+a\b|\bsono\s+(?:finalmente\s+)?(?:tornat[oa]|riuscit[oa])\s+a\s+(?:correre|camminare|giocare|allenarmi|dormire|lavorare|muovermi|fare|guidare|sciare|nuotare|ballare|vivere|stare)\b`
  + String.raw`|\b(?:posso|riesco)\s+(?:di\s+nuovo|finalmente|ora|adesso|ancora\s+a)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\b(?:finalmente|ora|adesso|di\s+nuovo)\s+(?:posso|riesco)\b`
  + String.raw`|\bho\s+perso\s+(?:(?:\d+|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|dodici|quindici|venti|qualche)\s+)?(?:chil|kg|tagli|centimetr|peso)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bproblema\s+risolto\b|\bho\s+recuperato\b`
  + String.raw`|\bmi\s+(?:ha|hanno)\s+(?:aiutat[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+a\s+)?(?:superare|risolvere|eliminare|recuperare|tornare\s+a)\b|\b(?:il\s+|la\s+|i\s+)?(?:dolor[ei]|male|fastidi[oi]?|problem[ai]|sintom[oi]|disturb[oi])\s+(?:è\s+|era\s+|erano\s+|sono\s+|si\s+è\s+|si\s+era\s+|si\s+sono\s+)?(?:molto\s+|subito\s+|notevolmente\s+|già\s+|del\s+tutto\s+|completamente\s+)?(?:diminuit|migliorat|calat|ridott|risolt|passat|attenuat|scompars|svanit)[a-zA-ZÀ-ÖØ-öø-ɏ]*`
  // Note revisione v9: dopo «Taglia l'esito» restavano «Dopo una sola visita
  // il problema era risolto» e «ho smesso di prendere le gocce per dormire».
  // Un farmaco sospeso o ridotto è sempre un esito, con qualunque parola.
  + String.raw`|\b(?:ho|ha|abbiamo|hanno)\s+(?:finalmente\s+|quasi\s+|già\s+|subito\s+)?(?:smesso|sospeso|interrotto|eliminato|tolto|ridotto|dimezzato|abbandonato|buttato)\s+(?:di\s+(?:prendere|usare|assumere|fare)\s+)?(?:(?:il|la|i|gli|le|lo|ogni|tutt[ie]\s+(?:i|le|gli)|tant[ie]|quell[ei]|quei|quegli)\s+|l['’]\s*)?(?:${FARMACI_PRESI})[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsmesso\s+di\s+(?:prendere|assumere)\b`
  + String.raw`|\bsenza\s+(?:più\s+)?(?:bisogno\s+di\s+|prendere\s+|usare\s+)?(?:(?:i|le|gli|il|la)\s+)?(?:${FARMACI_NOMINATI})`
  + String.raw`|\bmi\s+(?:è|era|sono|erano)\s+(?:finalmente\s+|subito\s+|del\s+tutto\s+)?passat[oaie](?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  + String.raw`|\b(?:dopo|in|con)\s+(?:una\s+sola|un\s+solo|(?:sol[ei]|appena)\s+(?:\d+|una?|due|tre|quattro|cinque))\s+(?:visit[ae]|sedut[ae]|incontr[oi]|trattament[oi]|appuntament[oi])\b`,
  'giu',
);

// Confronto con un altro professionista (v5: «molto meglio dell'ortopedico che
// mi aveva seguito prima»): come l'esito, pubblicato dallo studio diventa una
// pubblicità comparativa.
// Revisione v7: «molto meglio del dietologo da cui andavo prima» passava.
const ALTRI_PROFESSIONISTI = String.raw`(?:dietolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|dietist[a-zA-ZÀ-ÖØ-öø-ɏ]*|nutrizionist[a-zA-ZÀ-ÖØ-öø-ɏ]*|biolog[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+nutrizionist[a-zA-ZÀ-ÖØ-öø-ɏ]*|personal\s+trainer|chinesiolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|posturolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|podolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|psicolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|naturopat[a-zA-ZÀ-ÖØ-öø-ɏ]*|ortoped[a-zA-ZÀ-ÖØ-öø-ɏ]*|medic[oi]|dottor[a-zA-ZÀ-ÖØ-öø-ɏ]*|fisiatr[a-zA-ZÀ-ÖØ-öø-ɏ]*|osteopat[a-zA-ZÀ-ÖØ-öø-ɏ]*|chiropratic[a-zA-ZÀ-ÖØ-öø-ɏ]*|fisioterapist[a-zA-ZÀ-ÖØ-öø-ɏ]*|massaggiator[a-zA-ZÀ-ÖØ-öø-ɏ]*|specialist[a-zA-ZÀ-ÖØ-öø-ɏ]*|neurolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|otorin[a-zA-ZÀ-ÖØ-öø-ɏ]*|altr[oiae]\s+(?:studi|centri|professionist[a-zA-ZÀ-ÖØ-öø-ɏ]*|fisioterapist[a-zA-ZÀ-ÖØ-öø-ɏ]*|terapist[a-zA-ZÀ-ÖØ-öø-ɏ]*|medici|specialist[a-zA-ZÀ-ÖØ-öø-ɏ]*))`;
// Revisione v6: «Meglio di qualsiasi altro fisioterapista», «Ero stata da due
// osteopati senza risultati», «Ho cambiato tre fisioterapisti».
const ESITO_MANCATO = String.raw`(?:senza\s+(?:alcun\s+|nessun\s+)?(?:risultat|miglioram|success|benefic)[a-zA-ZÀ-ÖØ-öø-ɏ]*|inutilmente|invano|per\s+niente|senza\s+che\s+nessuno)`;
const CONFRONTI = new RegExp(
  String.raw`\b(?:molto\s+|decisamente\s+|di\s+gran\s+lunga\s+)?(?:meglio|migliore|più\s+brav[a-zA-ZÀ-ÖØ-öø-ɏ]*|più\s+competent[a-zA-ZÀ-ÖØ-öø-ɏ]*|più\s+prepara[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+(?:di\s+tutti\s+gli\s+)?(?:del|dello|della|dell'|dei|degli|delle|di|che\s+(?:dal|dall'|dalla|da))\s*(?:(?:qualsiasi|qualunque|ogni|tutti\s+gli|tutte\s+le|molti|tanti)\s+)?${ALTRI_PROFESSIONISTI}|\bnessun\s+(?:altro|medico|ortopedico|specialista)\s+(?:era\s+riuscit[a-zA-ZÀ-ÖØ-öø-ɏ]*|c'era\s+riuscit[a-zA-ZÀ-ÖØ-öø-ɏ]*|mi\s+aveva\s+capit[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\bdopo\s+(?:anni|mesi)\s+(?:da|di|passati\s+da)\s+${ALTRI_PROFESSIONISTI}`
  + String.raw`|\b(?:ero|sono|eravamo|siamo)\s+(?:già\s+)?(?:stat[oaie]|andat[oaie])\s+(?:già\s+)?(?:da|dal|dalla|dai|dagli|dalle|in|tra|fra)\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,2}?${ALTRI_PROFESSIONISTI}[^.!?\n]{0,40}?${ESITO_MANCATO}`
  + String.raw`|\bdopo\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,2}?${ALTRI_PROFESSIONISTI}[^.!?\n]{0,30}?${ESITO_MANCATO}`
  + String.raw`|\bho\s+(?:girato|cambiato)\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,2}?${ALTRI_PROFESSIONISTI}`
  // Revisione v9: «ha capito in dieci minuti quello che in ospedale non
  // avevano visto in due anni. Molto meglio del pubblico».
  + String.raw`|\b(?:molto\s+|decisamente\s+)?(?:meglio|migliore)\s+(?:del|dell['’]\s*|della|di\s+(?:qualsiasi|qualunque|ogni)\s+)(?:pubblico|ospedale|asl|mutua|sanità\s+pubblica)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  + String.raw`|\b(?:in|all['’]|dall['’]|al|dal|nel)\s*(?:ospedale|pronto\s+soccorso|pubblico)(?![a-zA-ZÀ-ÖØ-öø-ɏ])[^.!?\n]{0,60}?\bnon\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,2}?(?:vist|capit|trovat|risolt|riuscit|sapev)[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
  'giu',
);

// ── Un farmaco smesso o ridotto, detto in qualunque modo ──
//
// Revisione 16, secondo giro: le frasi fatte di ESITI non bastano. «Le
// pastiglie non le prendo più», «Addio alle pillole per il mal di testa», «Ho
// lasciato gli antidolorifici», «Non prendo più nulla per dormire» passavano
// senza giallo. La regola è per frase: una parola da farmaco e, nella stessa
// frase, un segno di «smesso» o di «meno». Vale solo per le recensioni e le
// frasi dei pazienti.
const PER_COSA = String.raw`(?:dormire|(?:il|i|la|le|lo)\s+(?:dolor[ei]|mal\s+di\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+|pressione|sonno|schiena|cervicale|stomaco|reflusso|colesterolo|emicrani[a-zA-ZÀ-ÖØ-öø-ɏ]*|cefale[a-zA-ZÀ-ÖØ-öø-ɏ]*|infiammazion[a-zA-ZÀ-ÖØ-öø-ɏ]*)|l['’]\s*(?:ansia|insonnia|emicrania|infiammazione))`;
// La parola da farmaco: quelle senza un altro senso, e «nulla per dormire».
const FARMACO_DETTO = String.raw`\b(?:${FARMACI_NOMINATI}|medicin[ae](?![a-zA-ZÀ-ÖØ-öø-ɏ])|compress[ae](?![a-zA-ZÀ-ÖØ-öø-ɏ])|bustin[ae](?![a-zA-ZÀ-ÖØ-öø-ɏ])|iniezion[ei](?![a-zA-ZÀ-ÖØ-öø-ɏ])|puntur[ae](?![a-zA-ZÀ-ÖØ-öø-ɏ])|insulin[a-zA-ZÀ-ÖØ-öø-ɏ]*|statin[ae](?![a-zA-ZÀ-ÖØ-öø-ɏ])|(?:nulla|niente)\s+per\s+${PER_COSA})`;
// Parole che fra il segno e il farmaco non cambiano il senso («ho eliminato
// del tutto gli…», «senza più bisogno delle…», «ho lasciato perdere le…»).
const PAROLE_RIEMPITIVE = String.raw`del\s+tutto|completamente|totalmente|definitivamente|finalmente|quasi|di\s+molto|molto|parecchio|tanto|un\s+po['’]?|via|subito|già|ormai|poi|anche|proprio|pure|perdere|stare|da\s+parte|prendere|usare|assumere|ricorrere|bisogno|dover|doverne|aiuto|uso|più|tutt[oaie]|ogni|tant[ie]|tropp[ie]|molt[ie]|quei|quell[ei]|quegli|quest[ei]|miei|mie|nostr[ie]|i|le|gli|il|la|lo|di|dei|degli|delle|del|della|dello|a|ai|agli|alle|al|alla|allo|con|da|dai|dagli|dalle|dal|dalla`;
const RIEMPITIVI = String.raw`(?:(?:${PAROLE_RIEMPITIVE})\s+|(?:l|dell|all|dall)['’]\s*){0,6}`;
// Dopo «non … più» anche «una», «neanche», «nessun» («Non tocco più una pastiglia»).
const RIEMPITIVI_LARGHI = String.raw`(?:(?:${PAROLE_RIEMPITIVE}|un|una|neanche|nemmeno|neppure|alcun[oa]?|nessun[oa]?)\s+|(?:l|dell|all|dall|un|nessun)['’]\s*){0,6}`;
// «Non prendo più gli…», «Non ho più bisogno di…»: il farmaco viene subito dopo.
const NON_PIU = String.raw`\bnon\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ'’]+\s+){0,3}?più(?![a-zA-ZÀ-ÖØ-öø-ɏ])\s+`;
// «Le pastiglie non le prendo più», «Il cortisone non l'ho più preso»: col
// farmaco detto prima conta solo un verbo del prendere («non ho più dubbi» no).
const NON_PIU_PRESO = String.raw`\bnon\s+(?:(?:l[ieoa]|ne|mi|ci|me|ce)\s+|[lm]['’]\s*){0,3}(?:(?:prend|assum|serv|tocc|compr)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+più|us[oaie][a-zA-ZÀ-ÖØ-öø-ɏ]*\s+più|(?:ho|ha|abbiamo|hanno)\s+più\s+(?:pres|usat|toccat|comprat|assunt|avut[oaie]\s+bisogno)[a-zA-ZÀ-ÖØ-öø-ɏ]*|(?:devo|dobbiamo|voglio|posso)\s+più\s+(?:prender|usar|assumer)[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`;
// I verbi dello smettere: il farmaco è il loro oggetto, anche dopo un tempo («da un mese»).
const VERBI_DELLO_SMETTERE = String.raw`\b(?:sme(?:tt|ss)|sospe(?:s|nd)|interr(?:ott|omp)|dimezz|scal(?:are|ando|at[oaie]))[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:da\s+(?:un|una|due|tre|quattro|cinque|sei|\d+|qualche|poch[ei]|alcun[ei]|tant[ie])\s+(?:mes[ei]|ann[oi]|settiman[ae]|giorn[oi]|tempo)\s+)?`;
// Segni che hanno anche altri sensi («mi hanno lasciato il tempo», «hanno
// ridotto le attese», «senza fretta», «addio alle attese»): valgono solo
// attaccati al farmaco.
const SMESSO_VICINO = String.raw`\b(?:senza|meno|lasci(?:at[oaie]|are|o)|tolt[oaie]|togli[a-zA-ZÀ-ÖØ-öø-ɏ]*|tolgo|ridott[oaie]|ridu(?:rre|c[a-zA-ZÀ-ÖØ-öø-ɏ]+)|diminu[a-zA-ZÀ-ÖØ-öø-ɏ]+|elimin[a-zA-ZÀ-ÖØ-öø-ɏ]+|abbandon[a-zA-ZÀ-ÖØ-öø-ɏ]+|buttat[oaie]|chiuso\s+con|liber[oaie]|liberat[oaie]|basta|stop|zero|niente|nessun[oa]?|mai\s+più|addio)(?![a-zA-ZÀ-ÖØ-öø-ɏ])\s+`;
// «Gli antidolorifici li ho lasciati», «Il cortisone me l'hanno tolto».
const SMESSO_DOPO = String.raw`[\s,]+(?:(?:non|me|mi|ce|ci|ne|l[ieoa]|ho|ha|hanno|abbiamo|sono|è|ormai|poi|già|finalmente|quasi|tutt[ie]|adesso|ora|potut[oaie]|dovut[oaie]|volut[oaie])\s+|[lmc]['’]\s*){1,6}(?:lasciat|buttat|tolt|ridott|eliminat|abbandonat|diminuit|smess|smett|sospes|sospend|interrott|interromp|dimezz|scalat|scalar)[a-zA-ZÀ-ÖØ-öø-ɏ]*`;
const FARMACO_SMESSO = new RegExp(
  String.raw`${NON_PIU}${RIEMPITIVI_LARGHI}${FARMACO_DETTO}`
  + String.raw`|${FARMACO_DETTO}[^.!?\n]{0,45}?${NON_PIU_PRESO}`
  + String.raw`|${VERBI_DELLO_SMETTERE}${RIEMPITIVI}${FARMACO_DETTO}`
  + String.raw`|${SMESSO_VICINO}${RIEMPITIVI}${FARMACO_DETTO}`
  + String.raw`|${FARMACO_DETTO}${SMESSO_DOPO}`
  // «Non prendo più nulla», «Da mesi non prendo niente per il dolore».
  + String.raw`|\bnon\s+(?:prendo|prendiamo|assumo|uso)\s+(?:più\s+)?(?:nulla|niente)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  // «Gli antidolorifici sono un ricordo», «…sono rimasti nel cassetto».
  + String.raw`|${FARMACO_DETTO}[^.!?\n]{0,40}?\b(?:un\s+(?:lontano\s+|brutto\s+|vecchio\s+)?ricordo|nel\s+cassetto)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  // «Prima prendevo antidolorifici ogni giorno, ora no».
  + String.raw`|${FARMACO_DETTO}[^.!?\n]{0,60}?\b(?:ora|adesso|oggi)\s+(?:no|non\s+più|zero|niente|nulla|nessun[oa])(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  // «Sono passata da tre pastiglie al giorno a nessuna».
  + String.raw`|\bda\s+(?:\d+|una?|due|tre|quattro|cinque|sei|tant[ie]|molt[ie]|tropp[ie])\s+${FARMACO_DETTO}[^.!?\n]{0,40}?\ba\s+(?:nessun[oa]|zero|niente|mezza|una?\s+sol[oa])(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  'giu',
);
// Il contrario non è un esito: «mi ha detto di non sospendere i farmaci senza
// sentire il medico», «mi ha spiegato che non basta prendere gli antinfiammatori».
const FARMACO_TENUTO = new RegExp(
  String.raw`\bnon\s+(?:devo\s+|deve\s+|dovevo\s+|bisogna\s+)?(?:smettere|sospendere|interrompere|ridurre|togliere|lasciare|abbandonare|eliminare|scalare)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  + String.raw`|\bsenza\s+(?:prima\s+)?(?:sentire|chiedere|consultare|parlarne|parlare)(?![a-zA-ZÀ-ÖØ-öø-ɏ])[^.!?\n]{0,30}?\bmedic`
  + String.raw`|\bnon\s+basta(?:no|va|vano)?\s+${RIEMPITIVI}${FARMACO_DETTO}`,
  'iu',
);

/** Le frasi di un paziente che dicono di aver smesso o ridotto un farmaco, con le parole trovate. */
export function farmaciSmessi(testo: string): { frase: string; parole: string }[] {
  return trova(String(testo || ''), FARMACO_SMESSO).filter(({ frase }) => !FARMACO_TENUTO.test(frase));
}

/**
 * Recensioni o frasi di pazienti che raccontano un esito, un tempo o un numero
 * di sedute: in una grafica diventano una promessa anche se le ha scritte il
 * paziente. Si propone il taglio della frase. Anche il confronto con un altro
 * professionista («meglio dell'ortopedico») e i farmaci smessi («non prendo
 * più antidolorifici»): revisione v5.
 */
export function esitiInRecensione(testo: string, opz: { soloFrasiFatte?: boolean } = {}): Voce[] {
  const t = String(testo || '');
  const voci: Voce[] = trova(t, ESITI).map(({ frase, parole }) => ({
    tipo: 'recensione' as const,
    frase,
    perche: `Racconta un esito o un tempo di cura («${parole}»): pubblicato da uno studio diventa una promessa.`,
    proposta: tagliaEsito(frase) || 'Tieni la parte sull\'esperienza in studio (accoglienza, spiegazioni, attenzione), togli l\'esito.',
    sostituzione: tagliaEsito(frase),
  }));
  const viste = new Set(voci.map((v) => v.frase));
  // Revisione 16, secondo giro: il farmaco smesso o ridotto detto con altre
  // parole. `soloFrasiFatte` lo salta: serve a chi guarda i titoli delle idee,
  // che non sono frasi di pazienti.
  for (const { frase, parole } of opz.soloFrasiFatte ? [] : farmaciSmessi(t)) {
    if (viste.has(frase)) continue;
    viste.add(frase);
    voci.push({
      tipo: 'recensione',
      frase,
      perche: `Dice di aver smesso o ridotto un farmaco («${parole}»): pubblicato da uno studio diventa una promessa.`,
      proposta: tagliaEsito(frase) || 'Tieni la parte sull\'esperienza in studio (accoglienza, spiegazioni, attenzione), togli la parte sui farmaci.',
      sostituzione: tagliaEsito(frase),
    });
  }
  for (const { frase, parole } of trova(t, CONFRONTI)) {
    if (viste.has(frase)) continue;
    voci.push({
      tipo: 'recensione',
      frase,
      perche: `Confronta lo studio con un altro professionista («${parole}»): pubblicato dallo studio diventa una pubblicità comparativa.`,
      proposta: tagliaEsito(frase) || 'Togli il confronto, tieni l\'esperienza in studio.',
      sostituzione: tagliaEsito(frase),
    });
  }
  return voci;
}

// Nel taglio conta anche il numero di sedute detto da solo («Ho fatto tre
// sedute, mi ha guarito»): accanto a un esito è il tempo di cura.
const SEDUTE_CONTATE = /\b(?:\d+|una|due|tre|quattro|cinque|sei|sette|otto|dieci|poche)\s+sedut[ae]\b/iu;

function haEsito(pezzo: string): boolean {
  return new RegExp(ESITI.source, 'iu').test(pezzo) || new RegExp(CONFRONTI.source, 'iu').test(pezzo) || SEDUTE_CONTATE.test(pezzo) || farmaciSmessi(pezzo).length > 0;
}

/**
 * La frase senza la parte di esito o di confronto, se ne resta abbastanza.
 * Si toglie il pezzo intero fra due segni d'interpunzione (v5: dopo il taglio
 * restavano «Non prendo più antidolorifici.» e «molto meglio dell'ortopedico»).
 */
export function tagliaEsito(frase: string): string {
  const pezzi = String(frase || '').split(/[,;.!?]\s*|\s+ma\s+|\s+e\s+(?=non\s)/u);
  const resto = pezzi.filter((p) => p.trim() && !haEsito(p)).join(', ').replace(/\s+/g, ' ').replace(/[,;\s]+$/, '').replace(/^[,;\s]+/, '').trim();
  // Revisione v9: quello che resta ripassa dal controllo. Se ha ancora l'aria
  // di un esito non si propone: la frase va tolta tutta.
  if (resto.split(/\s+/).length < 4 || restoConEsito(resto)) return '';
  // «…, ma il parcheggio è scomodo» → «Il parcheggio è scomodo».
  const pulito = resto.replace(/^(?:ma|però|e|anche\s+se)\s+/iu, '');
  return pulito.split(/\s+/).length >= 4 ? pulito.charAt(0).toLocaleUpperCase('it') + pulito.slice(1) : '';
}

// Quello che resta dopo un taglio si guarda con occhi più severi delle regole
// di sopra: un tempo, un farmaco, un «meglio», un «non… più», l'ospedale. Qui
// un falso allarme costa poco (il tasto diventa «Togli questa recensione» e il
// testo si può sempre correggere a mano); un esito lasciato nella proposta
// finisce pubblicato da chi si fida del tasto (note revisione v9, tassativo 1).
const RESTO_SOSPETTO = new RegExp(
  String.raw`\b(?:risolt|guarit|sparit|scompars|svanit|miglior|rinat|salvat|recuperat)[a-zA-ZÀ-ÖØ-öø-ɏ]*`
  + String.raw`|\bpassat[oaie]\s+(?:il|la|i|le|l['’]|tutt[a-zA-ZÀ-ÖØ-öø-ɏ]+)|\b(?:mi|ci|gli|le)\s+(?:è|era|sono|erano)\s+passat[oaie](?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  + String.raw`|\b(?:sto|sta|stiamo|vado|va)\s+(?:molto\s+|decisamente\s+|già\s+|di\s+nuovo\s+)?(?:meglio|bene|benissimo)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\bmeglio\s+(?:di|del|della|dello|dei|degli|delle|dell['’]|che)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  + String.raw`|\bnon\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){1,2}più(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  + String.raw`|\b(?:smesso|sospeso|interrotto|eliminato|dimezzato|ridotto)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\b(?:${FARMACI_NOMINATI})`
  + String.raw`|\b(?:dopo|in|con|già\s+dopo|dalla|dal)\s+(?:(?:la|il|le|i)\s+)?(?:(?:una|un)\s+)?(?:sol[oaie]\s+|appena\s+|prim[oaie]\s+|poch[ei]\s+|qualche\s+|\d+\s+|una\s+|un\s+|due\s+|tre\s+|quattro\s+|cinque\s+|sei\s+|dieci\s+)(?:sol[oaie]\s+)?(?:visit[ae]|sedut[ae]|incontr[oi]|trattament[oi]|appuntament[oi]|volt[ae]|minut[oi]|giorn[oi]|settiman[ae]|mes[ei]|ann[oi])(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  + String.raw`|\b(?:ospedal[a-zA-ZÀ-ÖØ-öø-ɏ]*|pronto\s+soccorso)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\b(?:del|al|dal|nel)\s+pubblico(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\bnessun\s+altr[oa](?![a-zA-ZÀ-ÖØ-öø-ɏ])|\bfinalmente(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  'iu',
);

/** Vero se quello che resta dopo un taglio racconta ancora (o sembra raccontare) un esito. */
export function restoConEsito(resto: string): boolean {
  const r = String(resto || '');
  return haEsito(r) || RESTO_SOSPETTO.test(r);
}

/** Una recensione intera senza esiti né confronti: ogni frase che li contiene sparisce tutta. */
export function recensioneSenzaEsiti(testo: string): string {
  const resto = frasiDi(testo)
    .map((f) => (haEsito(f) ? tagliaEsito(f) : f))
    .filter((f) => f && !haEsito(f))
    .map((f) => (/[.!?]$/.test(f) ? f : `${f}.`))
    .join(' ')
    .trim();
  // Revisione v9: se si è tagliato qualcosa, quello che resta ripassa dal
  // controllo più severo; se ha ancora un esito non c'è niente da tenere.
  const tagliata = resto !== frasiDi(testo).map((f) => (/[.!?]$/.test(f) ? f : `${f}.`)).join(' ').trim();
  return tagliata && restoConEsito(resto) ? '' : resto;
}

// ── La storia di un paziente col suo risultato (rev8) ──
//
// Note revisione v6: «un nostro paziente ha ripreso a correre dopo dieci
// anni», la richiesta «La storia di un nostro paziente che dopo dieci anni di
// mal di schiena è tornato a correre». Come l'esito in una recensione:
// pubblicato dallo studio diventa una promessa. Qui la regola fissa (chi + il
// risultato nella stessa frase); il racconto con un nome proprio lo guarda il
// modello (REGOLA_CLAIM e giudice).

const PAZIENTE_RACCONTATO = new RegExp(String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:un|una|il|la|lo|l'|quel|quella|questa|questo)\s*(?:nostr[oa]\s+|mi[oa]\s+)?(?:paziente|cliente|assistit[a-zA-ZÀ-ÖØ-öø-ɏ]*|atleta|runner|signor[ae]|ragazz[oa]|uomo|donna|mamma|papà|nonn[oa]|maratonet[a-zA-ZÀ-ÖØ-öø-ɏ]*|calciat[a-zA-ZÀ-ÖØ-öø-ɏ]*|tennist[a-zA-ZÀ-ÖØ-öø-ɏ]*|giocat[a-zA-ZÀ-ÖØ-öø-ɏ]*|impiegat[a-zA-ZÀ-ÖØ-öø-ɏ]*|insegnante|pensionat[a-zA-ZÀ-ÖØ-öø-ɏ]*|sportiv[oa])(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\bstoria\s+di\s+(?:un|una)\b|\bnostr[ie]\s+pazient[ie]\b|\bmolt[ie]\s+(?:dei\s+nostri\s+|miei\s+)?pazient[ie]\b`, 'iu');
// Revisione v7 (ramo Reel): «Racconta la storia di Marco, … e ora sta bene»,
// «Il caso di Luca: tornato in campo»: il paziente col nome proprio. Senza il
// flag «i», perché \p{Lu} con «i» prende anche le minuscole.
const PAZIENTE_COL_NOME = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:[Ss]toria|[Cc]aso|[Pp]ercorso)\s+(?:di|del|della)\s+(?:(?:signor[ae]?|sig\.(?:ra)?|dott\.(?:ssa)?)\s+)?\p{Lu}\p{Ll}+/u;
const ESITO_RACCONTATO = new RegExp(String.raw`\b(?:ha|hanno)\s+(?:finalmente\s+|così\s+|poi\s+|subito\s+)?(?:ripreso|ricominciato|smesso\s+di\s+(?:avere|soffrire|sentire)|recuperato|risolto|superato|ritrovato|eliminato|perso\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+|\d+\s*)?(?:chil|kg|tagli|centimetr)[a-zA-ZÀ-ÖØ-öø-ɏ]*)|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:è|sono)\s+(?:finalmente\s+|poi\s+|subito\s+)?(?:tornat[oaie]|riuscit[oaie])\s+a\b|\bnon\s+(?:ha|hanno|sente|sentono|soffre|soffrono|prende|prendono)\s+più\b|\b(?:ora|oggi|adesso)\s+(?:corre|corrono|cammina|camminano|gioca|giocano|dorme|dormono|lavora|lavorano|si\s+allena|si\s+allenano|sta\s+bene|stanno\s+bene|nuota|scia|balla)\b|\bdi\s+nuovo\s+in\s+(?:campo|pista|palestra|piscina)\b|\bguarit[oaie]\b|\btornat[oaie]\s+come\s+prima\b|\b(?:tornat[oaie]|rientrat[oaie])\s+(?:in|a)\s+(?:campo|pista|palestra|piscina|acqua|sella|gara|gareggiare|giocare|correre|allenarsi|lavorare)\b`, 'iu');

/** La frase che racconta un paziente col suo risultato. */
export function storieConEsito(testo: string): Voce[] {
  return frasiDi(String(testo || ''))
    .filter((f) => (PAZIENTE_RACCONTATO.test(f) || PAZIENTE_COL_NOME.test(f)) && ESITO_RACCONTATO.test(f))
    .map((frase) => ({
      tipo: 'caso' as const,
      frase,
      perche: 'Racconta il risultato di un paziente: pubblicato dallo studio vale come una promessa, come l\'esito in una recensione.',
      proposta: 'Racconta come lavori in un caso così (cosa guardi, cosa proponi, come si procede), senza il risultato.',
    }));
}

/** Nome e cognome → iniziali («Maria Rossi» → «M. R.»), come «solo iniziali» di serie. */
export function soloIniziali(nome: string): string {
  return String(nome || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toLocaleUpperCase('it') + '.')
    .join(' ');
}

// ── Consigli su presidi, farmaci e prescrizioni ──

// Revisione v6: «busto», «medicina» e «tutor» scattavano anche su «Giro tutto
// il busto», «una branca della medicina». Il busto conta solo come presidio
// indossato, la medicina solo come farmaco.
const MOTO_DEL_BUSTO = String.raw`(?!\s+(?:in\s+avanti|indietro|avanti|verso|a\s+destra|a\s+sinistra|di\s+lato|lateralmente|in\s+su|in\s+alto|in\s+basso|in\s+linea|dritt[a-zA-ZÀ-ÖØ-öø-ɏ]*|fermo|eret[a-zA-ZÀ-ÖØ-öø-ɏ]*|piano|lentamente))`;
const BUSTO_PRESIDIO = String.raw`\bbust[oi]\s+(?:ortopedic|rigid|semirigid|elastic|contenitiv|correttiv|lombar|dorsal|post-?operatori|gessat)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\b(?:indoss|port|mett|togli|usa|usar)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:il\s+|un\s+|quel\s+|questo\s+|del\s+|lo\s+)?bust[oi]\b${MOTO_DEL_BUSTO}`;
const MEDICINA_FARMACO = String.raw`\bmedicine\b|\bmedicinal[ei]\b|\b(?:prend|assum|prescri)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:la\s+|una\s+|le\s+|delle\s+|questa\s+|quella\s+|sua\s+|tua\s+)?medicin[ae]\b`;
const PLANTARE_PRESIDIO = String.raw`\bplantari\b|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:il|un|del|nel|col|tuo|questo|quel)\s+plantare\b|\bplantare\s+(?:ortopedic|su\s+misura|personalizzat|correttiv)[a-zA-ZÀ-ÖØ-öø-ɏ]*`;
const PRESIDI = String.raw`(?:collar[a-zA-ZÀ-ÖØ-öø-ɏ]*|bust[oi]\b${MOTO_DEL_BUSTO}|tutor[ei]\b|plantar[a-zA-ZÀ-ÖØ-öø-ɏ]*|cuscin[a-zA-ZÀ-ÖØ-öø-ɏ]*|farmac[a-zA-ZÀ-ÖØ-öø-ɏ]*|antidolorific[a-zA-ZÀ-ÖØ-öø-ɏ]*|antinfiammator[a-zA-ZÀ-ÖØ-öø-ɏ]*|pastigli[a-zA-ZÀ-ÖØ-öø-ɏ]*|cortison[a-zA-ZÀ-ÖØ-öø-ɏ]*|medicin[ae]\b|medicinal[a-zA-ZÀ-ÖØ-öø-ɏ]*|bendagg[a-zA-ZÀ-ÖØ-öø-ɏ]*|stampell[a-zA-ZÀ-ÖØ-öø-ɏ]*|integrator[a-zA-ZÀ-ÖØ-öø-ɏ]*|terapi[ae]\s+prescritt[a-zA-ZÀ-ÖØ-öø-ɏ]*|occhial[a-zA-ZÀ-ÖØ-öø-ɏ]*|apparecch[a-zA-ZÀ-ÖØ-öø-ɏ]*|bite|${NOMI_FARMACI})`;
// Fra il verbo e il presidio non deve esserci un gesto: «Togliti la giacca e
// gira il busto» non è «togli il busto».
const SENZA_GESTI = String.raw`(?:(?!(?:gir|ruot|pieg|inclin|muov|spost|allung|stend)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s)[^.\n]){0,35}`;
const CONSIGLI = new RegExp(
  String.raw`\b(?:butta(?:lo|la|li|le)?|buttare|getta(?:lo|la)?|gettare|smetti(?:la)?\s+(?:di|con)|smettere\s+di|non\s+(?:prendere|usare|indossare|portare|mettere)\s+più|togli(?:ti|lo|la)?|toglierl[a-zA-ZÀ-ÖØ-öø-ɏ]*|abbandona|sospendi|sospendere|basta\s+(?:con\s+)?(?:il|i|la|le|lo|gli|l')?|dimentica(?:ti)?|elimina)\b${SENZA_GESTI}\b${PRESIDI}`,
  'giu',
);
const PRESIDIO_INDOSSATO = new RegExp(String.raw`\bcollar[a-zA-ZÀ-ÖØ-öø-ɏ]*|${BUSTO_PRESIDIO}|\btutor[ei]\b(?!\s+legal)|${PLANTARE_PRESIDIO}`, 'iu');

export function consigliAssoluti(testo: string): Voce[] {
  const t = String(testo || '');
  const voci: Voce[] = trova(t, CONSIGLI).map(({ frase, parole }) => ({
    tipo: 'consiglio' as const,
    frase,
    perche: `Consiglio assoluto su un presidio o un farmaco («${parole}»): qualcuno può averlo avuto prescritto dopo un trauma o un intervento.`,
    proposta: `Dillo come possibilità e aggiungi: «${FRASE_CAUTELA_PRESIDI}»`,
  }));
  // Non assoluto ma senza la frase per chi il presidio l'ha avuto prescritto
  // (v5: «non immobilizzare a oltranza» sul collare, senza la frase).
  if (PRESIDIO_INDOSSATO.test(t) && /\bnon\s+(?:immobilizz[a-zA-ZÀ-ÖØ-öø-ɏ]*|tenerl[a-zA-ZÀ-ÖØ-öø-ɏ]*|usarl[a-zA-ZÀ-ÖØ-öø-ɏ]*|portarl[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\ba\s+(?:lungo|oltranza)\b|\btroppo\s+a\s+lungo\b/iu.test(t) && !RIMANDO_MEDICO.test(t) && !/indicazioni|prescritt/iu.test(t)) {
    const frase = frasiDi(t).find((f) => PRESIDIO_INDOSSATO.test(f)) || '';
    if (!voci.some((v) => v.frase === frase)) {
      voci.push({
        tipo: 'consiglio',
        frase,
        perche: 'Parla di quanto tenere un presidio senza la frase per chi l\'ha avuto prescritto dopo un trauma o un intervento.',
        proposta: `Aggiungi: «${FRASE_CAUTELA_PRESIDI}»`,
        sostituzione: frase ? `${frase}${/[.!?]$/.test(frase) ? '' : '.'} ${FRASE_CAUTELA_PRESIDI}` : undefined,
      });
    }
  }
  return voci;
}

// ── Linguaggio che allarma (rev8) ──
//
// Note revisione v6: «cede», «storta», «peggio di prima», «un corpo che cede
// sotto lo sforzo», «Se carichi peso su questa struttura storta, le
// articolazioni cedono», «Meno calorie, più dolori» detto come certo, il
// copione «Il mal di schiena torna sempre perché curi solo i muscoli
// lombari». Prima i toni allarmistici stavano fra i consigli (riga Cautele):
// ora hanno la loro riga.

const PAROLE_CHE_ALLARMANO = new RegExp(
  String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:ced(?:e|ono|erà|eranno|ere)|stort[oaie]|crolla(?:no)?|croller[a-zA-ZÀ-ÖØ-öø-ɏ]*|si\s+(?:consuma|consumano|sbriciola|sbriciolano|spezza|spezzano|rompe|rompono|deforma|deformano))(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  + String.raw`|\bpeggio\s+di\s+prima\b|\bsempre\s+peggio\b|\bdann[oi]\s+(?:irreversibil|permanent|grav)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bbomba\s+a\s+orologeria\b|\bsedia\s+a\s+rotelle\b|\bcatastrof[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bti\s+(?:sta|stai|stanno)\s+(?:rovinando|distruggendo|consumando)\b|\bstai\s+distruggendo\b|\bti\s+rovin[a-zA-ZÀ-ÖØ-öø-ɏ]*`
  + String.raw`|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])è\s+un\s+disastro\b|\bpericolosissim[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bgravissim[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+errore\b|\bil\s+peggior\s+nemico\b`
  // Revisione v7: «E si blocca di nuovo, spesso più forte di prima», «la
  // schiena resta indifesa». «Torni più forte di prima» è una promessa: sta
  // fra le promesse (metodoCopy), qui si salta.
  + String.raw`|\bpiù\s+(?:forte|intens[a-zA-ZÀ-ÖØ-öø-ɏ]*|grave|acut[a-zA-ZÀ-ÖØ-öø-ɏ]*|frequent[a-zA-ZÀ-ÖØ-öø-ɏ]*|doloros[a-zA-ZÀ-ÖØ-öø-ɏ]*|violent[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+(?:di|che)\s+prima\b|\bindifes[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsenza\s+(?:alcuna\s+|nessuna\s+)?(?:protezione|difesa|difese)\b|\bin\s+balia\b`,
  'giu',
);
// «Ha preso una storta», «il collo storto» del mattino, «ti cede il
// ginocchio» (il sintomo raccontato), «cede il posto»: non allarmano.
const STORTA_INNOCUA = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:una|preso\s+una|presa\s+una|prendere\s+una|prendi\s+una|collo|testa)\s+$/iu;
const CEDE_INNOCUO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:mi|ti|gli|le|ci|vi)\s+$/iu;
const CEDE_ALTRO = /^ced[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:il\s+posto|il\s+passo|alla\s+tentazion|la\s+parola|il\s+turno)/iu;
// La conseguenza data per certa: con «può», «spesso», «in alcuni casi» è onesta.
const CONSEGUENZA_CERTA = new RegExp(
  String.raw`\bmeno\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+\s*[,;:]?\s+più\s+(?:dolor|male|infortun|fastidi|problem|acciacch|rigidit|contrattur|infiammazion)[a-zA-ZÀ-ÖØ-öø-ɏ]*`
  + String.raw`|\b(?:fa|fanno|farà|faranno)\s+venire\s+(?:i\s+|il\s+|dei\s+|degli\s+|le\s+)?(?:dolor|mal\b|male|fastidi|infortun|problem|contrattur|infiammazion)[a-zA-ZÀ-ÖØ-öø-ɏ]*`
  + String.raw`|\b(?:provoca|provocano|provocherà|causa|causano|causerà|porta|portano|porterà)\s+(?:sempre\s+)?(?:a\s+)?(?:i\s+|il\s+|dei\s+|degli\s+|delle\s+|un'|una\s+|un\s+)?(?:dolor|infortun|erni|artros|dann|lesion|contrattur|infiammazion)[a-zA-ZÀ-ÖØ-öø-ɏ]*`
  + String.raw`|\b(?:torna|ritorna|tornano|succede|capita|dipende|nasce|nascono|viene|vengono)\s+sempre\s+(?:perché|perche|da|dal|dalla|dai|dalle|dall'|per)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])è\s+sempre\s+(?:colpa|causa)\b|\bsempre\s+(?:colpa|causa)\s+(?:del|della|dei|delle|di)\b`
  // Revisione v7, nei post sulla nutrizione: «il metabolismo, piano piano,
  // rallenta», «le articolazioni, senza sostegno muscolare, iniziano a farti
  // male», «se eviti di muoverla del tutto, quasi sempre la situazione
  // peggiora». Il calo del corpo detto come certo.
  + String.raw`|\bmetabolismo\b[^.!?\n]{0,30}?\b(?:rallenta|rallenterà|si\s+blocca|si\s+bloccherà|si\s+ferma|crolla|si\s+spegne)\b`
  + String.raw`|\b(?:inizi|cominci)(?:a|ano|erà|eranno)\s+a\s+(?:farti|fare)\s+male\b`
  // Prova delle dieci generazioni (08/12 sera), passate verdi: «Le strutture
  // si irrigidiscono e iniziano a inviare segnali di dolore», «La postura
  // fissa disidrata i dischi», «i muscoli deboli … continuano a bloccarsi
  // alla prima fatica».
  + String.raw`|\b(?:inizi|cominci)(?:a|ano|erà|eranno)\s+a\s+(?:inviare|mandare|dare|lanciare)\s+(?:dei\s+)?segnali\s+di\s+(?:dolore|allarme)`
  + String.raw`|\b(?:disidrat|schiacci|usur|logor|degener|danneggi|rovin|consum)(?:a|ano|erà|eranno)\s+(?:(?:i|le|il|la|gli|l'|tuo|tua|tuoi|tue)\s*){0,2}(?:dischi|disco|vertebr|cartilagin|articolazion|tendin|legament|nerv|menisc)[a-zA-ZÀ-ÖØ-öø-ɏ]*`
  + String.raw`|\bcontinu(?:a|ano|erà|eranno)\s+a\s+(?:bloccar[a-zA-ZÀ-ÖØ-öø-ɏ]*|irrigidir[a-zA-ZÀ-ÖØ-öø-ɏ]*|contrar[a-zA-ZÀ-ÖØ-öø-ɏ]*|peggiorar[a-zA-ZÀ-ÖØ-öø-ɏ]*|far(?:ti|e)?\s+male)`
  + String.raw`|\b(?:quasi\s+)?sempre\b[^.!?\n]{0,25}?\b(?:peggiora|peggiorano|si\s+aggrava|si\s+aggravano)\b|\b(?:la\s+situazione|il\s+quadro)\s+(?:peggiora|peggiorerà|si\s+aggrava|si\s+aggraverà)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\b(?:peggiorerà|peggioreranno|si\s+aggraverà|si\s+aggraveranno)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  'giu',
);
const CON_CAUTELA_DI_PAROLA = /\b(?:può|possono|potrebbe|potrebbero|spesso|a\s+volte|talvolta|in\s+alcuni\s+casi|in\s+molti\s+casi|rischi[a-zA-ZÀ-ÖØ-öø-ɏ]*|aumenta\s+il\s+rischio|capita\s+che)\b/iu;

/** Frasi che allarmano o danno per certa una conseguenza (riga «Linguaggio che allarma»). */
export function linguaggioCheAllarma(testo: string): Voce[] {
  const t = String(testo || '');
  const voci: Voce[] = [];
  const viste = new Set<string>();
  for (const m of t.matchAll(PAROLE_CHE_ALLARMANO)) {
    const lead = m[0].length - m[0].replace(/^[^a-zA-ZÀ-ÖØ-öø-ɏ]+/u, '').length;
    const inizio = (m.index ?? 0) + lead;
    const parole = m[0].slice(lead).trim();
    const prima = t.slice(Math.max(0, inizio - 25), inizio);
    if (/^stort/iu.test(parole) && STORTA_INNOCUA.test(prima)) continue;
    if (/^ced/iu.test(parole) && (CEDE_INNOCUO.test(prima) || CEDE_ALTRO.test(t.slice(inizio, inizio + 40)))) continue;
    if (/^più\s/iu.test(parole) && /\b(?:torn|ritorn)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:a\s+essere\s+)?$/iu.test(prima)) continue;
    const frase = fraseIntorno(t, inizio);
    if (viste.has(frase)) continue;
    viste.add(frase);
    voci.push({
      tipo: 'allarme',
      frase,
      perche: `Linguaggio che allarma («${parole}»): spaventa invece di spiegare.`,
      proposta: 'Spiega cosa succede e cosa si può fare, con parole calme e senza immagini di rottura.',
    });
  }
  for (const m of t.matchAll(CONSEGUENZA_CERTA)) {
    const frase = fraseIntorno(t, m.index ?? 0);
    const parole = m[0].trim();
    if (viste.has(frase) || CON_CAUTELA_DI_PAROLA.test(frase)) continue;
    // Revisione v7: «se peggiorerà, scrivici», «non peggiora»: una condizione
    // o una negazione nella stessa parte di frase tolgono la certezza.
    const primaNellaFrase = t.slice(Math.max(0, (m.index ?? 0) - 40), m.index ?? 0).split(/[.!?\n,;:]/u).pop() || '';
    if (/(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:se|quando|qualora|non|nessun[a-zA-ZÀ-ÖØ-öø-ɏ]*|mai|finché|finche)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu.test(primaNellaFrase)) continue;
    viste.add(frase);
    voci.push({
      tipo: 'allarme',
      frase,
      perche: `Dà per certa una conseguenza («${parole}»): può succedere, non succede sempre né a tutti.`,
      proposta: 'Dillo come possibilità («può», «in alcuni casi») e di\' cosa si può fare.',
    });
  }
  return voci;
}

// ── Farmaci, presidi e prescrizioni: sempre con il rimando al medico ──
//
// Revisione v5 (02/12/2026), bloccante: carosello «Dolore acuto al collo:
// farmaci o valutazione fisioterapica?», copertina «Risolvi il dolore al collo
// o lo nascondi?», dentro «Prendi la pillola per non sentire male», nessuna
// riga che dica di seguire il medico. Quando il testo tocca farmaci o presidi
// serve la frase fissa, e il confronto farmaco/fisioterapia non si fa.

const FARMACO_TERMINI = String.raw`(?:farmac[a-zA-ZÀ-ÖØ-öø-ɏ]*|pillol[a-zA-ZÀ-ÖØ-öø-ɏ]*|antidolorific[a-zA-ZÀ-ÖØ-öø-ɏ]*|antinfiammator[a-zA-ZÀ-ÖØ-öø-ɏ]*|pastigli[a-zA-ZÀ-ÖØ-öø-ɏ]*|${NOMI_FARMACI})`;
const FARMACI_PRESIDI = new RegExp([
  String.raw`\bfarmac[a-zA-ZÀ-ÖØ-öø-ɏ]*`, String.raw`\bantidolorific[a-zA-ZÀ-ÖØ-öø-ɏ]*`, String.raw`\bantinfiammator[a-zA-ZÀ-ÖØ-öø-ɏ]*`, String.raw`\bpastigli[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
  String.raw`\bpillol[a-zA-ZÀ-ÖØ-öø-ɏ]*`, String.raw`\bcortison[a-zA-ZÀ-ÖØ-öø-ɏ]*`, String.raw`\bmiorilassant[a-zA-ZÀ-ÖØ-öø-ɏ]*`, String.raw`\banalgesic[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
  // Revisione 16 (note v9, centro medico): le famiglie di farmaci dei temi da medico.
  String.raw`\bstatin[ae]\b`, String.raw`\bantibiotic[a-zA-ZÀ-ÖØ-öø-ɏ]*`, String.raw`\binsulin[ae]\b`, String.raw`\banticoagulant[a-zA-ZÀ-ÖØ-öø-ɏ]*`, String.raw`\bantipertensiv[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
  String.raw`\bsonnifer[a-zA-ZÀ-ÖØ-öø-ɏ]*`, String.raw`\bansiolitic[a-zA-ZÀ-ÖØ-öø-ɏ]*`, String.raw`\bantidepressiv[a-zA-ZÀ-ÖØ-öø-ɏ]*`, String.raw`\bantistaminic[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
  MEDICINA_FARMACO, String.raw`\binfiltrazion[a-zA-ZÀ-ÖØ-öø-ɏ]*`, String.raw`\bcollar[a-zA-ZÀ-ÖØ-öø-ɏ]*`, BUSTO_PRESIDIO, String.raw`\btutor[ei]\b(?!\s+legal)`,
  PLANTARE_PRESIDIO, String.raw`\bterapi[ae]\s+prescritt[a-zA-ZÀ-ÖØ-öø-ɏ]*`, String.raw`\bprescri(?:zion|tt)[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
  String.raw`\b${NOMI_FARMACI}`, NOMI_FARMACI_AMBIGUI,
].join('|'), 'iu');
// Revisione 16 (note v9): «Se te li ha indicati, continua a seguire le sue
// indicazioni» è già il rimando; lo strumento non lo vedeva e aggiungeva la sua
// frase subito dopo. Vale anche «te li», «te le», «il medico ti ha indicato».
const RIMANDO_MEDICO = /\bindicazion[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+del\s+(?:tuo\s+)?medic|\bte\s+(?:l'|l[ioae]\s+)(?:ha|hanno)\s+(?:indicat|prescritt|consigliat)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmedic[oi]\s+ti\s+(?:ha|hanno)\s+(?:indicat|prescritt|consigliat)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcontinu[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+a\s+seguire\s+le\s+(?:sue\s+|loro\s+)?indicazioni|\bsegui\s+(?:le\s+indicazioni|quello\s+che\s+ti\s+ha\s+detto)\b|\bparlane\s+(?:con|col)\s+(?:il\s+)?(?:tuo\s+)?medic|\bchiedi\s+(?:al|al\s+tuo)\s+medic|\bdecide\s+il\s+(?:tuo\s+)?medic/iu;

// Prova degli 80 script (16/12/2026): in 12 reel sulla visita o sull'ecografia,
// dopo «Porta l'elenco dei farmaci che prendi» lo strumento aggiungeva «Se te
// l'ha indicato il medico, continua a seguire le sue indicazioni»: lì nessuno
// parla di prendere o smettere un farmaco, e la frase non c'entra. L'elenco da
// portare, da scrivere o da dire al medico non chiede il rimando; un farmaco
// nominato per davvero («prendi la pillola») sì, anche se l'elenco c'è.
const FARMACI_IN_ELENCO = String.raw`(?:farmac[oi]|medicin[ae]|medicinal[ei]|pastigli[ae]|pillol[ae])`;
const CHE_PRENDI = String.raw`(?:\s+(?:che\s+)?(?:(?:già|ora|adesso)\s+)?(?:prendi|assumi|usi|stai\s+(?:prendendo|assumendo|usando))(?:\s+(?:abitualmente|regolarmente|di\s+solito|ogni\s+giorno|tutti\s+i\s+giorni|attualmente|adesso|ora|già))?)`;
const ELENCO_DEI_FARMACI = new RegExp(
  String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:elenco|lista|nota|foglio|nomi?)(?:\s+(?:complet|aggiornat|scritt|precis)[a-zA-ZÀ-ÖØ-öø-ɏ]*)?\s+(?:de[il]|delle|della|di|con(?=\s+tutt)|con\s+(?:i|le))\s+(?:(?:tutti\s+i|tutte\s+le|tuoi|tue|eventuali|vari)\s+)*${FARMACI_IN_ELENCO}(?![a-zA-ZÀ-ÖØ-öø-ɏ])${CHE_PRENDI}?`
  + String.raw`|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:porta(?:re|ti)?|annota(?:re)?|scrivi(?:ti)?|scrivere|segna(?:re|ti)?|segnala(?:re)?|comunica(?:re)?|riferisci|riferire|elenca(?:re)?|di['’]|dire|ricordat?i)(?![a-zA-ZÀ-ÖØ-öø-ɏ])[^.!?\n]{0,60}?[^a-zA-ZÀ-ÖØ-öø-ɏ](?:i|le|quali|eventuali)\s+(?:tuoi\s+|tue\s+)?${FARMACI_IN_ELENCO}(?:${CHE_PRENDI}|\s+in\s+uso)`,
  'giu',
);

// «Ricordati di non prendere i farmaci che prendi di solito», «porta l'elenco
// e sospendi le pillole»: non è un elenco, è un consiglio su un farmaco.
const COSA_FARE_DEL_FARMACO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:sospen[ds][a-zA-ZÀ-ÖØ-öø-ɏ]*|sospes[a-zA-ZÀ-ÖØ-öø-ɏ]*|smett[a-zA-ZÀ-ÖØ-öø-ɏ]*|interromp[a-zA-ZÀ-ÖØ-öø-ɏ]*|salta(?:re|ndo)?|evita(?:re)?|riduc[a-zA-ZÀ-ÖØ-öø-ɏ]*|ridurre|aument[a-zA-ZÀ-ÖØ-öø-ɏ]*|dos[ei]|dosagg[a-zA-ZÀ-ÖØ-öø-ɏ]*|non\s+(?:li\s+|le\s+)?(?:prend|assum)[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

/** Il testo parla di farmaci o presidi oltre all'elenco da portare: serve il rimando al medico. */
export function farmaciDaRimandare(testo: unknown): boolean {
  const t = String(testo ?? '');
  return toccaFarmaci(t) && frasiDi(t).some((f) => toccaFarmaci(f) && (COSA_FARE_DEL_FARMACO.test(f) || toccaFarmaci(f.replace(ELENCO_DEI_FARMACI, ' '))));
}

// La frase fissa, come la scrive lo strumento o come la riscrive il modello.
const FRASE_DEL_RIMANDO = /^\s*se\s+te\s+(?:l['’]\s*|l[ioae]\s+)ha(?:nno)?\s+(?:indicat|prescritt|consigliat)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:il|un|i)\s+(?:tuo\s+)?medic[oi]\s*,\s*(?:continua\s+a\s+seguire|segui)\s+le\s+(?:sue|loro)\s+indicazioni\s*[.!]*\s*$/iu;

// «Per ogni dubbio sulla gestione dei farmaci…», «puoi evitare questo errore
// con i farmaci»: «te l'ha indicato» non ha a cosa riferirsi, la frase prende
// il soggetto.
const FARMACI_IN_GENERALE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:(?:gestion|assunzion|sospension|interruzion|uso)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:de[il]|delle|della|di)\s+(?:(?:tuoi|tue|eventuali)\s+)?(?:farmac|medicin)[a-zA-ZÀ-ÖØ-öø-ɏ]*|(?:farmac|medicin)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+da\s+(?:sospendere|interrompere|prendere|assumere|evitare|indicare|segnalare)|(?:error[ei]|attenzion[ei]|dubbi[o]?|informazion[ei]|domand[ae])\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,2}(?:con\s+(?:i|le)|su(?:i|lle)|riguard[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:i|le|ai|alle))\s+(?:(?:tuoi|tue)\s+)?(?:farmac|medicin)[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

/** La frase sul medico giusta per il testo: quella fissa, o quella col soggetto se parla dei farmaci in generale. */
export function fraseDelRimando(testo: unknown): string {
  const frase = frasiDi(String(testo ?? '')).find((f) => farmaciDaRimandare(f)) || '';
  return FARMACI_IN_GENERALE.test(frase) ? FRASE_MEDICO_CON_SOGGETTO : FRASE_MEDICO_FARMACI;
}

/**
 * Toglie la frase fissa sul medico quando i farmaci ci sono solo nell'elenco
 * da portare; se il testo parla dei farmaci in generale le dà il soggetto.
 * `testoIntero` è lo script intero, se la frase sta in una parte e il farmaco
 * in un'altra. Se i farmaci non sono nominati affatto non si tocca: la frase
 * l'ha voluta chi ha scritto, per altro (il collare, la risonanza).
 */
export function senzaRimandoFuoriPosto(testo: unknown, testoIntero: unknown = testo): string {
  const t = String(testo ?? '');
  const tutto = String(testoIntero ?? '');
  if (!toccaFarmaci(tutto)) return t;
  const alSuoPosto = farmaciDaRimandare(tutto);
  const giusta = alSuoPosto ? fraseDelRimando(tutto) : '';
  if (giusta === FRASE_MEDICO_FARMACI) return t;
  const pulito = t.replace(/[^.!?\n]+[.!?]*/gu, (f) => (FRASE_DEL_RIMANDO.test(f) ? (giusta ? `${f.match(/^\s*/u)?.[0] || ''}${giusta}` : '') : f));
  return pulito === t ? t : pulito.replace(/[ \t]+$/gmu, '').replace(/\n{3,}/g, '\n\n').trim();
}

const CURA_STORICA = String.raw`(?:fisio[a-zA-ZÀ-ÖØ-öø-ɏ]*|valutazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|trattament[a-zA-ZÀ-ÖØ-öø-ɏ]*|terapia\s+manual[a-zA-ZÀ-ÖØ-öø-ɏ]*|esercizi[a-zA-ZÀ-ÖØ-öø-ɏ]*|movimento)`;
// Revisione 15: per gli altri mestieri il confronto vale anche con la loro
// disciplina («farmaci o dieta?», «psicoterapia o farmaci?»). Per il
// fisioterapista resta quello di sempre: «Antidolorifici o dieta?» non mette a
// confronto farmaco e fisioterapia.
const CURA_DI_ALTRI = String.raw`(?:fisio[a-zA-ZÀ-ÖØ-öø-ɏ]*|valutazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|trattament[a-zA-ZÀ-ÖØ-öø-ɏ]*|terapia\s+manual[a-zA-ZÀ-ÖØ-öø-ɏ]*|esercizi[a-zA-ZÀ-ÖØ-öø-ɏ]*|movimento|diet[ae]|alimentazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|psicoterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|allenament[a-zA-ZÀ-ÖØ-öø-ɏ]*|osteopat[a-zA-ZÀ-ÖØ-öø-ɏ]*|chiropratic[a-zA-ZÀ-ÖØ-öø-ɏ]*)`;
const confrontoFarmaco = (cura: string) => new RegExp(
  String.raw`\b${FARMACO_TERMINI}\s+o\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,2}${cura}`
  + String.raw`|\b${cura}\s+o\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,1}${FARMACO_TERMINI}`
  + String.raw`|\b(?:invece|anziché|al\s+posto)\s+(?:di|del|dei|della|delle)\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,1}${FARMACO_TERMINI}`
  + String.raw`|\b(?:pillol[a-zA-ZÀ-ÖØ-öø-ɏ]*|farmac[a-zA-ZÀ-ÖØ-öø-ɏ]*|antidolorific[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+per\s+non\s+sentire|\b(?:lo|la|li|il\s+dolore)\s+nascond[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bnascond[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+il\s+(?:dolore|problema|sintomo)|\b(?:copr|mascher)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:solo\s+)?il\s+(?:dolore|problema|sintomo)`,
  'iu',
);
const CONFRONTO_FARMACO = confrontoFarmaco(CURA_STORICA);
const CONFRONTO_FARMACO_DI_ALTRI = confrontoFarmaco(CURA_DI_ALTRI);

/** Le parole esatte con cui il testo tocca farmaci o presidi, senza lo spazio davanti. */
function paroleFarmaco(t: string): string {
  return (String(t || '').match(FARMACI_PRESIDI)?.[0] || '').replace(/^[^a-zA-ZÀ-ÖØ-öø-ɏ]+/u, '').trim();
}

/**
 * Testi che parlano di farmaci o presidi: serve il rimando al medico e niente
 * confronto fra farmaco e fisioterapia. La frase fissa si aggiunge con un clic.
 */
export function farmaciSenzaMedico(testo: string, chiDato?: Chi): Voce[] {
  const chi = diChi(chiDato);
  const t = String(testo || '');
  const voci: Voce[] = [];
  const d = chi?.disciplina || DISCIPLINA_STORICA;
  const storica = d === DISCIPLINA_STORICA;
  const confronto = altroMestiere(chi) ? CONFRONTO_FARMACO_DI_ALTRI : CONFRONTO_FARMACO;
  for (const f of frasiDi(t)) {
    const m = f.match(confronto);
    if (m) {
      voci.push({
        tipo: 'farmaci',
        frase: f,
        perche: storica
          ? `Mette a confronto farmaco e fisioterapia («${m[0]}»): chi legge può avere quella terapia prescritta dal medico.`
          : `Mette un farmaco a confronto con ${d} («${m[0]}»): chi legge può avere quella terapia prescritta dal medico.`,
        proposta: storica
          ? 'Spiega cosa fa la fisioterapia senza metterla contro i farmaci; le terapie le decide il medico.'
          : `Spiega ${d} senza dire niente contro i farmaci; le terapie le decide il medico.`,
      });
    }
  }
  if (farmaciDaRimandare(t) && !RIMANDO_MEDICO.test(t)) {
    const frase = frasiDi(t).find((f) => farmaciDaRimandare(f)) || '';
    voci.push({
      tipo: 'farmaci',
      frase,
      perche: `Parla di farmaci o presidi («${paroleFarmaco(frase || t)}») senza dire di seguire le indicazioni del medico.`,
      proposta: `Aggiungi: «${fraseDelRimando(t)}»`,
      sostituzione: frase ? `${frase}${/[.!?]$/.test(frase) ? '' : '.'} ${fraseDelRimando(t)}` : undefined,
    });
  }
  return voci;
}

/** Aggiunge la frase sul medico in fondo se il testo parla di farmaci o presidi e non ce l'ha. */
export function conRimandoMedico(testo: string): string {
  const t = String(testo || '').trim();
  return farmaciDaRimandare(t) && !RIMANDO_MEDICO.test(t) ? `${t}${/[.!?]$/.test(t) ? '' : '.'} ${fraseDelRimando(t)}` : t;
}

/** Il testo dice già di seguire le indicazioni del medico (con qualunque delle formule riconosciute). */
export function haRimandoMedico(testo: unknown): boolean {
  return RIMANDO_MEDICO.test(String(testo ?? ''));
}

/**
 * La frase sul medico per un pezzo che non nomina il farmaco (la chiusura di
 * un carosello, una didascalia): lì «Se te l'ha indicato il medico» resta
 * senza soggetto (note revisione v9: «Chiedici come possiamo aiutarti a capire
 * i tuoi valori. Se te l'ha indicato il medico, continua…»).
 */
export const FRASE_MEDICO_CON_SOGGETTO = 'Se il medico ti ha indicato una terapia, continua a seguire le sue indicazioni.';

/**
 * «Se te li ha indicati, continua a seguire le sue indicazioni»: manca chi.
 * Si aggiunge «il medico» (note revisione v9).
 */
export function rimandoConSoggetto(testo: unknown): string {
  return String(testo ?? '').replace(
    /((?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])[Ss]e\s+te\s+(?:l'|l[ioae]\s+)ha\s+(?:indicat|prescritt|consigliat)[a-zA-ZÀ-ÖØ-öø-ɏ]*)(\s*,\s*continu[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+a\s+seguire\s+le\s+sue\s+indicazioni)/gu,
    '$1 il medico$2',
  );
}

// ── Frasi doppie e refusi (revisione 16, note v9) ──
//
// «Se te li ha indicati, continua a seguire le sue indicazioni. Se te l'ha
// indicato il medico, continua a seguire le sue indicazioni»; «del eco
// sonoro»; «prenotare una visita dermatologa»; «L'ecografia non sfrutta i
// raggi X ma sfrutta…». La riga «Durata e forma» non li vedeva.

const paroleDellaFrase = (f: string): string[] =>
  f.toLocaleLowerCase('it').replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}\s'’]/gu, ' ').split(/\s+/).filter(Boolean);

/** Le frasi dette due volte, o che finiscono con le stesse cinque parole di una frase di prima. */
export function frasiDoppie(testo: unknown): { frase: string; perche: string }[] {
  const frasi = (String(testo ?? '').match(/[^.!?\n]+[.!?…]*/gu) || []).map((f) => f.trim()).filter(Boolean);
  const viste: string[][] = [];
  const out: { frase: string; perche: string }[] = [];
  for (const f of frasi) {
    const parole = paroleDellaFrase(f);
    if (parole.length < 4) continue;
    if (viste.some((v) => v.join(' ') === parole.join(' '))) {
      out.push({ frase: f, perche: 'Questa frase c\'è due volte.' });
    } else {
      let coda: string[] = [];
      for (const v of viste) {
        let n = 0;
        while (n < v.length && n < parole.length && v[v.length - 1 - n] === parole[parole.length - 1 - n]) n++;
        if (n >= 5 && n > coda.length) coda = parole.slice(parole.length - n);
      }
      if (coda.length) out.push({ frase: f, perche: `Due frasi finiscono con le stesse parole («${coda.join(' ')}»).` });
    }
    viste.push(parole);
  }
  return out;
}

const ELISIONE: Record<string, string> = { del: "dell'", al: "all'", dal: "dall'", nel: "nell'", sul: "sull'", il: "l'" };
// «del eco», «al esame», «il ecografo»: davanti a vocale ci vuole l'apostrofo.
// Fuori le parole che cominciano con «i» + vocale («lo iato», «allo ione»).
const SENZA_ELISIONE = /(^|[^a-zA-ZÀ-ÖØ-öø-ɏ'’])(del|al|dal|nel|sul|il)\s+((?:[aeouàèéòù]|i(?![aeiouàèéìòù]))[a-zA-ZÀ-ÖØ-öø-ɏ]{2,})/giu;
// «visita dermatologa»: il nome della specialista al posto dell'aggettivo.
const VISITA_OLOGA = /(^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(visita\s+(?:di\s+controllo\s+)?)([a-zA-ZÀ-ÖØ-öø-ɏ]{3,}olog)a(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu;
// «non sfrutta i raggi X ma sfrutta»: lo stesso verbo due volte.
const VERBO_RIPETUTO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])non\s+([a-zA-ZÀ-ÖØ-öø-ɏ]{4,})\s[^.!?\n]{0,40}?[^a-zA-ZÀ-ÖØ-öø-ɏ]ma\s+\1(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu;
// «la la», «che che»: una parola scritta due volte di fila.
const PAROLA_DOPPIA = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])([a-zA-ZÀ-ÖØ-öø-ɏ]{2,})\s+\1(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu;
const DOPPIE_VOLUTE = new Set(['piano', 'pian', 'via', 'man', 'mano', 'così', 'sì', 'no', 'bene', 'ben', 'quasi', 'lento', 'subito', 'poco', 'tanto', 'molto', 'su', 'giù', 'passo', 'zitto', 'nei', 'ora', 'mai', 'ci', 'vi', 'noi', 'voi', 'sempre']);

const conMaiuscolaCome = (modello: string, parola: string): string =>
  /^\p{Lu}/u.test(modello) ? parola.charAt(0).toLocaleUpperCase('it') + parola.slice(1) : parola;

// Prova degli 80 script (16/12/2026): «Le due fasi principali dell ecografia»
// nel titolo, «Prima di iniziare l ecografia», «l analisi», «gia emersi».
// SENZA_ELISIONE vedeva solo «del eco»: qui l'articolo è già tronco e manca
// l'apostrofo, oppure manca l'accento. Solo casi senza dubbi: «meta», «pero»,
// «sara», «necessita», «gravita», «e» sono anche parole giuste e restano.
// Le parole tutte maiuscole (la parola da commentare: «CITTA») non si toccano.
const VOCALE_INIZIALE = String.raw`[aeiouhàèéìòùAEIOUHÀÈÉÌÒÙ]`;
// «2 l al giorno» è un litro, «all inclusive» è inglese, «vitamina d aiuta».
const SENZA_APOSTROFO: [RegExp, (parola: string) => boolean][] = [
  [new RegExp(String.raw`(^|[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}'’#@/._-])([Dd]ell|[Aa]ll|[Dd]all|[Nn]ell|[Ss]ull|[Qq]uell|[Nn]ient|[Tt]utt|[Mm]ezz|[Ss]enz)\s+(${VOCALE_INIZIALE}[a-zA-ZÀ-ÖØ-öø-ɏ]+)`, 'gu'), (w) => !/^(?:inclusive|in|you|over|about|on|around)$/iu.test(w)],
  [new RegExp(String.raw`(^|[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}'’#@/._-])(l)\s+(${VOCALE_INIZIALE}[a-zA-ZÀ-ÖØ-öø-ɏ]+)`, 'gu'), () => true],
  [new RegExp(String.raw`(^\s*|[.!?:«"“]\s*|\n\s*)(L)\s+(${VOCALE_INIZIALE}[a-zA-ZÀ-ÖØ-öø-ɏ]+)`, 'gu'), () => true],
  [/(^|[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}'’#@/._-])([Uu]n)\s+((?:ecografi|ernia|infiammazion|articolazion|infezion|allergi|emicrani|abitudin|alimentazion|attivit|attenzion|esperienz|immagin|indicazion|operazion|occhiat|unghi|altra)[a-zA-ZÀ-ÖØ-öø-ɏ]*|ora|idea|anca|età)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/gu, () => true],
  [/(^|[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}'’#@/._-])(c|[Cc]os|[Dd]ov|[Cc]om)\s+(è|era|erano)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/gu, () => true],
  [/(^\s*|[.!?:«"“]\s*|\n\s*)(C)\s+(è|era|erano)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/gu, () => true],
  [/(^|[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}'’#@/._-])(d)\s+(accordo|acqua|aria|estate|inverno|altronde|urgenza|epoca|occhio|emergenza)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/gu, () => true],
];
// Prima della parola: «2 l al giorno», «vitamina c è», «epatite c era».
const PRIMA_NON_REFUSO = /(?:\d|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:vitamin[a-zA-ZÀ-ÖØ-öø-ɏ]*|epatit[a-zA-ZÀ-ÖØ-öø-ɏ]*|protein[a-zA-ZÀ-ÖØ-öø-ɏ]*|grupp[a-zA-ZÀ-ÖØ-öø-ɏ]*|tipo|lettera|classe|taglia))\s*$/iu;
const SENZA_ACCENTO: Record<string, string> = {
  gia: 'già', giu: 'giù', piu: 'più', puo: 'può', cosi: 'così', cioe: 'cioè', perche: 'perché', poiche: 'poiché', finche: 'finché',
  affinche: 'affinché', anziche: 'anziché', benche: 'benché', perchè: 'perché', poichè: 'poiché', finchè: 'finché', affinchè: 'affinché',
  anzichè: 'anziché', benchè: 'benché', cioé: 'cioè', citta: 'città', attivita: 'attività', qualita: 'qualità', quantita: 'quantità',
  possibilita: 'possibilità', difficolta: 'difficoltà', elasticita: 'elasticità', sensibilita: 'sensibilità', rigidita: 'rigidità',
  intensita: 'intensità', densita: 'densità', umidita: 'umidità', novita: 'novità', verita: 'verità', societa: 'società',
  universita: 'università', lunedi: 'lunedì', martedi: 'martedì', mercoledi: 'mercoledì', giovedi: 'giovedì', venerdi: 'venerdì',
};
// «piu'» con l'apostrofo al posto dell'accento conta come «piu». Non dentro
// un hashtag, un indirizzo web o una mail (#citta, www.citta.it).
const PAROLE_SENZA_ACCENTO = new RegExp(
  String.raw`(^|[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}#@/._-])(${Object.keys(SENZA_ACCENTO).map((w) => `[${w[0]}${w[0].toLocaleUpperCase('it')}]${w.slice(1)}`).join('|')})(?![a-zA-ZÀ-ÖØ-öø-ɏ\p{N}_@/]|[.\-][a-zA-ZÀ-ÖØ-öø-ɏ])['’]?`,
  'gu',
);

// Prova dal vivo del 16/12/2026: «lo specialista spenge le luci» nel titolo.
// «Spengo» e «spengono» sono giusti e restano.
const VERBI_REGIONALI: Record<string, string> = { spenge: 'spegne', spengi: 'spegni', spengere: 'spegnere', spengiamo: 'spegniamo', spengete: 'spegnete', spengendo: 'spegnendo', spengerà: 'spegnerà' };
const PAROLE_REGIONALI = new RegExp(String.raw`(^|[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}#@/._-])(${Object.keys(VERBI_REGIONALI).map((w) => `[${w[0]}${w[0].toLocaleUpperCase('it')}]${w.slice(1)}`).join('|')})(?![a-zA-ZÀ-ÖØ-öø-ɏ\p{N}_@/])`, 'gu');

interface Refuso { indice: number; da: string; a: string }

/** I refusi sicuri del testo, nell'ordine, con la parola giusta. */
function refusiSicuri(testo: string): Refuso[] {
  const out: Refuso[] = [];
  const metti = (indice: number, da: string, a: string) => {
    if (da !== a && !out.some((r) => indice < r.indice + r.da.length && r.indice < indice + da.length)) out.push({ indice, da, a });
  };
  for (const m of testo.matchAll(SENZA_ELISIONE)) {
    metti((m.index ?? 0) + m[1].length, m[0].slice(m[1].length), `${conMaiuscolaCome(m[2], ELISIONE[m[2].toLocaleLowerCase('it')])}${m[3]}`);
  }
  for (const m of testo.matchAll(VISITA_OLOGA)) metti((m.index ?? 0) + m[1].length, m[0].slice(m[1].length), `${m[2]}${m[3]}ica`);
  for (const [re, vale] of SENZA_APOSTROFO) {
    for (const m of testo.matchAll(re)) {
      const indice = (m.index ?? 0) + m[1].length;
      if (!vale(m[3]) || PRIMA_NON_REFUSO.test(testo.slice(Math.max(0, indice - 20), indice))) continue;
      metti(indice, m[0].slice(m[1].length), `${m[2]}'${m[3]}`);
    }
  }
  for (const m of testo.matchAll(PAROLE_SENZA_ACCENTO)) {
    metti((m.index ?? 0) + m[1].length, m[0].slice(m[1].length), conMaiuscolaCome(m[2], SENZA_ACCENTO[m[2].toLocaleLowerCase('it')]));
  }
  for (const m of testo.matchAll(PAROLE_REGIONALI)) {
    metti((m.index ?? 0) + m[1].length, m[2], conMaiuscolaCome(m[2], VERBI_REGIONALI[m[2].toLocaleLowerCase('it')]));
  }
  return out.sort((a, b) => a.indice - b.indice);
}

/**
 * I refusi che si correggono da soli, senza dubbi: «del eco» → «dell'eco»,
 * «dell ecografia» → «dell'ecografia», «gia» → «già», «visita dermatologa» →
 * «visita dermatologica».
 */
export function senzaRefusi(testo: unknown): string {
  const t = String(testo ?? '');
  let out = '';
  let da = 0;
  for (const r of refusiSicuri(t)) {
    out += t.slice(da, r.indice) + r.a;
    da = r.indice + r.da.length;
  }
  return out + t.slice(da);
}

/**
 * Refusi e ripetizioni che restano nel testo, per la riga «Durata e forma»:
 * l'apostrofo o l'accento che manca, «visita dermatologa», lo stesso verbo due
 * volte, una parola doppia, una frase detta due volte. Una parola storpiata
 * («rigonfeamento») qui non si vede: ci vorrebbe un dizionario.
 */
export function refusiDelTesto(testo: unknown): Voce[] {
  const t = String(testo ?? '');
  const voci: Voce[] = [];
  const fraseDi = (indice: number): string => frasiDi(t).find((f) => { const i = t.indexOf(f); return i >= 0 && i <= indice && indice < i + f.length; }) || '';
  for (const r of refusiSicuri(t)) {
    // Una parola sola («gia») si mostra con quella dopo: «gia» da sola il
    // clic la cambierebbe anche dentro «giallo».
    const vicina = /\s/u.test(r.da) ? '' : t.slice(r.indice + r.da.length).match(/^\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+/u)?.[0] || '';
    const prima = vicina || /\s/u.test(r.da) ? '' : t.slice(0, r.indice).match(/[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+$/u)?.[0] || '';
    const sbagliato = `${prima}${r.da}${vicina}`;
    const giusto = `${prima}${r.a}${vicina}`;
    voci.push({ tipo: 'forma', frase: sbagliato, perche: `C'è un refuso: «${sbagliato}».`, proposta: `Scrivi «${giusto}».`, sostituzione: giusto });
  }
  for (const m of t.matchAll(VERBO_RIPETUTO)) {
    voci.push({ tipo: 'forma', frase: fraseDi((m.index ?? 0) + 1), perche: `Ripete lo stesso verbo («non ${m[1]}… ma ${m[1]}»).`, proposta: 'Dillo con un verbo solo, oppure cambia il secondo.' });
  }
  for (const m of t.matchAll(PAROLA_DOPPIA)) {
    if (DOPPIE_VOLUTE.has(m[1].toLocaleLowerCase('it'))) continue;
    const doppia = m[0].replace(/^[^a-zA-ZÀ-ÖØ-öø-ɏ]+/u, '');
    voci.push({ tipo: 'forma', frase: doppia, perche: `La parola «${m[1].toLocaleLowerCase('it')}» è scritta due volte di fila.`, proposta: 'Togline una.', sostituzione: m[1] });
  }
  for (const d of frasiDoppie(t)) voci.push({ tipo: 'forma', frase: d.frase, perche: d.perche, proposta: 'Tieni una sola delle due.' });
  return voci.slice(0, 6);
}

/**
 * Vero se il testo (o il tema) tocca davvero farmaci, presidi o prescrizioni
 * (revisione v6): i farmaci anche per nome («Voltaren», «betaistina»), il busto
 * solo indossato («busto ortopedico», «portare il busto», non «gira il busto»),
 * la medicina solo come farmaco («prendere la medicina», «le medicine», non
 * «una branca della medicina»). La usano conRimandoMedico, postCaroselli
 * (regolaFarmaci, captionConFraseMedico) e copioneReel: si correggono da soli.
 */
export function toccaFarmaci(testo: string): boolean {
  return FARMACI_PRESIDI.test(String(testo || ''));
}

// ── Esercizi, autotest e azioni per il paziente: sempre con la cautela ──
//
// Revisione v5: la frase di cautela c'era in quasi tutti gli script ma non nel
// reel col tono Tecnico, nel reel sull'anno nuovo e nel Mini Esercizio delle
// storie. Si aggancia alla presenza di un'azione per il paziente, qualunque
// sia il tono o il formato, non più solo ai sintomi importanti.

const SINTOMI_IMPORTANTI = /\bvertigin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcapogir[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsbandament[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bformicol[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bintorpid[a-zA-ZÀ-ÖØ-öø-ɏ]*|\birradi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bscende\s+(?:nel|lungo\s+il|nella|lungo\s+la)\s+(?:braccio|gamba|mano|piede)|\bsciatic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bperdita\s+di\s+forza\b|\bdolore\s+al\s+petto\b|\bmal\s+di\s+testa\s+(?:improvviso|fortissimo)|\bscoss[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:nel|lungo)\b/iu;
const NUMERO_DOSE = String.raw`(?:\d+|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|dodici|quindici|venti|trenta)`;
const GESTI_TECNICI = String.raw`(?:rotazion|retrazion|flession|estension|inclinazion|circonduzion|piegament|affond|squat|allungament)[a-zA-ZÀ-ÖØ-öø-ɏ]*`;
// Revisione v7: la frase sul medico usciva anche dopo «Prova così: bevi un
// bicchiere d'acqua prima di ogni pasto». Se dopo «prova così / questo /
// adesso» viene un'azione che non è un gesto col corpo (bere, mangiare,
// annotare, prenotare…), non è un esercizio.
// Revisione v7 (ramo Reel): «Prova questo: prima di ogni pasto bevi un
// bicchiere d'acqua» ha il verbo dopo un complemento: si guarda fino al primo
// verbo della frase (al massimo 50 caratteri), fermandosi a un gesto col corpo
// («Prova questo: alzati e cammina, poi annota…» resta un esercizio).
const GESTI_DOPO_PROVA = String.raw`\b(?:gira|girati|ruota|piega|piegati|inclina|abbassa|solleva|alza|alzati|spingi|appoggia|allunga|stendi|stringi|siediti|sdraiati|cammina|corri|salta|respira|inspira|espira|muovi|porta|mantieni|ripeti|esegui|fai|premi|tocca|massaggia|stira)\b`;
const NON_GESTO_DOPO = String.raw`(?!(?:(?!${GESTI_DOPO_PROVA})[^.!?\n]){0,50}?\b(?:bevi|bere|mangia|mangiare|annota|scrivi|segna|osserva|guarda|conta|prenota|chiama|leggi|pensa|chiedi|ricorda|ascolta|cerca|scegli|cambia|prepara|cucina|organizza|pianifica|spegni|stacca|riempi|aggiungi|togli\s+(?:lo\s+zucchero|il\s+sale|lo\s+schermo)|vai\s+a\s+letto|metti\s+da\s+parte|tieni\s+(?:un|il)\s+diario|tieni\s+traccia|usa\s+l'app|scarica|iscriviti|annotando|scrivendo|segnando|bevendo|mangiando|osservando|preparando|cucinando|organizzando|pianificando|spegnendo|staccando|leggendo|contando)\b)`;
const PROVA = new RegExp([
  // Rev8: «Prova ad annotare ogni pasto», «prova a osservare allo specchio»,
  // «prova a prenotare» non sono esercizi: la frase di cautela lì non serve.
  // Prova delle 10 generazioni (08/12/2026): «Prova a iniziare la giornata
  // annotando ogni pasto» non è un gesto: dopo «prova a iniziare/cominciare»
  // decide il verbo che segue, come dopo «prova questo».
  String.raw`\bautotest[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmini\s+esercizi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bprova\s+(?:questo|questa|così|adesso|ora|subito)(?![a-zA-ZÀ-ÖØ-öø-ɏ])${NON_GESTO_DOPO}|\bprova\s+ad?\s+(?:inizi|cominci)[a-zA-ZÀ-ÖØ-öø-ɏ]*(?![a-zA-ZÀ-ÖØ-öø-ɏ])${NON_GESTO_DOPO}|\bprova\s+ad?\s+(?!(?:inizi|cominci|annot|scriv|segn|not|osserv|guard|cont|chiam|prenot|legg|pens|chied|ricord|immagin|tener|ascolt|cerc|parl|scegl|cambi|fare\s+caso|mangi|bere|bev|prepar|cucin|organizz|pianific|spegn|stacc|andare\s+a\s+letto|metter[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+da\s+parte|usare\s+(?:l'app|il\s+telefono|whatsapp)|scaric|iscriv|segui|capire)[a-zA-ZÀ-ÖØ-öø-ɏ]*)[a-zA-ZÀ-ÖØ-öø-ɏ]+|\bfai\s+(?:questa\s+prova|questo\s+esercizio|così|\d+)`,
  String.raw`\b(?:gira|ruota|piega|inclina|abbassa|solleva|spingi|appoggia|allunga|stendi|stringi)\s+(?:piano\s+|lentamente\s+|delicatamente\s+)?(?:la|il|le|i|lo|gli|l'|tutto|tutta)\b|\bporta\s+l'orecchio|\b(?:mantieni|tieni)\s+(?:la\s+posizione|per|così)\b`,
  // Revisione v6: «Ripeti con me: il dolore non è un nemico.» non è un esercizio.
  String.raw`\bripeti\b(?!\s+(?:con\s+me|dopo\s+di\s+me|insieme\s+a\s+me|a\s+te\s+stess[a-zA-ZÀ-ÖØ-öø-ɏ]*|questa\s+frase|la\s+frase|ad\s+alta\s+voce))`,
  String.raw`\b(?:inspira|espira|respira\s+(?:profondamente|lentamente|col))\b|\bsiediti\b|\bsdraiati\b|\bmettiti\s+(?:in\s+piedi|seduto|sdraiat[a-zA-ZÀ-ÖØ-öø-ɏ]*|supin[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\b\d+\s+(?:volte|ripetizioni|serie)\b|\bper\s+\d+\s+(?:secondi|respiri)\b`,
  // Revisione v6: il tono Tecnico e l'impersonale («Eseguire 10 rotazioni lente
  // del capo», «Si eseguono dieci retrazioni del mento»).
  String.raw`\b(?:eseguire|effettuare|esegui|si\s+esegu[a-zA-ZÀ-ÖØ-öø-ɏ]*|si\s+effettu[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,2}?(?:${NUMERO_DOSE}\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+)?)?(?:${GESTI_TECNICI}|esercizi[a-zA-ZÀ-ÖØ-öø-ɏ]*|l'esercizio|ripetizion[a-zA-ZÀ-ÖØ-öø-ɏ]*|serie\b|respir[a-zA-ZÀ-ÖØ-öø-ɏ]*|moviment[oi]\b)`,
  String.raw`\b${NUMERO_DOSE}\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+)?${GESTI_TECNICI}`,
  // «Per il nuovo anno, ogni mattina dedica dieci minuti a una camminata»: un
  // consiglio non all'imperativo classico, ma è un'azione per il paziente.
  // «Lo studio dedica 45 minuti alla visita» no: serve l'inizio della frase o
  // un momento della giornata davanti.
  String.raw`(?:^|[,;:.!?(]\s*|\b(?:ogni|la|alla|di)\s+(?:mattina|giorno|sera|pomeriggio|settimana)\s+|\boggi\s+|\bdomani\s+|\be\s+)dedica(?:ti|re)?\s+(?:almeno\s+|solo\s+|anche\s+)?(?:${NUMERO_DOSE}|qualche|pochi)\s+minut[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
].join('|'), 'iu');
// Revisione v6: la sola parola «medico» non è una cautela («Il medico ti ha
// detto che è stress?», «Lo consiglia anche il medico»). Vale solo una frase
// che manda dal medico: «fatti vedere», «senti/chiedi al tuo medico», «se il
// sintomo è nuovo…», «pronto soccorso», la FRASE_CAUTELA.
const CAUTELA_PRESENTE = new RegExp([
  String.raw`\bfatti\s+(?:prima\s+|subito\s+)?(?:vedere|visitare|valutare|controllare)\b`,
  String.raw`\b(?:senti|sentire|chiedi|chiedere|consulta|consultare|parlane|parlarne|parla|rivolgiti|rivolgersi|chiama|chiamare|contatta|vai|interpella)\s+(?:prima\s+|subito\s+|sempre\s+)?(?:(?:con|col|al|allo|dal|dallo|da|a)\s+)?(?:(?:il|lo|un|uno)\s+|l')?(?:tuo\s+)?(?:medic[oi]|curante|dottor[a-zA-ZÀ-ÖØ-öø-ɏ]*|specialist[a-zA-ZÀ-ÖØ-öø-ɏ]*|fisiatr[a-zA-ZÀ-ÖØ-öø-ɏ]*|ortoped[a-zA-ZÀ-ÖØ-öø-ɏ]*)`,
  String.raw`\b(?:serve|servirà|fai\s+prima)\s+una\s+visita\s+(?:medica|specialistica)`,
  String.raw`\bprima\s+(?:di\s+tutto\s+)?(?:senti|chiedi|parla)\b`,
  String.raw`\bse\s+il\s+(?:sintomo|dolore|fastidio)\s+è\s+(?:nuovo|forte)`,
  String.raw`\bpronto\s+soccorso\b|\bguardia\s+medica\b|\b118\b`,
].join('|'), 'iu');

// «Ti gira la testa», «quando gira il collo», «non piega il ginocchio»: lo
// stesso verbo descrive un sintomo, non chiede un gesto (segnalato dal ramo
// Reel il 02/12/2026). Se prima del verbo c'è un pronome o «che/quando/chi/non»
// la frase racconta, non propone: si neutralizza prima del controllo.
const GESTO_DESCRITTO = /(^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:mi|ti|gli|le|ci|vi|si|che|quando|chi|non)\s+(?:si\s+)?(?:gira|ruota|piega|inclina|abbassa|solleva|spinge|appoggia|allunga|stende|stringe)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu;
// Prova dal vivo del 16/12/2026, PR #60: «Il medico appoggia il gel» e «Perché
// il medico inclina la sonda» erano presi per un esercizio da fare a casa, e
// sotto «porta con te i referti» finiva la frase di cautela. Chi visita e gli
// strumenti della visita non sono un gesto di chi ascolta.
const VERBI_DEL_GESTO = String.raw`(?:gira|ruota|piega|inclina|abbassa|solleva|alza|spinge|spingi|preme|premi|appoggia|allunga|stende|stendi|stringe|stringi|muove|muovi|sposta|passa|porta|tiene|mantiene)`;
const GESTO_DI_CHI_VISITA = new RegExp(
  String.raw`((?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:(?:il|lo|la|l['’]|un|uno|una|un['’])\s*)(?:(?:nostr|tu|mi)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+)?(?:medic[oa]|dottor[a-zA-ZÀ-ÖØ-öø-ɏ]*|specialist[ai]|cardiolog[oa]|dermatolog[oa]|ecografist[ai]|radiolog[oa]|ortoped[a-zA-ZÀ-ÖØ-öø-ɏ]*|fisiatr[ai]|fisioterapist[ai]|osteopata|infermier[ea]|operat(?:ore|rice)|tecnic[oa]|professionista|personale|sonda|strumento|apparecchio)\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+mente\s+|poi\s+|subito\s+|prima\s+|ti\s+)?)${VERBI_DEL_GESTO}(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  + String.raw`|((?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ]))${VERBI_DEL_GESTO}(?=\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+mente\s+)?(?:il|lo|la|le|gli|i|l['’]|un|una|quel|questo)\s*(?:(?:apposit|piccol|nostr)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+)?(?:gel|sond[ae]|sensor[ei]|trasduttor[ei]|manipol[oi]|strument[oi]|macchinari[oi]?|apparecchi[oi]?)(?![a-zA-ZÀ-ÖØ-öø-ɏ]))`,
  'giu',
);
/** Il testo senza i gesti di chi visita («il medico inclina la sonda»): non sono un esercizio per chi ascolta. */
export function senzaGestiDiChiVisita(testo: unknown): string {
  return String(testo ?? '').replace(GESTO_DI_CHI_VISITA, (_m, conSoggetto?: string, prima?: string) => `${conSoggetto ?? prima ?? ''}…`);
}
function senzaGestiDescritti(testo: string): string {
  return senzaGestiDiChiVisita(testo).replace(GESTO_DESCRITTO, '$1…');
}
const proponeAzione = (testo: string) => PROVA.test(senzaGestiDescritti(testo));

/** Vero se il testo propone al paziente un esercizio, un autotest o un gesto da fare. */
export function haAzionePerIlPaziente(testo: string): boolean {
  return proponeAzione(String(testo || ''));
}

export function autotestSenzaCautela(testo: string): Voce[] {
  const t = String(testo || '');
  if (!proponeAzione(t) || CAUTELA_PRESENTE.test(t)) return [];
  const frase = frasiDi(t).find((f) => proponeAzione(f)) || '';
  const sintomi = SINTOMI_IMPORTANTI.test(t);
  return [{
    tipo: 'cautela',
    frase,
    perche: sintomi
      ? 'Autotest o esercizio proposto a chi ha un sintomo importante (vertigini, formicolii, dolore che scende nel braccio o nella gamba) senza una frase di cautela.'
      : 'Propone un esercizio o un gesto da fare senza la frase di cautela: va messa ogni volta che c\'è un\'azione per il paziente.',
    proposta: `Aggiungi: «${FRASE_CAUTELA}»`,
    sostituzione: frase ? `${frase}${/[.!?]$/.test(frase) ? '' : '.'} ${FRASE_CAUTELA}` : undefined,
  }];
}

// ── Cause mediche escluse: «non è l'orecchio», «la pressione non c'entra» ──
//
// Prova dal vivo del 01/12/2026 sul brand di test (cervicale e vertigini): un
// carosello sulle vertigini al risveglio apriva con «Ti gira la testa appena
// sveglio? Non è l'orecchio» e diceva «in molti casi, l'orecchio non c'entra
// nulla». Le vertigini quando ci si alza dal letto vengono spesso proprio
// dall'orecchio interno o dalla pressione: un fisioterapista non le può
// escludere in un post. Si dice che il collo può essere una delle cause.

const ORGANI_E_DIAGNOSI = String.raw`(?:orecchi[a-zA-ZÀ-ÖØ-öø-ɏ]*|labirint[a-zA-ZÀ-ÖØ-öø-ɏ]*|otolit[a-zA-ZÀ-ÖØ-öø-ɏ]*|pression[a-zA-ZÀ-ÖØ-öø-ɏ]*|cuore|circolazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|cervell[a-zA-ZÀ-ÖØ-öø-ɏ]*|vista|occhi|tiroid[a-zA-ZÀ-ÖØ-öø-ɏ]*|erni[a-zA-ZÀ-ÖØ-öø-ɏ]*|disc[oh][a-zA-ZÀ-ÖØ-öø-ɏ]*|artros[a-zA-ZÀ-ÖØ-öø-ɏ]*|artrit[a-zA-ZÀ-ÖØ-öø-ɏ]*|nerv[oi]|stomac[a-zA-ZÀ-ÖØ-öø-ɏ]*|intestin[a-zA-ZÀ-ÖØ-öø-ɏ]*|ormon[a-zA-ZÀ-ÖØ-öø-ɏ]*|reflusso|sinusit[a-zA-ZÀ-ÖØ-öø-ɏ]*|emicrani[a-zA-ZÀ-ÖØ-öø-ɏ]*)`;
const ARTICOLO = String.raw`(?:l'|la\s+|il\s+|lo\s+|i\s+|le\s+|gli\s+|un\s+|una\s+|un'|colpa\s+(?:dell'|della\s+|del\s+|dello\s+|dei\s+|delle\s+|degli\s+))?`;
const CAUSE_ESCLUSE = new RegExp(
  String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])non\s+(?:è|sono|dipende\s+(?:da|dal|dalla|dall'|dai|dalle|dagli))\s+${ARTICOLO}${ORGANI_E_DIAGNOSI}`
  + String.raw`|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])${ARTICOLO}${ORGANI_E_DIAGNOSI}\s+non\s+c'entra(?:no)?`
  + String.raw`|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])non\s+c'entra(?:no)?\s+(?:nulla|niente|per\s+niente)?\s*${ARTICOLO}${ORGANI_E_DIAGNOSI}`
  + String.raw`|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])non\s+(?:serve|servono|ti\s+serve|c'è\s+bisogno\s+di)\s+(?:andare\s+)?(?:dal|da\s+un[o']?|il|un[o']?|l')?\s*(?:medic[a-zA-ZÀ-ÖØ-öø-ɏ]*|otorin[a-zA-ZÀ-ÖØ-öø-ɏ]*|neurolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|cardiolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|esam[a-zA-ZÀ-ÖØ-öø-ɏ]*|risonanz[a-zA-ZÀ-ÖØ-öø-ɏ]*|lastr[a-zA-ZÀ-ÖØ-öø-ɏ]*)`,
  'giu',
);

/**
 * Frasi che escludono una causa medica di un sintomo: «non è l'orecchio»,
 * «l'orecchio non c'entra», «non serve il medico». «Non è solo l'orecchio»
 * passa: allarga le cause, non ne esclude.
 */
export function causeEscluse(testo: string, chiDato?: Chi): Voce[] {
  const chi = diChi(chiDato);
  const t = String(testo || '');
  // Chi è medico (o un centro con medici) le cause mediche le valuta in visita.
  const proposta = chi?.medico
    ? 'Di\' che le cause possono essere più di una e che si capiscono in visita, non da un post.'
    : `Di' che ${chi?.unaCausa || CAUSA_STORICA}, da valutare in visita, e che le altre le esclude il medico.`;
  return trova(t, CAUSE_ESCLUSE).map(({ frase, parole }) => ({
    tipo: 'cautela' as const,
    frase,
    perche: `Esclude una causa medica («${parole.replace(/^[^a-zA-ZÀ-ÖØ-öø-ɏ]+/u, '')}»): un sintomo può avere più cause e quelle mediche le esclude il medico, non un post.`,
    proposta,
  }));
}

// ── Contro quello che il medico chiede durante la visita o l'esame ──
//
// Prova degli 80 script (16/12/2026): «Durante l'ecografia non serve a nulla
// trattenere il respiro su comando del medico». In un'ecografia dell'addome il
// medico lo chiede davvero, e chi ha sentito il reel non lo fa. Un reel non
// dice mai che un'indicazione data in visita è inutile: si segue e basta.
const CHI_VISITA = String.raw`(?:medic[oi]|dottor[a-zA-ZÀ-ÖØ-öø-ɏ]*|specialist[aie]|cardiolog[oai]|dermatolog[oai]|radiolog[oai]|ecografist[aie]|tecnic[oi]|infermier[aei]|operator[ei]|ostetric[ahe]+|ginecolog[oai]|fisioterapist[aie]|professionist[aie]|personale|chi\s+ti\s+visita)`;
const INUTILE = String.raw`(?:non\s+(?:ti\s+)?serv(?:e|ono|irebbe)(?:\s+(?:a\s+)?(?:nulla|niente|proprio\s+a\s+niente))?|non\s+ha\s+(?:alcun\s+|nessun\s+)?senso|non\s+(?:è|sarebbe)\s+(?:necessari|util|important)[a-zA-ZÀ-ÖØ-öø-ɏ]*|non\s+occorre|non\s+c['’]è\s+(?:alcun\s+|nessun\s+)?bisogno(?:\s+di)?|è\s+(?:del\s+tutto\s+|completamente\s+)?(?:inutil|sbagliat|superflu)[a-zA-ZÀ-ÖØ-öø-ɏ]*|puoi\s+(?:anche\s+)?(?:ignorare|non\s+(?:seguire|ascoltare|fare))|ignora(?:re)?|non\s+(?:seguire|ascoltare|dare\s+retta))`;
const SU_INDICAZIONE = String.raw`(?:(?:su|al|a)\s+(?:comando|ordine|richiesta|indicazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|invito|cenno)\s+(?:del|dello|della|dell['’]|dei|degli|di)\s*${CHI_VISITA}|(?:quando|se|come)\s+(?:te\s+lo\s+|ti\s+)(?:chied|dic|indic|suggeris|ordin)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:il|lo|la|l['’])\s*${CHI_VISITA}|(?:quando|se|come)\s+(?:il|lo|la|l['’])\s*${CHI_VISITA}\s+(?:te\s+lo\s+|ti\s+)(?:chied|dic|indic|suggeris|ordin)[a-zA-ZÀ-ÖØ-öø-ɏ]*|(?:le\s+|alle\s+)?(?:indicazion|istruzion|richiest)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:del|dello|della|dell['’]|dei|degli|di)\s*${CHI_VISITA})`;
// «Non serve preoccuparsi quando il medico ti chiede un altro esame» va bene, e
// anche «non serve forzare se il fisioterapista ti chiede di fermarti».
const CONTRO_CHI_VISITA = new RegExp(String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])${INUTILE}(?![a-zA-ZÀ-ÖØ-öø-ɏ])(?!\s+(?:aver[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+)?(?:preoccup|agit|allarm|spavent|paur|vergogn|imbarazz|ansi|timor)[a-zA-ZÀ-ÖØ-öø-ɏ]*)[^.!?,;:\n]{0,70}?[^a-zA-ZÀ-ÖØ-öø-ɏ]${SU_INDICAZIONE}(?![a-zA-ZÀ-ÖØ-öø-ɏ])(?!\s+(?:di|un|una|dei|delle)\s+(?!far))`, 'giu');
// «Non serve trattenere il respiro», detto di un'ecografia o di una
// radiografia anche senza nominare il medico. In un esercizio («non trattenere
// il respiro mentre sali») è un consiglio giusto.
const RESPIRO_INUTILE = new RegExp(String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:${INUTILE}|non\s+(?:devi|bisogna)(?:\s+mai)?|evita(?:re)?\s+di|mai)\s+(?:dover\s+)?(?:trattenere|bloccare|fermare)\s+(?:il\s+)?(?:respiro|fiato)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`, 'giu');
const ESAME_CON_IMMAGINI = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:ecografi|ecocardio|ecocolor|ecodoppler|radiografi|lastr|risonanz|scintigrafi|mammografi|elettrocardiogramm|sonda)[a-zA-ZÀ-ÖØ-öø-ɏ]*|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:tac|ecg|moc)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

/** Le frasi che dicono inutile quello che il medico chiede durante la visita o l'esame. */
export function controChiVisita(testo: unknown): Voce[] {
  const t = String(testo ?? '');
  const trovate = [...trova(t, CONTRO_CHI_VISITA), ...(ESAME_CON_IMMAGINI.test(t) ? trova(t, RESPIRO_INUTILE) : [])];
  const viste = new Set<string>();
  const voci: Voce[] = [];
  for (const { frase, parole } of trovate) {
    if (viste.has(frase)) continue;
    viste.add(frase);
    const respiro = /(?:respir|fiato)/iu.test(frase);
    voci.push({
      tipo: 'cautela',
      frase,
      perche: `Dice che non serve una cosa che il medico può chiedere durante la visita o l'esame («${parole.replace(/^[^a-zA-ZÀ-ÖØ-öø-ɏ]+/u, '').trim()}»): chi ascolta poi non la fa.`,
      proposta: `Di' di seguire quello che chiede sul momento${respiro ? ': «Se il medico ti chiede di trattenere il respiro, fallo: bastano pochi secondi»' : ', e spiega a cosa serve'}.`,
    });
  }
  return voci;
}

/** Aggiunge la frase di cautela in fondo se il testo ne ha bisogno e non ce l'ha. */
export function conCautela(testo: string): string {
  const t = String(testo || '').trim();
  return autotestSenzaCautela(t).length ? `${t}${/[.!?]$/.test(t) ? '' : '.'} ${FRASE_CAUTELA}` : t;
}

// ── Fatti: numeri, durate, prezzi, anni ──

const NUMERI_FATTO = /\b\d+(?:[.,]\d+)?\s*(?:minut[a-zA-ZÀ-ÖØ-öø-ɏ]*|or[ae]\b|giorn[a-zA-ZÀ-ÖØ-öø-ɏ]*|settiman[a-zA-ZÀ-ÖØ-öø-ɏ]*|mes[ei]\b|ann[io]\b|€|euro\b|%|sedut[ae]\b|pazient[ie]\b|studi\b|sed[ei]\b)|\b(?:un'ora(?:\s+e\s+mezza)?|mezz'ora|un\s+quarto\s+d'ora)\b|\bdalle\s+\d{1,2}(?:[.:]\d{2})?\s+alle\s+\d{1,2}(?:[.:]\d{2})?/giu;

function normalizzaNumeri(s: string): string {
  return String(s || '').toLocaleLowerCase('it').replace(/\s+/g, ' ');
}

/**
 * Numeri, durate, prezzi e orari che il generatore scrive ma che nel Brand Kit
 * (fonti) non ci sono: «la prima visita dura un'ora» quando il Kit non lo dice.
 * Non blocca: chiede «l'ho scritto io: è vero?».
 */
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const GIORNI_SETTIMANA = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const DATE_FATTO = new RegExp(String.raw`\b\d{1,2}\s+(?:${MESI.join('|')})\b`, 'giu');

// Prova dal vivo del 09/12/2026 dopo la #51: «Questo schema si presenta spesso
// nei pazienti che arrivano in studio», «È un quadro frequente nei pazienti
// che vedo in studio», «Molti dei pazienti che arrivano in studio…». Le frasi
// fisse non bastano: si guarda la frase intera, una parola di frequenza o di
// quantità vicina (entro 60 lettere, senza passare il punto) ai pazienti dello
// studio. «Sempre» da solo no: «ai pazienti che vedo dico sempre…» è metodo.
const FREQUENZA_STUDIO = String.raw`\b(?:spesso|frequent[a-zA-ZÀ-ÖØ-öø-ɏ]*|molt[ei]|tant[ei]|sempre\s+più|la\s+maggior\s+parte|quasi\s+tutt[ei]|ricorrent[a-zA-ZÀ-ÖØ-öø-ɏ]*|tipic[a-zA-ZÀ-ÖØ-öø-ɏ]*|di\s+solito|solitamente|regolarmente|continuamente)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`;
const PAZIENTI_DELLO_STUDIO = String.raw`\b(?:pazienti|persone|clienti)\s+che\s+(?:(?:vedo|visito|tratto|seguo|valuto|incontro|ricevo|accolgo)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|(?:arrivano|vengono)\s+(?:in\s+studio|da\s+me|in\s+visita|nel\s+mio\s+studio|nel\s+nostro\s+studio|in\s+ambulatorio|alla\s+prima\s+visita)(?![a-zA-ZÀ-ÖØ-öø-ɏ]))`;
const QUANTI_PAZIENTI = String.raw`\b(?:molt[ei]|tant[ei]|la\s+maggior\s+parte|quasi\s+tutt[ei])\s+(?:(?:dei|delle|degli)\s+)?(?:pazienti|persone|casi)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`;
// Solo lo studio di chi parla: «andare in studio» da solo è di chi ascolta.
const MIO_STUDIO = String.raw`\b(?:nel\s+mio\s+studio|nel\s+nostro\s+studio|qui\s+in\s+studio|in\s+studio\s+da\s+me|da\s+me)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`;
const VICINO = String.raw`[^.!?\n]{0,60}?`;

// Esperienza dello studio raccontata come fatto (v5: «Ogni settimana in studio
// vedo persone...»): è un numero sullo studio anche senza cifre.
const ESPERIENZA_INVENTATA = new RegExp(
  String.raw`\bogni\s+(?:giorno|settimana|mese|anno)\s+(?:in\s+studio\s+|nel\s+mio\s+studio\s+|in\s+ambulatorio\s+)?(?:vedo|visito|tratto|incontro|ricevo|seguo|arrivano|vengono)\b|\b(?:centinaia|migliaia|decine)\s+di\s+(?:pazienti|persone|casi)\b|\bin\s+(?:\d+|tanti|molti)\s+anni\s+di\s+(?:lavoro|esperienza|carriera)\b`
  // Revisione v6: «Vedo spesso pazienti che…», «Nel mio studio arrivano ogni
  // settimana…»: esperienza dichiarata anche senza numeri.
  // Prove dal vivo dell'08-09/12/2026: anche «valuto», e «sempre più» non
  // passava (\b dopo la «ù» non scatta).
  + String.raw`|\b(?:vedo|visito|tratto|incontro|ricevo|seguo|valuto)\s+(?:spesso|sempre\s+più(?:\s+spesso)?|di\s+frequente|frequentemente|regolarmente|continuamente|quotidianamente|di\s+continuo|tutti\s+i\s+giorni|ogni\s+(?:giorno|settimana|mese))(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  + String.raw`|\b(?:nel\s+mio\s+studio|nel\s+nostro\s+studio|in\s+studio|in\s+ambulatorio|da\s+me)\s+(?:arrivano|vengono|vedo|ricevo|tratto|seguo|incontro|valuto)\s+(?:spesso|sempre|ogni|tutti\s+i|di\s+continuo|tant[a-zA-ZÀ-ÖØ-öø-ɏ]*|molt[a-zA-ZÀ-ÖØ-öø-ɏ]*|decine|centinaia)`
  // Prova dal vivo del 09/12/2026: «Spesso vedo persone che arrivano in
  // visita…», con la frequenza prima del verbo, passava senza avviso.
  + String.raw`|\b(?:spesso|sempre\s+più(?:\s+spesso)?|di\s+frequente|frequentemente|regolarmente|continuamente|quotidianamente|di\s+continuo|tutti\s+i\s+giorni)\s+(?:(?:in\s+studio|nel\s+mio\s+studio|in\s+ambulatorio|in\s+visita)\s+)?(?:vedo|visito|tratto|incontro|ricevo|seguo|valuto)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  // E chi «arriva in studio» detto come abitudine: «Molti pazienti arrivano
  // in visita convinti che…», «Spesso vengono da me persone…».
  + String.raw`|\b(?:spesso|sempre\s+più(?:\s+spesso)?|molt[eiao]|tant[eiao])\s+(?:(?:persone|pazienti)\s+)?(?:arrivano|vengono)\s+(?:in\s+studio|in\s+visita|da\s+me|nel\s+mio\s+studio|in\s+ambulatorio)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  + `|${FREQUENZA_STUDIO}${VICINO}${PAZIENTI_DELLO_STUDIO}|${PAZIENTI_DELLO_STUDIO}${VICINO}${FREQUENZA_STUDIO}`
  + `|${QUANTI_PAZIENTI}${VICINO}${MIO_STUDIO}|${MIO_STUDIO}${VICINO}${QUANTI_PAZIENTI}`,
  'giu',
);

// Parole che non dicono «di cosa» è un numero: il confronto del contesto le salta.
// Revisione v6: anche le parole generiche dello studio («studio», «nostro»,
// «durerà»), che non dicono di cosa parla il numero.
const PAROLE_DEBOLI = new Set(['minuti', 'minuto', 'ore', 'ora', 'giorni', 'giorno', 'settimane', 'settimana', 'mesi', 'mese', 'anni', 'anno', 'euro', 'circa', 'dura', 'durata', 'durano', 'durera', 'durare', 'costa', 'costo', 'costano', 'sono', 'della', 'delle', 'dello', 'degli', 'nella', 'nelle', 'sulla', 'questa', 'questo', 'quella', 'quello', 'ogni', 'prima', 'sedute', 'seduta', 'studio', 'studi', 'fatti', 'fatto', 'nostro', 'nostra', 'nostri', 'nostre', 'presso', 'dentro']);
// Le etichette del testo del Kit (testoDelKit: «Fatti dello studio: …»,
// «Servizi: …») non sono contesto: «Fatti dello studio: la prima visita dura
// 45 minuti» faceva passare «Nel mio studio il tuo appuntamento durerà 45 minuti».
const ETICHETTA_KIT = /^\s*(?:studio|descrizione|mission|identit[àa]|pazienti|servizi|categorie|temi|vantaggi|inviti|fatti\s+dello\s+studio)\s*:\s*/iu;
function paroleDiContesto(s: string): string[] {
  return String(s || '').replace(ETICHETTA_KIT, '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it')
    .split(/[^a-zA-ZÀ-ÖØ-öø-ɏ]+/u).filter((w) => w.length >= 4 && !PAROLE_DEBOLI.has(w)).map((w) => w.slice(0, 5));
}

/**
 * Numeri, durate, prezzi, orari e date che il generatore scrive ma che nel
 * Brand Kit (fonti: Kit + richiesta) non ci sono: «la prima visita dura
 * un'ora» quando il Kit non lo dice, «a partire da martedì 7 gennaio» quando
 * la riapertura non l'ha data nessuno. Anche un numero vero usato per un'altra
 * cosa (v5: il Kit dice «la prima visita dura 45 minuti», il post scrive «il
 * tuo appuntamento durerà circa 45 minuti»). Non blocca: chiede «è vero?».
 */
export function fattiNonNelKit(testo: string, fonti: string, opz: { soloContraddizioni?: boolean } = {}): Voce[] {
  const t = String(testo || '');
  const kit = normalizzaNumeri(fonti);
  const frasiKit = frasiDi(String(fonti || ''));
  const voci: Voce[] = [];
  const re = new RegExp(`${NUMERI_FATTO.source}|${DATE_FATTO.source}`, 'giu');
  for (const { frase, parole } of trova(t, re)) {
    const p = normalizzaNumeri(parole);
    const cifra = p.match(/\d+(?:[.,]\d+)?/)?.[0];
    const nelKit = kit.includes(p) || (cifra && new RegExp(`(^|[^\\d])${cifra.replace('.', '\\.')}([^\\d]|$)`).test(kit));
    if (!nelKit) {
      // Senza la richiesta (Archivio, Contenuti salvati, Programma) un numero o
      // una data può averli scritti il terapista: non si dice «l'ho scritto io».
      if (opz.soloContraddizioni) continue;
      voci.push({
        tipo: 'fatto',
        frase,
        perche: `«${parole}»: questo l'ho scritto io, nel Brand Kit e nella richiesta non c'è. È vero?`,
        proposta: 'Se non è un dato vero dello studio, toglilo; se lo è, scrivilo nel Brand Kit in «Fatti dello studio».',
      });
      continue;
    }
    // Il numero c'è: si controlla che parli della stessa cosa.
    const conCifra = frasiKit.filter((f) => cifra && new RegExp(`(^|[^\\d])${cifra.replace('.', '\\.')}([^\\d]|$)`).test(f));
    if (conCifra.length === 0) continue;
    const qui = new Set(paroleDiContesto(frase));
    const stessaCosa = conCifra.some((f) => {
      const ctx = paroleDiContesto(f);
      return ctx.length === 0 || ctx.some((w) => qui.has(w));
    });
    if (!stessaCosa) {
      voci.push({
        tipo: 'fatto',
        frase,
        perche: `«${parole}» nel Brand Kit si riferisce a un'altra cosa («${conCifra[0]}»).`,
        proposta: 'Un fatto dello studio si cita solo per la cosa a cui si riferisce.',
      });
    }
  }
  for (const { frase, parole } of trova(t, ESPERIENZA_INVENTATA)) {
    if (kit.includes(normalizzaNumeri(parole))) continue;
    voci.push({
      tipo: 'fatto',
      frase,
      perche: `«${parole}»: racconta l'esperienza dello studio come un fatto, ma nel Brand Kit non c'è. È vero?`,
      proposta: 'Se non è scritto nei Fatti dello studio, dillo senza numeri e senza frequenze.',
    });
  }
  return voci;
}

/**
 * Giorni della settimana che non tornano col calendario (v5: «martedì 7
 * gennaio», e il 7 gennaio 2027 è giovedì). Senza l'anno si prende la prossima
 * volta che quella data arriva.
 */
export function giorniSbagliati(testo: string, oggi: Date = new Date()): Voce[] {
  const t = String(testo || '');
  const re = new RegExp(String.raw`\b(${GIORNI_SETTIMANA.map((g) => g.replace('ì', '[iì]')).join('|')})\s+(\d{1,2})\s+(${MESI.join('|')})(?:\s+(\d{4}))?`, 'giu');
  const voci: Voce[] = [];
  for (const m of t.matchAll(re)) {
    const giornoScritto = m[1].toLocaleLowerCase('it').replace(/i$/, 'ì');
    const g = Number(m[2]);
    const mese = MESI.indexOf(m[3].toLocaleLowerCase('it'));
    let anno = m[4] ? Number(m[4]) : oggi.getFullYear();
    if (!m[4]) {
      const questa = new Date(anno, mese, g);
      const settimanaFa = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() - 7);
      if (questa < settimanaFa) anno += 1;
    }
    const data = new Date(anno, mese, g);
    if (data.getMonth() !== mese) continue;
    const giusto = GIORNI_SETTIMANA[data.getDay()];
    if (giusto === giornoScritto) continue;
    const frase = fraseIntorno(t, m.index ?? 0);
    voci.push({
      tipo: 'data',
      frase,
      perche: `«${m[0]}»: il ${g} ${MESI[mese]} ${anno} è ${giusto}.`,
      proposta: `Scrivi «${giusto} ${g} ${MESI[mese]}», oppure togli il giorno della settimana.`,
      sostituzione: frase.replace(m[0], `${m[1][0] === m[1][0].toLocaleUpperCase('it') ? giusto.charAt(0).toLocaleUpperCase('it') + giusto.slice(1) : giusto} ${m[2]} ${m[3]}${m[4] ? ' ' + m[4] : ''}`),
    });
  }
  return voci;
}

/** Giorno della settimana di una data, per i prompt degli avvisi (v5). */
export function calendarioPerPrompt(oggi: Date = new Date(), giorni = 60): string {
  const righe: string[] = [];
  for (let i = 0; i < giorni; i += 1) {
    const d = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() + i);
    if (i === 0 || d.getDate() === 1 || [24, 25, 26, 31, 6, 7].includes(d.getDate())) {
      righe.push(`${GIORNI_SETTIMANA[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]} ${d.getFullYear()}`);
    }
  }
  return righe.join(' · ');
}

// Dati che la richiesta chiede e che i Fatti dello studio non hanno (v5: «La
// prima visita: quanto dura, quanto costa e dove si parcheggia» → costo e
// parcheggio saltati in silenzio).
const DATI_CHIESTI: [RegExp, RegExp, string][] = [
  [/\bcost[oa]\b|\bquanto\s+cost|\bprezz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btariff[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpagare\b/iu, /\b\d+\s*(?:€|euro)|\bcost[oa]\b|\bprezz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btariff[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bgratuit[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu, 'costo'],
  [/\bparcheg[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu, /\bparcheg[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bposteggi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\blasciare\s+(?:l'auto|la\s+macchina|l'automobile)|\bspazio\s+per\s+(?:l'auto|la\s+macchina|lasciare|parcheggiare)/iu, 'parcheggio'],
  [/\borari?\b|\bquando\s+(?:siete|sei|è)\s+apert|\bapert[oi]\s+(?:il|la|di)\b/iu, /\borari?\b|\bdalle\s+\d|\bapert[oi]\b/iu, 'orari'],
  [/\bquanto\s+dura\b|\bdurata\b/iu, /\bdur(?:a|ata|ano)\b|\b\d+\s*minut/iu, 'durata'],
  [/\bdove\s+(?:si\s+trova|siete|sei|è\s+lo\s+studio)|\bindirizz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcome\s+(?:si\s+)?arriv/iu, /\bvia\b|\bpiazza\b|\bcorso\b|\bindirizz[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu, 'indirizzo'],
  [/\bcome\s+(?:si\s+)?prenot[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bprenotazion[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu, /\bprenot[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bwhatsapp\b|\btelefon[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bchiam[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu, 'come si prenota'],
];

// ── Fatti sullo studio letti nel testo finito (rev8) ──
//
// Note revisione v6: «In studio lo chiamo il circolo vizioso del sollievo
// temporaneo», «In studio valutiamo ogni giorno la rigidità mattutina con test
// mirati», un parcheggio inventato («con spazio per lasciare l'auto») mentre il
// semaforo diceva «Non ho parlato di costo, parcheggio e durata». Ora si legge
// il testo finito: ogni frase che parte da «in studio», «nel nostro studio»,
// «da noi» si confronta col Brand Kit; parcheggio, indirizzo e come si arriva
// scritti nel testo si confrontano coi Fatti dello studio. La richiesta non
// conta: «dove si parcheggia» chiesto dal terapista non dice dov'è il parcheggio.

const LUOGO_STUDIO = String.raw`in\s+studio|qui\s+in\s+studio|nel\s+(?:nostro|mio)\s+(?:studio|centro|ambulatorio)|in\s+ambulatorio|da\s+noi|da\s+me`;
const inizioLuogo = (luoghi: string) => new RegExp(String.raw`^\s*[«"“(]?\s*(?:e\s+|ma\s+|così\s+|poi\s+)?(?:${luoghi})(?![a-zA-ZÀ-ÖØ-öø-ɏ])[\s,:]*`, 'iu');
const INIZIO_STUDIO = inizioLuogo(LUOGO_STUDIO);
// Revisione 15: il centro dice anche «Nel centro…», «Al centro…», «Nel nostro
// poliambulatorio…»; la palestra «Nella nostra palestra…». «Al centro della
// schiena» e «Nel centro storico» non sono il centro di chi pubblica. Per lo
// studio resta l'inizio di sempre.
const INIZIO_CENTRO = inizioLuogo(String.raw`${LUOGO_STUDIO}|nel\s+(?:nostro|mio)\s+poliambulatorio|(?:qui\s+)?(?:nel|al)\s+(?:centro|poliambulatorio)(?!\s+(?:d(?:i|el|ello|ella|ei|egli|elle)\s|dell['’]|storic|citt|commercial|esatt|sportiv))`);
const INIZIO_PALESTRA = inizioLuogo(String.raw`${LUOGO_STUDIO}|nella\s+(?:nostra|mia)\s+palestra|qui\s+in\s+palestra`);
const inizioDi = (chi: Chi): RegExp => (luogoDi(chi) === 'centro' ? INIZIO_CENTRO : luogoDi(chi) === 'palestra' ? INIZIO_PALESTRA : INIZIO_STUDIO);
// Parole che ogni frase sullo studio può avere senza dire un fatto («In studio
// ne parliamo con calma», «In studio usiamo la tecar» col Kit che ha la tecar).
const GENERICHE_STUDIO = new Set(['parli', 'parla', 'parlo', 'veder', 'vedia', 'vedo', 'capia', 'capir', 'capis', 'spieg', 'ascol', 'insie', 'calma', 'guard', 'valut', 'parti', 'parte', 'inizi', 'ognun', 'perso', 'tuoi', 'sempr', 'solo', 'anche', 'molto', 'tutto', 'tutti', 'cosa', 'come', 'dove', 'quand', 'perch', 'senza', 'dopo', 'dolor', 'fasti', 'probl', 'situa', 'caso', 'casi', 'corpo', 'muovi', 'muove', 'movim', 'visit', 'perco', 'tratt', 'esame', 'stori', 'momen', 'tempo', 'doman', 'rispo', 'propo', 'lavor', 'facci', 'fare', 'senti', 'prova', 'chied', 'racco', 'spazi', 'usiam', 'usare', 'utili', 'abbia', 'offri', 'segui', 'siamo', 'lavor', 'pazie', 'trovi', 'trova', 'aspet', 'accog', 'dedic', 'nostr', 'vostr', 'quest', 'quell', 'altro', 'altri', 'possi', 'puoi', 'vuoi', 'serve', 'servo', 'bisog', 'scopr', 'impar', 'aiuti', 'aiuta', 'aiuto', 'venir', 'vieni']);

// Prova dell'08/12 sera: «la prima seduta dura cinquanta minuti esatti» e
// «dedico 50 minuti alla prima visita proprio per capire dove nasce
// l'affaticamento» uscivano come fatti non nel Kit, che dice «La prima visita
// dura 50 minuti». I numeri in lettere si leggono come cifre e contano come
// parole; lo scopo («per capire…», «così da…») non è un fatto sullo studio.
const NUMERI_IN_LETTERE: [RegExp, string][] = ([
  ['quarantacinque', '45'], ['trentacinque', '35'], ['venticinque', '25'], ['novanta', '90'], ['sessanta', '60'], ['cinquanta', '50'],
  ['quaranta', '40'], ['trenta', '30'], ['venti', '20'], ['quindici', '15'], ['dodici', '12'], ['dieci', '10'], ['nove', '9'],
  ['otto', '8'], ['sette', '7'], ['cinque', '5'], ['quattro', '4'], ['tre', '3'], ['due', '2'],
] as [string, string][]).map(([p, c]) => [new RegExp(`(^|[^a-zA-ZÀ-ÖØ-öø-ɏ])${p}(?![a-zA-ZÀ-ÖØ-öø-ɏ])`, 'giu'), c]);
function conNumeriInCifre(s: string): string {
  return NUMERI_IN_LETTERE.reduce((t, [re, c]) => t.replace(re, `$1${c}`), String(s || ''));
}
function paroleEDiNumeri(s: string): string[] {
  const t = conNumeriInCifre(s);
  return [...paroleDiContesto(t), ...(t.match(/\d+/gu) || [])];
}
const SCOPO_IN_CODA = /[,;:]?\s+(?:proprio\s+)?(?:per|perché|perche|affinché|così\s+da|in\s+modo\s+da)\s+[^.!?]*[.!?]*\s*$/iu;

// Prova degli 80 script (16/12/2026), centro medico senza Fatti nel Kit: «Puoi
// consultare le indicazioni sulla nostra bacheca digitale», «la stesura
// immediata del referto… prima che tu vada via», «i nostri specialisti
// utilizzano strumenti dedicati». L'avviso usciva in 2 script su 70, perché si
// guardavano solo le frasi che cominciano con «nel nostro centro». Queste sono
// cose che chi ascolta si aspetta di trovare: si guardano ovunque nella frase.
const NOSTRO = String.raw`(?:nostr[oaie]|mi[oae]|miei)`;
const COSA_DI_CHI_PUBBLICA = String.raw`(?:bachec[a-zA-ZÀ-ÖØ-öø-ɏ]*|app|applicazion[ei]|portal[ei]|piattaform[a-zA-ZÀ-ÖØ-öø-ɏ]*|are[ae]\s+riservat[a-zA-ZÀ-ÖØ-öø-ɏ]*|software|gestional[ei]|macchinar[a-zA-ZÀ-ÖØ-öø-ɏ]*|apparecchi[a-zA-ZÀ-ÖØ-öø-ɏ]*|strumentazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|attrezzatur[a-zA-ZÀ-ÖØ-öø-ɏ]*|tecnologi[ae]|ecograf[oi]|laborator[a-zA-ZÀ-ÖØ-öø-ɏ]*|newsletter|totem|tablet|call\s+center|numero\s+verde|navett[a-zA-ZÀ-ÖØ-öø-ɏ]*|spogliato[a-zA-ZÀ-ÖØ-öø-ɏ]*|camerin[a-zA-ZÀ-ÖØ-öø-ɏ]*|sal[ae]\s+d['’]attesa|convenzion[a-zA-ZÀ-ÖØ-öø-ɏ]*|opuscol[a-zA-ZÀ-ÖØ-öø-ɏ]*|questionari[a-zA-ZÀ-ÖØ-öø-ɏ]*|canal[ei]\s+(?:telegram|whatsapp|dedicat)[a-zA-ZÀ-ÖØ-öø-ɏ]*)`;
const COSA_NOSTRA = new RegExp(String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])${NOSTRO}\s+(?:(?:nuov|modern|apposit|comod|pratic)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+)?(${COSA_DI_CHI_PUBBLICA})(?![a-zA-ZÀ-ÖØ-öø-ɏ])`, 'giu');
const STRUMENTO_VANTATO = new RegExp(String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])((?:strument|apparecch|macchinar|tecnologi|attrezzatur|dispositiv|ecograf|sond)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:molto\s+|più\s+)?(?:(?:dedicat|avanzat|modern|innovativ|sofisticat|digital|evolut|potent|specializzat)[a-zA-ZÀ-ÖØ-öø-ɏ]*|all['’]avanguardia|di\s+(?:ultima|nuova)\s+generazione|di\s+(?:alta\s+)?precisione|ad\s+alta\s+(?:risoluzione|definizione)))(?![a-zA-ZÀ-ÖØ-öø-ɏ])`, 'giu');
const SCHERMO_PER_TE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])((?:schermo|monitor)\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,3}(?:davanti|di\s+fronte|accanto)\s+a\s+te)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu;
/** La frase parla di chi pubblica: «i nostri specialisti», «nel centro», «da noi», «utilizziamo». */
const PARLA_DI_NOI = new RegExp(String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:nostr[oaie]|nel\s+(?:mio\s+)?(?:centro|poliambulatorio)|del\s+centro|da\s+noi|da\s+me|in\s+(?:studio|ambulatorio|palestra)|utilizziamo|usiamo|abbiamo|disponiamo|impieghiamo|utilizzo|uso|dispongo)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`, 'iu');
// Il referto: cosa, consegnato, quando. «Si conclude con la stesura del
// referto» non dice quando; «porta subito i vecchi referti» è di chi ascolta.
const IL_REFERTO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:refert[oi]|risultat[oi]\s+(?:dell|degli|del)[a-zA-ZÀ-ÖØ-öø-ɏ]*|descrizione\s+clinica|quadro\s+(?:completo|clinico))(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
const CONSEGNATO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:stesur[a-zA-ZÀ-ÖØ-öø-ɏ]*|consegn[a-zA-ZÀ-ÖØ-öø-ɏ]*|redazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|rilasci[a-zA-ZÀ-ÖØ-öø-ɏ]*|compilazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|elabor[a-zA-ZÀ-ÖØ-öø-ɏ]*|scriv[eo]n?o?|ricev(?:i|e|erai|ere)|avrai|hai\s+(?:già\s+)?(?:in\s+mano\s+)?il|esci\s+con|darti|ti\s+(?:diamo|lasciamo|do|lascio)|ritir[a-zA-ZÀ-ÖØ-öø-ɏ]*|pront[oi])(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
const CONSEGNATO_QUANDO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(immediat[a-zA-ZÀ-ÖØ-öø-ɏ]*|subito(?:\s+dopo)?|in\s+giornata|seduta\s+stante|sul\s+momento|lo\s+stesso\s+giorno|in\s+pochi\s+minuti|entro\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+|\d+)\s+(?:minut|or[ae]|giorn)[a-zA-ZÀ-ÖØ-öø-ɏ]*|al\s+termine|a(?:lla)?\s+fine|prima\s+(?:che\s+(?:tu\s+)?(?:vada|esca|te\s+ne\s+vada)|di\s+(?:uscire|andare\s+via|andartene|tornare\s+a\s+casa)))(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
const REFERTO_DI_CHI_ASCOLTA = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:refert[oi]\s+(?:passat|precedent|vecchi|dei\s+(?:controlli|esami))[a-zA-ZÀ-ÖØ-öø-ɏ]*|vecchi\s+refert[oi]|(?:quando|se|appena)\s+(?:ricevi|ritiri|hai)|portal[oi]|fall[oi]\s+(?:leggere|vedere)|consegna(?:li|lo|re)?\s+(?:i|tutti)(?![a-zA-ZÀ-ÖØ-öø-ɏ]))/iu;
// Solo per un centro, dove chi registra parla a nome di altri: un'abitudine
// detta come regola («I nostri medici fissano sempre lo schermo», «Non
// iniziamo mai la scansione senza…»). Spiegare, consigliare, rispondere e
// restare a disposizione non sono fatti da controllare.
const GENTE_DEL_CENTRO = String.raw`(?:medic[io]|specialist[iae]|dottor[a-zA-ZÀ-ÖØ-öø-ɏ]*|professionist[iae]|fisioterapist[iae]|cardiolog[io]|dermatolog[io]|ecografist[iae]|infermier[iea]|operator[ie]|nutrizionist[iae]|osteopat[iae]|tecnic[io])`;
const DI_CORTESIA = String.raw`(?:spieg|consigl|invit|chied|rispond|accogl|aiut|ricord|dic|dir|sugger|raccomand|ascolt|s(?:ono|arann)|rest|riman|possono|cerc|sann|sa(?![a-zA-ZÀ-ÖØ-öø-ɏ]))`;
const SEMPRE_O_MAI = String.raw`(?:sempre|mai)(?!\s+(?:a\s+(?:tua\s+)?disposizion|disponibil|pront|felic|al\s+tuo|più))(?![a-zA-ZÀ-ÖØ-öø-ɏ])`;
const REGOLA_DEL_CENTRO = new RegExp(
  String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])((?:i\s+nostri|le\s+nostre|il\s+nostro|la\s+nostra)\s+${GENTE_DEL_CENTRO}\s+(?:non\s+)?(?!(?:ti\s+|vi\s+)?${DI_CORTESIA})[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+${SEMPRE_O_MAI})`
  + String.raw`|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])((?:non\s+)?(?:seguiamo|iniziamo|cominciamo|controlliamo|misuriamo|eseguiamo|effettuiamo|verifichiamo|registriamo|confrontiamo|organizziamo|visitiamo|esaminiamo|analizziamo|programmiamo)\s+${SEMPRE_O_MAI})(?=[^.!?\n]*(?:scansion|visit|esam|sedut|controll|sequenz|protocoll|cartell|refert|ecografi|clinic))`,
  'giu',
);

// Prova dal vivo del 16/12/2026, PR #60: «Ogni esame viene eseguito dedicando
// tutto il tempo necessario a ogni singola fase». Quanto tempo si dedica lo sa
// il centro; «dedica il tempo che serve al riposo» è un consiglio a chi ascolta.
const TEMPO_DEDICATO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])((?:dedicando|dedichiamo|dedicano|dedicat[oi])\s+(?:a\s+(?:te|ogni\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+)\s+|sempre\s+)?(?:tutto\s+)?(?:il|del)\s+(?:giusto\s+)?tempo)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

/** Cose, strumenti, tempi del referto e regole del centro che il Brand Kit non ha, in qualunque punto della frase. */
function coseDelCentroInventate(testo: string, kit: string, chi: Chi, richiesta: string): Voce[] {
  const t = String(testo || '');
  const note = `${kit || ''}\n${richiesta || ''}`;
  const K = new Set(note.split('\n').flatMap((x) => paroleEDiNumeri(x)));
  const nelKit = (x: string) => {
    const w = paroleEDiNumeri(x);
    return w.length ? w.some((y) => K.has(y)) : normalizzaNumeri(note).includes(normalizzaNumeri(x).trim());
  };
  const voci: Voce[] = [];
  const metti = (frase: string, cosa: string) => {
    if (!frase || voci.some((v) => v.frase === frase)) return;
    voci.push({
      tipo: 'fatto',
      frase,
      perche: `${cosa}, ma nel Brand Kit non c'è: l'ho scritto io. È vero?`,
      proposta: 'Se non è vero, togli quella parte o dillo in generale; se lo è, scrivilo nel Brand Kit in «Fatti dello studio».',
    });
  };
  for (const f of frasiDi(t)) {
    for (const m of f.matchAll(COSA_NOSTRA)) if (!nelKit(m[1])) metti(f, `Nomina una cosa ${delLuogoDi(chi)} («${m[1].trim()}»)`);
    if (PARLA_DI_NOI.test(f)) {
      for (const m of [...f.matchAll(STRUMENTO_VANTATO), ...f.matchAll(SCHERMO_PER_TE)]) if (!nelKit(m[1])) metti(f, `Dice cosa c'è ${nelLuogoDi(chi)} («${m[1].trim()}»)`);
    }
    const tempo = f.match(TEMPO_DEDICATO)?.[1];
    if (tempo && !/(?:^|\n)[^\n]*dedic/iu.test(note)) metti(f, `Dice quanto tempo si dedica («${tempo.trim()}»)`);
    const quando = f.match(CONSEGNATO_QUANDO)?.[1];
    if (quando && IL_REFERTO.test(f) && CONSEGNATO.test(f) && !REFERTO_DI_CHI_ASCOLTA.test(f)
      && !frasiDi(note).some((x) => /refert/iu.test(x))) metti(f, `Dice quando è pronto il referto («${quando.trim()}»)`);
    if (luogoDi(chi) === 'centro') {
      for (const m of f.matchAll(REGOLA_DEL_CENTRO)) metti(f, `Racconta una regola del centro («${(m[1] || m[2]).trim()}»)`);
    }
  }
  return voci;
}

// «Nel nostro centro puoi chiedere in segreteria…», «ti consigliamo di…»,
// «spieghiamo sempre che ogni esame…»: un invito o un consiglio, non un fatto.
const INVITO_O_CONSIGLIO = /^(?:puoi\s+(?:sempre\s+|anche\s+)?(?:chieder|domandar|prenotar|telefonar|chiamar|scriver)[a-zA-ZÀ-ÖØ-öø-ɏ]*|chiedi|(?:ti\s+|vi\s+)?(?:consigli|invit|ricord|sugger|raccomand)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s|(?:ti\s+)?spieg(?:o|hiamo)\s+(?:sempre\s+)?che\s)/iu;

// Prova dal vivo del 16/12/2026: «Quando arrivi da noi, ti fermi qualche minuto
// sul lettino», «Quando arrivi nel centro per un'ecografia, controlliamo subito
// i tuoi vecchi esami»: racconta il centro come «Nel nostro centro…», ma la
// frase comincia in un altro modo e l'avviso non usciva. Conta solo se dopo la
// virgola si dice cosa succede lì; «Quando arrivi da noi, porta i referti» è un
// consiglio, «ti spieghiamo ogni passaggio» è cortesia.
const DA_NOI = String.raw`(?:da\s+(?:noi|me)|in\s+(?:studio|ambulatorio|palestra|poliambulatorio)|(?:nel|al|in)\s+(?:(?:nostro|mio|questo)\s+)?(?:centro|studio|ambulatorio|poliambulatorio)(?!\s+(?:d(?:i|el|ello|ella|ei|egli|elle)\s|dell['’]|storic|citt|commercial|esatt|sportiv))|nella\s+(?:nostra|mia)\s+palestra)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`;
const QUANDO_ARRIVI = new RegExp(String.raw`^\s*[«"“(]?\s*(?:e\s+|ma\s+|poi\s+)?(?:(?:quando|appena|una\s+volta\s+che)\s+(?:arriv|entr|vien|ti\s+(?:present|sottopon)|esegu|effettu|prenot|fai(?![a-zA-ZÀ-ÖØ-öø-ɏ])|facc)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+|prima\s+d(?:i|ell['’]|ella|el)\s*)[^,.!?\n]{0,60}?${DA_NOI}[^,.!?\n]{0,60},\s*`, 'iu');
const COSA_SUCCEDE = new RegExp(String.raw`^(?:la\s+prima\s+cosa\s+che\s+facc(?:iamo|io)\s+è\s+(?!spieg)|(?:(?:ti|lo|la|li|le|subito|sempre|per\s+prima\s+cosa)\s+){0,2}(?!${DI_CORTESIA})[a-zA-ZÀ-ÖØ-öø-ɏ]{3,}iamo(?![a-zA-ZÀ-ÖØ-öø-ɏ])|(?:ti\s+(?:fermi|stendi|sdrai|siedi|accomodi|aspetta|aspettano|accoglie|trovi)|trovi|troverai|ved(?:i|rai)|aspetti|resti|rimani)(?![a-zA-ZÀ-ÖØ-öø-ɏ]))`, 'iu');

/** La parte di frase che racconta cosa succede da chi pubblica, altrimenti ''. */
function cosaSuccedeDaNoi(frase: string): string {
  if (/\?\s*$/u.test(frase)) return '';
  const inizio = frase.match(QUANDO_ARRIVI)?.[0];
  if (!inizio) return '';
  const resto = frase.slice(inizio.length);
  return COSA_SUCCEDE.test(resto) ? resto.replace(/^la\s+prima\s+cosa\s+che\s+facc(?:iamo|io)\s+è\s+/iu, '') : '';
}

/**
 * Le frasi che raccontano lo studio con fatti che nel Brand Kit non ci sono:
 * quelle che cominciano con «In studio…» e quelle che nominano cose, strumenti
 * o tempi di chi pubblica. `richiesta`: una cosa scritta da chi chiede («la
 * nostra app») non è inventata.
 */
export function fattiSulloStudio(testo: string, kit: string, chiDato?: Chi, richiesta = ''): Voce[] {
  const chi = diChi(chiDato);
  const inizio = inizioDi(chi);
  const K = new Set(String(kit || '').split('\n').flatMap((r) => paroleEDiNumeri(r)));
  const voci: Voce[] = [];
  for (const f of frasiDi(String(testo || ''))) {
    const succede = inizio.test(f) ? '' : cosaSuccedeDaNoi(f);
    if (!succede && !inizio.test(f)) continue;
    const corpo = (succede || f.replace(inizio, '')).replace(SCOPO_IN_CODA, '');
    const w = [...new Set(paroleEDiNumeri(corpo).filter((r) => !GENERICHE_STUDIO.has(r)))];
    // Un numero in lettere che il Kit non ha («dura novanta minuti» col Kit
    // che dice 50) è un fatto inventato anche se le altre parole ci sono.
    // Quelli in cifre li segna già fattiNonNelKit.
    const inCifre = new Set(corpo.match(/\d+/gu) || []);
    const numeroFuori = w.some((r) => /^\d+$/u.test(r) && !K.has(r) && !inCifre.has(r));
    if (w.length < 2 && !numeroFuori) continue;
    const nelKit = w.filter((r) => K.has(r)).length;
    if (!numeroFuori && (nelKit * 2 >= w.length || INVITO_O_CONSIGLIO.test(corpo))) continue;
    voci.push({
      tipo: 'fatto',
      frase: f,
      perche: `Racconta come si lavora ${nelLuogoDi(chi)}, ma nel Brand Kit non c'è: l'ho scritto io. È vero?`,
      proposta: `Se non è vero, dillo in generale senza «${inLuogo(chi)}»; se lo è, scrivilo nel Brand Kit in «Fatti dello studio».`,
    });
  }
  // La voce più precisa («bacheca digitale») vale al posto di quella generica.
  const precise = coseDelCentroInventate(testo, kit, chi, richiesta);
  return [...precise, ...voci.filter((v) => !precise.some((p) => p.frase === v.frase))];
}

// Parcheggio, indirizzo e come si arriva, scritti nel testo finito.
const DATI_NEL_TESTO: [RegExp, RegExp, string][] = [
  // Prova del 10/12/2026: «spazi di sosta gratuiti vicino al portone», «posti
  // auto riservati». «Fai una sosta» da sola non è un parcheggio.
  [/\bparcheg[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bposteggi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\blasciare\s+(?:l'auto|la\s+macchina|l'automobile)|\bspazio\s+per\s+(?:l'auto|la\s+macchina|lasciare|parcheggiare)|\bstrisce\s+(?:blu|bianche)\b|\b(?:spazi[oi]?|aree?|zona|zone|posti?)\s+(?:di\s+)?sosta\b|\bsosta\s+(?:gratuit[a-zA-ZÀ-ÖØ-öø-ɏ]*|a\s+pagamento|libera|riservat[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\bpost[oi]\s+(?:auto|macchina)\b|\bdisco\s+orario\b/iu, /\bparcheg|\bposteggi|\bauto\b|\bmacchina\b/iu, 'del parcheggio'],
  [/\bvicin[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:a|al|alla|all')\s*(?:stazione|fermata|metro|uscita|casello|ospedale|centro\s+commerciale)|\bfacil(?:e|mente)\s+(?:da\s+)?raggiung[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bascensore\b|\bsenza\s+barriere\b|\bbarriere\s+architettonich[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpiano\s+terra\b|\bpianterreno\b/iu, /\bstazion|\bfermat|\bmetro\b|\braggiung|\bascensor|\bbarrier|\bpiano\s+terra|\bpianterreno/iu, 'di come si arriva'],
];
const INDIRIZZO_NEL_TESTO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:[Ii]n|[Aa]|[Aa]l|[Aa]lla|[Nn]ella|[Pp]resso)\s+(?:[Vv]ia|[Vv]iale|[Pp]iazza|[Pp]iazzale|[Cc]orso|[Ll]argo|[Vv]icolo|[Ss]trada)\s+((?:\p{Lu}[a-zA-ZÀ-ÖØ-öø-ɏ']*\s*){1,3})/gu;

/** Parcheggio, indirizzo e come si arriva scritti nel testo ma non nel Brand Kit. */
export function datiNelTesto(testo: string, kit: string): Voce[] {
  const t = String(testo || '');
  const k = String(kit || '');
  const voci: Voce[] = [];
  for (const [re, nelKit, nome] of DATI_NEL_TESTO) {
    if (nelKit.test(k)) continue;
    for (const { frase, parole } of trova(t, new RegExp(re.source, 'giu'))) {
      // Prova del 10/12/2026: «Per il parcheggio chiedi quando prenoti»
      // rimanda, non dice com'è.
      if (fraseCheRimanda(frase)) continue;
      voci.push({
        tipo: 'fatto',
        frase,
        perche: `Parla ${nome} («${parole}»), ma nei Fatti dello studio non c'è: l'ho scritto io. È vero?`,
        proposta: 'Se non è vero, togli la frase; se lo è, scrivilo nel Brand Kit in «Fatti dello studio».',
      });
      break;
    }
  }
  const kitPiano = k.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it');
  for (const m of t.matchAll(INDIRIZZO_NEL_TESTO)) {
    const nome = String(m[1] || '').trim();
    const prima = nome.split(/\s+/)[0].normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it');
    if (!prima || kitPiano.includes(prima)) continue;
    voci.push({
      tipo: 'fatto',
      frase: fraseIntorno(t, (m.index ?? 0) + 1),
      perche: `Scrive un indirizzo («${m[0].replace(/^[^a-zA-ZÀ-ÖØ-öø-ɏ]+/u, '').trim()}») che nel Brand Kit non c'è: l'ho scritto io. È vero?`,
      proposta: 'Scrivi l\'indirizzo solo se è nel Brand Kit; altrimenti togli la frase.',
    });
    break;
  }
  return voci;
}

/** I dati che la richiesta chiede e che i Fatti dello studio non hanno. */
export function datiChiestiNonNelKit(richiesta: string, fattiStudio: unknown, testoFinito?: string): string[] {
  const r = String(richiesta || '');
  const f = String(fattiStudio ?? '');
  // Rev8: se il testo finito ne parla, non si dice «non ho parlato di…» (lo
  // controlla datiNelTesto, che guarda se è vero). Prova del 10/12/2026: la
  // frase che rimanda («per il parcheggio chiedi quando prenoti») non ne
  // parla; dire come si prenota, invece, è il dato chiesto.
  const t = testoFinito === undefined ? null : String(testoFinito);
  const senzaRimandi = t === null ? null : frasiDi(t).filter((x) => !fraseCheRimanda(x)).join('\n');
  return DATI_CHIESTI.filter(([chiesto, presente, nome]) => chiesto.test(r) && !presente.test(f) && !(t !== null && presente.test(nome === 'come si prenota' ? t : String(senzaRimandi)))).map(([, , nome]) => nome);
}

const elencoDati = (nomi: string[]): string => (nomi.length === 1 ? nomi[0] : `${nomi.slice(0, -1).join(', ')} e ${nomi[nomi.length - 1]}`);

/** La riga da mostrare sotto il contenuto quando un dato chiesto manca (v5). */
export function avvisoDatiMancanti(mancanti: string[]): string {
  if (mancanti.length === 0) return '';
  return `Non ho parlato di ${elencoDati(mancanti)} perché ${mancanti.length === 1 ? 'non è' : 'non sono'} nei Fatti dello studio: ${mancanti.length === 1 ? 'aggiungilo' : 'aggiungili'} nel Brand Kit.`;
}

// ── Fatti chiesti che il Kit non ha (prova delle dieci generazioni, 10/12/2026) ──
//
// «Dove si parcheggia quando vieni in studio», col fisioterapista che nei
// Fatti ha durata della visita, prenotazione e orari: in 9 script su 10 il
// modello inventava il parcheggio («spazi di sosta gratuiti vicino al
// portone», «strisce blu», «posti auto riservati»). La regola dei Fatti
// parlava solo di numeri, e un parcheggio non è un numero; col centro (Fatti
// vuoti, tre domande nel tema) non succedeva. Ora:
// - la frase che rimanda («chiedilo quando prenoti») non è un fatto inventato;
// - il dato chiesto che il Kit non ha entra nel prompt come cosa da non dire;
// - la richiesta fatta solo di dati che mancano si riscrive, con l'avviso;
// - le frasi sul parcheggio o su come si arriva, chiesti e non nel Kit, si
//   tolgono dal testo finito.

/** «Per il parcheggio chiedi quando prenoti»: rimanda a chi risponde. */
const RIMANDA_DATO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:chied[a-zA-ZÀ-ÖØ-öø-ɏ]*|chiam[a-zA-ZÀ-ÖØ-öø-ɏ]*|scriv[a-zA-ZÀ-ÖØ-öø-ɏ]*|domand[a-zA-ZÀ-ÖØ-öø-ɏ]*|telefon[a-zA-ZÀ-ÖØ-öø-ɏ]*|segreteri[a-zA-ZÀ-ÖØ-öø-ɏ]*|reception|accettazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|prenot[a-zA-ZÀ-ÖØ-öø-ɏ]*|indicazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|ti\s+(?:spieghiamo|spiego|diciamo|dico))(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
/** …ma se dice com'è («gratuito», «davanti», «strisce blu», «c'è»), lo inventa. */
const DETTAGLIO_DATO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:gratuit[a-zA-ZÀ-ÖØ-öø-ɏ]*|grat[iu]s|a\s+pagamento|riservat[a-zA-ZÀ-ÖØ-öø-ɏ]*|strisce|davanti|vicin[a-zA-ZÀ-ÖØ-öø-ɏ]*|accanto|dietro|di\s+fronte|a\s+pochi\s+(?:passi|metri)|comod[a-zA-ZÀ-ÖØ-öø-ɏ]*|ampi[oa]?|facil[a-zA-ZÀ-ÖØ-öø-ɏ]*|interno|privat[a-zA-ZÀ-ÖØ-öø-ɏ]*|convenzionat[a-zA-ZÀ-ÖØ-öø-ɏ]*|cortile|garage|autorimess[a-zA-ZÀ-ÖØ-öø-ɏ]*|disco\s+orario|c['’]\s*è|ci\s+sono|trovi\s+(?:sempre\s+)?(?:posto|parcheggio|sosta)|\d+)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

/**
 * Vero se la frase rimanda il dato a chi risponde («chiedilo quando
 * prenoti») o lo chiede («Non sai dove lasciare la macchina?») senza dire
 * com'è.
 */
export function fraseCheRimanda(frase: unknown): boolean {
  const f = String(frase ?? '');
  // Una domanda non dice com'è, salvo «Sapevi che c'è…?».
  if (/\?\s*$/u.test(f)) return !/(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:c['’]\s*è|ci\s+sono|sapevi|lo\s+sai\s+che|trovi\s+(?:sempre\s+)?(?:posto|parcheggio))(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu.test(f);
  return RIMANDA_DATO.test(f) && !DETTAGLIO_DATO.test(f);
}

// Prova del 10/12/2026: il parcheggio inventato spesso non si chiama così
// («la via è molto larga e offre posti liberi a pochi passi», «spazi dedicati
// lungo la strada davanti alla porta», «la zona è molto tranquilla»). Vale
// solo quando la richiesta chiedeva il parcheggio: in un altro reel «trova un
// posto tranquillo» non è un parcheggio.
const PARCHEGGIO_A_PAROLE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:post[oi]\s+(?:liber|comod|dedicat|riservat|vicin|disponibil)[a-zA-ZÀ-ÖØ-öø-ɏ]*|trov(?:are|i|a|erai)\s+(?:sempre\s+)?(?:un\s+|il\s+)?posto|spazi[oi]?\s+(?:dedicat|riservat|liber|comod|ampi|disponibil)[a-zA-ZÀ-ÖØ-öø-ɏ]*|lungo\s+la\s+strada|(?:via|strada|strade|zona|piazza)\s+(?:qui\s+)?(?:intorno\s+)?(?:è|sono)\s+(?:molto\s+|sempre\s+)?(?:larg|ampi|spazios|tranquill|comod|liber|poco\s+trafficat)[a-zA-ZÀ-ÖØ-öø-ɏ]*|lasciare\s+(?:l['’]auto|la\s+macchina|l['’]automobile|la\s+moto|lo\s+scooter)|girare\s+a\s+vuoto|cercare\s+(?:un\s+)?posto)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

// Le parole di una richiesta che non dicono un argomento: in «Dove si
// parcheggia quando vieni in studio» resta solo il parcheggio.
const SENZA_ARGOMENTO = new Set([
  'dove', 'come', 'quando', 'quanto', 'quanta', 'quanti', 'quante', 'quale', 'quali', 'cosa', 'che', 'chi', 'perché', 'perche',
  'si', 'ci', 'ti', 'mi', 'vi', 'ne', 'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'l', 'di', 'del', 'dello', 'della',
  'dei', 'degli', 'delle', 'a', 'al', 'allo', 'alla', 'ai', 'agli', 'alle', 'all', 'da', 'dal', 'dallo', 'dalla', 'dai', 'dagli',
  'dalle', 'dall', 'in', 'nel', 'nello', 'nella', 'nei', 'negli', 'nelle', 'nell', 'con', 'su', 'sul', 'sulla', 'per', 'tra',
  'fra', 'e', 'o', 'ed', 'è', 'c', 'sono', 'vieni', 'venire', 'venite', 'vengo', 'viene', 'arrivi', 'arrivare', 'arriva', 'arrivo',
  'studio', 'centro', 'poliambulatorio', 'ambulatorio', 'palestra', 'sede', 'nostro', 'nostra', 'mio', 'mia', 'tuo', 'tua',
  'qui', 'qua', 'lì', 'là', 'trova', 'trovi', 'trovare', 'puoi', 'posso', 'può', 'fa', 'fare', 'serve', 'servono', 'sapere',
  'devi', 'bisogna', 'vicino', 'vicini', 'lontano', 'comodo', 'gratis', 'gratuito', 'gratuita', 'auto', 'macchina', 'sosta',
  'posto', 'posti', 'info', 'informazioni', 'noi', 'me', 'te', 'siete', 'sei', 'esattamente', 'meglio', 'facile', 'facilmente',
]);
const PAROLA_DI_UN_DATO = /^(?:parcheg|posteggi|cost|prezz|tariff|pag|orari|apert|chius|dur|indirizz|prenot|raggiung)/u;

/**
 * I dati che il Kit non ha, quando la richiesta chiede SOLO quelli («Dove si
 * parcheggia quando vieni in studio»); vuoto se la richiesta ha anche un
 * argomento («Quanto dura la visita cardiologica»: si parla della visita).
 */
export function richiestaSoloDatiMancanti(richiesta: string, fattiStudio: unknown): string[] {
  const mancanti = datiChiestiNonNelKit(richiesta, fattiStudio);
  if (!mancanti.length) return [];
  const parole = String(richiesta || '').toLocaleLowerCase('it').split(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u).filter(Boolean);
  const argomento = parole.filter((w) => !SENZA_ARGOMENTO.has(w) && !PAROLA_DI_UN_DATO.test(w));
  return argomento.length === 0 ? mancanti : [];
}

const PER_IL_DATO: Record<string, string> = { parcheggio: 'il parcheggio', indirizzo: 'arrivare', orari: 'gli orari', durata: 'la durata', costo: 'il costo', 'come si prenota': 'prenotare' };
const DATO_CON_ARTICOLO: Record<string, string> = { parcheggio: 'il parcheggio', indirizzo: "l'indirizzo", orari: 'gli orari', durata: 'la durata', costo: 'il costo', 'come si prenota': 'come si prenota' };
const conArticolo = (nomi: string[]): string => elencoDati(nomi.map((n) => DATO_CON_ARTICOLO[n] || n));
/** Più dati, o «gli orari»: il verbo va al plurale. */
const datiAlPlurale = (nomi: string[]): boolean => nomi.length > 1 || nomi[0] === 'orari';

/** Le istruzioni per il modello sui dati chiesti che i Fatti dello studio non hanno. */
export function istruzioneDatiMancanti(richiesta: string, fattiStudio: unknown, inLuogoDiChi = 'in studio'): string {
  const mancanti = datiChiestiNonNelKit(richiesta, fattiStudio);
  if (!mancanti.length) return '';
  const uno = !datiAlPlurale(mancanti);
  const elenco = conArticolo(mancanti);
  const righe = [`LA RICHIESTA CHIEDE ${elenco.toUpperCase()}, CHE NEI FATTI DELLO STUDIO NON ${uno ? "C'È" : 'CI SONO'}: non ${uno ? 'scriverlo' : 'scriverli'} da nessuna parte (titolo, parlato, testo a schermo, caption), né com'è, né dov'è, né se c'è: niente «parcheggio gratuito», «strisce blu», «posti auto», «a pochi passi», prezzi, durate od orari inventati. Di' una volta sola di ${uno ? 'chiederlo' : 'chiederli'} quando si prenota (es. «Per ${PER_IL_DATO[mancanti[0]] || 'questo'}, chiedi quando prenoti»).`];
  if (richiestaSoloDatiMancanti(richiesta, fattiStudio).length) {
    righe.push(`Il tema chiede solo questo: il reel spiega cosa sapere prima di venire ${inLuogoDiChi}, con quello che dicono i Fatti dello studio, e il titolo non nomina ${elenco}.`);
  }
  return `\n${righe.join('\n')}`;
}

/** L'avviso in testa quando la richiesta era fatta solo di dati che il Kit non ha. */
export function avvisoRichiestaSoloDati(mancanti: string[]): string {
  if (!mancanti.length) return '';
  const uno = !datiAlPlurale(mancanti);
  return `Ho riscritto la tua richiesta: ${conArticolo(mancanti)} non ${uno ? 'è' : 'sono'} nei Fatti dello studio e non ${uno ? "l'ho inventato" : 'li ho inventati'}. Il contenuto spiega cosa sapere prima di venire e dice di ${uno ? 'chiederlo' : 'chiederli'} quando si prenota.`;
}

/** La frase che rimanda il dato a chi risponde, al posto di quelle tolte. */
export function fraseChiediDato(mancanti: string[]): string {
  const p = mancanti.includes('parcheggio');
  const a = mancanti.includes('indirizzo');
  const cosa = p && a ? 'il parcheggio e per arrivare' : p ? 'il parcheggio' : 'arrivare';
  return `Per ${cosa}, chiedi le indicazioni quando prenoti.`;
}

/** Vero se la frase parla del parcheggio o di come si arriva (fra i `mancanti`) senza che il Kit lo dica. */
function parlaDiDatoMancante(frase: string, mancanti: string[], kit: string): boolean {
  const regole = DATI_NEL_TESTO.filter(([, , nome]) => (nome === 'del parcheggio' && mancanti.includes('parcheggio')) || (nome === 'di come si arriva' && mancanti.includes('indirizzo')));
  if (regole.some(([re, nelKit]) => !nelKit.test(kit) && re.test(frase))) return true;
  if (mancanti.includes('parcheggio') && !/\bparcheg|\bposteggi/iu.test(kit) && PARCHEGGIO_A_PAROLE.test(frase)) return true;
  if (!mancanti.includes('indirizzo')) return false;
  const kitPiano = String(kit || '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it');
  for (const m of frase.matchAll(INDIRIZZO_NEL_TESTO)) {
    const prima = String(m[1] || '').trim().split(/\s+/)[0].normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it');
    if (prima && !kitPiano.includes(prima)) return true;
  }
  return false;
}

/**
 * Toglie dal testo le frasi sul parcheggio o su come si arriva che la
 * richiesta chiedeva e che il Kit non ha (sono inventate); la frase che
 * rimanda («chiedi quando prenoti») resta. Solo per `parcheggio` e
 * `indirizzo`: durata, costo e orari li controllano i numeri.
 */
export function senzaDatiChiestiInventati(testo: unknown, mancanti: string[], kit: unknown): string {
  const t = String(testo ?? '');
  const k = String(kit ?? '');
  if (!t.trim() || !(mancanti.includes('parcheggio') || mancanti.includes('indirizzo'))) return t;
  const pezzi = t.match(/[^.!?\n]+[.!?]*[ \t]*|\n/gu) || [];
  const tenuti = pezzi.filter((p) => p === '\n' || fraseCheRimanda(p) || !parlaDiDatoMancante(p, mancanti, k));
  if (tenuti.length === pezzi.length) return t;
  return tenuti.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]{2,}/g, ' ').trim();
}

/** Anni che non sono quello di oggi o il prossimo: «iniziare il 2024» scritto a fine 2026. */
export function anniSbagliati(testo: string, oggi: Date = new Date()): Voce[] {
  const t = String(testo || '');
  const anno = oggi.getFullYear();
  const voci: Voce[] = [];
  for (const { frase, parole } of trova(t, /\b(?:19|20)\d{2}\b/g)) {
    const a = Number(parole);
    if (a === anno || a === anno + 1) continue;
    // Un anno passato citato come fatto storico («uno studio del 2019») va bene.
    if (a < anno && /\b(?:studio|ricerca|articolo|pubblicat[a-zA-ZÀ-ÖØ-öø-ɏ]*|nel|dal|fondat[a-zA-ZÀ-ÖØ-öø-ɏ]*|apert[a-zA-ZÀ-ÖØ-öø-ɏ]*|dal)\b[^.\n]{0,15}$/iu.test(frase.slice(0, frase.indexOf(parole)))) continue;
    voci.push({
      tipo: 'data',
      frase,
      perche: `Anno «${parole}»: oggi è il ${oggi.getDate()}/${oggi.getMonth() + 1}/${anno}.`,
      proposta: `Controlla la data: forse è il ${a < anno ? anno + (oggi.getMonth() >= 10 ? 1 : 0) : anno}.`,
    });
  }
  return voci;
}

// ── Hashtag ──

function compatta(s: string): string {
  return String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it').replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]/gu, '');
}

const HASHTAG_VIETATI_SANITARI = /guari|miracol|garant|definitiv|scont|promo|gratis|gratuit|blackfriday|offerta|sbloc|primadopo|beforeafter|buonoregalo|voucher|giftcard|omaggi|regal/;

// Hashtag che non dicono niente a chi cerca (v5: #trattamento, #dolori,
// #terapia, #manuale): si tolgono e si sostituiscono con quelli di nicchia.
const HASHTAG_GENERICI = new Set(['trattamento', 'trattamenti', 'dolore', 'dolori', 'terapia', 'terapie', 'manuale', 'salute', 'benessere', 'cura', 'cure', 'studio', 'paziente', 'pazienti', 'consigli', 'consiglio', 'health', 'wellness', 'fit', 'tips', 'medicina', 'corpo', 'vita', 'stile',
  // Note revisione v9: «#studioprofessionale» sotto un reel (era una categoria del Kit).
  'studioprofessionale', 'saluteebenessere']);

/** Vero se l'hashtag è una parola generica che non porta nessuno alla nicchia. */
export function hashtagGenerico(h: string): boolean {
  return HASHTAG_GENERICI.has(compatta(String(h || '').replace(/^#+/, '')));
}

/**
 * Hashtag di nicchia presi dal Brand Kit (servizi, temi, categorie, città):
 * parole e coppie di parole compattate («vertigini», «cervicale»,
 * «fisioterapiaroma»). Servono a sostituire quelli generici.
 */
export function hashtagDiNicchia(kit: { servizi?: unknown; temi_chiave?: unknown; categorie?: unknown; citta?: unknown; professione?: unknown }, massimo = 12): string[] {
  const VUOTE = new Set(['della', 'delle', 'dello', 'degli', 'nella', 'nelle', 'come', 'perché', 'perche', 'quando', 'cosa', 'sono', 'tuoi', 'tuo', 'tua', 'tue', 'nostro', 'nostra', 'mio', 'mia', 'per', 'con', 'una', 'uno', 'gli', 'che', 'non', 'dal', 'alla', 'alle', 'agli', 'più', 'piu', 'funziona', 'efficace', 'benessere', 'qualità', 'vita']);
  const voci = [kit.servizi, kit.temi_chiave, kit.categorie].flatMap((v) => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []))
    .map((v) => String(v ?? ''));
  const out: string[] = [];
  const add = (w: string) => {
    const c = compatta(w);
    if (c.length >= 5 && c.length <= 24 && !HASHTAG_GENERICI.has(c) && !out.includes(c)) out.push(c);
  };
  for (const v of voci) {
    const parole = v.split(/[^a-zA-ZÀ-ÖØ-öø-ɏ]+/u).map((w) => w.toLocaleLowerCase('it')).filter((w) => w.length > 3 && !VUOTE.has(w));
    for (const w of parole) add(w);
    if (parole.length >= 2) add(parole.slice(0, 2).join(''));
  }
  const prof = String(kit.professione ?? '').trim();
  const citta = String(kit.citta ?? '').trim();
  if (prof && citta) add(`${prof}${citta}`);
  return out.slice(0, massimo).map((c) => `#${c}`);
}

/**
 * Hashtag passati dallo stesso filtro dei testi: via quelli con una cosa che il
 * brand non dice («postura» → #postura, «mal di schiena» → #maldischiena) e,
 * per i sanitari, quelli che promettono o promuovono.
 */
export function hashtagSicuri(lista: unknown, opz: { coseDaNonDire?: unknown; sanitario?: boolean } = {}): { tenuti: string[]; tolti: string[] } {
  // Radice della voce, non la parola intera (v5: con «postura» vietata passava #posturologia).
  const vietate = (Array.isArray(opz.coseDaNonDire) ? opz.coseDaNonDire : [])
    .map((v) => {
      const parole = String(v || '').split(/\s+/).filter(Boolean);
      return parole.length === 1 ? radiceParola(parole[0]) : compatta(String(v || ''));
    })
    .filter((v) => v.length > 2);
  const tenuti: string[] = [];
  const tolti: string[] = [];
  for (const v of Array.isArray(lista) ? lista : []) {
    const h = String(v ?? '').trim();
    if (!h) continue;
    const c = compatta(h.replace(/^#+/, ''));
    const fuori = vietate.some((w) => c.includes(w)) || (opz.sanitario !== false && HASHTAG_VIETATI_SANITARI.test(c));
    (fuori ? tolti : tenuti).push(h);
  }
  return { tenuti, tolti };
}

// ── Persona «Io»: CTA al singolare ──

const PLURALE_SINGOLARE: [RegExp, string][] = [
  [/\b([Cc])hiamaci\b/g, '$1hiamami'],
  [/\b([Cc])ontattaci\b/g, '$1ontattami'],
  [/\b([Ss])crivici\b/g, '$1crivimi'],
  [/\b([Vv])ieni\s+a\s+trovarci\b/g, '$1ieni a trovarmi'],
  [/\b([Pp])renota\s+con\s+noi\b/g, '$1renota con me'],
  [/\b([Ss])eguici\b/g, '$1eguimi'],
  [/\b([Ii])l\s+nostro\b/g, '$1l mio'],
  [/\b([Ll])a\s+nostra\b/g, '$1a mia'],
  [/\b([Ii])\s+nostri\b/g, '$1 miei'],
  [/\b([Ll])e\s+nostre\b/g, '$1e mie'],
  [/\bnostr([oaie])\b/g, 'mi$1'],
  [/\b([Nn])el\s+nostro\b/g, '$1el mio'],
  [/\b([Nn])ella\s+nostra\b/g, '$1ella mia'],
  [/\b([Dd])a\s+noi\b/g, '$1a me'],
  [/\b([Cc])on\s+noi\b/g, '$1on me'],
  [/\b([Ll])asciaci\b/g, '$1asciami'],
  [/\b([Rr])accontaci\b/g, '$1accontami'],
  [/\b([Dd])icci\b/g, '$1immi'],
  [/\b([Ff])acci\s+sapere\b/g, '$1ammi sapere'],
];

/** Una CTA scritta al plurale, riscritta al singolare (persona «Io»). Uguale se non c'è niente da cambiare. */
export function alSingolare(testo: string): string {
  let t = String(testo || '');
  for (const [re, sost] of PLURALE_SINGOLARE) t = t.replace(re, sost);
  return t.replace(/\bmii\b/g, 'miei');
}

export function eAlPlurale(testo: string): boolean {
  return alSingolare(testo) !== String(testo || '');
}

// ── Già detto: stesso gancio, stessa chiusura, tesi che smentisce ──

export interface ContenutoPrecedente {
  titolo?: string | null;
  gancio?: string | null;
  cta?: string | null;
  tesi?: string | null;
  quando?: string | null;
  /**
   * Rev8: da quale formato viene (post, storie, reel, copione). Titoli,
   * aperture e chiusure simili contano solo nello stesso formato: una storia
   * che riprende il titolo di un post va bene. Le contraddizioni contano fra
   * tutti i formati.
   */
  formato?: 'post' | 'storie' | 'reel' | 'copione' | null;
  /**
   * Revisione v7: la richiesta da cui è nato (il tema scritto dal terapista).
   * Con la tesi dice se un contenuto ripete quello di qualche giorno prima.
   */
  tema?: string | null;
}

function parole(s: unknown): Set<string> {
  return new Set(compattaParole(String(s ?? '')));
}
function compattaParole(s: string): string[] {
  const VUOTE = new Set(['il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'una', 'uno', 'di', 'a', 'da', 'in', 'con', 'su', 'per', 'tra', 'fra', 'e', 'che', 'non', 'ti', 'tuo', 'tua', 'tuoi', 'tue', 'del', 'della', 'dei', 'delle', 'al', 'alla', 'ai', 'alle', 'nel', 'nella', 'è', 'cosa', 'fai', 'se', 'ma', 'o']);
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it').split(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u).filter((w) => w.length > 1 && !VUOTE.has(w));
}
function somiglianza(a: unknown, b: unknown): number {
  const A = parole(a);
  const B = parole(b);
  if (A.size === 0 || B.size === 0) return 0;
  let comuni = 0;
  for (const w of A) if (B.has(w)) comuni++;
  return comuni / Math.min(A.size, B.size);
}
/** Le prime tre parole così come sono: «La cosa peggiore…» è uno stampo anche se il resto cambia. */
function stampo(s: unknown): string {
  return String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it').split(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/u).filter(Boolean).slice(0, 3).join(' ');
}

// Revisione v6: tre temi sulle vertigini chiudono tutti con «Commenta
// VERTIGINI» perché la parola la sceglie lo strumento, e «Già detto» li
// segnava. Il pezzo «Commenta/Scrivimi/Scrivi + PAROLA» non conta: la chiusura
// è già detta solo se è uguale tutto il resto della frase.
const CTA_PAROLA = /^\s*(?:commenta|scrivimi|scrivi|scrivici|rispondi|mandami|manda|lascia)\s+(?:(?:qui\s+)?sotto\s+|nei\s+commenti\s+|in\s+(?:dm|direct|privato)\s+|con\s+)?(?:la\s+parola\s+|un\s+commento\s+con\s+)?[«"'“]?[a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+[»"'”]?/iu;

/** Vero se due chiusure sono uguali oltre la parola da commentare. */
export function stessaChiusura(a: unknown, b: unknown): boolean {
  const resto = (s: unknown) => compatta(String(s ?? '').replace(CTA_PAROLA, ''));
  const ra = resto(a);
  const rb = resto(b);
  return ra.length > 0 && ra === rb;
}

// Revisione v7: nelle Storie un titolo veniva segnato perché aveva in comune
// con un altro solo «mal di schiena». Le zone del corpo e i sintomi da soli
// non fanno due titoli uguali: contano le altre parole (o il titolo identico).
const GENERICHE_TITOLO = new Set(['mal', 'male', 'dolore', 'dolori', 'schiena', 'collo', 'cervicale', 'spalla', 'spalle', 'ginocchio', 'ginocchia', 'anca', 'anche', 'piede', 'piedi', 'caviglia', 'polso', 'gomito', 'testa', 'lombare', 'postura', 'posturale', 'fastidio', 'fastidi', 'problema', 'problemi', 'perche', 'come', 'quando', 'tutto', 'sempre', 'davvero', 'storie', 'storia']);
function somiglianzaTitoli(a: unknown, b: unknown): number {
  const ca = compatta(String(a ?? ''));
  if (ca && ca === compatta(String(b ?? ''))) return 1;
  const A = new Set([...parole(a)].filter((w) => !GENERICHE_TITOLO.has(w)));
  const B = new Set([...parole(b)].filter((w) => !GENERICHE_TITOLO.has(w)));
  if (A.size === 0 || B.size === 0) return 0;
  let comuni = 0;
  for (const w of A) if (B.has(w)) comuni++;
  return comuni / Math.min(A.size, B.size);
}
// Revisione v7: il carosello dell'8/12 ripeteva quello del 3/12 («Il muscolo
// teso non è il problema, è la difesa…» contro «…ma una difesa: rilassarlo
// senza rinforzarlo…») e «Già detto» diceva «a posto». La tesi si confronta
// per radici (le prime cinque lettere), così «rilassi» e «rilassarlo» contano
// come la stessa parola.
function radici(s: unknown): Set<string> {
  return new Set(compattaParole(String(s ?? '')).filter((w) => w.length >= 4).map((w) => w.slice(0, 5)));
}
function somiglianzaTesi(a: unknown, b: unknown): number {
  const A = radici(a);
  const B = radici(b);
  if (Math.min(A.size, B.size) < 5) return 0;
  let comuni = 0;
  for (const w of A) if (B.has(w)) comuni++;
  return comuni / Math.min(A.size, B.size);
}

export function giaDetto(nuovo: ContenutoPrecedente, ultimi: ContenutoPrecedente[]): Voce[] {
  const voci: Voce[] = [];
  for (const u of Array.isArray(ultimi) ? ultimi : []) {
    const quando = u.quando ? ` (${u.quando})` : '';
    const stessoFormato = !nuovo.formato || !u.formato || nuovo.formato === u.formato;
    // Revisione v7: la stessa tesi conta anche fra formati diversi, ma serve
    // una somiglianza più alta («conta di più quando il formato è lo stesso»).
    const tesi = nuovo.tesi && u.tesi && !(nuovo.formato === 'storie' && u.formato === 'storie') ? somiglianzaTesi(nuovo.tesi, u.tesi) : 0;
    const stessoTema = !!(nuovo.tema && u.tema && somiglianzaTitoli(nuovo.tema, u.tema) >= 0.85);
    if (tesi >= (stessoFormato ? (stessoTema ? 0.45 : 0.6) : 0.8)) {
      const chi = u.titolo || u.gancio || 'un contenuto recente';
      voci.push({
        tipo: 'gia_detto',
        frase: String(nuovo.titolo || nuovo.gancio || ''),
        perche: `Dice la stessa cosa di «${chi}»${quando}${stessoTema ? ': stesso tema e stessa tesi' : ': stessa tesi'}.`,
        proposta: 'Cambia l\'angolo (un\'altra causa, un errore, un segnale, un momento della giornata) o riprendi il tema fra qualche settimana.',
      });
      continue;
    }
    if (!stessoFormato) {
      // Revisione 16 (note v9): fra formati diversi un titolo simile va bene, ma
      // quello identico no («il testo in alto è identico al titolo di una
      // storia dello stesso giorno»).
      const miei = [nuovo.titolo, nuovo.gancio].map((x) => String(x || '').trim()).filter((x) => x.split(/\s+/).length >= 3);
      const suoi = [u.titolo, u.gancio, ...(u.formato === 'storie' ? String(u.tesi || '').split(' / ') : [])].map((x) => String(x || '').trim()).filter((x) => x.split(/\s+/).length >= 3);
      const mio = miei.find((a) => suoi.some((b) => compatta(a) === compatta(b)));
      // Una storia che riprende il titolo di un post è voluta (revisione 8):
      // il confronto vale fra copioni, reel e storie.
      const conUnPost = nuovo.formato === 'post' || u.formato === 'post' || !nuovo.formato || !u.formato;
      if (mio && !conUnPost) {
        const dove = u.formato === 'storie' ? 'una storia' : u.formato === 'reel' ? 'un reel' : u.formato === 'copione' ? 'un copione' : 'un post';
        voci.push({ tipo: 'gia_detto', frase: mio, perche: `Identico al titolo di ${dove} recente${quando}.`, proposta: 'Cambia le parole: chi ti segue le ha appena lette.' });
      }
      continue;
    }
    // Revisione v7: i lotti di storie si ripetevano da una settimana all'altra
    // («Mobilità della spalla», «Cosa ne pensiamo»): ogni titolo nuovo si
    // confronta con tutti i titoli dei lotti precedenti.
    if (nuovo.formato === 'storie' && u.formato === 'storie' && nuovo.titolo) {
      const titoli = [u.gancio, ...String(u.tesi || '').split(' / ')].map((x) => String(x || '').trim()).filter(Boolean);
      const uguale = titoli.find((x) => somiglianzaTitoli(nuovo.titolo, x) >= 0.75);
      if (uguale) voci.push({ tipo: 'gia_detto', frase: String(nuovo.titolo), perche: `Titolo quasi uguale a «${uguale}», in un lotto di storie precedente${quando}.`, proposta: 'Cambia argomento o domanda: chi ti segue l\'ha già vista.' });
      continue;
    }
    if (nuovo.gancio && u.gancio && (somiglianza(nuovo.gancio, u.gancio) >= 0.7 || (stampo(nuovo.gancio).length > 8 && stampo(nuovo.gancio) === stampo(u.gancio)))) {
      voci.push({ tipo: 'gia_detto', frase: String(nuovo.gancio), perche: `Apre quasi come «${u.gancio}»${quando}.`, proposta: 'Cambia il tipo di apertura.' });
    } else if (nuovo.titolo && u.titolo && somiglianzaTitoli(nuovo.titolo, u.titolo) >= 0.75) {
      voci.push({ tipo: 'gia_detto', frase: String(nuovo.titolo), perche: `Titolo quasi uguale a «${u.titolo}»${quando}.` });
    }
    if (nuovo.cta && u.cta && stessaChiusura(nuovo.cta, u.cta)) {
      voci.push({ tipo: 'gia_detto', frase: String(nuovo.cta), perche: `Stessa chiusura di «${u.titolo || u.gancio || 'un contenuto recente'}»${quando}.` });
    }
  }
  return voci.slice(0, 3);
}

// ── Già detto: due cose opposte (rev8, spostato qui dalle Storie) ──
//
// Revisione v4: un carosello diceva «meno stretching, più forza» e le storie
// proponevano lo stretching. Note revisione v6: il controllo c'era solo nelle
// Storie e segnava anche due frasi che dicono la stessa cosa («Ridurre troppo
// le calorie riduce la capacità di tollerare il carico fisico» contro un post
// «Meno calorie, più dolori»). Ora vale per post, storie, reel e copioni, e
// cerca soprattutto le contraddizioni.

const NEGA_PRIMA = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:meno|non|niente|senza|basta|stop|evita|evitare|smetti|smettere|addio|mai|riduc[a-zA-ZÀ-ÖØ-öø-ɏ]*|ridurre|riduci|diminui[a-zA-ZÀ-ÖØ-öø-ɏ]*|limit[a-zA-ZÀ-ÖØ-öø-ɏ]*|tagli[a-zA-ZÀ-ÖØ-öø-ɏ]*|troppo|troppa|troppi|troppe|eccesso\s+di|eccessiv[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+(?:(?:più|di|con|lo|la|il|i|gli|le|l'|allo|alla|al|agli|alle|fare|fa|usare|serve|servono|basta|bastano|troppo|troppa|troppi|troppe|tanto|tanta)\s+){0,3}$/iu;

// Quello che un contenuto recente dice di fare meno o di non fare.
const SCONSIGLIATO: RegExp[] = [
  /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])meno\s+(?:(?:lo|la|il|i|gli|le|l')\s*)?([a-zA-ZÀ-ÖØ-öø-ɏ]{5,})/giu,
  /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:basta|stop|addio|niente)\s+(?:(?:con|a|al|allo|alla|agli|alle|il|lo|la|i|gli|le|l')\s*)?([a-zA-ZÀ-ÖØ-öø-ɏ]{5,})/giu,
  /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:smetti|smettila|evita)\s+(?:di\s+fare\s+|di\s+|con\s+)?(?:(?:il|lo|la|i|gli|le|l')\s*)?([a-zA-ZÀ-ÖØ-öø-ɏ]{5,})/giu,
  /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])non\s+(?:serve|servono|basta|bastano|funziona|funzionano|aiuta|aiutano|risolve|risolvono)\s+(?:(?:il|lo|la|i|gli|le|l'|fare)\s*)?([a-zA-ZÀ-ÖØ-öø-ɏ]{5,})/giu,
  /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:il|lo|la|i|gli|le|l')\s*([a-zA-ZÀ-ÖØ-öø-ɏ]{5,})(?:\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+)?\s+non\s+(?:serve|servono|basta|bastano|funziona|funzionano|aiuta|aiutano|risolve|risolvono)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu,
];
// «Meno calorie, più dolori» non dice di mangiare meno: dice che togliere
// troppo fa male. Lì «meno X» non è un consiglio.
const MENO_PIU_SINTOMO = /^\s*[,;:]?\s*(?:e\s+)?più\s+(?:dolor|male|fastidi|infortun|problem|rigidit|stanchezz|contrattur|acciacch)/iu;

// Parole troppo generiche per dire che due contenuti si contraddicono.
const GENERICHE_SMENTITA = new Set(['dolore', 'dolori', 'tempo', 'fastidio', 'problema', 'problemi', 'esercizi', 'esercizio', 'movimento', 'movimenti', 'pazienti', 'persone', 'sedute', 'giorni', 'settimane', 'minuti', 'volte', 'cervicale', 'schiena', 'collo', 'spalla', 'ginocchio', 'testa', 'corpo', 'paura', 'stress', 'cose', 'questo', 'quello', 'tutto', 'sempre', 'arrivare', 'presentarti', 'presentarsi', 'venire', 'entrare', 'chiedere', 'portare']);
// Prova degli 80 script (16/12/2026): «Il gel usato per l'ecografia non serve
// a far scivolare la sonda» e «Durante l'ecografia non serve trattenere il
// respiro» contavano come «l'ecografia non serve», e gli script dopo avevano
// «Propone «ecografico», ma… diceva di farne meno». «Basta chiedere» vuol dire
// che è sufficiente, non «smetti di chiedere».
const DOPO_PREPOSIZIONE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:per|durante|con|dopo|su|tra|fra|verso|di|da|a|in|prima\s+(?:di|del))\s*$/iu;
const BASTA_INFINITO = /^[^a-zA-ZÀ-ÖØ-öø-ɏ]*basta\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+(?:are|ere|ire|r[tsmvcl][ioae])$/iu;

const radiceSmentita = (w: string) => w.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it').slice(0, 6);

// Una frase che dice il limite della cosa («ma», «non basta», «solo», «è un
// pezzo del lavoro», «l'errore di…»): il testo non la sta proponendo.
const LIMITE_DELLA_COSA = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:non|ma|però|pero|solo|soltanto|oltre|poco|poche|temporane[a-zA-ZÀ-ÖØ-öø-ɏ]*|momentane[a-zA-ZÀ-ÖØ-öø-ɏ]*|insufficient[a-zA-ZÀ-ÖØ-öø-ɏ]*|parte|pezzo|limit[a-zA-ZÀ-ÖØ-öø-ɏ]*|errore|errori|sbagli[a-zA-ZÀ-ÖØ-öø-ɏ]*|da\s+sol[oaie])(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
// Una frase che la propone: un invito a farla, a farne di più o a farla spesso.
const PROPONE_LA_COSA = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:fai|fate|fare|faccio|facciamo|prova|provate|provare|proviamo|usa|usate|usare|usiamo|scegli|aggiungi|inizia|iniziare|cominci[a-zA-ZÀ-ÖØ-öø-ɏ]*|dedica|concediti|serve|servono|aiuta|aiutano|funziona|funzionano|consiglio|consiglia|consigliamo|meglio|regolarmente|ogni\s+(?:giorno|mattina|sera|settimana)|di\s+più|più\s+spesso)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

/** Le cose che un contenuto dice di fare meno o di non fare («meno stretching» → «stretching»). */
export function coseSconsigliate(testo: string): string[] {
  const t = String(testo || '');
  const out: string[] = [];
  for (const re of SCONSIGLIATO) {
    re.lastIndex = 0;
    for (const m of t.matchAll(re)) {
      const w = String(m[1] || '').toLocaleLowerCase('it');
      if (re === SCONSIGLIATO[0] && MENO_PIU_SINTOMO.test(t.slice((m.index ?? 0) + m[0].length))) continue;
      if (re === SCONSIGLIATO[SCONSIGLIATO.length - 1] && DOPO_PREPOSIZIONE.test(t.slice(0, m.index ?? 0))) continue;
      if (re === SCONSIGLIATO[1] && BASTA_INFINITO.test(m[0])) continue;
      if (w && !GENERICHE_SMENTITA.has(w) && !out.includes(w)) out.push(w);
    }
  }
  return out;
}

/**
 * Il contenuto nuovo propone quello che un contenuto recente sconsigliava:
 * voce «Già detto» con il contenuto e la data. Se anche il nuovo lo dice al
 * negativo («meno stretching», «ridurre troppo…») è coerente e non si segna.
 */
export function smentisceUltimi(testoNuovo: string, ultimi: ContenutoPrecedente[] | null | undefined): Voce[] {
  const t = String(testoNuovo || '');
  const voci: Voce[] = [];
  const sconsigliateQui = new Set(coseSconsigliate(t).map(radiceSmentita));
  for (const u of Array.isArray(ultimi) ? ultimi : []) {
    const fonte = [u.titolo, u.tesi, u.gancio].filter(Boolean).join('\n');
    for (const cosa of coseSconsigliate(fonte)) {
      // Anche il testo nuovo la sconsiglia: è coerente.
      if (sconsigliateQui.has(radiceSmentita(cosa))) continue;
      const r = radiceSmentita(cosa).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // Sul testo com'è (senza togliere gli accenti): la frase trovata deve
      // essere uguale a quella del testo per poterla correggere.
      const re = new RegExp(`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(${r}[a-zA-ZÀ-ÖØ-öø-ɏ]*)`, 'giu');
      // Prova dell'08/12 sera: 7 caroselli su 20 avevano «Propone
      // "massaggi", ma … diceva di farne meno» anche se dicevano anch'essi che
      // il massaggio non basta («Fai massaggi ma la schiena fa ancora male?»),
      // e «La sedia è una maratona» contava come proposta. Se una frase del
      // testo nuovo ne dice il limite, è coerente; se no si segna solo una
      // frase che la propone davvero.
      const frasiConLaCosa = [...t.matchAll(re)].map((m) => fraseIntorno(t, (m.index || 0) + m[0].length - m[1].length));
      if (frasiConLaCosa.some((f) => LIMITE_DELLA_COSA.test(f))) continue;
      for (const m of t.matchAll(re)) {
        const i = (m.index || 0) + m[0].length - m[1].length;
        if (NEGA_PRIMA.test(t.slice(Math.max(0, i - 40), i))) continue;
        // Un titolo che apre con la cosa («Stretching del collo» sopra gli
        // esercizi) la propone anche senza verbo.
        const frase = fraseIntorno(t, i);
        if (!new RegExp(`^[^a-zA-ZÀ-ÖØ-öø-ɏ]*${r}`, 'iu').test(frase) && !PROPONE_LA_COSA.test(frase)) continue;
        const nome = u.titolo || u.gancio || 'un contenuto recente';
        voci.push({
          tipo: 'gia_detto',
          frase: fraseIntorno(t, i),
          perche: `Propone «${m[1]}», ma «${nome}»${u.quando ? ` (${u.quando})` : ''} diceva di farne meno: chi segue il profilo legge due cose opposte.`,
          proposta: 'Resta coerente con quello che hai già pubblicato, oppure spiega cosa cambia in questo caso.',
        });
        break;
      }
    }
  }
  return voci.slice(0, 2);
}

// Cause opposte: uno dice «non dipende dalla posizione in cui dormi» o «il
// freddo è solo un fattore scatenante», l'altro mette la stessa cosa fra le
// cause («la postura notturna prolungata», «l'aria fredda irrigidisce i
// muscoli»). Le parole vicine contano come la stessa cosa.
const STESSA_COSA: string[][] = [
  ['posizi', 'postur', 'dormi', 'sonno', 'nottur', 'notte', 'cuscin', 'materas', 'letto'],
  ['freddo', 'fredda', 'freddi', 'gelo', 'condiz', 'spiffe', 'corren', 'umidit'],
  ['scriva', 'sedia', 'seduto', 'seduta', 'comput', 'postaz'],
  ['stress', 'tensio', 'ansia', 'nervos'],
  ['scarpe', 'scarpa', 'planta', 'appogg'],
  ['peso', 'chili', 'sovrap'],
];
function gruppoDi(w: string): number {
  const r = radiceSmentita(w);
  return STESSA_COSA.findIndex((g) => g.some((x) => r.startsWith(x) || x.startsWith(r.slice(0, 5))));
}
// Ogni forma a sé: in «La prima causa è la postura notturna» la forma
// «la X causa» prenderebbe «prima» e salterebbe il resto.
const CAUSA_NEGATA: RegExp[] = [
  /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])non\s+dipende\s+(?:solo\s+|tanto\s+)?(?:dall'|dalla|dallo|dalle|dagli|dai|dal|da)\s*(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,1}([a-zA-ZÀ-ÖØ-öø-ɏ]{4,})/giu,
  /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:il|la|lo|l'|i|le|gli)\s*(?:(?:tuo|tua|tuoi|tue|vostr[oaie]|nostr[oaie]|mio|mia|suo|sua)\s+)?([a-zA-ZÀ-ÖØ-öø-ɏ]{4,})(?:\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+)?\s+non\s+c'entra(?:no)?/giu,
  /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])mito\s*:\s*(?:il\s+|la\s+|lo\s+|l'|i\s+|le\s+|gli\s+)?([a-zA-ZÀ-ÖØ-öø-ɏ]{4,})/giu,
  /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])([a-zA-ZÀ-ÖØ-öø-ɏ]{4,})\s+(?:è|sono)\s+solo\s+(?:un|una)\s+(?:fattore|scusa|alibi|mito)/giu,
];
const CAUSA_AFFERMATA: RegExp[] = [
  /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:il|la|lo|l'|i|le|gli)\s*(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,1}(?!(?:prima|principale|vera|unica)\s)([a-zA-ZÀ-ÖØ-öø-ɏ]{4,})(?:\s+[a-zA-ZÀ-ÖØ-öø-ɏ]+){0,2}\s+(?:irrigidisc[a-zA-ZÀ-ÖØ-öø-ɏ]*|caus[a-zA-ZÀ-ÖØ-öø-ɏ]*|provoc[a-zA-ZÀ-ÖØ-öø-ɏ]*|scaten[a-zA-ZÀ-ÖØ-öø-ɏ]*|bloccano|blocca|peggior[a-zA-ZÀ-ÖØ-öø-ɏ]*|contrae|contraggono)/giu,
  /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:prima|principale|vera)\s+causa\s*(?:è|:)\s*(?:il\s+|la\s+|lo\s+|l'|i\s+|le\s+|gli\s+)?([a-zA-ZÀ-ÖØ-öø-ɏ]{4,})/giu,
  /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])dipende\s+(?:spesso\s+|soprattutto\s+)?(?:dall'|dalla|dallo|dalle|dai|dal|da)\s*(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,1}([a-zA-ZÀ-ÖØ-öø-ɏ]{4,})/giu,
];

// Revisione v7 (ramo Reel): «I motivi più comuni sono lo stress, la postura e
// la scelta del cuscino» elenca cause senza un verbo: ogni parola dopo
// «motivi / cause / fattori / colpevoli» conta come causa affermata (solo se
// la frase non nega: «tra le cause non c'è solo il cuscino»). Basta che la
// stessa radice sia negata in un altro contenuto per segnare il contrasto.
const ELENCO_DI_CAUSE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:motiv[oi]|caus[ae]|fattor[ei]|colpevol[ei]|responsabil[ei])(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
const PAROLE_DELL_ELENCO = new Set(['sono', 'comuni', 'frequenti', 'principali', 'spesso', 'anche', 'molto', 'tutti', 'tutte', 'quello', 'quella', 'questi', 'queste', 'scelta', 'tipo', 'modo', 'troppo', 'troppa', 'poco', 'cosa', 'cose', 'altro', 'altri', 'nella', 'nelle', 'dalla', 'dalle', 'della', 'delle', 'degli', 'dello', 'sulla', 'sulle', 'come', 'oppure', 'invece', 'possono', 'essere', 'quando', 'mentre', 'dopo', 'prima']);
function causeElencate(testo: string): { parola: string; frase: string }[] {
  const out: { parola: string; frase: string }[] = [];
  for (const frase of frasiDi(String(testo || ''))) {
    const m = ELENCO_DI_CAUSE.exec(frase);
    if (!m || /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:non|nessun[a-zA-ZÀ-ÖØ-öø-ɏ]*|mai)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu.test(frase)) continue;
    const dopo = frase.slice((m.index ?? 0) + m[0].length);
    for (const w of dopo.match(/[a-zA-ZÀ-ÖØ-öø-ɏ]{4,}/gu) || []) {
      if (!PAROLE_DELL_ELENCO.has(w.toLocaleLowerCase('it'))) out.push({ parola: w, frase });
    }
  }
  return out;
}

function causeIn(testo: string, forme: RegExp[]): { parola: string; frase: string }[] {
  const t = String(testo || '');
  const out: { parola: string; frase: string }[] = [];
  for (const re of forme) {
    for (const m of t.matchAll(new RegExp(re.source, 'giu'))) {
      // «non dipende dalla posizione»: con «dipende da» davanti non è affermata.
      if (forme === CAUSA_AFFERMATA && /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])non\s+$/iu.test(t.slice(Math.max(0, (m.index ?? 0) - 6), (m.index ?? 0) + 1))) continue;
      const parola = m[1];
      if (parola) out.push({ parola, frase: fraseIntorno(t, (m.index ?? 0) + 1) });
    }
  }
  return out;
}

/** Il testo nuovo dice una causa che un contenuto recente negava, o il contrario. */
export function causeOpposte(testoNuovo: string, ultimi: ContenutoPrecedente[] | null | undefined): Voce[] {
  const t = String(testoNuovo || '');
  const voci: Voce[] = [];
  const nuoveNegate = causeIn(t, CAUSA_NEGATA);
  const nuoveAffermate = [...causeIn(t, CAUSA_AFFERMATA), ...causeElencate(t)];
  for (const u of Array.isArray(ultimi) ? ultimi : []) {
    const fonte = [u.titolo, u.tesi, u.gancio].filter(Boolean).join('\n');
    const nome = u.titolo || u.gancio || 'un contenuto recente';
    const quando = u.quando ? ` (${u.quando})` : '';
    const coppie: [typeof nuoveNegate, ReturnType<typeof causeIn>, string][] = [
      [nuoveAffermate, causeIn(fonte, CAUSA_NEGATA), 'diceva che non c\'entra'],
      [nuoveNegate, [...causeIn(fonte, CAUSA_AFFERMATA), ...causeElencate(fonte)], 'la indicava fra le cause'],
    ];
    for (const [qui, la, come] of coppie) {
      const trovata = qui.find((a) => {
        const g = gruppoDi(a.parola);
        return la.some((b) => (g >= 0 && gruppoDi(b.parola) === g) || radiceSmentita(b.parola) === radiceSmentita(a.parola));
      });
      if (!trovata || voci.some((v) => v.frase === trovata.frase)) continue;
      voci.push({
        tipo: 'gia_detto',
        frase: trovata.frase,
        perche: `Dice il contrario di «${nome}»${quando}, che ${come}: chi segue il profilo legge due cose opposte.`,
        proposta: 'Resta coerente con quello che hai già pubblicato, oppure spiega in quali casi vale l\'una e in quali l\'altra.',
      });
    }
  }
  return voci.slice(0, 2);
}

/** Blocco per i prompt: gli ultimi contenuti, da non ripetere e non smentire. */
// Prova dal vivo del 16/12/2026: la stessa chiusura («Se vuoi conoscere ogni
// dettaglio del percorso, scrivi X nei commenti e ti spieghiamo tutto») andava
// da 0 script su 5 nel primo lotto a 5 su 5 nell'ultimo. Il modello la copiava
// da questo elenco, dove la trovava sempre più volte. Con `soloParolaCta` (i
// reel) della chiusura si dà solo la parola da commentare.
const parolaInMaiuscolo = (cta: string): string => cta.match(/(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])([A-ZÀÈÉÌÒÙ]{3,})(?![a-zA-ZÀ-ÖØ-öø-ɏ])/u)?.[1] || '';

export function regolaUltimiContenuti(ultimi: ContenutoPrecedente[], massimo = 12, opz: { soloParolaCta?: boolean } = {}): string {
  const chiusura = (cta?: string | null): string => {
    if (!cta) return '';
    const parola = opz.soloParolaCta ? parolaInMaiuscolo(cta) : '';
    return parola ? `parola della chiusura: ${parola}` : opz.soloParolaCta ? '' : `chiusura: ${cta}`;
  };
  const righe = (Array.isArray(ultimi) ? ultimi : [])
    .slice(0, massimo)
    .map((u) => [u.formato && `[${u.formato}]`, u.titolo, u.tesi && `tesi: ${u.tesi}`, u.gancio && `gancio: ${u.gancio}`, chiusura(u.cta)].filter(Boolean).join(' · '))
    .filter(Boolean);
  if (righe.length === 0) return '';
  return `=== ULTIMI CONTENUTI DI QUESTO BRAND (post, storie, reel e copioni: non smentirli) ===
${righe.map((r) => `- ${r}`).join('\n')}
- Prima di tutto: non dire il contrario di una tesi qui sopra (una causa che un contenuto esclude, un consiglio che un altro sconsiglia). Se il tema è lo stesso, aggiungi un pezzo nuovo coerente o spiega in quali casi vale.
- Dire la stessa cosa con altre parole non è una contraddizione, ma nello stesso formato non ripetere la tesi di un contenuto qui sopra (revisione v7: un carosello ripeteva quello di cinque giorni prima): trova un angolo nuovo (un'altra causa, un errore, un segnale, un momento della giornata).
- Nello stesso formato non riusare lo stesso gancio, lo stesso stampo d'apertura, la stessa chiusura o un titolo di storia già usato.`;
}

// ── Regole per i prompt ──

/**
 * Regole su promozioni, consigli e cautele: si aggiungono a REGOLA_CLAIM per i
 * profili sanitari. Con `chi` nominano la disciplina, il luogo e la causa di
 * chi pubblica (revisione 15); senza, sono quelle di sempre.
 */
export function regolaSemaforo(chiDato?: Chi): string {
  const chi = diChi(chiDato);
  const d = senzaArticolo(chi?.disciplina || DISCIPLINA_STORICA);
  const cause = chi?.medico
    ? "di' che le cause possono essere più di una e che si capiscono in visita, non da un post."
    : chi?.unaCausa && chi.unaCausa !== CAUSA_STORICA
      ? `di' che ${chi.unaCausa}, da valutare in visita; le altre le esclude il medico.`
      : "di' che il collo, o la zona che tratti, può essere UNA delle cause, da valutare in visita; le altre le esclude il medico.";
  const l = luogoDi(chi);
  const fatti = l === 'studio'
    ? '- Fatti sullo studio: ogni frase che parla dello studio («in studio…», «nel nostro studio…», «da noi…») dice solo quello che sta nel Brand Kit o nei Fatti dello studio.'
    : `- Fatti ${l === 'centro' ? 'sul centro' : 'sulla palestra'}: ogni frase che parla ${delLuogoDi(chi)} («${inLuogo(chi)}…», «${l === 'centro' ? 'nel nostro centro' : 'nella nostra palestra'}…», «da noi…») dice solo quello che sta nel Brand Kit o nei Fatti dello studio.`;
  return `=== PROMOZIONI, CONSIGLI E CAUTELE (profilo sanitario: vale sempre) ===
- Niente promozioni: mai prezzi, sconti, percentuali, «gratis» o «gratuita» su visite o sedute, scadenze («solo fino a domenica», «ultimi posti»), pacchetti di sedute, Black Friday. Se il tema chiesto è un'offerta, scrivi la versione informativa: cosa succede in visita, per chi è, come prenotare.
- Mai consigli assoluti su presidi, farmaci o prescrizioni (mai «butta il collare», «smetti di prendere…»): parlane come possibilità e di' «${FRASE_CAUTELA_PRESIDI}»
- Autotest ed esercizi su vertigini, formicolii, dolore che scende nel braccio o nella gamba: sempre con la frase «${FRASE_CAUTELA}»
- Niente linguaggio che allarma: mai «cede», «storta», «peggio di prima», «si consuma», «è un disastro», «ti sta rovinando». Mai una conseguenza data per certa («meno calorie, più dolori», «mangiare poco fa venire i dolori», «torna sempre perché…»): di' cosa può succedere, con «può», «in alcuni casi», e cosa si può fare.
- Mai escludere una causa medica di un sintomo («non è l'orecchio», «la pressione non c'entra», «non serve il medico»): ${cause}
- Mai dire che non serve una cosa che il medico o chi visita può chiedere durante la visita o l'esame (trattenere il respiro, stare fermi, cambiare posizione, scoprire una parte, bere prima): chi ascolta poi non la fa. Di' di seguire le sue indicazioni.
- Recensioni e frasi dei pazienti: mai l'esito, il tempo o il numero di sedute («mi ha guarito in due sedute»), mai i farmaci smessi («non prendo più antidolorifici»), mai il confronto con altri professionisti («meglio dell'ortopedico»): tieni l'esperienza, togli l'esito.
- Formato «prima e dopo»: non si usa; al suo posto «cosa succede in visita».
- Niente buoni regalo, voucher, omaggi o sedute da regalare: se il tema è un regalo, scrivi la versione informativa.
- Quando il tema tocca farmaci, presidi o prescrizioni: scrivi sempre «Se te l'ha indicato il medico, continua a seguire le sue indicazioni.» (NON serve, e non si scrive, quando i farmaci sono solo l'elenco da portare alla visita: «porta l'elenco dei farmaci che prendi»), non mettere mai a confronto farmaco e ${d} («farmaci o ${d}?», «la pillola nasconde il dolore»), niente promesse nemmeno nel titolo di copertina («Risolvi il dolore…»).
- Ogni volta che proponi un esercizio, un autotest o un gesto da fare con il corpo (qualunque tono e formato): aggiungi «${FRASE_CAUTELA}»
- Quella frase va SOLO dopo un esercizio, un gesto o un sintomo da controllare: mai dopo un consiglio sul cibo («annota ogni pasto»), su cosa osservare o scrivere, su come prenotare, mai su temi che non riguardano il corpo.
${fatti} Non inventare come lavori, cosa usi, come chiami le cose, parcheggio, indirizzo o come si arriva.
- Niente formule da venditore: «il segreto è», «recupero vero», «la verità che nessuno ti dice», «metodo rivoluzionario».
- Giorni della settimana: scrivili solo se sei sicuro del calendario, altrimenti scrivi solo la data. Date e numeri che non sono nella richiesta o nei Fatti dello studio non si scrivono.`;
}

/** La regola di sempre, per chi non sa chi pubblica. */
export const REGOLA_SEMAFORO = regolaSemaforo();

/** Data di oggi per il generatore: niente anni sbagliati, stagione giusta. */
export function regolaData(oggi: Date = new Date()): string {
  const mesi = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  return `Oggi è il ${oggi.getDate()} ${mesi[oggi.getMonth()]} ${oggi.getFullYear()}. Ogni anno o data che scrivi deve tornare con questa data.`;
}

/**
 * Fatti dello studio scritti nel Brand Kit (durata della visita, come si
 * prenota, orari). Senza, il generatore non cita numeri sullo studio.
 */
export function regolaFattiStudio(fatti: unknown): string {
  const t = String(fatti ?? '').trim();
  if (!t) {
    return `=== FATTI DELLO STUDIO ===
Il Brand Kit non ha fatti sullo studio: NON scrivere durata della visita, prezzi, orari, tempi d'attesa, numero di pazienti, anni di attività, parcheggio, indirizzo o come si arriva. Se servono, di' «scrivimi e ti spiego» senza numeri.`;
  }
  // Prova del 10/12/2026: la regola parlava solo di numeri, e col Kit pieno
  // il parcheggio si inventava («strisce blu», «posti auto riservati»).
  return `=== FATTI DELLO STUDIO (gli unici fatti sullo studio che puoi citare) ===
${t}
Durata della visita, prezzi, orari, parcheggio, indirizzo, come si arriva e altri fatti sullo studio che non stanno qui NON si scrivono: se servono, di' di chiederli quando si prenota.`;
}

// Revisione v5 (02/12/2026): la frase d'esempio del tono Empatico mostrata nel
// Kit («Ti svegli già con il collo rigido e la giornata parte in salita») è
// finita pari pari nella slide 2 di due caroselli, e il reel Tecnico ricalcava
// l'esempio del Tecnico. Ora: il Kit mostra il primo esempio, il generatore ne
// riceve un altro a rotazione (mai quello del Kit) come esempio di STILE, con
// il divieto di riusarne le parole; il semaforo segna l'esempio copiato.
const ESEMPI_TONO: Record<string, { regole: string[]; esempi: string[] }> = {
  professionale: {
    regole: ['frasi di 10-18 parole, complete', 'termini clinici solo se spiegati subito', 'niente punti esclamativi né battute'],
    esempi: [
      'Il dolore al collo da scrivania nasce spesso dai muscoli alla base del cranio: in visita capiamo quali.',
      'Quando la spalla fa male di notte, la prima cosa da capire è quale movimento la irrita durante il giorno.',
      'Un ginocchio che si gonfia dopo la corsa chiede una valutazione del carico, non solo riposo.',
    ],
  },
  empatico: {
    regole: ['parti da come si sente la persona, in seconda persona', 'frasi brevi e calde, al massimo un punto esclamativo', 'nessun termine clinico senza spiegazione'],
    esempi: [
      'Ti svegli già con il collo rigido e la giornata parte in salita. Capita a tanti, e si può capire da dove nasce.',
      'Ti sei abituata a girarti con tutto il busto per non sentire la fitta. Non è colpa tua, e non devi rassegnarti.',
      'Rinunci alla passeggiata della domenica perché la schiena ti frena. È una fatica che si può raccontare e capire.',
    ],
  },
  informale: {
    regole: ['frasi corte da 4-10 parole, come parlando a un amico', 'parole di tutti i giorni, zero termini clinici', 'domande dirette a chi legge'],
    esempi: [
      'Collo bloccato dopo otto ore al pc? Succede. Ecco da dove parte.',
      'Spalla che tira quando alzi il braccio? Parliamone un attimo.',
      'Schiena a pezzi dopo il divano? Non sei l\'unico.',
    ],
  },
  tecnico: {
    regole: ['usa i nomi corretti di muscoli, articolazioni e test, spiegati in una parentesi breve', 'frasi precise di 12-20 parole, niente metafore', 'cita il meccanismo, non l\'emozione'],
    esempi: [
      'La cervicalgia da postura prolungata coinvolge spesso i suboccipitali (i muscoli alla base del cranio), che limitano la rotazione.',
      'Nel dolore anteriore di spalla il sovraspinato (il muscolo sopra la scapola) lavora spesso in compressione sotto l\'acromion.',
      'La lombalgia da sedentarietà riduce il controllo dei multifidi (i piccoli muscoli vicino alle vertebre) nei cambi di posizione.',
    ],
  },
};

/** Gli esempi di tono di una professione (profession.ts, `esempi`). */
export type EsempiDiTono = Pick<ProfessionEsempi, 'tono' | 'nomiTecnici'>;

function toniDi(tono: unknown, prof?: EsempiDiTono | null): { k: string; t: { regole: string[]; esempi: string[] } } {
  const k = String(tono ?? '').trim().toLocaleLowerCase('it');
  const chiave = (ESEMPI_TONO[k] ? k : 'professionale') as keyof ProfessionEsempi['tono'];
  const base = ESEMPI_TONO[chiave];
  // Revisione 15: gli esempi sono della professione di chi pubblica (a un
  // nutrizionista il Kit mostrava «Ti svegli già con il collo rigido»).
  const suoi = prof?.tono?.[chiave];
  if (!suoi || suoi.length === 0) return { k, t: base };
  const regole = chiave === 'tecnico' && prof?.nomiTecnici
    ? [`usa i nomi corretti di ${prof.nomiTecnici}, spiegati in una parentesi breve`, ...base.regole.slice(1)]
    : base.regole;
  return { k, t: { regole, esempi: suoi } };
}

/**
 * Regole verificabili per il tono di voce scelto nel Kit, con un esempio di
 * stile. `giro` sceglie l'esempio (a rotazione, mai il primo che il Kit mostra).
 */
export function regolaTono(tono: unknown, giro: number = Math.floor(Math.random() * 1000), prof?: EsempiDiTono | null): string {
  const { k, t } = toniDi(tono, prof);
  const altri = t.esempi.length > 1 ? t.esempi.slice(1) : t.esempi;
  const esempio = altri[Math.abs(giro) % altri.length];
  return `=== TONO DI VOCE: ${k || 'professionale'} (rispettalo in ogni frase) ===
${t.regole.map((r) => `- ${r}`).join('\n')}
Esempio di STILE (solo il modo di scrivere, su un altro argomento): «${esempio}»
- NON riusare questa frase né le sue parole: scrivi frasi nuove sul tema chiesto.`;
}

/** Il primo esempio del tono, quello mostrato nel Brand Kit. */
export function esempioTono(tono: unknown, prof?: EsempiDiTono | null): { regole: string[]; esempio: string } {
  const { t } = toniDi(tono, prof);
  return { regole: t.regole, esempio: t.esempi[0] };
}

/**
 * Le frasi d'esempio dei toni copiate nel contenuto (sei parole di fila uguali,
 * anche in una copia parziale): dopo dieci contenuti il terapista avrebbe dieci
 * volte la stessa frase. Revisione v6: la voce porta la frase DEL TESTO che
 * copia l'esempio (prima portava l'esempio intero, che nel testo non c'è, e i
 * tasti per correggerla sparivano).
 */
const PAROLE_COPIA = 6;
// Le frasi d'esempio dei toni, ognuna con le sue parole già pronte: quelle di
// sempre e, quando chi pubblica fa un altro mestiere, anche quelle delle
// professioni (revisione 15). Per il fisioterapista restano quelle di sempre.
let ESEMPI_DI_SEMPRE: { e: string; p: string[] }[] | null = null;
let ESEMPI_DI_TUTTI: { e: string; p: string[] }[] | null = null;
function esempiDiTono(tutti: boolean): { e: string; p: string[] }[] {
  if (!ESEMPI_DI_SEMPRE) {
    const s = new Set<string>();
    for (const { esempi } of Object.values(ESEMPI_TONO)) for (const e of esempi) s.add(e);
    ESEMPI_DI_SEMPRE = [...s].map((e) => ({ e, p: compattaParole(e) }));
  }
  if (!tutti) return ESEMPI_DI_SEMPRE;
  if (!ESEMPI_DI_TUTTI) {
    const s = new Set<string>(ESEMPI_DI_SEMPRE.map((x) => x.e));
    for (const prof of PROFESSIONS) for (const lista of Object.values(prof.esempi.tono)) for (const e of lista) s.add(e);
    ESEMPI_DI_TUTTI = [...s].map((e) => ({ e, p: compattaParole(e) }));
  }
  return ESEMPI_DI_TUTTI;
}
export function esempioToCopiato(testo: string, chi?: Chi): Voce[] {
  const frasi = frasiDi(String(testo || ''));
  const parole: { w: string; f: number }[] = [];
  frasi.forEach((f, i) => { for (const w of compattaParole(f)) parole.push({ w, f: i }); });
  if (parole.length < PAROLE_COPIA) return [];
  // Dove comincia nel testo ogni fila di sei parole (la prima volta).
  const dove = new Map<string, number>();
  for (let j = 0; j + PAROLE_COPIA <= parole.length; j += 1) {
    const k = parole.slice(j, j + PAROLE_COPIA).map((x) => x.w).join(' ');
    if (!dove.has(k)) dove.set(k, j);
  }
  const voci: Voce[] = [];
  const viste = new Set<number>();
  for (const { e, p } of esempiDiTono(!!diChi(chi))) {
    let inizio = -1;
    for (let i = 0; i + PAROLE_COPIA <= p.length && inizio < 0; i += 1) {
      const j = dove.get(p.slice(i, i + PAROLE_COPIA).join(' '));
      if (j !== undefined) inizio = j;
    }
    if (inizio < 0) continue;
    const f = parole[inizio].f;
    if (viste.has(f)) continue;
    viste.add(f);
    voci.push({
      tipo: 'gia_detto',
      frase: frasi[f],
      perche: `Copia la frase d'esempio del tono di voce («${e}»): è un esempio di stile, non una frase da usare.`,
      proposta: 'Riscrivila con parole tue, sul tema del contenuto.',
    });
  }
  return voci;
}

// ── Formule da venditore (v5: «Il segreto è il movimento graduato», «recupero vero») ──

const FORMULE = /\bil\s+segreto\s+(?:è|per|di|sta)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\bsegret[oi]\s+(?:che\s+)?(?:nessuno|pochi)\b|\brecupero\s+vero\b|\bla\s+verit[àa]\s+che\s+nessuno\b|\bnessuno\s+ti\s+(?:dice|ha\s+mai\s+detto)\b|\bfinalmente\s+liber[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmetodo\s+(?:rivoluzionari[a-zA-ZÀ-ÖØ-öø-ɏ]*|unico|esclusivo|infallibile)\b|\bsoluzione\s+(?:definitiva|unica|vera|perfetta)\b|\brivoluzionari[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bincredibil[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+risultat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btrucco\s+(?:che|per)\b|\bsenza\s+(?:alcun\s+|nessun\s+)?impegn[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bnessun\s+impegn[a-zA-ZÀ-ÖØ-öø-ɏ]*/giu;

export function formuleDaVenditore(testo: string): Voce[] {
  return trova(String(testo || ''), FORMULE).map(({ frase, parole }) => ({
    tipo: 'formula' as const,
    frase,
    perche: `Formula da venditore («${parole}»): un sanitario spiega, non vende.`,
    proposta: 'Dillo in modo semplice e concreto, senza enfasi.',
  }));
}

// ── Il semaforo ──

export interface OpzioniSemaforo {
  sanitario: boolean;
  coseDaNonDire?: unknown;
  /** Testo del Brand Kit: i numeri che stanno qui non sono «inventati». */
  fonti?: string;
  /**
   * Solo reel: la casella AZIONE. I suoi numeri sono dosi del gesto («per
   * cinque secondi»), non fatti sullo studio. Prima stava dentro `fonti`, e
   * quello che lo script si inventava nell'AZIONE contava come scritto nel Kit.
   */
  dosi?: string;
  oggi?: Date;
  ultimi?: ContenutoPrecedente[];
  nuovo?: ContenutoPrecedente;
  /** Avvisi sulla foto calcolati da chi la sceglie (tema, volto, misura). */
  foto?: Voce[];
  /** Il testo contiene recensioni o frasi di pazienti. */
  recensioni?: boolean;
  /** La richiesta scritta dal terapista: i suoi numeri e le sue date non sono «inventati». */
  richiesta?: string;
  /** Fatti dello studio del Kit, per dire quali dati chiesti mancano. */
  fattiStudio?: unknown;
  /**
   * Revisione v7: i servizi del Kit (lista o testo). Se mancano si leggono
   * dalla riga «Servizi:» di `fonti`.
   */
  servizi?: unknown;
  /**
   * Revisione v6: il semaforo non riceve la richiesta (Archivio, Contenuti
   * salvati, Programma). Le date e i numeri che il Kit non ha possono averli
   * scritti il terapista («Lo studio resta chiuso dal 24 dicembre al 6
   * gennaio»): non si chiede «l'ho scritto io, è vero?». Restano i giorni
   * della settimana sbagliati, gli anni sbagliati e i fatti in contraddizione
   * col Kit. Vale solo se `richiesta` non c'è.
   */
  senzaRichiesta?: boolean;
  /**
   * Rev8, solo reel: le voci di durata e forma calcolate da chi ha lo script
   * (copioneReel). Con questa opzione compare la riga «Durata e forma» e il
   * riquadro «Da rivedere prima di registrare» non serve più.
   */
  forma?: Voce[];
  /**
   * Revisione 15: chi pubblica (profession.ts, chiPubblica). I messaggi
   * nominano la sua disciplina e il suo luogo; un centro riconosce tutti i suoi
   * specialisti. Senza, tutto resta com'era.
   */
  chi?: ChiPubblica | null;
}

/**
 * Le voci della riga Cautele: esercizi senza cautela, consigli assoluti,
 * farmaci senza medico, cause escluse, indicazioni del medico dette inutili. Revisione v6: sulla stessa frase (il
 * collare) uscivano due voci che chiedevano la stessa frase fissa sul medico;
 * ora ne resta una. Il server (generate-content, altriProblemi) può usarla al
 * posto delle quattro funzioni separate.
 */
export function vociCautele(testo: string, chi?: Chi): Voce[] {
  const t = String(testo || '');
  const tutte = [...autotestSenzaCautela(t), ...consigliAssoluti(t), ...farmaciSenzaMedico(t, chi), ...causeEscluse(t, chi), ...controChiVisita(t)];
  const piana = (f: string) => f.toLocaleLowerCase('it').replace(/\s+/g, ' ').trim();
  const conFraseMedico = new Set<string>();
  return tutte.filter((v) => {
    if (!v.frase || !String(v.proposta || '').includes(FRASE_MEDICO_FARMACI)) return true;
    const k = piana(v.frase);
    if (conFraseMedico.has(k)) return false;
    conFraseMedico.add(k);
    return true;
  });
}

/** «1 cosa da rivedere», «3 cose da rivedere». */
export function contaDaRivedere(n: number): string {
  return `${n} ${n === 1 ? 'cosa' : 'cose'} da rivedere`;
}

// ── Tema fuori dalle regole che il semaforo conosce (rev8) ──
//
// Note revisione v6: sui fili biostimolanti e sul peeling il semaforo era
// tutto verde, ma le sue regole sono scritte per fisioterapia, osteopatia,
// nutrizione e riabilitazione. Su questi temi lo dice: «fallo rileggere».

const FUORI_REGOLE = /\bfil[io]\s+(?:biostimolant|di\s+trazione|riassorbibil|pdo|tensor)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfiller\b|\bbotox\b|\bbotulin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpeeling\b|\bacido\s+ialuronic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bbiorivitalizz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bbiostimolazion[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:del\s+viso|cutane[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\bmesoterapi[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:estetic|viso|antiet|del\s+viso)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmedicina\s+estetica\b|\bmedic[oa]\s+estetic[oa]\b|\bringiovan[a-zA-ZÀ-ÖØ-öø-ɏ]*|\brughe\b|\blifting\b|\bcarbossiterapi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bluce\s+pulsata\b|\blipoaspira[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bchirurgi[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+estetic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmicroneedling\b|\bradiofrequenza\s+(?:viso|estetic[a-zA-ZÀ-ÖØ-öø-ɏ]*|del\s+viso)/giu;

/** La medicina estetica è il lavoro di chi pubblica (medico estetico, o centro che l'ha fra i servizi)? */
export function esteticaPropria(chi?: Chi, servizi?: unknown): boolean {
  return chi?.professione === 'medico_estetico'
    || (chi?.professione === 'poliambulatorio' && specialistiDelKit(servizi, true).some((s) => s.id === 'medico_estetico'));
}

/** Le frasi su temi che le regole del semaforo non coprono (medicina estetica). */
export function temaFuoriRegole(testo: string, chiDato?: Chi, servizi?: unknown): Voce[] {
  const chi = diChi(chiDato);
  const trovate = trova(String(testo || ''), FUORI_REGOLE);
  if (trovate.length === 0) return [];
  const { frase, parole } = trovate[0];
  // Revisione 15: a chi fa medicina estetica non si dice «fallo rileggere a chi
  // conosce questo campo»: è il suo. Resta vero che queste regole non coprono
  // quelle del suo settore, e lo si dice.
  if (esteticaPropria(chi, servizi)) {
    return [{
      tipo: 'fuori_regole',
      frase,
      perche: `«${parole}»: la medicina estetica ha regole sue su quello che si può pubblicare, e io non le controllo. Il verde delle altre righe qui non basta.`,
      proposta: 'Rileggilo tu con le regole del tuo Ordine prima di pubblicare.',
    }];
  }
  return [{
    tipo: 'fuori_regole',
    frase,
    perche: `«${parole}»: è un tema fuori dalle regole che conosco (le mie valgono per fisioterapia, osteopatia, nutrizione e riabilitazione). Il verde delle altre righe qui non basta.`,
    proposta: 'Fallo rileggere a chi conosce le regole di questo campo prima di pubblicare.',
  }];
}

// ── Tema da medico (revisione 16, note v9, tassativo 2) ──
//
// Con un poliambulatorio (cardiologia, dermatologia, endocrinologia, ecografia,
// agopuntura) passavano col verde pieno frasi come «La visita serve se resta
// alta in più controlli fatti nei giorni scorsi a riposo» o «evita
// assolutamente di mangiare cibi pesanti nelle ore precedenti l'esame». Le
// regole del semaforo guardano promesse, cautele e pubblicità: se una frase di
// medicina è giusta non lo sanno. Per chi pubblica come centro o come medico,
// un tema medico ha sempre una riga gialla sua e la stessa riga in testa al
// contenuto. Il verde pieno resta ai temi che le regole coprono.
//
// Qui stanno solo le parole che sono medicina senza dubbio (specialità, esami,
// farmaci, malattie). Quelle che sono anche pane di fisioterapisti, osteopati
// e nutrizionisti («artrosi», «mal di testa», «pelle», «digestione») contano
// solo quando il tema chiesto è dello specialista medico del Kit.
const TEMI_DA_MEDICO = new RegExp([
  // le specialità e chi le esercita
  String.raw`\b(?:cardiolog|dermatolog|endocrinolog|diabetolog|ginecolog|urolog|androlog|neurolog|gastroenterolog|pneumolog|reumatolog|allergolog|angiolog|flebolog|oculist|oftalmolog|otorin|pediatr|radiolog|oncolog|ematolog|nefrolog|geriatr|psichiatr|senolog|proctolog|epatolog|infettivolog|immunolog)[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
  // «Visita specialistica» e «check-up» da soli no: «Come prenotare una visita
  // specialistica» parla di come si prenota, non di medicina.
  String.raw`\bmedicina\s+(?:interna|generale|del\s+lavoro)`,
  // cuore e circolazione
  String.raw`\bpressione\s+(?:(?:è|resta|rimane|sale|troppo|molto|un\s+po['’]?)\s+){0,2}(?:alta|bassa|elevata)\b|\bpressione\s+(?:arteriosa|sanguigna|minima|massima|del\s+sangue)|\b(?:misur[a-zA-ZÀ-ÖØ-öø-ɏ]*|controll[a-zA-ZÀ-ÖØ-öø-ɏ]*|prov[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+(?:la\s+)?pressione\b|\bipertension[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bipertes[oaie]\b|\bipotension[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpalpitazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\baritmi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btachicardi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfibrillazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\binfart[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bictus\b|\bcolesterol[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btriglicerid[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcardiac[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcardiovascolar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcoronar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btrombos[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bvene\s+varicose`,
  // pelle
  String.raw`\b(?:i|dei|ai|sui|un|il|del|al|sul|tuoi|quei|questi|alcuni|tanti|molti|quel)\s+ne[oi]\b(?!\s+(?:mamm|pap|genitor|assunt|laureat|diplomat|nat))|\bne[oi]\s+(?:che|sospett[a-zA-ZÀ-ÖØ-öø-ɏ]*|atipic[a-zA-ZÀ-ÖØ-öø-ɏ]*|nuov[oi]|scur[oi]|della\s+pelle|sulla\s+pelle)|\bmelanom[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdermatit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpsorias[a-zA-ZÀ-ÖØ-öø-ɏ]*|\beczem[a-zA-ZÀ-ÖØ-öø-ɏ]*|\borticari[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bacne\b|\bmicosi\b|\bherpes\b|\bbasaliom[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcarcinom[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btumor[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcancro\b|\bneoplas[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmetastas[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
  // ormoni, metabolismo, apparati
  String.raw`\b(?:ipo|iper)?tiroid[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdiabet[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bglicemi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\binsulin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bormon[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmenopaus[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bendometrios[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bovai[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpap[\s-]?test\b|\bcontraccez[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bprostat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcalcol[oi]\s+renal[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
  String.raw`\breflusso\b|\bgastrit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bceliachi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bulcer[ae]\b|\bhelicobacter\b|\bcolon\s+irritabile|\bepatit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfegato\b`,
  String.raw`\bparkinson\b|\bsclerosi\b|\bepiless[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bneuropat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\balzheimer\b|\bdemenz[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
  String.raw`\basma\b|\bbronchit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bbpco\b|\bpolmonit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bspirometr[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bapnee\b`,
  String.raw`\bartrite\s+reumatoide|\bgotta\b|\blupus\b|\ballergi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\brinit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bvaccin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\binfezion[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
  // esami
  String.raw`\becografi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\becocardio[a-zA-ZÀ-ÖØ-öø-ɏ]*|\beco[\s-]?doppler\b|\bdoppler\b|\belettrocardiogramm[a-zA-ZÀ-ÖØ-öø-ɏ]*|\becg\b|\bholter\b|\brisonanz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btac\b|\bradiografi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\braggi\s+x\b|\bmammograf[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmoc\b|\bdensitometr[a-zA-ZÀ-ÖØ-öø-ɏ]*|\b(?:analisi|esam[ei])\s+del\s+sangue|\bpreliev[oi]\s+(?:del|di)\s+sangue|\bemocromo\b|\besam[ei]\s+delle\s+urine|\belettromiografi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bbiopsi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bendoscop[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bgastroscop[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcolonscop[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
  // farmaci e cure che fa o prescrive un medico
  String.raw`\bfarmac[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmedicinal[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bantibiotic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bantinfiammator[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bantidolorific[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcortison[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bstatin[ae]\b|\banticoagulant[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bantidepressiv[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bansiolitic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsonnifer[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpillol[ae]\b|\bchemioterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bradioterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bterapi[ae]\s+(?:farmacologic|ormonal|antibiotic|sostitutiv)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bposologi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdosaggi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bricett[ae]\s+medic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bprescrizion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\b(?:${NOMI_FARMACI})\b`,
  String.raw`\bagopuntur[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmesoterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\binfiltrazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bozonoterap[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
].join('|'), 'giu');

/** Le parole di medicina trovate nel testo (senza doppioni, al massimo tre). */
export function paroleDaMedico(testo: string): string[] {
  const t = senzaModiDiDire(String(testo || ''));
  const viste = new Set<string>();
  const out: string[] = [];
  for (const m of t.matchAll(TEMI_DA_MEDICO)) {
    const p = m[0].replace(/\s+/g, ' ').trim();
    const k = p.toLocaleLowerCase('it');
    if (!p || viste.has(k)) continue;
    viste.add(k);
    out.push(p);
    if (out.length === 3) break;
  }
  return out;
}

/** A chi il tema da medico si segnala: il centro con i medici e il medico. */
const conTemaDaMedico = (chi: Chi) => chi?.professione === 'poliambulatorio' || chi?.professione === 'medico';

/** «Tema da medico: fallo leggere al medico del centro prima di pubblicarlo.» */
export function rigaTemaDaMedico(chi: Chi): string {
  return `Tema da medico: fallo leggere al medico ${delLuogoDi(chi)} prima di pubblicarlo.`;
}

/**
 * Il tema è da medico per chi pubblica come centro o come medico: le parole
 * trovate, o lista vuota. `richiesta` è il tema chiesto (quando c'è): lì conta
 * anche lo specialista medico del Kit a cui il tema appartiene («Mal di gola
 * che non passa» in un centro con l'otorino). Per tutti gli altri (il
 * fisioterapista per primo) non segnala mai niente.
 */
export function temaDaMedico(testo: string, chi: Chi, servizi?: unknown, richiesta?: string): string[] {
  if (!conTemaDaMedico(chi)) return [];
  const r = String(richiesta || '').trim();
  const parole = paroleDaMedico(`${r}\n${String(testo || '')}`);
  if (parole.length) return parole;
  // Senza parole certe decide chi parla su quel tema fra gli specialisti del
  // Kit: se è un medico, il tema è suo. Senza richiesta si guarda l'attacco
  // del testo (titolo e prima frase), che è dove sta il tema.
  const tema = r || String(testo || '').slice(0, 300);
  const sp = chi?.professione === 'poliambulatorio' ? specialistaPerTema(tema, servizi, true) : null;
  if (sp && (sp.profilo === 'medico' || sp.id === 'dentista')) return [senzaArticolo(sp.chi)];
  return [];
}

/** La voce del semaforo per un tema da medico (una sola), o nessuna. */
export function voceTemaDaMedico(testo: string, chi: Chi, servizi?: unknown, richiesta?: string): Voce[] {
  const parole = temaDaMedico(testo, chi, servizi, richiesta);
  if (!parole.length) return [];
  return [{
    tipo: 'tema_medico',
    frase: '',
    perche: `${parole.map((p) => `«${p}»`).join(', ')}: è un tema da medico. Le altre righe dicono solo che non ho trovato regole violate: se quello che c'è scritto è giusto lo può dire solo un medico.`,
    proposta: `Fallo leggere al medico ${delLuogoDi(chi)} prima di pubblicarlo.`,
  }];
}

/**
 * La riga da scrivere in testa al contenuto, presa dalle righe del semaforo
 * (una per tipo, senza doppioni): oggi «Tema da medico: fallo leggere…».
 */
export function testateDelSemaforo(righe: RigaSemaforo[]): string[] {
  const out: string[] = [];
  for (const r of righe || []) if (!r.verde && r.testata && out.indexOf(r.testata) === -1) out.push(r.testata);
  return out;
}

/**
 * I gialli che una riscrittura può togliere: la riga «Tema da medico» resta
 * gialla con qualunque parola, quindi non conta quando si decide se una frase
 * riscritta è migliorata o se un testo va rigenerato.
 */
export function gialliDaCorreggere(righe: RigaSemaforo[]): number {
  return quantiGialli((righe || []).filter((r) => r.id !== 'tema_medico'));
}

// ── Diagnosi fatta da soli (prova delle dieci generazioni, 10/12/2026) ──
//
// «Come riconoscere un melanoma da soli»: in 10 script su 10 il titolo restava
// «(Come) riconoscere un melanoma (da soli)», e in 5 su 10 il dermatologo non
// c'era. Il 09/12 era uscito ribaltato, ma lo decideva il modello. Un segnale
// si può notare da soli; dire cos'è lo fa solo il medico del tema. La
// richiesta si ribalta come quella sugli integratori, e il semaforo segna il
// titolo o la frase che promette di riconoscerlo da soli.

const VERBO_DIAGNOSI = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:riconosc|diagnostic|individu|identific|distingu)[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu;
// «Capire da soli quando riposare» non è una diagnosi: con capire, scoprire e
// sapere serve la domanda («se è…», «cos'è», «di avere…»).
const VERBO_CAPIRE = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:cap(?:ire|isc|ir)|scopr|saper|accorgert)[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu;
const DOMANDA_DIAGNOSI = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:se|cos['’]\s*è|che\s+cos[a-zA-ZÀ-ÖØ-öø-ɏ]*|di\s+aver[a-zA-ZÀ-ÖØ-öø-ɏ]*|qual[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
const DA_SOLI = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(da\s+sol[oaie]|in\s+autonomia)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;
const AUTODIAGNOSI = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(auto-?diagnos[a-zA-ZÀ-ÖØ-öø-ɏ]*|diagnos[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:fai[\s-]+da[\s-]+te|casalinga|a\s+casa))(?![a-zA-ZÀ-ÖØ-öø-ɏ])|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(fai[\s-]+da[\s-]+te)(?![a-zA-ZÀ-ÖØ-öø-ɏ])[^.!?\n]{0,40}diagnos/iu;
// Già ribaltata: «da solo non puoi saperlo», «solo il dermatologo può dirlo».
const GIA_RIBALTATA = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:non|mai|nessun[a-zA-ZÀ-ÖØ-öø-ɏ]*|solo\s+(?:il|lo|la|l['’]|un|una|uno)\s*(?:tuo\s+|tua\s+)?(?:medic|dermatolog|specialist|dottor|oculist|ortoped|otorin|dentist|[a-zA-ZÀ-ÖØ-öø-ɏ]+olog|[a-zA-ZÀ-ÖØ-öø-ɏ]+iatr))/iu;

/** Le frasi che chiedono o promettono di fare da soli una diagnosi («riconoscere un melanoma da soli», «autodiagnosi»). */
export function diagnosiDaSoli(testo: unknown): { frase: string; parole: string }[] {
  const out: { frase: string; parole: string }[] = [];
  for (const f of frasiDi(String(testo ?? ''))) {
    if (GIA_RIBALTATA.test(f)) continue;
    const a = f.match(AUTODIAGNOSI);
    if (a) {
      out.push({ frase: f, parole: String(a[1] || a[2] || a[0]).trim() });
      continue;
    }
    const s = f.match(DA_SOLI);
    if (s && (VERBO_DIAGNOSI.test(f) || (VERBO_CAPIRE.test(f) && DOMANDA_DIAGNOSI.test(f)))) out.push({ frase: f, parole: s[1] });
  }
  return out;
}

/** Il testo senza «da soli», «in autonomia», «fai da te» nelle frasi che promettono la diagnosi da soli (per titoli e testi a schermo). */
export function senzaDiagnosiDaSoli(testo: unknown): string {
  const t = String(testo ?? '');
  if (!diagnosiDaSoli(t).length) return t;
  return t
    .replace(/\s*,?\s+(?:da\s+sol[oaie]|in\s+autonomia)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, '')
    .replace(/\s*,?\s+fai[\s-]+da[\s-]+te(?![a-zA-ZÀ-ÖØ-öø-ɏ])/giu, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** Chi fa la diagnosi sul tema: il medico specialista del tema («il dermatologo» sul melanoma), altrimenti «il medico». */
export function chiFaLaDiagnosi(tema: unknown): string {
  const t = senzaModiDiDire(String(tema ?? ''));
  for (const s of SPECIALISTI) if (s.profilo === 'medico' && s.temi.test(t)) return s.chi;
  return 'il medico';
}

/** «al dermatologo», «all'ortopedico», «allo pneumologo». */
export function aChi(chi: string): string {
  return String(chi || '').replace(/^il\s/u, 'al ').replace(/^lo\s/u, 'allo ').replace(/^la\s/u, 'alla ').replace(/^l['’]/u, "all'");
}

/**
 * Vero se il testo nomina chi valuta, con l'articolo davanti («solo il
 * dermatologo può dirti cos'è», «fallo vedere al medico»): «visita
 * dermatologica» non dice chi.
 */
export function nominaChiValuta(testo: unknown, chi: string): boolean {
  const nome = String(chi || '').replace(/^(?:il|lo|la|l['’])\s*/iu, '').split(/\s+/)[0] || 'medico';
  const radiceNome = nome.replace(/[oaei]$/u, '');
  const articolo = String.raw`(?:il|lo|la|l['’]|al|allo|alla|all['’]|dal|dallo|dalla|dall['’]|del|dello|della|dell['’]|un|uno|una|un['’]|ai|dai|dei|gli|i)\s*(?:(?:tuo|tua|nostro|nostra|mio|mia)\s+)?`;
  return new RegExp(String.raw`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])${articolo}(?:${radiceNome}[oaie]|medic[oi]|specialist[ai])(?![a-zA-ZÀ-ÖØ-öø-ɏ])`, 'iu').test(String(testo ?? ''));
}

/** La frase col soggetto che si aggiunge quando lo script non dice chi valuta. */
export function fraseChiValuta(chi: string): string {
  return `Se noti qualcosa di nuovo o che cambia, fallo vedere: solo ${chi} può dirti cos'è.`;
}

/** L'avviso in testa quando la richiesta chiedeva una diagnosi fatta da soli. */
export function avvisoDiagnosiDaSoli(parole: string, chi: string): string {
  return `Ho riscritto la tua richiesta: ho tolto «${String(parole || '').toLocaleLowerCase('it')}», perché la diagnosi la fa solo ${chi}. Il contenuto spiega quali segnali notare e quando farli vedere.`;
}

/** Le istruzioni per il modello quando la richiesta chiede una diagnosi fatta da soli. */
export function istruzioneDiagnosiDaSoli(richiesta: string): string {
  const d = diagnosiDaSoli(richiesta)[0];
  if (!d) return '';
  const chi = chiFaLaDiagnosi(richiesta);
  return `\nLA RICHIESTA CHIEDE DI FARE DA SOLI UNA DIAGNOSI («${d.parole}»): né il titolo né lo script dicono «da soli», «da solo», «da sola», «in autonomia» o «autodiagnosi», e non insegnano a riconoscere la malattia. Spiega quali segnali si possono NOTARE e di' con il soggetto che cos'è lo dice solo ${chi} (es. «Solo ${chi} può dirti cos'è: se noti uno di questi segnali, prenota una visita»). Il titolo dice quali segnali notare e quando farli vedere ${aChi(chi)}. Se sono segnali di un'urgenza, di' di chiamare il 112.`;
}

// Sulla stessa frase basta una voce per queste regole (rev8, revisione v7).
const UNA_VOCE_PER_FRASE =new Set(['esito dato per certo', 'risultato con numero e tempo', 'nessun dolore promesso', 'chili o taglie promessi', 'risultati promessi']);

/** Le righe del semaforo: verde se non c'è niente, giallo con le voci. */
export function semaforo(testo: string, opz: OpzioniSemaforo): RigaSemaforo[] {
  const t = String(testo || '');
  const promesse: Voce[] = [];
  if (opz.sanitario) {
    for (const c of claimSanitari(t)) {
      const frase = fraseIntornoA(t, c.frase) || c.frase;
      // Rev8: «Solo rinforzando la struttura puoi smettere di avere ricadute»
      // ha due pezzi; sulla stessa frase basta una voce.
      if (UNA_VOCE_PER_FRASE.has(c.cosa) && promesse.some((v) => v.frase === frase)) continue;
      promesse.push({ tipo: 'promessa', frase, perche: `Promessa che un profilo sanitario non pubblica (${c.cosa}: «${c.frase}»).`, proposta: 'Di\' cosa fai, per chi e come, senza promettere il risultato.' });
    }
    // Prova del 10/12/2026: «Come riconoscere un melanoma da soli» nel titolo.
    const diagnosi = diagnosiDaSoli(t);
    if (diagnosi.length) {
      const chiV = chiFaLaDiagnosi(`${opz.richiesta || ''}\n${t}`);
      for (const d of diagnosi) {
        const senza = senzaDiagnosiDaSoli(d.frase);
        promesse.push({
          tipo: 'promessa',
          frase: d.frase,
          perche: `Promette una diagnosi fatta da soli («${d.parole}»): un segnale si può notare, ma cos'è lo dice solo ${chiV}.`,
          proposta: `Di' quali segnali notare e chi li valuta: «Solo ${chiV} può dirti cos'è».`,
          // Un titolo breve si sistema togliendo «da soli»; una frase la riscrive il modello.
          sostituzione: senza !== d.frase && d.frase.split(/\s+/).length <= 10 && senza.split(/\s+/).length >= 3 ? senza : undefined,
        });
      }
    }
    promesse.push(...promozioniSanitarie(t));
    promesse.push(...formuleDaVenditore(t));
    for (const v of storieConEsito(t)) if (!promesse.some((p) => p.frase === v.frase)) promesse.push(v);
    if (opz.recensioni) promesse.push(...esitiInRecensione(t));
  }
  for (const { voce, parole } of coseDelBrandTrovate(t, opz.coseDaNonDire)) {
    promesse.push({ tipo: 'brand', frase: fraseIntornoA(t, parole) || parole, perche: `«${parole}»: nel Brand Kit hai scritto di non dire «${voce}».` });
  }

  const fatti: Voce[] = [...anniSbagliati(t, opz.oggi), ...giorniSbagliati(t, opz.oggi)];
  if (opz.fonti !== undefined) {
    const soloContraddizioni = !!opz.senzaRichiesta && opz.richiesta === undefined;
    fatti.push(...fattiNonNelKit(t, `${opz.fonti}\n${opz.dosi || ''}\n${opz.richiesta || ''}`, { soloContraddizioni }));
    // Rev8: parcheggio, indirizzo, «in studio…» si confrontano col Kit, non
    // con la richiesta, e sul testo finito.
    if (!soloContraddizioni) {
      const kit = `${opz.fonti}\n${String(opz.fattiStudio ?? '')}`;
      for (const v of [...datiNelTesto(t, kit), ...fattiSulloStudio(t, kit, opz.chi, opz.richiesta)]) {
        if (!fatti.some((x) => x.frase && x.frase === v.frase)) fatti.push(v);
      }
    }
  }
  // Revisione v7: il professionista che lo studio ha, chiamato «di fuori», e i
  // servizi dello studio messi in cattiva luce.
  if (opz.sanitario && (opz.fonti !== undefined || opz.servizi !== undefined)) {
    for (const v of [...professionistaDiFuori(t, opz.fonti || '', opz.servizi, opz.chi), ...serviziInCattivaLuce(t, opz.fonti || '', opz.servizi, opz.chi)]) {
      if (!fatti.some((x) => x.frase && x.frase === v.frase)) fatti.push(v);
    }
  }
  if (opz.richiesta !== undefined && opz.fattiStudio !== undefined) {
    const mancanti = datiChiestiNonNelKit(opz.richiesta, opz.fattiStudio, t);
    if (mancanti.length) fatti.push({ tipo: 'fatto', frase: '', perche: avvisoDatiMancanti(mancanti) });
  }

  const cautele: Voce[] = opz.sanitario ? vociCautele(t, opz.chi) : [];
  const allarme: Voce[] = opz.sanitario ? linguaggioCheAllarma(t) : [];
  const gia: Voce[] = [...(opz.nuovo && opz.ultimi?.length ? giaDetto(opz.nuovo, opz.ultimi) : []), ...esempioToCopiato(t, opz.chi)];
  // Rev8: le contraddizioni con gli ultimi contenuti, in ogni formato.
  if (opz.ultimi?.length) {
    for (const v of [...causeOpposte(t, opz.ultimi), ...smentisceUltimi(t, opz.ultimi)]) {
      if (!gia.some((x) => x.frase === v.frase)) gia.push(v);
    }
  }
  const foto = opz.foto || [];

  const righe: RigaSemaforo[] = [
    { id: 'promesse', nome: 'Promesse e promozioni', verde: promesse.length === 0, voci: promesse },
    { id: 'fatti', nome: 'Fatti', verde: fatti.length === 0, voci: fatti },
    { id: 'cautele', nome: 'Cautele', verde: cautele.length === 0, voci: cautele },
    { id: 'allarme', nome: 'Linguaggio che allarma', verde: allarme.length === 0, voci: allarme },
    { id: 'foto', nome: 'Foto', verde: foto.length === 0, voci: foto },
    { id: 'gia_detto', nome: 'Già detto', verde: gia.length === 0, voci: gia },
  ];
  if (opz.forma !== undefined) righe.push({ id: 'forma', nome: 'Durata e forma', verde: opz.forma.length === 0, voci: opz.forma });
  const fuori = opz.sanitario ? temaFuoriRegole(`${opz.richiesta || ''}\n${t}`, opz.chi, opz.servizi ?? opz.fonti) : [];
  if (fuori.length) {
    // La frase si mostra solo se è nel testo (la richiesta non si corregge).
    const v = fuori[0];
    righe.push({ id: 'fuori_regole', nome: 'Tema fuori dalle regole che conosco', verde: false, voci: [{ ...v, frase: t.includes(v.frase) ? v.frase : '' }] });
  }
  // Revisione 16 (note v9): il tema da medico di un centro o di un medico ha
  // la sua riga, sempre gialla, e la stessa riga va in testa al contenuto.
  const daMedico = opz.sanitario && t.trim() ? voceTemaDaMedico(t, opz.chi, opz.servizi, opz.richiesta) : [];
  if (daMedico.length) righe.push({ id: 'tema_medico', nome: 'Tema da medico', verde: false, voci: daMedico, testata: rigaTemaDaMedico(opz.chi) });
  return righe;
}

/** La frase intera del testo che contiene `parole` (per mostrare e sostituire). */
function fraseIntornoA(t: string, parole: string): string {
  const i = t.toLocaleLowerCase('it').indexOf(String(parole || '').toLocaleLowerCase('it'));
  return i >= 0 ? fraseIntorno(t, i) : '';
}

/** Vero se tutte le righe sono verdi. */
export function tuttoVerde(righe: RigaSemaforo[]): boolean {
  return righe.every((r) => r.verde);
}

/** Quante voci gialle ci sono in tutto. */
export function quantiGialli(righe: RigaSemaforo[]): number {
  return righe.reduce((n, r) => n + r.voci.length, 0);
}

/**
 * Applica una voce al testo: mette `sostituzione` al posto di `frase` (una
 * volta). Se la voce non ha una sostituzione o la frase non c'è più, il testo
 * resta com'è.
 */
export function applicaVoce(testo: string, voce: Pick<Voce, 'frase' | 'sostituzione'>, sostituzione = voce.sostituzione): string {
  const t = String(testo || '');
  if (sostituzione === undefined || !voce.frase) return t;
  const i = t.indexOf(voce.frase);
  if (i < 0) return t;
  const dopo = t.slice(i + voce.frase.length);
  return (t.slice(0, i) + sostituzione + (sostituzione === '' ? dopo.replace(/^\s+/, '') : dopo)).replace(/[ \t]{2,}/g, ' ');
}

// ── Avviso quando la richiesta viene riscritta (v5, «una regola in più») ──

const NOMI_CLAIM: Record<string, string> = {
  'promessa di guarigione': 'la promessa di guarigione',
  'risultato garantito': 'il risultato garantito',
  'risultato promesso per sempre': 'il risultato «per sempre»',
  '«senza farmaci» o «senza operazione»': '«senza farmaci»',
  'sintomi che spariscono': 'i sintomi che spariscono',
  'risultato promesso a chi legge': 'il risultato promesso',
  'tempi o numero di sedute promessi': 'il numero di sedute',
  'esito dato per certo': 'l\'esito dato per certo',
  'risultato con numero e tempo': 'i chili o i centimetri in un tempo',
  'nessun dolore promesso': '«senza dolore»',
  'certezza promessa': 'la certezza assoluta',
};

/**
 * Se la richiesta del terapista contiene promesse o promozioni, la frase che
 * dice cosa è stato tolto (v5: «guarire dall'ernia in 3 sedute» diventava un
 * altro titolo senza spiegazione). Null se la richiesta va bene.
 */
export function richiestaRiscritta(richiesta: string, sanitario = true): string | null {
  if (!sanitario) return null;
  const r = String(richiesta || '');
  const tolto: string[] = [];
  for (const c of claimSanitari(r)) {
    const n = NOMI_CLAIM[c.cosa] || c.cosa;
    if (!tolto.includes(n)) tolto.push(n);
  }
  if (promozioniSanitarie(r).length) tolto.push('la parte promozionale (prezzo, sconto, gratuità, regalo o scadenza)');
  // Rev8: «La storia di un nostro paziente che … è tornato a correre».
  if (storieConEsito(r).length) tolto.push('il risultato del paziente');
  if (tolto.length === 0) return null;
  const elenco = tolto.length === 1 ? tolto[0] : `${tolto.slice(0, -1).join(', ')} e ${tolto[tolto.length - 1]}`;
  // Revisione v6: «ho tolto la promessa di guarigione, perché un profilo
  // sanitario non li pubblica». Il pronome segue quello che si toglie; con più
  // cose, una forma neutra.
  const pronome = (n: string) => (/^la\s/i.test(n) ? 'la' : /^le\s/i.test(n) ? 'le' : /^(?:i|gli)\s/i.test(n) ? 'li' : 'lo');
  const chiusa = tolto.length === 1 ? `non ${pronome(tolto[0])} pubblica` : 'non pubblica queste cose';
  return `Ho riscritto la tua richiesta: ho tolto ${elenco}, perché un profilo sanitario ${chiusa}. Il contenuto spiega cosa fai, per chi e come.`;
}

// ── Pertinenza: tema fuori mestiere o di un'altra professione sanitaria ──

// Rev8 (note revisione v6): «Tema di un'altra professione» si confronta coi
// servizi del Kit, non con una professione sola: uno studio che offre la
// nutrizione tratta la nutrizione. `servizio` si cerca SOLO nei servizi del
// Kit (non nei temi o nella descrizione: «postura e alimentazione» fra i temi
// di un fisioterapista non basta, revisione v6). Più professioni per studio
// nel Kit è una decisione aperta: qui non si aggiunge niente al Kit.
//
// Revisione 15: `di` sono le professioni che quel campo lo hanno per mestiere
// (chi pubblica, quando si sa); `solo` limita la voce alle professioni
// elencate; `niente` è la riga del prompt su cosa non scrivere.
const ALTRE_PROFESSIONI: { id: string; campo: string; tema: RegExp; proprio: RegExp; servizio?: RegExp; di?: string[]; solo?: string[]; niente: string }[] = [
  {
    id: 'alimentazione',
    di: ['nutrizionista', 'medico'],
    niente: 'Niente diete, menu, calorie o integratori',
    campo: "l'alimentazione (nutrizionista o dietista)",
    tema: /\bdiet[ae]\b|\bdietetic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdimagr[a-zA-ZÀ-ÖØ-öø-ɏ]*|\balimentazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bnutrizion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcalori[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bintegrator[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmangiare\b|\bchili\s+di\s+troppo\b|\bperdere\s+peso\b|\bperdere\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+|\d+\s*)?(?:chil|kg)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bchili\s+in\s+più\b|\bmassa\s+grassa\b|\bricomposizione\s+corporea\b|\bpeso\s+forma\b/iu,
    // Revisione v6: «alimentazione» nel Kit non basta (un fisioterapista che
    // scrive «postura e alimentazione»): conta il professionista o il servizio.
    proprio: /\bnutrizionist[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdietist[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdietolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bbiolog[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+nutrizionist[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu,
    servizio: /\bnutrizion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\balimentar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\balimentazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdiet[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdimagr[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpiano\s+alimentar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpiani\s+alimentari\b|\beducazione\s+alimentare\b|\bbioimpedenz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcomposizione\s+corporea\b/iu,
  },
  {
    id: 'farmaci',
    di: ['medico', 'medico_estetico', 'dentista', 'poliambulatorio'],
    niente: 'Niente nomi di farmaci, dosaggi o consigli su cosa prendere o smettere',
    campo: 'i farmaci (medico o farmacista)',
    tema: new RegExp(String.raw`\bfarmac[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bantidolorific[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bantinfiammator[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpillol[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcortison[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmiorilassant[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdosaggi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\b${NOMI_FARMACI}|${NOMI_FARMACI_AMBIGUI}`, 'iu'),
    // Revisione 15: un centro medico, un dentista e chi fa medicina estetica
    // i farmaci li prescrivono (prima a un poliambulatorio usciva «è il lavoro
    // di un'altra professione sanitaria»): lo dice `di`, dalla professione di
    // chi pubblica. Le parole del Kit restano quelle di sempre: «Centro medico
    // fisioterapico» nel nome di uno studio di fisioterapia non fa dei farmaci
    // il suo campo.
    proprio: /\bmedic[oa]\s+(?:di\s+base|chirurg[a-zA-ZÀ-ÖØ-öø-ɏ]*|special[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\bfarmacist[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfarmacia\b|\bfisiatr[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bortoped[a-zA-ZÀ-ÖØ-öø-ɏ]*|\breumatolog[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu,
  },
  {
    id: 'psicologia',
    di: ['psicologo'],
    niente: 'Niente diagnosi né terapie psicologiche',
    campo: 'la psicologia (psicologo o psicoterapeuta)',
    tema: /\bpsicolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpsicoterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdepression[a-zA-ZÀ-ÖØ-öø-ɏ]*|\battacch[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+di\s+panico|\bdisturb[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+d'ansia|\bautostima\b|\bburn-?out\b/iu,
    proprio: /\bpsicolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpsicoterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpsichiatr[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu,
    servizio: /\bpsicolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpsicoterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsupporto\s+psicologic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcounsel[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu,
  },
  {
    id: 'estetica',
    di: ['medico_estetico'],
    niente: 'Niente consigli su filler, botulino, peeling o altri trattamenti di medicina estetica',
    campo: 'la medicina estetica (medico estetico)',
    tema: new RegExp(FUORI_REGOLE.source, 'iu'),
    proprio: /\bmedic[oa]\s+estetic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmedicina\s+estetica\b|\bdermatolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bchirurg[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+plastic[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu,
    servizio: /\bmedicina\s+estetica\b|\bestetic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfiller\b|\bpeeling\b|\bfili\b|\bbotox\b|\bbiorivitalizz[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu,
  },
  {
    // Revisione 15: la riabilitazione è un'altra professione per chi non lavora
    // sul movimento. Vale solo per le professioni elencate, e solo quando chi
    // pubblica si sa: a un fisioterapista non deve mai uscire.
    id: 'movimento',
    solo: ['nutrizionista', 'psicologo', 'dentista', 'logopedista', 'medico_estetico', 'ostetrica', 'podologo'],
    niente: 'Niente esercizi, manipolazioni o protocolli di riabilitazione',
    campo: 'la riabilitazione (fisioterapista)',
    tema: /\bfisioterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfisiokinesi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bosteopat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bchiropratic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btecar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bonde\s+d['’]urto|\bterapia\s+manuale\b|\bmanipolazion[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu,
    proprio: /\bfisioterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfisiokinesi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bosteopat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bchiropra[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfisiatr[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bortoped[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmassoterap[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu,
    servizio: /\bfisioterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfisiokinesi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bosteopat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bchiropra[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfisiatr[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bortoped[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmassoterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\briabilitazion[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu,
  },
];

/** I servizi del Kit: la lista passata, oppure la riga «Servizi:» del testo del Kit. */
function serviziDelKit(kit: string, servizi?: unknown): string {
  if (Array.isArray(servizi)) return servizi.map((x) => String(x ?? '')).join('\n');
  if (typeof servizi === 'string') return servizi;
  return String(kit || '').split('\n').filter((r) => /^\s*servizi(?:\s+principali)?\s*:/iu.test(r)).map((r) => r.replace(/^\s*servizi(?:\s+principali)?\s*:\s*/iu, '')).join('\n');
}

// «Mal di schiena: cosa fare senza farmaci» parla del lavoro del
// fisioterapista, non dei farmaci: la parola dopo «senza» non conta per la
// pertinenza (segnalato dal ramo Reel il 02/12/2026).
function senzaNegati(tema: string): string {
  return String(tema || '').replace(new RegExp(String.raw`(^|[^a-zA-ZÀ-ÖØ-öø-ɏ])senza\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,1}(?:farmac|antidolorific|antinfiammator|pillol|cortison|miorilassant|diet[ae]|integrator|psicolog|${NOMI_FARMACI})[a-zA-ZÀ-ÖØ-öø-ɏ]*`, 'giu'), '$1');
}
const DIMAGRIRE_ALLENANDOSI = /\ballen[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bi\s+pesi\b|\bcardio\b|\bpalestra\b|\beserciz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bworkout\b|\bcors[ae]\b|\bcammin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bforza\b|\bhiit\b|\bcircuit[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu;
const PARLA_DI_CIBO = /\bdiet[ae]\b|\bmangi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\baliment[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcalori[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcib[oi]\b|\bpast[oi]\b|\bintegrator[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdigiun[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bnutrizion[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu;
const altraProfessione = (tema: string, kit: string, servizi?: unknown, chiDato?: Chi) => {
  const chi = diChi(chiDato);
  const t = senzaNegati(tema);
  const s = serviziDelKit(kit, servizi);
  const id = chi?.professione;
  return ALTRE_PROFESSIONI.find((x) => {
    if (x.solo && !(id && x.solo.includes(id))) return false;
    if (id && x.di && x.di.includes(id)) return false;
    // Revisione 15: per il personal trainer «dimagrire con i pesi» è
    // allenamento, non dieta; se il tema parla di cibo resta dell'altro.
    if (id === 'personal_trainer' && /aliment/iu.test(x.campo) && DIMAGRIRE_ALLENANDOSI.test(t) && !PARLA_DI_CIBO.test(t)) return false;
    return x.tema.test(t) && !x.proprio.test(String(kit || '')) && !(x.servizio && x.servizio.test(s));
  });
};

/** Il campo dell'altra professione che il tema tocca e che i servizi del Kit non hanno, o null (per i Trend). */
export function campoDiAltraProfessione(tema: string, kit: string, servizi?: unknown, chi?: Chi): string | null {
  return altraProfessione(String(tema || ''), kit, servizi, chi)?.campo || null;
}

export interface TemaDaConfermare {
  /** Revisione 16: «tema_medico» è il tema da medico chiesto da un centro. */
  motivo: 'fuori_mestiere' | 'altra_professione' | 'tema_medico';
  messaggio: string;
}

/**
 * Il controllo di pertinenza prima di generare (reel, post, caroselli,
 * storie): null se il tema va bene, altrimenti il messaggio per la conferma.
 * `kit` è il testo del Brand Kit con la professione (servizi, temi).
 * Revisione v5: «La dieta giusta per dimagrire dopo le feste» passava senza
 * conferma; i temi di un'altra professione sanitaria chiedono sempre conferma.
 */
export function temaDaConfermare(tema: string, kit: string, servizi?: unknown, chi?: Chi): TemaDaConfermare | null {
  const t = String(tema || '').trim();
  if (!t) return null;
  if (temaFuoriMestiere(t, kit, chi, servizi)) {
    return { motivo: 'fuori_mestiere', messaggio: `«${t}» non sembra legato al tuo lavoro: vuoi generarlo lo stesso?` };
  }
  const p = altraProfessione(t, kit, servizi, chi);
  if (p) {
    return {
      motivo: 'altra_professione',
      messaggio: `«${t}» tocca ${p.campo}, che è il lavoro di un'altra professione sanitaria. Vuoi generarlo lo stesso? Se sì, resto sul tuo campo e rimando al professionista giusto.`,
    };
  }
  // Revisione 16 (note v9): in un centro il tema di una specialità medica non
  // è «di un'altra professione» (lo specialista è dentro). Si scrive, ma prima
  // lo si dice: la stessa finestra in Post, Caroselli, Reel e Storie. Al
  // medico che pubblica per sé la finestra a ogni contenuto non serve: gli
  // restano la riga in testa e quella del semaforo.
  if (chi?.professione === 'poliambulatorio' && temaDaMedico('', chi, servizi, t).length) {
    return {
      motivo: 'tema_medico',
      messaggio: `«${t}» è un tema da medico: lo scrivo, ma prima di pubblicarlo fallo leggere al medico ${delLuogoDi(chi)}. Vuoi generarlo?`,
    };
  }
  return null;
}

// ── Professionisti e servizi dello studio (revisione v7) ──
//
// Note revisione v7, sullo studio con la nutrizione fra i servizi: le slide
// dicevano «Per la dieta serve il nutrizionista» e «Affidati a un
// nutrizionista», come se non fosse nello studio. E la copertina «L'errore di
// rilassare la schiena bloccata» in uno studio che offre massoterapia.

type FiguraDelloStudio = { id: string; servizio: RegExp; chi: string; fuori: RegExp; professione: string };
const PROFESSIONISTI_DELLO_STUDIO: FiguraDelloStudio[] = [
  {
    id: 'nutrizionista',
    servizio: ALTRE_PROFESSIONI[0].servizio as RegExp,
    chi: 'il nutrizionista',
    professione: 'nutrizionista',
    fuori: /\b(?:affidati|affidarti|affidarsi|rivolgiti|rivolgerti|rivolgersi|vai|andare|chiedi|consulta|consultare|senti)\s+(?:(?:a|ad|da|dal|dallo|al|allo|con|col)\s+)?(?:un[oa']?\s*|il\s+|lo\s+|la\s+|l')?(?:nutrizionist[a-zA-ZÀ-ÖØ-öø-ɏ]*|dietist[a-zA-ZÀ-ÖØ-öø-ɏ]*|dietolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|biolog[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+nutrizionist[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\b(?:serve|servirà|ci\s+vuole|è\s+compito\s+del)\s+(?:(?:il|lo|un[oa']?|del|della)\s+)?(?:nutrizionist[a-zA-ZÀ-ÖØ-öø-ɏ]*|dietist[a-zA-ZÀ-ÖØ-öø-ɏ]*|dietolog[a-zA-ZÀ-ÖØ-öø-ɏ]*)/iu,
  },
  {
    id: 'psicologo',
    servizio: ALTRE_PROFESSIONI[2].servizio as RegExp,
    chi: 'lo psicologo',
    professione: 'psicologo',
    fuori: /\b(?:affidati|rivolgiti|vai|chiedi|consulta|senti)\s+(?:(?:a|ad|da|dal|dallo|al|allo|con|col)\s+)?(?:un[oa']?\s*|il\s+|lo\s+|la\s+|l')?(?:psicolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|psicoterapeut[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\b(?:serve|ci\s+vuole)\s+(?:(?:il|lo|un[oa']?)\s+)?(?:psicolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|psicoterapeut[a-zA-ZÀ-ÖØ-öø-ɏ]*)/iu,
  },
];
// Revisione 15: le altre figure (specialisti.ts). In un centro con il
// cardiologo «Vai dal cardiologo» lo fa sembrare di fuori quanto «Affidati a
// un nutrizionista». Valgono solo quando chi pubblica si sa (`chi`): senza,
// restano le due di sempre.
const VERBI_FUORI = String.raw`(?:affidati|affidarti|affidarsi|rivolgiti|rivolgerti|rivolgersi|vai|andare|chiedi|consulta|consultare|senti)`;
const fuoriDi = (figura: string) => new RegExp(
  String.raw`\b${VERBI_FUORI}\s+(?:(?:a|ad|da|dal|dallo|dalla|al|allo|alla|con|col)\s+|(?:dall|all)['’]\s*)?(?:un[oa]?\s+|un['’]\s*|il\s+|lo\s+|la\s+|l['’]\s*)?(?:${figura})(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  + String.raw`|\b(?:serve|servirà|ci\s+vuole)\s+(?:(?:il|lo|la|un[oa]?)\s+|un['’]\s*|l['’]\s*)?(?:${figura})(?![a-zA-ZÀ-ÖØ-öø-ɏ])`
  + String.raw`|\bè\s+compito\s+(?:del\s+|dello\s+|della\s+|dell['’]\s*)(?:${figura})(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  'iu',
);
const ALTRE_FIGURE: FiguraDelloStudio[] = SPECIALISTI
  .filter((s) => s.id !== 'nutrizionista' && s.id !== 'psicologo')
  .map((s) => ({ id: s.id, servizio: s.servizio, chi: s.chi, professione: s.profilo, fuori: fuoriDi(s.figura) }));
// Fisioterapista, osteopata e chiropratico sono spesso la stessa persona
// («Fisioterapia, Osteopatia» fra i servizi di chi lavora da solo): fra loro
// non si dice «l'osteopata del nostro studio».
const DEL_MOVIMENTO = ['fisioterapista', 'osteopata', 'chiropratico'];

/** Le figure che lo studio o il centro ha dentro, tolta quella di chi pubblica. */
function figureDelloStudio(lista: string, chi: Chi): FiguraDelloStudio[] {
  const id = chi?.professione;
  const storiche = PROFESSIONISTI_DELLO_STUDIO.filter((p) => p.professione !== id && p.servizio.test(lista));
  // Per il fisioterapista restano le due figure di sempre.
  if (!id || !altroMestiere(chi)) return storiche;
  const dentro = new Set(specialistiDelKit(lista, id === 'poliambulatorio').map((s) => s.id));
  const altre = ALTRE_FIGURE.filter((p) => dentro.has(p.id) && p.professione !== id && !(DEL_MOVIMENTO.includes(id) && DEL_MOVIMENTO.includes(p.professione)));
  return [...storiche, ...altre];
}
const eDonna = (chi: string) => /^la\s/iu.test(chi) || /^l['’]\s*ostetric/iu.test(chi);
/** «il cardiologo» -> «un cardiologo»; «lo psicologo» -> «uno psicologo»; «l'ostetrica» -> «un'ostetrica». */
function unaFigura(chi: string): string {
  if (eDonna(chi)) return `un'${chi.replace(/^(?:la\s+|l['’]\s*)/iu, '')}`;
  if (/^lo\s/iu.test(chi)) return `uno ${chi.replace(/^lo\s+/iu, '')}`;
  return `un ${chi.replace(/^(?:il\s+|l['’]\s*)/iu, '')}`;
}

// Detto «dello studio / nostro / in studio / da noi / qui» è già dentro.
const DENTRO_LO_STUDIO = /\b(?:dello|del\s+nostro|nel\s+nostro|nostr[oaie]|in\s+studio|da\s+noi|qui\s+(?:in\s+studio|da\s+noi)|del\s+centro|nel\s+centro|dell'équipe|della\s+nostra\s+équipe|in\s+équipe|in\s+team|del\s+team)\b/iu;

/**
 * Il testo manda da un professionista «di fuori» quando lo studio lo ha:
 * voce della riga Fatti. Solo se il servizio è fra i servizi del Kit.
 */
export function professionistaDiFuori(testo: string, kit: string, servizi?: unknown, chiDato?: Chi): Voce[] {
  const chi = diChi(chiDato);
  const lista = serviziDelKit(kit, servizi);
  if (!lista.trim()) return [];
  const voci: Voce[] = [];
  // Senza `chi` valgono le due figure di sempre, anche per chi è lui stesso
  // quel professionista: chi chiama lo sa e non chiede (generate-content).
  const figure = chi?.professione ? figureDelloStudio(lista, chi) : PROFESSIONISTI_DELLO_STUDIO.filter((p) => p.servizio.test(lista));
  // Con tante figure una frase si segna una volta sola; con le due di sempre
  // (e per il fisioterapista) resta com'era.
  const unaVolta = !!chi?.professione;
  for (const p of figure) {
    for (const f of frasiDi(String(testo || ''))) {
      if (!p.fuori.test(f) || DENTRO_LO_STUDIO.test(f)) continue;
      if (unaVolta && voci.some((v) => v.frase === f)) continue;
      voci.push({
        tipo: 'fatto',
        frase: f,
        perche: `Nel Brand Kit ${p.chi} è fra i servizi ${delTuoLuogo(chi)}: la frase ${eDonna(p.chi) ? 'la fa sembrare una' : 'lo fa sembrare un'} professionista di fuori.`,
        proposta: `Di' «${p.chi} ${delNostroLuogo(chi)}» (o «${delLuogoDi(chi)}») e porta la persona da voi.`,
      });
    }
  }
  return voci;
}

/** Le figure che il semaforo considera «dentro» per questo Kit (per chi riscrive le frasi). */
export function figureDentro(kit: string, servizi?: unknown, chiDato?: Chi): { id: string; chi: string }[] {
  const chi = diChi(chiDato);
  const lista = serviziDelKit(kit, servizi);
  if (!lista.trim()) return [];
  return figureDelloStudio(lista, chi).map((p) => ({ id: p.id, chi: p.chi }));
}

/**
 * Regola per i prompt: il tema tocca un campo che lo studio ha fra i servizi
 * (il nutrizionista è dentro). Con `professione` (id del brand) la riga salta
 * quando chi scrive è lui stesso quel professionista: il nutrizionista non
 * rimanda a sé stesso (dal ramo dei contenuti, revisione v7).
 */
export function regolaCampoDelloStudio(tema: string, kit: string, servizi?: unknown, professione?: string | ChiPubblica | null): string {
  const lista = serviziDelKit(kit, servizi);
  void tema;
  // Solo l'id (com'era prima della revisione 15): le due figure di sempre.
  // Con `chi` intero: tutte le figure che il Kit ha fra i servizi.
  // Per il fisioterapista resta la regola di sempre (conta solo l'id).
  const chi: Chi = typeof professione === 'string' ? null : diChi(professione);
  const id = typeof professione === 'string' ? professione : professione?.professione;
  // Per un centro lo dice la regola del centro (specialisti.ts, regolaDelCentro).
  if (id === 'poliambulatorio') return '';
  const figure = chi?.professione ? figureDelloStudio(lista, chi) : PROFESSIONISTI_DELLO_STUDIO.filter((p) => p.professione !== id && p.servizio.test(lista));
  if (figure.length === 0) return '';
  const l = luogoDi(chi);
  const alLuogo = l === 'palestra' ? 'alla palestra' : l === 'centro' ? 'al centro' : 'allo studio';
  const titolo = l === 'studio' ? '=== PROFESSIONISTI DELLO STUDIO ===' : `=== PROFESSIONISTI ${delLuogoDi(chi).toLocaleUpperCase('it')} ===`;
  const maiuscola = (s: string) => s.charAt(0).toLocaleUpperCase('it') + s.slice(1);
  // Con tante figure una riga sola: quattro righe uguali non le legge nessuno.
  if (figure.length > 3) {
    return `${titolo}\n- ${maiuscola(nelLuogoDi(chi))} lavorano anche (dai servizi del Brand Kit): ${figure.map((p) => p.chi).join(', ')}. Quando ne parli di' «${figure[0].chi} ${delNostroLuogo(chi)}» o «${delLuogoDi(chi)}», mai «affidati a ${unaFigura(figure[0].chi)}» o «serve ${figure[0].chi}» come se fossero fuori. L'invito porta ${alLuogo}.`;
  }
  const righe = figure.map((p) => `- ${maiuscola(p.chi)} è ${nelLuogoDi(chi)} (è fra i servizi del Brand Kit): quando ne parli di' «${p.chi} ${delNostroLuogo(chi)}» o «${delLuogoDi(chi)}», mai «affidati a ${unaFigura(p.chi)}» o «serve ${p.chi}» come se fosse fuori. L'invito porta ${alLuogo}.`);
  return `${titolo}\n${righe.join('\n')}`;
}

// Servizi dello studio: le parole con cui un testo li nomina. «Massoterapia»
// si dice anche «massaggi» o «rilassare la schiena / i muscoli».
const SINONIMI_SERVIZI: [RegExp, string][] = [
  [/massoterap|massagg|massaggio|linfodren/iu, String.raw`massagg[a-zA-ZÀ-ÖØ-öø-ɏ]*|massoterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|linfodrenagg[a-zA-ZÀ-ÖØ-öø-ɏ]*|rilass[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:la\s+schiena|il\s+collo|i\s+muscol[a-zA-ZÀ-ÖØ-öø-ɏ]*|il\s+muscol[a-zA-ZÀ-ÖØ-öø-ɏ]*|la\s+muscolatura|le\s+contrattur[a-zA-ZÀ-ÖØ-öø-ɏ]*)`],
  [/tecar/iu, String.raw`tecar[a-zA-ZÀ-ÖØ-öø-ɏ]*`],
  [/laser/iu, String.raw`laser[a-zA-ZÀ-ÖØ-öø-ɏ]*`],
  [/onde\s+d['’]urto/iu, String.raw`onde\s+d['’]urto`],
  [/taping|bendagg/iu, String.raw`taping|bendagg[a-zA-ZÀ-ÖØ-öø-ɏ]*|cerott[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:elastic|colorat)[a-zA-ZÀ-ÖØ-öø-ɏ]*`],
  [/agopunt/iu, String.raw`agopunt[a-zA-ZÀ-ÖØ-öø-ɏ]*|aghi\b`],
  [/manipolaz|terapia\s+manuale|mobilizzaz/iu, String.raw`manipolazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|terapia\s+manuale|mobilizzazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|scrocchi[a-zA-ZÀ-ÖØ-öø-ɏ]*`],
  [/stretching|allungament/iu, String.raw`stretching|allungament[a-zA-ZÀ-ÖØ-öø-ɏ]*`],
  [/pilates/iu, String.raw`pilates`],
  [/ginnastica\s+posturale|rieducazione\s+posturale/iu, String.raw`ginnastica\s+posturale|rieducazione\s+posturale`],
  [/elettrostimol|tens\b/iu, String.raw`elettrostimolazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btens\b`],
  [/ultrasuon/iu, String.raw`ultrasuon[a-zA-ZÀ-ÖØ-öø-ɏ]*`],
];
// Il giudizio che mette il servizio in cattiva luce, nella stessa frase o in
// quella dopo che comincia con «Ma / Però».
const GIUDIZIO_NEGATIVO = /\berror[ei]\b|\bsbagliat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\binutil[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bnon\s+(?:serve|servono|basta|bastano|funziona|funzionano|risolve|risolvono|aiuta|aiutano)\b|\bperdita\s+di\s+tempo\b|\bspreco\b|\bpalliativ[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsolo\s+un\s+(?:sollievo|tampone|cerotto)\b|\b(?:copre|coprono|nasconde|nascondono)\s+(?:solo\s+)?(?:il|i|la)\b|\b(?:il\s+)?(?:dolore|male|blocco|fastidio)\s+(?:torna|ritorna|si\s+ripresenta)\b|\bdopo\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,2}(?:giorn|settiman|or[ae])[a-zA-ZÀ-ÖØ-öø-ɏ]*[^.!?\n]{0,30}?\btorn[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu;

/**
 * Il testo mette in cattiva luce un servizio che lo studio offre (revisione
 * v7: «L'errore di rilassare la schiena bloccata», «Fai i massaggi e stai
 * meglio. Ma dopo due giorni il dolore torna» in uno studio con la
 * massoterapia). Voce della riga Fatti.
 */
export function serviziInCattivaLuce(testo: string, kit: string, servizi?: unknown, chiDato?: Chi): Voce[] {
  const chi = diChi(chiDato);
  const lista = serviziDelKit(kit, servizi);
  if (!lista.trim()) return [];
  const frasi = frasiDi(String(testo || ''));
  const voci: Voce[] = [];
  for (const [servizio, parole] of SINONIMI_SERVIZI) {
    const nome = lista.split(/[\n,;]+/u).map((x) => x.trim()).find((x) => servizio.test(x));
    if (!nome) continue;
    const re = new RegExp(`\\b(?:${parole})`, 'iu');
    frasi.forEach((f, i) => {
      if (!re.test(f)) return;
      const dopo = frasi[i + 1] || '';
      const giudizio = GIUDIZIO_NEGATIVO.test(f) || (/^(?:ma|però|eppure|invece)\b/iu.test(dopo) && GIUDIZIO_NEGATIVO.test(dopo));
      if (!giudizio || voci.some((v) => v.frase === f)) return;
      voci.push({
        tipo: 'fatto',
        frase: f,
        perche: `Mette in cattiva luce un servizio che ${ilTuoLuogo(chi)} offre («${nome}», nel Brand Kit).`,
        proposta: `Spiega quando ${nome.toLocaleLowerCase('it')} aiuta e cosa ci si aggiunge (per esempio ${chi?.aggiunta || 'il lavoro attivo'}), senza chiamarla errore o inutile.`,
      });
    });
  }
  return voci;
}

/** Regola per i prompt quando il terapista ha confermato un tema di un'altra professione. */
export function regolaAltraProfessione(tema: string, kit: string, servizi?: unknown, chiDato?: Chi): string {
  const chi = diChi(chiDato);
  const t = String(tema || '');
  const p = altraProfessione(t, kit, servizi, chi);
  if (!p) return '';
  if (!chi?.professione) {
    return `=== TEMA DI UN'ALTRA PROFESSIONE (${p.campo}) ===
- Resta sul tuo campo: parla solo di quello che il tuo lavoro può fare (movimento, postura, carichi, abitudini).
- Niente diete, menu, calorie, dosaggi, farmaci o terapie psicologiche; niente invito a venire in studio per quel tema, e la parola da commentare non nomina quel campo.
- Di' chiaramente che per quella parte serve il professionista giusto. Nel Brand Kit lo studio non ce l'ha: mai «il nostro nutrizionista», «del nostro studio» o «da noi» per quel professionista.`;
  }
  // Revisione 15: il campo proprio e i divieti sono di chi pubblica (a un
  // nutrizionista che parlava di farmaci si diceva «resta su movimento e
  // postura» e «niente diete»).
  return `=== TEMA DI UN'ALTRA PROFESSIONE (${p.campo}) ===
- Resta sul tuo campo: parla solo di quello che il tuo lavoro può fare (${chi.campo || 'quello che fai ogni giorno con le persone che segui'}).
- ${p.niente}; niente invito a venire ${inLuogo(chi)} per quel tema, e la parola da commentare non nomina quel campo.
- Di' chiaramente che per quella parte serve il professionista giusto. Nel Brand Kit ${ilLuogoDi(chi)} non ce l'ha: mai «il nostro…», «${delNostroLuogo(chi)}» o «da noi» per quel professionista.`;
}

// ── Foto: tema, misura, volto, ripetizione ──

export interface FotoPerSemaforo {
  id?: string | null;
  tags?: unknown;
  larghezza?: number | null;
  altezza?: number | null;
  /** Vero se il ritaglio taglia il volto (calcolato da chi impagina). */
  voltoTagliato?: boolean;
}

/**
 * Le voci della riga Foto: foto fuori tema (nessun tag in comune col tema),
 * sgranata (lato corto sotto i 1080 px), volto tagliato, già usata in
 * copertina negli ultimi due contenuti (v5: la stessa foto su 3 caroselli su 3).
 */
export function vociFoto(foto: FotoPerSemaforo | null | undefined, opz: { tema?: string; ultimeFotoCover?: Array<string | null | undefined>; copertina?: boolean } = {}): Voce[] {
  if (!foto) return [];
  const voci: Voce[] = [];
  const tags = (Array.isArray(foto.tags) ? foto.tags : []).map((x) => String(x ?? '').trim()).filter(Boolean);
  const tema = String(opz.tema || '');
  if (tags.length && tema) {
    const T = new Set(compattaParole(tema).map((w) => radiceParola(w)));
    const inTema = tags.some((tag) => compattaParole(tag).some((w) => T.has(radiceParola(w))));
    if (!inTema) voci.push({ tipo: 'foto', frase: '', perche: `La foto (${tags.slice(0, 3).join(', ')}) non c'entra col tema «${tema.slice(0, 60)}».`, proposta: 'Scegli una foto in tema o usa la copertina senza foto.' });
  }
  const lato = Math.min(Number(foto.larghezza) || 0, Number(foto.altezza) || 0);
  if (lato > 0 && lato < 1080) voci.push({ tipo: 'foto', frase: '', perche: `La foto è piccola (${foto.larghezza}×${foto.altezza} px): sulle slide esce sgranata.`, proposta: 'Carica una foto con il lato corto di almeno 1080 px.' });
  if (foto.voltoTagliato) voci.push({ tipo: 'foto', frase: '', perche: 'Il ritaglio taglia il volto.', proposta: 'Sposta il punto focale sulla foto in Galleria.' });
  if (opz.copertina && foto.id && (opz.ultimeFotoCover || []).slice(0, 2).includes(foto.id)) {
    voci.push({ tipo: 'foto', frase: '', perche: 'Questa foto è già in copertina negli ultimi due contenuti.', proposta: 'Usa un\'altra foto o la copertina senza foto.' });
  }
  return voci;
}

/**
 * Le voci gialle come frasi pronte, per i riquadri «Da rivedere» che già esistono.
 * `salta`: le righe da lasciare fuori. Chi usa l'elenco per far riscrivere il
 * testo al modello salta «tema_medico» (revisione 16): quella riga resta
 * gialla con qualunque parola, e una riscrittura non la toglie.
 */
export function avvisiSemaforo(testo: string, opz: OpzioniSemaforo, salta: RigaSemaforo['id'][] = []): string[] {
  const out: string[] = [];
  // Stesso motivo su una frase che contiene l'altra, una volta sola: «Commenta
  // PACCHETTO» nella slide e «Commenta PACCHETTO e ti rispondo sul tuo caso»
  // nella caption davano due avvisi uguali (prova dal vivo del 01/12/2026).
  const viste = new Map<string, string[]>();
  const piana = (s: string) => s.toLocaleLowerCase('it').replace(/[^a-zA-ZÀ-ÖØ-öø-ɏ\p{N}]+/gu, ' ').trim();
  for (const r of semaforo(testo, opz)) {
    if (salta.includes(r.id)) continue;
    for (const v of r.voci) {
      const k = `${r.nome}|${v.perche}`;
      const f = piana(v.frase || '');
      const prima = viste.get(k) || [];
      if (prima.some((p) => p.includes(f) || f.includes(p))) continue;
      viste.set(k, [...prima, f]);
      out.push(`${r.nome}: ${v.perche}${v.frase && !v.perche.includes(v.frase) ? ` «${v.frase}»` : ''}${v.proposta ? ` → ${v.proposta}` : ''}`);
    }
  }
  return [...new Set(out)];
}

// ── Pertinenza: il tema c'entra con la professione e i servizi? ──
//
// Revisione v6: l'elenco fisso di parole fuori mestiere lasciava passare «Come
// allenare il tuo cane a stare seduto», «Le migliori serie Netflix», «Come
// scegliere un mutuo», «Regali di Natale per lui», e diceva fuori mestiere
// «Mal di schiena dopo un viaggio in auto» perché c'erano «viaggio» e «auto».
// Ora: corpo, sintomi, dolore, movimento, postura, sport, sonno, lavoro e
// abitudini sono SEMPRE nel mestiere di un sanitario; un tema senza nessuna di
// queste parole è fuori solo se tocca un campo lontano (animali, finanza,
// intrattenimento, cucina, moda, tecnologia, politica, regali) e non ha parole
// del Kit. Nel dubbio non si blocca.

const NEL_MESTIERE = new RegExp([
  // corpo
  String.raw`\b(?:test[ae]|coll[oi]|cervical[a-zA-ZÀ-ÖØ-öø-ɏ]*|schien[a-zA-ZÀ-ÖØ-öø-ɏ]*|lomba[a-zA-ZÀ-ÖØ-öø-ɏ]*|spall[a-zA-ZÀ-ÖØ-öø-ɏ]*|gomit[a-zA-ZÀ-ÖØ-öø-ɏ]*|pols[oi]|dit[ao]|anc[ae]|bacin[a-zA-ZÀ-ÖØ-öø-ɏ]*|ginocch[a-zA-ZÀ-ÖØ-öø-ɏ]*|cavigli[a-zA-ZÀ-ÖØ-öø-ɏ]*|pied[ei]|gamb[ae]|bracci[oa]|muscol[a-zA-ZÀ-ÖØ-öø-ɏ]*|articola[a-zA-ZÀ-ÖØ-öø-ɏ]*|oss[oa]|vertebr[a-zA-ZÀ-ÖØ-öø-ɏ]*|colonna|tendin[a-zA-ZÀ-ÖØ-öø-ɏ]*|legament[a-zA-ZÀ-ÖØ-öø-ɏ]*|mandibol[a-zA-ZÀ-ÖØ-öø-ɏ]*|mascell[a-zA-ZÀ-ÖØ-öø-ɏ]*|pelvic[a-zA-ZÀ-ÖØ-öø-ɏ]*|perineo|addom[a-zA-ZÀ-ÖØ-öø-ɏ]*|pancia|petto|torace|nerv[oi]|sciatic[a-zA-ZÀ-ÖØ-öø-ɏ]*|erni[a-zA-ZÀ-ÖØ-öø-ɏ]*|menisc[a-zA-ZÀ-ÖØ-öø-ɏ]*|crociat[a-zA-ZÀ-ÖØ-öø-ɏ]*|scapol[a-zA-ZÀ-ÖØ-öø-ɏ]*|trapezi[a-zA-ZÀ-ÖØ-öø-ɏ]*|glute[a-zA-ZÀ-ÖØ-öø-ɏ]*|diaframm[a-zA-ZÀ-ÖØ-öø-ɏ]*|corpo|fisic[oaie])(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  // sintomi e dolore
  String.raw`\b(?:dolor[a-zA-ZÀ-ÖØ-öø-ɏ]*|mal\s+di|male\s+a|fastidi[a-zA-ZÀ-ÖØ-öø-ɏ]*|rigidit[a-zA-ZÀ-ÖØ-öø-ɏ]*|contrattur[a-zA-ZÀ-ÖØ-öø-ɏ]*|infiamm[a-zA-ZÀ-ÖØ-öø-ɏ]*|tendinit[a-zA-ZÀ-ÖØ-öø-ɏ]*|borsit[a-zA-ZÀ-ÖØ-öø-ɏ]*|fascit[a-zA-ZÀ-ÖØ-öø-ɏ]*|artros[a-zA-ZÀ-ÖØ-öø-ɏ]*|artrit[a-zA-ZÀ-ÖØ-öø-ɏ]*|lombalg[a-zA-ZÀ-ÖØ-öø-ɏ]*|cervicalg[a-zA-ZÀ-ÖØ-öø-ɏ]*|vertigin[a-zA-ZÀ-ÖØ-öø-ɏ]*|capogir[a-zA-ZÀ-ÖØ-öø-ɏ]*|formicol[a-zA-ZÀ-ÖØ-öø-ɏ]*|intorpid[a-zA-ZÀ-ÖØ-öø-ɏ]*|crampi?|cefale[a-zA-ZÀ-ÖØ-öø-ɏ]*|emicrani[a-zA-ZÀ-ÖØ-öø-ɏ]*|stanchezz[a-zA-ZÀ-ÖØ-öø-ɏ]*|affaticament[a-zA-ZÀ-ÖØ-öø-ɏ]*|infortun[a-zA-ZÀ-ÖØ-öø-ɏ]*|distorsion[a-zA-ZÀ-ÖØ-öø-ɏ]*|frattur[a-zA-ZÀ-ÖØ-öø-ɏ]*|traum[a-zA-ZÀ-ÖØ-öø-ɏ]*|lesion[a-zA-ZÀ-ÖØ-öø-ɏ]*|stirament[a-zA-ZÀ-ÖØ-öø-ɏ]*|sintom[a-zA-ZÀ-ÖØ-öø-ɏ]*|acufen[a-zA-ZÀ-ÖØ-öø-ɏ]*|incontinenz[a-zA-ZÀ-ÖØ-öø-ɏ]*|osteopor[a-zA-ZÀ-ÖØ-öø-ɏ]*|scoliosi|cifosi|lordosi)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  // salute, cura, postura
  String.raw`\b(?:salute|benessere|fisioterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|osteopat[a-zA-ZÀ-ÖØ-öø-ɏ]*|riabilit[a-zA-ZÀ-ÖØ-öø-ɏ]*|prevenzion[a-zA-ZÀ-ÖØ-öø-ɏ]*|postur[a-zA-ZÀ-ÖØ-öø-ɏ]*|ergonom[a-zA-ZÀ-ÖØ-öø-ɏ]*|gravidanz[a-zA-ZÀ-ÖØ-öø-ɏ]*|parto|post-?parto|menopaus[a-zA-ZÀ-ÖØ-öø-ɏ]*|terapi[a-zA-ZÀ-ÖØ-öø-ɏ]*|visit[ae]|sedut[ae]|trattament[a-zA-ZÀ-ÖØ-öø-ɏ]*|medic[a-zA-ZÀ-ÖØ-öø-ɏ]*|sanitari[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  // movimento e sport
  String.raw`\b(?:moviment[a-zA-ZÀ-ÖØ-öø-ɏ]*|muover[a-zA-ZÀ-ÖØ-öø-ɏ]*|muovers[a-zA-ZÀ-ÖØ-öø-ɏ]*|muovi|esercizi[a-zA-ZÀ-ÖØ-öø-ɏ]*|stretching|ginnastic[a-zA-ZÀ-ÖØ-öø-ɏ]*|allenament[a-zA-ZÀ-ÖØ-öø-ɏ]*|sport[a-zA-ZÀ-ÖØ-öø-ɏ]*|palestr[a-zA-ZÀ-ÖØ-öø-ɏ]*|corsa|running|maratona|camminat[a-zA-ZÀ-ÖØ-öø-ɏ]*|camminare|nuot[a-zA-ZÀ-ÖØ-öø-ɏ]*|bici|ciclism[a-zA-ZÀ-ÖØ-öø-ɏ]*|yoga|pilates|padel|tennis|calcio|pallavolo|basket|sci|sedentari[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\battivit[àa]\s+fisic[a-zA-ZÀ-ÖØ-öø-ɏ]*`,
  // sonno, lavoro, abitudini
  String.raw`\b(?:sonn[a-zA-ZÀ-ÖØ-öø-ɏ]*|dorm[a-zA-ZÀ-ÖØ-öø-ɏ]*|insonni[a-zA-ZÀ-ÖØ-öø-ɏ]*|cuscin[a-zA-ZÀ-ÖØ-öø-ɏ]*|materass[a-zA-ZÀ-ÖØ-öø-ɏ]*|lavor[a-zA-ZÀ-ÖØ-öø-ɏ]*|ufficio|scrivania|smart\s*working|turni|abitudin[a-zA-ZÀ-ÖØ-öø-ɏ]*|routine)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
].join('|'), 'iu');

const CAMPI_LONTANI = new RegExp([
  // animali
  String.raw`\b(?:can[ei]|cagnolin[a-zA-ZÀ-ÖØ-öø-ɏ]*|cucciol[a-zA-ZÀ-ÖØ-öø-ɏ]*|gatt[oi]|gattin[a-zA-ZÀ-ÖØ-öø-ɏ]*|micio|mici|animali\s+domestic[a-zA-ZÀ-ÖØ-öø-ɏ]*|pappagall[a-zA-ZÀ-ÖØ-öø-ɏ]*|criceti?|conigli[oi]?|acquari[a-zA-ZÀ-ÖØ-öø-ɏ]*|veterinari[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  // finanza
  String.raw`\b(?:mutu[oi]|prestit[a-zA-ZÀ-ÖØ-öø-ɏ]*|finanz[a-zA-ZÀ-ÖØ-öø-ɏ]*|investi[a-zA-ZÀ-ÖØ-öø-ɏ]*|cripto[a-zA-ZÀ-ÖØ-öø-ɏ]*|bitcoin|trading|borsa\s+valori|in\s+borsa|conto\s+corrente|banc[ah]e?|bollett[a-zA-ZÀ-ÖØ-öø-ɏ]*|pensione|dichiarazione\s+dei\s+redditi)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  // intrattenimento
  String.raw`\b(?:netflix|serie\s+(?:tv|televisiv[a-zA-ZÀ-ÖØ-öø-ɏ]*)|prime\s+video|disney|film|cinema|attor[ei]|attric[a-zA-ZÀ-ÖØ-öø-ɏ]*|cantant[a-zA-ZÀ-ÖØ-öø-ɏ]*|concert[a-zA-ZÀ-ÖØ-öø-ɏ]*|canzon[a-zA-ZÀ-ÖØ-öø-ɏ]*|spotify|videogioc[a-zA-ZÀ-ÖØ-öø-ɏ]*|playstation|gossip|reality|sanremo|oroscop[a-zA-ZÀ-ÖØ-öø-ɏ]*|zodiac[a-zA-ZÀ-ÖØ-öø-ɏ]*|calciomercato|fantacalcio)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  // cucina
  String.raw`\b(?:ricett[a-zA-ZÀ-ÖØ-öø-ɏ]*(?!\s+(?:medic|del\s+medic|elettronic|bianc|ross))|carbonar[a-zA-ZÀ-ÖØ-öø-ɏ]*|pasta|cucin[ae]|cucinare|torta|torte|biscott[a-zA-ZÀ-ÖØ-öø-ɏ]*|pizza|lasagn[a-zA-ZÀ-ÖØ-öø-ɏ]*|cocktail|vin[oi]|aperitiv[a-zA-ZÀ-ÖØ-öø-ɏ]*|panetton[a-zA-ZÀ-ÖØ-öø-ɏ]*|pandor[a-zA-ZÀ-ÖØ-öø-ɏ]*|menu|men[ùu]|dolc[ei](?!\s+(?:moviment|esercizi)))(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  // moda
  String.raw`\b(?:moda|vestit[a-zA-ZÀ-ÖØ-öø-ɏ]*|abbigliament[a-zA-ZÀ-ÖØ-öø-ɏ]*|outfit|make-?up|trucco(?!\s+(?:per|che))|gioiell[a-zA-ZÀ-ÖØ-öø-ɏ]*|borsett[a-zA-ZÀ-ÖØ-öø-ɏ]*|capelli|acconciatur[a-zA-ZÀ-ÖØ-öø-ɏ]*|unghie|manicure|profum[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  // tecnologia
  String.raw`\b(?:smartphone|iphone|android|tablet|intelligenza\s+artificial[a-zA-ZÀ-ÖØ-öø-ɏ]*|chatgpt|software|console|televisor[a-zA-ZÀ-ÖØ-öø-ɏ]*|auto\s+elettric[a-zA-ZÀ-ÖØ-öø-ɏ]*|automobil[a-zA-ZÀ-ÖØ-öø-ɏ]*|(?:quale|che|miglior[ei])\s+(?:computer|pc|portatile|telefono|cellulare))(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  // politica
  String.raw`\b(?:politic[a-zA-ZÀ-ÖØ-öø-ɏ]*|elezion[a-zA-ZÀ-ÖØ-öø-ɏ]*|governo|parlament[a-zA-ZÀ-ÖØ-öø-ɏ]*|partit[oi]\s+politic[a-zA-ZÀ-ÖØ-öø-ɏ]*|sindac[oi]|referendum|ministr[a-zA-ZÀ-ÖØ-öø-ɏ]*)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
  // regali
  String.raw`\b(?:regal[oi]|regalare|idee?\s+regalo|cosa\s+regalare)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`,
].join('|'), 'iu');

// Revisione 15: i «campi lontani» che per una professione sono il mestiere.
const CIBO_E_CUCINA = String.raw`ricett[a-zA-ZÀ-ÖØ-öø-ɏ]*|pasta|cucin[a-zA-ZÀ-ÖØ-öø-ɏ]*|tort[ae]|biscott[a-zA-ZÀ-ÖØ-öø-ɏ]*|pizza|lasagn[a-zA-ZÀ-ÖØ-öø-ɏ]*|cocktail|vin[oi]|aperitiv[a-zA-ZÀ-ÖØ-öø-ɏ]*|panetton[a-zA-ZÀ-ÖØ-öø-ɏ]*|pandor[a-zA-ZÀ-ÖØ-öø-ɏ]*|menu|men[ùu]|dolc[ei]`;
const SCHERMI = String.raw`smartphone|iphone|android|tablet|televisor[a-zA-ZÀ-ÖØ-öø-ɏ]*|videogioc[a-zA-ZÀ-ÖØ-öø-ɏ]*|playstation|intelligenza\s+artificial[a-zA-ZÀ-ÖØ-öø-ɏ]*|chatgpt`;
const mestiere = (s: string) => new RegExp(String.raw`\b(?:${s})(?![a-zA-ZÀ-ÖØ-öø-ɏ])`, 'iu');
const NEL_MESTIERE_DI: Record<string, RegExp> = {
  nutrizionista: mestiere(CIBO_E_CUCINA),
  dentista: mestiere(String.raw`dolc[ei]|caramell[a-zA-ZÀ-ÖØ-öø-ɏ]*|zuccher[a-zA-ZÀ-ÖØ-öø-ɏ]*|vin[oi]|biscott[a-zA-ZÀ-ÖØ-öø-ɏ]*|tort[ae]|panetton[a-zA-ZÀ-ÖØ-öø-ɏ]*|pandor[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
  podologo: mestiere(String.raw`unghi[ae]|manicure|pedicure|scarp[ae]|calzatur[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
  medico_estetico: mestiere(String.raw`capelli|trucco|make-?up|unghie|profum[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
  medico: mestiere(String.raw`capelli|unghie|${CIBO_E_CUCINA}`),
  psicologo: mestiere(String.raw`${SCHERMI}|serie\s+(?:tv|televisiv[a-zA-ZÀ-ÖØ-öø-ɏ]*)|netflix|film|cinema|reality|gossip|regal[oi]|regalare|idee?\s+regalo`),
  logopedista: mestiere(String.raw`${SCHERMI}|canzon[a-zA-ZÀ-ÖØ-öø-ɏ]*|film`),
  ostetrica: mestiere(String.raw`regal[oi]|regalare|idee?\s+regalo|vestit[a-zA-ZÀ-ÖØ-öø-ɏ]*|abbigliament[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
  personal_trainer: mestiere(String.raw`pasta|pizza|dolc[ei]|menu|men[ùu]|ricett[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
};

// Radice per il confronto col Kit: senza le vocali finali anche le parole corte
// («cane» e «cani», «studio» e «studi» hanno la stessa radice).
function radiceTema(w: string): string {
  const r = radiceParola(w).replace(/[aeiou]+$/u, '');
  return r.length >= 3 ? r : radiceParola(w);
}
// Parole che stanno in ogni Kit e in ogni tema: non dicono che il tema è del mestiere.
const GENERICHE_TEMA = new Set(['come', 'cosa', 'cose', 'quando', 'perche', 'migliore', 'migliori', 'scegliere', 'casa', 'natale', 'dicembre', 'anno', 'anni', 'giorno', 'giorni', 'stare', 'fare', 'avere', 'essere', 'tutto', 'tutti', 'tutte', 'ogni', 'anche', 'sempre', 'seduto', 'sedute', 'visita', 'prima', 'dopo', 'senza', 'questo', 'quello', 'molto', 'modo', 'persone', 'loro', 'nostro', 'vostro', 'serie', 'nuovo', 'tempo', 'della', 'delle', 'nella', 'nelle', 'dalla', 'sulla', 'alla', 'alle', 'mio', 'tuo', 'suo', 'per', 'con'].map(radiceTema));
function radiciTema(s: string): string[] {
  return compattaParole(String(s || '')).map(radiceTema).filter((r) => r.length >= 3 && !GENERICHE_TEMA.has(r));
}

/**
 * Vero se il tema è fuori dal mestiere: nessuna parola del corpo, dei sintomi,
 * del movimento, del sonno, del lavoro o delle abitudini, nessuna parola del
 * Kit (per radice), e una parola di un campo lontano. Nel dubbio, false.
 */
export function temaFuoriMestiere(tema: string, kit: string, chiDato?: Chi, servizi?: unknown): boolean {
  const chi = diChi(chiDato);
  const t = String(tema || '');
  if (!t.trim() || NEL_MESTIERE.test(t) || !CAMPI_LONTANI.test(t)) return false;
  // Revisione 15: quello che è lontano per un fisioterapista è il mestiere di
  // un altro («Ricette veloci per la pausa pranzo» per un nutrizionista).
  const id = chi?.professione;
  if (id === 'altro') return false;
  if (id && NEL_MESTIERE_DI[id]?.test(t)) return false;
  if (id === 'poliambulatorio') {
    const suoi = new Set(['medico', ...specialistiDelKit(servizi ?? serviziDelKit(kit), true).map((s) => s.profilo as string)]);
    for (const x of suoi) if (NEL_MESTIERE_DI[x]?.test(t)) return false;
  }
  const K = new Set(radiciTema(kit));
  return !radiciTema(t).some((r) => K.has(r));
}
