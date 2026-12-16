// Pulizia dell'analisi competitor prima che la veda il cliente.
// Specchio byte-identico in supabase/functions/_shared/brand/: la usa
// analyze-competitors sulle analisi nuove e CompetitorAnalysis.tsx su
// quelle già salvate.
//
// Il 18/11 il reparto social ha visto «Frequenza: non deducibile dai dati
// forniti»: al modello non arrivavano le date dei post. Ora la frequenza
// si calcola qui dalle date vere, e se non si può la riga non c'è.

import { filtraIdee, ideaDaScartare, temaFuoriDaiServizi, type KitPerIdee } from './ideeSicure.ts';
import { coseDelBrandTrovate } from './metodoCopy.ts';
import { FUORI_NICCHIA, fuoriNicchia } from './virali.ts';
import { specialistiDelKit } from './specialisti.ts';

/**
 * Frasi con cui il modello dice che un dato manca («non deducibile dai dati
 * forniti», «non determinabile», «dati insufficienti», «N/D»). Davanti al
 * cliente non si mostrano: il campo sparisce.
 */
const MANCA_IL_DATO = [
  /\bnon\s+(?:è\s+|sono\s+|risulta\s+|risultano\s+)?(?:deducibil|determinabil|calcolabil|rilevabil|stimabil|quantificabil|valutabil|desumibil)\w*/i,
  /\bimpossibile\s+(?:da\s+)?(?:dedurre|determinare|stabilire|calcolare|stimare|valutare)\b/i,
  /\bdati\s+(?:insufficienti|non\s+sufficienti|mancanti|non\s+disponibili)\b/i,
  /\bnon\s+(?:emerge|si\s+evince|si\s+può\s+dire)\w*\s+dai\s+dati\b/i,
  /^\s*(?:n\/?d|n\.\s?d\.?|non\s+disponibile|non\s+specificat[oa]|non\s+indicat[oa]|sconosciut[oa])\s*\.?\s*$/i,
];

// Oltre questa lunghezza il testo dice anche altro (es. il riassunto): si tiene.
const LUNGHEZZA_CAMPO_CORTO = 160;

/** true se il valore è solo un «non si può dire» del modello. */
export function nonDeducibile(v: unknown): boolean {
  if (typeof v !== 'string') return false;
  const t = v.trim();
  if (!t || t.length > LUNGHEZZA_CAMPO_CORTO) return false;
  return MANCA_IL_DATO.some((re) => re.test(t));
}

/** Copia dell'analisi senza i campi e le voci «non deducibile». */
export function togliNonDeducibili<T>(x: T): T {
  if (Array.isArray(x)) {
    return x.filter((v) => !nonDeducibile(v)).map((v) => togliNonDeducibili(v)) as unknown as T;
  }
  if (x && typeof x === 'object') {
    const fuori: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
      if (nonDeducibile(v)) continue;
      fuori[k] = togliNonDeducibili(v);
    }
    return fuori as T;
  }
  return x;
}

/**
 * Frequenza di pubblicazione dalle date vere dei contenuti, in italiano
 * semplice («circa 3 post a settimana»). Usa la distanza mediana fra un
 * contenuto e il successivo, così un post fissato in alto di due anni fa
 * non la falsa. Con meno di 3 date restituisce null: la riga non si mostra.
 */
export function frequenzaDaDate(date: Array<string | null | undefined>, cosa = 'post'): string | null {
  const tempi = [...new Set(
    date.filter((d): d is string => typeof d === 'string' && d.trim() !== '')
      .map((d) => new Date(d).getTime())
      .filter((t) => !isNaN(t)),
  )].sort((a, b) => b - a);
  if (tempi.length < 3) return null;
  const distanze = tempi.slice(1).map((t, i) => (tempi[i] - t) / 86_400_000).sort((a, b) => a - b);
  const mezzo = Math.floor(distanze.length / 2);
  const mediana = distanze.length % 2 ? distanze[mezzo] : (distanze[mezzo - 1] + distanze[mezzo]) / 2;
  const aSettimana = 7 / Math.max(mediana, 1 / 24);
  if (aSettimana > 10) return `più di un ${cosa} al giorno`;
  if (aSettimana >= 6) return `circa un ${cosa} al giorno`;
  if (aSettimana >= 1.5) return `circa ${Math.round(aSettimana)} ${cosa} a settimana`;
  if (aSettimana >= 0.75) return `circa un ${cosa} a settimana`;
  const alMese = (aSettimana * 30) / 7;
  if (alMese >= 1.5) return `circa ${Math.round(alMese)} ${cosa} al mese`;
  if (alMese >= 0.75) return `circa un ${cosa} al mese`;
  return `meno di un ${cosa} al mese`;
}

// ── Revisione v4 del reparto social (27/11/2026) ─────────────────────────
//   - il punteggio su 100 non si sa da dove venga: al suo posto due numeri
//     veri (visualizzazioni o like medi, e frequenza);
//   - punti di forza e deboli su storie, bio, grafica o risposte ai
//     commenti, che non si leggono: si tengono solo quelli sui post letti;
//   - idee e opportunità con storie di successo, metodo proprietario,
//     marchi di cuscini: stesso filtro dei Trend.


/** I numeri letti davvero sui post, calcolati dalla funzione (non dal modello). */
export type NumeriLetti = {
  post_letti: number;
  views_medie: number | null;
  like_medi: number | null;
  commenti_medi: number | null;
  frequenza: string | null;
};

type Post = { views?: number | null; likes?: number | null; comments?: number | null };

/** Media dei valori presenti; null se ce ne sono meno di 3. */
function media(valori: Array<number | null | undefined>): number | null {
  const v = valori.filter((x): x is number => typeof x === 'number' && isFinite(x) && x >= 0);
  if (v.length < 3) return null;
  return Math.round(v.reduce((s, x) => s + x, 0) / v.length);
}

export function numeriDaiPost(posts: Post[], frequenza: string | null): NumeriLetti {
  const lista = Array.isArray(posts) ? posts : [];
  const like = media(lista.map((p) => p.likes));
  return {
    post_letti: lista.length,
    views_medie: media(lista.map((p) => p.views)),
    // 0 like su tutti = il dato non c'era (video presi dalla libreria senza like).
    like_medi: like ? like : null,
    commenti_medi: media(lista.map((p) => p.comments)),
    frequenza: frequenza || null,
  };
}

function cifra(n: number): string {
  return n.toLocaleString('it-IT');
}

/**
 * I due numeri da mostrare al posto del punteggio: visualizzazioni medie
 * (o like medi se mancano) e frequenza. Funziona anche sulle analisi salvate
 * prima (scraped_metrics e content_strategy.posting_frequency).
 */
export function numeriVeri(a: unknown): Array<{ etichetta: string; valore: string }> {
  const r = (a && typeof a === 'object' ? a : {}) as Record<string, any>;
  const n = (r.numeri || {}) as Partial<NumeriLetti>;
  const fuori: Array<{ etichetta: string; valore: string }> = [];
  const views = typeof n.views_medie === 'number' ? n.views_medie : null;
  const like = typeof n.like_medi === 'number' ? n.like_medi : (typeof r.scraped_metrics?.avg_likes === 'number' && r.scraped_metrics.avg_likes > 0 ? r.scraped_metrics.avg_likes : null);
  if (views) fuori.push({ etichetta: 'Visualizzazioni medie per video', valore: cifra(views) });
  else if (like) fuori.push({ etichetta: 'Like medi per post', valore: cifra(like) });
  const frequenza = n.frequenza || r.content_strategy?.posting_frequency || null;
  if (typeof frequenza === 'string' && frequenza.trim()) fuori.push({ etichetta: 'Quanto pubblica', valore: frequenza.trim() });
  return fuori;
}

/** Su cosa si basa l'analisi, detto in una riga. */
export function notaLetti(a: unknown): string | null {
  const r = (a && typeof a === 'object' ? a : {}) as Record<string, any>;
  const quanti = Number(r.numeri?.post_letti ?? r.scraped_metrics?.posts_analyzed) || 0;
  if (!quanti) return null;
  if (r.data_source === 'virali') {
    return `Basata su ${quanti} video della libreria Video virali: didascalie, parlato e numeri. Storie, profilo e immagini non si leggono.`;
  }
  if (quanti === 1) return 'Basata sull\'ultimo post: didascalia e numeri (like, commenti, visualizzazioni). Storie, profilo e immagini non si leggono.';
  return `Basata sugli ultimi ${quanti} post: didascalie e numeri (like, commenti, visualizzazioni). Storie, profilo e immagini non si leggono.`;
}

// ── Profilo inesistente, detto subito (revisione v6, 03/12/2026) ─────────
//
// Note v6: con un profilo inesistente il messaggio arrivava solo dopo la
// lettura dei post (fino a ~60 s). La prima chiamata (i dati del profilo,
// tempo massimo 30 s) per un profilo che non c'è torna quasi sempre come
// lista vuota in pochi secondi: se arriva vuota prima di 25 s il profilo
// non c'è; vuota vicino al tempo massimo resta «non so» (giro finito per
// tempo) e si aspettano i post come prima.

export const MS_PROFILO_VUOTO = 25_000;

export type EsitoProfilo = 'letto' | 'errore' | 'vuoto' | 'non_so';

/** Com'è andata la lettura dei dati del profilo, dalla risposta e dai millisecondi che ci ha messo. */
export function esitoProfiloLetto(items: unknown, ms: number, limite = MS_PROFILO_VUOTO): EsitoProfilo {
  if (!Array.isArray(items)) return 'non_so';
  if (items.length === 0) return Number.isFinite(ms) && ms >= 0 && ms < limite ? 'vuoto' : 'non_so';
  const p = items[0] as Record<string, unknown> | null;
  if (!p || typeof p !== 'object') return 'non_so';
  return p.error ? 'errore' : 'letto';
}

/**
 * Quello che l'analisi stessa dice inventato: «Capacità di interagire con la
 * community (ipotetico)», «Storie di successo e testimonianze (ipotetiche)»
 * (analisi salvata del 18/07/2026, riletta nella prova dal vivo del 01/12/2026).
 */
const IPOTETICO = /\bipotetic[a-zA-ZÀ-ÖØ-öø-ɏ]*/iu;

/**
 * Cose che dai post letti non si vedono: storie, highlight, bio, link,
 * sticker, dirette, messaggi, risposte ai commenti, grafica e immagini,
 * e quello che l'analisi dice ipotetico.
 */
const NON_LETTO = [
  IPOTETICO,
  /\bstories\b|\bstori(?:e|a)\b(?!\s+di\s+successo)/iu,
  /\bhighlight|\bin\s+evidenza\b/iu,
  /\bbio(?:grafia)?\b|\blink\s+(?:in|nella)\s+bio\b|\blinktree\b|\bfoto\s+(?:del\s+)?profilo\b/iu,
  /\bsticker|\bsondagg|\bquiz\b|\bbox\s+(?:delle\s+)?domande\b/iu,
  /\bdirett[ae]\b|\blive\b/iu,
  /\bmessaggi\s+(?:privati|diretti)\b|\bdm\b|\bdirect\b/iu,
  /\brispost[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:ai|nei)\s+commenti\b|\brispond[a-zA-ZÀ-ÖØ-öø-ɏ]*\s+(?:ai|nei)\s+commenti\b|\bnei\s+commenti\s+rispond/iu,
  /\bgrafich[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bestetic[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bpalette\b|\bcolori\b|\bfeed\b|\bmontaggio\b|\billuminazion[a-zA-ZÀ-ÖØ-öø-ɏ]*|\bqualità\s+(?:video|visiva|delle\s+(?:foto|immagini|riprese))\b|\bimmagini\s+(?:curate|professionali|di\s+bassa)\b/iu,
  /\bdietro\s+le\s+quinte\b(?!.*\bdidascal)/iu,
];

/** true se la frase giudica qualcosa che dai post letti non si vede. */
export function parlaDiCoseNonLette(testo: unknown): boolean {
  const t = String(testo ?? '');
  return NON_LETTO.some((re) => re.test(t));
}

/** Una voce tolta dall'analisi, col motivo (note revisione v5: come nei Trend). */
export type VoceTolta = { testo: string; motivo: string };

const NON_SI_VEDE = 'giudica cose che dai post letti non si vedono (storie, bio, grafica…)';

/**
 * Pulizia dell'analisi per un professionista sanitario: niente punteggio,
 * punti di forza e deboli solo su quello che si è letto, idee e opportunità
 * filtrate (anche le parole che il Brand Kit non dice: note revisione v5,
 * «Tre segnali posturali quotidiani» con «postura» vietata). `tolte` = quante
 * voci sono uscite, `tolte_dettaglio` = quali e perché (si sommano a quelle
 * già tolte quando l'analisi è stata fatta).
 */
export function pulisciAnalisiCompetitor<T>(
  a: T,
  opz: { sanitario: boolean; coseDaNonDire?: unknown },
): T & { tolte?: number; tolte_dettaglio?: VoceTolta[] } {
  if (!a || typeof a !== 'object') return a as T & { tolte?: number; tolte_dettaglio?: VoceTolta[] };
  const r = { ...(a as Record<string, any>) };
  delete r.overall_score;
  delete r.engagement_rate;
  const prima: VoceTolta[] = Array.isArray(r.tolte_dettaglio)
    ? r.tolte_dettaglio.filter((t: unknown) => t && typeof (t as VoceTolta).testo === 'string')
    : [];
  const nuove: VoceTolta[] = [];
  const soloSanitario = { sanitario: opz.sanitario };
  for (const campo of ['strengths', 'weaknesses'] as const) {
    if (!Array.isArray(r[campo])) continue;
    // Un punto di forza «testimonianze» o «metodo esclusivo» è un invito a copiarlo: esce anche lui.
    r[campo] = r[campo].filter((s: unknown) => {
      const testo = String(s ?? '');
      if (parlaDiCoseNonLette(s)) { nuove.push({ testo, motivo: NON_SI_VEDE }); return false; }
      const motivo = campo === 'strengths' ? ideaDaScartare(testo, soloSanitario) : null;
      if (motivo) { nuove.push({ testo, motivo }); return false; }
      return true;
    });
  }
  if (Array.isArray(r.opportunities)) {
    const f = filtraIdee(r.opportunities.map((o: unknown) => String(o ?? '')), (x) => x, opz);
    nuove.push(...f.tolte.map((t) => ({ testo: t.voce, motivo: t.motivo })));
    r.opportunities = f.tenute;
  }
  if (Array.isArray(r.content_ideas)) {
    const f = filtraIdee(r.content_ideas as Array<Record<string, unknown>>, (i) => [i?.idea, i?.why].map((x) => String(x ?? '')).join('\n'), opz);
    nuove.push(...f.tolte.map((t) => ({ testo: String(t.voce?.idea ?? ''), motivo: t.motivo })));
    r.content_ideas = f.tenute;
  }
  // Gli hashtag suggeriti a chi chiede l'analisi: niente parole che il Kit non dice.
  const ha = r.hashtag_analysis;
  if (ha && typeof ha === 'object' && Array.isArray(ha.suggested)) {
    const suggested = ha.suggested.filter((h: unknown) => {
      const parola = coseDelBrandTrovate(String(h ?? '').replace(/^#/, ''), opz.coseDaNonDire)[0];
      if (parola) nuove.push({ testo: `#${String(h).replace(/^#/, '')}`, motivo: `usa «${parola.parole}», che nel tuo Brand Kit hai scritto di non dire` });
      return !parola;
    });
    r.hashtag_analysis = { ...ha, suggested };
  }
  // Gli argomenti del competitor, come i punti di forza: fuori quelli
  // inventati e quelli che inviterebbero a copiare testimonianze o promozioni.
  const cs = r.content_strategy;
  if (cs && typeof cs === 'object' && Array.isArray(cs.main_topics)) {
    const main_topics = cs.main_topics.filter((t: unknown) => {
      const testo = String(t ?? '');
      const motivo = IPOTETICO.test(testo) ? 'l\'analisi stessa lo dice ipotetico' : ideaDaScartare(testo, soloSanitario);
      if (motivo) nuove.push({ testo, motivo });
      return !motivo;
    });
    r.content_strategy = { ...cs, main_topics };
  }
  const tolte_dettaglio = [...prima, ...nuove.filter((t) => t.testo)];
  return { ...(r as T), tolte: tolte_dettaglio.length, tolte_dettaglio } as T & { tolte?: number; tolte_dettaglio?: VoceTolta[] };
}

/**
 * Il competitor parla d'altro rispetto a chi chiede l'analisi? (note
 * revisione v5: un profilo di corsa e lifestyle analizzato senza avviso).
 * Due regole: quella di «Video virali» sui post letti (nome, bio, didascalie
 * rispetto alla professione) e gli argomenti letti rispetto ai servizi del
 * Brand Kit. La frase da mostrare, o null.
 */
export function competitorFuoriNicchia(
  letti: { handle: string; nome?: string | null; bio?: string | null; didascalie: string[]; temi: string[] },
  kit: KitPerIdee | null | undefined,
  professione: string,
): string | null {
  const chi = letti.handle ? `@${letti.handle.replace(/^@/, '')}` : 'Questo profilo';
  const perMestiere = professione ? fuoriNicchia({ nome: letti.nome, bio: letti.bio, didascalie: letti.didascalie }, professione) : null;
  if (perMestiere) {
    const dettaglio = perMestiere.slice(FUORI_NICCHIA.length).replace(/^:\s*/, '').replace(/\s*I suoi video non entrano in classifica\.?$/, '').replace(/\.\s*$/, '').replace(/\bvideo\b/, 'post');
    return `${chi} parla d'altro rispetto al tuo lavoro: ${dettaglio}. Le idee qui sotto vanno adattate, oppure scegli un competitor del tuo settore.`;
  }
  const temi = letti.temi.map((t) => String(t || '').trim()).filter(Boolean);
  // Revisione 16 (note v9): il confronto era sulle parole uguali, e «trattamenti
  // manuali, esercizi per la mobilità, manipolazioni vertebrali» uscivano
  // «niente in comune» con un Kit di fisioterapia e osteopatia. Prima si guarda
  // il significato: se un argomento è del campo di uno specialista del Kit, il
  // profilo non parla d'altro.
  const delKit = kit ? specialistiDelKit((kit as { servizi?: unknown }).servizi, true) : [];
  const delMovimento = delKit.some((s) => ['fisioterapista', 'osteopata', 'chiropratico', 'massoterapista', 'chinesiologo'].includes(s.id));
  const stessoCampo = temi.some((t) => delKit.some((s) => s.temi.test(t) || !!s.indizi?.test(t) || s.servizio.test(t)) || (delMovimento && LAVORO_SUL_MOVIMENTO.test(t)));
  if (kit && temi.length && !stessoCampo && temaFuoriDaiServizi(temi.join(', '), kit)) {
    return `${chi} parla d'altro rispetto al tuo Brand Kit: gli argomenti letti nei post (${temi.slice(0, 4).join(', ')}) non hanno niente in comune con i tuoi servizi. Le idee qui sotto vanno adattate, oppure scegli un competitor del tuo settore.`;
  }
  return null;
}

// Gli argomenti di chi lavora sul movimento, anche detti con altre parole dei servizi del Kit.
const LAVORO_SUL_MOVIMENTO = /(?:^|[^a-zA-ZÀ-ÖØ-öø-ɏ])(?:manual[a-zA-ZÀ-ÖØ-öø-ɏ]*|manipolaz[a-zA-ZÀ-ÖØ-öø-ɏ]*|mobilit[a-zA-ZÀ-ÖØ-öø-ɏ]*|postur[a-zA-ZÀ-ÖØ-öø-ɏ]*|stretching|allungament[a-zA-ZÀ-ÖØ-öø-ɏ]*|eserciz[a-zA-ZÀ-ÖØ-öø-ɏ]*|massagg[a-zA-ZÀ-ÖØ-öø-ɏ]*|riabilit[a-zA-ZÀ-ÖØ-öø-ɏ]*|miofascial[a-zA-ZÀ-ÖØ-öø-ɏ]*|articolar[a-zA-ZÀ-ÖØ-öø-ɏ]*|muscol[a-zA-ZÀ-ÖØ-öø-ɏ]*)/iu;

// ── Hashtag suggeriti: la città è quella del Kit (revisione 16, note v9) ──
//
// «Suggeriti per te: #fisioterapiapadova #osteopatiapadova» a uno studio di
// un'altra città: la città veniva dal profilo analizzato.

const CAPOLUOGHI = ['agrigento', 'alessandria', 'ancona', 'aosta', 'arezzo', 'ascolipiceno', 'ascoli', 'asti', 'avellino', 'bari', 'barletta', 'andria', 'trani', 'belluno', 'benevento', 'bergamo', 'biella', 'bologna', 'bolzano', 'brescia', 'brindisi', 'cagliari', 'caltanissetta', 'campobasso', 'caserta', 'catania', 'catanzaro', 'chieti', 'como', 'cosenza', 'cremona', 'crotone', 'cuneo', 'enna', 'fermo', 'ferrara', 'firenze', 'foggia', 'forli', 'cesena', 'frosinone', 'genova', 'gorizia', 'grosseto', 'imperia', 'isernia', 'laspezia', 'laquila', 'latina', 'lecce', 'lecco', 'livorno', 'lodi', 'lucca', 'macerata', 'mantova', 'massa', 'carrara', 'matera', 'messina', 'milano', 'modena', 'monza', 'napoli', 'novara', 'nuoro', 'oristano', 'padova', 'palermo', 'parma', 'pavia', 'perugia', 'pesaro', 'urbino', 'pescara', 'piacenza', 'pisa', 'pistoia', 'pordenone', 'potenza', 'prato', 'ragusa', 'ravenna', 'reggiocalabria', 'reggioemilia', 'rieti', 'rimini', 'roma', 'rovigo', 'salerno', 'sassari', 'savona', 'siena', 'siracusa', 'sondrio', 'taranto', 'teramo', 'terni', 'torino', 'trapani', 'trento', 'treviso', 'trieste', 'udine', 'varese', 'venezia', 'verbania', 'vercelli', 'verona', 'vibovalentia', 'vicenza', 'viterbo'];
// La città si riconosce solo attaccata a un servizio o a un mestiere: «#aroma» e «#interni» non sono Roma e Terni.
const PRIMA_DELLA_CITTA = String.raw`(?:fisioterapi[ae]|fisioterapic[oa]|osteopatic[oa]|odontoiatric[oa]|dentistic[oa]|fisioterapist[ai]|fisio|osteopati[ae]|osteopat[ai]|nutrizionist[ai]|nutrizione|dietist[ai]|dietolog[oai]|psicolog[oai]|psicoterapeut[ai]|psicoterapia|dentist[ai]|odontoiatr[ai]|podolog[oai]|logopedist[ai]|logopedia|chiropratic[oai]|chiropratica|massoterapi[ae]|massoterapist[ai]|massaggi|riabilitazione|postura|posturologia|ginnasticaposturale|pilates|personaltrainer|palestra|studio|centro|centromedico|poliambulatorio|medic[oi]|medicinaestetica|cardiolog[oai]|cardiologia|dermatolog[oai]|dermatologia|ginecolog[oai]|ortopedic[oi]|ortopedia|ostetric[ae]|benessere|salute|ecografi[ae]|agopuntura)`;
const CITTA_NEL_TAG = new RegExp(`^(.*${PRIMA_DELLA_CITTA})(${[...CAPOLUOGHI].sort((a, b) => b.length - a.length).join('|')})$`, 'u');

const senzaSegni = (s: unknown): string => String(s ?? '').toLocaleLowerCase('it').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

/**
 * Gli hashtag suggeriti con la città di chi chiede l'analisi: uno con la città
 * di un altro capoluogo prende quella del Kit; senza città nel Kit si toglie.
 */
export function hashtagConCittaDelKit(suggeriti: unknown, cittaDelKit: unknown): string[] {
  const mia = senzaSegni(cittaDelKit);
  const out: string[] = [];
  for (const h of Array.isArray(suggeriti) ? suggeriti : []) {
    const tag = String(h ?? '').trim();
    if (!tag) continue;
    const m = senzaSegni(tag.replace(/^#+/, '')).match(CITTA_NEL_TAG);
    let nuovo = tag;
    if (m && m[2] !== mia && !(mia && `${m[1]}${m[2]}`.endsWith(mia))) {
      if (!mia) continue;
      nuovo = `#${m[1]}${mia}`;
    }
    if (!out.includes(nuovo)) out.push(nuovo);
  }
  return out;
}
