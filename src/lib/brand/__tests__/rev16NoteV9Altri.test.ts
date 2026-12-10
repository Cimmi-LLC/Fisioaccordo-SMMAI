// Revisione 16: le note v9 del reparto social, i punti «prima possibile» e le
// rifiniture. Solo dati inventati («Centro Medico Prova», «Studio Prova», Modena).
import { describe, expect, it } from 'vitest';
import {
  FRASE_MEDICO_CON_SOGGETTO, frasiDoppie, giaDetto, haRimandoMedico, refusiDelTesto, rimandoConSoggetto, senzaRefusi,
} from '../semaforo';
import { claimSanitari } from '../metodoCopy';
import { contraddizioniNelLotto, etichettaDellAzione, temaDiVisitaOEsame } from '../copioneReel';
import { competitorFuoriNicchia, hashtagConCittaDelKit } from '../analisiCompetitor';
import { avvisoHashtagFuoriTema, captionConFraseMedico, hashtagDellaZonaGiusta } from '../postCaroselli';
import { civiciInCifre, numeroInLettere } from '../parlato';
import { TAG_PICCOLA, TAG_VISTA, assegnaFoto, ePiccola, scegliFoto, tagConMisura, tagDaEtichette } from '../fotoBrand';
import { assegnaFotoStorie } from '../fotoStorie';
import { logoDalSito, logoDaProporre, logoSicuro, nomeDaLogo, parolaLogo } from '../logoDaSito';
import { personaDalTesto } from '../datiDelSito';
import { getProfession } from '../profession';
import { storieConTitoloUsato } from '../../storiePrompt';
import { righeStoria } from '../../storieSemaforo';
import { propostaCentro, temiDaiServizi } from '../../piuProfessioni';
import { esempioConvinzione, segnapostoCampi, segnapostoDellaProfessione } from '../../segnapostoCampi';
import { avvisoFotoPiccola } from '../../fotoMisura';

describe('1. Refusi e frasi doppie', () => {
  it('le elisioni mancate e «visita dermatologa» si correggono da sole', () => {
    expect(senzaRefusi('Il giorno del eco arriva dieci minuti prima.')).toBe('Il giorno dell\'eco arriva dieci minuti prima.');
    expect(senzaRefusi('Prenota la visita dermatologa.')).toBe('Prenota la visita dermatologica.');
    // Quello che è già giusto resta com'è.
    for (const giusta of ['Il giorno dell\'eco.', 'La dermatologa ti visita il martedì.', 'Del iodio non serve parlare.', 'Al cuore fa bene camminare.']) {
      expect(senzaRefusi(giusta), giusta).toBe(giusta);
    }
  });

  it('la frase detta due volte e la parola doppia escono come voci di forma', () => {
    const doppia = 'Porta gli esami che hai già fatto. Arriva dieci minuti prima. Porta gli esami che hai già fatto.';
    expect(frasiDoppie(doppia)).toHaveLength(1);
    expect(refusiDelTesto(doppia).some((v) => v.tipo === 'forma')).toBe(true);
    expect(refusiDelTesto('Il il controllo dura poco.').map((v) => v.frase)).toContain('Il il');
    expect(refusiDelTesto('Arriva dieci minuti prima e porta gli esami.')).toEqual([]);
  });

  it('il rimando al medico ha un soggetto, e non si ripete', () => {
    expect(rimandoConSoggetto('Se te li ha indicati, continua a seguire le sue indicazioni.')).toBe('Se te li ha indicati il medico, continua a seguire le sue indicazioni.');
    expect(haRimandoMedico('Se te li ha indicati il medico, continua a seguire le sue indicazioni.')).toBe(true);
    expect(haRimandoMedico('Cammina mezz\'ora al giorno.')).toBe(false);
    // La didascalia che dice già di seguire il medico non prende la frase un'altra volta.
    const gia = 'Le statine le decide il medico. Continua a seguire le sue indicazioni.';
    expect(captionConFraseMedico(gia, gia)).toBe(gia);
    // Senza il farmaco nominato nella didascalia, la frase aggiunta ha il soggetto.
    const senza = 'Il colesterolo si controlla con un prelievo.';
    expect(captionConFraseMedico(senza, 'Le statine abbassano il colesterolo. ' + senza)).toContain(FRASE_MEDICO_CON_SOGGETTO);
  });
});

describe('2. «Senza fastidio»: una promessa anche accanto a un esame', () => {
  const promesso = (t: string): boolean => claimSanitari(t).some((c) => c.cosa === 'nessun dolore promesso');
  it('le frasi della nota sono segnate', () => {
    for (const f of ['L\'esame si fa senza alcun fastidio per te.', 'Un\'ecografia senza fastidi.', 'La visita si fa senza nessun dolore.', 'Non sentirai dolore.']) expect(promesso(f), f).toBe(true);
  });
  it('le frasi oneste no', () => {
    for (const f of ['C\'è rigidità anche senza dolore.', 'Se muovi il collo senza dolore, puoi continuare.', 'Senza dolore non vuol dire senza problema.']) expect(promesso(f), f).toBe(false);
  });
});

describe('4. Reel su visite ed esami: «Cosa portare» e «Cosa aspettarti»', () => {
  it('il tema di una visita o di un esame si riconosce', () => {
    for (const t of ['Come si svolge l\'ecografia', 'Cosa portare alla visita cardiologica', 'Il controllo dei nei dal dermatologo', 'Prima visita endocrinologica']) expect(temaDiVisitaOEsame(t), t).toBe(true);
    for (const t of ['Tre esercizi per la cervicale', 'Esami di maturità e mal di testa', 'Mal di schiena da scrivania']) expect(temaDiVisitaOEsame(t), t).toBe(false);
  });
  it('la casella dell\'azione prende il nome giusto', () => {
    expect(etichettaDellAzione('Cosa portare alla visita cardiologica')).toBe('Cosa portare');
    expect(etichettaDellAzione('Come si svolge l\'ecografia')).toBe('Cosa aspettarti');
  });
});

describe('5. Competitor: «parla d\'altro» sul significato, città degli hashtag dal Kit', () => {
  const kit = { nome_business: 'Studio Prova', descrizione: 'Studio di fisioterapia e osteopatia a Modena', servizi: ['Fisioterapia', 'Osteopatia', 'Massoterapia'], temi_chiave: ['Cervicale', 'Mal di schiena'] };
  it('un competitor che parla di postura e riabilitazione non «parla d\'altro» per uno studio di fisioterapia', () => {
    const letti = { handle: 'fisioprova', nome: 'Fisio Prova', bio: 'Fisioterapista', didascalie: ['Tre errori quando lavori al computer', 'Come recuperare dopo una distorsione'], temi: ['Postura in ufficio', 'Recupero dopo un infortunio', 'Mobilità articolare'] };
    expect(competitorFuoriNicchia(letti, kit, 'fisioterapista')).toBeNull();
  });
  it('un profilo di viaggi e arredamento sì', () => {
    const letti = { handle: 'viaggiprova', nome: 'Viaggi Prova', bio: 'Travel e lifestyle', didascalie: ['Weekend a Lisbona', 'Outfit per l\'autunno'], temi: ['Viaggi', 'Abbigliamento', 'Arredamento'] };
    expect(competitorFuoriNicchia(letti, kit, 'fisioterapista')).toContain('parla d\'altro');
  });
  it('gli hashtag suggeriti portano la città del Kit, non quella del competitor', () => {
    expect(hashtagConCittaDelKit(['#fisioterapiaroma', '#osteopatiamilano', '#maldischiena', '#studiofisioterapicoroma', '#aroma'], 'Modena'))
      .toEqual(['#fisioterapiamodena', '#osteopatiamodena', '#maldischiena', '#studiofisioterapicomodena', '#aroma']);
    // Senza città nel Kit l'hashtag con la città di un altro si toglie.
    expect(hashtagConCittaDelKit(['#fisioterapiaroma', '#maldischiena'], '')).toEqual(['#maldischiena']);
  });
});

describe('7. Tesi in contrasto nello stesso lotto', () => {
  it('«il motivo non è una cattiva posizione» contro uno script che mette la posizione fra le cause', () => {
    const a = 'Il collo rigido al mattino nasce spesso da una cattiva posizione tenuta per ore: la posizione in cui dormi conta.';
    const b = 'Ti svegli col collo rigido? Il motivo non è una cattiva posizione. Conta quanto ti sei mosso il giorno prima.';
    const esito = contraddizioniNelLotto([a, b]);
    expect(esito.length).toBeGreaterThan(0);
    expect(esito[0].perche.join(' ')).toContain('posizione');
    expect(contraddizioniNelLotto([a, 'Il collo rigido al mattino: tre movimenti lenti prima di alzarti.'])).toEqual([]);
  });
});

describe('8. Lotti di storie: i titoli già usati non tornano', () => {
  const usati = ['Cosa portare alla prima visita', 'Il controllo dei nei una volta l\'anno', 'Quando misurare la pressione'];
  it('si trovano le storie col titolo già uscito, uguale o quasi', () => {
    const storie = [
      { headline: 'Cosa portare alla prima visita', cardType: 'normal' },
      { headline: 'Il controllo dei nei, una volta l\'anno!', cardType: 'normal' },
      { headline: 'Come si legge un referto', cardType: 'normal' },
      { headline: 'Quando misurare la pressione', cardType: 'quiz_domanda' },
    ];
    // I quiz hanno due card e non si riscrivono qui: li segna il semaforo.
    expect(storieConTitoloUsato(storie, usati)).toEqual([0, 1]);
    expect(storieConTitoloUsato(storie, [])).toEqual([]);
  });
});

describe('9. Foto piccole: fuori dai contenuti finché non sono sostituite', () => {
  const grande = { url: 'https://foto.example/sala.jpg', tags: ['sala', 'visita', TAG_VISTA], caption: 'La sala visite' };
  const piccola = { url: 'https://foto.example/piccola.jpg', tags: ['sala', 'visita', TAG_VISTA, TAG_PICCOLA], caption: 'La sala visite' };
  it('una foto segnata piccola non viene scelta, nemmeno con «usa sempre le mie foto»', () => {
    expect(scegliFoto([piccola], ['visita'], new Set(), true)).toBeNull();
    expect(scegliFoto([piccola, grande], ['visita'], new Set(), true)).toBe(grande.url);
    expect(assegnaFoto([piccola, grande], [['visita'], ['sala']], true)).not.toContain(piccola.url);
    expect(assegnaFotoStorie([piccola], ['La visita in sala'], true)).toEqual([null]);
  });
  it('il segno si mette e si toglie, e resta quando la foto viene guardata', () => {
    expect(ePiccola(tagConMisura(['sala'], true))).toBe(true);
    expect(tagConMisura(['sala', TAG_PICCOLA], false)).toEqual(['sala']);
    const dopo = tagDaEtichette({ descrizione: 'Sala visite', parole: ['sala'], testoSopra: false, volto: false, fuoco: null } as never, ['mia', TAG_PICCOLA]);
    expect(dopo).toContain(TAG_PICCOLA);
    expect(dopo).toContain('mia');
  });
  it('l\'avviso in Galleria lo dice', () => {
    expect(avvisoFotoPiccola(600, 600)).toContain('non la uso nei contenuti finché non la sostituisci');
    expect(avvisoFotoPiccola(2000, 1500)).toBeNull();
  });
});

describe('10. Rifiniture', () => {
  it('logo: «logo» è una parola, non un pezzo di «cardiologo» o «logopedista»', () => {
    for (const si of ['custom-logo-link', 'siteLogo', 'Logo Centro Medico Prova', 'navbar__logo--dark', 'logoHeader']) expect(parolaLogo(si), si).toBe(true);
    for (const no of ['Il nostro cardiologo in reception', 'logopedista', 'catalogo', 'partner-logos', 'dermatologo']) expect(parolaLogo(no), no).toBe(false);
    expect(nomeDaLogo('https://centro-prova.example/img/logo-centro.png?v=2')).toBe(true);
    expect(nomeDaLogo('https://centro-prova.example/img/reception.jpg')).toBe(false);
  });

  it('logo: si propone solo un file che è un logo; altrimenti niente, e nel Kit resta «Carica»', () => {
    const base = 'https://centro-prova.example/';
    expect(logoDalSito('<img class="hero" alt="La reception con il nostro cardiologo" src="/img/reception.jpg"><img alt="Logo Centro Medico Prova" src="/img/logo-centro.png">', base)).toBe('https://centro-prova.example/img/logo-centro.png');
    expect(logoDalSito('<img alt="Il dermatologo in studio" src="/img/reception.jpg"><img alt="Dott.ssa Bianchi, psicologo" src="/img/staff.jpg">', base)).toBe('');
    // Una foto con la classe del logo non si propone: il nome del file non lo dice.
    expect(logoDalSito('<img class="site-logo" src="/uploads/reception.jpg">', base)).toBe('');
    expect(logoSicuro('https://centro-prova.example/img/reception.jpg', 'modello')).toBe(false);
    // Il link dato dall'analisi, se non è un logo, non passa.
    expect(logoDaProporre('https://centro-prova.example/img/reception.jpg', { logoUrl: '' })).toBe('');
    expect(logoDaProporre('https://centro-prova.example/img/reception.jpg', { logoUrl: 'https://centro-prova.example/img/logo.png', logoDataUrl: 'data:image/png;base64,AAA' })).toBe('data:image/png;base64,AAA');
  });

  it('«Mito o Verità?»: il titolo è il mito che la storia smentisce, si controlla la risposta', () => {
    const cliente = { name: 'Studio Prova', professione: 'fisioterapista', servizi: ['Fisioterapia'], settore: 'fisioterapia' } as never;
    const ctx = { cliente, tema: 'Cervicale e cuscino', ultimi: [] } as never;
    const gialle = (s: object): string[] => righeStoria(s as never, ctx).filter((r) => !r.verde).map((r) => r.id);
    const titolo = 'Il cuscino risolve la cervicale';
    expect(gialle({ type: 'mito_verita', cardType: 'normal', headline: titolo, text: 'Mito. Il cuscino può aiutare a stare più comodi, ma da solo non basta: conta come muovi il collo durante il giorno.' })).not.toContain('promesse');
    // La promessa nella risposta resta segnata, e così lo stesso titolo in un'altra tipologia.
    expect(gialle({ type: 'mito_verita', cardType: 'normal', headline: titolo, text: 'Verità. Con il cuscino giusto il dolore sparisce in una settimana.' })).toContain('promesse');
    expect(gialle({ type: 'curiosita', cardType: 'normal', headline: titolo, text: 'Il cuscino può aiutare a stare più comodi.' })).toContain('promesse');
  });

  it('segnaposto dei campi: seguono la professione del Kit, per il fisioterapista restano quelli di sempre', () => {
    const centro = segnapostoDellaProfessione('poliambulatorio');
    for (const s of [centro.reel, centro.post, centro.storie]) {
      expect(s.startsWith('es. ')).toBe(true);
      expect(s).not.toMatch(/mal di schiena|cervicale|vertigini|esercizi/i);
    }
    expect(esempioConvinzione('poliambulatorio')).toBe('se non ho sintomi i controlli non servono');
    const fisio = segnapostoDellaProfessione('fisioterapista');
    expect(fisio.reel).toBe('es. 3 esercizi per il mal di schiena, come prevenire la cervicale...');
    expect(fisio.storie).toBe('es. vertigini quando ti alzi dal letto');
    expect(esempioConvinzione('fisioterapista')).toBe('il mal di schiena si cura col riposo');
    // Professione non indicata: quelli di sempre.
    expect(segnapostoCampi({ id: 'nutrizionista', source: 'default', profile: getProfession('nutrizionista') }).reel).toBe(fisio.reel);
    expect(segnapostoCampi(null).post).toBe(fisio.post);
  });

  it('il civico nella didascalia torna in cifre, solo se il Kit ha quella via con quel numero', () => {
    const kit = 'Centro Medico Prova\nIndirizzo: Via Roma 20, Modena\nVia Venti Settembre 3';
    expect(numeroInLettere(20)).toBe('venti');
    expect(numeroInLettere(128)).toBe('centoventotto');
    expect(civiciInCifre('Ci trovi in Via Roma venti, a Modena.', kit)).toBe('Ci trovi in Via Roma 20, a Modena.');
    expect(civiciInCifre('Ci trovi in via Roma, al numero venti.', kit)).toBe('Ci trovi in via Roma 20.');
    expect(civiciInCifre('Via Venti Settembre tre, oppure Via Roma ventuno.', kit)).toBe('Via Venti Settembre 3, oppure Via Roma ventuno.');
    expect(civiciInCifre('Venti minuti di visita in Via Roma 20.', kit)).toBe('Venti minuti di visita in Via Roma 20.');
    expect(civiciInCifre('Via Roma venti', '')).toBe('Via Roma venti');
  });

  it('persona letta dal sito: si propone «noi» per un centro e «io» per chi parla di sé, niente se gli indizi si contraddicono', () => {
    expect(personaDalTesto('Centro Medico Prova è un poliambulatorio polispecialistico a Modena. Visite di cardiologia e dermatologia.').persona).toBe('noi');
    expect(personaDalTesto('Mi occupo di fisioterapia a Modena. Ricevo su appuntamento.').persona).toBe('io');
    expect(personaDalTesto('Fisioterapia e osteopatia a Modena. Orari: lun-ven 9-19.').persona).toBeNull();
    expect(personaDalTesto('Mi occupo di fisioterapia. Contattaci per un appuntamento.').persona).toBeNull();
  });

  it('«Già detto» fra copioni, reel e storie: il titolo identico si segnala; una storia che riprende un post no', () => {
    const titolo = 'Osserva spesso la tua pelle allo specchio';
    const storia = [{ titolo, formato: 'storie' as const, quando: 'storie di oggi' }];
    const v = giaDetto({ titolo, formato: 'copione' }, storia);
    expect(v).toHaveLength(1);
    expect(v[0].perche).toContain('Identico al titolo di una storia');
    expect(giaDetto({ titolo, formato: 'reel' }, storia)).toHaveLength(1);
    expect(giaDetto({ titolo, formato: 'storie' }, [{ titolo, formato: 'post' as const, quando: '1/12' }])).toEqual([]);
    expect(giaDetto({ titolo: 'Come si legge un referto', formato: 'copione' }, storia)).toEqual([]);
  });
});

describe('Altri punti', () => {
  it('professione «Automatica»: con specialità mediche nei servizi si propone il Poliambulatorio', () => {
    expect(propostaCentro([{ nome_business: 'Studio Prova', servizi: ['Fisioterapia', 'Tecarterapia', 'Cardiologia', 'Dermatologia', 'Ecografia'] }])?.specialita).toEqual(['Cardiologia', 'Dermatologia', 'Ecografia']);
    expect(propostaCentro([{ nome_business: 'Studio Prova', servizi: ['Fisioterapia', 'Osteopatia'] }])).toBeNull();
  });

  it('centro: i servizi che nessun tema chiave nomina si propongono come temi', () => {
    expect(temiDaiServizi(['Cardiologia', 'Dermatologia', 'Ecografia', 'Fisioterapia', 'Nutrizione'], ['Mal di schiena', 'Alimentazione e nutrizione', 'Visita cardiologica']))
      .toEqual(['Dermatologia', 'Ecografia', 'Fisioterapia']);
    expect(temiDaiServizi(['Cardiologia'], ['Cardiologia'])).toEqual([]);
  });

  it('post: via l\'hashtag di una zona del corpo di cui il post non parla', () => {
    const post = 'Mal di schiena da scrivania: tre cose da cambiare nella tua giornata. La zona lombare si irrigidisce dopo ore seduti.';
    const esito = hashtagDellaZonaGiusta(['#maldischiena', '#dolorecervicale', '#fisioterapia', '#lombalgia', '#modena'], post);
    expect(esito.tenuti).toEqual(['#maldischiena', '#fisioterapia', '#lombalgia', '#modena']);
    expect(esito.tolti).toEqual(['#dolorecervicale']);
    expect(avvisoHashtagFuoriTema(esito.tolti)).toBe('Hashtag tolto: #dolorecervicale (nomina una zona del corpo di cui il post non parla).');
    // Un post che non nomina zone del corpo non perde niente.
    expect(hashtagDellaZonaGiusta(['#dolorecervicale', '#prevenzione'], 'Il controllo dei nei una volta l\'anno.').tolti).toEqual([]);
  });
});
