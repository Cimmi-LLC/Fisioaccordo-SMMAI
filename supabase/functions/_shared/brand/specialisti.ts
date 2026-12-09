// Gli specialisti di un centro (revisione 15, 09/12/2026).
//
// «Per i fisioterapisti ci siamo, per i poliambulatori no»: un centro con più
// specialisti veniva scritto come un professionista solo, con gli esempi del
// fisioterapista e la scena di una reception per ogni tema. Qui c'è:
// - l'elenco delle figure che uno studio o un centro può avere dentro, e come
//   il Brand Kit le nomina fra i servizi;
// - per un centro, quale specialista parla su un tema (fra quelli del Kit);
// - il profilo «del tema»: lessico, esempi e scena dello specialista, con la
//   voce del centro;
// - la regola per i prompt sul centro, il team, il percorso e la prenotazione.
//
// Quali frasi sbagliano lo decide sempre il semaforo (semaforo.ts), che legge
// l'elenco da qui: non c'è un secondo riconoscitore.
//
// Lo specchio in supabase/functions/_shared/brand/specialisti.ts è identico
// (src/lib/brand/__tests__/mirrorSync.test.ts).

import {
  chiPubblica, esempiDi, getProfession, professionPromptBlock,
  type ChiPubblica, type ProfessionEsempi, type ProfessionId, type ProfessionProfile, type ResolvedProfession,
} from './profession.ts';

export type Specialista = {
  id: string;
  /** Il profilo da cui prendere lessico, esempi e scena. */
  profilo: ProfessionId;
  /** Al singolare con l'articolo: «il cardiologo». */
  chi: string;
  /** Al plurale con l'articolo: «i cardiologi». */
  plurale: string;
  /** Come il Brand Kit lo nomina fra i servizi (la disciplina o la figura, detta chiaramente). */
  servizio: RegExp;
  /**
   * Indizi più larghi, buoni solo per un centro: «Tecarterapia» e «Onde
   * d'urto» fra i servizi di un poliambulatorio dicono che c'è il
   * fisioterapista; nello studio di un osteopata no.
   */
  indizi?: RegExp;
  /** I temi che sono suoi: serve a scegliere chi parla, fra quelli del Kit. */
  temi: RegExp;
  /** La figura nei testi, al singolare (sorgente di regex): «cardiolog[oa]». */
  figura: string;
  /** La stanza dove lavora, per le immagini (solo dove il profilo è generico). */
  scena?: string;
  /** Parole inglesi per le foto di archivio. */
  foto?: string[];
};

// Dolori e zone del corpo che fisioterapista, osteopata e chiropratico
// trattano: se il centro ne ha più d'uno, parla il primo dell'elenco.
const CORPO = String.raw`\bmal\s+di\s+schiena|\bschiena\b|\blombalgi\p{L}*|\blombar\p{L}*|\bcervical\p{L}*|\bcollo\b|\bspall[ae]\b|\bginocchi\p{L}*|\bcavigli\p{L}*|\banca\b|\bgomit\p{L}*|\bpols[oi]\b|\bsciatic\p{L}*|\bernia\b|\bdistorsion\p{L}*|\btendin\p{L}*|\bstrapp[oi]\b|\bcontrattur\p{L}*|\bpostur\p{L}*|\bcolpo\s+di\s+frusta|\bdolor\p{L}*\s+(?:muscolar|articolar)\p{L}*|\brigidit\p{L}*|\bstretching\b|\bmobilit\p{L}*|\bmal\s+di\s+testa|\bvertigin\p{L}*|\bformicol\p{L}*|\binfortun\p{L}*`;
const ALLENAMENTO = String.raw`\ballenament\p{L}*|\ballenar\p{L}*|\bpalestra\b|\bworkout\b|\btonific\p{L}*|\bmassa\s+muscolare|\bforza\b|\bscheda\b|\bsedentari\p{L}*|\bginnastica\b|\bpilates\b|\bpersonal\s+train\p{L}*|\bchinesiolog\p{L}*`;

const re = (s: string) => new RegExp(s, 'iu');

/** Le figure, nell'ordine in cui si sceglie a parità di tema. */
export const SPECIALISTI: Specialista[] = [
  {
    id: 'fisioterapista', profilo: 'fisioterapista', chi: 'il fisioterapista', plurale: 'i fisioterapisti',
    servizio: re(String.raw`\bfisioterap\p{L}*|\bfisiokinesi\p{L}*|\bfkt\b|\briabilitazione\s+(?:motoria|ortopedica|sportiva|neurologica|neuromotoria|funzionale|muscolo[\s-]?scheletrica|post[\s-]?(?:operatoria|traumatica|chirurgica))`),
    indizi: re(String.raw`\briabilitazion\p{L}*(?!\s+(?:oral|protesic|implant|del\s+pavimento|pelvic|logopedic|del\s+linguaggio|cognitiv|neuropsic|nutrizional|visiv|cardiolog|respirator))|\btecar\p{L}*|\bonde\s+d['’]urto|\blaserterap\p{L}*|\bterapia\s+manuale|\brieducazione\s+(?:motoria|funzionale|posturale)|\bmagnetoterap\p{L}*|\bultrasuon\p{L}*|\belettroterap\p{L}*|\bmassoterap\p{L}*|\bginnastica\s+posturale|\bposturolog\p{L}*|\bterapi[ae]\s+fisic\p{L}*`),
    temi: re(String.raw`${CORPO}|\bfisioterap\p{L}*|\briabilitaz\p{L}*|\bpost[\s-]?operator\p{L}*|\btecar\p{L}*|\bonde\s+d['’]urto|\bprotesi\b`),
    figura: 'fisioterapista',
  },
  {
    id: 'osteopata', profilo: 'osteopata', chi: "l'osteopata", plurale: 'gli osteopati',
    servizio: re(String.raw`\bosteopat\p{L}*`),
    temi: re(String.raw`\bosteopat\p{L}*|${CORPO}`),
    figura: 'osteopata',
  },
  {
    id: 'chiropratico', profilo: 'chiropratico', chi: 'il chiropratico', plurale: 'i chiropratici',
    servizio: re(String.raw`\bchiropra\p{L}*`),
    temi: re(String.raw`\bchiropra\p{L}*|${CORPO}`),
    figura: 'chiropratic[oa]',
  },
  {
    id: 'nutrizionista', profilo: 'nutrizionista', chi: 'il nutrizionista', plurale: 'i nutrizionisti',
    servizio: re(String.raw`\bnutrizion\p{L}*|\balimentar\p{L}*|\balimentazion\p{L}*|\bdiet\p{L}*|\bdimagr\p{L}*|\bpiano\s+alimentar\p{L}*|\bpiani\s+alimentari\b|\beducazione\s+alimentare\b|\bbioimpedenz\p{L}*|\bcomposizione\s+corporea\b`),
    temi: re(String.raw`\bdiet[ae]\b|\bdietetic\p{L}*|\bdimagr\p{L}*|\balimentazion\p{L}*|\balimentar\p{L}*|\bnutrizion\p{L}*|\bcalori\p{L}*|\bintegrator\p{L}*|\bmangiar\p{L}*|\bchil[oi]\b|\bsovrappeso\b|\bpeso\s+(?:forma|corporeo|ideale|in\s+eccesso)|\b(?:perdere|prendere|riprendere|mettere\s+su|calare\s+di|aumentare\s+di|controllare\s+il|problemi\s+di)\s+peso\b|\bcolesterol\p{L}*|\bgonfior\p{L}*\s+(?:addominal\p{L}*|di\s+pancia|alla\s+pancia|dopo\s+(?:i\s+pasti|mangiato|aver\s+mangiato))|\bpancia\s+gonfia|\bintolleranz\p{L}*|\bfame\b|\bmetabolism\p{L}*|\bglicemi\p{L}*|\bspuntin\p{L}*|\bcolazion\p{L}*|\bpranz\p{L}*|\bcena\b|\bcibo\b|\bcibi\b|\bzuccher\p{L}*|\bprotein\p{L}*|\bcarboidrat\p{L}*`),
    figura: String.raw`biolog[oa]\s+nutrizionista|nutrizionista|dietista|dietolog[oa]`,
  },
  {
    id: 'psicologo', profilo: 'psicologo', chi: 'lo psicologo', plurale: 'gli psicologi',
    servizio: re(String.raw`\bpsicolog\p{L}*|\bpsicoterap\p{L}*|\bsupporto\s+psicologic\p{L}*|\bcounsel\p{L}*`),
    temi: re(String.raw`\bpsicolog\p{L}*|\bpsicoterap\p{L}*|\bansi[ae]\b|\bansios\p{L}*|\bstress\b|\bpanico\b|\bdepress\p{L}*|\bautostima\b|\bburn-?out\b|\bumore\b|\blutto\b|\bemozion\p{L}*|\bpensier\p{L}*|\bcoppia\b|\binsonni\p{L}*|\bpaur[ae]\s+(?:di\s+(?:volare|guidare|uscire|restare\s+sol[oaie]|parlare\s+in\s+pubblico|non\s+farcela)|del\s+(?:giudizio|futuro|buio)|dell['’]abbandono)|\btrauma\p{L}*\s+(?:psicologic|emotiv|infantil)\p{L}*|\bfobi\p{L}*`),
    figura: String.raw`psicoterapeuta|psicolog[oa]`,
  },
  {
    id: 'dentista', profilo: 'dentista', chi: 'il dentista', plurale: 'i dentisti',
    servizio: re(String.raw`\bodontoiatr\p{L}*|\bdentist\p{L}*|\bigiene\s+(?:dentale|orale)|\bortodonzi\p{L}*|\bimplantolog\p{L}*|\bendodonzi\p{L}*|\bparodont\p{L}*|\bprotesi\s+dentar\p{L}*|\bsbiancament\p{L}*`),
    temi: re(String.raw`\bdent[ei]\b|\bdental\p{L}*|\bcarie\b|\bgengiv\p{L}*|\bapparecchio\b(?!\s+(?:acustic|elettromedical|per\s+(?:la|l['’])))|\bapparecchi\s+(?:ortodontic\p{L}*|fissi|mobili|invisibili|ai\s+denti)|\bortodon\p{L}*|\bimpiant\p{L}*|\bigiene\s+orale|\balitosi\b|\bbruxism\p{L}*|\bsbiancament\p{L}*|\btartaro\b|\bplacca\b|\bdevitalizz\p{L}*|\bmolar\p{L}*|\botturazion\p{L}*|\bbocca\b|\bspazzolin\p{L}*|\bfilo\s+interdentale|\bdentist\p{L}*|\bodontoiatr\p{L}*`),
    figura: String.raw`dentista|odontoiatra|igienista(?:\s+dentale)?`,
  },
  {
    id: 'logopedista', profilo: 'logopedista', chi: 'il logopedista', plurale: 'i logopedisti',
    servizio: re(String.raw`\blogoped\p{L}*`),
    temi: re(String.raw`\blogoped\p{L}*|\blinguaggio\b(?!\s+del\s+corpo)|\bbalbuz\p{L}*|\bdeglutizion\p{L}*|\bdisfoni\p{L}*|\bvoce\b|\bdislessi\p{L}*|\bdsa\b|\bpronunci\p{L}*|\bprime\s+parole|\bparla\s+poco`),
    figura: 'logopedista',
  },
  {
    id: 'podologo', profilo: 'podologo', chi: 'il podologo', plurale: 'i podologi',
    servizio: re(String.raw`\bpodolog\p{L}*`),
    indizi: re(String.raw`\bplantari\b|\bbaropodometr\p{L}*`),
    temi: re(String.raw`\bpodolog\p{L}*|\bpied[ei]\b|\bunghi[ae]\b|\bcall[oi]\b|\balluce\b|\bplantar\p{L}*|\btallon\p{L}*|\bverruc\p{L}*|\bscarp[ae]\b|\bappoggio\b`),
    figura: String.raw`podolog[oa]`,
  },
  {
    id: 'ostetrica', profilo: 'ostetrica', chi: "l'ostetrica", plurale: 'le ostetriche',
    servizio: re(String.raw`\bostetric\p{L}*|\bcors[oi]\s+preparto`),
    indizi: re(String.raw`\ballattament\p{L}*|\bpavimento\s+pelvico`),
    temi: re(String.raw`\bostetric\p{L}*|\bgravidanz\p{L}*|\bparto\b|\bpreparto\b|\ballattament\p{L}*|\bpost[\s-]?parto\b|\bpuerperi\p{L}*|\bneonat\p{L}*|\bpavimento\s+pelvico|\btravagli\p{L}*|\btrimestre\b`),
    figura: String.raw`ostetric[oa]`,
  },
  {
    id: 'ginecologo', profilo: 'medico', chi: 'il ginecologo', plurale: 'i ginecologi',
    servizio: re(String.raw`\bginecolog\p{L}*`),
    temi: re(String.raw`\bginecolog\p{L}*|\bciclo\s+mestruale|\bmestruaz\p{L}*|\bpap[\s-]?test\b|\bmenopaus\p{L}*|\bcontraccez\p{L}*|\bendometrios\p{L}*|\bovai\p{L}*|\butero\b|\bgravidanz\p{L}*|\bfertilit\p{L}*`),
    figura: String.raw`ginecolog[oa]`,
    scena: 'ambulatorio di ginecologia: scrivania, ecografo, ambiente riservato e luminoso',
    foto: ['gynecology clinic room', 'ultrasound machine clinic'],
  },
  {
    id: 'medico_estetico', profilo: 'medico_estetico', chi: 'il medico estetico', plurale: 'i medici estetici',
    servizio: re(String.raw`\bmedicina\s+estetica\b|\bmedic[oa]\s+estetic[oa]\b|\bfiller\b|\bpeeling\b|\bbotox\b|\bbotulin\p{L}*|\bbiorivitalizz\p{L}*`),
    temi: re(String.raw`\bmedicina\s+estetica\b|\bfiller\b|\bbotox\b|\bbotulin\p{L}*|\bpeeling\b|\brughe\b|\bbiorivitalizz\p{L}*|\bringiovan\p{L}*|\blifting\b|\bacido\s+ialuronic\p{L}*|\bmacchie\s+(?:sul\s+viso|solari|della\s+pelle)|\bepilazion\p{L}*`),
    figura: String.raw`medic[oa]\s+estetic[oa]`,
  },
  {
    id: 'dermatologo', profilo: 'medico', chi: 'il dermatologo', plurale: 'i dermatologi',
    servizio: re(String.raw`\bdermatolog\p{L}*|\bmappatura\s+(?:dei\s+)?nei\b`),
    temi: re(String.raw`\bdermatolog\p{L}*|\bpelle\b|\b(?:i|dei|ai|sui|un|il|del|al|sul|tuoi|quei|questi|alcuni|tanti|molti|quel)\s+ne[oi]\b(?!\s+(?:mamm|pap|genitor|assunt|laureat|diplomat|nat))|\bne[oi]\s+(?:che|sospett\p{L}*|atipic\p{L}*|nuov[oi]|scur[oi]|della\s+pelle|sulla\s+pelle)|\bmelanom\p{L}*|\bacne\b|\bdermatit\p{L}*|\bpsorias\p{L}*|\beczem\p{L}*|\borticari\p{L}*|\bmacchie\b|\bprurit\p{L}*|\bcapelli\b|\bcuoio\s+capelluto`),
    figura: String.raw`dermatolog[oa]`,
    scena: 'ambulatorio di dermatologia: lettino, lampada, dermatoscopio sul piano di lavoro',
    foto: ['dermatology clinic room', 'dermatoscope skin check'],
  },
  {
    id: 'cardiologo', profilo: 'medico', chi: 'il cardiologo', plurale: 'i cardiologi',
    servizio: re(String.raw`\bcardiolog\p{L}*|\belettrocardiogramm\p{L}*|\becg\b|\becocardio\p{L}*|\bholter\b`),
    temi: re(String.raw`\bcardiolog\p{L}*|\bcuore\b(?!\s+(?:(?:di|del|dello|della|dei|degli|delle)\s+|dell['’]\s*)(?!chi\b|sportiv|atlet|bambin|donn|uomin|uomo\b|anzian|neonat|runner|ciclist|nuotator|ragazz|adolescent|mamm|figli|nonn|genitor)\p{L})|\bcardiac\p{L}*|\bpressione\s+(?:alta|bassa|arteriosa|sanguigna|minima|massima|del\s+sangue)|\b(?:misur\p{L}*|controll\p{L}*|prov\p{L}*)\s+(?:la\s+)?pressione\b|\bpressione\b(?=\s*[:?,.]|\s*$)|\bipertension\p{L}*|\bpalpitazion\p{L}*|\baritmi\p{L}*|\btachicardi\p{L}*|\bcolesterol\p{L}*|\binfart\p{L}*|\belettrocardiogramm\p{L}*|\becg\b|\bholter\b`),
    figura: String.raw`cardiolog[oa]`,
    scena: 'ambulatorio di cardiologia: lettino, elettrocardiografo, ecografo, misuratore di pressione',
    foto: ['cardiology clinic ecg', 'blood pressure monitor clinic'],
  },
  {
    id: 'ortopedico', profilo: 'medico', chi: "l'ortopedico", plurale: 'gli ortopedici',
    servizio: re(String.raw`\bortoped\p{L}*`),
    temi: re(String.raw`\bortoped\p{L}*|\bartrosi\b|\bprotesi\b|\bfrattur\p{L}*|\bmenisc\p{L}*|\blegament\p{L}*|\bcrociat\p{L}*|\btunnel\s+carpale|\balluce\s+valgo|\binfiltrazion\p{L}*|\bscoliosi\b|\bosteoporos\p{L}*`),
    figura: String.raw`ortopedic[oa]`,
    scena: 'ambulatorio di ortopedia: lettino, modello anatomico di ginocchio, radiografie sul visore',
    foto: ['orthopedic clinic knee model', 'x-ray viewer clinic'],
  },
  {
    id: 'fisiatra', profilo: 'medico', chi: 'il fisiatra', plurale: 'i fisiatri',
    servizio: re(String.raw`\bfisiatr\p{L}*`),
    temi: re(String.raw`\bfisiatr\p{L}*`),
    figura: 'fisiatra',
    scena: 'ambulatorio di fisiatria: lettino, scrivania, modello della colonna',
  },
  {
    id: 'medico_sport', profilo: 'medico', chi: 'il medico dello sport', plurale: 'i medici dello sport',
    servizio: re(String.raw`\bmedicina\s+dello\s+sport|\bmedic[oa]\s+(?:dello\s+sport|sportiv[oa])|\bvisit[ae]\s+(?:medico[\s-]?)?sportiv[ae]|\bidoneit\p{L}*\s+sportiv\p{L}*`),
    temi: re(String.raw`\bidoneit\p{L}*|\bcertificat\p{L}*\s+(?:medic\p{L}*\s+)?(?:sportiv|agonistic)\p{L}*|\bvisita\s+(?:medico[\s-]?)?sportiva|\bagonist\p{L}*|\btest\s+da\s+sforzo|\bmedicina\s+dello\s+sport`),
    figura: String.raw`medic[oa]\s+dello\s+sport`,
    scena: 'ambulatorio di medicina dello sport: cicloergometro, elettrocardiografo, lettino',
    foto: ['sports medicine stress test', 'ecg exercise bike clinic'],
  },
  {
    id: 'oculista', profilo: 'medico', chi: "l'oculista", plurale: 'gli oculisti',
    servizio: re(String.raw`\boculist\p{L}*|\boftalmolog\p{L}*`),
    temi: re(String.raw`\boculist\p{L}*|\boftalm\p{L}*|\b(?:la|della)\s+vista\b|\bproblemi\s+di\s+vista\b|\bvista\s+(?:annebbiata|offuscata|sfocata|stanca)|\bocchi\b(?!\s+(?:a|al|allo|alla|alle|ai|agli)\b)|\bocchio\s+(?:secco|pigro|rosso)|\bocchial\p{L}*|\bmiopi\p{L}*|\bpresbiop\p{L}*|\bcataratt\p{L}*|\bglaucom\p{L}*|\bastigmat\p{L}*|\blenti\s+a\s+contatto`),
    figura: String.raw`oculista|oftalmolog[oa]`,
    scena: 'ambulatorio oculistico: lampada a fessura, tabellone per la vista, montature di prova',
    foto: ['eye exam clinic equipment', 'eye chart optometry'],
  },
  {
    id: 'otorino', profilo: 'medico', chi: "l'otorino", plurale: 'gli otorini',
    servizio: re(String.raw`\botorin\p{L}*|\baudiometr\p{L}*`),
    temi: re(String.raw`\botorin\p{L}*|\borecchi\p{L}*|\budito\b|\bacufen\p{L}*|\bnaso\b|\bgola\b|\bsinusit\p{L}*|\btonsill\p{L}*|\brussar\p{L}*|\brussament\p{L}*|\bchi\s+russa\b|\bapnee\b`),
    figura: String.raw`otorino(?:laringoiatra)?`,
    scena: 'ambulatorio di otorinolaringoiatria: poltrona da visita, otoscopio, cabina per l\'esame dell\'udito',
  },
  {
    id: 'urologo', profilo: 'medico', chi: "l'urologo", plurale: 'gli urologi',
    servizio: re(String.raw`\burolog\p{L}*|\bandrolog\p{L}*`),
    temi: re(String.raw`\burolog\p{L}*|\bandrolog\p{L}*|\bprostat\p{L}*|\bvescica\b|\bcalcol[oi]\s+renal\p{L}*|\bincontinenz\p{L}*|\burin\p{L}*`),
    figura: String.raw`urolog[oa]|androlog[oa]`,
    scena: 'ambulatorio di urologia: scrivania, ecografo, lettino',
  },
  {
    id: 'endocrinologo', profilo: 'medico', chi: "l'endocrinologo", plurale: 'gli endocrinologi',
    servizio: re(String.raw`\bendocrinolog\p{L}*|\bdiabetolog\p{L}*`),
    temi: re(String.raw`\bendocrinolog\p{L}*|\bdiabetolog\p{L}*|\btiroid\p{L}*|\bdiabet\p{L}*|\bglicemi\p{L}*|\bormon\p{L}*|\binsulin\p{L}*`),
    figura: String.raw`endocrinolog[oa]|diabetolog[oa]`,
    scena: 'ambulatorio di endocrinologia: scrivania, ecografo per la tiroide, referti',
  },
  {
    id: 'gastroenterologo', profilo: 'medico', chi: 'il gastroenterologo', plurale: 'i gastroenterologi',
    servizio: re(String.raw`\bgastroenterolog\p{L}*|\bgastroscop\p{L}*|\bcolonscop\p{L}*`),
    temi: re(String.raw`\bgastroenterolog\p{L}*|\breflusso\b|\bstomaco\b|\bgastrit\p{L}*|\bintestin\p{L}*|\bcolon\b|\bceliachi\p{L}*|\bfegato\b|\bdigestion\p{L}*`),
    figura: String.raw`gastroenterolog[oa]`,
    scena: 'ambulatorio di gastroenterologia: scrivania, lettino, ecografo',
  },
  {
    id: 'neurologo', profilo: 'medico', chi: 'il neurologo', plurale: 'i neurologi',
    servizio: re(String.raw`\bneurolog\p{L}*|\belettromiograf\p{L}*`),
    temi: re(String.raw`\bneurolog\p{L}*|\bemicrani\p{L}*|\bcefale\p{L}*|\bmal\s+di\s+testa|\bmemoria\b(?!\s+muscolare)|\btremor\p{L}*|\bneuropat\p{L}*|\bparkinson\b|\bsclerosi\b|\bepiless\p{L}*`),
    figura: String.raw`neurolog[oa]`,
    scena: 'ambulatorio di neurologia: scrivania, lettino, martelletto per i riflessi',
  },
  {
    id: 'pediatra', profilo: 'medico', chi: 'il pediatra', plurale: 'i pediatri',
    servizio: re(String.raw`\bpediatr\p{L}*`),
    temi: re(String.raw`\bpediatr\p{L}*|\bbambin\p{L}*|\bneonat\p{L}*|\bsvezzament\p{L}*|\bvaccin\p{L}*|\bcurv[ae]\s+di\s+crescita`),
    figura: 'pediatra',
    scena: 'ambulatorio pediatrico: lettino basso, bilancia per neonati, pareti colorate',
    foto: ['pediatric clinic room', 'baby scale clinic'],
  },
  {
    id: 'angiologo', profilo: 'medico', chi: "l'angiologo", plurale: 'gli angiologi',
    servizio: re(String.raw`\bangiolog\p{L}*|\bchirurgi\p{L}*\s+vascolar\p{L}*|\beco[\s-]?color[\s-]?doppler|\beco[\s-]?doppler`),
    temi: re(String.raw`\bangiolog\p{L}*|\bvene\b|\bvaric\p{L}*|\bcapillar\p{L}*|\bcircolazion\p{L}*|\bgambe\s+(?:gonfie|pesanti)|\bgonfior\p{L}*\s+(?:alle|delle)\s+(?:gambe|caviglie)|\btrombos\p{L}*|\bdoppler\b`),
    figura: String.raw`angiolog[oa]|chirurg[oa]\s+vascolare`,
    scena: 'ambulatorio di angiologia: lettino, ecografo con sonda doppler',
  },
  {
    id: 'pneumologo', profilo: 'medico', chi: 'lo pneumologo', plurale: 'gli pneumologi',
    servizio: re(String.raw`\bpneumolog\p{L}*|\bspirometr\p{L}*`),
    temi: re(String.raw`\bpneumolog\p{L}*|\bfiato\s+corto|\baffanno\b|\brespiro\s+corto|\bfatica\s+a\s+respirare|\bdifficolt[àa]\s+(?:a\s+respirare|respiratori\p{L}*)|\basma\b|\btosse\b|\bbronchit\p{L}*|\bbpco\b|\bpolmon\p{L}*|\bspirometr\p{L}*`),
    figura: String.raw`pneumolog[oa]`,
    scena: 'ambulatorio di pneumologia: spirometro, scrivania, lettino',
  },
  {
    id: 'reumatologo', profilo: 'medico', chi: 'il reumatologo', plurale: 'i reumatologi',
    servizio: re(String.raw`\breumatolog\p{L}*`),
    temi: re(String.raw`\breumatolog\p{L}*|\bartrit\p{L}*|\bfibromialg\p{L}*|\breumat\p{L}*|\bgotta\b|\blupus\b`),
    figura: String.raw`reumatolog[oa]`,
    scena: 'ambulatorio di reumatologia: scrivania, lettino, modello della mano',
  },
  {
    id: 'allergologo', profilo: 'medico', chi: "l'allergologo", plurale: 'gli allergologi',
    servizio: re(String.raw`\ballergolog\p{L}*|\bprick\s+test`),
    temi: re(String.raw`\ballergolog\p{L}*|\ballergi\p{L}*|\brinit\p{L}*|\bpollin\p{L}*|\bprick\b`),
    figura: String.raw`allergolog[oa]`,
    scena: 'ambulatorio di allergologia: scrivania, flaconi per i test sulla pelle, lettino',
  },
  {
    id: 'radiologo', profilo: 'medico', chi: 'il medico radiologo', plurale: 'i medici radiologi',
    // Le sole ecografie non dicono che c'è un radiologo: in molti centri le fa
    // il ginecologo o il cardiologo (revisione della PR #54).
    servizio: re(String.raw`\bradiolog\p{L}*|\brisonanz\p{L}*|\btac\b|\bdiagnostica\s+per\s+immagini|\bmammograf\p{L}*|\bmoc\b|\bradiografi\p{L}*`),
    temi: re(String.raw`\becografi\p{L}*|\brisonanz\p{L}*|\btac\b|\bradiografi\p{L}*|\bmammograf\p{L}*|\bmoc\b|\bdiagnostica\s+per\s+immagini`),
    figura: String.raw`radiolog[oa]|ecografista`,
    scena: 'sala di diagnostica per immagini: ecografo, lettino, monitor',
    foto: ['ultrasound room clinic', 'medical imaging equipment'],
  },
  {
    id: 'chinesiologo', profilo: 'personal_trainer', chi: 'il chinesiologo', plurale: 'i chinesiologi',
    servizio: re(String.raw`\bchinesiolog\p{L}*|\battivit[aà]\s+fisica\s+adattata|\bscienze\s+motorie`),
    temi: re(ALLENAMENTO),
    figura: String.raw`chinesiolog[oa]`,
  },
  {
    id: 'personal_trainer', profilo: 'personal_trainer', chi: 'il personal trainer', plurale: 'i personal trainer',
    servizio: re(String.raw`\bpersonal\s+train\p{L}*|\bpreparator\p{L}*\s+atletic\p{L}*|\ballenament\p{L}*\s+(?:personalizzat|funzional|individual)\p{L}*`),
    temi: re(ALLENAMENTO),
    figura: String.raw`personal\s+trainer`,
  },
];

const PER_ID: Record<string, Specialista> = {};
for (const s of SPECIALISTI) PER_ID[s.id] = s;

/** La figura con questo id (il nutrizionista, lo psicologo…). */
export function specialista(id: string): Specialista {
  return PER_ID[id];
}

// «Riabilitazione neurologica», «Fisioterapia ortopedica e neurologica»,
// «Osteopatia pediatrica e neonatale», «Fisioterapia ostetrica» sono lavoro del
// fisioterapista o dell'osteopata: gli aggettivi non portano nello studio il
// neurologo, l'ortopedico, il pediatra o l'ostetrica. (Controllo sui Kit veri
// del 09/12/2026: uno studio di fisioterapia risultava avere dentro tre medici.)
// «Oculistica», «Diagnostica per immagini», «Dietetica», «Ortottica»,
// «Estetica», «Ginnastica», «Genetica» e «Chiropratica» sono servizi a sé, non
// aggettivi del servizio di prima.
const AGGETTIVO = String.raw`(?!(?:oculistica|diagnostica|dietetica|ortottica|estetica|ginnastica|genetica|chiropratica)(?![\p{L}]))(?:(?:\p{L}+-)?\p{L}+(?:ic|iatric)(?:he|[aoei])|sportiv[aoei]|neonatal[ei]|dello\s+sport)(?![\p{L}])`;
const ALTRI_AGGETTIVI = String.raw`(?:(?:\s*,\s*|\s+(?:e|ed|o)\s+)${AGGETTIVO})*`;
const CODA = String.raw`(?:\s+(?:in\s+(?:area|ambito|età)\s+)?${AGGETTIVO}${ALTRI_AGGETTIVI})`;
// Un pezzo fatto solo di aggettivi («Neurologica e Sportiva») continua la voce di prima.
const SOLO_AGGETTIVI = new RegExp(String.raw`^${AGGETTIVO}${ALTRI_AGGETTIVI}$`, 'iu');

// Le voci dei servizi, una alla volta: un elenco («Fisioterapia», «Oculistica»)
// o un testo con una voce per riga. Leggerle tutte insieme faceva sparire la
// voce dopo: l'aggettivo cercato dopo «Fisioterapia» andava a capo e si
// mangiava «Oculistica» (revisione della PR #54).
function vociDeiServizi(v: unknown): string[] {
  const righe = Array.isArray(v) ? v.map((x) => String(x ?? '')) : String(v ?? '').split('\n');
  const voci: string[] = [];
  for (const r of righe) {
    for (const x of r.split(/[\n;·•|]+/u)) {
      // Anche la virgola separa due voci, quando dopo c'è una maiuscola
      // («Fisioterapia ortopedica, Oculistica»). Ma in «Riabilitazione
      // Ortopedica, Neurologica e Sportiva» sono aggettivi della stessa voce.
      let voce = '';
      for (const pezzo of x.split(/,\s*(?=\p{Lu})/u)) {
        const p = pezzo.trim();
        if (!p) continue;
        if (voce && SOLO_AGGETTIVI.test(p)) { voce += `, ${p}`; continue; }
        if (voce) voci.push(voce);
        voce = p;
      }
      if (voce) voci.push(voce);
    }
  }
  return voci;
}

// Dopo il lavoro di una figura precisa la coda di aggettivi non porta nessuno.
const LAVORO_SUO = new RegExp(String.raw`((?:fisioterap|fisiokinesi|osteopat|chiropratic|logopedi|ginnastic|massaggi|massoterap|psicolog|psicoterap|nutrizion|allenament|ecografi)\p{L}*|terapi[ae]\s+manual[ei]|pilates)${CODA}`, 'giu');
// Dopo «riabilitazione» e «rieducazione» la coda non porta un medico
// («Riabilitazione cardiologica»), ma può dire di chi è il lavoro
// («Riabilitazione logopedica»).
const LAVORO_GENERICO = new RegExp(String.raw`((?:riabilitazion|rieducazion)\p{L}*)${CODA}`, 'giu');
// I medici e l'ostetrica entrano solo col loro servizio, mai con l'aggettivo
// di una riabilitazione («Riabilitazione ostetrica» è lavoro del fisioterapista).
const eMedico = (s: Specialista) => s.profilo === 'medico' || s.id === 'medico_estetico' || s.id === 'dentista' || s.id === 'ostetrica';

/**
 * Le figure che lo studio o il centro ha dentro, dai servizi del Brand Kit.
 * Con `centro` valgono anche gli indizi più larghi.
 */
export function specialistiDelKit(servizi: unknown, centro = false): Specialista[] {
  const voci = vociDeiServizi(servizi);
  if (voci.length === 0) return [];
  const dentro = new Set<string>();
  for (const voce of voci) {
    const sua = voce.replace(LAVORO_SUO, '$1');
    const senzaMedici = sua.replace(LAVORO_GENERICO, '$1');
    for (const s of SPECIALISTI) {
      if (dentro.has(s.id)) continue;
      const t = eMedico(s) ? senzaMedici : sua;
      if (s.servizio.test(t) || (centro && !!s.indizi && s.indizi.test(t))) dentro.add(s.id);
    }
  }
  return SPECIALISTI.filter((s) => dentro.has(s.id));
}

// Modi di dire che non parlano del cuore o dello stomaco («ci sta a cuore»,
// «ti si chiude lo stomaco»): si tolgono dal tema prima di contare.
const MODI_DI_DIRE = /\b(?:a|di|col|con\s+il|nel)\s+cuore\b|\b(?:si\s+chiude|nodo\s+allo|nodo\s+nello)\s+(?:lo\s+)?stomaco\b/giu;

function quante(reTemi: RegExp, tema: string): number {
  const g = new RegExp(reTemi.source, 'giu');
  let n = 0;
  while (g.exec(tema) !== null && n < 6) n++;
  return n;
}

/**
 * Chi parla su questo tema, fra le figure del Kit: quella con più parole del
 * tema nel suo campo; a parità, la prima dell'elenco. Null se il tema non è
 * di nessuna (parla il centro nel suo insieme).
 */
export function specialistaPerTema(tema: unknown, servizi: unknown, centro = true): Specialista | null {
  const t = String(tema ?? '').replace(MODI_DI_DIRE, ' ');
  if (!t.trim()) return null;
  let scelto: Specialista | null = null;
  let massimo = 0;
  for (const s of specialistiDelKit(servizi, centro)) {
    // Nominato per nome nel tema («visita cardiologica», «il nostro osteopata»): vale doppio.
    const n = quante(s.temi, t) + (new RegExp(`(?:^|[^\\p{L}])(?:${s.figura})(?![\\p{L}])`, 'iu').test(t) ? 2 : 0);
    if (n > massimo) { massimo = n; scelto = s; }
  }
  return scelto;
}

export type ProfiloDelTema = {
  /** Lo specialista del centro che parla su questo tema, o null. */
  specialista: Specialista | null;
  /** Il profilo da cui vengono lessico e scena (dello specialista, o di chi pubblica). */
  profilo: ProfessionProfile;
  /** Gli esempi per i prompt. */
  esempi: ProfessionEsempi;
  /** Chi pubblica, per il semaforo. */
  chi: ChiPubblica;
};

/**
 * Lessico, esempi e scena per questo tema. Per un centro sono quelli dello
 * specialista del Kit a cui il tema appartiene; la voce resta quella del
 * centro. Per tutti gli altri sono quelli della professione.
 */
export function profiloDelTema(resolved: ResolvedProfession, opz: { tema?: unknown; servizi?: unknown } = {}): ProfiloDelTema {
  const base = chiPubblica(resolved);
  if (resolved.id !== 'poliambulatorio') {
    return { specialista: null, profilo: resolved.profile, esempi: esempiDi(resolved), chi: base };
  }
  const sp = specialistaPerTema(opz.tema, opz.servizi);
  if (!sp) return { specialista: null, profilo: resolved.profile, esempi: resolved.profile.esempi, chi: base };
  const suo = getProfession(sp.profilo);
  return {
    specialista: sp,
    profilo: suo,
    esempi: suo.esempi,
    // Il luogo e la professione restano quelli del centro; il campo e la
    // disciplina sono dello specialista che parla.
    chi: { ...base, disciplina: suo.esempi.disciplina, unaCausa: suo.esempi.unaCausa, campo: suo.esempi.campo, aggiunta: suo.esempi.aggiunta, senzaGenere: suo.esempi.senzaGenere },
  };
}

/** «il cardiologo» → «il nostro cardiologo»; «l'osteopata» → «il nostro osteopata»; «lo psicologo» → «il nostro psicologo». */
export function ilNostro(chi: string): string {
  const m = String(chi || '').match(/^(il|lo|la|l['’])\s*(.+)$/iu);
  if (!m) return chi;
  const femminile = /^la$/i.test(m[1]) || (/^l['’]$/.test(m[1]) && /a$/i.test(m[2]) && !/(?:ista|iatra|euta|opata)$/i.test(m[2]));
  return `${femminile ? 'la nostra' : 'il nostro'} ${m[2]}`;
}

/**
 * La regola per i prompt di un centro: parla il centro, chi c'è dentro, chi
 * parla su questo tema, cosa si può dire di team, percorso e prenotazione.
 * Vuota per chi non è un centro.
 */
export function regolaDelCentro(resolved: ResolvedProfession, opz: { tema?: unknown; servizi?: unknown; io?: boolean } = {}): string {
  if (resolved.id !== 'poliambulatorio') return '';
  const dentro = specialistiDelKit(opz.servizi, true);
  const sp = specialistaPerTema(opz.tema, opz.servizi);
  const righe = [
    '=== IL CENTRO E I SUOI SPECIALISTI ===',
    opz.io
      ? '- Chi scrive lo fa per il centro: «nel centro», «i colleghi del centro», mai «il mio studio». Il luogo è «centro» (o il suo nome), mai «studio».'
      : '- Parla il centro, non una persona sola: «noi», «nel nostro centro», «i nostri specialisti». Il luogo è «centro» (o il suo nome), mai «studio».',
  ];
  if (dentro.length) {
    righe.push(`- Nel centro lavorano (dai servizi del Brand Kit): ${dentro.map((s) => s.chi).join(', ')}. Sono colleghi: quando il discorso tocca il loro lavoro di' «${ilNostro(dentro[0].chi)}» o «${dentro[0].chi} del centro», mai «rivolgiti a un…» o «serve un…» come se fossero fuori.`);
  }
  if (sp) {
    const suo = getProfession(sp.profilo);
    righe.push(`- SU QUESTO TEMA parla per il centro ${sp.chi.toLocaleUpperCase('it')}: usa il suo lessico e i suoi esempi, non quelli di un centro in generale. ${suo.promptContext}`);
    righe.push(`- Chiamalo «${ilNostro(sp.chi)}» o «${sp.plurale.replace(/^(?:i|gli|le)\s+/iu, (a) => (/^le/i.test(a) ? 'le nostre ' : 'i nostri '))}»: niente nomi di persona che non stanno nel Brand Kit, e niente «io» al posto suo se il Kit parla al plurale.`);
  } else {
    righe.push('- Questo tema non è di uno specialista preciso: parla il centro nel suo insieme (accoglienza, percorso, prevenzione, come ci si orienta fra le visite).');
  }
  righe.push('- Uno specialista che NON è fra i servizi del Kit non è nel centro: per quella parte rimanda «al medico» o «allo specialista», senza dire che lavora da voi.');
  righe.push('- Team, percorso e prenotazione: puoi dire che gli specialisti del centro si parlano fra loro e che il primo passo è prenotare una visita. COME si prenota, gli orari, i tempi d\'attesa, quanti specialisti siete e da quanti anni si dicono solo se stanno nei Fatti dello studio. Mai «senza liste d\'attesa», «in pochi giorni», «subito».');
  return righe.join('\n');
}

/**
 * Le figure con questi id come alternativa di regex, per chi riporta le frasi
 * dentro lo studio (serviziDelloStudio.ts, fraseAlloStudio).
 */
export function figurePerRiscrivere(ids: string[]): string {
  return (ids || []).map((id) => PER_ID[id]?.figura).filter(Boolean).join('|');
}

const DEL_MOVIMENTO: ProfessionId[] = ['fisioterapista', 'osteopata', 'chiropratico', 'personal_trainer'];
/**
 * Vero se su questo tema parla chi lavora sul corpo e sul movimento
 * (fisioterapista, osteopata, chiropratico, personal trainer) o se la
 * professione non si sa: valgono le regole su colonna, autotest e vertigini.
 */
export function delMovimento(resolved: ResolvedProfession, opz: { tema?: unknown; servizi?: unknown } = {}): boolean {
  if (resolved.source === 'default') return true;
  if (resolved.id !== 'poliambulatorio') return DEL_MOVIMENTO.indexOf(resolved.id) !== -1;
  const sp = specialistaPerTema(opz.tema, opz.servizi);
  return !!sp && DEL_MOVIMENTO.indexOf(sp.profilo) !== -1;
}

/**
 * Il blocco «chi pubblica» per i prompt: la professione e, per un centro, la
 * regola del centro con lo specialista del tema.
 */
export function bloccoChiPubblica(resolved: ResolvedProfession, opz: { tema?: unknown; servizi?: unknown; io?: boolean } = {}): string {
  return [professionPromptBlock(resolved), regolaDelCentro(resolved, opz)].filter(Boolean).join('\n\n');
}

/**
 * Il profilo per le immagini di un contenuto: per un centro, la stanza dello
 * specialista del tema dentro il poliambulatorio (non la reception per ogni
 * slide) e i filtri delle foto di archivio dello specialista.
 */
export function profiloPerImmagini(resolved: ResolvedProfession, opz: { tema?: unknown; servizi?: unknown } = {}): ProfessionProfile {
  // Senza nessun indizio sulla professione la scena è quella neutra, non lo
  // studio di fisioterapia.
  if (resolved.source === 'default') return getProfession('altro');
  const centro = resolved.profile;
  if (resolved.id !== 'poliambulatorio') return centro;
  const sp = specialistaPerTema(opz.tema, opz.servizi);
  if (!sp) return centro;
  const suo = getProfession(sp.profilo);
  // Della scena restano gli oggetti (dopo i due punti): il posto è il centro.
  const oggetti = (sp.scena || suo.imageScene).replace(/^[^:]*:\s*/u, '');
  return {
    ...centro,
    imageScene: `poliambulatorio moderno in Italia, nella stanza dove lavora ${sp.chi}: ${oggetti}`,
    imageSubject: sp.scena ? centro.imageSubject : suo.imageSubject,
    imageWhitelist: [...new Set([...centro.imageWhitelist, ...suo.imageWhitelist, ...(sp.foto || [])])],
    imageUnblacklist: [...new Set([...centro.imageUnblacklist, ...suo.imageUnblacklist])],
    stockFallbackQuery: sp.scena ? centro.stockFallbackQuery : suo.stockFallbackQuery,
    keywordExamples: sp.scena
      ? [...(sp.foto || []).map((f) => `Slide su ${sp.chi.replace(/^(?:il|lo|la|l['’])\s*/iu, '')} -> ["${f}"]`), ...centro.keywordExamples]
      : [...suo.keywordExamples.slice(0, 3), ...centro.keywordExamples.slice(0, 2)],
  };
}
