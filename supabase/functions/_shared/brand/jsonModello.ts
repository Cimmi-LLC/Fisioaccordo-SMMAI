// Il JSON scritto dal modello, anche quando la sintassi è rotta.
// File PURO, specchiato in supabase/functions/_shared/brand/jsonModello.ts
// (vedi mirrorSync.test).
//
// Prova dal vivo del 16/12/2026, PR #61: 12 risposte su 51 «non lette», tutte
// finite con STOP e lunghe come quelle buone (1851-2683 lettere). Non erano
// risposte a metà: il testo c'era tutto e JSON.parse si fermava su un errore
// di scrittura. Ogni risposta buttata costava una richiesta nuova, cioè altri
// secondi d'attesa. Qui il testo si legge lo stesso quando l'errore è uno di
// quelli che un modello fa: virgolette dentro una frase, un a capo vero, una
// parentesi dimenticata o in più, una virgola di troppo. `riparazioni` dice
// quali ha trovato, così i log spiegano perché succede.

export interface LetturaJson {
  valore: unknown;
  /** Cosa era rotto; vuoto se JSON.parse bastava. */
  riparazioni: string[];
  /** Le lettere intorno al punto dove JSON.parse si è fermato. */
  punto?: string;
}

const CHIAVE = /^"[a-zA-Z_][a-zA-Z0-9_ ]{0,40}"\s*:/;
const SPAZI = /\s/;

// Prova dal vivo del 17/12/2026, PR #62: il nome del campo scritto senza una o
// tutte e due le virgolette («"Chiedi tutto", inquadratura": "Primo piano"»),
// cinque volte su cinque lo stesso campo. Il lettore non lo riconosceva come
// nome, e a schermo finiva «Chiedi tutto", inquadratura": "Primo piano».
const NOMI_NOTI = ['titolo_reel', 'sezioni', 'nome', 'testo', 'testo_a_schermo', 'inquadratura', 'caption_instagram', 'hashtag_suggeriti', 'angoli', 'titolo', 'gancio', 'idea', 'perche', 'immagine', 'azione', 'parola_cta', 'tipo_gancio', 'cambia', 'frase', 'nuova', 'schermo', 'difetto', 'aggiungi', 'sezione'];
const CHIAVE_ROTTA = /^("?)([a-zA-Z_][a-zA-Z0-9_]{1,40})("?)\s*:(?=\s*["[{\d])/;
/** Un nome di campo con le sue virgolette dentro una frase: la risposta è stata letta male. */
const CODICE_NELLA_FRASE = new RegExp(`["”]\\s*,?\\s*"?(?:${NOMI_NOTI.join('|')})"?\\s*:|(?:^|[^a-zA-Z_])(?:testo_a_schermo|titolo_reel|caption_instagram|hashtag_suggeriti|parola_cta|tipo_gancio)(?![a-zA-Z_])`, 'i');

/** Il testo attorno al punto in cui JSON.parse si ferma («…position 1843…»), su una riga. */
export function puntoDiRottura(testo: string, errore: unknown): string {
  const messaggio = errore instanceof Error ? errore.message : String(errore ?? '');
  const pos = Number(/position (\d+)/.exec(messaggio)?.[1] ?? NaN);
  const i = Number.isFinite(pos) ? pos : testo.length;
  return `${testo.slice(Math.max(0, i - 40), i)}⟦qui⟧${testo.slice(i, i + 40)}`.replace(/\s+/g, ' ');
}

class Lettore {
  i = 0;
  riparazioni = new Set<string>();
  t: string;
  /** I nomi dei campi: quelli che conosciamo e quelli scritti bene altrove nello stesso testo. */
  private nomi: Set<string>;
  constructor(t: string) {
    this.t = t;
    this.nomi = new Set(NOMI_NOTI);
    for (const m of t.matchAll(/"([a-zA-Z_][a-zA-Z0-9_]{1,40})"\s*:/g)) this.nomi.add(m[1]);
  }

  private salta(): void { while (this.i < this.t.length && SPAZI.test(this.t[this.i])) this.i++; }
  /** La prima lettera non vuota da `da` in poi, e dov'è. */
  private dopo(da: number): number { let k = da; while (k < this.t.length && SPAZI.test(this.t[k])) k++; return k; }
  private chiaveDa(k: number): boolean { return this.t[k] === '"' && CHIAVE.test(this.t.slice(k, k + 60)) || !!this.chiaveRottaDa(k); }
  /** A `k` comincia il nome di un campo senza una o tutte e due le virgolette? Il nome e quanto è lungo, fino ai due punti. */
  private chiaveRottaDa(k: number): { nome: string; lungo: number } | null {
    const m = CHIAVE_ROTTA.exec(this.t.slice(k, k + 60));
    if (!m || (m[1] && m[3]) || !this.nomi.has(m[2])) return null;
    return { nome: m[2], lungo: m[0].length - 1 };
  }

  valore(profondita: number, inElenco: boolean): unknown {
    this.salta();
    const c = this.t[this.i];
    if (profondita > 12 || c === undefined) return undefined;
    if (c === '{') return this.oggetto(profondita);
    if (c === '[') return this.elenco(profondita);
    if (c === '"') { this.i++; return this.frase(inElenco ? 'elenco' : 'valore'); }
    return this.parola();
  }

  private oggetto(profondita: number): Record<string, unknown> {
    const o: Record<string, unknown> = {};
    this.i++;
    for (;;) {
      this.salta();
      const c = this.t[this.i];
      if (c === undefined) { this.riparazioni.add('parentesi } mancante in fondo'); return o; }
      if (c === '}') { this.i++; return o; }
      if (c === ',') { this.i++; if (this.t[this.dopo(this.i)] === '}') this.riparazioni.add('virgola di troppo'); continue; }
      // Un'altra sezione comincia, o l'elenco finisce, e questa non è chiusa.
      if (c === '{' || c === ']') { this.riparazioni.add('parentesi } mancante'); return o; }
      let k: string;
      const rotta = this.chiaveRottaDa(this.i);
      if (rotta) { k = rotta.nome; this.i += rotta.lungo; this.riparazioni.add('nome senza virgolette'); } else if (c === '"') { this.i++; k = this.frase('chiave'); } else {
        const m = /^[a-zA-Z_][a-zA-Z0-9_]*(?=\s*:)/.exec(this.t.slice(this.i, this.i + 60));
        if (!m) { this.riparazioni.add('lettere fuori posto'); this.i++; continue; }
        k = m[0]; this.i += k.length; this.riparazioni.add('nome senza virgolette');
      }
      this.salta();
      if (this.t[this.i] !== ':') { this.riparazioni.add('due punti mancanti'); continue; }
      this.i++;
      const v = this.valore(profondita + 1, false);
      if (v !== undefined) o[k] = v;
      const q = this.dopo(this.i);
      if (this.chiaveDa(q)) this.riparazioni.add('virgola mancante');
    }
  }

  private elenco(profondita: number): unknown[] {
    const out: unknown[] = [];
    this.i++;
    for (;;) {
      this.salta();
      const c = this.t[this.i];
      if (c === undefined) { this.riparazioni.add('parentesi ] mancante in fondo'); return out; }
      if (c === ']') { this.i++; return out; }
      if (c === ',') {
        const k = this.dopo(this.i + 1);
        // «…}, "caption_instagram": …»: l'elenco delle sezioni non è stato chiuso.
        if (this.chiaveDa(k)) { this.riparazioni.add('parentesi ] mancante'); return out; }
        if (this.t[k] === ']') this.riparazioni.add('virgola di troppo');
        this.i++;
        continue;
      }
      if (this.chiaveDa(this.i)) { this.riparazioni.add('parentesi ] mancante'); return out; }
      if (c === '}') {
        // Una graffa in più dopo una sezione, oppure l'elenco non è chiuso.
        const k = this.dopo(this.i + 1);
        if (this.t[k] === ']' || (this.t[k] === ',' && this.t[this.dopo(k + 1)] === '{')) { this.riparazioni.add('parentesi } di troppo'); this.i++; continue; }
        this.riparazioni.add('parentesi ] mancante');
        return out;
      }
      const prima = this.i;
      const v = this.valore(profondita + 1, true);
      if (v !== undefined) out.push(v);
      if (this.i === prima) this.i++;
    }
  }

  /** Le virgolette a `k` chiudono la frase, o sono dentro («la chiamano "nebbia" e…»)? */
  private chiude(k: number, dove: 'chiave' | 'valore' | 'elenco'): boolean {
    const q = this.dopo(k + 1);
    const c = this.t[q];
    if (dove === 'chiave') return c === ':';
    if (c === undefined || c === '}' || c === ']') return true;
    const r = c === ',' ? this.dopo(q + 1) : q;
    if (dove === 'elenco') return c === ',' && (this.t[r] === '"' || this.t[r] === ']' || this.t[r] === '{' || this.chiaveDa(r));
    // Dopo una virgola (o senza, se è stata dimenticata) viene un'altra chiave.
    if (this.chiaveDa(r)) return true;
    return c === ',' && (this.t[r] === '}' || this.t[r] === '{' || this.t[r] === undefined);
  }

  private frase(dove: 'chiave' | 'valore' | 'elenco'): string {
    let s = '';
    for (; this.i < this.t.length; this.i++) {
      const c = this.t[this.i];
      if (c === '\\') {
        const n = this.t[++this.i];
        if (n === undefined) break;
        if (n === 'n') s += '\n';
        else if (n === 't') s += '\t';
        else if (n === 'r' || n === 'b' || n === 'f') s += ' ';
        else if (n === 'u' && /^[0-9a-fA-F]{4}$/.test(this.t.slice(this.i + 1, this.i + 5))) { s += String.fromCharCode(parseInt(this.t.slice(this.i + 1, this.i + 5), 16)); this.i += 4; }
        else { if (n !== '"' && n !== '\\' && n !== '/') this.riparazioni.add('barra \\ fuori posto'); s += n; }
        continue;
      }
      if (c === '"') {
        // «"testo": "Vieni con calma, "testo_a_schermo": …»: mancano le virgolette di chiusura.
        if (dove === 'valore' && this.chiaveDa(this.i) && /[,\n]\s*$/.test(s)) {
          this.riparazioni.add('virgolette di chiusura mancanti');
          return s.replace(/[\s,]+$/, '');
        }
        // «"testo_a_schermo": "Chiedi tutto, inquadratura": …»: mancano la chiusura e l'apertura.
        const nome = dove === 'valore' && this.t[this.dopo(this.i + 1)] === ':' ? /,\s*([a-zA-Z_][a-zA-Z0-9_]{1,40})$/.exec(s) : null;
        if (nome && this.nomi.has(nome[1])) {
          this.riparazioni.add('virgolette di chiusura mancanti');
          this.i -= nome[1].length;
          return s.slice(0, nome.index).trim();
        }
        if (this.chiude(this.i, dove)) { this.i++; return s; }
        this.riparazioni.add('virgolette dentro una frase');
        s += c;
        continue;
      }
      if (c === '”' && dove === 'valore' && !s.includes('“') && this.chiude(this.i, dove)) {
        this.riparazioni.add('virgolette tonde al posto di quelle dritte');
        this.i++;
        return s;
      }
      if (c === '\n' || c === '\r' || c === '\t') this.riparazioni.add('a capo vero dentro una frase');
      s += c;
    }
    this.riparazioni.add('frase non finita');
    return s;
  }

  private parola(): unknown {
    const m = /^[^,}\]\n]+/.exec(this.t.slice(this.i, this.i + 400));
    if (!m) return undefined;
    this.i += m[0].length;
    const v = m[0].trim();
    if (v === 'true' || v === 'false') return v === 'true';
    if (v === 'null') return null;
    if (/^-?\d+(?:\.\d+)?$/.test(v)) return Number(v);
    this.riparazioni.add('valore senza virgolette');
    return v.replace(/"$/, '');
  }
}

/**
 * Il JSON nel testo del modello. Prima JSON.parse; se si ferma, il primo
 * oggetto o elenco del testo letto con pazienza. `valore` undefined se non
 * c'è niente da leggere.
 */
export function leggiJsonDelModello(testo: string): LetturaJson {
  const t = String(testo ?? '').replace(/^\uFEFF/, '').replace(/```(?:json)?/giu, '').trim();
  if (!t) return { valore: undefined, riparazioni: [] };
  let punto: string;
  try { return { valore: JSON.parse(t), riparazioni: [] }; } catch (e) { punto = puntoDiRottura(t, e); }
  const inizi = [t.indexOf('{'), t.indexOf('[')].filter((x) => x >= 0);
  if (inizi.length === 0) return { valore: undefined, riparazioni: ['nessun JSON nel testo'], punto };
  // Una frase prima o dopo il JSON non è un errore di scrittura.
  for (const [apre, chiude] of [['{', '}'], ['[', ']']]) {
    const a = t.indexOf(apre);
    const b = t.lastIndexOf(chiude);
    if (a < 0 || b <= a || a !== Math.min(...inizi)) continue;
    try { return { valore: JSON.parse(t.slice(a, b + 1)), riparazioni: ['testo fuori dal JSON'], punto }; } catch { /* si legge con pazienza */ }
  }
  const l = new Lettore(t);
  l.i = Math.min(...inizi);
  const valore = l.valore(0, false);
  if (l.i < t.length && t.slice(l.i).trim()) l.riparazioni.add('testo in più dopo il JSON');
  return { valore, riparazioni: [...l.riparazioni], punto };
}

// ── Lo script o gli angoli dentro quel JSON ──

const NOMI_SEZIONI = ['GANCIO', 'RISPOSTA', 'SPIEGAZIONE', 'AZIONE', 'CTA'];
const eOggetto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** «{"GANCIO": {…}, "RISPOSTA": {…}}» invece di un elenco: le sezioni in fila, col loro nome. */
function sezioniDaNomi(o: Record<string, unknown>): Record<string, unknown>[] {
  const voci = Object.entries(o).filter(([k, v]) => NOMI_SEZIONI.includes(k.trim().toLocaleUpperCase('it')) && (typeof v === 'string' || eOggetto(v)));
  return voci.length >= 3 ? voci.map(([nome, v]) => (typeof v === 'string' ? { nome, testo: v } : { nome, ...(v as Record<string, unknown>) })) : [];
}

export interface RispostaLetta extends LetturaJson {
  /** L'oggetto con l'elenco cercato sotto `chiave`, o null. */
  oggetto: Record<string, unknown> | null;
}

/**
 * L'oggetto che ha l'elenco `chiave` (le sezioni dello script, gli angoli),
 * dovunque il modello l'abbia messo: in cima, dentro un elenco, sotto
 * un'altra chiave («script», «reel»), o con le sezioni per nome.
 */
export function oggettoConElenco(testo: string, chiave = 'sezioni'): RispostaLetta {
  const l = leggiJsonDelModello(testo);
  const scegli = (v: unknown, profondita = 0): Record<string, unknown> | null => {
    if (!v || profondita > 2) return null;
    if (Array.isArray(v)) {
      for (const x of v) { const r = scegli(x, profondita + 1); if (r) return r; }
      return null;
    }
    if (!eOggetto(v)) return null;
    if (Array.isArray(v[chiave]) && (v[chiave] as unknown[]).length > 0) return v;
    if (chiave === 'sezioni') {
      const perNome = eOggetto(v[chiave]) ? sezioniDaNomi(v[chiave] as Record<string, unknown>) : sezioniDaNomi(v);
      if (perNome.length) { l.riparazioni.push('sezioni scritte per nome'); return { ...v, sezioni: perNome }; }
    }
    for (const x of Object.values(v)) {
      if (x && typeof x === 'object') { const r = scegli(x, profondita + 1); if (r) return r; }
    }
    return null;
  };
  const trovato = scegli(l.valore);
  if (trovato) return { ...l, oggetto: trovato };
  // Prova dell'08/12 sera: Gemini manda gli angoli come elenco nudo
  // («[{…},{…}]», 2.744 caratteri, finito con STOP) senza la chiave «angoli».
  // Prima della revisione v7 JSON.parse li accettava; dopo, ogni lotto partiva
  // senza angoli e 7 script su 10 davano lo stesso esercizio. Un elenco di
  // oggetti senza la chiave è l'elenco cercato.
  const v = l.valore;
  if (Array.isArray(v) && v.length > 0 && v.every(eOggetto)) return { ...l, oggetto: { [chiave]: v } };
  return { ...l, oggetto: null };
}

/** Nella frase è rimasto un pezzo del JSON («Chiedi tutto", inquadratura": "Primo piano»). */
export const conCodice = (v: unknown): boolean => typeof v === 'string' && CODICE_NELLA_FRASE.test(v);

/**
 * Uno script riparato si tiene solo se c'è tutto: almeno quattro sezioni col
 * loro parlato e la didascalia, senza pezzi di JSON nelle frasi. A uno
 * troncato mancherebbe la fine.
 */
export function scriptIntero(o: Record<string, unknown> | null): boolean {
  const sezioni = Array.isArray(o?.sezioni) ? o.sezioni as unknown[] : [];
  return sezioni.length >= 4
    && sezioni.every((x) => eOggetto(x) && typeof x.testo === 'string' && x.testo.trim().length > 0 && !conCodice(x.testo) && !conCodice(x.testo_a_schermo))
    && !conCodice(o?.titolo_reel) && !conCodice(o?.caption_instagram)
    && typeof o?.caption_instagram === 'string' && o.caption_instagram.trim().length > 0;
}

/**
 * Lo script letto si può usare? Se la sintassi era giusta (anche con una frase
 * intorno al JSON) vale come prima; se è stato riparato, solo se c'è tutto.
 */
export function scriptUsabile(l: RispostaLetta): boolean {
  if (!l.oggetto) return false;
  return l.riparazioni.every((r) => r === 'testo fuori dal JSON') || scriptIntero(l.oggetto);
}

/** Cosa scrivere nei log quando una risposta è rotta: perché e dove, mai tutto il testo. */
export function comeEraRotta(l: RispostaLetta): { riparazioni: string[]; punto?: string; chiavi?: string[] } {
  return {
    riparazioni: [...new Set(l.riparazioni)],
    ...(l.punto ? { punto: l.punto } : {}),
    ...(!l.oggetto && eOggetto(l.valore) ? { chiavi: Object.keys(l.valore).slice(0, 8) } : {}),
  };
}
