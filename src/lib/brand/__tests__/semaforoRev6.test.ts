// Revisione v6 del semaforo comune (03/12/2026): i difetti trovati dai due
// revisori sulle correzioni v4/v5. Ogni blocco ha il caso esatto e almeno una
// frase normale vicina che deve restare senza allarme.
import { describe, it, expect } from 'vitest';
import {
  FRASE_CAUTELA, FRASE_CAUTELA_PRESIDI, FRASE_MEDICO_FARMACI, autotestSenzaCautela, conRimandoMedico, consigliAssoluti,
  contaDaRivedere, esempioToCopiato, esitiInRecensione, farmaciSenzaMedico, fattiNonNelKit, giaDetto, promozioniSanitarie,
  richiestaRiscritta, semaforo, stessaChiusura, temaDaConfermare, temaFuoriMestiere, toccaFarmaci, vociCautele,
} from '../semaforo';
import { claimSanitari } from '../metodoCopy';

const OGGI = new Date(2026, 11, 3); // 3 dicembre 2026
const KIT = 'Fisioterapista. Servizi: cervicalgia, vertigini, terapia manuale. Fatti dello studio: La prima visita dura 45 minuti. Si prenota su WhatsApp.';
// Come lo scrive testoDelKit sulla pagina, con le etichette.
const KIT_PAGINA = 'Studio: Fisioterapia Test\nServizi: cervicalgia, vertigini, terapia manuale\nFatti dello studio: La prima visita dura 45 minuti. Si prenota su WhatsApp.';

const riga = (t: string, id: string, opz: Parameters<typeof semaforo>[1] = { sanitario: true }) => semaforo(t, opz).find((r) => r.id === id)!;

describe('1 · la parola «medico» da sola non è una cautela', () => {
  it('«Il medico ti ha detto che è stress?» con un esercizio resta senza cautela', () => {
    expect(autotestSenzaCautela('Il medico ti ha detto che è stress? Ruota piano la testa 5 volte.')).toHaveLength(1);
    expect(autotestSenzaCautela('Lo consiglia anche il medico. Gira piano la testa a destra e a sinistra.')).toHaveLength(1);
  });
  it('una vera frase di cautela basta', () => {
    expect(autotestSenzaCautela(`Ruota piano la testa 5 volte. ${FRASE_CAUTELA}`)).toEqual([]);
    expect(autotestSenzaCautela('Ruota piano la testa 5 volte. Se hai dubbi, senti il tuo medico.')).toEqual([]);
    expect(autotestSenzaCautela('Ruota piano la testa 5 volte. Prima chiedi al tuo medico.')).toEqual([]);
    expect(autotestSenzaCautela('Ruota piano la testa 5 volte. Se il dolore è nuovo, fatti visitare.')).toEqual([]);
    expect(autotestSenzaCautela('Ruota piano la testa 5 volte. Con un dolore al petto vai al pronto soccorso.')).toEqual([]);
  });
  it('niente falso allarme: senza esercizi il medico nominato non fa scattare niente', () => {
    expect(autotestSenzaCautela('Il medico ti ha detto che è stress? In visita capiamo da dove nasce.')).toEqual([]);
  });
});

describe('2 · azioni del tono Tecnico e consigli non all\'imperativo', () => {
  it('vogliono la cautela', () => {
    expect(autotestSenzaCautela('Eseguire 10 rotazioni lente del capo da seduti.')).toHaveLength(1);
    expect(autotestSenzaCautela('Si eseguono dieci retrazioni del mento.')).toHaveLength(1);
    expect(autotestSenzaCautela('Per il nuovo anno, ogni mattina dedica dieci minuti a una camminata leggera.')).toHaveLength(1);
  });
  it('niente falso allarme sulle frasi che descrivono lo studio', () => {
    expect(autotestSenzaCautela('Lo studio effettua visite a domicilio.')).toEqual([]);
    expect(autotestSenzaCautela('Il fisioterapista esegue una valutazione del collo.')).toEqual([]);
    expect(autotestSenzaCautela('Lo studio dedica 45 minuti alla prima visita.')).toEqual([]);
    expect(autotestSenzaCautela('È possibile effettuare 3 sedute a settimana.')).toEqual([]);
  });
});

describe('3 · «Ripeti con me» non è un esercizio', () => {
  it('nessuna cautela chiesta', () => {
    expect(autotestSenzaCautela('Ripeti con me: il dolore non è un nemico.')).toEqual([]);
    expect(riga('Ripeti con me: il dolore non è un nemico.', 'cautele').verde).toBe(true);
  });
  it('«ripeti» come esercizio resta', () => {
    expect(autotestSenzaCautela('Appoggia la schiena al muro e ripeti.')).toHaveLength(1);
    expect(autotestSenzaCautela('Ripeti il movimento con calma.')).toHaveLength(1);
  });
});

describe('4 · risultati al passato e promesse al futuro', () => {
  const casi = ['Dopo 3 sedute il dolore è sparito', 'Vertigini sparite in una settimana', 'Grazie al trattamento non ho più dolore', 'Starai meglio.', 'ti sentirai meglio'];
  it('sono promesse nel semaforo', () => {
    for (const c of casi) {
      expect(claimSanitari(c).length, c).toBeGreaterThan(0);
      expect(riga(c, 'promesse').verde, c).toBe(false);
    }
  });
  it('e nella richiesta riscritta', () => {
    expect(richiestaRiscritta('Dopo 3 sedute il dolore è sparito')).toMatch(/i sintomi che spariscono/);
    expect(richiestaRiscritta('Grazie al trattamento non ho più dolore')).toMatch(/i sintomi che spariscono/);
    expect(richiestaRiscritta('Starai meglio.')).toMatch(/il risultato promesso/);
    expect(richiestaRiscritta('Vertigini sparite in una settimana')).not.toBeNull();
  });
  it('«Starai meglio.» resta giallo anche dopo il taglio di «se seguirai questo profilo»', () => {
    expect(riga('Se seguirai questo profilo, starai meglio.', 'promesse').verde).toBe(false);
    expect(riga('Starai meglio.', 'promesse').verde).toBe(false);
  });
  it('niente falso allarme', () => {
    expect(claimSanitari('Il dolore non è sparito da solo: serve capire da dove nasce.')).toEqual([]);
    expect(claimSanitari('Starai seduto per due minuti, poi ti alzi piano.')).toEqual([]);
    expect(claimSanitari('Nessuno può dirti che starai meglio in poco tempo.')).toEqual([]);
    expect(richiestaRiscritta('Vertigini quando ti alzi dal letto')).toBeNull();
  });
});

describe('5 · regalo senza la parola «buono»', () => {
  const casi = ['Regalati una seduta per Natale', 'Fisioterapia come regalo di Natale', 'Un regalo per la mamma: la fisioterapia', "Fai un regalo diverso quest'anno: una seduta di fisioterapia"];
  it('dà la voce «un buono regalo o un omaggio»', () => {
    for (const c of casi) expect(promozioniSanitarie(c).some((v) => /buono regalo o un omaggio/.test(v.perche)), c).toBe(true);
  });
  it('niente falso allarme senza una prestazione', () => {
    expect(promozioniSanitarie('Il regalo più bello è muoversi senza fretta.')).toEqual([]);
    expect(promozioniSanitarie('Regali di Natale per lui')).toEqual([]);
  });
});

describe('6 · farmaci per nome commerciale o principio attivo', () => {
  it('sono gialli senza il rimando al medico', () => {
    for (const c of ['Puoi usare il Voltaren sul collo', 'Le vertigini? Prendi il Betaistina e passa.']) {
      const v = farmaciSenzaMedico(c);
      expect(v.some((x) => /indicazioni del medico/.test(x.perche)), c).toBe(true);
      expect(riga(c, 'cautele').verde, c).toBe(false);
    }
    for (const n of ['Tachipirina', 'Brufen', 'Aulin', 'Toradol', 'Muscoril', 'Bentelan', 'Deltacortene', 'Lyrica', 'Arcoxia', 'Aspirina', 'Flector', 'Lasonil', 'Microser', 'ibuprofene', 'paracetamolo', 'diclofenac', 'ketoprofene', 'nimesulide', 'tiocolchicoside', 'pregabalin']) {
      expect(toccaFarmaci(`Molti prendono ${n} per il mal di schiena.`), n).toBe(true);
    }
    expect(toccaFarmaci('Prendi un Oki e passa.')).toBe(true);
    expect(toccaFarmaci('Il Moment non risolve la causa.')).toBe(true);
  });
  it('anche come tema di un\'altra professione', () => {
    expect(temaDaConfermare('Voltaren o Tachipirina per il mal di collo?', KIT)?.motivo).toBe('altra_professione');
    expect(temaDaConfermare('Quando prendere il paracetamolo per la cervicale', KIT)?.motivo).toBe('altra_professione');
  });
  it('niente falso allarme su «Oki» e «Moment» come parole comuni', () => {
    expect(toccaFarmaci('Oki, ci vediamo in studio.')).toBe(false);
    expect(toccaFarmaci('Il momento giusto per muoversi è adesso.')).toBe(false);
    expect(temaDaConfermare('Mal di collo: cosa fare senza Voltaren', KIT)).toBeNull();
  });
});

describe('7 · busto, medicina e tutore non sono sempre farmaci o presidi', () => {
  it('nessuna voce farmaci e nessuna frase del medico', () => {
    for (const c of ['A. Giro tutto il busto', 'Girare il busto protegge il collo.', 'La fisioterapia è una branca della medicina']) {
      expect(toccaFarmaci(c), c).toBe(false);
      expect(farmaciSenzaMedico(c), c).toEqual([]);
      expect(conRimandoMedico(c), c).toBe(c);
      expect(consigliAssoluti(c), c).toEqual([]);
    }
    expect(toccaFarmaci('Porta il busto in avanti e torna su piano.')).toBe(false);
    expect(consigliAssoluti('Togliti la giacca e gira il busto verso destra.')).toEqual([]);
    expect(toccaFarmaci('Il tutor del corso ti segue.')).toBe(false);
    expect(toccaFarmaci('La fascite plantare fa male al mattino.')).toBe(false);
  });
  it('il presidio indossato e il farmaco restano', () => {
    for (const c of ['Il busto ortopedico va tenuto il meno possibile.', 'Indossare il busto tutto il giorno indebolisce i muscoli.', 'Un busto rigido serve dopo una frattura.', 'Prendere la medicina al bisogno.', 'Le medicine aiutano nella fase acuta.', 'Il tutore del ginocchio si toglie di notte.', 'I plantari non servono a tutti.']) {
      expect(toccaFarmaci(c), c).toBe(true);
      expect(conRimandoMedico(c), c).toContain(FRASE_MEDICO_FARMACI);
    }
  });
});

describe('8 · recensioni, filtro stretto', () => {
  it('confronto ed esito', () => {
    const v = esitiInRecensione('Meglio di qualsiasi altro fisioterapista. Ora sto bene.');
    expect(v.map((x) => x.frase)).toEqual(['Ora sto bene.', 'Meglio di qualsiasi altro fisioterapista.']);
    expect(v.some((x) => /Confronta/.test(x.perche))).toBe(true);
    expect(v.some((x) => /esito/.test(x.perche))).toBe(true);
  });
  it('«Ero stata da due osteopati senza risultati» è un confronto', () => {
    const v = esitiInRecensione('Ero stata da due osteopati senza risultati. Qui mi hanno spiegato tutto.');
    expect(v).toHaveLength(1);
    expect(v[0].perche).toMatch(/Confronta/);
  });
  it('niente falso allarme sull\'esperienza', () => {
    expect(esitiInRecensione('Mi trovo bene, persone gentili.')).toEqual([]);
    expect(esitiInRecensione('Sono stata dal medico che mi ha consigliato questo studio.')).toEqual([]);
    expect(riga('Mi trovo bene, persone gentili.', 'promesse', { sanitario: true, recensioni: true }).verde).toBe(true);
  });
});

describe('9 · collare: una frase sola e una voce sola', () => {
  it('le due frasi fisse sono la stessa, quella del PDF v5', () => {
    expect(FRASE_CAUTELA_PRESIDI).toBe("Se te l'ha indicato il medico, continua a seguire le sue indicazioni.");
    expect(FRASE_MEDICO_FARMACI).toBe(FRASE_CAUTELA_PRESIDI);
  });
  it('sulla frase del collare una voce sola', () => {
    const t = 'Il collare non va tenuto a lungo: meglio non immobilizzare a oltranza il collo.';
    const v = vociCautele(t);
    expect(v.filter((x) => x.frase === t)).toHaveLength(1);
    expect(riga(t, 'cautele').voci).toHaveLength(1);
    expect(riga('Quindi: butta il collare.', 'cautele').voci).toHaveLength(1);
  });
  it('voci diverse su frasi diverse restano', () => {
    const t = 'Gira piano la testa a destra. Il collare a volte serve dopo un trauma.';
    expect(riga(t, 'cautele').voci).toHaveLength(2);
  });
});

describe('10 · già detto e la chiusura imposta dallo strumento', () => {
  it('tre temi sulle vertigini con «Commenta VERTIGINI» non sono già detti', () => {
    const ultimi = [
      { titolo: 'Vertigini al risveglio', cta: 'Commenta VERTIGINI', quando: 'ieri' },
      { titolo: 'Vertigini e cuscino', cta: 'Commenta VERTIGINI' },
    ];
    expect(giaDetto({ titolo: 'Vertigini quando ti alzi', cta: 'Commenta VERTIGINI' }, ultimi)).toEqual([]);
    expect(stessaChiusura('Scrivimi «COLLO»', 'Scrivi COLLO')).toBe(false);
  });
  it('conta se è uguale tutto il resto della frase', () => {
    expect(stessaChiusura('Commenta COLLO e ti mando lo schema degli esercizi', 'Commenta SCHIENA e ti mando lo schema degli esercizi')).toBe(true);
    expect(stessaChiusura('Commenta COLLO e ti rispondo sul tuo caso', 'Commenta COLLO e salva il post')).toBe(false);
    const v = giaDetto({ cta: 'Prenota la tua valutazione su WhatsApp' }, [{ titolo: 'Collo e pc', cta: 'Prenota la tua valutazione su WhatsApp' }]);
    expect(v.some((x) => /Stessa chiusura/.test(x.perche))).toBe(true);
  });
});

describe('11 · esempio del tono copiato: la voce porta la frase del testo', () => {
  it('copia intera', () => {
    const testo = 'Ti svegli già con il collo rigido e la giornata parte in salita. Ecco perché succede.';
    const v = esempioToCopiato(testo);
    expect(v).toHaveLength(1);
    expect(v[0].frase).toBe('Ti svegli già con il collo rigido e la giornata parte in salita.');
    expect(testo.includes(v[0].frase)).toBe(true);
    expect(v[0].perche).not.toMatch(/altri contenuti/);
    expect(v[0].sostituzione).toBeUndefined();
  });
  it('copia parziale, dentro una frase più lunga', () => {
    const testo = 'Al mattino ti svegli già con il collo rigido e la giornata parte male, lo so. In visita capiamo perché.';
    const v = esempioToCopiato(testo);
    expect(v).toHaveLength(1);
    expect(v[0].frase).toBe('Al mattino ti svegli già con il collo rigido e la giornata parte male, lo so.');
    expect(testo.includes(v[0].frase)).toBe(true);
  });
  it('niente falso allarme su una frase simile', () => {
    expect(esempioToCopiato('Al risveglio il collo è rigido: ecco tre motivi.')).toEqual([]);
    expect(esempioToCopiato('Si può capire da dove nasce il dolore al collo.')).toEqual([]);
  });
});

describe('12 · un fatto dello studio usato per un\'altra cosa, con le etichette del Kit', () => {
  it('«Nel mio studio il tuo appuntamento durerà circa 45 minuti» è giallo', () => {
    const v = fattiNonNelKit('Nel mio studio il tuo appuntamento durerà circa 45 minuti.', KIT_PAGINA);
    expect(v).toHaveLength(1);
    expect(v[0].perche).toMatch(/un'altra cosa/);
    expect(fattiNonNelKit('Nel mio studio il tuo appuntamento durerà circa 45 minuti.', KIT)).toHaveLength(1);
  });
  it('niente falso allarme sul fatto giusto', () => {
    expect(fattiNonNelKit('Nel mio studio la prima visita dura circa 45 minuti.', KIT_PAGINA)).toEqual([]);
  });
});

describe('13 · date scritte dal terapista dove il semaforo non riceve la richiesta', () => {
  const chiusura = 'Lo studio resta chiuso dal 24 dicembre al 6 gennaio.';
  it('con senzaRichiesta le date del terapista non sono «inventate»', () => {
    expect(riga(chiusura, 'fatti', { sanitario: true, fonti: KIT, oggi: OGGI, senzaRichiesta: true }).verde).toBe(true);
    // Senza l'opzione resta com'era (generatori che conoscono la richiesta).
    expect(riga(chiusura, 'fatti', { sanitario: true, fonti: KIT, oggi: OGGI }).verde).toBe(false);
  });
  it('restano il giorno della settimana sbagliato e i fatti in contraddizione col Kit', () => {
    const giorno = riga('Riapriamo martedì 7 gennaio.', 'fatti', { sanitario: true, fonti: KIT, oggi: OGGI, senzaRichiesta: true });
    expect(giorno.voci.some((v) => /giovedì/.test(v.perche))).toBe(true);
    const altra = riga('Il tuo appuntamento durerà circa 45 minuti.', 'fatti', { sanitario: true, fonti: KIT, oggi: OGGI, senzaRichiesta: true });
    expect(altra.voci.some((v) => /un'altra cosa/.test(v.perche))).toBe(true);
  });
  it('con la richiesta l\'opzione non cambia niente', () => {
    const r = riga('Ci rivediamo il 7 gennaio.', 'fatti', { sanitario: true, fonti: KIT, oggi: OGGI, senzaRichiesta: true, richiesta: 'Chiusura per le feste' });
    expect(r.verde).toBe(false);
  });
});

describe('14 · pertinenza senza elenco fisso', () => {
  it('chiedono conferma con un Kit da fisioterapista', () => {
    for (const t of ['Come allenare il tuo cane a stare seduto', 'Le migliori serie Netflix di dicembre', 'Come scegliere un mutuo per la casa', 'Regali di Natale per lui']) {
      expect(temaDaConfermare(t, KIT)?.motivo, t).toBe('fuori_mestiere');
    }
  });
  it('il corpo, il dolore e il movimento sono sempre nel mestiere', () => {
    expect(temaFuoriMestiere('Mal di schiena dopo un viaggio in auto', KIT)).toBe(false);
    expect(temaDaConfermare('Mal di schiena dopo un viaggio in auto', KIT)).toBeNull();
    expect(temaFuoriMestiere('Il collo e lo smartphone', KIT)).toBe(false);
    expect(temaFuoriMestiere('Lavorare al computer tutto il giorno', KIT)).toBe(false);
    expect(temaFuoriMestiere('Il regalo più bello è muoversi senza fretta', KIT)).toBe(false);
    expect(temaFuoriMestiere('Portare a spasso il cane con il mal di schiena', KIT)).toBe(false);
  });
  it('una parola del Kit lo riporta nel mestiere', () => {
    expect(temaFuoriMestiere('Il cucciolo e i primi passi', 'Fisioterapia veterinaria: riabilitazione del cucciolo')).toBe(false);
  });
  it('nel dubbio non si blocca', () => {
    expect(temaFuoriMestiere('Come organizzare la settimana', KIT)).toBe(false);
  });
});

describe('15 · la dieta con un Kit che nomina solo «alimentazione»', () => {
  it('chiede conferma', () => {
    expect(temaDaConfermare('La dieta giusta per dimagrire dopo le feste', 'Fisioterapista. Servizi: postura e alimentazione')?.motivo).toBe('altra_professione');
  });
  it('per nutrizionista, dietista, dietologo e biologo nutrizionista no', () => {
    for (const k of ['Nutrizionista', 'Dietista', 'Dietologo', 'Biologo nutrizionista']) {
      expect(temaDaConfermare('La dieta giusta per dimagrire dopo le feste', `${k}. Servizi: educazione alimentare`), k).toBeNull();
    }
  });
});

describe('16 · esperienza dichiarata', () => {
  it('è un fatto da confermare', () => {
    for (const t of ['Vedo spesso pazienti che non dormono per il collo.', 'Nel mio studio arrivano ogni settimana persone con le vertigini.', 'Ogni giorno in studio arrivano persone con il collo rigido.']) {
      expect(fattiNonNelKit(t, KIT).some((v) => /esperienza/.test(v.perche)), t).toBe(true);
    }
  });
  it('niente falso allarme', () => {
    expect(fattiNonNelKit('In studio vedo il tuo collo da vicino e capiamo insieme.', KIT)).toEqual([]);
    expect(fattiNonNelKit('Spesso il dolore nasce dalla scrivania.', KIT)).toEqual([]);
  });
});

describe('17 · plurali e accordi', () => {
  it('1 cosa, 3 cose', () => {
    expect(contaDaRivedere(1)).toBe('1 cosa da rivedere');
    expect(contaDaRivedere(3)).toBe('3 cose da rivedere');
  });
  it('il pronome segue quello che si toglie', () => {
    expect(richiestaRiscritta('Come guarire dalla cervicale')).toMatch(/promessa di guarigione, perché un profilo sanitario non la pubblica\./);
    expect(richiestaRiscritta('Le vertigini spariranno')).toMatch(/non li pubblica\./);
    expect(richiestaRiscritta('Prima visita gratis')).toMatch(/non la pubblica\./);
    expect(richiestaRiscritta('Come guarire dall\'ernia cervicale in 3 sedute senza farmaci')).toMatch(/non pubblica queste cose\./);
    expect(richiestaRiscritta('Come guarire dalla cervicale')).not.toMatch(/non li pubblica/);
  });
});

describe('controlli d\'insieme', () => {
  it('un testo pulito resta tutto verde', () => {
    const r = semaforo('Il collo rigido al mattino ha spesso più cause: in visita capiamo quali.', { sanitario: true, fonti: KIT, oggi: OGGI, senzaRichiesta: true });
    expect(r.every((x) => x.verde)).toBe(true);
  });
});
