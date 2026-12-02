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

export type TipoVoce = 'promessa' | 'promozione' | 'recensione' | 'consiglio' | 'cautela' | 'fatto' | 'data' | 'brand' | 'gia_detto' | 'foto' | 'formula' | 'farmaci';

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
  id: 'promesse' | 'fatti' | 'cautele' | 'foto' | 'gia_detto';
  nome: string;
  verde: boolean;
  voci: Voce[];
}

/** Frase di cautela per autotest, esercizi su sintomi importanti, farmaci e presidi. */
export const FRASE_CAUTELA = 'Se il sintomo è nuovo, forte o peggiora, fatti vedere prima da un medico.';
export const FRASE_CAUTELA_PRESIDI = "Se te l'ha indicato un medico, segui le sue indicazioni.";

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

const GIORNI = String.raw`(?:luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica|stasera|oggi|domani|fine mese|esaurimento)(?![\p{L}\p{N}])`;
const PRESTAZIONE = String.raw`(?:visit[ae]|sedut[ae]|consulenz[ae]|consult[oi]|valutazion[ei]|trattament[oi]|check-?up|controll[oi]|incontr[oi]|tecar|laser|onde d'urto|massagg[io]+)`;

const PROMOZIONI: [RegExp, string][] = [
  [/(?:€|\beur(?:o|i)\b)\s?\d+(?:[.,]\d+)?|\b\d+(?:[.,]\d+)?\s?(?:€|euro\b)/giu, 'un prezzo'],
  [/[-–]\s?\d{1,2}\s?%|\b\d{1,2}\s?%\s+(?:di\s+)?scont\p{L}*|\bscont(?:o|i|at\p{L}*)\b|\bribass\p{L}*|\bpromo(?:zion\p{L}+)?\b|\bblack\s?friday\b|\bcyber\s?monday\b|\bsaldi\b|\bofferta\s+(?:speciale|imperdibil\p{L}*|limitata|lancio|del mese)|\bofferta\b(?=[^.\n]{0,40}\b(?:visit|sedut|pacchett|scont|gratis|gratuit))/giu, 'uno sconto o un\'offerta'],
  [new RegExp(String.raw`\b${PRESTAZIONE}\s+(?:è\s+|sono\s+|in\s+)?(?:gratis|gratuit\p{L}*|omaggio|in regalo|offert[ae]\b)|\b(?:gratis|gratuit\p{L}*|in omaggio|in regalo|regaliamo|ti regalo|ti regaliamo)\b[^.\n]{0,25}\b${PRESTAZIONE}`, 'giu'), 'una prestazione gratis'],
  [new RegExp(String.raw`\bsolo\s+(?:fino\s+a|entro|per)\b[^.\n]{0,25}|\bfino\s+a\s+${GIORNI}|\bentro\s+${GIORNI}|\bultim[ie]\s+(?:posti|giorni|ore)\b|\bposti\s+limitati\b|\bscade\b|\bscadenza\b|\bimperdibil\p{L}*|\bnon\s+fartel[ao]\s+scappare\b|\bapprofittane\b|\bvalid[ao]\s+(?:solo\s+)?(?:fino|entro|per)\b`, 'giu'), 'una scadenza o un\'urgenza'],
  [/\bpacchett\p{L}*|\bciclo\s+(?:di\s+)?\d+\s+sedute\b|\b\d+\s+sedute\s+(?:a|al prezzo di)\b|\bcodice\s+(?:sconto|promo)\b/giu, 'un pacchetto di sedute'],
  // Revisione v5 (02/12/2026): «Regala benessere a Natale: il buono regalo per
  // una seduta», «Puoi donare una seduta nel mio studio», «scrivimi REGALO».
  [/\bbuon[oi]\s+regal\p{L}*|\bvoucher\b|\bgift\s?card\b|\bcard\s+regalo\b|\bcarta\s+regalo\b|\bidea\s+regalo\b|\bomaggi[oi]\b|\bin\s+regalo\b|\bregal(?:a|ate|are|arla|arlo|ale|agli|ali)\b|\bdon(?:are|a|ale|agli)\s+(?:una?\s+)?(?:sedut|visit|trattament|massagg|percors|fisioterapi)\p{L}*|\bpuoi\s+donare\b|\bscrivimi\s+REGALO\b/giu, 'un buono regalo o un omaggio'],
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

// ── Esiti nelle recensioni e nelle frasi dei pazienti ──

const ESITI = /\b(?:mi|ci)\s+(?:ha|hanno)\s+(?:completamente\s+|definitivamente\s+|subito\s+)?(?:guarit\p{L}*|risolt\p{L}*|sistemat\p{L}*|rimess\p{L}*\s+in\s+piedi|salvat\p{L}*|cambiat\p{L}*\s+la\s+vita)|\bha\s+risolto\s+(?:il|i|la|le|lo|gli|tutt\p{L}*)\b|\brinat[oaie]\b|\bcome\s+nuov[oaie]\b|\bnon\s+(?:ho|sento|avverto)\s+più\s+(?:nessun\s+)?(?:dolore|male|fastidi\p{L}*|sintom\p{L}*|vertigin\p{L}*)|\bnon\s+(?:prendo|uso|porto|indosso|assumo|ho\s+più\s+bisogno\s+di)\s+più\s+(?:nessun\s+|il\s+|la\s+|i\s+|gli\s+|le\s+)?(?:farmac|antidolorific|antinfiammator|pastigli|medicin|cortison|collar|bust|tutor|plantar)\p{L}*|\bnon\s+ho\s+più\s+bisogno\s+(?:di|del|della|dei|delle)\s+\p{L}+|\bsparit[oaie]\b|\bmiracol\p{L}*|\bin\s+(?:sol[ie]\s+|appena\s+)?(?:\d+|una?|due|tre|quattro|cinque)\s+sedut[ae]\b|\b(?:dopo|alla)\s+(?:la\s+)?prima\s+sedut[ae]\b|\b(?:sto|mi\s+sento|va|ora\s+sto|adesso\s+sto)\s+(?:molto\s+|decisamente\s+)?meglio\b/giu;

// Confronto con un altro professionista (v5: «molto meglio dell'ortopedico che
// mi aveva seguito prima»): come l'esito, pubblicato dallo studio diventa una
// pubblicità comparativa.
const ALTRI_PROFESSIONISTI = String.raw`(?:ortoped\p{L}*|medic[oi]|dottor\p{L}*|fisiatr\p{L}*|osteopat\p{L}*|chiropratic\p{L}*|fisioterapist\p{L}*|massaggiator\p{L}*|specialist\p{L}*|neurolog\p{L}*|otorin\p{L}*|altr[oiae]\s+(?:studi|centri|professionist\p{L}*|fisioterapist\p{L}*|terapist\p{L}*|medici|specialist\p{L}*))`;
const CONFRONTI = new RegExp(
  String.raw`\b(?:molto\s+|decisamente\s+|di\s+gran\s+lunga\s+)?(?:meglio|migliore|più\s+brav\p{L}*|più\s+competent\p{L}*|più\s+prepara\p{L}*)\s+(?:di\s+tutti\s+gli\s+)?(?:del|dello|della|dell'|dei|degli|delle|di|che\s+(?:dal|dall'|dalla|da))\s*${ALTRI_PROFESSIONISTI}|\bnessun\s+(?:altro|medico|ortopedico|specialista)\s+(?:era\s+riuscit\p{L}*|c'era\s+riuscit\p{L}*|mi\s+aveva\s+capit\p{L}*)|\bdopo\s+(?:anni|mesi)\s+(?:da|di|passati\s+da)\s+${ALTRI_PROFESSIONISTI}`,
  'giu',
);

/**
 * Recensioni o frasi di pazienti che raccontano un esito, un tempo o un numero
 * di sedute: in una grafica diventano una promessa anche se le ha scritte il
 * paziente. Si propone il taglio della frase. Anche il confronto con un altro
 * professionista («meglio dell'ortopedico») e i farmaci smessi («non prendo
 * più antidolorifici»): revisione v5.
 */
export function esitiInRecensione(testo: string): Voce[] {
  const t = String(testo || '');
  const voci: Voce[] = trova(t, ESITI).map(({ frase, parole }) => ({
    tipo: 'recensione' as const,
    frase,
    perche: `Racconta un esito o un tempo di cura («${parole}»): pubblicato da uno studio diventa una promessa.`,
    proposta: tagliaEsito(frase) || 'Tieni la parte sull\'esperienza in studio (accoglienza, spiegazioni, attenzione), togli l\'esito.',
    sostituzione: tagliaEsito(frase),
  }));
  const viste = new Set(voci.map((v) => v.frase));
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
  return new RegExp(ESITI.source, 'iu').test(pezzo) || new RegExp(CONFRONTI.source, 'iu').test(pezzo) || SEDUTE_CONTATE.test(pezzo);
}

/**
 * La frase senza la parte di esito o di confronto, se ne resta abbastanza.
 * Si toglie il pezzo intero fra due segni d'interpunzione (v5: dopo il taglio
 * restavano «Non prendo più antidolorifici.» e «molto meglio dell'ortopedico»).
 */
export function tagliaEsito(frase: string): string {
  const pezzi = String(frase || '').split(/[,;.!?]\s*|\s+ma\s+|\s+e\s+(?=non\s)/u);
  const resto = pezzi.filter((p) => p.trim() && !haEsito(p)).join(', ').replace(/\s+/g, ' ').replace(/[,;\s]+$/, '').replace(/^[,;\s]+/, '').trim();
  return resto.split(/\s+/).length >= 4 ? resto : '';
}

/** Una recensione intera senza esiti né confronti: ogni frase che li contiene sparisce tutta. */
export function recensioneSenzaEsiti(testo: string): string {
  return frasiDi(testo)
    .map((f) => (haEsito(f) ? tagliaEsito(f) : f))
    .filter((f) => f && !haEsito(f))
    .map((f) => (/[.!?]$/.test(f) ? f : `${f}.`))
    .join(' ')
    .trim();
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

const PRESIDI = String.raw`(?:collar\p{L}*|bust[oi]|tutor\p{L}*|plantar\p{L}*|cuscin\p{L}*|farmac\p{L}*|antidolorific\p{L}*|antinfiammator\p{L}*|pastigli\p{L}*|cortison\p{L}*|medicin\p{L}*|bendagg\p{L}*|stampell\p{L}*|integrator\p{L}*|terapi[ae]\s+prescritt\p{L}*|occhial\p{L}*|apparecch\p{L}*|bite)`;
const CONSIGLI = new RegExp(
  String.raw`\b(?:butta(?:lo|la|li|le)?|buttare|getta(?:lo|la)?|gettare|smetti(?:la)?\s+(?:di|con)|smettere\s+di|non\s+(?:prendere|usare|indossare|portare|mettere)\s+più|togli(?:ti|lo|la)?|toglierl\p{L}*|abbandona|sospendi|sospendere|basta\s+(?:con\s+)?(?:il|i|la|le|lo|gli|l')?|dimentica(?:ti)?|elimina)\b[^.\n]{0,35}\b${PRESIDI}`,
  'giu',
);
const TONI_ALLARMISTICI = /(?:^|[^\p{L}])è\s+un\s+disastro\b|\bti\s+sta\s+rovinando\b|\bti\s+stai\s+rovinando\b|\bstai\s+distruggendo\b|\bpericolosissim\p{L}*|\bgravissim\p{L}*\s+errore\b|\bil\s+peggior\s+nemico\b/giu;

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
  if (/\b(?:collar\p{L}*|bust[oi]|tutor\p{L}*|plantar\p{L}*)/iu.test(t) && /\bnon\s+(?:immobilizz\p{L}*|tenerl\p{L}*|usarl\p{L}*|portarl\p{L}*)|\ba\s+(?:lungo|oltranza)\b|\btroppo\s+a\s+lungo\b/iu.test(t) && !RIMANDO_MEDICO.test(t) && !/indicazioni|prescritt/iu.test(t)) {
    const frase = frasiDi(t).find((f) => /\b(?:collar\p{L}*|bust[oi]|tutor\p{L}*|plantar\p{L}*)/iu.test(f)) || '';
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
  for (const { frase, parole } of trova(t, TONI_ALLARMISTICI)) {
    voci.push({
      tipo: 'consiglio',
      frase,
      perche: `Tono allarmistico («${parole}»): spaventa invece di spiegare.`,
      proposta: 'Spiega cosa succede e cosa si può fare, senza drammatizzare.',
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

const FARMACI_PRESIDI = /\bfarmac\p{L}*|\bantidolorific\p{L}*|\bantinfiammator\p{L}*|\bpastigli\p{L}*|\bpillol\p{L}*|\bcortison\p{L}*|\bmiorilassant\p{L}*|\banalgesic\p{L}*|\bmedicin(?:a|e|ale|ali)\b|\binfiltrazion\p{L}*|\bcollar\p{L}*|\bbust[oi]\b|\btutor[ei]?\b|\bplantar\p{L}*|\bterapi[ae]\s+prescritt\p{L}*|\bprescri(?:zion|tt)\p{L}*/iu;
const RIMANDO_MEDICO = /\bindicazion\p{L}*\s+del\s+(?:tuo\s+)?medic|\bte\s+l'(?:ha|hanno)\s+(?:indicat|prescritt|consigliat)\p{L}*|\bsegui\s+(?:le\s+indicazioni|quello\s+che\s+ti\s+ha\s+detto)\b|\bparlane\s+(?:con|col)\s+(?:il\s+)?(?:tuo\s+)?medic|\bchiedi\s+(?:al|al\s+tuo)\s+medic|\bdecide\s+il\s+(?:tuo\s+)?medic/iu;
const CONFRONTO_FARMACO = /\b(?:farmac\p{L}*|pillol\p{L}*|antidolorific\p{L}*|antinfiammator\p{L}*|pastigli\p{L}*)\s+o\s+(?:\p{L}+\s+){0,2}(?:fisio\p{L}*|valutazion\p{L}*|trattament\p{L}*|terapia\s+manual\p{L}*|esercizi\p{L}*|movimento)|\b(?:fisio\p{L}*|valutazion\p{L}*|trattament\p{L}*|terapia\s+manual\p{L}*|esercizi\p{L}*|movimento)\s+o\s+(?:\p{L}+\s+){0,1}(?:farmac\p{L}*|pillol\p{L}*|antidolorific\p{L}*|antinfiammator\p{L}*)|\b(?:invece|anziché|al\s+posto)\s+(?:di|del|dei|della|delle)\s+(?:\p{L}+\s+){0,1}(?:farmac\p{L}*|pillol\p{L}*|antidolorific\p{L}*|antinfiammator\p{L}*|pastigli\p{L}*)|\b(?:pillol\p{L}*|farmac\p{L}*|antidolorific\p{L}*)\s+per\s+non\s+sentire|\b(?:lo|la|li|il\s+dolore)\s+nascond\p{L}*|\bnascond\p{L}*\s+il\s+(?:dolore|problema|sintomo)|\b(?:copr|mascher)\p{L}*\s+(?:solo\s+)?il\s+(?:dolore|problema|sintomo)/iu;

/**
 * Testi che parlano di farmaci o presidi: serve il rimando al medico e niente
 * confronto fra farmaco e fisioterapia. La frase fissa si aggiunge con un clic.
 */
export function farmaciSenzaMedico(testo: string): Voce[] {
  const t = String(testo || '');
  const voci: Voce[] = [];
  for (const f of frasiDi(t)) {
    const m = f.match(CONFRONTO_FARMACO);
    if (m) {
      voci.push({
        tipo: 'farmaci',
        frase: f,
        perche: `Mette a confronto farmaco e fisioterapia («${m[0]}»): chi legge può avere quella terapia prescritta dal medico.`,
        proposta: 'Spiega cosa fa la fisioterapia senza metterla contro i farmaci; le terapie le decide il medico.',
      });
    }
  }
  if (FARMACI_PRESIDI.test(t) && !RIMANDO_MEDICO.test(t)) {
    const frase = frasiDi(t).find((f) => FARMACI_PRESIDI.test(f)) || '';
    voci.push({
      tipo: 'farmaci',
      frase,
      perche: 'Parla di farmaci o presidi senza dire di seguire le indicazioni del medico.',
      proposta: `Aggiungi: «${FRASE_MEDICO_FARMACI}»`,
      sostituzione: frase ? `${frase}${/[.!?]$/.test(frase) ? '' : '.'} ${FRASE_MEDICO_FARMACI}` : undefined,
    });
  }
  return voci;
}

/** Frase fissa quando il tema tocca farmaci, presidi o prescrizioni (v5). */
export const FRASE_MEDICO_FARMACI = "Se te l'ha indicato il medico, continua a seguire le sue indicazioni.";

/** Aggiunge la frase sul medico in fondo se il testo parla di farmaci o presidi e non ce l'ha. */
export function conRimandoMedico(testo: string): string {
  const t = String(testo || '').trim();
  return FARMACI_PRESIDI.test(t) && !RIMANDO_MEDICO.test(t) ? `${t}${/[.!?]$/.test(t) ? '' : '.'} ${FRASE_MEDICO_FARMACI}` : t;
}

/** Vero se il testo (o il tema) tocca farmaci, presidi o prescrizioni. */
export function toccaFarmaci(testo: string): boolean {
  return FARMACI_PRESIDI.test(String(testo || ''));
}

// ── Esercizi, autotest e azioni per il paziente: sempre con la cautela ──
//
// Revisione v5: la frase di cautela c'era in quasi tutti gli script ma non nel
// reel col tono Tecnico, nel reel sull'anno nuovo e nel Mini Esercizio delle
// storie. Si aggancia alla presenza di un'azione per il paziente, qualunque
// sia il tono o il formato, non più solo ai sintomi importanti.

const SINTOMI_IMPORTANTI = /\bvertigin\p{L}*|\bcapogir\p{L}*|\bsbandament\p{L}*|\bformicol\p{L}*|\bintorpid\p{L}*|\birradi\p{L}*|\bscende\s+(?:nel|lungo\s+il|nella|lungo\s+la)\s+(?:braccio|gamba|mano|piede)|\bsciatic\p{L}*|\bperdita\s+di\s+forza\b|\bdolore\s+al\s+petto\b|\bmal\s+di\s+testa\s+(?:improvviso|fortissimo)|\bscoss\p{L}*\s+(?:nel|lungo)\b/iu;
const PROVA = /\bautotest\p{L}*|\bmini\s+esercizi\p{L}*|\bprova\s+(?:questo|questa|a|così|adesso|ora|subito)\b|\bfai\s+(?:questa\s+prova|questo\s+esercizio|così|\d+)|\b(?:gira|ruota|piega|inclina|abbassa|solleva|spingi|appoggia|allunga|stendi|stringi)\s+(?:piano\s+|lentamente\s+|delicatamente\s+)?(?:la|il|le|i|lo|gli|l'|tutto|tutta)\b|\bporta\s+l'orecchio|\b(?:mantieni|tieni)\s+(?:la\s+posizione|per|così)\b|\bripeti\b|\b(?:inspira|espira|respira\s+(?:profondamente|lentamente|col))\b|\bsiediti\b|\bsdraiati\b|\bmettiti\s+(?:in\s+piedi|seduto|sdraiat\p{L}*|supin\p{L}*)|\b\d+\s+(?:volte|ripetizioni|serie)\b|\bper\s+\d+\s+(?:secondi|respiri)\b/iu;
const CAUTELA_PRESENTE = /\bmedic[oi]\b|\bfatti\s+vedere|\bfatti\s+visitare|\bvisita\s+(?:medica|specialistica)|\bprima\s+(?:di\s+tutto\s+)?(?:senti|chiedi|parla)|\bse\s+il\s+(?:sintomo|dolore)\s+è\s+nuovo|\bpronto\s+soccorso\b|\bil\s+tuo\s+(?:medico|curante)\b/iu;

// «Ti gira la testa», «quando gira il collo», «non piega il ginocchio»: lo
// stesso verbo descrive un sintomo, non chiede un gesto (segnalato dal ramo
// Reel il 02/12/2026). Se prima del verbo c'è un pronome o «che/quando/chi/non»
// la frase racconta, non propone: si neutralizza prima del controllo.
const GESTO_DESCRITTO = /(^|[^\p{L}])(?:mi|ti|gli|le|ci|vi|si|che|quando|chi|non)\s+(?:si\s+)?(?:gira|ruota|piega|inclina|abbassa|solleva|spinge|appoggia|allunga|stende|stringe)(?![\p{L}])/giu;
function senzaGestiDescritti(testo: string): string {
  return String(testo || '').replace(GESTO_DESCRITTO, '$1…');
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

const ORGANI_E_DIAGNOSI = String.raw`(?:orecchi\p{L}*|labirint\p{L}*|otolit\p{L}*|pression\p{L}*|cuore|circolazion\p{L}*|cervell\p{L}*|vista|occhi|tiroid\p{L}*|erni\p{L}*|disc[oh]\p{L}*|artros\p{L}*|artrit\p{L}*|nerv[oi]|stomac\p{L}*|intestin\p{L}*|ormon\p{L}*|reflusso|sinusit\p{L}*|emicrani\p{L}*)`;
const ARTICOLO = String.raw`(?:l'|la\s+|il\s+|lo\s+|i\s+|le\s+|gli\s+|un\s+|una\s+|un'|colpa\s+(?:dell'|della\s+|del\s+|dello\s+|dei\s+|delle\s+|degli\s+))?`;
const CAUSE_ESCLUSE = new RegExp(
  String.raw`(?:^|[^\p{L}])non\s+(?:è|sono|dipende\s+(?:da|dal|dalla|dall'|dai|dalle|dagli))\s+${ARTICOLO}${ORGANI_E_DIAGNOSI}`
  + String.raw`|(?:^|[^\p{L}])${ARTICOLO}${ORGANI_E_DIAGNOSI}\s+non\s+c'entra(?:no)?`
  + String.raw`|(?:^|[^\p{L}])non\s+c'entra(?:no)?\s+(?:nulla|niente|per\s+niente)?\s*${ARTICOLO}${ORGANI_E_DIAGNOSI}`
  + String.raw`|(?:^|[^\p{L}])non\s+(?:serve|servono|ti\s+serve|c'è\s+bisogno\s+di)\s+(?:andare\s+)?(?:dal|da\s+un[o']?|il|un[o']?|l')?\s*(?:medic\p{L}*|otorin\p{L}*|neurolog\p{L}*|cardiolog\p{L}*|esam\p{L}*|risonanz\p{L}*|lastr\p{L}*)`,
  'giu',
);

/**
 * Frasi che escludono una causa medica di un sintomo: «non è l'orecchio»,
 * «l'orecchio non c'entra», «non serve il medico». «Non è solo l'orecchio»
 * passa: allarga le cause, non ne esclude.
 */
export function causeEscluse(testo: string): Voce[] {
  const t = String(testo || '');
  return trova(t, CAUSE_ESCLUSE).map(({ frase, parole }) => ({
    tipo: 'cautela' as const,
    frase,
    perche: `Esclude una causa medica («${parole.replace(/^[^\p{L}]+/u, '')}»): un sintomo può avere più cause e quelle mediche le esclude il medico, non un post.`,
    proposta: 'Di\' che il collo (o la zona che tratti) può essere una delle cause, da valutare in visita, e che le altre le esclude il medico.',
  }));
}

/** Aggiunge la frase di cautela in fondo se il testo ne ha bisogno e non ce l'ha. */
export function conCautela(testo: string): string {
  const t = String(testo || '').trim();
  return autotestSenzaCautela(t).length ? `${t}${/[.!?]$/.test(t) ? '' : '.'} ${FRASE_CAUTELA}` : t;
}

// ── Fatti: numeri, durate, prezzi, anni ──

const NUMERI_FATTO = /\b\d+(?:[.,]\d+)?\s*(?:minut\p{L}*|or[ae]\b|giorn\p{L}*|settiman\p{L}*|mes[ei]\b|ann[io]\b|€|euro\b|%|sedut[ae]\b|pazient[ie]\b|studi\b|sed[ei]\b)|\b(?:un'ora(?:\s+e\s+mezza)?|mezz'ora|un\s+quarto\s+d'ora)\b|\bdalle\s+\d{1,2}(?:[.:]\d{2})?\s+alle\s+\d{1,2}(?:[.:]\d{2})?/giu;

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

// Esperienza dello studio raccontata come fatto (v5: «Ogni settimana in studio
// vedo persone...»): è un numero sullo studio anche senza cifre.
const ESPERIENZA_INVENTATA = /\bogni\s+(?:giorno|settimana|mese|anno)\s+(?:in\s+studio\s+|nel\s+mio\s+studio\s+|in\s+ambulatorio\s+)?(?:vedo|visito|tratto|incontro|ricevo|seguo|arrivano|vengono)\b|\b(?:centinaia|migliaia|decine)\s+di\s+(?:pazienti|persone|casi)\b|\bin\s+(?:\d+|tanti|molti)\s+anni\s+di\s+(?:lavoro|esperienza|carriera)\b/giu;

// Parole che non dicono «di cosa» è un numero: il confronto del contesto le salta.
const PAROLE_DEBOLI = new Set(['minuti', 'minuto', 'ore', 'ora', 'giorni', 'giorno', 'settimane', 'settimana', 'mesi', 'mese', 'anni', 'anno', 'euro', 'circa', 'dura', 'durata', 'durano', 'costa', 'costo', 'costano', 'sono', 'della', 'delle', 'dello', 'degli', 'nella', 'nelle', 'sulla', 'questa', 'questo', 'quella', 'quello', 'ogni', 'prima', 'sedute', 'seduta']);
function paroleDiContesto(s: string): string[] {
  return String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it')
    .split(/[^\p{L}]+/u).filter((w) => w.length >= 4 && !PAROLE_DEBOLI.has(w)).map((w) => w.slice(0, 5));
}

/**
 * Numeri, durate, prezzi, orari e date che il generatore scrive ma che nel
 * Brand Kit (fonti: Kit + richiesta) non ci sono: «la prima visita dura
 * un'ora» quando il Kit non lo dice, «a partire da martedì 7 gennaio» quando
 * la riapertura non l'ha data nessuno. Anche un numero vero usato per un'altra
 * cosa (v5: il Kit dice «la prima visita dura 45 minuti», il post scrive «il
 * tuo appuntamento durerà circa 45 minuti»). Non blocca: chiede «è vero?».
 */
export function fattiNonNelKit(testo: string, fonti: string): Voce[] {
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
  [/\bcost[oa]\b|\bquanto\s+cost|\bprezz\p{L}*|\btariff\p{L}*|\bpagare\b/iu, /\b\d+\s*(?:€|euro)|\bcost[oa]\b|\bprezz\p{L}*|\btariff\p{L}*|\bgratuit\p{L}*/iu, 'costo'],
  [/\bparcheg\p{L}*/iu, /\bparcheg\p{L}*/iu, 'parcheggio'],
  [/\borari?\b|\bquando\s+(?:siete|sei|è)\s+apert|\bapert[oi]\s+(?:il|la|di)\b/iu, /\borari?\b|\bdalle\s+\d|\bapert[oi]\b/iu, 'orari'],
  [/\bquanto\s+dura\b|\bdurata\b/iu, /\bdur(?:a|ata|ano)\b|\b\d+\s*minut/iu, 'durata'],
  [/\bdove\s+(?:si\s+trova|siete|sei|è\s+lo\s+studio)|\bindirizz\p{L}*|\bcome\s+(?:si\s+)?arriv/iu, /\bvia\b|\bpiazza\b|\bcorso\b|\bindirizz\p{L}*/iu, 'indirizzo'],
  [/\bcome\s+(?:si\s+)?prenot\p{L}*|\bprenotazion\p{L}*/iu, /\bprenot\p{L}*|\bwhatsapp\b|\btelefon\p{L}*|\bchiam\p{L}*/iu, 'come si prenota'],
];

/** I dati che la richiesta chiede e che i Fatti dello studio non hanno. */
export function datiChiestiNonNelKit(richiesta: string, fattiStudio: unknown): string[] {
  const r = String(richiesta || '');
  const f = String(fattiStudio ?? '');
  return DATI_CHIESTI.filter(([chiesto, presente]) => chiesto.test(r) && !presente.test(f)).map(([, , nome]) => nome);
}

/** La riga da mostrare sotto il contenuto quando un dato chiesto manca (v5). */
export function avvisoDatiMancanti(mancanti: string[]): string {
  if (mancanti.length === 0) return '';
  const elenco = mancanti.length === 1 ? mancanti[0] : `${mancanti.slice(0, -1).join(', ')} e ${mancanti[mancanti.length - 1]}`;
  return `Non ho parlato di ${elenco} perché ${mancanti.length === 1 ? 'non è' : 'non sono'} nei Fatti dello studio: ${mancanti.length === 1 ? 'aggiungilo' : 'aggiungili'} nel Brand Kit.`;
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
    if (a < anno && /\b(?:studio|ricerca|articolo|pubblicat\p{L}*|nel|dal|fondat\p{L}*|apert\p{L}*|dal)\b[^.\n]{0,15}$/iu.test(frase.slice(0, frase.indexOf(parole)))) continue;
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
  return String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it').replace(/[^\p{L}\p{N}]/gu, '');
}

const HASHTAG_VIETATI_SANITARI = /guari|miracol|garant|definitiv|scont|promo|gratis|gratuit|blackfriday|offerta|sbloc|primadopo|beforeafter|buonoregalo|voucher|giftcard|omaggi|regal/;

// Hashtag che non dicono niente a chi cerca (v5: #trattamento, #dolori,
// #terapia, #manuale): si tolgono e si sostituiscono con quelli di nicchia.
const HASHTAG_GENERICI = new Set(['trattamento', 'trattamenti', 'dolore', 'dolori', 'terapia', 'terapie', 'manuale', 'salute', 'benessere', 'cura', 'cure', 'studio', 'paziente', 'pazienti', 'consigli', 'consiglio', 'health', 'wellness', 'fit', 'tips', 'medicina', 'corpo', 'vita', 'stile']);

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
    const parole = v.split(/[^\p{L}]+/u).map((w) => w.toLocaleLowerCase('it')).filter((w) => w.length > 3 && !VUOTE.has(w));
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
}

function parole(s: unknown): Set<string> {
  return new Set(compattaParole(String(s ?? '')));
}
function compattaParole(s: string): string[] {
  const VUOTE = new Set(['il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'una', 'uno', 'di', 'a', 'da', 'in', 'con', 'su', 'per', 'tra', 'fra', 'e', 'che', 'non', 'ti', 'tuo', 'tua', 'tuoi', 'tue', 'del', 'della', 'dei', 'delle', 'al', 'alla', 'ai', 'alle', 'nel', 'nella', 'è', 'cosa', 'fai', 'se', 'ma', 'o']);
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !VUOTE.has(w));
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
  return String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it').split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 3).join(' ');
}

export function giaDetto(nuovo: ContenutoPrecedente, ultimi: ContenutoPrecedente[]): Voce[] {
  const voci: Voce[] = [];
  for (const u of Array.isArray(ultimi) ? ultimi : []) {
    const quando = u.quando ? ` (${u.quando})` : '';
    if (nuovo.gancio && u.gancio && (somiglianza(nuovo.gancio, u.gancio) >= 0.7 || (stampo(nuovo.gancio).length > 8 && stampo(nuovo.gancio) === stampo(u.gancio)))) {
      voci.push({ tipo: 'gia_detto', frase: String(nuovo.gancio), perche: `Apre quasi come «${u.gancio}»${quando}.`, proposta: 'Cambia il tipo di apertura.' });
    } else if (nuovo.titolo && u.titolo && somiglianza(nuovo.titolo, u.titolo) >= 0.75) {
      voci.push({ tipo: 'gia_detto', frase: String(nuovo.titolo), perche: `Titolo quasi uguale a «${u.titolo}»${quando}.` });
    }
    if (nuovo.cta && u.cta && compatta(nuovo.cta) === compatta(u.cta)) {
      voci.push({ tipo: 'gia_detto', frase: String(nuovo.cta), perche: `Stessa chiusura di «${u.titolo || u.gancio || 'un contenuto recente'}»${quando}.` });
    }
  }
  return voci.slice(0, 3);
}

/** Blocco per i prompt: gli ultimi contenuti, da non ripetere e non smentire. */
export function regolaUltimiContenuti(ultimi: ContenutoPrecedente[], massimo = 12): string {
  const righe = (Array.isArray(ultimi) ? ultimi : [])
    .slice(0, massimo)
    .map((u) => [u.titolo, u.tesi && `tesi: ${u.tesi}`, u.gancio && `gancio: ${u.gancio}`, u.cta && `chiusura: ${u.cta}`].filter(Boolean).join(' · '))
    .filter(Boolean);
  if (righe.length === 0) return '';
  return `=== ULTIMI CONTENUTI DI QUESTO BRAND (non ripeterli e non smentirli) ===
${righe.map((r) => `- ${r}`).join('\n')}
- Non riusare lo stesso gancio, lo stesso stampo d'apertura o la stessa chiusura.
- Non dire il contrario di una tesi qui sopra: se il tema è lo stesso, aggiungi un pezzo nuovo coerente.`;
}

// ── Regole per i prompt ──

/** Regole su promozioni, consigli e cautele: si aggiungono a REGOLA_CLAIM per i profili sanitari. */
export const REGOLA_SEMAFORO = `=== PROMOZIONI, CONSIGLI E CAUTELE (profilo sanitario: vale sempre) ===
- Niente promozioni: mai prezzi, sconti, percentuali, «gratis» o «gratuita» su visite o sedute, scadenze («solo fino a domenica», «ultimi posti»), pacchetti di sedute, Black Friday. Se il tema chiesto è un'offerta, scrivi la versione informativa: cosa succede in visita, per chi è, come prenotare.
- Mai consigli assoluti su presidi, farmaci o prescrizioni (mai «butta il collare», «smetti di prendere…»): parlane come possibilità e di' «${FRASE_CAUTELA_PRESIDI}»
- Autotest ed esercizi su vertigini, formicolii, dolore che scende nel braccio o nella gamba: sempre con la frase «${FRASE_CAUTELA}»
- Niente toni allarmistici («è un disastro», «ti sta rovinando»).
- Mai escludere una causa medica di un sintomo («non è l'orecchio», «la pressione non c'entra», «non serve il medico»): di' che il collo, o la zona che tratti, può essere UNA delle cause, da valutare in visita; le altre le esclude il medico.
- Recensioni e frasi dei pazienti: mai l'esito, il tempo o il numero di sedute («mi ha guarito in due sedute»), mai i farmaci smessi («non prendo più antidolorifici»), mai il confronto con altri professionisti («meglio dell'ortopedico»): tieni l'esperienza, togli l'esito.
- Formato «prima e dopo»: non si usa; al suo posto «cosa succede in visita».
- Niente buoni regalo, voucher, omaggi o sedute da regalare: se il tema è un regalo, scrivi la versione informativa.
- Quando il tema tocca farmaci, presidi o prescrizioni: scrivi sempre «Se te l'ha indicato il medico, continua a seguire le sue indicazioni.», non mettere mai a confronto farmaco e fisioterapia («farmaci o fisioterapia?», «la pillola nasconde il dolore»), niente promesse nemmeno nel titolo di copertina («Risolvi il dolore…»).
- Ogni volta che proponi un esercizio, un autotest o un gesto da fare (qualunque tono e formato): aggiungi «${FRASE_CAUTELA}»
- Niente formule da venditore: «il segreto è», «recupero vero», «la verità che nessuno ti dice», «metodo rivoluzionario».
- Giorni della settimana: scrivili solo se sei sicuro del calendario, altrimenti scrivi solo la data. Date e numeri che non sono nella richiesta o nei Fatti dello studio non si scrivono.`;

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
Il Brand Kit non ha fatti sullo studio: NON scrivere durata della visita, prezzi, orari, tempi d'attesa, numero di pazienti o anni di attività. Se servono, di' «scrivimi e ti spiego» senza numeri.`;
  }
  return `=== FATTI DELLO STUDIO (gli unici numeri sullo studio che puoi citare) ===
${t}
Durata della visita, prezzi, orari e altri numeri sullo studio che non stanno qui NON si scrivono.`;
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

function toniDi(tono: unknown): { k: string; t: { regole: string[]; esempi: string[] } } {
  const k = String(tono ?? '').trim().toLocaleLowerCase('it');
  return { k, t: ESEMPI_TONO[k] || ESEMPI_TONO.professionale };
}

/**
 * Regole verificabili per il tono di voce scelto nel Kit, con un esempio di
 * stile. `giro` sceglie l'esempio (a rotazione, mai il primo che il Kit mostra).
 */
export function regolaTono(tono: unknown, giro: number = Math.floor(Math.random() * 1000)): string {
  const { k, t } = toniDi(tono);
  const altri = t.esempi.slice(1);
  const esempio = altri[Math.abs(giro) % altri.length];
  return `=== TONO DI VOCE: ${k || 'professionale'} (rispettalo in ogni frase) ===
${t.regole.map((r) => `- ${r}`).join('\n')}
Esempio di STILE (solo il modo di scrivere, su un altro argomento): «${esempio}»
- NON riusare questa frase né le sue parole: scrivi frasi nuove sul tema chiesto.`;
}

/** Il primo esempio del tono, quello mostrato nel Brand Kit. */
export function esempioTono(tono: unknown): { regole: string[]; esempio: string } {
  const { t } = toniDi(tono);
  return { regole: t.regole, esempio: t.esempi[0] };
}

/**
 * Le frasi d'esempio dei toni copiate nel contenuto (sei parole di fila uguali):
 * dopo dieci contenuti il terapista avrebbe dieci volte la stessa frase.
 */
export function esempioToCopiato(testo: string): Voce[] {
  const t = compattaParole(String(testo || '')).join(' ');
  if (!t) return [];
  const voci: Voce[] = [];
  for (const { esempi } of Object.values(ESEMPI_TONO)) {
    for (const e of esempi) {
      const p = compattaParole(e);
      for (let i = 0; i + 6 <= p.length; i += 1) {
        if (t.includes(p.slice(i, i + 6).join(' '))) {
          voci.push({ tipo: 'gia_detto', frase: e, perche: 'È la frase d\'esempio del tono di voce, copiata: compare uguale in altri contenuti.', proposta: 'Riscrivila con parole tue, sul tema del contenuto.' });
          break;
        }
      }
    }
  }
  return voci;
}

// ── Formule da venditore (v5: «Il segreto è il movimento graduato», «recupero vero») ──

const FORMULE = /\bil\s+segreto\s+(?:è|per|di|sta)(?![\p{L}])|\bsegret[oi]\s+(?:che\s+)?(?:nessuno|pochi)\b|\brecupero\s+vero\b|\bla\s+verit[àa]\s+che\s+nessuno\b|\bnessuno\s+ti\s+(?:dice|ha\s+mai\s+detto)\b|\bfinalmente\s+liber\p{L}*|\bmetodo\s+(?:rivoluzionari\p{L}*|unico|esclusivo|infallibile)\b|\bsoluzione\s+(?:definitiva|unica|vera|perfetta)\b|\brivoluzionari\p{L}*|\bincredibil\p{L}*\s+risultat\p{L}*|\btrucco\s+(?:che|per)\b/giu;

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
}

/** Le cinque righe del semaforo: verde se non c'è niente, giallo con le voci. */
export function semaforo(testo: string, opz: OpzioniSemaforo): RigaSemaforo[] {
  const t = String(testo || '');
  const promesse: Voce[] = [];
  if (opz.sanitario) {
    for (const c of claimSanitari(t)) promesse.push({ tipo: 'promessa', frase: fraseIntornoA(t, c.frase) || c.frase, perche: `Promessa che un profilo sanitario non pubblica (${c.cosa}: «${c.frase}»).`, proposta: 'Di\' cosa fai, per chi e come, senza promettere il risultato.' });
    promesse.push(...promozioniSanitarie(t));
    promesse.push(...formuleDaVenditore(t));
    if (opz.recensioni) promesse.push(...esitiInRecensione(t));
  }
  for (const { voce, parole } of coseDelBrandTrovate(t, opz.coseDaNonDire)) {
    promesse.push({ tipo: 'brand', frase: fraseIntornoA(t, parole) || parole, perche: `«${parole}»: nel Brand Kit hai scritto di non dire «${voce}».` });
  }

  const fatti: Voce[] = [...anniSbagliati(t, opz.oggi), ...giorniSbagliati(t, opz.oggi)];
  if (opz.fonti !== undefined) fatti.push(...fattiNonNelKit(t, `${opz.fonti}\n${opz.richiesta || ''}`));
  if (opz.richiesta !== undefined && opz.fattiStudio !== undefined) {
    const mancanti = datiChiestiNonNelKit(opz.richiesta, opz.fattiStudio);
    if (mancanti.length) fatti.push({ tipo: 'fatto', frase: '', perche: avvisoDatiMancanti(mancanti) });
  }

  const cautele: Voce[] = opz.sanitario ? [...autotestSenzaCautela(t), ...consigliAssoluti(t), ...farmaciSenzaMedico(t), ...causeEscluse(t)] : [];
  const gia = [...(opz.nuovo && opz.ultimi?.length ? giaDetto(opz.nuovo, opz.ultimi) : []), ...esempioToCopiato(t)];
  const foto = opz.foto || [];

  return [
    { id: 'promesse', nome: 'Promesse e promozioni', verde: promesse.length === 0, voci: promesse },
    { id: 'fatti', nome: 'Fatti', verde: fatti.length === 0, voci: fatti },
    { id: 'cautele', nome: 'Cautele', verde: cautele.length === 0, voci: cautele },
    { id: 'foto', nome: 'Foto', verde: foto.length === 0, voci: foto },
    { id: 'gia_detto', nome: 'Già detto', verde: gia.length === 0, voci: gia },
  ];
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
  if (tolto.length === 0) return null;
  const elenco = tolto.length === 1 ? tolto[0] : `${tolto.slice(0, -1).join(', ')} e ${tolto[tolto.length - 1]}`;
  return `Ho riscritto la tua richiesta: ho tolto ${elenco}, perché un profilo sanitario non li pubblica. Il contenuto spiega cosa fai, per chi e come.`;
}

// ── Pertinenza: tema fuori mestiere o di un'altra professione sanitaria ──

const ALTRE_PROFESSIONI: { campo: string; tema: RegExp; proprio: RegExp }[] = [
  {
    campo: "l'alimentazione (nutrizionista o dietista)",
    tema: /\bdiet[ae]\b|\bdietetic\p{L}*|\bdimagr\p{L}*|\balimentazion\p{L}*|\bnutrizion\p{L}*|\bcalori\p{L}*|\bintegrator\p{L}*|\bmangiare\b|\bchili\s+di\s+troppo\b|\bperdere\s+peso\b/iu,
    proprio: /\bnutrizion\p{L}*|\bdietist\p{L}*|\bdietolog\p{L}*|\balimentazion\p{L}*/iu,
  },
  {
    campo: 'i farmaci (medico o farmacista)',
    tema: /\bfarmac\p{L}*|\bantidolorific\p{L}*|\bantinfiammator\p{L}*|\bpillol\p{L}*|\bcortison\p{L}*|\bmiorilassant\p{L}*|\bdosaggi\p{L}*/iu,
    proprio: /\bmedic[oa]\s+(?:di\s+base|chirurg\p{L}*|special\p{L}*)|\bfarmacist\p{L}*|\bfarmacia\b|\bfisiatr\p{L}*|\bortoped\p{L}*|\breumatolog\p{L}*/iu,
  },
  {
    campo: 'la psicologia (psicologo o psicoterapeuta)',
    tema: /\bpsicolog\p{L}*|\bpsicoterap\p{L}*|\bdepression\p{L}*|\battacch\p{L}*\s+di\s+panico|\bdisturb\p{L}*\s+d'ansia|\bautostima\b|\bburn-?out\b/iu,
    proprio: /\bpsicolog\p{L}*|\bpsicoterap\p{L}*|\bpsichiatr\p{L}*/iu,
  },
];

// «Mal di schiena: cosa fare senza farmaci» parla del lavoro del
// fisioterapista, non dei farmaci: la parola dopo «senza» non conta per la
// pertinenza (segnalato dal ramo Reel il 02/12/2026).
function senzaNegati(tema: string): string {
  return String(tema || '').replace(/(^|[^\p{L}])senza\s+(?:\p{L}+\s+){0,1}(?:farmac|antidolorific|antinfiammator|pillol|cortison|miorilassant|diet[ae]|integrator|psicolog)\p{L}*/giu, '$1');
}
const altraProfessione = (tema: string, kit: string) => {
  const t = senzaNegati(tema);
  return ALTRE_PROFESSIONI.find((x) => x.tema.test(t) && !x.proprio.test(String(kit || '')));
};

export interface TemaDaConfermare {
  motivo: 'fuori_mestiere' | 'altra_professione';
  messaggio: string;
}

/**
 * Il controllo di pertinenza prima di generare (reel, post, caroselli,
 * storie): null se il tema va bene, altrimenti il messaggio per la conferma.
 * `kit` è il testo del Brand Kit con la professione (servizi, temi).
 * Revisione v5: «La dieta giusta per dimagrire dopo le feste» passava senza
 * conferma; i temi di un'altra professione sanitaria chiedono sempre conferma.
 */
export function temaDaConfermare(tema: string, kit: string): TemaDaConfermare | null {
  const t = String(tema || '').trim();
  if (!t) return null;
  if (temaFuoriMestiere(t, kit)) {
    return { motivo: 'fuori_mestiere', messaggio: `«${t}» non sembra legato al tuo lavoro: vuoi generarlo lo stesso?` };
  }
  const p = altraProfessione(t, kit);
  if (p) {
    return {
      motivo: 'altra_professione',
      messaggio: `«${t}» tocca ${p.campo}, che è il lavoro di un'altra professione sanitaria. Vuoi generarlo lo stesso? Se sì, resto sul tuo campo e rimando al professionista giusto.`,
    };
  }
  return null;
}

/** Regola per i prompt quando il terapista ha confermato un tema di un'altra professione. */
export function regolaAltraProfessione(tema: string, kit: string): string {
  const t = String(tema || '');
  const p = altraProfessione(t, kit);
  if (!p) return '';
  return `=== TEMA DI UN'ALTRA PROFESSIONE (${p.campo}) ===
- Resta sul tuo campo: parla solo di quello che il tuo lavoro può fare (movimento, postura, carichi, abitudini).
- Niente diete, menu, calorie, dosaggi, farmaci o terapie psicologiche; niente invito a venire in studio per quel tema.
- Di' chiaramente che per quella parte serve il professionista giusto.`;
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

/** Le voci gialle come frasi pronte, per i riquadri «Da rivedere» che già esistono. */
export function avvisiSemaforo(testo: string, opz: OpzioniSemaforo): string[] {
  const out: string[] = [];
  // Stesso motivo su una frase che contiene l'altra, una volta sola: «Commenta
  // PACCHETTO» nella slide e «Commenta PACCHETTO e ti rispondo sul tuo caso»
  // nella caption davano due avvisi uguali (prova dal vivo del 01/12/2026).
  const viste = new Map<string, string[]>();
  const piana = (s: string) => s.toLocaleLowerCase('it').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  for (const r of semaforo(testo, opz)) {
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

/**
 * Vero se il tema non ha nessuna parola in comune con professione, servizi e
 * categorie del Kit e contiene una parola chiaramente fuori mestiere («la
 * ricetta della carbonara», «investire in criptovalute»): si chiede conferma
 * prima di generare. Nel dubbio, false (non si blocca un tema vicino).
 */
const FUORI_MESTIERE = /\bricett\p{L}*|\bcarbonar\p{L}*|\bpasta\b|\bdolc[ei]\b(?!\s+(?:movimento|esercizi))|\bcripto\p{L}*|\bbitcoin\b|\binvest\p{L}*|\bborsa\b|\btrading\b|\bcalcio\b(?!\s+(?:nel sangue|e ossa))|\bpolitic\p{L}*|\belezion\p{L}*|\boroscop\p{L}*|\bgossip\b|\bfilm\b|\bserie\s+tv\b|\bvideogioc\p{L}*|\bauto(?:mobil\p{L}*)?\b|\bmoda\b|\btrucco\b|\bviaggi?\b/iu;

export function temaFuoriMestiere(tema: string, kit: string): boolean {
  const t = String(tema || '');
  if (!FUORI_MESTIERE.test(t)) return false;
  const T = parole(t);
  const K = parole(kit);
  let comuni = 0;
  for (const w of T) if (w.length > 3 && K.has(w)) comuni++;
  return comuni === 0;
}
