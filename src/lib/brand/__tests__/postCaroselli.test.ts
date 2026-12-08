// Regole pure della sezione Post e caroselli (note revisione v4, 27/11/2026).
import { describe, it, expect } from 'vitest';
import {
  eAvvisoDiServizio, parolaChiave, parolaChiaveSicura, parolaSulTema, ctaDecisa, unaSolaCta, senzaInviti, pluraleConIo, ctaPerPersona,
  ultimiContenuti, paroleDelTema, fotoPerTema, fotoAbbastanzaGrande, postoFoto, slideDaCopy, copertinaTroppoLunga, stimaTempi,
} from '../postCaroselli.ts';
import type { CopiaConCta } from '../postCaroselli.ts';

describe('avviso di servizio', () => {
  it('riconosce chiusure, ferie, orari e «come prenotare»', () => {
    expect(eAvvisoDiServizio('Lo studio resta chiuso dal 24 dicembre al 6 gennaio: come prenotare per gennaio')).toBe(true);
    expect(eAvvisoDiServizio('Ferie di agosto: dal 10 al 25 siamo chiusi')).toBe(true);
    expect(eAvvisoDiServizio('Nuovi orari dello studio da gennaio')).toBe(true);
    expect(eAvvisoDiServizio('Ci trasferiamo nella nuova sede di via Roma')).toBe(true);
  });

  it('non scambia un tema di salute per un avviso', () => {
    expect(eAvvisoDiServizio('Spalla chiusa e rigida al mattino')).toBe(false);
    expect(eAvvisoDiServizio('mal di schiena da scrivania')).toBe(false);
    expect(eAvvisoDiServizio('Stretching o rinforzo per il collo')).toBe(false);
  });
});

describe('parola chiave della CTA', () => {
  it('viene dal tema chiesto, non dall\'esempio del prompt', () => {
    expect(parolaChiave('vertigini e dolore al collo', 'Stretching o rinforzo: cosa serve al tuo collo?')).toBe('VERTIGINI');
    expect(parolaChiave('Cervicale da scrivania')).toBe('COLLO');
    expect(parolaChiave('Il ginocchio che fa male dopo la corsa')).toBe('GINOCCHIO');
  });

  it('senza parti del corpo prende la parola piena più lunga', () => {
    expect(parolaChiave('Come scegliere il materasso giusto')).toBe('MATERASSO');
  });

  it('mai una parola della promozione o della scadenza (prova dal vivo del 01/12/2026)', () => {
    const bf = parolaChiaveSicura(['Offerta Black Friday: prima visita gratis e -30% sul pacchetto da 10 sedute, solo fino a domenica']);
    expect(['OFFERTA', 'BLACK', 'FRIDAY', 'GRATIS', 'PACCHETTO', 'SEDUTE', 'DOMENICA']).not.toContain(bf);
    expect(parolaChiaveSicura(['Ultimi posti di novembre per la valutazione del collo'])).toBe('COLLO');
  });

  it('mai una parola che il brand non dice', () => {
    expect(parolaChiaveSicura(['La postura giusta alla scrivania'], ['postura'])).not.toBe('POSTURA');
    expect(parolaChiaveSicura(['Come scegliere il materasso giusto'], [])).toBe('MATERASSO');
  });

  it('controlla che la parola c\'entri col tema', () => {
    expect(parolaSulTema('SPALLA', 'vertigini e collo')).toBe(false);
    expect(parolaSulTema('COLLO', 'dolore cervicale al mattino')).toBe(true);
    expect(parolaSulTema('VERTIGINI', 'vertigini e collo')).toBe(true);
  });
});

describe('una sola CTA', () => {
  const copia: CopiaConCta = {
    slides: [
      { tipo: 'cover', hook: 'Il collo che si blocca' },
      { tipo: 'content', titolo: 'x', testo: 'y' },
      { tipo: 'cta', titolo: 'Parliamone', testo_cta: 'Ora sai da dove parte. Chiamaci per una valutazione. Commenta SPALLA qui sotto.', bottone_cta: 'Commenta SPALLA' },
    ],
    caption_instagram: 'Il collo che si blocca.\n\nPerché succede.\n\nChiamaci allo studio. Commenta SPALLA!',
  };

  it('slide finale e caption portano la stessa CTA, senza altri inviti', () => {
    const cta = ctaDecisa({ parola: 'COLLO', persona: 'noi', avviso: false, ctaKit: ['Chiamaci per prenotare'] });
    const out = unaSolaCta(copia, cta);
    const ultima = out.slides![2];
    expect(ultima.bottone_cta).toBe('Commenta COLLO');
    expect(ultima.testo_cta).toBe('Ora sai da dove parte.');
    expect(out.caption_instagram).not.toMatch(/Chiamaci|SPALLA/);
    expect(out.caption_instagram).toMatch(/Commenta COLLO e ti rispondiamo sul tuo caso\.$/);
    expect(out.cta_finale).toBe('Commenta COLLO');
  });

  it('con 1 post (post singolo) la CTA è la stessa: la caption chiude con la parola chiave', () => {
    const cta = ctaDecisa({ parola: 'COLLO', persona: 'io', avviso: false, ctaKit: [] });
    const out = unaSolaCta({ slides: [{ tipo: 'content', titolo: 'x', testo: 'y' }], caption_instagram: 'Hook.\n\nCorpo. Prenota ora.' }, cta);
    expect(out.caption_instagram).toBe('Hook.\n\nCorpo.\n\nCommenta COLLO e ti rispondo sul tuo caso.');
  });

  it('avviso di servizio: la CTA è come contattare lo studio, al singolare con persona io', () => {
    expect(ctaDecisa({ parola: 'X', persona: 'io', avviso: true, ctaKit: ['Chiamaci allo 0612345'] }).bottone).toBe('Chiamami allo 0612345');
    expect(ctaDecisa({ parola: 'X', persona: 'noi', avviso: true, ctaKit: [] }).bottone).toBe('Scrivici in direct per prenotare');
  });

  it('avviso di servizio: le frasi su come prenotare restano', () => {
    const cta = ctaDecisa({ parola: 'X', persona: 'noi', avviso: true, ctaKit: ['Scrivici su WhatsApp'] });
    const avviso: CopiaConCta = { slides: [{ tipo: 'cover' }, { tipo: 'cta', testo_cta: 'Per gennaio prenota da ora.' }], caption_instagram: 'Chiusi per le feste.\n\nPer gennaio prenota già da ora.' };
    const out = unaSolaCta(avviso, cta, false);
    expect(out.slides![1].testo_cta).toBe('Per gennaio prenota da ora.');
    expect(out.slides![1].bottone_cta).toBe('Scrivici su WhatsApp');
    expect(out.caption_instagram).toBe('Chiusi per le feste.\n\nPer gennaio prenota già da ora.\n\nScrivici su WhatsApp.');
  });

  it('senzaInviti tiene le frasi senza invito', () => {
    expect(senzaInviti('Prima frase. Scrivici in direct. Ultima frase.')).toBe('Prima frase. Ultima frase.');
  });
});

describe('persona io', () => {
  it('trova le frasi al plurale', () => {
    expect(pluraleConIo('Nel mio studio utilizziamo la terapia manuale. Ti aspetto.')).toEqual(['Nel mio studio utilizziamo la terapia manuale.']);
    expect(pluraleConIo('Chiamaci per una visita')).toHaveLength(1);
    expect(pluraleConIo('Nel mio studio ti spiego tutto.')).toEqual([]);
  });

  it('le CTA del Kit passano al singolare', () => {
    expect(ctaPerPersona(['Chiamaci per prenotare', 'Scrivici in direct'], 'io')).toEqual(['Chiamami per prenotare', 'Scrivimi in direct']);
    expect(ctaPerPersona(['Chiamaci per prenotare'], 'noi')).toEqual(['Chiamaci per prenotare']);
  });
});

describe('ultimi contenuti del brand', () => {
  it('unisce storico e storie, i più recenti per primi', () => {
    const u = ultimiContenuti(
      [{ title: 'Stretching: finto sollievo', created_at: '2026-11-27T10:00:00Z', preview: { first_title: 'La cosa peggiore che fai al collo' }, metadata: { brief: { contrarian_take: 'lo stretching dà solo un finto sollievo' } } }],
      [{ created_at: '2026-11-27T12:00:00Z', source_type: 'topic', source_meta: { label: 'collo' }, stories: [{ headline: 'Fai stretching ogni mattina' }] }],
    );
    expect(u[0].titolo).toBe('Storie: collo');
    expect(u[1].tesi).toBe('lo stretching dà solo un finto sollievo');
    expect(u[1].gancio).toBe('La cosa peggiore che fai al collo');
    expect(u[1].quando).toBe('27/11');
  });
});

describe('foto per tema', () => {
  const gamba = { url: 'gamba', tags: ['gamba', 'leg', 'massaggio', 'fisioterapia', '__vista'] };
  const collo = { url: 'collo', tags: ['collo', 'neck', 'trattamento', '__vista'] };
  const studio = { url: 'studio', tags: ['studio', 'clinic', '__vista'] };

  it('sceglie la foto con il tag del tema, mai quella della gamba per il collo', () => {
    const parole = paroleDelTema('Vertigini e collo: cosa c\'entra la cervicale');
    expect(fotoPerTema([gamba, studio, collo], parole).map((f) => f.url)).toEqual(['collo']);
  });

  it('nessuna foto coerente: nessuna foto', () => {
    expect(fotoPerTema([gamba, studio], paroleDelTema('collo rigido al mattino'))).toEqual([]);
  });

  it('le parole generiche non bastano', () => {
    expect(fotoPerTema([studio], paroleDelTema('fisioterapia in studio'))).toEqual([]);
  });

  it('copertina e chiusura prendono foto diverse', () => {
    expect(postoFoto('cover')).toBe(0);
    expect(postoFoto('cta')).toBe(1);
  });

  it('niente foto piccola ingrandita a tutta pagina', () => {
    expect(fotoAbbastanzaGrande({ w: 420, h: 280 }, true)).toBe(false);
    expect(fotoAbbastanzaGrande({ w: 1920, h: 1080 }, true)).toBe(true);
    expect(fotoAbbastanzaGrande({ w: 800, h: 600 }, false)).toBe(true);
    expect(fotoAbbastanzaGrande({ w: 420, h: 280 }, false)).toBe(false);
    expect(fotoAbbastanzaGrande(null, true)).toBe(true);
  });
});

describe('slide da produrre', () => {
  it('il post singolo esce col modello della copertina: titolo e una riga', () => {
    const s = slideDaCopy([{ numero: 1, tipo: 'content', titolo: 'Il collo rigido al mattino', testo: 'Spesso nasce dal cuscino.\nCambia posizione.' }]);
    expect(s).toEqual([{ index: 0, role: 'cover', title: 'Il collo rigido al mattino', body: 'Spesso nasce dal cuscino.', button: '', number: '01', illustration: '' }]);
  });

  it('il carosello tiene copertina, contenuti e chiusura col pulsante', () => {
    const s = slideDaCopy([
      { tipo: 'cover', hook: 'H', sottotitolo: 'S' },
      { tipo: 'content', titolo: 'T', testo: 'B', keywords_stock: ['neck', 'desk'] },
      { tipo: 'cta', titolo: 'C', testo_cta: 'X', bottone_cta: 'Commenta COLLO' },
    ]);
    expect(s.map((x) => x.role)).toEqual(['cover', 'content', 'cta']);
    expect(s[0].body).toBe('S');
    expect(s[1].illustration).toBe('neck, desk');
    expect(s[2].button).toBe('Commenta COLLO');
  });

  it('tetto di caratteri sulla copertina', () => {
    expect(copertinaTroppoLunga('Stretching o rinforzo: cosa serve al tuo collo?')).toBe(false);
    expect(copertinaTroppoLunga('Perché lo stretching che fai ogni mattina per il collo non basta mai')).toBe(true);
  });
});

describe('stima dei tempi', () => {
  it('cresce col numero di post e di slide', () => {
    const uno = stimaTempi(1, 5);
    const quattro = stimaTempi(4, 5);
    expect(quattro.testo[1]).toBeGreaterThanOrEqual(120);
    expect(quattro.testo[0]).toBeGreaterThan(uno.testo[0]);
    // Misure dall'01/12/2026 (slide disegnate dal server): 5 slide in 8-27 s, 10 in 33 s.
    // Revisione v7 (08/12/2026): 5 slide in 6-8 s, testo di un post in 22 s.
    expect(uno.slide).toEqual([5, 20]);
    expect(stimaTempi(1, 10).slide[1]).toBeGreaterThanOrEqual(33);
    expect(stimaTempi(1, 1).slide).toEqual([4, 8]);
    expect(uno.testo).toEqual([10, 40]);
    expect(uno.frase).toContain('circa 5-20 secondi');
    expect(quattro.frase).toMatch(/per ogni post/);
    expect(uno.frase).not.toMatch(/~10s/);
  });
});
