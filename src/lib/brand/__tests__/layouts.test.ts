// Test dei 3 layout disegnati dal server e dei testi di prova.
import { describe, it, expect } from 'vitest';
import { spazioPerFoto, altezzaTesto, righeDi, postSingolo, posizioneFoto,
  LAYOUT_IDS, alberoSlide, coloriLayout, contrasto, corpoAdatto, estraiDato, evidenziaAuto, nomeCorto,
  GIALLO_EVIDENZA, chiusura, genomaDelPilota, immagineGarantita, layoutConsigliato, layoutDiBase, logoPerFondoScuro, produceConNb2, templateVecchio, vuoleFoto,
  type InputSlide, type Nodo,
} from '../layouts.ts';
import { genomaPerLayout, validateGenome } from '../genome.ts';
import { leggiTestiProva, problemiTestiProva, promptTestiProva, testiDaSegnaposto, testiPerPersona, type TestiProva } from '../layoutCopy.ts';
import { PLACEHOLDER } from '../genesisPrompt.ts';

/** Tutto il testo dell'albero, nell'ordine. */
function testi(n: Nodo | string | undefined): string[] {
  if (n === undefined) return [];
  if (typeof n === 'string') return [n];
  const c = n.props.children as Nodo | string | Array<Nodo | string> | undefined;
  return (Array.isArray(c) ? c : [c]).flatMap((x) => testi(x));
}

/** Nessuno stile undefined/null: Satori va in crash («reading 'trim'»). */
function stiliPuliti(n: Nodo | string | undefined): boolean {
  if (n === undefined || typeof n === 'string') return true;
  const st = (n.props.style || {}) as Record<string, unknown>;
  if (Object.values(st).some((v) => v === undefined || v === null)) return false;
  const c = n.props.children as Nodo | string | Array<Nodo | string> | undefined;
  return (Array.isArray(c) ? c : [c]).every((x) => stiliPuliti(x));
}

const BASE: Omit<InputSlide, 'layout' | 'role'> = {
  colori: coloriLayout('#6d3cf0', '#ffd43b'),
  nome: 'GestioMed',
  logo: null,
  foto: null,
  etichetta: 'Studi e centri sanitari',
  titolo: 'Quanti *buchi* hai nel lunedì?',
  testo: 'Commenta PROVA e ti mando il link',
  indice: 0,
  totale: 5,
};

describe('coloriLayout', () => {
  it('usa il secondario come evidenza se si legge sul fondo ed è diverso dal primario', () => {
    const c = coloriLayout('#6d3cf0', '#ffd43b');
    expect(c.evidenza).toBe('#ffd43b');
    expect(contrasto(c.evidenza, c.a_fondo)).toBeGreaterThanOrEqual(4.5);
  });

  it('il grigio Tailwind del kit sbagliato non diventa evidenza: una tinta del primario, non il giallo fisso', () => {
    const c = coloriLayout('#dc2626', '#9ca3af');
    expect(c.evidenza).not.toBe('#9ca3af');
    expect(c.evidenza).not.toBe(GIALLO_EVIDENZA);
    expect(contrasto(c.evidenza, c.a_fondo)).toBeGreaterThanOrEqual(4.5);
  });

  it("l'evidenza è un colore del Kit: il terziario se il secondario non si legge (note revisione v4)", () => {
    const c = coloriLayout('#7b2cbf', '#1d3557', '#2ec4b6');
    expect(c.evidenza).toBe('#2ec4b6');
  });

  it('fra secondario e terziario vince il più leggibile sul fondo', () => {
    const c = coloriLayout('#6d3cf0', '#f4a261', '#ffd166');
    expect(['#f4a261', '#ffd166']).toContain(c.evidenza);
    const altro = c.evidenza === '#f4a261' ? '#ffd166' : '#f4a261';
    expect(contrasto(c.evidenza, c.a_fondo)).toBeGreaterThanOrEqual(contrasto(altro, c.a_fondo));
  });

  it('senza colori del Kit utilizzabili non esce mai il giallo fisso', () => {
    for (const p of ['#1f6feb', '#047857', '#dc2626', '#6d3cf0']) {
      const c = coloriLayout(p);
      expect(c.evidenza).not.toBe(GIALLO_EVIDENZA);
      expect(contrasto(c.evidenza, c.a_fondo)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('colore non valido: ripiega sul viola', () => {
    expect(coloriLayout('rosso').primario).toBe('#6d3cf0');
  });

  it('con un primario chiaro il bianco si legge anche nel punto più chiaro dello sfondo A', () => {
    for (const chiaro of ['#f4a6b8', '#ffd43b', '#8ecae6', '#ffffff']) {
      const c = coloriLayout(chiaro);
      expect(contrasto('#ffffff', c.a_luce)).toBeGreaterThanOrEqual(3.2);
    }
  });

  it('un brand giallo non ha le parole evidenziate gialle', () => {
    const c = coloriLayout('#ffd43b', '#1d3557');
    expect(c.evidenza).not.toBe(GIALLO_EVIDENZA);
    expect(contrasto(c.evidenza, c.a_fondo)).toBeGreaterThanOrEqual(4.5);
  });

  it("l'accento su carta si legge sempre (anche con un primario chiaro)", () => {
    const c = coloriLayout('#ffe066');
    expect(contrasto(c.accento_su_carta, c.carta)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('corpoAdatto', () => {
  it('rimpicciolisce i titoli lunghi', () => {
    const corto = corpoAdatto('Buchi in agenda', 140, 4, 904);
    const lungo = corpoAdatto('Perché i pazienti saltano gli appuntamenti del lunedì mattina in studio', 140, 4, 904);
    expect(lungo).toBeLessThan(corto);
  });

  it('con gli a capo forzati il limite è il numero di righe forzate', () => {
    const due = corpoAdatto('Prova *14 giorni*\ngratis', 140, 4, 904);
    expect(due).toBeLessThanOrEqual(140);
  });
});

describe('estraiDato', () => {
  it('prende il dato solo se apre il titolo', () => {
    expect(estraiDato('70% dei pazienti non torna')).toEqual({ dato: '70%', resto: 'dei pazienti non torna' });
    expect(estraiDato('2 buchi al giorno a 50 € = *500 € a settimana*')).toBeNull();
    expect(estraiDato('Perché 3 sedute non bastano')).toBeNull();
  });

  it("«euro» diventa €, l'evidenza spezzata diventa testo piano", () => {
    expect(estraiDato('500 euro persi ogni settimana')?.dato).toBe('500 €');
    expect(estraiDato('*500 € a settimana* persi così')?.resto).toBe('a settimana persi così');
  });

  it('un numero senza unità non è un dato', () => {
    expect(estraiDato('3 errori da evitare')).toBeNull();
  });
});

describe('evidenziaAuto', () => {
  it('evidenzia la parola piena più lunga, mai le parole di servizio', () => {
    expect(evidenziaAuto('Perché la spalla fa male')).toBe('Perché la *spalla* fa male');
    expect(evidenziaAuto("L'agenda piena non basta")).toBe("L'*agenda* piena non basta");
  });

  it('non tocca un titolo già marcato o senza parole adatte', () => {
    expect(evidenziaAuto('Il *mal* di schiena')).toBe('Il *mal* di schiena');
    expect(evidenziaAuto('Fa male')).toBe('Fa male');
  });
});

describe('alberoSlide', () => {
  for (const layout of LAYOUT_IDS) {
    for (const role of ['cover', 'content', 'cta'] as const) {
      it(`${layout} ${role}: testo esatto, una volta sola, stili puliti`, () => {
        const titolo = role === 'content' ? '70% dei pazienti *non torna*' : BASE.titolo;
        const albero = alberoSlide({ ...BASE, layout, role, titolo, indice: role === 'cta' ? 4 : role === 'content' ? 1 : 0 });
        // Il layout B scrive i titoli in maiuscolo: le parole sono le stesse.
        const tutto = testi(albero).join(' ').toLocaleLowerCase('it');
        const atteso = role === 'content' ? 'non torna' : 'buchi';
        expect(tutto.split(atteso).length - 1).toBe(1);
        expect(tutto).not.toContain('*');
        expect(stiliPuliti(albero)).toBe(true);
      });
    }
  }

  it('la chiusura con un testo breve lo mette nel pulsante, l\'ultima slide non dice SCORRI', () => {
    const albero = alberoSlide({ ...BASE, layout: 'brand_pieno', role: 'cta', titolo: 'Prova GestioMed', indice: 4 });
    const tutto = testi(albero);
    expect(tutto).toContain('Commenta PROVA e ti mando il link');
    expect(tutto.join(' ')).not.toContain('SCORRI');
  });

  it('niente gradienti CSS né overflow sulla radice: costavano CPU oltre il limite', () => {
    for (const layout of LAYOUT_IDS) for (const role of ['cover', 'content', 'cta'] as const) {
      const albero = alberoSlide({ ...BASE, layout, role, foto: 'data:image/jpeg;base64,AA' });
      expect((albero.props.style as Record<string, unknown>).overflow).toBeUndefined();
      expect(JSON.stringify(albero)).not.toContain('-gradient(');
    }
  });

  it('senza logo scrive il nome dello studio', () => {
    expect(testi(alberoSlide({ ...BASE, layout: 'carta_clinica', role: 'cover' }))).toContain('GestioMed');
  });
});

describe('foto e layout consigliato', () => {
  it('B vuole la foto in copertina e chiusura, nessuno nel contenuto', () => {
    expect(vuoleFoto('foto_editoriale', 'cover')).toBe('serve');
    expect(vuoleFoto('brand_pieno', 'cover')).toBe('se_c_e');
    for (const l of LAYOUT_IDS) expect(vuoleFoto(l, 'content')).toBe('no');
  });

  it('dal 24/12/2026 si parte sempre dalla foto editoriale, con o senza foto dello studio', () => {
    expect(layoutConsigliato(true)).toBe('foto_editoriale');
    expect(layoutConsigliato(false)).toBe('foto_editoriale');
    expect(layoutConsigliato()).toBe('foto_editoriale');
  });

  it('la copertina ha sempre un\'immagine, in ogni layout; le altre slide no', () => {
    expect(immagineGarantita('cover')).toBe(true);
    expect(immagineGarantita('content')).toBe(false);
    expect(immagineGarantita('cta')).toBe(false);
  });

  it('il genoma di ogni layout è valido', () => {
    for (const l of LAYOUT_IDS) {
      const r = validateGenome(genomaPerLayout(l, 'Studi e centri sanitari'));
      expect(r.errors).toEqual([]);
    }
  });

  it('un layout inventato non passa la validazione', () => {
    const r = validateGenome({ ...genomaPerLayout('brand_pieno', ''), layout: 'poster' });
    expect(r.ok).toBe(false);
  });
});

describe('testi di prova', () => {
  const buono = JSON.stringify({
    etichetta: 'Studi e centri sanitari',
    copertina: { titolo: 'Quanti *buchi* hai nel lunedì?', sotto: 'Il conto che nessuno fa' },
    contenuto: { titolo: '2 buchi al giorno fanno *500 € a settimana*', testo: 'Un promemoria il giorno prima riempie l’agenda.' },
    chiusura: { titolo: 'Prova GestioMed 14 giorni', testo: 'Commenta PROVA e ti mando il link' },
  });

  it('legge una risposta valida, anche dentro un blocco ```json', () => {
    expect(leggiTestiProva(buono)?.copertina.titolo).toBe('Quanti *buchi* hai nel lunedì?');
    expect(leggiTestiProva('```json\n' + buono + '\n```')).not.toBeNull();
  });

  it('scarta asterischi spaiati, titoli mancanti e JSON rotto', () => {
    const o = JSON.parse(buono);
    expect(leggiTestiProva(JSON.stringify({ ...o, copertina: { titolo: 'Quanti *buchi hai?', sotto: '' } }))).toBeNull();
    expect(leggiTestiProva(JSON.stringify({ ...o, chiusura: { titolo: '', testo: 'x' } }))).toBeNull();
    expect(leggiTestiProva('non è json')).toBeNull();
  });

  it('toglie le lineette lunghe', () => {
    const o = JSON.parse(buono);
    o.copertina.sotto = 'Il conto — che nessuno fa';
    expect(leggiTestiProva(JSON.stringify(o))?.copertina.sotto).toBe('Il conto: che nessuno fa');
  });

  it('il prompt porta il pubblico, le parole dei clienti e il feedback', () => {
    const p = promptTestiProva({
      nome_business: 'GestioMed', target_pazienti: 'Titolari di studi sanitari',
      frasi_pazienti: ['ho sempre buchi il lunedì'], cta_suggerite: ['Commenta PROVA'],
    }, 'più diretto');
    expect(p).toContain('Titolari di studi sanitari');
    expect(p).toContain('ho sempre buchi il lunedì');
    expect(p).toContain('più diretto');
    expect(p).toContain('mai inventarli');
  });

  it('la riserva porta il segnaposto in minuscolo normale', () => {
    const t = testiDaSegnaposto(PLACEHOLDER);
    expect(t.copertina.titolo).not.toBe(t.copertina.titolo.toUpperCase());
    expect(t.chiusura.testo).toBe(PLACEHOLDER.cta.body);
  });
});

describe('layoutDiBase (brand senza template scelto)', () => {
  it('senza template né stile scelto si parte dalla foto editoriale (B), nei colori del brand', () => {
    expect(layoutDiBase()).toBe('foto_editoriale');
    expect(layoutDiBase(undefined, false)).toBe('foto_editoriale');
    expect(layoutDiBase(null, true)).toBe('foto_editoriale');
    expect(layoutDiBase('nb2_vecchio', false)).toBe('foto_editoriale');
  });

  it('il layout scritto nel genoma dal wizard non è una scelta: non porta più al fondo di solo colore', () => {
    expect(layoutDiBase('brand_pieno', false)).toBe('foto_editoriale');
    expect(layoutDiBase('carta_clinica', false)).toBe('foto_editoriale');
  });

  it('una slide di base si disegna anche senza logo e senza foto', () => {
    for (const role of ['cover', 'content', 'cta'] as const) {
      const n = alberoSlide({ ...BASE, layout: layoutDiBase(undefined, false), role, logo: null, foto: null });
      expect(stiliPuliti(n)).toBe(true);
      expect(testi(n).join(' ')).toContain('GestioMed');
    }
  });
});

describe('nomeCorto', () => {
  it('lascia i nomi corti come sono', () => {
    expect(nomeCorto('Fisio Sole')).toBe('Fisio Sole');
  });

  it('accorcia i nomi lunghi a parole intere', () => {
    expect(nomeCorto('Centro Riabilitativo Mare Blu Associati')).toBe('Centro Riabilitativo Mare Blu');
  });
});

describe('chiusura: il pulsante è il bottone del copy', () => {
  it('caso del 09/11: «Commenta VERTIGINI» arriva sulla slide, il testo resta sopra', () => {
    const c = chiusura({ testo: 'Se gli sbandamenti partono dal collo, si può lavorare sulla causa.', azione: 'Commenta VERTIGINI' });
    expect(c).toEqual({ sotto: 'Se gli sbandamenti partono dal collo, si può lavorare sulla causa.', azione: 'Commenta VERTIGINI' });
  });

  it('su tutti e 3 i layout la slide di chiusura scrive il pulsante del copy', () => {
    for (const layout of LAYOUT_IDS) {
      const t = testi(alberoSlide({ ...BASE, layout, role: 'cta', titolo: 'Vuoi capire da dove parte?', testo: 'Ti spieghiamo come funziona la valutazione.', azione: 'Commenta VERTIGINI', indice: 4 }));
      expect(t).toContain('Commenta VERTIGINI');
      expect(t.join(' ')).toMatch(/Ti spieghiamo come funziona la valutazione/);
    }
  });

  it('se il testo ripete il pulsante non lo scrive due volte', () => {
    expect(chiusura({ testo: 'Commenta SPALLA.', azione: 'Commenta SPALLA' })).toEqual({ sotto: '', azione: 'Commenta SPALLA' });
    expect(chiusura({ testo: 'Vuoi saperne di più? Commenta SPALLA', azione: 'Commenta SPALLA' }))
      .toEqual({ sotto: 'Vuoi saperne di più?', azione: 'Commenta SPALLA' });
  });

  it('senza bottone resta la regola di prima (ultima frase breve)', () => {
    expect(chiusura({ testo: 'Commenta PROVA e ti mando il link' })).toEqual({ sotto: '', azione: 'Commenta PROVA e ti mando il link' });
    expect(chiusura({ testo: 'Una frase lunga che spiega bene perché conviene farsi vedere da qualcuno. Scrivici oggi.' }).azione).toBe('Scrivici oggi.');
  });

  it('un «bottone» lungo come una frase non diventa un pulsante', () => {
    const lungo = 'Prenota adesso la tua valutazione specialistica completa in studio da noi a Roma';
    expect(chiusura({ testo: 'Testo.', azione: lungo }).azione).not.toBe(lungo);
  });
});

describe('template del tipo vecchio (disegnato dal modello)', () => {
  const NB2 = { archetype: 'diagonal_band', format: '4:5' };
  const PILOTA = { archetype: 'text_heavy_left', stile_pilota: 'editoriale', logo_slots: {} };

  it('un template NB2 approvato non comanda più la produzione', () => {
    expect(produceConNb2(true, undefined, NB2)).toBe(false);
    expect(produceConNb2(true, null, null)).toBe(false);
  });

  it('dal 24/12/2026 nemmeno il brand del pilota passa dal modello: le sue copertine uscivano nere e di solo testo', () => {
    expect(genomaDelPilota(PILOTA)).toBe(true);
    expect(genomaDelPilota(NB2)).toBe(false);
    expect(produceConNb2(true, undefined, PILOTA)).toBe(false);
    expect(produceConNb2(false, undefined, PILOTA)).toBe(false);
  });

  it('un template a layout non è mai NB2', () => {
    expect(produceConNb2(true, 'brand_pieno', PILOTA)).toBe(false);
  });

  it('la pagina riconosce il template vecchio: locked e senza layout, pilota compreso', () => {
    expect(templateVecchio('locked', NB2)).toBe(true);
    expect(templateVecchio('locked', { layout: 'carta_clinica' })).toBe(false);
    expect(templateVecchio('locked', PILOTA)).toBe(true);
    expect(templateVecchio('draft', NB2)).toBe(false);
    expect(templateVecchio('locked', null)).toBe(true);
  });
});

describe('layout B, stile editoriale (Attilio, 24/12/2026)', () => {
  const FOTO = 'data:image/png;base64,AA';
  const B = { ...BASE, layout: 'foto_editoriale' as const, colori: coloriLayout('#ffd700', '#111111') };
  /** Tutti i nodi dell'albero. */
  const nodi = (n: Nodo | string | undefined): Nodo[] => {
    if (n === undefined || typeof n === 'string') return [];
    const c = n.props.children as Nodo | string | Array<Nodo | string> | undefined;
    return [n, ...(Array.isArray(c) ? c : [c]).flatMap((x) => nodi(x))];
  };
  const stile = (n: Nodo) => (n.props.style || {}) as Record<string, unknown>;
  const immagini = (n: Nodo) => nodi(n).filter((x) => x.type === 'img');

  it('copertina: titolo maiuscolo con la parola chiave nella fascia del colore del brand', () => {
    const albero = alberoSlide({ ...B, role: 'cover', foto: FOTO, fotoDim: { w: 1184, h: 888 }, titolo: 'Perché la *spalla* fa male anche da ferma' });
    const t = testi(albero).join(' ');
    expect(t).toContain('SPALLA');
    expect(t).toContain('PERCHÉ');
    expect(t).not.toContain('Perché');
    const fascia = nodi(albero).find((x) => testi(x).join('') === 'SPALLA' && stile(x).backgroundColor);
    expect(fascia).toBeTruthy();
    expect(String(stile(fascia as Nodo).backgroundColor).toLowerCase()).toBe('#ffd700');
  });

  it('copertina: la foto sta sotto il testo, a tutta larghezza, e arriva in fondo alla slide', () => {
    const albero = alberoSlide({ ...B, role: 'cover', foto: FOTO, fotoDim: { w: 1184, h: 888 } });
    const foto = immagini(albero).find((x) => x.props.src === FOTO) as Nodo;
    expect(foto).toBeTruthy();
    expect(stile(foto).width).toBe(1080);
    // La foto vive in un riquadro che parte sotto il titolo: mai dall'alto, dove sta il testo.
    const riquadro = nodi(albero).find((x) => stile(x).position === 'absolute' && Number(stile(x).top) >= 470 && nodi(x).includes(foto)) || foto;
    expect(Number(stile(riquadro).top)).toBeGreaterThanOrEqual(470);
    expect(Number(stile(riquadro).top) + Number(stile(riquadro).height ?? stile(foto).height)).toBe(1350);
  });

  it('in basso a sinistra il marchio, in basso a destra «SCORRI ›»; mai sull\'ultima slide né sul post singolo', () => {
    expect(testi(alberoSlide({ ...B, role: 'cover', foto: FOTO })).join(' ')).toContain('SCORRI ›');
    expect(testi(alberoSlide({ ...B, role: 'content', indice: 2 })).join(' ')).toContain('SCORRI ›');
    expect(testi(alberoSlide({ ...B, role: 'cta', indice: 4 })).join(' ')).not.toContain('SCORRI');
    const singolo = testi(alberoSlide({ ...B, role: 'cover', foto: FOTO, totale: 1 })).join(' ');
    expect(singolo).not.toContain('SCORRI');
    expect(singolo).not.toContain('1/1');
    // Senza logo c'è il nome dello studio.
    expect(testi(alberoSlide({ ...B, role: 'cover', foto: FOTO }))).toContain('GestioMed');
  });

  it('il logo non fa mai da sfondo: compare una volta sola, piccolo, in basso', () => {
    const logo = { src: 'data:image/png;base64,LOGO', w: 1400, h: 400 };
    for (const role of ['cover', 'content', 'cta'] as const) for (const foto of [FOTO, null]) {
      const albero = alberoSlide({ ...B, role, foto, logo, logoSuScuro: true, indice: role === 'cta' ? 4 : 0 });
      const loghi = immagini(albero).filter((x) => x.props.src === logo.src);
      expect(loghi).toHaveLength(1);
      expect(Number(stile(loghi[0]).height)).toBeLessThanOrEqual(80);
      expect(Number(stile(loghi[0]).width)).toBeLessThanOrEqual(380);
    }
  });

  it('un logo che sul buio non si legge va nella pillola bianca', () => {
    const logo = { src: 'data:image/png;base64,LOGO', w: 600, h: 200 };
    const conPillola = alberoSlide({ ...B, role: 'cover', foto: FOTO, logo, logoSuScuro: false });
    const senza = alberoSlide({ ...B, role: 'cover', foto: FOTO, logo, logoSuScuro: true });
    const pillola = (a: Nodo) => nodi(a).some((x) => String(stile(x).backgroundColor).toLowerCase() === '#ffffff' && immagini(x).some((y) => y.props.src === logo.src));
    expect(pillola(conPillola)).toBe(true);
    expect(pillola(senza)).toBe(false);
  });

  it('se il modello non dà l\'immagine la copertina non è mai nera piatta: il colore del brand fa luce', () => {
    const albero = alberoSlide({ ...B, role: 'cover', foto: null });
    expect(stiliPuliti(albero)).toBe(true);
    // La luce è un'immagine SVG col colore del brand mescolato al fondo.
    expect(immagini(albero).length).toBeGreaterThan(0);
    expect(testi(albero).join(' ')).toContain('BUCHI');
  });

  it('un brand nero e giallo ha come fondo il suo nero, non un blu notte', () => {
    expect(coloriLayout('#ffd700', '#111111').notte).toBe('#111111');
    expect(coloriLayout('#2563eb', '#f59e0b').notte).not.toBe('#111111');
    expect(contrasto('#ffffff', coloriLayout('#2563eb', '#f59e0b').notte)).toBeGreaterThan(12);
  });

  it('titolo lunghissimo con la foto: resta il titolo, il sottotitolo si toglie e la foto non si copre', () => {
    const lungo = 'Perché il dolore alla spalla torna sempre dopo due settimane dalla fine delle sedute e che cosa si può fare davvero per evitarlo';
    const albero = alberoSlide({ ...B, role: 'cover', foto: FOTO, fotoDim: { w: 1184, h: 888 }, titolo: lungo, testo: 'Non è colpa degli esercizi sbagliati: quasi sempre manca un passaggio che si salta e che nessuno spiega.' });
    expect(stiliPuliti(albero)).toBe(true);
    expect(immagini(albero).some((x) => x.props.src === FOTO)).toBe(true);
    expect(testi(albero).join(' ')).toContain('SPALLA');
  });
});

describe('logoPerFondoScuro: il logo si legge sul fondo scuro così com\'è?', () => {
  const px = (n: number, r: number, g: number, b: number, a: number) => Array.from({ length: n }).flatMap(() => [r, g, b, a]);

  it('scritta chiara su fondo trasparente: sì', () => {
    expect(logoPerFondoScuro([...px(60, 255, 255, 255, 255), ...px(140, 0, 0, 0, 0)])).toBe(true);
    expect(logoPerFondoScuro([...px(60, 255, 215, 0, 255), ...px(140, 0, 0, 0, 0)])).toBe(true);
  });

  it('scritta scura su fondo trasparente: no, va nella pillola bianca', () => {
    expect(logoPerFondoScuro([...px(60, 20, 30, 60, 255), ...px(140, 0, 0, 0, 0)])).toBe(false);
  });

  it('logo col suo fondo: sì solo se il fondo è scuro', () => {
    expect(logoPerFondoScuro([...px(180, 17, 17, 17, 255), ...px(20, 255, 215, 0, 255)])).toBe(true);
    expect(logoPerFondoScuro([...px(180, 255, 255, 255, 255), ...px(20, 20, 30, 60, 255)])).toBe(false);
  });

  it('niente pixel o tutto trasparente: no', () => {
    expect(logoPerFondoScuro([])).toBe(false);
    expect(logoPerFondoScuro(px(50, 0, 0, 0, 0))).toBe(false);
  });
});

describe('layout C, piede della copertina', () => {
  it('il nome lungo dello studio si ferma a una parola intera («…CERVICA» il 10/11)', () => {
    const t = testi(alberoSlide({ ...BASE, layout: 'carta_clinica', role: 'cover', nome: 'Studio di Fisioterapia Cervicale Vertigini del Dott. Daniel Di Segni' }));
    expect(t).toContain('STUDIO DI FISIOTERAPIA');
    expect(t.join(' ')).not.toMatch(/CERVICA(\s|$)/);
  });
});

describe('volto in copertina (avatar)', () => {
  /** Altezze di tutte le immagini dell'albero. */
  function altezzeImg(n: Nodo | string | undefined): number[] {
    if (n === undefined || typeof n === 'string') return [];
    const qui = n.type === 'img' ? [Number((n.props as { height?: number }).height)] : [];
    const c = n.props.children as Nodo | string | Array<Nodo | string> | undefined;
    return [...qui, ...(Array.isArray(c) ? c : [c]).flatMap((x) => altezzeImg(x))];
  }
  const ritratto = { foto: 'data:image/jpeg;base64,AAAA', fotoDim: { w: 900, h: 1600 } };

  it('un volto si disegna alla sua altezza vera, così il ritaglio parte dall\'alto e la testa resta', () => {
    for (const layout of LAYOUT_IDS) {
      const conVolto = alberoSlide({ ...BASE, ...ritratto, fotoVolto: true, layout, role: 'cover' });
      const senza = alberoSlide({ ...BASE, ...ritratto, fotoVolto: false, layout, role: 'cover' });
      expect(Math.max(...altezzeImg(conVolto))).toBeGreaterThan(Math.max(...altezzeImg(senza)));
      expect(stiliPuliti(conVolto)).toBe(true);
    }
  });

  it('una foto orizzontale o senza misure resta col ritaglio normale', () => {
    const base = alberoSlide({ ...BASE, foto: ritratto.foto, layout: 'brand_pieno', role: 'cover' });
    const larga = alberoSlide({ ...BASE, foto: ritratto.foto, fotoVolto: true, fotoDim: { w: 2400, h: 900 }, layout: 'brand_pieno', role: 'cover' });
    const senzaMisure = alberoSlide({ ...BASE, foto: ritratto.foto, fotoVolto: true, layout: 'brand_pieno', role: 'cover' });
    expect(altezzeImg(larga)).toEqual(altezzeImg(base));
    expect(altezzeImg(senzaMisure)).toEqual(altezzeImg(base));
  });
});

describe('punto focale della foto del brand (revisione v7: volto tagliato in copertina)', () => {
  /** Le immagini della foto (non il logo né le sfumature) con misure e spostamento. */
  function fotoImg(n: Nodo | string | undefined, src: string): Array<Record<string, unknown>> {
    if (n === undefined || typeof n === 'string') return [];
    const p = n.props as { src?: string; style?: Record<string, unknown> };
    const qui = n.type === 'img' && p.src === src ? [p.style || {}] : [];
    const c = n.props.children as Nodo | string | Array<Nodo | string> | undefined;
    return [...qui, ...(Array.isArray(c) ? c : [c]).flatMap((x) => fotoImg(x, src))];
  }
  const src = 'data:image/jpeg;base64,BBBB';
  // Ritratto 1200×1600 con il volto in alto (y 18%).
  const ritratto = { foto: src, fotoDim: { w: 1200, h: 1600 } };

  it('posizioneFoto: copre il riquadro, mette il punto il più vicino possibile al centro, mai vuoti', () => {
    // Riquadro largo 1080×600: la foto diventa 1080×1440 e si sposta in su.
    expect(posizioneFoto(1200, 1600, 1080, 600, { x: 0.5, y: 0.18 })).toEqual({ larga: 1080, alta: 1440, sx: 0, sy: 0 });
    expect(posizioneFoto(1200, 1600, 1080, 600, { x: 0.5, y: 0.5 })).toEqual({ larga: 1080, alta: 1440, sx: 0, sy: -420 });
    // Punto in fondo: la foto si ferma al bordo, nessuna striscia vuota.
    expect(posizioneFoto(1200, 1600, 1080, 600, { x: 0.5, y: 1 })).toEqual({ larga: 1080, alta: 1440, sx: 0, sy: -840 });
    // Foto orizzontale in un riquadro quadrato: si sposta di lato.
    const p = posizioneFoto(2000, 1000, 500, 500, { x: 0.8, y: 0.5 })!;
    expect(p).toEqual({ larga: 1000, alta: 500, sx: -500, sy: 0 });
    for (const [fw, fh, w, h] of [[1200, 1600, 1080, 600], [3000, 2000, 900, 540], [1080, 1080, 713, 442]]) {
      for (const f of [{ x: 0, y: 0 }, { x: 0.3, y: 0.7 }, { x: 1, y: 1 }]) {
        const q = posizioneFoto(fw, fh, w, h, f)!;
        expect(q.larga).toBeGreaterThanOrEqual(w);
        expect(q.alta).toBeGreaterThanOrEqual(h);
        expect(q.sx).toBeLessThanOrEqual(0);
        expect(q.sy).toBeLessThanOrEqual(0);
        expect(q.sx + q.larga).toBeGreaterThanOrEqual(w);
        expect(q.sy + q.alta).toBeGreaterThanOrEqual(h);
      }
    }
  });

  it('posizioneFoto: senza punto o senza misure → null (ritaglio come prima)', () => {
    expect(posizioneFoto(1200, 1600, 1080, 600, null)).toBeNull();
    expect(posizioneFoto(0, 1600, 1080, 600, { x: 0.5, y: 0.5 })).toBeNull();
    expect(posizioneFoto(1200, 1600, 1080, 600, { x: Number.NaN, y: 0.5 })).toBeNull();
  });

  it('con il punto focale la foto si sposta su quel punto, in tutti i layout e i ruoli con foto', () => {
    for (const layout of LAYOUT_IDS) {
      for (const role of ['cover', 'cta'] as const) {
        const albero = alberoSlide({ ...BASE, ...ritratto, fotoFuoco: { x: 0.5, y: 0.18 }, layout, role });
        const stili = fotoImg(albero, src);
        if (!stili.length) continue;
        expect(stiliPuliti(albero)).toBe(true);
        for (const st of stili) {
          expect(st.marginTop).toBeDefined();
          expect(Number(st.marginTop)).toBeLessThanOrEqual(0);
          expect(Number(st.height)).toBeGreaterThan(0);
          expect(st.flexShrink).toBe(0);
        }
      }
    }
  });

  it('volto in alto: col punto la foto sale (spostamento meno negativo) rispetto al punto al centro', () => {
    const su = fotoImg(alberoSlide({ ...BASE, ...ritratto, fotoFuoco: { x: 0.5, y: 0.18 }, layout: 'brand_pieno', role: 'cover' }), src)[0];
    const centro = fotoImg(alberoSlide({ ...BASE, ...ritratto, fotoFuoco: { x: 0.5, y: 0.5 }, layout: 'brand_pieno', role: 'cover' }), src)[0];
    expect(Number(su.marginTop)).toBeGreaterThan(Number(centro.marginTop));
  });

  it('senza punto focale niente cambia (stesse misure di prima, nessuno spostamento)', () => {
    for (const layout of LAYOUT_IDS) {
      for (const role of ['cover', 'cta'] as const) {
        const prima = alberoSlide({ ...BASE, ...ritratto, layout, role });
        const conNull = alberoSlide({ ...BASE, ...ritratto, fotoFuoco: null, layout, role });
        expect(JSON.stringify(conNull)).toBe(JSON.stringify(prima));
        for (const st of fotoImg(prima, src)) expect(st.marginTop).toBeUndefined();
      }
    }
  });
});

describe('spazioPerFoto: la foto sta sempre sotto il testo (revisione del 18/11/2026)', () => {
  it('col primo corpo che lascia abbastanza spazio, la foto parte dopo la fine del testo', () => {
    const fine = (corpo: number) => 210 + corpo * 5;
    const r = spazioPerFoto([124, 108, 96], fine, { margine: 70, primaDa: 700, fondo: 1260, minimo: 340 });
    expect(r).toEqual({ corpo: 124, top: 900, altezza: 360 });
  });
  it('se il testo non lascia spazio a nessun corpo, la slide va senza foto', () => {
    expect(spazioPerFoto([124, 108], () => 1100, { margine: 70, primaDa: 700, fondo: 1260, minimo: 340 })).toBeNull();
  });
  it('copertina A con sottotitolo lungo: la card della foto non copre il testo', () => {
    const sotto = 'Scopri il vero motivo per cui gli esami non vedono niente e cosa puoi fare da domani mattina';
    const fine = (corpo: number) => 210 + 90 + altezzaTesto('Vertigini dal collo: non è solo ansia', corpo, 1.04, 904) + 34 + altezzaTesto(sotto, 40, 1.3, 904);
    expect(fine(124)).toBeGreaterThan(770); // prima la foto partiva fissa a 770
    const r = spazioPerFoto([124, 108, 96, 84], fine, { margine: 70, primaDa: 700, fondo: 1260, minimo: 340 });
    expect(r).not.toBeNull();
    expect(r!.top).toBeGreaterThanOrEqual(fine(r!.corpo) + 70);
  });
});

describe('note revisione v4 (27/11/2026): copertina e post singolo', () => {
  it('il titolo scritto dallo strumento si stima su 4 righe a 124 px, come esce davvero', () => {
    // Prima la stima diceva 3 righe: la foto partiva troppo in alto e copriva il sottotitolo.
    expect(righeDi('Stretching o rinforzo: cosa serve al tuo collo?', 124, 904)).toBeGreaterThanOrEqual(4);
  });

  it('con un titolo lungo la foto della copertina parte sotto il sottotitolo stimato', () => {
    const titolo = evidenziaAuto('Stretching o rinforzo: cosa serve al tuo collo?');
    const sotto = 'Scorri: ti spiego cosa cambia davvero per il collo che si blocca';
    const albero = alberoSlide({ ...BASE, layout: 'brand_pieno', role: 'cover', titolo, testo: sotto, foto: 'data:image/jpeg;base64,AAAA', fotoDim: { w: 1200, h: 1600 } });
    expect(testi(albero)).toContain(sotto);
    expect(stiliPuliti(albero)).toBe(true);
  });

  it('post singolo: niente numero, contatore né «SCORRI»', () => {
    for (const layout of LAYOUT_IDS) {
      const t = testi(alberoSlide({ ...BASE, layout, role: 'cover', indice: 0, totale: 1 })).join(' ');
      expect(t).not.toMatch(/1\/1|SCORRI|\b01\b/);
    }
    expect(postSingolo({ totale: 1 })).toBe(true);
    expect(postSingolo({ totale: 5 })).toBe(false);
  });
});

describe('testi di prova: prova dal vivo del 01/12/2026 (fisioterapista, persona «Io»)', () => {
  const visti: TestiProva = {
    etichetta: 'Per chi ha cervicale',
    copertina: { titolo: 'Il segreto per *dire addio* alla cervicalgia?', sotto: 'Ti spiego da dove nasce' },
    contenuto: { titolo: 'Il nostro approccio', testo: 'Terapia manuale specifica e duratura per il tuo collo.' },
    chiusura: { titolo: 'Parliamone', testo: 'Scrivici in direct per parlarne' },
  };

  it('trova le promesse per un profilo sanitario', () => {
    const p = problemiTestiProva(visti, { sanitario: true });
    expect(p.length).toBeGreaterThanOrEqual(2);
    expect(p.join(' ')).toMatch(/dire addio/i);
    expect(p.join(' ')).toMatch(/duratur/i);
  });

  it('trova la causa medica esclusa e le cose che il brand non dice', () => {
    const t = { ...visti, copertina: { titolo: 'Non è l\'orecchio', sotto: 'Conta la postura' } };
    const p = problemiTestiProva(t, { sanitario: true, parole_da_evitare: ['postura'] });
    expect(p.join(' ')).toMatch(/causa medica/);
    expect(p.join(' ')).toMatch(/«postura»/);
  });

  it('per chi non è sanitario controlla solo le cose da non dire', () => {
    expect(problemiTestiProva(visti, { sanitario: false })).toEqual([]);
  });

  it('con la persona «io» porta tutto al singolare, anche la riserva', () => {
    const t = testiPerPersona(visti, 'io');
    expect(t.contenuto.titolo).toBe('Il mio approccio');
    expect(t.chiusura.testo).toBe('Scrivimi in direct per parlarne');
    expect(testiPerPersona(visti, 'noi')).toBe(visti);
    expect(testiPerPersona(testiDaSegnaposto(PLACEHOLDER), 'Io').chiusura.testo).not.toMatch(/[Ss]crivici/);
  });

  it('il prompt dice persona, divieti sanitari, cose da non dire e cosa non andava', () => {
    const p = promptTestiProva(
      { nome_business: 'Studio', persona_scrittura: 'io', sanitario: true, parole_da_evitare: ['postura'] },
      undefined,
      ['promessa che un profilo sanitario non pubblica (risultato): «dire addio»'],
    );
    expect(p).toMatch(/prima persona singolare/);
    expect(p).toContain('«Scrivimi in direct per parlarne»');
    expect(p).not.toContain('«Scrivici in direct per parlarne»');
    expect(p).toMatch(/niente promesse di risultato/);
    expect(p).toMatch(/mai escludere una causa medica/);
    expect(p).toContain('Cose che il brand non dice mai: postura.');
    expect(p).toContain('LA VERSIONE DI PRIMA NON ANDAVA');
    const noi = promptTestiProva({ nome_business: 'GestioMed' });
    expect(noi).not.toMatch(/prima persona singolare|niente promesse di risultato|NON ANDAVA/);
    expect(noi).toContain('«Scrivici in direct per parlarne»');
  });
});
