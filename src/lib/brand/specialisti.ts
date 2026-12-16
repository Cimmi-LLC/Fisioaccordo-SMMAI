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
const CORPO = String.raw`\bmal\s+di\s+schiena|\bschiena\b|\blombalgi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\blombar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcervical[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcollo\b(?!\s+(?:dell['’]\s*utero|uterino|di\s+bottiglia|della\s+bottiglia|della\s+vescica))|\bspall[ae]\b|\bginocchi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcavigli[a-zA-ZÀ-ÖØ-öø-ɏ]*|\banca\b|\bgomit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpols[oi]\b|\bsciatic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bernia\b(?!\s+(?:iatale|inguinal[a-zA-ZÀ-ÖØ-öø-ɏ]*|ombelical[a-zA-ZÀ-ÖØ-öø-ɏ]*))|\bdistorsion[a-zA-ZÀ-ÖØ-öø-ɏ]*(?![a-zA-ZÀ-ÖØ-öø-ɏ])(?!\s+cognitiv)|\btendin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bstrapp[oi]\b|\bcontrattur[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpostur[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcolpo\s+di\s+frusta|\bdolor[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:muscolar|articolar)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\brigidit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bstretching\b|\bmobilit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmal\s+di\s+testa|\bvertigin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bformicol[a-zA-ZÀ-ÖØ-öø-ɏ]*|\binfortun[a-zA-ZÀ-ÖØ-öø-ɏ]*`;
const ALLENAMENTO = String.raw`\ballenament[a-zA-ZÀ-ÖØ-öø-ɏ]*|\ballenar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpalestra\b|\bworkout\b|\btonific[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmassa\s+muscolare|\bforza\b|\bscheda\b(?!\s+(?:paziente|clinica|tecnica|anagrafica|informativa|di\s+(?:valutazione|anamnesi|prenotazione)))|\bsedentari[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bginnastica\b|\bpilates\b|\bpersonal\s+train[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bchinesiolog[a-zA-ZÀ-ÖØ-öø-ɏ]*`;

const re = (s: string) => new RegExp(s, 'iu');

/** Le figure, nell'ordine in cui si sceglie a parità di tema. */
export const SPECIALISTI: Specialista[] = [
  {
    id: 'fisioterapista', profilo: 'fisioterapista', chi: 'il fisioterapista', plurale: 'i fisioterapisti',
    servizio: re(String.raw`\bfisioterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfisiokinesi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfkt\b|\briabilitazione\s+(?:motoria|ortopedica|sportiva|neurologica|neuromotoria|funzionale|muscolo[\s-]?scheletrica|post[\s-]?(?:operatoria|traumatica|chirurgica))`),
    indizi: re(String.raw`\briabilitazion[a-zA-ZÀ-ÖØ-öø-ɏ]*(?!\s+(?:oral|protesic|implant|del\s+pavimento|pelvic|logopedic|del\s+linguaggio|cognitiv|neuropsic|nutrizional|visiv|cardiolog|respirator))|\btecar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bonde\s+d['’]urto|\blaserterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bterapia\s+manuale|\brieducazione\s+(?:motoria|funzionale|posturale)|\bmagnetoterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bultrasuon[a-zA-ZÀ-ÖØ-öø-ɏ]*|\belettroterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmassoterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bginnastica\s+posturale|\bposturolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bterapi[ae]\s+fisic[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`${CORPO}|\bfisioterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\briabilitaz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpost[\s-]?operator[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btecar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bonde\s+d['’]urto|\bprotesi\b(?!\s+(?:dental[a-zA-ZÀ-ÖØ-öø-ɏ]*|dentari[a-zA-ZÀ-ÖØ-öø-ɏ]*|acustic[a-zA-ZÀ-ÖØ-öø-ɏ]*|mammari[a-zA-ZÀ-ÖØ-öø-ɏ]*|al\s+seno|fiss[ae]\b|mobil[ei]\b|removibil[a-zA-ZÀ-ÖØ-öø-ɏ]*))`),
    figura: 'fisioterapista',
  },
  {
    id: 'osteopata', profilo: 'osteopata', chi: "l'osteopata", plurale: 'gli osteopati',
    servizio: re(String.raw`\bosteopat[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bosteopat[a-zA-ZÀ-ÖØ-öø-ɏ]*|${CORPO}`),
    figura: 'osteopata',
  },
  {
    id: 'chiropratico', profilo: 'chiropratico', chi: 'il chiropratico', plurale: 'i chiropratici',
    servizio: re(String.raw`\bchiropra[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bchiropra[a-zA-ZÀ-ÖØ-öø-ɏ]*|${CORPO}`),
    figura: 'chiropratic[oa]',
  },
  {
    id: 'nutrizionista', profilo: 'nutrizionista', chi: 'il nutrizionista', plurale: 'i nutrizionisti',
    servizio: re(String.raw`\bnutrizion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\balimentar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\balimentazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdiet[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdimagr[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpiano\s+alimentar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpiani\s+alimentari\b|\beducazione\s+alimentare\b|\bbioimpedenz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcomposizione\s+corporea\b`),
    temi: re(String.raw`\bdiet[ae]\b|\bdietetic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdimagr[a-zA-ZÀ-ÖØ-öø-ɏ]*|\balimentazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\balimentar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bnutrizion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcalori[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bintegrator[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmangiar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bchil[oi]\b|\bsovrappeso\b|\bpeso\s+(?:forma|corporeo|ideale|in\s+eccesso)|\b(?:perdere|prendere|riprendere|mettere\s+su|calare\s+di|aumentare\s+di|controllare\s+il|problemi\s+di)\s+peso\b|\bcolesterol[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bgonfior[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:addominal[a-zA-ZÀ-ÖØ-öø-ɏ]*|di\s+pancia|alla\s+pancia|dopo\s+(?:i\s+pasti|mangiato|aver\s+mangiato))|\bpancia\s+gonfia|\bintolleranz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfame\b(?!\s+d['’]\s*aria)|\bmetabolism[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bglicemi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bspuntin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcolazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpranz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcena\b|\bcibo\b|\bcibi\b|\bzuccher[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bprotein[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcarboidrat[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    figura: String.raw`biolog[oa]\s+nutrizionista|nutrizionista|dietista|dietolog[oa]`,
  },
  {
    id: 'psicologo', profilo: 'psicologo', chi: 'lo psicologo', plurale: 'gli psicologi',
    servizio: re(String.raw`\bpsicolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpsicoterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsupporto\s+psicologic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcounsel[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bpsicolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpsicoterap[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bansi[ae]\b|\bansios[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bstress\b(?!\s+(?:meccanic[a-zA-ZÀ-ÖØ-öø-ɏ]*|articolar[a-zA-ZÀ-ÖØ-öø-ɏ]*|ossidativ[a-zA-ZÀ-ÖØ-öø-ɏ]*|termic[a-zA-ZÀ-ÖØ-öø-ɏ]*|test\b|tendine[a-zA-ZÀ-ÖØ-öø-ɏ]*|muscolar[a-zA-ZÀ-ÖØ-öø-ɏ]*|da\s+(?:carico|sforzo|impatto|sovraccarico)|(?:su|sul|sui|sullo|sulla|sulle|sugli|a|al|ai|alla|alle)\s+(?:tendin|articolaz|legament|muscol|disc[oh]|ginocch|cartilag|oss[oa]\b|colonna|schiena)))|\bpanico\b|\bdepress[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bautostima\b|\bburn-?out\b|\bumore\b|\blutto\b|\bemozion(?!ant|at)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpensier[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcoppia\b|\binsonni[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpaur[ae]\s+(?:di\s+(?:volare|guidare|uscire|restare\s+sol[oaie]|parlare\s+in\s+pubblico|non\s+farcela)|del\s+(?:giudizio|futuro|buio)|dell['’]abbandono)|\btrauma[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:psicologic|emotiv|infantil)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfobi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdistorsion[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+cognitiv[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    figura: String.raw`psicoterapeuta|psicolog[oa]`,
  },
  {
    id: 'dentista', profilo: 'dentista', chi: 'il dentista', plurale: 'i dentisti',
    servizio: re(String.raw`\bodontoiatr[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdentist[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bigiene\s+(?:dentale|orale)|\bortodonzi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bimplantolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bendodonzi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bparodont[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bprotesi\s+dentar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsbiancament[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bdent[ei]\b|\bdental[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcarie\b|\bgengiv[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bapparecchio\b(?!\s+(?:acustic|elettromedical|per\s+(?:la|l['’])))|\bapparecchi\s+(?:ortodontic[a-zA-ZÀ-ÖØ-öø-ɏ]*|fissi|mobili|invisibili|ai\s+denti)|\bortodon[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bimpiant[a-zA-ZÀ-ÖØ-öø-ɏ]*(?![a-zA-ZÀ-ÖØ-öø-ɏ])(?!\s+(?:sportiv[a-zA-ZÀ-ÖØ-öø-ɏ]*|protesic[a-zA-ZÀ-ÖØ-öø-ɏ]*|di\s+protesi|di\s+riscaldamento|di\s+climatizzazione|elettric[a-zA-ZÀ-ÖØ-öø-ɏ]*))|\bigiene\s+orale|\balitosi\b|\bbruxism[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsbiancament[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btartaro\b|\bplacca\b(?!\s+(?:e\s+viti|metallica|in\s+titanio|aterosclerotic[a-zA-ZÀ-ÖØ-öø-ɏ]*))|\bdevitalizz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmolar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\botturazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bbocca\b(?!\s+dello\s+stomaco)|\bprotesi\s+(?:dental[a-zA-ZÀ-ÖØ-öø-ɏ]*|dentari[a-zA-ZÀ-ÖØ-öø-ɏ]*|fiss[ae]\b|mobil[ei]\b|removibil[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\bdentier[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bspazzolin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfilo\s+interdentale|\bdentist[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bodontoiatr[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    figura: String.raw`dentista|odontoiatra|igienista(?:\s+dentale)?`,
  },
  {
    id: 'logopedista', profilo: 'logopedista', chi: 'il logopedista', plurale: 'i logopedisti',
    servizio: re(String.raw`\blogoped[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\blogoped[a-zA-ZÀ-ÖØ-öø-ɏ]*|\blinguaggio\b(?!\s+(?:del\s+corpo|corporeo|non\s+verbale|semplice|chiaro|tecnico|medico|comune))|\bbalbuz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdeglutizion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdisfoni[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bvoce\b|\bdislessi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdsa\b|\bpronunci(?!at[oaie]\b)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bprime\s+parole|\bparla\s+poco`),
    figura: 'logopedista',
  },
  {
    id: 'podologo', profilo: 'podologo', chi: 'il podologo', plurale: 'i podologi',
    servizio: re(String.raw`\bpodolog[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    indizi: re(String.raw`\bplantari\b|\bbaropodometr[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bpodolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpied[ei]\b|\bunghi[ae]\b|\bcall[oi]\b(?!\s+osse[oi])|\balluce\b|\bplantar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btallon[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bverruc[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bscarp[ae]\b|\bappoggio\s+(?:del\s+piede|dei\s+piedi|plantare|podalico)|\b(?:analisi|esame|valutazione|studio)\s+(?:dell['’]\s*|del\s+)appoggio\b`),
    figura: String.raw`podolog[oa]`,
  },
  {
    id: 'ostetrica', profilo: 'ostetrica', chi: "l'ostetrica", plurale: 'le ostetriche',
    servizio: re(String.raw`\bostetric[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcors[oi]\s+preparto`),
    indizi: re(String.raw`\ballattament[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpavimento\s+pelvico`),
    temi: re(String.raw`\bostetric[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bgravidanz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bparto\b|\bpreparto\b|\ballattament[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpost[\s-]?parto\b|\bpuerperi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bneonat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpavimento\s+pelvico|\btravagli(?!at)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btrimestre\b`),
    figura: String.raw`ostetric[oa]`,
  },
  {
    id: 'ginecologo', profilo: 'medico', chi: 'il ginecologo', plurale: 'i ginecologi',
    servizio: re(String.raw`\bginecolog[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bginecolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcollo\s+dell['’]\s*utero|\bciclo\s+mestruale|\bmestruaz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpap[\s-]?test\b|\bmenopaus[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcontraccez[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bendometrios[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bovai[a-zA-ZÀ-ÖØ-öø-ɏ]*|\butero\b|\bgravidanz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfertilit[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    figura: String.raw`ginecolog[oa]`,
    scena: 'ambulatorio di ginecologia: scrivania, ecografo, ambiente riservato e luminoso',
    foto: ['gynecology clinic room', 'ultrasound machine clinic'],
  },
  {
    id: 'medico_estetico', profilo: 'medico_estetico', chi: 'il medico estetico', plurale: 'i medici estetici',
    servizio: re(String.raw`\bmedicina\s+estetica\b|\bmedic[oa]\s+estetic[oa]\b|\bfiller\b|\bpeeling\b|\bbotox\b|\bbotulin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bbiorivitalizz[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bmedicina\s+estetica\b|\bfiller\b|\bbotox\b|\bbotulin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpeeling\b|\brughe\b|\bbiorivitalizz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bringiovan[a-zA-ZÀ-ÖØ-öø-ɏ]*|\blifting\b|\bacido\s+ialuronic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmacchie\s+(?:sul\s+viso|solari|della\s+pelle)|\bepilazion[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    figura: String.raw`medic[oa]\s+estetic[oa]`,
  },
  {
    id: 'dermatologo', profilo: 'medico', chi: 'il dermatologo', plurale: 'i dermatologi',
    servizio: re(String.raw`\bdermatolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmappatura\s+(?:dei\s+)?nei\b`),
    temi: re(String.raw`\bdermatolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpelle\b|\b(?:i|dei|ai|sui|un|il|del|al|sul|tuoi|quei|questi|alcuni|tanti|molti|quel)\s+ne[oi]\b(?!\s+(?:mamm|pap|genitor|assunt|laureat|diplomat|nat))|\bne[oi]\s+(?:che|sospett[a-zA-ZÀ-ÖØ-öø-ɏ]*|atipic[a-zA-ZÀ-ÖØ-öø-ɏ]*|nuov[oi]|scur[oi]|della\s+pelle|sulla\s+pelle)|\bmelanom[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bacne\b|\bdermatit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpsorias[a-zA-ZÀ-ÖØ-öø-ɏ]*|\beczem[a-zA-ZÀ-ÖØ-öø-ɏ]*|\borticari[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmacchie\b|\bprurit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcapelli\b|\bcuoio\s+capelluto`),
    figura: String.raw`dermatolog[oa]`,
    scena: 'ambulatorio di dermatologia: lettino, lampada, dermatoscopio sul piano di lavoro',
    foto: ['dermatology clinic room', 'dermatoscope skin check'],
  },
  {
    id: 'cardiologo', profilo: 'medico', chi: 'il cardiologo', plurale: 'i cardiologi',
    servizio: re(String.raw`\bcardiolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\belettrocardiogramm[a-zA-ZÀ-ÖØ-öø-ɏ]*|\becg\b|\becocardio[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bholter\b`),
    temi: re(String.raw`\bcardiolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcuore\b(?!\s+(?:(?:di|del|dello|della|dei|degli|delle)\s+|dell['’]\s*)(?!chi\b|sportiv|atlet|bambin|donn|uomin|uomo\b|anzian|neonat|runner|ciclist|nuotator|ragazz|adolescent|mamm|figli|nonn|genitor)[a-zA-ZÀ-ÖØ-öø-ɏ])|\bcardiac[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpressione\s+(?:alta|bassa|arteriosa|sanguigna|minima|massima|del\s+sangue)|\b(?:misur[a-zA-ZÀ-ÖØ-öø-ɏ]*|controll[a-zA-ZÀ-ÖØ-öø-ɏ]*|prov[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+(?:la\s+)?pressione\b|\bpressione\b(?=\s*[:?,.]|\s*$)|\bipertension[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpalpitazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\baritmi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btachicardi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcolesterol[a-zA-ZÀ-ÖØ-öø-ɏ]*|\binfart[a-zA-ZÀ-ÖØ-öø-ɏ]*|\belettrocardiogramm[a-zA-ZÀ-ÖØ-öø-ɏ]*|\becg\b|\bholter\b`),
    figura: String.raw`cardiolog[oa]`,
    scena: 'ambulatorio di cardiologia: lettino, elettrocardiografo, ecografo, misuratore di pressione',
    foto: ['cardiology clinic ecg', 'blood pressure monitor clinic'],
  },
  {
    id: 'ortopedico', profilo: 'medico', chi: "l'ortopedico", plurale: 'gli ortopedici',
    servizio: re(String.raw`\bortoped[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bortoped[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bartrosi\b|\bprotesi\b(?!\s+(?:dental[a-zA-ZÀ-ÖØ-öø-ɏ]*|dentari[a-zA-ZÀ-ÖØ-öø-ɏ]*|acustic[a-zA-ZÀ-ÖØ-öø-ɏ]*|mammari[a-zA-ZÀ-ÖØ-öø-ɏ]*|al\s+seno|fiss[ae]\b|mobil[ei]\b|removibil[a-zA-ZÀ-ÖØ-öø-ɏ]*))|\bfrattur[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmenisc[a-zA-ZÀ-ÖØ-öø-ɏ]*|\blegament[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcrociat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btunnel\s+carpale|\balluce\s+valgo|\binfiltrazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bscoliosi\b|\bosteoporos[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    figura: String.raw`ortopedic[oa]`,
    scena: 'ambulatorio di ortopedia: lettino, modello anatomico di ginocchio, radiografie sul visore',
    foto: ['orthopedic clinic knee model', 'x-ray viewer clinic'],
  },
  {
    id: 'fisiatra', profilo: 'medico', chi: 'il fisiatra', plurale: 'i fisiatri',
    servizio: re(String.raw`\bfisiatr[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bfisiatr[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    figura: 'fisiatra',
    scena: 'ambulatorio di fisiatria: lettino, scrivania, modello della colonna',
  },
  {
    id: 'medico_sport', profilo: 'medico', chi: 'il medico dello sport', plurale: 'i medici dello sport',
    servizio: re(String.raw`\bmedicina\s+dello\s+sport|\bmedic[oa]\s+(?:dello\s+sport|sportiv[oa])|\bvisit[ae]\s+(?:medico[\s-]?)?sportiv[ae]|\bidoneit[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+sportiv[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bidoneit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcertificat[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:medic[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+)?(?:sportiv|agonistic)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bvisita\s+(?:medico[\s-]?)?sportiva|\bagonist[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btest\s+da\s+sforzo|\bmedicina\s+dello\s+sport`),
    figura: String.raw`medic[oa]\s+dello\s+sport`,
    scena: 'ambulatorio di medicina dello sport: cicloergometro, elettrocardiografo, lettino',
    foto: ['sports medicine stress test', 'ecg exercise bike clinic'],
  },
  {
    id: 'oculista', profilo: 'medico', chi: "l'oculista", plurale: 'gli oculisti',
    servizio: re(String.raw`\boculist[a-zA-ZÀ-ÖØ-öø-ɏ]*|\boftalmolog[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\boculist[a-zA-ZÀ-ÖØ-öø-ɏ]*|\boftalm[a-zA-ZÀ-ÖØ-öø-ɏ]*|\b(?:la|della)\s+vista\b|\bproblemi\s+di\s+vista\b|\bvista\s+(?:annebbiata|offuscata|sfocata|stanca)|\bocchi\b(?!\s+(?:a|al|allo|alla|alle|ai|agli)\b)|\bocchio\s+(?:secco|pigro|rosso)|\bocchial[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmiopi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpresbiop[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcataratt[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bglaucom[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bastigmat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\blenti\s+a\s+contatto`),
    figura: String.raw`oculista|oftalmolog[oa]`,
    scena: 'ambulatorio oculistico: lampada a fessura, tabellone per la vista, montature di prova',
    foto: ['eye exam clinic equipment', 'eye chart optometry'],
  },
  {
    id: 'otorino', profilo: 'medico', chi: "l'otorino", plurale: 'gli otorini',
    servizio: re(String.raw`\botorin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\baudiometr[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\botorin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\borecchi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\budito\b|\bacufen[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bnaso\b|\bgola\b|\bsinusit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btonsill[a-zA-ZÀ-ÖØ-öø-ɏ]*|\brussar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\brussament[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bchi\s+russa\b|\bapnee\b|\b(?:protesi|apparecch[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+acustic[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    figura: String.raw`otorino(?:laringoiatra)?`,
    scena: 'ambulatorio di otorinolaringoiatria: poltrona da visita, otoscopio, cabina per l\'esame dell\'udito',
  },
  {
    id: 'urologo', profilo: 'medico', chi: "l'urologo", plurale: 'gli urologi',
    servizio: re(String.raw`\burolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bandrolog[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\burolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bandrolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bprostat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bvescica\b|\bcalcol[oi]\s+renal[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bincontinenz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\burin[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    figura: String.raw`urolog[oa]|androlog[oa]`,
    scena: 'ambulatorio di urologia: scrivania, ecografo, lettino',
  },
  {
    id: 'endocrinologo', profilo: 'medico', chi: "l'endocrinologo", plurale: 'gli endocrinologi',
    servizio: re(String.raw`\bendocrinolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdiabetolog[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bendocrinolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdiabetolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btiroid[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdiabet[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bglicemi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bormon[a-zA-ZÀ-ÖØ-öø-ɏ]*|\binsulin[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    figura: String.raw`endocrinolog[oa]|diabetolog[oa]`,
    scena: 'ambulatorio di endocrinologia: scrivania, ecografo per la tiroide, referti',
  },
  {
    id: 'gastroenterologo', profilo: 'medico', chi: 'il gastroenterologo', plurale: 'i gastroenterologi',
    servizio: re(String.raw`\bgastroenterolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bgastroscop[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcolonscop[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bgastroenterolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bernia\s+iatale|\breflusso\b|\bstomaco\b|\bgastrit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bintestin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcolon\b|\bceliachi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfegato\b|\bdigestion[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    figura: String.raw`gastroenterolog[oa]`,
    scena: 'ambulatorio di gastroenterologia: scrivania, lettino, ecografo',
  },
  {
    id: 'neurologo', profilo: 'medico', chi: 'il neurologo', plurale: 'i neurologi',
    servizio: re(String.raw`\bneurolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\belettromiograf[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bneurolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bemicrani[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcefale[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmal\s+di\s+testa|\bmemoria\b(?!\s+(?:muscolare|motoria|tissutale|del\s+corpo|dei\s+tessuti|del\s+dolore))|\btremor[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bneuropat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bparkinson\b|\bsclerosi\b|\bepiless[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    figura: String.raw`neurolog[oa]`,
    scena: 'ambulatorio di neurologia: scrivania, lettino, martelletto per i riflessi',
  },
  {
    id: 'pediatra', profilo: 'medico', chi: 'il pediatra', plurale: 'i pediatri',
    servizio: re(String.raw`\bpediatr[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bpediatr[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bbambin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bneonat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bsvezzament[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bvaccin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bvaricell[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcurv[ae]\s+di\s+crescita`),
    figura: 'pediatra',
    scena: 'ambulatorio pediatrico: lettino basso, bilancia per neonati, pareti colorate',
    foto: ['pediatric clinic room', 'baby scale clinic'],
  },
  {
    id: 'angiologo', profilo: 'medico', chi: "l'angiologo", plurale: 'gli angiologi',
    servizio: re(String.raw`\bangiolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bchirurgi[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+vascolar[a-zA-ZÀ-ÖØ-öø-ɏ]*|\beco[\s-]?color[\s-]?doppler|\beco[\s-]?doppler`),
    temi: re(String.raw`\bangiolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bvene\b|\bvaric(?!ell)[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bcapillari\b|\bfragilit[àa]\s+capillare|\bcircolazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bgambe\s+(?:gonfie|pesanti)|\bgonfior[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:alle|delle)\s+(?:gambe|caviglie)|\btrombos[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bdoppler\b`),
    figura: String.raw`angiolog[oa]|chirurg[oa]\s+vascolare`,
    scena: 'ambulatorio di angiologia: lettino, ecografo con sonda doppler',
  },
  {
    id: 'pneumologo', profilo: 'medico', chi: 'lo pneumologo', plurale: 'gli pneumologi',
    servizio: re(String.raw`\bpneumolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bspirometr[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\bpneumolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfame\s+d['’]\s*aria|\bfiato\s+corto|\baffanno\b|\brespiro\s+corto|\bfatica\s+a\s+respirare|\bdifficolt[àa]\s+(?:a\s+respirare|respiratori[a-zA-ZÀ-ÖØ-öø-ɏ]*)|\basma\b|\btosse\b|\bbronchit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bbpco\b|\bpolmon[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bspirometr[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    figura: String.raw`pneumolog[oa]`,
    scena: 'ambulatorio di pneumologia: spirometro, scrivania, lettino',
  },
  {
    id: 'reumatologo', profilo: 'medico', chi: 'il reumatologo', plurale: 'i reumatologi',
    servizio: re(String.raw`\breumatolog[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\breumatolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bartrit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bfibromialg[a-zA-ZÀ-ÖØ-öø-ɏ]*|\breumat[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bgotta\b|\blupus\b`),
    figura: String.raw`reumatolog[oa]`,
    scena: 'ambulatorio di reumatologia: scrivania, lettino, modello della mano',
  },
  {
    id: 'allergologo', profilo: 'medico', chi: "l'allergologo", plurale: 'gli allergologi',
    servizio: re(String.raw`\ballergolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bprick\s+test`),
    temi: re(String.raw`\ballergolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\ballergi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\brinit[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpollin[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bprick\b`),
    figura: String.raw`allergolog[oa]`,
    scena: 'ambulatorio di allergologia: scrivania, flaconi per i test sulla pelle, lettino',
  },
  {
    id: 'radiologo', profilo: 'medico', chi: 'il medico radiologo', plurale: 'i medici radiologi',
    // Le sole ecografie non dicono che c'è un radiologo: in molti centri le fa
    // il ginecologo o il cardiologo (revisione della PR #54).
    servizio: re(String.raw`\bradiolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\brisonanz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btac\b|\bdiagnostica\s+per\s+immagini|\bmammograf[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmoc\b|\bradiografi[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
    temi: re(String.raw`\becografi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\brisonanz[a-zA-ZÀ-ÖØ-öø-ɏ]*|\btac\b|\bradiografi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmammograf[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmoc\b|\bdiagnostica\s+per\s+immagini`),
    figura: String.raw`radiolog[oa]|ecografista`,
    scena: 'sala di diagnostica per immagini: ecografo, lettino, monitor',
    foto: ['ultrasound room clinic', 'medical imaging equipment'],
  },
  {
    id: 'chinesiologo', profilo: 'personal_trainer', chi: 'il chinesiologo', plurale: 'i chinesiologi',
    servizio: re(String.raw`\bchinesiolog[a-zA-ZÀ-ÖØ-öø-ɏ]*|\battivit[aà]\s+fisica\s+adattata|\bscienze\s+motorie`),
    temi: re(ALLENAMENTO),
    figura: String.raw`chinesiolog[oa]`,
  },
  {
    id: 'personal_trainer', profilo: 'personal_trainer', chi: 'il personal trainer', plurale: 'i personal trainer',
    servizio: re(String.raw`\bpersonal\s+train[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpreparator[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+atletic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\ballenament[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:personalizzat|funzional|individual)[a-zA-ZÀ-ÖØ-öø-ɏ]*`),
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
const AGGETTIVO = String.raw`(?!(?:oculistica|diagnostica|dietetica|ortottica|estetica|ginnastica|genetica|chiropratica)(?![a-zA-ZÀ-ÖØ-öø-ɏ]))(?:(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+-)?[a-zA-ZÀ-ÖØ-öø-ɏ]+(?:ic|iatric)(?:he|[aoei])|sportiv[aoei]|neonatal[ei]|dello\s+sport)(?![a-zA-ZÀ-ÖØ-öø-ɏ])`;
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
const LAVORO_SUO = new RegExp(String.raw`((?:fisioterap|fisiokinesi|osteopat|chiropratic|logopedi|ginnastic|massaggi|massoterap|psicolog|psicoterap|nutrizion|allenament|ecografi)[a-zA-ZÀ-ÖØ-öø-ɏ]*|terapi[ae]\s+manual[ei]|pilates)${CODA}`, 'giu');
// Dopo «riabilitazione» e «rieducazione» la coda non porta un medico
// («Riabilitazione cardiologica»), ma può dire di chi è il lavoro
// («Riabilitazione logopedica»).
const LAVORO_GENERICO = new RegExp(String.raw`((?:riabilitazion|rieducazion)[a-zA-ZÀ-ÖØ-öø-ɏ]*)${CODA}`, 'giu');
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

// Modi di dire e parole del corpo usate per altro («ci sta a cuore», «a occhi
// chiusi», «in piedi», «stringere i denti», «frattura da stress»): si tolgono
// dal tema prima di contare, così non chiamano il cardiologo, l'oculista, il
// podologo, il dentista o lo psicologo. Ogni riga: cosa si toglie e cosa resta.
const m = (s: string) => new RegExp(s, 'giu');
const MODI_DI_DIRE: Array<[RegExp, string]> = [
  // cuore, stomaco, fegato
  [m(String.raw`\b(?:(?:col|con\s+il|il)\s+)?cuore\s+in\s+gola\b`), ' '],
  [m(String.raw`\ba\s+cuore\b(?!\s+aperto)|\b(?:col|con\s+il|nel)\s+cuore\b|\bdi\s+(?:tutto|vero|gran|buon)\s+cuore\b|\b(?:grazie|ringrazi[a-zA-ZÀ-ÖØ-öø-ɏ]*|augur[a-zA-ZÀ-ÖØ-öø-ɏ]*|rid[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+)?di\s+cuore\b|\bcuore\s+(?:pulsante|d['’]\s*oro)\b`), ' '],
  [m(String.raw`\b(?:si\s+chiude|nodo\s+allo|nodo\s+nello|pugno\s+(?:nello|allo)|farfalle\s+nello)\s+(?:lo\s+)?stomaco\b|\ba\s+stomaco\s+(?:vuoto|pieno)\b|\bci\s+vuole\s+(?:uno\s+|lo\s+)?stomaco\b`), ' '],
  [m(String.raw`\b(?:ci\s+vuole|aver[a-zA-ZÀ-ÖØ-öø-ɏ]*|ha|hai)\s+(?:del\s+)?fegato\b|\b(?:mangiar|roder)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+il\s+fegato\b`), ' '],
  [m(String.raw`\bsotto\s+pressione\b|\b(?:far[a-zA-ZÀ-ÖØ-öø-ɏ]*|mett[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+pressione\b`), ' '],
  // occhi, orecchie, naso, gola, bocca, denti
  [m(String.raw`\bocchi\s+(?:chiusi|aperti|bendati)\b|\b(?:chiud[a-zA-ZÀ-ÖØ-öø-ɏ]*|apr[a-zA-ZÀ-ÖØ-öø-ɏ]*|riapr[a-zA-ZÀ-ÖØ-öø-ɏ]*|tien[a-zA-ZÀ-ÖØ-öø-ɏ]*|tener[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+gli\s+occhi\b|\b(?:sotto\s+gli|davanti\s+agli|negli)\s+occhi\b|\bagli\s+occhi\s+d[a-zA-ZÀ-ÖØ-öø-ɏ]*|\ba\s+quattr['’]\s*occhi\b|\b(?:con\s+gli|coi)\s+occhi\s+(?:di|del|dello|della|dei|degli|delle)\b`), ' '],
  [m(String.raw`\b(?:tend[a-zA-ZÀ-ÖØ-öø-ɏ]*|drizz[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+l['’]\s*orecchi[a-zA-ZÀ-ÖØ-öø-ɏ]*|\ba\s+orecchio\b|\borecchi[eo]\s+da\s+mercante\b|\bpulce\s+nell['’]\s*orecchio\b|\btutt['’]\s*orecchi\b`), ' '],
  [m(String.raw`\b(?:inspir|espir|soffi)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+)?(?:dal|col|con\s+il)\s+naso\b|\ba\s+naso\b|\b(?:ficc[a-zA-ZÀ-ÖØ-öø-ɏ]*|mett[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+il\s+naso\b|\bsotto\s+il\s+naso\b`), ' '],
  [m(String.raw`\bnodo\s+(?:alla|in)\s+gola\b|\bacqua\s+alla\s+gola\b|\b(?:fa|fanno|far)\s+gola\b|\bpeccat[oi]\s+di\s+gola\b`), ' '],
  [m(String.raw`\b(?:inspir|espir|soffi)[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+)?(?:dalla|con\s+la)\s+bocca\b|\bin\s+bocca\s+al\s+lupo\b|\bacquolina\s+in\s+bocca\b|\ba\s+bocca\s+asciutta\b|\b(?:rest[a-zA-ZÀ-ÖØ-öø-ɏ]*|rimast[a-zA-ZÀ-ÖØ-öø-ɏ]*|riman[a-zA-ZÀ-ÖØ-öø-ɏ]*|lasci[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+a\s+bocca\s+aperta\b`), ' '],
  [m(String.raw`\bstring[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+i\s+denti\b(?!\s+(?:di\s+notte|nel\s+sonno|mentre\s+dorm[a-zA-ZÀ-ÖØ-öø-ɏ]*|quando\s+dorm[a-zA-ZÀ-ÖØ-öø-ɏ]*))|\ba\s+denti\s+stretti\b|\bal\s+dente\b|\bsotto\s+i\s+denti\b|\bfuori\s+dai\s+denti\b|\bcon\s+le\s+unghie\s+e\s+(?:con\s+)?i\s+denti\b|\bmangiar[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+le\s+unghie\b`), ' '],
  // piedi, calli, pelle, capelli
  [m(String.raw`\bin\s+piedi\b|\ba\s+piedi\b|\b(?:in|sulla|sulle)\s+punt[ae]\s+(?:di|dei)\s+piedi\b|\bdalla\s+testa\s+ai\s+piedi\b|\bsu\s+due\s+piedi\b|\b(?:con\s+i|coi)\s+piedi\s+per\s+terra\b|\b(?:tra|fra)\s+i\s+piedi\b|\bprend[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+piede\b|\ba\s+piede\s+libero\b|\b(?:col|con\s+il)\s+piede\s+(?:giusto|sbagliato)\b|\bpiede\s+(?:sull['’]\s*acceleratore|sul\s+freno|in\s+due\s+(?:scarpe|staffe))\b`), ' '],
  [m(String.raw`\b(?:far[a-zA-ZÀ-ÖØ-öø-ɏ]*|fatto|farci)\s+il\s+callo\b|\btallone\s+d['’]\s*achille\b|\bappend[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+le\s+scarp[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+al\s+chiodo\b`), ' '],
  [m(String.raw`\bpelle\s+d['’]\s*oca\b|\ba\s+fior\s+di\s+pelle\b|\bsulla\s+(?:propria|mia|tua|sua|nostra|vostra|loro)\s+pelle\b|\b(?:sta[a-zA-ZÀ-ÖØ-öø-ɏ]*|stare)\s+nella\s+pelle\b|\b(?:senti[a-zA-ZÀ-ÖØ-öø-ɏ]*|capi[a-zA-ZÀ-ÖØ-öø-ɏ]*|percepi[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+a\s+pelle\b|\bpelle\s+e\s+ossa\b|\bsalv[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+la\s+pelle\b`), ' '],
  [m(String.raw`\b(?:fin\s+)?sopra\s+i\s+capelli\b|\bper\s+i\s+capelli\b|\bmani\s+nei\s+capelli\b`), ' '],
  // collo, spalle, gomito, polso, strappo
  [m(String.raw`\blasci[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+['’]?\s*){0,4}?alle\s+spalle\b|\bvolt[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+le\s+spalle\b|\bspalla\s+a\s+spalla\b|\b(?:anni|mesi|esperienza)\s+alle\s+spalle\b|\bolio\s+di\s+gomito\b|\bgomito\s+a\s+gomito\b|\bpolso\s+della\s+situazione\b|\bstrapp[oi]\s+all[ae]\s+regol[ae]\b`), ' '],
  // memoria, bambini, vene, polmoni, allergie, esami
  [m(String.raw`\ba\s+memoria\b|\bin\s+memoria\b|\b(?:corpo|muscol[oi]|tessut[oi])\s+(?:ha|hanno)\s+(?:una\s+)?memoria\b|\bcome\s+(?:un\s+|dei\s+)?bambin[oi]\b|\bda\s+bambin[oiae]\b`), ' '],
  [m(String.raw`\b(?:sport|passione|musica|calcio|corsa|danza)\s+nelle\s+vene\b|\bin\s+circolazione\b|\ba\s+pieni\s+polmoni\b`), ' '],
  // «allergico alla palestra»: resta la palestra, non l'allergia
  [m(String.raw`\ballergic[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:alla|allo|all['’]|al|ai|alle|agli)\s*(palestra|sport|allenament[a-zA-ZÀ-ÖØ-öø-ɏ]*|moviment[a-zA-ZÀ-ÖØ-öø-ɏ]*|fatica|sudore|attivit[àa]\s+fisica|esercizi[a-zA-ZÀ-ÖØ-öø-ɏ]*|diet[ae]|sveglia)\b`), '$1'],
  [m(String.raw`\bcassa\s+di\s+risonanza\b|(?:\b(?:entr[a-zA-ZÀ-ÖØ-öø-ɏ]*|sono|va[a-zA-ZÀ-ÖØ-öø-ɏ]*|mett[a-zA-ZÀ-ÖØ-öø-ɏ]*)|è)\s+in\s+risonanza\b(?!\s+magnetic)|\b(?:grande|ampia|molta|tanta|poca|vasta)\s+risonanza\b|\btic[\s-]?tac\b|\blupus\s+in\s+fabula\b`), ' '],
  // parto (verbo), voce, coppia, panico, lutto, pensieri
  [m(String.raw`\b(?:io|dove|come|quando|se|non|ora|adesso|poi|oggi|domani|qui)\s+parto\b|\bparto\s+(?:sempre|subito|dall[ae]\s+basi|da\s+(?:zero|capo|qui|sol[oa])|dal\s+presupposto)\b`), ' '],
  [m(String.raw`\b(?:a|ad\s+alta|a\s+bassa|a\s+gran|a\s+mezza)\s+voce\b|\b(?:dar[a-zA-ZÀ-ÖØ-öø-ɏ]*|dà|dai|diamo|date|danno)\s+voce\b|\bpass[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:la\s+)?voce\b|\bvoc[ei]\s+(?:di\s+corridoio|in\s+capitolo|fuori\s+dal\s+coro)\b|\bvoce\s+del\s+(?:tuo\s+|nostro\s+|proprio\s+|suo\s+)?corpo\b|\bvoce\s+(?:dei|degli|delle)\s+(?:pazienti|esperti|specialisti|protagonisti)\b`), ' '],
  [m(String.raw`\b(?:esercizi[a-zA-ZÀ-ÖØ-öø-ɏ]*|allenament[a-zA-ZÀ-ÖØ-öø-ɏ]*|allenar[a-zA-ZÀ-ÖØ-öø-ɏ]*|lavor[a-zA-ZÀ-ÖØ-öø-ɏ]*|stretching|ginnastica|corsa|camminat[a-zA-ZÀ-ÖØ-öø-ɏ]*|workout|da\s+fare)\s+(?:[a-zA-ZÀ-ÖØ-öø-ɏ]+\s+){0,2}in\s+coppia\b|\b(?:una\s+)?coppi[ae]\s+di\s+(?:manubri|pesi|elastici|esercizi|forze|muscoli|bastoni|cuscini)\b`), ' '],
  [m(String.raw`\b(?:niente|senza|nessun)\s+panico\b|\bnon\s+(?:andare|entrare|farti\s+prendere|farsi\s+prendere)\s+(?:nel|in|dal)\s+panico\b|\b(?:chius[oaie]\s+|chiusura\s+)?per\s+lutto\b|\bsenza\s+pensieri\b|\bun\s+(?:piccolo\s+)?pensiero\s+per\b`), ' '],
  // forza, chili, pranzo, muscoli agonisti
  [m(String.raw`\bper\s+forza\b|\ba\s+forza\s+di\b|\bforza\s+(?:di\s+volont[àa]|maggiore|d['’]\s*animo|dell['’]\s*abitudine|della\s+natura)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|\bpunt[oi]\s+di\s+forza\b|\bforza(?=\s*!)`), ' '],
  [m(String.raw`\bda\s+(?:\d+(?:[.,]\d+)?|un|mezzo|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)\s+(?:chil[oi]|kg)\b|\bpausa\s+pranzo\b|\bcibo\s+per\s+(?:la\s+mente|l['’]\s*anima|il\s+cervello)\b`), ' '],
  [m(String.raw`\b(?:muscol[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+)?agonist[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+e(?:d)?\s+antagonist[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bmuscol[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+agonist[a-zA-ZÀ-ÖØ-öø-ɏ]*`), ' '],
  // «frattura da stress», «test da stress»: resta la frattura, non lo stress
  [m(String.raw`\b(frattur[a-zA-ZÀ-ÖØ-öø-ɏ]*|lesion[a-zA-ZÀ-ÖØ-öø-ɏ]*|test|prova|reazion[a-zA-ZÀ-ÖØ-öø-ɏ]*)\s+da\s+stress\b`), '$1'],
];
export function senzaModiDiDire(tema: string): string {
  let t = tema;
  for (const [cosa, con] of MODI_DI_DIRE) t = t.replace(cosa, con);
  return t;
}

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
  const t = senzaModiDiDire(String(tema ?? ''));
  if (!t.trim()) return null;
  let scelto: Specialista | null = null;
  let massimo = 0;
  for (const s of specialistiDelKit(servizi, centro)) {
    // Nominato per nome nel tema («visita cardiologica», «il nostro osteopata»): vale doppio.
    const n = quante(s.temi, t) + (new RegExp(`(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:${s.figura})(?![a-zA-ZÀ-ÖØ-öø-ɏ])`, 'iu').test(t) ? 2 : 0);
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
 * Vero se nel centro c'è chi lavora sul movimento (fisioterapia, osteopatia,
 * chiropratica, chinesiologia, allenamento) o se il Kit non dice i servizi.
 * Lì il Mini Esercizio delle storie tiene sempre la frase di cautela, come
 * prima della revisione 15, qualunque sia l'argomento del lotto: un esercizio
 * di movimento può uscire anche su un tema del cardiologo.
 */
export function centroDaMovimento(servizi: unknown): boolean {
  if (vociDeiServizi(servizi).length === 0) return true;
  return specialistiDelKit(servizi, true).some((s) => DEL_MOVIMENTO.indexOf(s.profilo) !== -1);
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
