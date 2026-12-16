// Professionisti e servizi dello studio nei testi generati (revisione v7,
// 08/12/2026).
//
// Due difetti dello stesso giro di prove:
// - uno studio con la nutrizione fra i servizi del Kit scriveva «Per la dieta
//   serve il nutrizionista» e «Affidati a un nutrizionista», come se il
//   nutrizionista non lavorasse lì;
// - la copertina «L'errore di rilassare la schiena bloccata» usciva in uno
//   studio che offre massoterapia.
//
// Quali servizi ha lo studio e quali frasi sbagliano lo decide il semaforo
// (professionistaDiFuori, serviziInCattivaLuce, regolaCampoDelloStudio in
// semaforo.ts): qui non c'è un secondo riconoscitore dei servizi. Qui ci sono
// la correzione in codice delle frasi già segnalate e la regola per i prompt
// con l'elenco dei servizi del Kit.
//
// Modulo puro, senza dipendenze. Lo specchio in
// supabase/functions/_shared/brand/serviziDelloStudio.ts è identico
// (src/lib/brand/__tests__/mirrorSync.test.ts).

/** «del nostro studio» (noi) o «dello studio» (io); «del centro», «della palestra». */
export function delloStudio(luogo: string, io: boolean): string {
  const l = String(luogo || 'studio').trim() || 'studio';
  if (l === 'palestra') return io ? 'della palestra' : 'della nostra palestra';
  if (io) return l === 'centro' ? 'del centro' : `dello ${l}`;
  return `del nostro ${l}`;
}

// Le figure al singolare che lo studio può avere dentro.
const FIGURE = String.raw`biolog[oa]\s+nutrizionista|nutrizionista|dietista|dietolog[oa]|psicoterapeuta|psicolog[oa]`;
// «uno specialista della nutrizione», «un esperto di alimentazione».
const MATERIE: Array<[string, string]> = [
  [String.raw`(?:nutrizione|alimentazione|dieta)`, 'nutrizionista'],
  [String.raw`(?:psicologia|salute\s+mentale)`, 'psicologo'],
];
// Davanti a «essere» o «fare» la figura è un mestiere in generale («non sono
// un nutrizionista»): non si tocca.
const PRIMA_NO = String.raw`(?<!(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:sono|sei|siamo|siete|è|e'|essere|faccio|fai|fa|fare|diventare|diventa)\s+)`;
// Già detto dentro lo studio.
const GIA_DENTRO = String.raw`(?!\s*,?\s*(?:del(?:lo|la)?\s+(?:nostr[oa]\s+|mi[oa]\s+)?(?:studio|centro|palestra|poliambulatorio|ambulatorio|team|équipe|equipe)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|dell'(?:ambulatorio|équipe|equipe)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|che\s+lavora\s+(?:con\s+(?:noi|me)|qui|nello|nel)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|in\s+studio(?![a-zA-ZÀ-ÖØ-öø-ɏ])|qui(?![a-zA-ZÀ-ÖØ-öø-ɏ])|da\s+noi(?![a-zA-ZÀ-ÖØ-öø-ɏ])))`;

// Le forme: davanti a consonante (il), a «ps, gn, z, s + consonante» (lo), al
// femminile (la) e davanti a vocale (l'). Revisione 15: con l'osteopata,
// l'ortopedico e l'ostetrica serve anche l'ultima.
const PREPOSIZIONI: Record<string, [string, string, string, string]> = {
  '': ['il', 'lo', 'la', "l'"],
  a: ['al', 'allo', 'alla', "all'"],
  ad: ['al', 'allo', 'alla', "all'"],
  da: ['dal', 'dallo', 'dalla', "dall'"],
  di: ['del', 'dello', 'della', "dell'"],
  su: ['sul', 'sullo', 'sulla', "sull'"],
  con: ['con il', 'con lo', 'con la', "con l'"],
  per: ['per il', 'per lo', 'per la', "per l'"],
};
const ARTICOLATE: Record<string, string> = {
  il: '', lo: '', la: '', al: 'a', allo: 'a', alla: 'a', dal: 'da', dallo: 'da', dalla: 'da',
  del: 'di', dello: 'di', della: 'di', sul: 'su', sullo: 'su', sulla: 'su', col: 'con',
  l: '', all: 'a', dall: 'da', dell: 'di', sull: 'su',
};
// Gli articoli e le preposizioni davanti alla figura, anche con l'apostrofo.
const UN = String.raw`(un['’]\s*|(?:un|uno|una)\s+)`;
const IL = String.raw`((?:il|lo|la|al|allo|alla|dal|dallo|dalla|del|dello|della|sul|sullo|sulla|col)\s+|(?:l|all|dall|dell|sull)['’]\s*)`;
const soloLettere = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

function conArticolo(prep: string, figura: string, femminile: boolean): string {
  const forme = PREPOSIZIONI[prep.toLowerCase()] || PREPOSIZIONI[''];
  if (/^[aeiouàèéìòù]/i.test(figura)) return `${forme[3]}${figura}`;
  const lo = /^(?:ps|pn|gn|z|x|s[^aeiouàèéìòù])/i.test(figura);
  return `${femminile ? forme[2] : lo ? forme[1] : forme[0]} ${figura}`;
}

function comeIlPrimo(originale: string, nuovo: string): string {
  return /^\p{Lu}/u.test(originale) ? nuovo.charAt(0).toLocaleUpperCase('it') + nuovo.slice(1) : nuovo;
}

type Passo = [RegExp, (m: string, g: string[]) => string];

function passi(suffisso: string, figure: string = FIGURE): Passo[] {
  const fuori: Passo[] = MATERIE.map(([materia, figura]) => [
    new RegExp(String.raw`${PRIMA_NO}(?<![a-zA-ZÀ-ÖØ-öø-ɏ])(?:(a|ad|da|di|con|per|su)\s+)?(?:un|uno|una)\s+(?:specialista|esperto|esperta|professionista)\s+(?:della\s+|dell'|di\s+|in\s+)${materia}(?![a-zA-ZÀ-ÖØ-öø-ɏ])`, 'giu'),
    (m, g) => comeIlPrimo(m, `${conArticolo(g[0] || '', figura, false)} ${suffisso}`),
  ]);
  return [
    ...fuori,
    // «a un nutrizionista», «da una dietista»
    [new RegExp(String.raw`${PRIMA_NO}(?<![a-zA-ZÀ-ÖØ-öø-ɏ])(a|ad|da|di|con|per|su)\s+${UN}(${figure})(?![a-zA-ZÀ-ÖØ-öø-ɏ])${GIA_DENTRO}`, 'giu'),
      (m, g) => comeIlPrimo(m, `${conArticolo(g[0], g[2].toLowerCase(), soloLettere(g[1]) === 'una')} ${suffisso}`)],
    // «un nutrizionista», «una psicologa»
    [new RegExp(String.raw`${PRIMA_NO}(?<![a-zA-ZÀ-ÖØ-öø-ɏ])${UN}(${figure})(?![a-zA-ZÀ-ÖØ-öø-ɏ])${GIA_DENTRO}`, 'giu'),
      (m, g) => comeIlPrimo(m, `${conArticolo('', g[1].toLowerCase(), soloLettere(g[0]) === 'una')} ${suffisso}`)],
    // «il nutrizionista», «dal dietologo», «col nutrizionista»
    [new RegExp(String.raw`${PRIMA_NO}(?<![a-zA-ZÀ-ÖØ-öø-ɏ])${IL}(${figure})(?![a-zA-ZÀ-ÖØ-öø-ɏ])${GIA_DENTRO}`, 'giu'),
      (m, g) => comeIlPrimo(m, `${conArticolo(ARTICOLATE[soloLettere(g[0])] ?? '', g[1].toLowerCase(), /a$/.test(soloLettere(g[0])))} ${suffisso}`)],
  ];
}

/**
 * Porta dentro lo studio il professionista di una frase: «Affidati a un
 * nutrizionista» → «Affidati al nutrizionista del nostro studio»; «Per la
 * dieta serve il nutrizionista» → «… serve il nutrizionista del nostro
 * studio». Da usare solo sulle frasi che il semaforo ha segnalato
 * (professionistaDiFuori), cioè quando lo studio ha quel servizio nel Kit.
 * `figure` (revisione 15) sono le altre figure che lo studio o il centro ha
 * dentro, come alternativa di regex («cardiolog[oa]|ortopedic[oa]»): si
 * aggiungono al nutrizionista e allo psicologo.
 */
export function fraseAlloStudio(frase: string, suffisso: string, figure?: string): string {
  let t = String(frase ?? '');
  const tutte = String(figure || '').trim() ? `${FIGURE}|${figure}` : FIGURE;
  for (const [re, f] of passi(suffisso, tutte)) {
    t = t.replace(re, (m: string, ...resto: unknown[]) => {
      // I gruppi vengono prima della posizione (un numero) nel testo.
      const fine = resto.findIndex((x) => typeof x === 'number');
      return f(m, resto.slice(0, fine).map((x) => (typeof x === 'string' ? x : '')));
    });
  }
  return t;
}

export interface CambioDiFrase { da: string; a: string }

/**
 * Nel testo, le frasi indicate portate dentro lo studio. Restituisce il testo
 * e i cambi fatti (per dirli a chi pubblica).
 */
export function frasiAlloStudio(testo: string, frasi: string[], suffisso: string, figure?: string): { testo: string; cambi: CambioDiFrase[] } {
  let t = String(testo ?? '');
  const cambi: CambioDiFrase[] = [];
  for (const f of [...new Set((frasi || []).map((x) => String(x || '').trim()).filter(Boolean))]) {
    if (!t.includes(f)) continue;
    const nuova = fraseAlloStudio(f, suffisso, figure);
    if (nuova === f) continue;
    t = t.split(f).join(nuova);
    cambi.push({ da: f, a: nuova });
  }
  return { testo: t, cambi };
}

/**
 * Riga del prompt: i servizi dello studio non sono mai l'errore. Vuota senza
 * servizi. Con `opz` (revisione 15) nomina il luogo di chi pubblica e, per chi
 * non lavora sul movimento, toglie gli esempi del massaggio.
 */
export function regolaServiziDelloStudio(servizi: unknown, opz?: { luogo?: string; movimento?: boolean }): string {
  const elenco = (Array.isArray(servizi) ? servizi : []).map((x) => String(x ?? '').trim()).filter(Boolean);
  if (elenco.length === 0) return '';
  const l = String(opz?.luogo || 'studio').trim() || 'studio';
  if (opz && (l !== 'studio' || opz.movimento === false)) {
    const del = delloStudio(l, true);
    const il = l === 'palestra' ? 'La palestra' : l === 'centro' ? 'Il centro' : 'Lo studio';
    const cosaFa = opz.movimento === false ? '' : ' (massaggio, rilassare i muscoli, calore, manipolazione…)';
    const esempio = opz.movimento === false ? '' : ' («il massaggio aiuta, e insieme serve il movimento»)';
    return `=== I SERVIZI ${del.toLocaleUpperCase('it')} NON SONO MAI L'ERRORE ===
${il} offre: ${elenco.join(' · ')}.
- Mai presentare uno di questi servizi, o quello che fa${cosaFa}, come un errore, inutile, dannoso o una perdita di tempo: né in copertina, né nel testo, né nella caption.
- Se il format chiede un errore o un mito da ribaltare, l'errore è un'abitudine di chi legge (aspettare, rimandare, fare da solo), mai un servizio ${del}.
- Si può dire cosa un servizio fa dentro il percorso${esempio}, mai che non serve.`;
  }
  return `=== I SERVIZI DELLO STUDIO NON SONO MAI L'ERRORE ===
Lo studio offre: ${elenco.join(' · ')}.
- Mai presentare uno di questi servizi, o quello che fa (massaggio, rilassare i muscoli, calore, manipolazione…), come un errore, inutile, dannoso o una perdita di tempo: né in copertina, né nel testo, né nella caption.
- Se il format chiede un errore o un mito da ribaltare, l'errore è un'abitudine di chi legge (stare fermo, aspettare, fare da solo), mai un servizio dello studio.
- Si può dire cosa un servizio fa dentro il percorso («il massaggio aiuta, e insieme serve il movimento»), mai che non serve.`;
}
