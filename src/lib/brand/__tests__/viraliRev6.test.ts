// Revisione v6 del reparto social (03/12/2026): Video virali, Trend e
// Competitor. Un test sul caso esatto di ogni difetto. Nomi, studi e profili
// di fantasia: il repo è pubblico.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  casoDiUnPaziente,
  conVociInPiu,
  copioneConCautela,
  copioneSenzaCautela,
  fraseDaDire,
  frasiConAzione,
  fuoriNicchia,
  inserzioneNonUsabile,
  letturaLibreria,
  letturaRiuscita,
  messaggioPerLePersone,
  messaggioServizio,
  quantiNeParlano,
  riepilogoNicchie,
  ripulisciCopione,
  senzaSeguiIlProfilo,
  testoPerSemaforo,
  videoLetti,
  vociDelCopione,
  type Copione,
} from '../virali';
import { cautelaNellAzione } from '../copioneReel';
import { FRASE_CAUTELA, semaforo, type RigaSemaforo } from '../semaforo';
import { competitorFuoriNicchia, esitoProfiloLetto, notaLetti } from '../analisiCompetitor';
import { RIGA_ULTIMA_RICERCA, eRigaUltimaRicerca, leggiUltimaRicerca, rigaUltimaRicerca } from '../ideeSicure';

const ROOT = resolve(__dirname, '../../../..');
const leggi = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');

function copione(frasi: string[], extra: Partial<Copione> = {}): Copione {
  return {
    titolo: 'Vertigini al risveglio',
    tipo: 'vicina',
    mattoncini_cambiati: ['topic'],
    testo_in_alto: 'Ti gira la testa appena sveglio?',
    hook_parlato: frasi[0],
    hook_visivo: 'Primo piano, persona seduta sul letto',
    frasi,
    cta: frasi[frasi.length - 1],
    parola_chiave: 'COLLO',
    lead_magnet: '',
    testi_a_schermo: [],
    come_girarlo: ['Telefono in verticale. Durata circa 40 secondi.'],
    didascalia: 'Ti gira la testa appena sveglio?\n#vertigini #cervicale',
    durata_stimata_s: null,
    semplice: true,
    cosa_serve: [],
    ...extra,
  };
}

const riga = (righe: RigaSemaforo[], id: RigaSemaforo['id']) => righe.find((r) => r.id === id)!;
const righeDel = (c: Copione, sanitario = true) =>
  conVociInPiu(semaforo(testoPerSemaforo(c), { sanitario }), vociDelCopione(c, { sanitario }));

const GESTO = 'Metti le mani dietro la testa e fai dieci respiri profondi.';

// ── 1. Cautela del copione come quella dei reel ─────────────────────────

describe('v6 · 1. la cautela del copione è quella dei reel', () => {
  const c = copione(['Ti gira la testa quando ti alzi dal letto?', GESTO, 'Commenta COLLO e ti rispondo sul tuo caso.']);

  it('il caso esatto: prima il semaforo comune restava verde, adesso Cautele è gialla', () => {
    expect(riga(semaforo(testoPerSemaforo(c), { sanitario: true }), 'cautele').verde).toBe(true);
    const cautele = riga(righeDel(c), 'cautele');
    expect(cautele.verde).toBe(false);
    expect(cautele.voci.some((v) => v.frase === GESTO && v.proposta?.includes(FRASE_CAUTELA))).toBe(true);
  });

  it('stessa regola dei reel: nei reel la frase si aggiunge, nel copione anche', () => {
    const reel = cautelaNellAzione([{ nome: 'AZIONE', testo: GESTO }]);
    expect(reel[0].testo).toContain(FRASE_CAUTELA);
    expect(copioneSenzaCautela(c)).toBe(GESTO);
    const conFrase = copioneConCautela(c, true);
    expect(conFrase.frasi).toEqual(['Ti gira la testa quando ti alzi dal letto?', GESTO, FRASE_CAUTELA, 'Commenta COLLO e ti rispondo sul tuo caso.']);
    expect(conFrase.durata_stimata_s).toBeGreaterThan(0);
    expect(riga(righeDel(conFrase), 'cautele').verde).toBe(true);
  });

  it('niente frase se il copione non chiede un gesto o non è sanitario', () => {
    const senzaGesto = copione(['Ti gira la testa quando ti alzi dal letto?', 'Spesso il collo c\'entra.', 'Commenta COLLO.']);
    expect(frasiConAzione(senzaGesto.frasi)).toEqual([]);
    expect(copioneSenzaCautela(senzaGesto)).toBeNull();
    expect(copioneConCautela(senzaGesto)).toBe(senzaGesto);
    expect(copioneConCautela(c, false)).toBe(c);
    // La CTA non è un gesto per il paziente, come nei reel.
    expect(frasiConAzione(['Lascia un commento con COLLO.', 'Guarda il video fino alla fine.', 'Respira piano e scrivimi com\'è andata.']))
      .toEqual(['Respira piano e scrivimi com\'è andata.']);
    expect(riga(righeDel(c, false), 'cautele').verde).toBe(true);
  });

  it('duplica-video usa la regola dei reel, non più conCautela', () => {
    const f = leggi('supabase/functions/duplica-video/index.ts');
    expect(f).toContain('copioneConCautela(c, sanitario)');
    expect(f).not.toMatch(/\bconCautela\(/);
    expect(f).toContain('vociDelCopione(c, { kit: fonti, sanitario })');
  });
});

// ── 2. «Se seguirai questo profilo, starai meglio.» ─────────────────────

describe('v6 · 2. «Starai meglio.» non resta mai verde', () => {
  const FRASE = 'Se seguirai questo profilo, starai meglio.';

  it('la pulizia lascia la frase intera, non «Starai meglio.»', () => {
    expect(fraseDaDire(FRASE)).toBe(FRASE);
    expect(senzaSeguiIlProfilo('Seguendo il mio profilo ti sentirai meglio.')).toBe('Seguendo il mio profilo ti sentirai meglio.');
    const pulito = ripulisciCopione(copione(['Ti gira la testa?', FRASE, 'Commenta COLLO.']));
    expect(pulito.frasi).toContain(FRASE);
    expect(pulito.frasi).not.toContain('Starai meglio.');
    // «se seguirai questo profilo» senza promessa si toglie come prima.
    expect(senzaSeguiIlProfilo('E se seguirai questo profilo, troverai altri esercizi per il collo.')).toBe('Troverai altri esercizi per il collo.');
  });

  it('il semaforo la segnala come promessa', () => {
    const promesse = riga(righeDel(ripulisciCopione(copione(['Ti gira la testa?', FRASE, 'Commenta COLLO.']))), 'promesse');
    expect(promesse.verde).toBe(false);
    expect(promesse.voci.some((v) => v.frase === FRASE)).toBe(true);
  });

  it('«Starai meglio.» da sola è gialla, una volta sola anche se il semaforo comune la vede già', () => {
    const c = copione(['Ti gira la testa?', 'Starai meglio.', 'Commenta COLLO.']);
    expect(riga(righeDel(c), 'promesse').verde).toBe(false);
    const giaVista: RigaSemaforo[] = [{ id: 'promesse', nome: 'Promesse', verde: false, voci: [{ tipo: 'promessa', frase: 'Starai meglio', perche: 'Promessa (dal semaforo comune).' }] }];
    expect(conVociInPiu(giaVista, vociDelCopione(c))[0].voci).toHaveLength(1);
  });
});

// ── 3. Esercizio trasportato da un'altra zona ───────────────────────────

describe('v6 · 3. esercizio da un video su un\'altra zona', () => {
  const MOTIVO = "L'esercizio viene da un video su un'altra zona: rivedilo per il tuo tema";

  it('originale lombare, video sulle vertigini: si segna anche il gesto che non nomina la zona', () => {
    const c = copione(['Ti gira la testa appena sveglio?', GESTO, 'Commenta COLLO.'], { argomento: 'vertigini', tema_originale: 'mal di schiena lombare' });
    const voci = vociDelCopione(c);
    const v = voci.find((x) => x.voce.perche.startsWith(MOTIVO));
    expect(v?.riga).toBe('cautele');
    expect(v?.voce.frase).toBe(GESTO);
    expect(v?.voce.perche).toContain('della zona lombare');
  });

  it('niente avviso se l\'originale era sulla stessa zona o la frase nomina una zona del tema', () => {
    const stessa = copione(['Ti gira la testa?', GESTO, 'Commenta COLLO.'], { argomento: 'vertigini', tema_originale: 'vertigini e collo' });
    expect(vociDelCopione(stessa).some((x) => x.voce.perche.startsWith(MOTIVO))).toBe(false);
    const collo = copione(['Ti gira la testa?', 'Ruota piano il collo a destra e a sinistra.', 'Commenta COLLO.'], { argomento: 'vertigini', tema_originale: 'mal di schiena lombare' });
    expect(vociDelCopione(collo).some((x) => x.voce.perche.startsWith(MOTIVO))).toBe(false);
  });
});

// ── 4. «Gemini» a vista ─────────────────────────────────────────────────

describe('v6 · 4. messaggi senza nomi tecnici', () => {
  it('503, 429 e gli altri casi', () => {
    expect(messaggioServizio(503)).toBe('Il servizio di scrittura è molto carico in questo momento. Riprova tra 30 secondi.');
    expect(messaggioServizio(429)).toContain('troppe richieste');
    expect(messaggioServizio(500)).toBe('Il servizio di scrittura non ha risposto, riprova tra poco.');
  });

  it('i messaggi vecchi dei server diventano frasi italiane', () => {
    expect(messaggioPerLePersone('Gemini non ha scritto il copione (503)')).toBe(messaggioServizio(503));
    expect(messaggioPerLePersone('Gemini API error: 429')).toBe(messaggioServizio(429));
    expect(messaggioPerLePersone('Gemini non ha guardato il video (500)')).toBe(messaggioServizio(500));
    expect(messaggioPerLePersone('Apify 502: bad gateway')).toBe('Il servizio che legge i profili non ha risposto, riprova tra poco.');
    expect(messaggioPerLePersone('Unknown error')).toBe('Qualcosa non è andato. Riprova tra poco.');
    expect(messaggioPerLePersone('Unexpected token < in JSON at position 0')).toBe('La risposta è arrivata incompleta. Riprova tra poco.');
    const italiano = 'Non riesco a scaricare il video originale: aprilo sulla piattaforma e riprova più tardi.';
    expect(messaggioPerLePersone(italiano)).toBe(italiano);
    expect(messaggioPerLePersone('Video troppo pesante da guardare (25 MB)')).toBe('Video troppo pesante da guardare (25 MB)');
  });

  it('nelle quattro funzioni e nel servizio nessun errore per le persone nomina Gemini', () => {
    const file = [
      'supabase/functions/duplica-video/index.ts',
      'supabase/functions/virali-raccolta/index.ts',
      'supabase/functions/find-trends/index.ts',
      'supabase/functions/analyze-competitors/index.ts',
      'supabase/functions/analyze-competitors/llm.ts',
      'src/services/virali.ts',
    ];
    for (const p of file) {
      const t = leggi(p);
      expect(t, p).not.toMatch(/(?:throw new Error|error:)\s*\(?\s*[`"'][^`"'\n]*(?:Gemini|GEMINI|Apify \$\{)/);
      expect(t, p).not.toMatch(/"Unknown error"|"Gemini error"/);
    }
  });
});

// ── 5. Fuori nicchia col gergo inglese ──────────────────────────────────

describe('v6 · 5. fuori nicchia: «No pain, no gain» non è fisioterapia', () => {
  const RUNNER = {
    nome: 'Runner di fantasia',
    bio: 'Run. Travel. Coffee.',
    didascalie: [
      'No pain, no gain: 20 km stamattina prima del lavoro.',
      'Running is my therapy, sempre e comunque.',
      'Nuove scarpe per la maratona di primavera, che emozione!',
      'Lungomare al tramonto, gambe stanche ma felici.',
      'Race day! Pettorale ritirato, domani si parte.',
    ],
  };

  it('@runner.di.fantasia è fuori nicchia per un fisioterapista', () => {
    const r = fuoriNicchia(RUNNER, 'fisioterapista');
    expect(r).toMatch(/^Fuori nicchia: nessuno dei 5 video parla/);
    const a = competitorFuoriNicchia({ handle: 'runner.di.fantasia', ...RUNNER, temi: [] }, null, 'fisioterapista');
    expect(a).toMatch(/^@runner\.di\.fantasia parla d'altro rispetto al tuo lavoro: nessuno dei 5 post parla/);
  });

  it('una parola italiana generica da sola non basta, due sì; le parole del mestiere in inglese sì', () => {
    const base = ['Oggi si corre al parco con gli amici.', 'Colazione da campioni prima del lungo.', 'Tramonto sul lungomare, che pace.'];
    expect(fuoriNicchia({ didascalie: [...base, 'La corsa è la mia terapia quotidiana.'] }, 'fisioterapista')).not.toBeNull();
    const inglese = { bio: 'Physical therapist · neck pain and lower back pain exercises', didascalie: [...base, 'Running is my therapy.'] };
    expect(fuoriNicchia(inglese, 'fisioterapista')).toBeNull();
    const dueParole = ['Il trattamento giusto per i muscoli del paziente sportivo.', 'Con i pazienti lavoro sulla terapia manuale e sui muscoli.'];
    expect(fuoriNicchia({ didascalie: [...dueParole, ...base] }, 'fisioterapista')).toBeNull();
  });
});

// ── 6. Data dell'ultima lettura RIUSCITA ────────────────────────────────

describe('v6 · 6. la libreria dice l\'ultima lettura riuscita', () => {
  const oggi = new Date('2026-12-03T10:00:00Z');

  it('un giro in errore non conta; «Fuori nicchia» sì', () => {
    const account = [
      { ultimo_giro: '2026-12-01T03:00:00Z', ultimo_errore: 'Profilo non trovato o privato' },
      { ultimo_giro: '2026-11-23T03:00:00Z', ultimo_errore: null },
      { ultimo_giro: '2026-11-24T03:00:00Z', ultimo_errore: 'Fuori nicchia: nessuno dei 5 video parla di dolore, movimento o cure.' },
    ];
    expect(letturaRiuscita(account[0])).toBeNull();
    expect(letturaRiuscita(account[2])).toBe('2026-11-24T03:00:00Z');
    const l = letturaLibreria(account, oggi);
    expect(l.ultima?.toISOString()).toBe('2026-11-24T03:00:00.000Z');
    expect(l.giorniFa).toBe(9);
    expect(l.ferma).toBe(true);
  });

  it('conta anche l\'ultimo video salvato (c\'è solo se una lettura è riuscita)', () => {
    const l = letturaLibreria([{ ultimo_giro: '2026-12-01T03:00:00Z', ultimo_errore: 'Lettura non riuscita: si riprova al prossimo giro' }], oggi, '2026-11-30T03:10:00Z');
    expect(l.ultima?.toISOString()).toBe('2026-11-30T03:10:00.000Z');
    expect(l.ferma).toBe(false);
  });

  it('virali-raccolta scrive ultimo_giro solo quando la lettura riesce', () => {
    const f = leggi('supabase/functions/virali-raccolta/index.ts');
    expect(f).toContain('riuscita ? { ultimo_giro: adesso, ultimo_errore: errore } : { ultimo_errore: errore }');
    expect(f).not.toContain('{ ultimo_giro: adesso, ultimo_errore: errore };');
  });
});

// ── 7. Testimonianze col nome senza età ─────────────────────────────────

describe('v6 · 7. testimonianza col nome ma senza età', () => {
  const CASO = 'Giulia aveva mal di schiena da anni. Dopo il percorso con noi è tornata a giocare a tennis.';

  it('il caso esatto si nasconde', () => {
    expect(casoDiUnPaziente(CASO)).toBe(true);
    expect(inserzioneNonUsabile({ pagina: 'Studio di fisioterapia di fantasia', testo: CASO }, 'fisioterapista')).toBe('racconta il caso di un paziente (testimonianza)');
    expect(casoDiUnPaziente('Marco soffriva di cervicale. Grazie al nostro metodo oggi dorme bene.')).toBe(true);
  });

  it('nessun falso allarme sulla fisioterapista che spiega', () => {
    const t = 'Giulia, fisioterapista dello studio, ti spiega come sciogliere il collo in tre movimenti.';
    expect(casoDiUnPaziente(t)).toBe(false);
    expect(inserzioneNonUsabile({ pagina: 'Studio di fisioterapia di fantasia', testo: t }, 'fisioterapista')).toBeNull();
    expect(casoDiUnPaziente('Giulia, fisioterapista dello studio, ti spiega cosa fare dopo il percorso di riabilitazione.')).toBe(false);
    expect(casoDiUnPaziente('Chi aveva mal di schiena dopo il percorso è tornato a correre?')).toBe(false);
    expect(casoDiUnPaziente('Un paziente, dopo il trattamento, può sentirsi indolenzito per un giorno.')).toBe(false);
  });
});

// ── 8. Plurali ──────────────────────────────────────────────────────────

describe('v6 · 8. plurali con il numero', () => {
  it('nessuno, uno, tanti', () => {
    expect(quantiNeParlano(0, 31)).toBe('nessuno dei 31 video parla');
    expect(quantiNeParlano(1, 5)).toBe('solo 1 video su 5 parla');
    expect(quantiNeParlano(2, 5)).toBe('solo 2 video su 5 parlano');
    expect(quantiNeParlano(0, 4, 'post')).toBe('nessuno dei 4 post parla');
  });

  it('fuori nicchia con 31 video e con 1 su 5', () => {
    const fuori = Array.from({ length: 31 }, (_, i) => `Giornata numero ${i + 1} di corsa al parco con gli amici.`);
    expect(fuoriNicchia({ didascalie: fuori }, 'fisioterapista')).toMatch(/^Fuori nicchia: nessuno dei 31 video parla di /);
    const unoSuCinque = [...fuori.slice(0, 4), 'Mal di schiena dopo la corsa: tre cose da sapere.'];
    expect(fuoriNicchia({ didascalie: unoSuCinque }, 'fisioterapista')).toMatch(/^Fuori nicchia: solo 1 video su 5 parla di /);
  });

  it('video letti, account segnati, post letti', () => {
    expect(videoLetti(0)).toBe('nessun video letto');
    expect(videoLetti(1)).toBe('1 video letto');
    expect(videoLetti(12)).toBe('12 video letti');
    expect(riepilogoNicchie(0, 2)).toBe('Nicchia ricontrollata: 2 account tolti da «Fuori nicchia»');
    expect(riepilogoNicchie(1, 0)).toBe('Nicchia ricontrollata: 1 account segnato «Fuori nicchia»');
    expect(riepilogoNicchie(0, 0)).toBe('Nicchia ricontrollata: nessun cambiamento');
    expect(notaLetti({ numeri: { post_letti: 1 } })).toMatch(/^Basata sull'ultimo post:/);
    expect(notaLetti({ numeri: { post_letti: 8 } })).toMatch(/^Basata sugli ultimi 8 post:/);
  });
});

// ── 9. Trend: l'ultima ricerca dal database, per brand ──────────────────

describe('v6 · 9. ultima ricerca dei Trend per brand, con avviso e temi tolti', () => {
  const ricerca = {
    brand_id: 'brand-a',
    niche: 'cervicale e vertigini',
    platform: 'tiktok',
    avviso: '«pavimento pelvico» non è fra i servizi del tuo Brand Kit.',
    quando: '2026-12-02T09:00:00.000Z',
    tolte: [{ topic: 'Guarisci la cervicale in 3 giorni', motivo: 'promette un risultato' }],
    trends: [{ id: 'x1', topic: 'Vertigini al risveglio', category: 'cervicale e vertigini', trend_score: 0 }],
  };

  it('la riga di riepilogo torna intera per il suo brand, non per gli altri', () => {
    const r = rigaUltimaRicerca('utente-1', ricerca);
    expect(r.topic).toBe(RIGA_ULTIMA_RICERCA);
    expect(r.source).toBe('brand-a');
    expect(eRigaUltimaRicerca(r)).toBe(true);
    const righe = [{ ...r, created_at: '2026-12-02T09:00:01Z' }];
    const u = leggiUltimaRicerca(righe, 'brand-a');
    expect(u?.niche).toBe('cervicale e vertigini');
    expect(u?.platform).toBe('tiktok');
    expect(u?.avviso).toBe(ricerca.avviso);
    expect(u?.tolte).toEqual(ricerca.tolte);
    expect(u?.trends).toHaveLength(1);
    expect(leggiUltimaRicerca(righe, 'brand-b')).toBeNull();
  });

  it('vince la più recente; le righe dei temi non sono riepiloghi', () => {
    const vecchia = { ...rigaUltimaRicerca('u', { ...ricerca, niche: 'vecchia' }), created_at: '2026-11-01T00:00:00Z' };
    const nuova = { ...rigaUltimaRicerca('u', ricerca), created_at: '2026-12-02T09:00:00Z' };
    expect(leggiUltimaRicerca([vecchia, nuova], 'brand-a')?.niche).toBe('cervicale e vertigini');
    expect(eRigaUltimaRicerca({ topic: 'Vertigini al risveglio' })).toBe(false);
  });

  it('la pagina chiede la ricerca del brand attivo anche con più brand', () => {
    const f = leggi('src/components/TrendExplorer.tsx');
    expect(f).toContain('ultimaDalDatabase(activeBrandId, brands.length === 1)');
    expect(f).toContain('setTolte(r.tolte || [])');
    expect(f).toContain('setAvviso(r.avviso ?? null)');
    expect(f).not.toMatch(/if \(brands\.length === 1\) \{\s*const brandAllaRichiesta/);
    expect(leggi('src/hooks/useTrends.ts')).toContain(".neq('topic', RIGA_ULTIMA_RICERCA)");
  });
});

// ── 10. Profilo inesistente in Competitor, detto subito ─────────────────

describe('v6 · 10. profilo inesistente senza aspettare i post', () => {
  it('lista vuota arrivata presto = profilo che non c\'è; vicino al tempo massimo = non so', () => {
    expect(esitoProfiloLetto([], 3_000)).toBe('vuoto');
    expect(esitoProfiloLetto([], 29_000)).toBe('non_so');
    expect(esitoProfiloLetto([{ error: 'not_found' }], 2_000)).toBe('errore');
    expect(esitoProfiloLetto([{ username: 'runner.di.fantasia', followersCount: 10 }], 2_000)).toBe('letto');
    expect(esitoProfiloLetto(null, 1_000)).toBe('non_so');
  });

  it('analyze-competitors risponde prima di aspettare i post', () => {
    const f = leggi('supabase/functions/analyze-competitors/index.ts');
    const subito = f.indexOf('profiloLetto?.vuoto');
    expect(subito).toBeGreaterThan(0);
    expect(subito).toBeLessThan(f.indexOf('await Promise.all([postsInArrivo'));
    expect(leggi('supabase/functions/analyze-competitors/apify.ts')).toContain('esitoProfiloLetto(items, Date.now() - inizio)');
  });
});
