// Testi di prova delle 3 slide del template a layout.
//
// Prima il template mostrava una frase fissa per paziente («Perché rimandi
// sempre quel controllo») anche a chi vende un gestionale agli studi. Qui i
// testi li scrive Gemini dal Brand Kit, rivolti al pubblico vero del brand,
// con le parole dei clienti quando ci sono; se la risposta non è valida si
// usa il segnaposto della professione.
//
// File PURO, specchiato in supabase/functions/_shared/brand/layoutCopy.ts.

import type { PlaceholderCopy } from './genesisPrompt.ts';
import { claimSanitari, coseDelBrandIn, pubblicoDelBrand } from './metodoCopy.ts';
import { alSingolare, causeEscluse, promozioniSanitarie } from './semaforo.ts';

export type TestiProva = {
  etichetta: string;
  copertina: { titolo: string; sotto: string };
  contenuto: { titolo: string; testo: string };
  chiusura: { titolo: string; testo: string };
};

export type BrandPerTesti = {
  nome_business?: string | null;
  professione?: string | null;
  descrizione?: string | null;
  target_pazienti?: string | null;
  servizi?: string[] | null;
  vantaggi_competitivi?: string[] | null;
  cta_suggerite?: string[] | null;
  frasi_pazienti?: string[] | null;
  convinzione_da_ribaltare?: string | null;
  /** «io» o «noi» (Brand Kit, persona di scrittura). */
  persona_scrittura?: string | null;
  /** Profilo sanitario: niente promesse né promozioni nei testi di prova. */
  sanitario?: boolean;
  /** Cose da non dire del Brand Kit. */
  parole_da_evitare?: string[] | null;
};

/** Le sei frasi dei testi di prova, in fila. */
function frasiDi(t: TestiProva): string[] {
  return [t.etichetta, t.copertina.titolo, t.copertina.sotto, t.contenuto.titolo, t.contenuto.testo, t.chiusura.titolo, t.chiusura.testo];
}

/**
 * Cosa non va nei testi di prova, in parole che il modello capisce. Prova dal
 * vivo del 01/12/2026: sul brand di test (cervicale e vertigini, persona
 * «Io») il template mostrava «Il segreto per dire addio alla cervicalgia?» e
 * «Il nostro approccio… terapia manuale specifica e duratura».
 */
export function problemiTestiProva(t: TestiProva, b: Pick<BrandPerTesti, 'sanitario' | 'parole_da_evitare'>): string[] {
  const tutto = frasiDi(t).join('\n').replace(/\*/g, '');
  const out: string[] = [];
  if (b.sanitario) {
    for (const c of claimSanitari(tutto)) out.push(`promessa che un profilo sanitario non pubblica (${c.cosa}): «${c.frase}»`);
    for (const v of [...promozioniSanitarie(tutto), ...causeEscluse(tutto)]) out.push(`${v.perche} «${v.frase}»`);
  }
  for (const w of coseDelBrandIn(tutto, b.parole_da_evitare)) out.push(`parola che il brand non dice: «${w}»`);
  return [...new Set(out)];
}

/** Con la persona «io» le forme fisse al plurale si portano al singolare («Il nostro approccio» → «Il mio approccio»). */
export function testiPerPersona(t: TestiProva, persona: unknown): TestiProva {
  if (String(persona || '').trim().toLocaleLowerCase('it') !== 'io') return t;
  const s = (x: string) => alSingolare(x);
  return {
    etichetta: s(t.etichetta),
    copertina: { titolo: s(t.copertina.titolo), sotto: s(t.copertina.sotto) },
    contenuto: { titolo: s(t.contenuto.titolo), testo: s(t.contenuto.testo) },
    chiusura: { titolo: s(t.chiusura.titolo), testo: s(t.chiusura.testo) },
  };
}

function lista(v: string[] | null | undefined, max: number): string {
  return (Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && x.trim()).slice(0, max).join('; ');
}

export function promptTestiProva(b: BrandPerTesti, feedback?: string, problemi: string[] = []): string {
  const io = String(b.persona_scrittura || '').trim().toLocaleLowerCase('it') === 'io';
  const vietate = lista(b.parole_da_evitare, 12);
  const righe = [
    'Scrivi i testi di prova di un carosello Instagram per questo brand. Servono a far vedere il template: devono sembrare un post vero, pubblicabile così.',
    '',
    'BRAND',
    'Nome: ' + (b.nome_business || 'Studio'),
    b.professione ? 'Attività: ' + b.professione : '',
    b.descrizione ? 'Descrizione: ' + b.descrizione : '',
    b.target_pazienti ? 'A chi parla (il pubblico dei post): ' + b.target_pazienti : '',
    lista(b.servizi, 6) ? 'Servizi: ' + lista(b.servizi, 6) : '',
    lista(b.vantaggi_competitivi, 4) ? 'Vantaggi: ' + lista(b.vantaggi_competitivi, 4) : '',
    lista(b.cta_suggerite, 3) ? 'Inviti all\'azione del brand: ' + lista(b.cta_suggerite, 3) : '',
    lista(b.frasi_pazienti, 8) ? 'Parole vere dei clienti (usale): ' + lista(b.frasi_pazienti, 8) : '',
    b.convinzione_da_ribaltare ? 'Convinzione da ribaltare: ' + b.convinzione_da_ribaltare : '',
    feedback ? '\nRICHIESTA DEL CLIENTE (ha la precedenza): ' + feedback : '',
    '',
    'REGOLE',
    '- Italiano semplice e corretto, frasi che direbbe una persona, rivolte al pubblico del brand (non ad altri).',
    '- Copertina: un aggancio di massimo 8 parole, una domanda o un\'affermazione controcorrente su un problema concreto del pubblico. Metti UNA parola chiave fra asterischi, es. «Quanti *buchi* hai nel lunedì?».',
    '- Sottotitolo di copertina: massimo 10 parole.',
    '- Slide di contenuto: titolo di massimo 9 parole e testo di massimo 30 parole con un consiglio o un fatto concreto. Puoi mettere fra asterischi UNA frase breve del testo.',
    '- Chiusura: titolo di massimo 6 parole con un\'azione; testo di massimo 45 caratteri che diventa il pulsante (es. ' + (io ? '«Scrivimi in direct per parlarne»' : '«Scrivici in direct per parlarne»') + ').',
    '- Etichetta: chi è il pubblico in massimo 4 parole (es. «Studi e centri sanitari», «Per chi ha mal di schiena»).',
    '- Numeri, prezzi e durate solo se sono scritti qui sopra nel brand: mai inventarli. Niente statistiche inventate.',
    '- Niente emoji, niente lineette lunghe, niente «sbloccare», niente parole in inglese se c\'è quella italiana.',
    io ? '- Chi pubblica parla in prima persona singolare: io, il mio studio, «Scrivimi», «Prenota con me». Mai noi, nostro, «Scrivici».' : '',
    b.sanitario ? '- Profilo sanitario: niente promesse di risultato (guarire, «dire addio», sparire, duraturo, definitivo, risolvere il tuo problema, in poche sedute), niente prezzi, sconti, «gratis» o scadenze, e mai escludere una causa medica («non è l\'orecchio»). Di\' cosa fai, per chi e come.' : '',
    vietate ? '- Cose che il brand non dice mai: ' + vietate + '.' : '',
    problemi.length ? '\nLA VERSIONE DI PRIMA NON ANDAVA (correggi):\n' + problemi.map((p) => '- ' + p).join('\n') : '',
    '',
    'Rispondi solo con JSON:',
    '{"etichetta":"…","copertina":{"titolo":"…","sotto":"…"},"contenuto":{"titolo":"…","testo":"…"},"chiusura":{"titolo":"…","testo":"…"}}',
  ];
  return righe.filter((r) => r !== '').join('\n');
}

function pulisci(s: unknown, max: number): string {
  const t = String(s ?? '')
    .replace(/\s+[‒–—―]\s+/g, ': ')
    .replace(/[‒–—―]/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  return t.length > max ? '' : t;
}

/** Testo valido o null: lunghezze massime e asterischi in coppia. */
export function leggiTestiProva(raw: string): TestiProva | null {
  try {
    const o = JSON.parse(String(raw || '').replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());
    const t: TestiProva = {
      etichetta: pulisci(o?.etichetta, 34),
      copertina: { titolo: pulisci(o?.copertina?.titolo, 70), sotto: pulisci(o?.copertina?.sotto, 80) },
      contenuto: { titolo: pulisci(o?.contenuto?.titolo, 80), testo: pulisci(o?.contenuto?.testo, 220) },
      chiusura: { titolo: pulisci(o?.chiusura?.titolo, 50), testo: pulisci(o?.chiusura?.testo, 60) },
    };
    if (!t.copertina.titolo || !t.contenuto.titolo || !t.chiusura.titolo) return null;
    for (const s of [t.copertina.titolo, t.copertina.sotto, t.contenuto.titolo, t.contenuto.testo, t.chiusura.titolo, t.chiusura.testo]) {
      if ((s.match(/\*/g) || []).length % 2 !== 0) return null;
    }
    return t;
  } catch {
    return null;
  }
}

/** «PERCHÉ LA SPALLA FA MALE» → «Perché la spalla fa male». */
function frase(s: string): string {
  const t = s.trim();
  if (t !== t.toLocaleUpperCase('it')) return t;
  const basso = t.toLocaleLowerCase('it');
  return basso.charAt(0).toLocaleUpperCase('it') + basso.slice(1);
}

/** Riserva: il segnaposto della professione, in minuscolo normale. */
export function testiDaSegnaposto(copy: PlaceholderCopy): TestiProva {
  return {
    etichetta: frase(copy.cover.kicker),
    copertina: { titolo: frase(copy.cover.title), sotto: '' },
    contenuto: { titolo: frase(copy.content.title), testo: copy.content.body },
    chiusura: { titolo: frase(copy.cta.title), testo: copy.cta.body },
  };
}

/**
 * Riserva per chi parla ai titolari (un gestionale, un'agenzia): il
 * segnaposto della professione è scritto per i pazienti e GestioMed si
 * ritrovava «Perché rimandi sempre quel controllo».
 */
export const TESTI_PROVA_B2B: TestiProva = {
  etichetta: 'Per studi e centri',
  copertina: { titolo: 'Il *buco* in agenda non nasce dalla disdetta', sotto: 'Nasce da quello che succede dopo' },
  contenuto: { titolo: 'Conta chi richiama, e quando', testo: 'Una disdetta lascia un posto libero.\n*Diventa un buco se nessuno richiama.*' },
  chiusura: { titolo: 'Parliamone', testo: 'Scrivici in direct per parlarne' },
};

/** Testi di riserva giusti per il pubblico del brand. */
export function testiDiRiserva(b: BrandPerTesti & { avatar_type?: string | null }, copy: PlaceholderCopy): TestiProva {
  return pubblicoDelBrand(b) === 'B2B' ? TESTI_PROVA_B2B : testiDaSegnaposto(copy);
}
