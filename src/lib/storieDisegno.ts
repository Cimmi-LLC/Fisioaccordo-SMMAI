// Storie e recensioni: impaginazione (funzioni pure, provate nei test) e
// disegno su canvas.
//
// Prova del reparto social del 18/11/2026: il testo delle storie non era
// centrato nel riquadro. Il contenuto partiva sempre dall'alto (12% della
// storia, 25% con un template caricato) e scendeva: un quiz o una domanda
// corta lasciavano vuota la metà di sotto, su tutti e tre gli sfondi pronti.
// Nelle recensioni stelle, testo e nome erano allineati a sinistra e la card
// singola restava attaccata in alto. Ora il blocco si misura prima, poi si
// mette al centro della zona libera del template; ogni riga è centrata in
// orizzontale sulla metà della storia.

/** Larghezza di un testo con un certo font (in pratica ctx.measureText). */
export type Misura = (testo: string, font: string) => number;

export type Elemento =
  | { tipo: 'testo'; testo: string; x: number; y: number; font: string; colore: string; alfa?: number; ombra?: boolean }
  | { tipo: 'pillola'; x: number; y: number; w: number; h: number; riempi?: string; alfaRiempi?: number; bordo?: string; alfaBordo?: number }
  | { tipo: 'linea'; x1: number; x2: number; y: number; colore: string; spessore: number; alfa: number; sfumata: boolean }
  | { tipo: 'foto'; x: number; y: number; w: number; h: number; raggio: number }
  | { tipo: 'riquadro'; x: number; y: number; w: number; h: number; raggio: number; colore: string; alfa: number }
  | { tipo: 'card'; x: number; y: number; w: number; h: number; sfondo: string; barra: [string, string]; barraW: number }
  | { tipo: 'logo'; x: number; y: number; w: number; h: number };

export type Impaginato = {
  elementi: Elemento[];
  /** Zona libera del template (dove può stare il testo). */
  zona: { alto: number; basso: number };
  /** Dove sta davvero il blocco disegnato. */
  blocco: { alto: number; basso: number };
};

/** Parte sotto la riga di base occupata dalle lettere (g, p, q). */
const DISCESA = 0.25;

/**
 * Manda a capo un testo dentro una larghezza. Gli a capo scritti restano;
 * spazi doppi e spazi in fondo non contano (spostavano la riga a sinistra).
 */
export function aCapo(testo: string, maxW: number, font: string, misura: Misura): string[] {
  const righe: string[] = [];
  for (const paragrafo of String(testo || '').split('\n')) {
    const parole = paragrafo.split(/\s+/).filter(Boolean);
    let riga = '';
    for (const p of parole) {
      const prova = riga ? riga + ' ' + p : p;
      if (riga && misura(prova, font) > maxW) { righe.push(riga); riga = p; } else riga = prova;
    }
    if (riga) righe.push(riga);
  }
  return righe;
}

/** Luminosità relativa (0 nero, 1 bianco) di un #rrggbb; 0.5 se non si legge. */
export function luminanza(hex: string): number {
  const h = String(hex || '').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(h)) return 0.5;
  const lin = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * lin(parseInt(h.slice(0, 2), 16)) + 0.7152 * lin(parseInt(h.slice(2, 4), 16)) + 0.0722 * lin(parseInt(h.slice(4, 6), 16));
}

/** Sposta in verticale tutti gli elementi. */
function sposta(elementi: Elemento[], dy: number): Elemento[] {
  return elementi.map((e) => ({ ...e, y: e.y + dy }));
}

/**
 * Il riquadro del logo nelle storie senza template: in alto al centro, sotto
 * la barra del profilo di Instagram, al massimo 300×110 a 1080×1920, con le
 * proporzioni del logo. Revisione v7 (08/12/2026): «Sulle storie il logo non
 * esce» (le slide lo avevano, le storie non lo disegnavano).
 */
export function riquadroLogoStoria(W: number, H: number, logo: { w: number; h: number }): { x: number; y: number; w: number; h: number } {
  const maxW = Math.round(W * (300 / 1080)), maxH = Math.round(H * (110 / 1920));
  const lw = Math.max(1, logo.w || 1), lh = Math.max(1, logo.h || 1);
  const scala = Math.min(maxW / lw, maxH / lh);
  const w = Math.max(1, Math.round(lw * scala)), h = Math.max(1, Math.round(lh * scala));
  return { x: Math.round((W - w) / 2), y: Math.round(H * 0.105), w, h };
}

/** Il logo nelle storie senza template caricato (il template ha già il suo). */
function logoDellaStoria(W: number, H: number, logo: { w: number; h: number } | null | undefined, conTemplate: boolean): Extract<Elemento, { tipo: 'logo' }> | null {
  if (!logo || conTemplate || !(logo.w > 0) || !(logo.h > 0)) return null;
  return { tipo: 'logo', ...riquadroLogoStoria(W, H, logo) };
}

/** Inizio del blocco: al centro della zona, mai sopra il suo bordo alto. */
export function inizioCentrato(altezza: number, alto: number, basso: number): number {
  return alto + Math.max(0, (basso - alto - altezza) / 2);
}

export type StoriaDaImpaginare = {
  typeLabel?: string | null;
  emoji?: string | null;
  headline?: string | null;
  text?: string | null;
  cardType?: string | null;
  /** Quiz senza risposta giusta (opzioni che sono abitudini): adesivo sondaggio. */
  sondaggio?: boolean | null;
};

/**
 * Frase di cautela delle storie (revisione v5: mancava nel Mini Esercizio).
 * Si disegna sempre, in fondo e più piccola: se il testo è lungo si accorcia
 * il testo, mai la cautela.
 */
export const CAUTELA_STORIE = /Se il sintomo è nuovo, forte o peggiora, fatti vedere prima da un medico\.?/u;

/** Separa la frase di cautela dal resto del testo (dovunque sia scritta). */
export function separaCautela(testo: string): { resto: string; cautela: string | null } {
  const t = String(testo || '');
  const m = t.match(CAUTELA_STORIE);
  if (!m) return { resto: t, cautela: null };
  const resto = (t.slice(0, m.index) + t.slice((m.index || 0) + m[0].length)).replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
  return { resto, cautela: m[0].endsWith('.') ? m[0] : m[0] + '.' };
}

export type OpzioniStoria = {
  W: number;
  H: number;
  /** C'è un template caricato (logo in alto): zona libera fra 25% e 88%. */
  conTemplate: boolean;
  /** Famiglia del font, es. "'Montserrat', sans-serif". */
  font: string;
  primary: string;
  secondary: string;
  conFoto: boolean;
  misura: Misura;
  /**
   * Quiz (revisione v4, 27/11/2026): su Instagram il quiz è un adesivo, non
   * una scritta. Le opzioni A, B, C non vanno in grafica: resta uno spazio
   * vuoto. «guida» (anteprima) ci scrive «aggiungi qui l'adesivo quiz»
   * dentro un riquadro tratteggiato; «vuoto» (file da scaricare) lo lascia
   * libero.
   */
  adesivoQuiz?: 'guida' | 'vuoto';
  /** Colore dell'etichetta della tipologia (di serie `primary`). Sfondo «Come i post». */
  accento?: string;
  /** Carattere dei titoli (di serie `font`), es. «'Fraunces', serif» col suo peso. */
  fontTitolo?: { famiglia: string; peso: number } | null;
  /** Misure del logo del brand (revisione v7): senza template va in alto e il testo scende. */
  logo?: { w: number; h: number } | null;
};

/** Altezza dello spazio lasciato all'adesivo quiz di Instagram. */
export const ALTEZZA_ADESIVO_QUIZ = 380;

/** Ricuce le frasi che il modello spezza con un a capo a metà. */
export function ricuciFrasi(testo: string): string {
  if (!testo) return testo;
  const out: string[] = [];
  for (const riga of testo.split('\n')) {
    const cur = riga.trim();
    if (!cur) continue;
    if (out.length > 0) {
      const prev = out[out.length - 1];
      const fineFrase = /[.!?:;…)]$/.test(prev);
      const voceElenco = /^([A-C][.)]|\d+[.)]|[-•])\s/.test(cur);
      if (!fineFrase && !voceElenco) { out[out.length - 1] = prev + ' ' + cur; continue; }
    }
    out.push(cur);
  }
  return out.join('\n');
}

/** Impagina una storia (quiz, curiosità, consiglio, mito, domanda...): badge, foto o emoji, titolo, testo. */
export function impaginaStoria(storia: StoriaDaImpaginare, o: OpzioniStoria): Impaginato {
  const { W, H, font: fn, primary, secondary, misura } = o;
  const accento = o.accento || primary;
  const logo = logoDellaStoria(W, H, o.logo, o.conTemplate);
  const alto = o.conTemplate ? Math.round(H * 0.25) : Math.max(Math.round(H * 0.12), logo ? logo.y + logo.h + 40 : 0);
  const basso = o.conTemplate ? Math.round(H * 0.88) : Math.round(H * 0.92);
  const PAD = 90, cW = W - PAD * 2, cx = W / 2;
  const isAnswer = storia.cardType === 'quiz_risposta';
  // Sulla domanda del quiz c'è l'adesivo di Instagram: niente foto, niente opzioni scritte.
  const domandaQuiz = storia.cardType === 'quiz_domanda';
  const el: Elemento[] = [];
  let cy = 0;
  let fondo = 0;

  // Badge della tipologia (senza scritta niente pillola: era il «pallino vuoto» della revisione v4)
  const bTxt = String(storia.typeLabel || '').trim().toUpperCase();
  if (bTxt) {
    const bFont = '700 30px ' + fn;
    const bw = misura(bTxt, bFont) + 56, bh = 52;
    el.push({ tipo: 'pillola', x: (W - bw) / 2, y: cy, w: bw, h: bh, riempi: accento, alfaRiempi: 0.14, bordo: accento, alfaBordo: 0.35 });
    el.push({ tipo: 'testo', testo: bTxt, x: cx, y: cy + 35, font: bFont, colore: accento });
    fondo = cy + bh;
    cy += bh + 28;
  }

  // Foto (riquadro centrato) oppure emoji
  if (o.conFoto && !domandaQuiz) {
    const { w: imgW, h: imgH } = riquadroFotoStoria(W);
    el.push({ tipo: 'foto', x: (W - imgW) / 2, y: cy, w: imgW, h: imgH, raggio: 32 });
    fondo = cy + imgH;
    cy += imgH + 32;
  } else if (storia.emoji) {
    el.push({ tipo: 'testo', testo: storia.emoji, x: cx, y: cy + 86, font: '96px serif', colore: primary });
    fondo = cy + 86 + 96 * DISCESA;
    cy += 120;
  }

  // Titolo
  const hlFs = isAnswer ? 62 : 72, hlLh = hlFs * 1.25;
  const hlFont = o.fontTitolo
    ? o.fontTitolo.peso + ' ' + hlFs + "px '" + o.fontTitolo.famiglia + "', serif"
    : '900 ' + hlFs + 'px ' + fn;
  const titolo = aCapo(storia.headline || '', cW, hlFont, misura);
  titolo.forEach((r, k) => {
    const y = cy + hlFs + k * hlLh;
    el.push({ tipo: 'testo', testo: r, x: cx, y, font: hlFont, colore: secondary, ombra: luminanza(secondary) > 0.55 });
    fondo = y + hlFs * DISCESA;
  });
  cy += hlFs + titolo.length * hlLh + 18;

  // Separatore
  el.push({ tipo: 'linea', x1: W * 0.25, x2: W * 0.75, y: cy, colore: secondary, spessore: 2.5, alfa: 0.6, sfumata: true });
  fondo = Math.max(fondo, cy);
  cy += 28;

  // Testo: paragrafi; le opzioni del quiz (A. B. C.) più grandi e colorate.
  // La cautela si toglie dal testo e va in fondo, sempre (vedi CAUTELA_STORIE).
  const { resto, cautela } = separaCautela(storia.text || '');
  const fsC = 32, lhC = fsC * 1.25, fontC = 'italic 500 ' + fsC + 'px ' + fn;
  const righeCautela = cautela ? aCapo(cautela, cW, fontC, misura) : [];
  const spazioCautela = righeCautela.length ? 24 + righeCautela.length * lhC : 0;
  const paragrafi = ricuciFrasi(resto).split('\n').map((p) => p.trim()).filter(Boolean)
    .filter((p) => !(domandaQuiz && /^[A-D][.) ]/.test(p)));
  for (const p of paragrafi) {
    const isOpt = /^[A-C][.) ]/.test(p);
    const fs = isOpt ? 46 : 42, lh = fs * 1.2;
    const f = (isOpt ? '700' : '400') + ' ' + fs + 'px ' + fn;
    const colore = isOpt ? secondary : primary;
    const righe = aCapo(p, cW, f, misura);
    righe.forEach((r, k) => {
      const y = cy + fs + k * lh;
      el.push({ tipo: 'testo', testo: r, x: cx, y, font: f, colore, ombra: luminanza(colore) > 0.55 });
      fondo = y + fs * DISCESA;
    });
    cy += fs + righe.length * lh + (isOpt ? 8 : 10);
    if (cy > basso - alto - spazioCautela) break;
  }

  if (righeCautela.length) {
    cy += 24;
    righeCautela.forEach((r, k) => {
      const y = cy + fsC + k * lhC;
      el.push({ tipo: 'testo', testo: r, x: cx, y, font: fontC, colore: primary, alfa: 0.85 });
      fondo = y + fsC * DISCESA;
    });
    cy += fsC + righeCautela.length * lhC;
  }

  // Spazio per l'adesivo quiz, poi l'invito alla risposta
  if (domandaQuiz) {
    const aW = Math.round(W * 0.72), aH = ALTEZZA_ADESIVO_QUIZ;
    if ((o.adesivoQuiz || 'guida') === 'guida') {
      el.push({ tipo: 'riquadro', x: (W - aW) / 2, y: cy, w: aW, h: aH, raggio: 36, colore: '#8a8fa3', alfa: 0.8 });
      el.push({ tipo: 'testo', testo: 'aggiungi qui', x: cx, y: cy + aH / 2 - 8, font: 'italic 500 36px ' + fn, colore: '#8a8fa3', alfa: 0.9 });
      el.push({ tipo: 'testo', testo: storia.sondaggio ? "l'adesivo sondaggio" : "l'adesivo quiz", x: cx, y: cy + aH / 2 + 40, font: 'italic 500 36px ' + fn, colore: '#8a8fa3', alfa: 0.9 });
    }
    fondo = cy + aH;
    cy += aH + 40;
    // Sondaggio (v5): non c'è una risposta giusta, la storia dopo continua il discorso.
    el.push({ tipo: 'testo', testo: storia.sondaggio ? '👉 Continua nella prossima storia' : '👉 La risposta è nella prossima storia', x: cx, y: cy, font: 'italic 500 34px ' + fn, colore: secondary, alfa: 0.75 });
    fondo = cy + 34 * DISCESA;
  }

  const inizio = inizioCentrato(fondo, alto, basso);
  return { elementi: [...(logo ? [logo] : []), ...sposta(el, inizio)], zona: { alto, basso }, blocco: { alto: inizio, basso: inizio + fondo } };
}

export type Recensione = { name?: string | null; text?: string | null; stars?: number | null };

export type OpzioniRecensioni = {
  W: number;
  H: number;
  conTemplate: boolean;
  font: string;
  misura: Misura;
  colori: {
    titolo: string; autore: string; testo: string;
    p1: string; p2: string;
    card: string; stellaVuota: string; pillolaTitolo: string;
  };
  /** Nome da scrivere quando la recensione non ne ha uno. */
  senzaNome?: string;
  /** Titolo della storia (vedi titoloRecensioni). */
  titolo?: string;
  /** Misure del logo del brand (revisione v7), come nelle storie. */
  logo?: { w: number; h: number } | null;
};

/**
 * Titolo della storia di recensioni secondo la persona del Brand Kit. Prova
 * dal vivo del 01/12/2026: con persona «Io» la grafica diceva «Cosa dicono
 * di noi:».
 */
export function titoloRecensioni(persona: unknown): string {
  return String(persona || '').trim().toLocaleLowerCase('it') === 'io' ? 'Cosa dicono di me:' : 'Cosa dicono di noi:';
}

/** Impagina una storia di recensioni: titolo «Cosa dicono di noi:» (o «di me:») e da 1 a 3 card. */
export function impaginaRecensioni(lista: Recensione[], o: OpzioniRecensioni): Impaginato {
  const { W, H, font: fn, misura, colori } = o;
  const n = Math.max(1, lista.length);
  const logo = logoDellaStoria(W, H, o.logo, o.conTemplate);
  // Con il logo il titolo (che si disegna sopra SAFE_TOP, alto 52) parte 30 px sotto il logo.
  const SAFE_TOP = o.conTemplate ? Math.round(H * 0.25) : Math.max(120, logo ? logo.y + logo.h + 30 + 52 : 0);
  const SAFE_BOT = H - 60;
  const AVAIL = SAFE_BOT - SAFE_TOP;
  const PAD = 56, CARD_W = W - PAD * 2, cx = W / 2;
  const TITLE_FS = 52;
  const STAR_FS = n === 1 ? 44 : n === 2 ? 38 : 32;
  const TEXT_FS = n === 1 ? 38 : n === 2 ? 34 : 28;
  const NAME_FS = n === 1 ? 34 : n === 2 ? 30 : 26;
  const LH = TEXT_FS * 1.6, INNER_H = 36, INNER_W = 36, BAR_W = 8;
  // Testo centrato sulla card: stessa distanza dai due bordi (barra compresa).
  const MAX_TEXT_W = CARD_W - (BAR_W + INNER_W) * 2;
  const textFont = '400 ' + TEXT_FS + 'px ' + fn;
  const NAME_AREA = 18 + 1 + 16 + NAME_FS + INNER_H;

  const righeDi = (r: Recensione) => aCapo(r.text || '', MAX_TEXT_W, textFont, misura);
  const naturale = lista.map((r) => INNER_H + STAR_FS + 14 + Math.ceil(Math.max(1, righeDi(r).length) * LH) + NAME_AREA);

  const TITLE_BLOCK = TITLE_FS + 32;
  const cardsAvail = AVAIL - TITLE_BLOCK;
  const totNat = naturale.reduce((a, b) => a + b, 0);
  const gaps = lista.length - 1;
  const GAP = Math.min(48, Math.max(14, gaps > 0 ? (cardsAvail - totNat) / gaps : 0));
  const altezze = totNat + GAP * gaps <= cardsAvail
    ? naturale
    : naturale.map((h) => Math.max(120, Math.floor(h * (cardsAvail / (totNat + 14 * gaps)))));

  // Blocco intero (pillola del titolo + card) al centro della zona libera.
  const zonaAlto = SAFE_TOP - TITLE_FS + 2;
  const altezzaBlocco = (TITLE_FS - 2) + TITLE_BLOCK + altezze.reduce((a, b) => a + b, 0) + GAP * gaps;
  const inizio = inizioCentrato(altezzaBlocco, zonaAlto, SAFE_BOT);
  const titleY = inizio + TITLE_FS - 2;

  const el: Elemento[] = [];
  const titolo = o.titolo || titoloRecensioni('noi');
  const tFont = '900 ' + TITLE_FS + 'px ' + fn;
  const tW = misura(titolo, tFont), pillPad = 28, pillH = TITLE_FS + 20;
  el.push({ tipo: 'pillola', x: (W - tW) / 2 - pillPad, y: titleY - TITLE_FS + 2, w: tW + pillPad * 2, h: pillH, riempi: colori.pillolaTitolo });
  el.push({ tipo: 'testo', testo: titolo, x: cx, y: titleY, font: tFont, colore: colori.titolo });
  el.push({ tipo: 'linea', x1: W * 0.3, x2: W * 0.7, y: titleY + 16, colore: colori.titolo, spessore: 2.5, alfa: 0.67, sfumata: true });

  let cy = titleY + TITLE_BLOCK;
  lista.forEach((rev, ri) => {
    const cH = altezze[ri];
    const stelle = Math.min(5, Math.max(1, Number(rev.stars) || 5));
    const nome = String(rev.name || '').trim() || o.senzaNome || 'Paziente';
    el.push({ tipo: 'card', x: PAD, y: cy, w: CARD_W, h: cH, sfondo: colori.card, barra: [colori.p1, colori.p2], barraW: BAR_W });

    let iy = cy + INNER_H;
    // Stelle centrate: la terza sta sulla metà della storia.
    for (let i = 0; i < 5; i++) {
      el.push({ tipo: 'testo', testo: '★', x: cx + (i - 2) * (STAR_FS + 2), y: iy + STAR_FS, font: STAR_FS + 'px serif', colore: i < stelle ? colori.p2 : colori.stellaVuota });
    }
    iy += STAR_FS + 14;

    const textAreaH = cH - INNER_H - STAR_FS - 14 - NAME_AREA;
    const maxLines = Math.max(2, Math.floor(textAreaH / LH));
    const righe = righeDi(rev);
    const mostrate = righe.slice(0, maxLines);
    if (righe.length > maxLines) mostrate[mostrate.length - 1] += '...';
    for (const r of mostrate) {
      el.push({ tipo: 'testo', testo: r, x: cx, y: iy + TEXT_FS, font: textFont, colore: colori.testo });
      iy += LH;
    }

    iy += 18;
    el.push({ tipo: 'linea', x1: cx - MAX_TEXT_W / 2, x2: cx + MAX_TEXT_W / 2, y: iy, colore: colori.p1, spessore: 1, alfa: 0.15, sfumata: false });
    iy += 16;
    el.push({ tipo: 'testo', testo: '- ' + nome, x: cx, y: iy + NAME_FS, font: '700 ' + NAME_FS + 'px ' + fn, colore: colori.autore });

    cy += cH + (ri < lista.length - 1 ? GAP : 0);
  });

  return { elementi: logo ? [logo, ...el] : el, zona: { alto: zonaAlto, basso: SAFE_BOT }, blocco: { alto: inizio, basso: inizio + altezzaBlocco } };
}

// ── Disegno ─────────────────────────────────────────────────────────────

/** Rettangolo con gli angoli tondi (solo il tracciato). */
/**
 * Punto della foto da tenere al centro del ritaglio (0-1 da sinistra e
 * dall'alto); `h`, se si sa, è l'altezza del volto (0-1 dell'altezza della foto).
 */
export type Fuoco = { x: number; y: number; h?: number };

/** Il riquadro della foto in una storia larga W (713×442 a 1080): serve anche al semaforo e al punto focale. */
export function riquadroFotoStoria(W = 1080): { w: number; h: number } {
  const w = Math.round(W * 0.66);
  return { w, h: Math.round(w * 0.62) };
}

/**
 * Fuoco di serie. Revisione v4: in 2-3 storie su 10 la foto del dottore era
 * tagliata sotto gli occhi o alla bocca, perché il ritaglio stava al centro.
 * In una foto verticale (ritratto) il volto sta nel terzo alto: il ritaglio
 * si centra al 30% dall'alto. Nelle orizzontali resta al centro.
 */
export function fuocoDiSerie(fw: number, fh: number): Fuoco {
  return fh > fw ? { x: 0.5, y: 0.3 } : { x: 0.5, y: 0.5 };
}

/** Ritaglio «cover» di una foto fw×fh in un riquadro bw×bh, centrato sul fuoco ma dentro la foto. */
export function ritaglioCover(fw: number, fh: number, bw: number, bh: number, fuoco?: Fuoco | null): { sx: number; sy: number; sw: number; sh: number } {
  const f = fuoco || fuocoDiSerie(fw, fh);
  const sR = fw / fh, dR = bw / bh;
  let sw = fw, sh = fh;
  if (sR > dR) sw = fh * dR; else sh = fw / dR;
  const dentro = (v: number, max: number) => Math.min(Math.max(0, v), Math.max(0, max));
  return {
    sx: dentro(f.x * fw - sw / 2, fw - sw),
    sy: dentro(f.y * fh - sh / 2, fh - sh),
    sw,
    sh,
  };
}

/**
 * Vero se il ritaglio taglia il volto: la fascia del volto (centro ± metà
 * dell'altezza, più un margine per fronte e mento) esce dal riquadro. Serve
 * il punto focale con l'altezza del volto; senza, non si sa e torna false.
 */
export function voltoTagliato(fw: number, fh: number, bw: number, bh: number, fuoco?: Fuoco | null): boolean {
  if (!fuoco || !fuoco.h || fuoco.h <= 0 || !fw || !fh) return false;
  const { sy, sh } = ritaglioCover(fw, fh, bw, bh, fuoco);
  const mezzo = (fuoco.h * fh * 1.1) / 2;
  const cima = fuoco.y * fh - mezzo;
  const fondoVolto = fuoco.y * fh + mezzo;
  return cima < sy - 1 || fondoVolto > sy + sh + 1;
}

export function rettangoloTondo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r); ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r); ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
}

const alfaHex = (a: number) => Math.round(Math.min(1, Math.max(0, a)) * 255).toString(16).padStart(2, '0');

type Immagine = CanvasImageSource & { width: number; height: number };

/** Disegna gli elementi impaginati. Tutti i testi sono centrati sulla loro x. */
export function dipingi(ctx: CanvasRenderingContext2D, elementi: Elemento[], foto?: Immagine | null, opz: { fuoco?: Fuoco | null; logo?: Immagine | null } = {}): void {
  for (const e of elementi) {
    ctx.save();
    if (e.tipo === 'testo') {
      ctx.font = e.font; ctx.fillStyle = e.colore; ctx.textAlign = 'center';
      if (e.alfa !== undefined) ctx.globalAlpha = e.alfa;
      if (e.ombra) { ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 10; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 1; }
      ctx.fillText(e.testo, e.x, e.y);
    } else if (e.tipo === 'pillola') {
      if (e.riempi) {
        ctx.globalAlpha = e.alfaRiempi ?? 1; ctx.fillStyle = e.riempi;
        rettangoloTondo(ctx, e.x, e.y, e.w, e.h, e.h / 2); ctx.fill();
      }
      if (e.bordo) {
        ctx.globalAlpha = e.alfaBordo ?? 1; ctx.strokeStyle = e.bordo; ctx.lineWidth = 1.5;
        rettangoloTondo(ctx, e.x, e.y, e.w, e.h, e.h / 2); ctx.stroke();
      }
    } else if (e.tipo === 'linea') {
      if (e.sfumata && /^#[0-9a-f]{6}$/i.test(e.colore)) {
        const g = ctx.createLinearGradient(e.x1, 0, e.x2, 0);
        g.addColorStop(0, e.colore + '00'); g.addColorStop(0.5, e.colore + alfaHex(e.alfa)); g.addColorStop(1, e.colore + '00');
        ctx.strokeStyle = g;
      } else {
        ctx.strokeStyle = e.colore; ctx.globalAlpha = e.alfa;
      }
      ctx.lineWidth = e.spessore;
      ctx.beginPath(); ctx.moveTo(e.x1, e.y); ctx.lineTo(e.x2, e.y); ctx.stroke();
    } else if (e.tipo === 'foto') {
      if (foto && foto.width && foto.height) {
        // Ritaglio «cover» centrato sul volto (o sul terzo alto dei ritratti).
        const { sx, sy, sw, sh } = ritaglioCover(foto.width, foto.height, e.w, e.h, opz.fuoco);
        rettangoloTondo(ctx, e.x, e.y, e.w, e.h, e.raggio); ctx.clip();
        ctx.drawImage(foto, sx, sy, sw, sh, e.x, e.y, e.w, e.h);
      }
    } else if (e.tipo === 'logo') {
      if (opz.logo && opz.logo.width && opz.logo.height) ctx.drawImage(opz.logo, e.x, e.y, e.w, e.h);
    } else if (e.tipo === 'riquadro') {
      ctx.globalAlpha = e.alfa; ctx.strokeStyle = e.colore; ctx.lineWidth = 4; ctx.setLineDash([22, 16]);
      rettangoloTondo(ctx, e.x, e.y, e.w, e.h, e.raggio); ctx.stroke();
    } else if (e.tipo === 'card') {
      ctx.shadowColor = 'rgba(0,0,0,0.13)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 5;
      ctx.fillStyle = e.sfondo; rettangoloTondo(ctx, e.x, e.y, e.w, e.h, 32); ctx.fill();
      ctx.restore(); ctx.save();
      const g = ctx.createLinearGradient(0, e.y, 0, e.y + e.h);
      g.addColorStop(0, e.barra[0]); g.addColorStop(1, e.barra[1]);
      ctx.fillStyle = g; rettangoloTondo(ctx, e.x, e.y, e.barraW, e.h, 4); ctx.fill();
    }
    ctx.restore();
  }
}

// ── Sfondi pronti (revisione 03/11) ─────────────────────────────────────
// Un terapista un template grafico non ce l'ha: senza upload si usano questi
// sfondi, disegnati coi colori del brand. Il logo NON è mai uno sfondo.
export const SFONDI_PRONTI = [
  { id: 'morbido', label: 'Morbido' },
  { id: 'angoli', label: 'Angoli' },
  { id: 'banda', label: 'Banda' },
] as const;

export function disegnaSfondo(ctx: CanvasRenderingContext2D, W: number, H: number, colors: string[] | null | undefined, variant?: string | null): void {
  const p1 = (colors && colors[0]) || '#554697';
  const p2 = (colors && colors[1]) || p1;
  // Base sempre chiara e leggibile.
  ctx.fillStyle = '#f7f7fa'; ctx.fillRect(0, 0, W, H);
  ctx.save();
  if (variant === 'angoli') {
    ctx.globalAlpha = 0.12; ctx.fillStyle = p1;
    ctx.beginPath(); ctx.arc(0, 0, W * 0.45, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.10; ctx.fillStyle = p2;
    ctx.beginPath(); ctx.arc(W, H, W * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = p1;
    ctx.fillRect(0, 0, W, 14);
  } else if (variant === 'banda') {
    ctx.globalAlpha = 0.08; ctx.fillStyle = p1;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.30); ctx.lineTo(W, H * 0.14); ctx.lineTo(W, H * 0.40); ctx.lineTo(0, H * 0.56); ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.10; ctx.fillStyle = p2;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.78); ctx.lineTo(W, H * 0.64); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = p1;
    ctx.fillRect(0, H - 14, W, 14);
  } else { // morbido
    ctx.globalAlpha = 0.10; ctx.fillStyle = p1;
    ctx.beginPath(); ctx.ellipse(W * 0.92, H * 0.10, W * 0.5, W * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.08; ctx.fillStyle = p2;
    ctx.beginPath(); ctx.ellipse(W * 0.06, H * 0.92, W * 0.55, W * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
