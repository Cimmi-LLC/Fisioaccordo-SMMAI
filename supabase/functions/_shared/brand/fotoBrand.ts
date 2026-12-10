// Foto del brand: etichette automatiche e scelta della foto per argomento.
// Funzioni pure, specchiate in supabase/functions/_shared/brand (lo controlla
// mirrorSync.test.ts).
//
// Revisione del reparto social, 09/11/2026: le foto caricate non avevano tag
// né didascalia, quindi la scelta era a sorte (copertina «Dolore alla spalla»
// su una storia di vertigini) e finivano come sfondo anche le copertine dei
// video, che hanno già il loro testo e il loro logo sopra. Ora ogni foto viene
// guardata una volta dal modello: cosa mostra, se ha testo sopra, se c'è un
// volto. Le etichette stanno in brand_photos.tags (nessuna migrazione); quelle
// di servizio iniziano con «__» e non si mostrano.

/** La foto è già stata guardata: non si riguarda. */
export const TAG_VISTA = '__vista';
/** Ha testo o logo sopra: non si usa come sfondo, il nostro testo ci finirebbe sopra. */
export const TAG_TESTO = '__testo';
/** C'è un volto in primo piano. */
export const TAG_VOLTO = '__volto';
/**
 * Revisione 16 (note v9): troppo piccola per le slide (lato corto sotto i
 * 1080 pixel). La Galleria lo diceva («sulle slide esce sgranata») e la foto
 * entrava lo stesso: ora non entra nei contenuti finché non viene sostituita.
 * La misura si legge nel browser (caricamento e Galleria) e si salva qui.
 */
export const TAG_PICCOLA = '__piccola';

export type FotoPool = { url: string; tags: string[]; caption: string | null };

export const PROMPT_ETICHETTE = `Guarda questa foto caricata da uno studio sanitario per i suoi post.
Rispondi SOLO con JSON:
{"descrizione":"cosa mostra, in italiano, massimo 12 parole","parole":["6-10 parole chiave: parte del corpo, gesto, ambiente, attrezzo; ognuna in italiano E in inglese"],"testo_sopra":true se nell'immagine ci sono scritte, titoli, loghi o grafiche sovrapposte (copertina di un video, locandina, screenshot), altrimenti false,"volto":true se c'è un volto in primo piano, altrimenti false,"fuoco":{"x":0-1,"y":0-1,"h":0-1}}
"fuoco": se c'è un volto, il centro del volto più grande (x da sinistra, y dall'alto, in proporzione alla foto) e "h" l'altezza del volto dalla fronte al mento in proporzione all'altezza della foto; senza volto, il centro della cosa più importante della foto, con "h" 0.`;

/**
 * Punto della foto da tenere al centro del ritaglio (0-1 da sinistra e
 * dall'alto) e altezza del volto (0-1, 0 se non c'è). Revisione v4 (volto
 * tagliato) e v5: il riconoscimento del viso del browser (FaceDetector) di
 * solito non c'è, quindi il punto si calcola una volta al caricamento e si
 * salva sulla foto; il terapista lo può spostare a mano in Galleria.
 */
export type FuocoFoto = { x: number; y: number; h: number };

export type Etichette = { descrizione: string; parole: string[]; testoSopra: boolean; volto: boolean; fuoco: FuocoFoto | null };

/** Risposta del modello → etichette, o null se non è leggibile. */
export function leggiEtichette(raw: string): Etichette | null {
  try {
    const o = JSON.parse(String(raw || '').replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());
    if (!o || typeof o !== 'object') return null;
    const parole = (Array.isArray(o.parole) ? o.parole : [])
      .flatMap((p: unknown) => String(p ?? '').split(/[\/,]/))
      .map((p: string) => p.trim().toLocaleLowerCase('it'))
      .filter((p: string) => p.length >= 3 && p.length <= 30 && !p.startsWith('__'));
    return {
      descrizione: String(o.descrizione ?? '').trim().slice(0, 140),
      parole: [...new Set<string>(parole)].slice(0, 20),
      testoSopra: o.testo_sopra === true,
      volto: o.volto === true,
      fuoco: leggiFuoco(o.fuoco),
    };
  } catch {
    return null;
  }
}

/** Etichette → tag da salvare, tenendo quelli scritti a mano dallo studio e il punto focale scelto a mano. */
export function tagDaEtichette(e: Etichette, giaPresenti: string[] = []): string[] {
  const aMano = giaPresenti.filter((t) => t && !t.startsWith('__'));
  const fuocoAMano = giaPresenti.filter((t) => typeof t === 'string' && t.startsWith(TAG_FUOCO_MANO));
  // Revisione 16: la misura letta nel browser resta quando la foto viene guardata.
  const piccola = giaPresenti.includes(TAG_PICCOLA) ? [TAG_PICCOLA] : [];
  return [...new Set([
    ...aMano, ...e.parole, TAG_VISTA, ...(e.testoSopra ? [TAG_TESTO] : []), ...(e.volto ? [TAG_VOLTO] : []),
    tagFuoco(e.fuoco), ...fuocoAMano, ...piccola,
  ])];
}

// ── Punto focale salvato nei tag (nessuna migrazione: brand_photos.tags) ──
//
// «__fuoco:0.52,0.31,0.18» = calcolato dal modello al caricamento;
// «__fuoco:-» = guardata, nessun punto trovato; «__fuoco_mano:0.5,0.4» =
// scelto a mano dal terapista in Galleria (vince sempre e non si perde quando
// la foto viene riguardata).

export const TAG_FUOCO = '__fuoco:';
export const TAG_FUOCO_MANO = '__fuoco_mano:';

const tra01 = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : null;
};

/** Il punto focale scritto dal modello, se è leggibile. */
export function leggiFuoco(v: unknown): FuocoFoto | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const x = tra01(o.x);
  const y = tra01(o.y);
  if (x === null || y === null) return null;
  return { x, y, h: tra01(o.h) ?? 0 };
}

const due = (n: number) => String(Math.round(n * 1000) / 1000);

/** Il tag del punto focale calcolato («__fuoco:-» se non c'è). */
export function tagFuoco(f: FuocoFoto | null | undefined): string {
  return f ? `${TAG_FUOCO}${due(f.x)},${due(f.y)},${due(f.h)}` : `${TAG_FUOCO}-`;
}

function fuocoDaTesto(s: string): FuocoFoto | null {
  const [x, y, h] = s.split(',').map((v) => tra01(v));
  return x === null || x === undefined || y === null || y === undefined ? null : { x, y, h: h ?? 0 };
}

/** Il punto focale della foto: quello scelto a mano vince su quello calcolato. */
export function fuocoDaTag(tags: string[] | null | undefined): (FuocoFoto & { aMano: boolean }) | null {
  const t = (tags || []).filter((x) => typeof x === 'string');
  const mano = t.find((x) => x.startsWith(TAG_FUOCO_MANO));
  if (mano) {
    const f = fuocoDaTesto(mano.slice(TAG_FUOCO_MANO.length));
    if (f) {
      // L'altezza del volto la sa solo il modello: si tiene quella calcolata.
      const auto = t.find((x) => x.startsWith(TAG_FUOCO));
      const h = auto ? fuocoDaTesto(auto.slice(TAG_FUOCO.length))?.h ?? 0 : 0;
      return { x: f.x, y: f.y, h: f.h || h, aMano: true };
    }
  }
  const auto = t.find((x) => x.startsWith(TAG_FUOCO));
  const f = auto ? fuocoDaTesto(auto.slice(TAG_FUOCO.length)) : null;
  return f ? { ...f, aMano: false } : null;
}

/** I tag con il punto focale scelto a mano al posto di quello di prima. */
export function tagConFuocoAMano(tags: string[] | null | undefined, f: { x: number; y: number }): string[] {
  const x = tra01(f.x) ?? 0.5;
  const y = tra01(f.y) ?? 0.5;
  return [...(tags || []).filter((t) => !String(t).startsWith(TAG_FUOCO_MANO)), `${TAG_FUOCO_MANO}${due(x)},${due(y)}`];
}

/**
 * Da guardare: mai vista, oppure con un volto ma senza punto focale (foto
 * etichettate prima del 02/12/2026): si riguarda una volta per calcolarlo.
 */
export const daGuardare = (tags: string[] | null | undefined): boolean => {
  const t = tags || [];
  if (!t.includes(TAG_VISTA)) return true;
  return t.includes(TAG_VOLTO) && !t.some((x) => typeof x === 'string' && (x.startsWith(TAG_FUOCO) || x.startsWith(TAG_FUOCO_MANO)));
};
export const haTestoSopra = (tags: string[] | null | undefined): boolean => (tags || []).includes(TAG_TESTO);
/** Segnalata come piccola: sulle slide uscirebbe sgranata (revisione 16). */
export const ePiccola = (tags: string[] | null | undefined): boolean => (tags || []).includes(TAG_PICCOLA);
/** Foto che non entra nei contenuti: testo o logo sopra, oppure troppo piccola. */
export const nonSiUsa = (tags: string[] | null | undefined): boolean => haTestoSopra(tags) || ePiccola(tags);
/** I tag con la misura aggiornata: il segno «piccola» si mette o si toglie, il resto non cambia. */
export function tagConMisura(tags: string[] | null | undefined, piccola: boolean): string[] {
  const senza = (tags || []).filter((t) => t !== TAG_PICCOLA);
  return piccola ? [...senza, TAG_PICCOLA] : senza;
}
/** Tag da mostrare allo studio (senza quelli di servizio). */
export const tagVisibili = (tags: string[] | null | undefined): string[] => (tags || []).filter((t) => t && !t.startsWith('__'));

function punteggio(foto: FotoPool, parole: string[]): number {
  const dove = [...tagVisibili(foto.tags), foto.caption || ''].join(' ').toLocaleLowerCase('it');
  let n = 0;
  for (const p of parole) if (p && p.length >= 3 && dove.includes(p)) n++;
  return n;
}

/**
 * Sceglie la foto del brand per una slide o una storia.
 * - Mai una foto con testo o logo sopra.
 * - Vince quella che c'entra di più con le parole della slide.
 * - Se nessuna c'entra: con `sempre` («usa prima le mie foto, sempre») si
 *   prende la prossima a rotazione, mai due volte la stessa finché ce ne sono
 *   di nuove; senza `sempre` nessuna (si passa a immagine generata o stock).
 */
export function scegliFoto(pool: FotoPool[], paroleSlide: string[], usate: Set<string>, sempre: boolean): string | null {
  const pulite = pool.filter((p) => p.url && !nonSiUsa(p.tags));
  if (pulite.length === 0) return null;
  const nuove = pulite.filter((p) => !usate.has(p.url));
  const candidate = nuove.length > 0 ? nuove : pulite;
  const parole = [...new Set(paroleSlide.map((k) => String(k || '').toLocaleLowerCase('it').trim()).filter(Boolean))];
  let migliore: FotoPool | null = null;
  let top = 0;
  for (const f of candidate) {
    const p = punteggio(f, parole);
    if (p > top) { top = p; migliore = f; }
  }
  if (migliore) return migliore.url;
  return sempre ? candidate[0].url : null;
}

/**
 * Spartisce le foto del brand fra tutte le slide o le storie di una stessa
 * generazione (una voce per slide, nell'ordine in cui si vedono), invece di
 * sceglierle una alla volta.
 *
 * Prova del reparto social del 18/11/2026: con 5 foto in galleria la stessa
 * foto è finita su 7 storie su 10. Ogni storia chiedeva la sua foto da sola
 * (una chiamata per storia, tre insieme) e ogni chiamata ripartiva con
 * l'elenco delle foto usate vuoto: vinceva sempre la stessa, quella che
 * c'entrava di più con l'argomento del brand.
 *
 * Regole:
 * - mai una foto con testo o logo sopra;
 * - adatte = quelle che c'entrano con la slide (con `sempre`: tutte);
 * - prima si usano tutte le foto: finché ce n'è una mai usata, nessuna si ripete;
 * - poi si ripete la meno usata, mai sulla slide subito prima o subito dopo;
 * - a parità vince quella che c'entra di più. Se non resta nessuna foto
 *   possibile la slide resta senza (immagine generata o stock).
 * Le slide con meno foto adatte scelgono per prime.
 */
export function assegnaFoto(pool: FotoPool[], paroleSlide: string[][], sempre: boolean): Array<string | null> {
  const pulite = pool.filter((p) => p.url && !nonSiUsa(p.tags));
  const n = paroleSlide.length;
  const scelta: number[] = new Array(n).fill(-1);
  if (pulite.length === 0 || n === 0) return scelta.map(() => null);
  const punti = paroleSlide.map((ps) => {
    const parole = [...new Set((ps || []).map((k) => String(k || '').toLocaleLowerCase('it').trim()).filter(Boolean))];
    return pulite.map((f) => punteggio(f, parole));
  });
  const adatte = punti.map((riga) => riga.map((p, j) => (sempre || p > 0 ? j : -1)).filter((j) => j >= 0));
  const usi: number[] = new Array(pulite.length).fill(0);
  const ordine = [...Array(n).keys()].sort((a, b) => adatte[a].length - adatte[b].length || a - b);
  for (const i of ordine) {
    if (adatte[i].length === 0) continue;
    const vicine = new Set([i > 0 ? scelta[i - 1] : -1, i < n - 1 ? scelta[i + 1] : -1]);
    const ancoraNuove = usi.some((u) => u === 0);
    const candidate = adatte[i].filter((j) => !vicine.has(j) && (!ancoraNuove || usi[j] === 0));
    if (candidate.length === 0) continue;
    candidate.sort((a, b) => usi[a] - usi[b] || punti[i][b] - punti[i][a] || a - b);
    scelta[i] = candidate[0];
    usi[candidate[0]]++;
  }
  return scelta.map((j) => (j >= 0 ? pulite[j].url : null));
}
