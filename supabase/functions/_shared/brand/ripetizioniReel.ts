// Gli script di oggi contro quelli già in Archivio: stessa spiegazione, stesso
// paragone. File PURO, specchiato in
// supabase/functions/_shared/brand/ripetizioniReel.ts (vedi mirrorSync.test).
//
// Prova dal vivo del 16/12/2026, PR #61: dentro un lotto i doppioni erano
// zero, ma fra un lotto e l'altro sullo stesso tema tornavano le stesse cose:
// «come sfogliare le pagine di un libro» in quattro script, le luci spente in
// tre. Nessuno lo diceva, perché il confronto con l'Archivio guarda titoli e
// aperture, e quello sulla stessa spiegazione solo gli script del lotto.

const VUOTE = new Set(['come', 'sono', 'della', 'delle', 'dello', 'degli', 'dalla', 'dalle', 'dallo', 'nella', 'nelle', 'nello', 'sulla', 'sulle', 'sullo', 'alla', 'alle', 'allo', 'agli', 'dell', 'nell', 'sull', 'dall', 'quel', 'quella', 'quello', 'questa', 'questo', 'queste', 'questi', 'anche', 'ogni', 'tutto', 'tutta', 'tutti', 'tutte', 'senza', 'cosi', 'perche', 'quando', 'mentre', 'prima', 'dopo', 'molto', 'proprio', 'essere', 'fare', 'hanno', 'viene', 'vengono', 'ogni', 'invece', 'soltanto', 'solo', 'permette', 'serve', 'davvero', 'centro', 'studio', 'motivo', 'cosa', 'cose', 'durante']);

function radici(s: unknown): string[] {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !VUOTE.has(w))
    // «Spengono» e «spegne», «scelgono» e «scegli»: lo stesso verbo.
    .map((w) => w.replace(/^speng/, 'spegn').replace(/^scelg/, 'scegl').replace(/^tolg/, 'togl').slice(0, 5));
}

// ── I paragoni ──

// «È come…», «funziona come…», «proprio come…», «come se…», «come una torcia»:
// non «come si svolge», «come prepararti», «strumenti come la sonda».
const PARAGONE = /(?:(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:è|sono|era|funzion[a-zA-ZÀ-ÖØ-öø-ɏ]*|agis[a-zA-ZÀ-ÖØ-öø-ɏ]*|lavora|si\s+comporta|proprio|quasi|esattamente|un\s+po['’])\s+come\s+|[,:;]\s*come\s+(?=(?:un|una|uno|se|quando|al)(?![a-zA-ZÀ-ÖØ-öø-ɏ])|un['’]|quell)|(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])come\s+(?=(?:se|quando)\s))([^.!?:;\n]{4,160})/giu;
// «È come ti dicevo», «funziona come si deve»: non dicono a cosa somiglia.
const NON_PARAGONE = /^(?:si|ti|ci|vi|mi|sempre|previsto|prima|sopra|detto|già)(?![a-zA-ZÀ-ÖØ-öø-ɏ])/iu;

/** A cosa lo script paragona quello che spiega («sfogliare le pagine di un libro»). */
export function paragoniDi(testo: unknown): string[] {
  const out: string[] = [];
  for (const m of String(testo ?? '').matchAll(PARAGONE)) {
    const a = m[1].trim();
    if (!NON_PARAGONE.test(a) && radici(a).length > 0) out.push(a);
  }
  return out;
}

/** Le parole dell'immagine: la prima parte del paragone, prima della spiegazione. */
function parolePerConfronto(p: string): string[] {
  return [...new Set(radici(p.split(/,|\s(?:che|dove|per|così|mentre|invece|senza)\s/iu)[0]))].slice(0, 6);
}

/** «Come una torcia che illumina l'interno» e «come illuminare una stanza buia con una torcia». */
export function stessoParagone(a: string, b: string): boolean {
  const A = parolePerConfronto(a);
  const B = parolePerConfronto(b);
  if (!A.length || !B.length) return false;
  const comuni = A.filter((w) => B.includes(w)).length;
  return comuni >= 2 || (comuni === 1 && Math.min(A.length, B.length) <= 2);
}

/** Un paragone corto da nominare in un avviso: «sfogliare le pagine di un libro». */
export function paragoneCorto(p: string): string {
  const w = p.split(/,|\s(?:che|dove|per|così|mentre|invece)\s/iu)[0].trim().split(/\s+/).slice(0, 9).join(' ');
  return w.replace(/[\s,]+$/u, '');
}

// ── I reel in Archivio ──

export interface ReelInArchivio {
  titolo: string;
  quando: string;
  /** La richiesta da cui è nato. */
  tema: string;
  /** Gancio, risposta e spiegazione: quello che il reel racconta. */
  racconto: string;
  paragoni: string[];
}

/** I reel salvati (title, topic, content_text, created_at), dal più recente. */
export function reelInArchivio(righe: { title?: unknown; topic?: unknown; content_text?: unknown; created_at?: unknown }[] | null | undefined): ReelInArchivio[] {
  return (Array.isArray(righe) ? righe : []).map((r) => {
    const detto: Record<string, string> = {};
    for (const b of String(r?.content_text ?? '').split(/\n\nCAPTION\n/)[0].split(/\n\s*\n/)) {
      const [nome, frase] = b.trim().split('\n');
      if (nome && frase) detto[nome.replace(/\s*\(.*$/, '').trim().toUpperCase()] = frase.trim();
    }
    const racconto = ['GANCIO', 'RISPOSTA', 'SPIEGAZIONE'].map((n) => detto[n] || '').filter(Boolean).join(' ');
    const data = typeof r?.created_at === 'string' ? r.created_at.slice(0, 10).split('-').reverse().join('/') : '';
    return {
      titolo: String(r?.title ?? '').trim(),
      quando: data ? `del ${data}` : 'recente',
      tema: String(r?.topic ?? '').trim(),
      racconto,
      paragoni: paragoniDi(racconto),
    };
  }).filter((r) => r.racconto.length > 0);
}

function stessoTema(a: string, b: string): boolean {
  const A = new Set(radici(a));
  const B = new Set(radici(b));
  if (!A.size || !B.size) return false;
  return [...A].filter((w) => B.has(w)).length / Math.min(A.size, B.size) >= 0.5;
}

// Le parole che sullo stesso tema dicono tutti («sonda», «immagini») contano
// poco, quelle rare («sfogliare», «spegnere») molto. Misurato sui 54 script
// delle due prove sull'ecografia: sopra la soglia solo ripetizioni vere.
const SOGLIA = 0.22;
/** Con pochi reel sullo stesso tema non si sa ancora quali parole dicono tutti. */
const POCHI = 5;
const SOGLIA_CON_POCHI = 0.34;
/** Due titoli con almeno due parole rare in comune («spegnere», «luci») parlano della stessa cosa. */
const SOGLIA_TITOLI = 0.45;

/**
 * I reel dello stesso tema che raccontano già la stessa cosa, dal più simile.
 * Vale sia per uno script sia per un angolo (titolo, idea, perché).
 */
export function giaRaccontato(nuovo: { titolo?: unknown; racconto: unknown }, archivio: ReelInArchivio[], opz: { tema: string; massimo?: number }): ReelInArchivio[] {
  const lista = (Array.isArray(archivio) ? archivio : []).filter((a) => !a.tema || stessoTema(a.tema, opz.tema));
  if (!lista.length) return [];
  const soglia = lista.length < POCHI ? SOGLIA_CON_POCHI : SOGLIA;
  const racconti = somiglianze(`${nuovo.titolo ?? ''} ${nuovo.racconto ?? ''}`, lista.map((a) => `${a.titolo} ${a.racconto}`));
  const titoli = somiglianze(String(nuovo.titolo ?? ''), lista.map((a) => a.titolo));
  return lista
    .map((a, i) => ({ a, racconto: racconti[i], titolo: titoli[i] }))
    .filter((x) => (x.racconto.comuni >= 4 && x.racconto.quanto >= soglia) || (x.titolo.comuni >= 2 && x.titolo.quanto >= SOGLIA_TITOLI))
    .sort((x, y) => Math.max(y.racconto.quanto / soglia, y.titolo.quanto / SOGLIA_TITOLI) - Math.max(x.racconto.quanto / soglia, x.titolo.quanto / SOGLIA_TITOLI))
    .slice(0, opz.massimo ?? 2)
    .map((x) => x.a);
}

/** Quanto `nuovo` somiglia a ognuno degli altri testi (da 0 a 1), contando di più le parole che gli altri non usano. */
function somiglianze(nuovo: string, altri: string[]): { quanto: number; comuni: number }[] {
  const mie = new Set(radici(nuovo));
  const insiemi = altri.map((t) => new Set(radici(t)));
  const inQuanti = new Map<string, number>();
  for (const s of [mie, ...insiemi]) for (const w of s) inQuanti.set(w, (inQuanti.get(w) || 0) + 1);
  const peso = (w: string) => Math.log((altri.length + 2) / (inQuanti.get(w) || 1)) ** 2;
  const lungo = (s: Set<string>) => Math.sqrt([...s].reduce((n, w) => n + peso(w), 0));
  const io = lungo(mie);
  return insiemi.map((s) => {
    const comuni = [...mie].filter((w) => s.has(w));
    return { comuni: comuni.length, quanto: comuni.reduce((n, w) => n + peso(w), 0) / (io * lungo(s) || 1) };
  });
}

/** I paragoni di `testo` già usati in un reel dell'Archivio o in un altro script del lotto. */
export function paragoniGiaUsati(testo: unknown, archivio: ReelInArchivio[], altri: string[] = []): { paragone: string; dove: string }[] {
  const out: { paragone: string; dove: string }[] = [];
  for (const p of paragoniDi(testo)) {
    const reel = (Array.isArray(archivio) ? archivio : []).find((r) => r.paragoni.some((q) => stessoParagone(p, q)));
    if (reel) out.push({ paragone: p, dove: `nel reel «${reel.titolo}» ${reel.quando}` });
    else if (altri.some((t) => paragoniDi(t).some((q) => stessoParagone(p, q)))) out.push({ paragone: p, dove: 'in un altro script del lotto' });
  }
  return out;
}

// ── Gli angoli di un lotto ──

/**
 * Gli angoli proposti dal modello, prima quelli nuovi: chi racconta la stessa
 * cosa di un reel già in Archivio finisce in fondo e si usa solo se gli altri
 * non bastano. Ne chiediamo qualcuno in più apposta. Il paragone già usato si
 * toglie, l'angolo resta.
 */
export function angoliNuovi(raw: unknown, quanti: number, archivio: ReelInArchivio[], opz: { tema: string }): { angoli: Record<string, unknown>[]; ripetuti: number } {
  const lista = (Array.isArray(raw) ? raw : []).filter((a): a is Record<string, unknown> => !!a && typeof a === 'object' && !Array.isArray(a));
  const giusti: Record<string, unknown>[] = [];
  const ripetuti: Record<string, unknown>[] = [];
  for (const a of lista) {
    const immagine = typeof a.immagine === 'string' ? a.immagine.trim() : '';
    const usata = !!immagine && archivio.some((r) => r.paragoni.some((q) => stessoParagone(immagine, q)));
    const pulito = usata ? { ...a, immagine: '' } : a;
    const uguale = giaRaccontato({ titolo: a.titolo, racconto: [a.gancio, a.idea, a.perche].filter((x) => typeof x === 'string').join(' ') }, archivio, { tema: opz.tema, massimo: 1 });
    (uguale.length ? ripetuti : giusti).push(pulito);
  }
  return { angoli: [...giusti, ...ripetuti], ripetuti: Math.max(0, quanti - giusti.length) };
}

/** I paragoni degli ultimi reel, senza doppioni, da non riprendere. */
export function paragoniUsati(archivio: ReelInArchivio[], massimo = 12): string[] {
  const out: string[] = [];
  for (const p of (Array.isArray(archivio) ? archivio : []).flatMap((r) => r.paragoni)) {
    if (out.length >= massimo) break;
    if (!out.some((q) => stessoParagone(p, q))) out.push(p);
  }
  return out.map(paragoneCorto);
}

/** Per il prompt: i reel già fatti sullo stesso tema e i paragoni già usati. Vuoto se non ce ne sono. */
export function regolaReelGiaFatti(archivio: ReelInArchivio[], tema: string): string {
  const stessi = (Array.isArray(archivio) ? archivio : []).filter((r) => !r.tema || stessoTema(r.tema, tema)).slice(0, 20);
  const usati = paragoniUsati(archivio);
  if (!stessi.length && !usati.length) return '';
  return [
    stessi.length ? `=== REEL GIÀ FATTI SU QUESTO TEMA (chi segue il profilo li ha già visti) ===
${stessi.map((r) => `- ${r.titolo}`).join('\n')}
- Non raccontare di nuovo la stessa cosa di uno di questi, nemmeno con un titolo diverso: scegli un altro momento, un altro dubbio, un'altra cosa vera.` : '',
    usati.length ? `PARAGONI GIÀ USATI nei reel di prima, da non riprendere nemmeno con altre parole: ${usati.map((p) => `«${p}»`).join(', ')}.` : '',
  ].filter(Boolean).join('\n');
}
