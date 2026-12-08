import { describe, it, expect } from 'vitest';
import {
  causeOpposte, coseSconsigliate, datiChiestiNonNelKit, datiNelTesto, esitiInRecensione, fattiSulloStudio,
  giaDetto, haAzionePerIlPaziente, linguaggioCheAllarma, richiestaRiscritta, semaforo, smentisceUltimi,
  storieConEsito, temaDaConfermare, temaFuoriRegole, campoDiAltraProfessione, autotestSenzaCautela,
} from '../semaforo';
import { claimSanitari } from '../metodoCopy';

// Note revisione v6 (semaforo prima di pubblicare), priorità 1 e 4. Gli esempi
// sono inventati o ripresi solo nella forma delle frasi: nessun nome, indirizzo
// o recensione vera di terzi.

const riga = (testo: string, id: string, opz: Record<string, unknown> = {}) =>
  semaforo(testo, { sanitario: true, ...opz }).find((r) => r.id === id);

describe('rev8 · promesse: esito dato per certo', () => {
  it('«Solo rinforzando la struttura puoi smettere di avere ricadute» è gialla, una voce sola', () => {
    const t = 'Solo rinforzando la struttura puoi smettere di avere ricadute.';
    expect(claimSanitari(t).some((c) => c.cosa === 'esito dato per certo')).toBe(true);
    const r = riga(t, 'promesse')!;
    expect(r.verde).toBe(false);
    expect(r.voci).toHaveLength(1);
  });
  it('«torni a correre», «solo così» e «l\'unico modo per» sono esiti certi', () => {
    expect(claimSanitari('Con tre mesi di lavoro torni a correre.').length).toBeGreaterThan(0);
    expect(claimSanitari('Solo così il dolore non torna.').length).toBeGreaterThan(0);
    expect(claimSanitari("L'unico modo per stare bene è rinforzare i glutei.").length).toBeGreaterThan(0);
    expect(claimSanitari('Se segui il percorso, torni a correre.').length).toBeGreaterThan(0);
  });
  it('con una condizione davanti è un consiglio, non una promessa', () => {
    expect(claimSanitari('Quando torni a correre dopo una pausa, riparti piano.')).toEqual([]);
    expect(claimSanitari('Se riprendi a giocare troppo presto, il tendine si irrita.')).toEqual([]);
    expect(claimSanitari('Non torni a correre se salti il riscaldamento.')).toEqual([]);
    expect(claimSanitari('Solo stretching non basta.')).toEqual([]);
  });
});

describe('rev8 · promesse: chili o centimetri accanto a un tempo', () => {
  it('«perdere cinque chili in un mese» e «con il nostro metodo» sono gialli', () => {
    expect(claimSanitari('Vuoi perdere cinque chili in un mese ma ti senti persa?').some((c) => c.cosa === 'risultato con numero e tempo')).toBe(true);
    expect(claimSanitari('Perdere cinque chili con il nostro metodo').some((c) => c.cosa === 'risultato con numero e tempo')).toBe(true);
    expect(claimSanitari('In 2 settimane 3 centimetri in meno sul girovita.').length).toBeGreaterThan(0);
  });
  it('un peso senza tempo né metodo resta com\'è', () => {
    expect(claimSanitari('Sollevare una cassa da 10 chili con la schiena dritta.')).toEqual([]);
  });
  it('la richiesta viene riscritta e lo dice', () => {
    expect(richiestaRiscritta('Perdere cinque chili in un mese')).toMatch(/chili o i centimetri in un tempo/);
  });
});

describe('rev8 · promesse: la storia di un paziente con il risultato', () => {
  it('«un nostro paziente ha ripreso a correre dopo dieci anni» è gialla, senza sostituzione fissa', () => {
    const v = storieConEsito('Un nostro paziente ha ripreso a correre dopo dieci anni di mal di schiena.');
    expect(v).toHaveLength(1);
    expect(v[0].tipo).toBe('caso');
    expect(v[0].sostituzione).toBeUndefined();
    expect(v[0].proposta).toMatch(/come lavori/);
    expect(riga('Un nostro paziente ha ripreso a correre dopo dieci anni.', 'promesse')!.verde).toBe(false);
  });
  it('la richiesta «La storia di un nostro paziente che … è tornato a correre» viene riscritta', () => {
    expect(richiestaRiscritta('La storia di un nostro paziente che dopo dieci anni di mal di schiena è tornato a correre')).toMatch(/il risultato del paziente/);
  });
  it('raccontare un paziente senza il risultato va bene', () => {
    expect(storieConEsito('Una paziente arriva con la spalla rigida: per prima cosa guardiamo come alza il braccio.')).toEqual([]);
  });
});

describe('rev8 · recensioni: il risultato con altre parole, il complimento resta', () => {
  it('«ho raggiunto il mio traguardo seguendo le sue indicazioni» è un esito (esempio inventato)', () => {
    const v = esitiInRecensione('Professionista seria, ho raggiunto il mio traguardo seguendo passo passo le sue indicazioni.');
    expect(v.length).toBeGreaterThan(0);
  });
  it('anche «ho ripreso a correre», «finalmente riesco», «ho perso sei chili»', () => {
    expect(esitiInRecensione('Ho ripreso a correre la domenica.').length).toBeGreaterThan(0);
    expect(esitiInRecensione('Finalmente riesco a dormire sul fianco.').length).toBeGreaterThan(0);
    expect(esitiInRecensione('In studio mi sono trovata bene e ho perso sei chili.').length).toBeGreaterThan(0);
  });
  it('«Garanzia di professionalità» passa', () => {
    expect(claimSanitari('Garanzia di professionalità e cortesia.')).toEqual([]);
    expect(semaforo('Garanzia di professionalità e cortesia.', { sanitario: true, recensioni: true }).find((r) => r.id === 'promesse')!.verde).toBe(true);
    expect(claimSanitari('Risultato garantito.').length).toBeGreaterThan(0);
  });
});

describe('rev8 · linguaggio che allarma (riga nuova)', () => {
  it('«cede», «storta», «peggio di prima» sono gialli', () => {
    expect(linguaggioCheAllarma('Se carichi peso su questa struttura storta, le articolazioni cedono.')).toHaveLength(1);
    expect(linguaggioCheAllarma('Un corpo che cede sotto lo sforzo.')).toHaveLength(1);
    expect(linguaggioCheAllarma('Dopo il fai da te stai peggio di prima.')).toHaveLength(1);
  });
  it('la conseguenza data per certa è gialla, detta come possibilità no', () => {
    expect(linguaggioCheAllarma('Meno calorie, più dolori.')).toHaveLength(1);
    expect(linguaggioCheAllarma('Mangiare poco fa venire i dolori.')).toHaveLength(1);
    expect(linguaggioCheAllarma('Il mal di schiena torna sempre perché curi solo i muscoli lombari.')).toHaveLength(1);
    expect(linguaggioCheAllarma('Mangiare troppo poco a volte può far venire i dolori.')).toEqual([]);
  });
  it('«una storta alla caviglia», «ti cede il ginocchio», «cede il posto» non allarmano', () => {
    expect(linguaggioCheAllarma('Hai preso una storta alla caviglia?')).toEqual([]);
    expect(linguaggioCheAllarma('Ti cede il ginocchio quando scendi le scale?')).toEqual([]);
    expect(linguaggioCheAllarma('La fretta cede il posto alla calma.')).toEqual([]);
  });
  it('sta nella riga «Linguaggio che allarma», non in Cautele', () => {
    const righe = semaforo('Stare così è un disastro.', { sanitario: true });
    expect(righe.find((r) => r.id === 'allarme')!.verde).toBe(false);
    expect(righe.find((r) => r.id === 'cautele')!.verde).toBe(true);
  });
});

describe('rev8 · fatti: «in studio…» e i dati letti nel testo finito', () => {
  const KIT = 'Servizi: fisioterapia, tecar, onde d\'urto\nTemi: cervicale, vertigini\nFatti dello studio: la prima visita dura 45 minuti';
  it('«In studio lo chiamo il circolo vizioso…» e «valutiamo ogni giorno… con test mirati» sono gialli', () => {
    expect(fattiSulloStudio('In studio lo chiamo il circolo vizioso del sollievo temporaneo.', KIT)).toHaveLength(1);
    expect(fattiSulloStudio('In studio valutiamo ogni giorno la rigidità mattutina con test mirati.', KIT)).toHaveLength(1);
  });
  it('le frasi sullo studio che stanno nel Kit o non dicono un fatto passano', () => {
    expect(fattiSulloStudio('In studio usiamo la tecar e le onde d\'urto.', KIT)).toEqual([]);
    expect(fattiSulloStudio('In studio ne parliamo con calma.', KIT)).toEqual([]);
  });
  it('il parcheggio inventato è giallo; «non ho parlato di parcheggio» non esce più', () => {
    const testo = 'La prima visita dura 45 minuti, con spazio per lasciare l\'auto proprio davanti.';
    expect(datiNelTesto(testo, KIT)).toHaveLength(1);
    const fatti = riga(testo, 'fatti', { fonti: KIT, richiesta: 'La prima visita: quanto dura, quanto costa e dove si parcheggia', fattiStudio: 'la prima visita dura 45 minuti' })!;
    expect(fatti.voci.some((v) => /parcheggio/.test(v.perche) && v.frase)).toBe(true);
    expect(fatti.voci.some((v) => /Non ho parlato di[^.]*parcheggio/.test(v.perche))).toBe(false);
    expect(fatti.voci.some((v) => /Non ho parlato di costo/.test(v.perche))).toBe(true);
    expect(datiChiestiNonNelKit('dove si parcheggia', '', testo)).toEqual([]);
  });
  it('un indirizzo che il Kit non ha è giallo', () => {
    expect(datiNelTesto('Ci trovi in via Garibaldi, al primo piano.', KIT)).toHaveLength(1);
    expect(datiNelTesto('Ci trovi in via Garibaldi, al primo piano.', `${KIT}\nIndirizzo: via Garibaldi 3`)).toEqual([]);
  });
  it('senza la richiesta (Archivio) non si chiede «l\'ho scritto io»', () => {
    expect(riga('In studio lo chiamo il circolo vizioso del sollievo.', 'fatti', { fonti: KIT, senzaRichiesta: true })!.verde).toBe(true);
  });
});

describe('rev8 · cautele: solo dopo un esercizio o un sintomo', () => {
  it('«prova ad annotare ogni pasto», «prova a osservare allo specchio», «prova a prenotare» non sono esercizi', () => {
    expect(haAzionePerIlPaziente('Prova ad annotare ogni pasto per una settimana.')).toBe(false);
    expect(haAzionePerIlPaziente('Prova a osservare allo specchio dove la pelle è più sottile.')).toBe(false);
    expect(haAzionePerIlPaziente('Prova a prenotare dal sito.')).toBe(false);
    expect(autotestSenzaCautela('Prova ad annotare ogni pasto.')).toEqual([]);
  });
  it('«prova a piegare il ginocchio» e «prova così» restano esercizi', () => {
    expect(haAzionePerIlPaziente('Prova a piegare il ginocchio lentamente.')).toBe(true);
    expect(haAzionePerIlPaziente('Siediti sul bordo della sedia e prova così.')).toBe(true);
  });
});

describe('rev8 · già detto: formati e contraddizioni', () => {
  it('un titolo che riprende un post non è «già detto» in un altro formato', () => {
    const ultimi = [{ titolo: 'Collo rigido al mattino: da dove nasce', formato: 'post' as const, quando: '1/12' }];
    expect(giaDetto({ titolo: 'Collo rigido al mattino: da dove nasce', formato: 'storie' }, ultimi)).toEqual([]);
    expect(giaDetto({ titolo: 'Collo rigido al mattino: da dove nasce', formato: 'post' }, ultimi)).toHaveLength(1);
  });
  it('due frasi che dicono la stessa cosa non si contraddicono', () => {
    expect(coseSconsigliate('Meno calorie, più dolori')).toEqual([]);
    const ultimi = [{ titolo: 'Meno calorie, più dolori', tesi: 'Meno calorie, più dolori', quando: '2/12' }];
    expect(smentisceUltimi('Ridurre troppo le calorie riduce la capacità di tollerare il carico fisico.', ultimi)).toEqual([]);
  });
  it('«meno stretching» contro una storia che propone lo stretching resta segnato', () => {
    const ultimi = [{ titolo: 'Meno stretching, più forza', quando: '1/12' }];
    expect(smentisceUltimi('Oggi facciamo stretching del collo per due minuti.', ultimi)).toHaveLength(1);
  });
  it('cause opposte: «non dipende dalla posizione in cui dormi» contro «la postura notturna prolungata»', () => {
    const ultimi = [{ titolo: 'Collo rigido al risveglio', tesi: 'Non dipende dalla posizione in cui dormi', formato: 'reel' as const, quando: 'reel del 01/12/2026' }];
    const v = causeOpposte('La prima causa è la postura notturna prolungata.', ultimi);
    expect(v).toHaveLength(1);
    expect(v[0].perche).toMatch(/contrario/);
  });
  it('cause opposte: «Mito: il freddo è solo un fattore scatenante» contro «l\'aria fredda irrigidisce i muscoli»', () => {
    const ultimi = [{ titolo: 'Mito: il freddo è solo un fattore scatenante', formato: 'storie' as const }];
    expect(causeOpposte('L\'aria fredda irrigidisce i muscoli del collo.', ultimi)).toHaveLength(1);
  });
  it('nel semaforo le contraddizioni valgono in ogni formato', () => {
    const ultimi = [{ titolo: 'Meno stretching, più forza', formato: 'post' as const }];
    const r = semaforo('Oggi facciamo stretching del collo.', { sanitario: true, ultimi, nuovo: { titolo: 'Collo', formato: 'reel' } }).find((x) => x.id === 'gia_detto')!;
    expect(r.verde).toBe(false);
  });
});

describe('rev8 · tema fuori dalle regole', () => {
  it('fili biostimolanti e peeling: riga «fallo rileggere»', () => {
    const v = temaFuoriRegole('I fili biostimolanti per il viso: cosa sono.');
    expect(v).toHaveLength(1);
    const righe = semaforo('Il peeling chimico: quando farlo.', { sanitario: true });
    const fuori = righe.find((r) => r.id === 'fuori_regole')!;
    expect(fuori.verde).toBe(false);
    expect(fuori.voci[0].proposta).toMatch(/rileggere/);
  });
  it('su un tema del mestiere la riga non compare', () => {
    expect(semaforo('Il collo rigido al mattino.', { sanitario: true }).some((r) => r.id === 'fuori_regole')).toBe(false);
  });
});

describe('rev8 · pertinenza: si guarda ai servizi del Kit', () => {
  it('la nutrizione in uno studio che la offre non chiede conferma', () => {
    expect(temaDaConfermare('La dieta giusta dopo le feste', 'Fisioterapista\nServizi: fisioterapia, consulenza nutrizionale')).toBeNull();
    expect(temaDaConfermare('La dieta giusta dopo le feste', 'Fisioterapista', ['fisioterapia', 'piani alimentari'])).toBeNull();
  });
  it('senza il servizio chiede conferma, anche con «alimentazione» fra i temi', () => {
    expect(temaDaConfermare('La dieta giusta dopo le feste', 'Fisioterapista\nServizi: fisioterapia\nTemi: postura e alimentazione')!.motivo).toBe('altra_professione');
  });
  it('«perdere cinque chili» è un tema di alimentazione', () => {
    expect(campoDiAltraProfessione('Perdere cinque chili con il nostro metodo', 'Fisioterapista', ['fisioterapia'])).toMatch(/alimentazione/);
  });
});

describe('rev8 · durata e forma (reel)', () => {
  it('la riga compare solo se chi chiama passa le voci', () => {
    expect(semaforo('testo', { sanitario: true }).some((r) => r.id === 'forma')).toBe(false);
    const righe = semaforo('testo', { sanitario: true, forma: [{ tipo: 'forma', frase: '', perche: 'Dura circa 26 secondi detti, meno dei 30 scelti.' }] });
    expect(righe.find((r) => r.id === 'forma')!.verde).toBe(false);
  });
});
