// Revisione dei revisori sulle correzioni v4/v5 (03/12/2026), «Post e
// caroselli»: i casi esatti segnalati. Nomi e studi di fantasia: il
// repository è pubblico.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  avvisoHashtagTolti,
  cambiamentiFra,
  conMinacce,
  copertinaDaCambiare,
  copertinaDalTema,
  copertinaSenzaPromesse,
  correzioniPersona,
  fotoCopertinaEChiusura,
  minacceDaPrenotazione,
  parteCambiata,
  rifinisci,
  suOgniTesto,
  testoDaArchiviare,
} from '../postCaroselli.ts';
import { FRASE_MEDICO_CON_SOGGETTO, FRASE_MEDICO_FARMACI, alSingolare, farmaciSenzaMedico, semaforo } from '../semaforo.ts';
import { claimSanitari } from '../metodoCopy.ts';
import { caroselloDaTesto } from '../../carouselText';

const radice = path.resolve(__dirname, '../../../..');
const sorgente = (f: string) => readFileSync(path.join(radice, f), 'utf8');

const DIC_2026 = new Date(2026, 11, 3);
const TEMA_FARMACI = 'Dolore acuto al collo: farmaci o valutazione fisioterapica?';
const COPERTINA_PROMESSA = 'Risolvi il dolore al collo o lo nascondi?';

const caroselloFarmaci = (alternative?: string[]) => ({
  titolo_carosello: TEMA_FARMACI,
  hook_principale: COPERTINA_PROMESSA,
  brief: alternative ? { copertine_alternative: alternative } : {},
  slides: [
    { numero: 1, tipo: 'cover', hook: COPERTINA_PROMESSA, sottotitolo: 'Cosa cambia davvero' },
    { numero: 2, tipo: 'content', titolo: 'Il segreto è il movimento graduato', testo: 'Gli antinfiammatori riducono il dolore.' },
    { numero: 3, tipo: 'cta', testo_cta: 'Raccontami il tuo caso.', bottone_cta: 'Commenta COLLO' },
  ],
  caption_instagram: 'Il collo bloccato è comune.\n\nCommenta COLLO e ti rispondo sul tuo caso.',
});

describe('difetto 1 (bloccante, farmaci): la copertina non esce mai con una promessa', () => {
  it('il caso esatto: titolo di 59 caratteri, nessuna alternativa nel brief', () => {
    expect(TEMA_FARMACI.length).toBe(59);
    const r = copertinaSenzaPromesse(caroselloFarmaci(), true, TEMA_FARMACI);
    expect(r.tolta).toBe(COPERTINA_PROMESSA);
    expect(r.messa).toBe("Dolore acuto al collo: cosa c'è da sapere");
    expect(r.fonte).toBe('tema');
    expect(r.copia.slides[0].hook).toBe("Dolore acuto al collo: cosa c'è da sapere");
    expect(r.copia.hook_principale).toBe("Dolore acuto al collo: cosa c'è da sapere");
    // Né promessa né confronto farmaco/fisioterapia nella copertina nuova.
    expect(claimSanitari(r.messa!)).toEqual([]);
    expect(farmaciSenzaMedico(`${r.messa}\n${FRASE_MEDICO_FARMACI}`)).toEqual([]);
  });

  it('la copertina cambiata si dice nell\'avviso', () => {
    const { copia, correzioni } = rifinisci(caroselloFarmaci(), { sanitario: true, avviso: false, tema: TEMA_FARMACI, oggi: DIC_2026 });
    expect(copia.slides[0].hook).toBe("Dolore acuto al collo: cosa c'è da sapere");
    expect(correzioni).toContain(
      `Copertina cambiata: «${COPERTINA_PROMESSA}» prometteva un risultato; ho messo «Dolore acuto al collo: cosa c'è da sapere», una copertina scritta dal tema, senza promesse.`,
    );
  });

  it('l\'alternativa «Pillola o fisioterapia: cosa scegli?» si scarta: è un confronto', () => {
    expect(copertinaDaCambiare('Pillola o fisioterapia: cosa scegli?', true)).toBe(true);
    const sola = copertinaSenzaPromesse(caroselloFarmaci(['Pillola o fisioterapia: cosa scegli?']), true, TEMA_FARMACI);
    expect(sola.messa).not.toBe('Pillola o fisioterapia: cosa scegli?');
    expect(sola.fonte).toBe('tema');
    const due = copertinaSenzaPromesse(
      caroselloFarmaci(['Pillola o fisioterapia: cosa scegli?', 'Elimina il dolore al collo in 3 giorni', 'Collo rigido: da dove partire']),
      true,
      TEMA_FARMACI,
    );
    expect(due.messa).toBe('Collo rigido: da dove partire');
    expect(due.fonte).toBe('brief');
  });

  it('anche il titolo del carosello si usa solo se pulito e nella misura', () => {
    const c = { ...caroselloFarmaci(), titolo_carosello: 'Collo bloccato al mattino' };
    const r = copertinaSenzaPromesse(c, true, TEMA_FARMACI);
    expect(r.messa).toBe('Collo bloccato al mattino');
    expect(r.fonte).toBe('titolo');
  });

  it('dal tema: mai una domanda né una promessa, al massimo la frase di riserva', () => {
    expect(copertinaDalTema(true, 'Perché il collo fa male?', '')).not.toMatch(/^Perché/);
    expect(copertinaDalTema(true, 'Elimina il dolore per sempre')).toBe("Cosa c'è da sapere");
    expect(copertinaDalTema(true, 'Elimina il dolore al collo per sempre')).toBe("Collo: cosa c'è da sapere");
    expect(copertinaDaCambiare(copertinaDalTema(true, 'Elimina il dolore per sempre'), true)).toBe(false);
  });

  it('«Senza una valutazione nel mio studio, il problema meccanico rimane lì» è una minaccia per far prenotare', () => {
    const frase = 'Senza una valutazione nel mio studio, il problema meccanico rimane lì.';
    const voci = minacceDaPrenotazione(`Il collo si blocca spesso.\n${frase}`);
    expect(voci).toHaveLength(1);
    expect(voci[0].frase).toBe(frase);
    expect(voci[0].perche).toMatch(/Fa paura per far prenotare/);
    // Nel semaforo della pagina sta nella riga «Promesse e promozioni».
    const righe = conMinacce(semaforo(frase, { sanitario: true }), frase, true);
    const promesse = righe.find((r) => r.id === 'promesse')!;
    expect(promesse.verde).toBe(false);
    expect(promesse.voci.map((v) => v.frase)).toContain(frase);
    // Altri casi e i falsi allarmi.
    expect(minacceDaPrenotazione('Se non ti fai vedere, il dolore torna.')).toHaveLength(1);
    expect(minacceDaPrenotazione('Meglio intervenire prima che sia troppo tardi.')).toHaveLength(1);
    expect(minacceDaPrenotazione('Una valutazione serve a capire da dove nasce il problema.')).toEqual([]);
    expect(minacceDaPrenotazione('Se non vieni martedì, ti aspetto la settimana dopo.')).toEqual([]);
    // Per chi non è sanitario la riga non cambia.
    expect(conMinacce(semaforo(frase, { sanitario: false }), frase, false)).toEqual(semaforo(frase, { sanitario: false }));
  });

  it('il server la manda in riscrittura e la mette fra gli avvisi', () => {
    const f = sorgente('supabase/functions/generate-content/index.ts');
    expect(f).toMatch(/\.\.\.minacceDaPrenotazione\(t\)\]/);
    expect(f).toMatch(/for \(const v of minacceDaPrenotazione\(testoFinale\)\) avvisi\.push\(`Promesse e promozioni: /);
  });
});

describe('difetto 3: due post dello stesso giro non hanno la stessa foto di copertina', () => {
  const a = { path: 'brand/a.jpg' };
  const b = { path: 'brand/b.jpg' };
  const c = { path: 'brand/c.jpg' };

  it('le varianti partono insieme e nessuna vede l\'altra: ognuna prende la foto al suo posto', () => {
    const scelte = [0, 1, 2].map((v) => fotoCopertinaEChiusura([a, b, c], [], v).copertina);
    expect(scelte).toEqual([a, b, c]);
    expect(new Set(scelte).size).toBe(3);
    // Con le copertine recenti tolte, le varianti si dividono le foto libere.
    expect(fotoCopertinaEChiusura([a, b, c], ['brand/a.jpg'], 0).copertina).toBe(b);
    expect(fotoCopertinaEChiusura([a, b, c], ['brand/a.jpg'], 1).copertina).toBe(c);
    // Foto libere finite: copertina senza foto, mai una ripetuta.
    expect(fotoCopertinaEChiusura([a, b, c], ['brand/a.jpg'], 2).copertina).toBeNull();
  });

  it('la chiusura non è mai la copertina della stessa variante', () => {
    for (const v of [0, 1, 2, 3]) {
      const r = fotoCopertinaEChiusura([a, b, c], [], v);
      expect(r.chiusura).not.toBeNull();
      expect(r.chiusura).not.toBe(r.copertina);
    }
  });

  it('il sito manda la posizione, generate-content la passa, generate-carousel-slides la usa', () => {
    expect(sorgente('src/hooks/useContentGeneration.ts')).toMatch(/variante: i,/);
    const gc = sorgente('supabase/functions/generate-content/index.ts');
    expect(gc).toMatch(/avviaProduzione\(authHeader, brandData, copia, Math\.max\(0, Math\.floor\(Number\(variante\) \|\| 0\)\)\)/);
    const gs = sorgente('supabase/functions/generate-carousel-slides/index.ts');
    expect(gs).toMatch(/copy: \{ \.\.\.\(copy \?\? \{\}\), variante \}/);
    expect(gs).toMatch(/fotoCopertinaEChiusura\(inTema, recenti, Number\(copia\.variante\) \|\| 0\)/);
  });
});

describe('difetto 6: il server dice sempre cosa ha corretto', () => {
  const AVVISO = 'Lo studio resta chiuso dal 24 dicembre al 6 gennaio: riapriamo martedì 7 gennaio';
  const avviso = {
    titolo_carosello: 'Chiusura per le feste',
    slides: [
      { numero: 1, hook: 'Lo studio chiude per le feste', sottotitolo: 'Come prenotare' },
      { numero: 2, titolo: 'Riapertura', testo: 'Riapro martedì 7 gennaio alle 9.' },
    ],
    caption_instagram: 'Ci vediamo martedì 7 gennaio.',
  };

  it('giorno della settimana: «martedì 7 gennaio» → «giovedì 7 gennaio» (nel 2027 è giovedì)', () => {
    const { copia, correzioni } = rifinisci(avviso, { sanitario: true, avviso: true, tema: AVVISO, oggi: DIC_2026 });
    expect(copia.slides[1].testo).toBe('Riapro giovedì 7 gennaio alle 9.');
    expect(correzioni).toContain('Ho corretto «martedì 7 gennaio» in «giovedì 7 gennaio»: era il giorno della settimana sbagliato.');
    // Una volta sola anche se il giorno era sbagliato in due punti.
    expect(correzioni.filter((x) => x.includes('giovedì 7 gennaio'))).toHaveLength(1);
  });

  it('date nel sottotitolo della copertina', () => {
    const { copia, correzioni } = rifinisci(avviso, { sanitario: true, avviso: true, tema: AVVISO, oggi: DIC_2026 });
    expect(copia.slides[0].sottotitolo).toBe('Dal 24 dicembre al 6 gennaio');
    expect(correzioni).toContain("Ho messo le date dell'avviso sull'immagine: il sottotitolo della copertina era «Come prenotare», ora è «Dal 24 dicembre al 6 gennaio».");
  });

  it('formule da venditore e frase del medico', () => {
    const { copia, correzioni } = rifinisci(caroselloFarmaci(), { sanitario: true, avviso: false, tema: TEMA_FARMACI, oggi: DIC_2026 });
    expect(copia.slides[1].titolo).toBe('Il punto è il movimento graduato');
    expect(correzioni).toContain('Ho corretto «Il segreto è» in «Il punto è»: era una formula da venditore.');
    // Revisione 16 (note v9): la didascalia non nomina il farmaco, la frase prende il soggetto.
    expect(copia.caption_instagram).toContain(FRASE_MEDICO_CON_SOGGETTO);
    expect(correzioni).toContain(`Il post parla di farmaci o presidi: ho aggiunto nella didascalia «${FRASE_MEDICO_CON_SOGGETTO}»`);
  });

  it('niente da correggere, niente avvisi', () => {
    const pulito = {
      titolo_carosello: 'Collo rigido al mattino',
      slides: [{ numero: 1, hook: 'Collo rigido al mattino: da dove partire', sottotitolo: 'Tre cose da sapere' }],
      caption_instagram: 'Il collo rigido al mattino è comune.',
    };
    const r = rifinisci(pulito, { sanitario: true, avviso: false, tema: 'Collo rigido al mattino', oggi: DIC_2026 });
    expect(r.correzioni).toEqual([]);
    expect(r.copia).toEqual(pulito);
  });

  it('persona «io»: il plurale portato al singolare si dice', () => {
    const p = { slides: [{ numero: 1, hook: 'Chiamaci per una valutazione' }], caption_instagram: 'Nel nostro studio lavoro con calma.' };
    expect(correzioniPersona(p, suOgniTesto(p, alSingolare))).toEqual([
      'Ho corretto «Chiamaci» in «Chiamami»: scrivi come «io», al singolare.',
      'Ho corretto «nostro» in «mio»: scrivi come «io», al singolare.',
    ]);
  });

  it('la parte cambiata tiene insieme giorno e data', () => {
    expect(parteCambiata('Riapro martedì 7 gennaio alle 9.', 'Riapro giovedì 7 gennaio alle 9.')).toEqual({ da: 'martedì 7 gennaio', a: 'giovedì 7 gennaio' });
    expect(parteCambiata('uguale', 'uguale')).toBeNull();
    expect(cambiamentiFra({ caption_instagram: 'A. B.' }, { caption_instagram: 'A. C.' })).toEqual([{ da: 'B', a: 'C' }]);
  });

  it('il server restituisce le correzioni e le salva col carosello', () => {
    const f = sorgente('supabase/functions/generate-content/index.ts');
    expect(f).toMatch(/const rifinito = rifinisci\(parsed, \{ sanitario: metodo\.sanitario, avviso, tema, oggi, disciplina: chi\.disciplina \}\);/);
    expect(f).toMatch(/correzioni,\n\s+content: parsed\.caption_instagram/);
    expect(f).toMatch(/copiaCarosello\(parsed, topic\.trim\(\)\.slice\(0, 80\), avvisi, correzioni\)/);
    // Il vecchio avviso della copertina («ho messo un'alternativa del brief» anche quando non c'era) non c'è più.
    expect(f).not.toMatch(/ho messo un'alternativa del brief\.`\)/);
  });
});

describe('difetto 7: «Didascalia» al posto di «Caption» nel testo salvato', () => {
  it('il server scrive «Didascalia» e la pagina rilegge sia i testi nuovi sia i vecchi', () => {
    const c = {
      titolo_carosello: 'Collo rigido',
      slides: [{ numero: 1, hook: 'Collo rigido: da dove partire' }, { numero: 2, titolo: 'Il cuscino', testo: 'Non sempre è lui.' }],
      caption_instagram: 'Il collo rigido è comune.',
      hashtag_suggeriti: ['collo'],
    };
    const t = testoDaArchiviare(c);
    expect(t).toContain('Didascalia\nIl collo rigido è comune.\n\n#collo');
    expect(t).not.toMatch(/Caption/);
    expect(caroselloDaTesto(t, 'riserva')?.caption_instagram).toBe('Il collo rigido è comune.');
    expect(caroselloDaTesto(t.replace('Didascalia', 'Caption'), 'riserva')?.caption_instagram).toBe('Il collo rigido è comune.');
  });
});

describe('difetto 8: hashtag tolti al singolare e al plurale', () => {
  it('uno solo: singolare', () => {
    expect(avvisoHashtagTolti(['postura'])).toBe("Hashtag tolto: #postura (promette, promuove o l'hai fra le cose da non dire).");
  });
  it('più di uno: plurale, senza doppioni', () => {
    expect(avvisoHashtagTolti(['#postura', 'guarigione', 'postura'])).toBe('Hashtag tolti: #postura, #guarigione (promettono, promuovono o li hai fra le cose da non dire).');
  });
  it('nessuno: niente avviso, e il server usa questa funzione', () => {
    expect(avvisoHashtagTolti([])).toBe('');
    expect(avvisoHashtagTolti(null)).toBe('');
    expect(sorgente('supabase/functions/generate-content/index.ts')).toMatch(/const notaHashtag = avvisoHashtagTolti\(hashtag\.tolti\);/);
  });
});
