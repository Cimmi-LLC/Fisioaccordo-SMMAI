// Revisione 16: le note v9 del reparto social sul Social Manager AI.
// Solo dati inventati («Centro Medico Prova», «Studio Prova», Modena).
import { describe, expect, it } from 'vitest';
import {
  avvisiSemaforo, esitiInRecensione, gialliDaCorreggere, paroleDaMedico, quantiGialli, recensioneSenzaEsiti, restoConEsito, semaforo, tagliaEsito,
  temaDaConfermare, temaDaMedico, testateDelSemaforo, tuttoVerde,
} from '../semaforo';
import { hashtagDiNicchia, kitHashtagDelCentro } from '../copioneReel';
import { HASHTAG_PROFESSIONE, PROFESSION_IDS, chiPubblica, resolveProfession } from '../profession';
import { chiDelBrand, semaforoDelBrand } from '../../semaforoBrand';
import { kitPerPertinenza } from '../../carouselText';
import { righeRecensione, taglioRecensione, unisciRighe } from '../../storieSemaforo';

const SERVIZI = ['Cardiologia', 'Dermatologia', 'Endocrinologia', 'Ecografia', 'Agopuntura', 'Fisioterapia', 'Osteopatia', 'Massoterapia', 'Nutrizione'];
const centro = {
  nome_business: 'Centro Medico Prova', professione: 'poliambulatorio', citta: 'Modena', persona_scrittura: 'noi',
  servizi: SERVIZI, categorie: ['Fisioterapia', 'Nutrizione'], temi_chiave: ['Mal di schiena', 'Alimentazione'],
  descrizione: 'Poliambulatorio con più specialisti',
} as never;
const fisio = { ...(centro as object), nome_business: 'Studio Prova', professione: 'fisioterapista', servizi: ['Fisioterapia', 'Osteopatia', 'Massoterapia'], descrizione: 'Studio di fisioterapia' } as never;
const medico = { ...(centro as object), nome_business: 'Studio Prova', professione: 'medico', servizi: ['Cardiologia'], descrizione: 'Studio medico di cardiologia' } as never;
const clienteStorie = { name: 'Centro Medico Prova' } as never;

describe('T1. Recensioni: «Taglia l\'esito» ripassa dal controllo', () => {
  it('le due proposte della nota non escono più: la sospensione di un farmaco e «il problema era risolto» sono esiti', () => {
    for (const frase of ['Dopo una sola visita il problema era risolto.', 'Ho smesso di prendere le gocce per dormire.', 'Ho sospeso il cortisone.', 'Ho ridotto gli antidolorifici.', 'Ora dormo senza gocce.', 'Mi è passata l\'insonnia.']) {
      expect(esitiInRecensione(frase).length, frase).toBeGreaterThan(0);
      expect(recensioneSenzaEsiti(frase), frase).toBe('');
    }
  });

  it('quello che resta dopo il taglio non ha un esito, un farmaco o un confronto', () => {
    const una = 'La dermatologa mi ha tolto un neo sospetto e mi ha salvato la vita. Dopo una sola visita il problema era risolto.';
    const due = 'Con l\'agopuntura mi è passata l\'insonnia in tre sedute, ho smesso di prendere le gocce per dormire.';
    const tre = 'Il cardiologo ha capito in dieci minuti quello che in ospedale non avevano visto in due anni. Molto meglio del pubblico.';
    for (const r of [una, due, tre]) {
      const t = taglioRecensione(r, clienteStorie);
      expect(t.frasi.length, r).toBeGreaterThan(0);
      expect(t.proposta, r).toBe('');
      // Non resta niente da tenere: il tasto è «Togli questa recensione».
      expect(t.togli, r).toBe(true);
    }
  });

  it('quando resta una parte pulita, la proposta è quella e ripassata dal controllo è verde', () => {
    const r = 'Mi ha guarito in due sedute. Personale gentile e studio molto pulito.';
    const t = taglioRecensione(r, clienteStorie);
    expect(t.proposta).toBe('Personale gentile e studio molto pulito.');
    expect(t.togli).toBe(false);
    expect(tuttoVerde(righeRecensione(t.proposta, clienteStorie))).toBe(true);
    const s = taglioRecensione('Molto gentili alla reception. Ho ridotto il cortisone e il dolore è sparito, ma il parcheggio è scomodo.', clienteStorie);
    expect(s.proposta).toBe('Molto gentili alla reception. Il parcheggio è scomodo.');
  });

  it('il resto di una frase tagliata si guarda con più severità: un tempo, un farmaco, «meglio», l\'ospedale', () => {
    expect(restoConEsito('dopo due mesi cammino di nuovo senza bastone')).toBe(true);
    expect(restoConEsito('sto molto meglio di prima')).toBe(true);
    expect(restoConEsito('non zoppico più quando esco')).toBe(true);
    expect(restoConEsito('in ospedale non mi avevano spiegato niente')).toBe(true);
    expect(restoConEsito('ho buttato le pillole nel cassetto')).toBe(true);
    expect(restoConEsito('personale gentile e studio molto pulito')).toBe(false);
    expect(restoConEsito('mi hanno spiegato tutto con calma prima della ecografia')).toBe(false);
    // La frase con l'esito non lascia un pezzo sospetto.
    expect(tagliaEsito('Mi ha guarito, dopo due mesi cammino senza bastone')).toBe('');
  });

  it('una recensione gialla solo per il giudizio del modello non ha un taglio da proporre: si toglie', () => {
    const r = 'Adesso salgo le scale di casa con la spesa in mano.';
    expect(esitiInRecensione(r)).toEqual([]);
    expect(taglioRecensione(r, clienteStorie, { esitoLetto: true })).toEqual({ frasi: [], proposta: '', togli: true });
    expect(taglioRecensione(r, clienteStorie)).toEqual({ frasi: [], proposta: '', togli: false });
  });

  it('le recensioni pulite restano com\'erano', () => {
    for (const r of [
      'Centro pulito, segreteria gentile e puntuale. Mi hanno spiegato tutto con calma prima della ecografia.',
      'Mi ha spiegato tutto senza fretta e senza terapie inutili. Tornerò di sicuro.',
      'Alla prima visita mi hanno spiegato tutto con calma. Segreteria sempre disponibile al telefono.',
      'Mi trovo bene da anni, vado da loro per la terapia manuale e i massaggi.',
      'Ho smesso di fumare grazie ai loro consigli e mi hanno seguita con pazienza.',
    ]) {
      expect(esitiInRecensione(r), r).toEqual([]);
      expect(taglioRecensione(r, clienteStorie), r).toEqual({ frasi: [], proposta: '', togli: false });
    }
  });
});

describe('T2. «Tema da medico: fallo leggere al medico… prima di pubblicarlo»', () => {
  const TEMI_MEDICI = [
    'Pressione alta e farmaci: quando serve la visita', 'Riconoscere un melanoma da soli', 'Integratori al posto della terapia per la tiroide',
    'Agopuntura per ansia e insonnia', 'Check-up cardiologico: come funziona', 'Colesterolo alto: quando servono le statine',
    'Come funziona un\'ecografia', 'Controllo dei nei dal dermatologo',
  ];
  const TEMI_COPERTI = [
    'Mal di schiena che torna dopo i massaggi', 'Artrosi al ginocchio: gli esercizi', 'Mal di testa che parte dal collo',
    'Riabilitazione dopo l\'intervento al crociato', 'Cervicale e cuscino', 'La colazione giusta prima di allenarsi',
  ];
  const testo = 'Un testo qualunque sul tema, con una frase normale.';

  it('nel centro ogni tema di una specialità medica ha la riga gialla e la riga in testa', () => {
    for (const t of TEMI_MEDICI) {
      const righe = semaforoDelBrand(testo, centro, { richiesta: t });
      const riga = righe.find((r) => r.id === 'tema_medico');
      expect(riga, t).toBeTruthy();
      expect(riga?.verde).toBe(false);
      expect(riga?.nome).toBe('Tema da medico');
      expect(riga?.voci[0].proposta).toBe('Fallo leggere al medico del centro prima di pubblicarlo.');
      expect(testateDelSemaforo(righe), t).toEqual(['Tema da medico: fallo leggere al medico del centro prima di pubblicarlo.']);
      expect(tuttoVerde(righe), t).toBe(false);
    }
  });

  it('il verde pieno resta ai temi che le regole coprono', () => {
    for (const t of TEMI_COPERTI) {
      const righe = semaforoDelBrand(testo, centro, { richiesta: t });
      expect(righe.some((r) => r.id === 'tema_medico'), t).toBe(false);
      expect(testateDelSemaforo(righe), t).toEqual([]);
      expect(tuttoVerde(righe), t).toBe(true);
    }
  });

  it('vale anche senza richiesta, sulle frasi della nota (Storie, Archivio)', () => {
    for (const frase of [
      'La visita serve se la pressione resta alta in più controlli fatti nei giorni scorsi a riposo.',
      'L\'agopuntura aiuta a rilassare il sistema nervoso.',
      'Quando è utile controllare i nei? Ogni anno.',
      'Assumere caffeina poco prima del controllo può alterare la frequenza cardiaca registrata.',
      'Spesso il fegato produce colesterolo anche se mangi bene.',
      'L\'ecografia non usa i raggi X.',
    ]) {
      const righe = semaforoDelBrand(frase, centro, { senzaRichiesta: true });
      expect(righe.some((r) => r.id === 'tema_medico'), frase).toBe(true);
    }
    for (const frase of ['Respira dal naso e allunga il collo per trenta secondi.', 'Il cuscino giusto tiene il collo in linea con la schiena.', 'È come una cassa di risonanza: il muscolo amplifica il fastidio.']) {
      expect(semaforoDelBrand(frase, centro, { senzaRichiesta: true }).some((r) => r.id === 'tema_medico'), frase).toBe(false);
    }
  });

  it('il medico che pubblica per sé ha la riga («dello studio»), ma non la finestra a ogni contenuto', () => {
    const t = 'Pressione alta e farmaci: quando serve la visita';
    const righe = semaforoDelBrand(testo, medico, { richiesta: t });
    expect(testateDelSemaforo(righe)).toEqual(['Tema da medico: fallo leggere al medico dello studio prima di pubblicarlo.']);
    expect(temaDaConfermare(t, kitPerPertinenza(medico), ['Cardiologia'], chiDelBrand(medico, t).chi)).toBeNull();
  });

  it('per il fisioterapista non cambia niente: nessuna riga, nessuna testata, le finestre di prima', () => {
    for (const t of [...TEMI_MEDICI, ...TEMI_COPERTI]) {
      const righe = semaforoDelBrand(testo, fisio, { richiesta: t });
      expect(righe.some((r) => r.id === 'tema_medico'), t).toBe(false);
      const d = temaDaConfermare(t, kitPerPertinenza(fisio), ['Fisioterapia', 'Osteopatia', 'Massoterapia'], chiDelBrand(fisio, t).chi);
      expect(d?.motivo === 'tema_medico', t).toBe(false);
    }
    expect(temaDaMedico('La pressione alta e i farmaci', chiPubblica(resolveProfession(fisio)), [])).toEqual([]);
    // Senza «chi pubblica» il semaforo è quello di sempre.
    expect(semaforo('La pressione alta e i farmaci del cardiologo.', { sanitario: true }).map((r) => r.id)).toEqual(['promesse', 'fatti', 'cautele', 'allarme', 'foto', 'gia_detto']);
  });

  it('la finestra prima di generare: nel centro «È un tema da medico: lo scrivo, ma…», uguale in Post, Reel e Storie', () => {
    const kit = kitPerPertinenza(centro);
    for (const t of TEMI_MEDICI) {
      const d = temaDaConfermare(t, kit, SERVIZI, chiDelBrand(centro, t).chi);
      expect(d?.motivo, t).toBe('tema_medico');
      expect(d?.messaggio, t).toBe(`«${t}» è un tema da medico: lo scrivo, ma prima di pubblicarlo fallo leggere al medico del centro. Vuoi generarlo?`);
      // Mai «un'altra professione» quando lo specialista è nel centro.
      expect(d?.messaggio).not.toMatch(/altra professione|rimando al professionista giusto/);
    }
    for (const t of TEMI_COPERTI) expect(temaDaConfermare(t, kit, SERVIZI, chiDelBrand(centro, t).chi), t).toBeNull();
  });

  it('la riga «Tema da medico» non conta fra i gialli che una riscrittura può togliere', () => {
    const righe = semaforoDelBrand('L\'agopuntura aiuta a rilassare il sistema nervoso.', centro, { senzaRichiesta: true });
    expect(quantiGialli(righe)).toBe(1);
    expect(gialliDaCorreggere(righe)).toBe(0);
  });

  it('nell\'elenco che i Reel fanno riscrivere al modello la riga non c\'è; in «Da rivedere» sì', () => {
    const opz = { sanitario: true, chi: chiDelBrand(centro, 'Agopuntura per ansia e insonnia').chi, servizi: SERVIZI, richiesta: 'Agopuntura per ansia e insonnia' } as never;
    const frase = 'L\'agopuntura aiuta a rilassare il sistema nervoso.';
    expect(avvisiSemaforo(frase, opz).some((a) => a.startsWith('Tema da medico:'))).toBe(true);
    expect(avvisiSemaforo(frase, opz, ['tema_medico'])).toEqual([]);
  });

  it('in un lotto di storie la riga non si perde se la prima storia non ce l\'ha', () => {
    const a = semaforoDelBrand('Tre esercizi per la schiena alla scrivania.', centro, { senzaRichiesta: true });
    const b = semaforoDelBrand('Quando è utile controllare i nei? Ogni anno.', centro, { senzaRichiesta: true });
    const unite = unisciRighe([a, b]);
    expect(testateDelSemaforo(unite)).toEqual(['Tema da medico: fallo leggere al medico del centro prima di pubblicarlo.']);
    expect(unite.find((r) => r.id === 'tema_medico')?.voci[0].perche).toMatch(/^Storia 2: /);
  });

  it('le parole da medico: solo quelle senza dubbio', () => {
    expect(paroleDaMedico('Ipertensione e colesterolo: gli esami del sangue')).toEqual(['Ipertensione', 'colesterolo', 'esami del sangue']);
    expect(paroleDaMedico('Mal di schiena, artrosi e postura: gli esercizi con il fisioterapista')).toEqual([]);
  });
});

describe('T3. Hashtag dei Reel scelti dall\'argomento', () => {
  const prof = resolveProfession(centro);
  const kitIntero = [prof.label, prof.profile.settore, ...SERVIZI, 'Fisioterapia', 'Nutrizione', 'Mal di schiena', 'Alimentazione'];
  const scegli = (tema: string, lista: string[], testo: string) => hashtagDiNicchia(lista, {
    kit: kitHashtagDelCentro(kitIntero.slice(2), tema, SERVIZI), tema, sanitario: true, citta: 'Modena', paroleDelTema: true, testo, professione: HASHTAG_PROFESSIONE.poliambulatorio,
  }).hashtag;

  it('la radice «professione + città» è scritta a mano per ogni voce dell\'elenco', () => {
    for (const id of PROFESSION_IDS) expect(HASHTAG_PROFESSIONE[id], id).toMatch(/^[a-z]*$/);
    expect(HASHTAG_PROFESSIONE.poliambulatorio).toBe('poliambulatorio');
    expect(HASHTAG_PROFESSIONE.fisioterapista).toBe('fisioterapista');
    expect(HASHTAG_PROFESSIONE.nutrizionista).toBe('nutrizionista');
  });

  it('sotto la cardiologia non esce #fisioterapia, e mai «#poliambulatoriocentromedico…»', () => {
    const tema = 'Pressione alta e farmaci: quando serve la visita';
    const h = scegli(tema, ['#fisioterapia', '#pressionealta', '#ipertensione', '#cardiologia', '#salute', '#nutrizione', '#dermatologia', '#cuore'],
      'Se la pressione resta alta, parlane col cardiologo. L\'ipertensione spesso non dà segnali e il cuore lavora di più.');
    expect(h).toEqual(['pressionealta', 'ipertensione', 'cardiologia', 'cuore', 'poliambulatorio', 'modena']);
    for (const x of h) expect(x).not.toMatch(/fisioterapia|dermatologia|nutrizione|poliambulatoriocentromedico/);
  });

  it('le voci del Kit del centro sono quelle dello specialista del tema', () => {
    expect(kitHashtagDelCentro(kitIntero.slice(2), 'Controllo dei nei dal dermatologo', SERVIZI)).toEqual(['Poliambulatorio', 'Centromedico', 'Dermatologia']);
    expect(kitHashtagDelCentro(kitIntero.slice(2), 'Integratori al posto della terapia per la tiroide', SERVIZI)).toEqual(['Poliambulatorio', 'Centromedico', 'Endocrinologia', 'Nutrizione', 'Alimentazione']);
    expect(kitHashtagDelCentro(kitIntero.slice(2), 'Mal di schiena che torna dopo i massaggi', SERVIZI)).toEqual(['Poliambulatorio', 'Centromedico', 'Fisioterapia', 'Osteopatia', 'Mal di schiena']);
  });

  it('con la lista corta la riserva sono il tema, il Kit di quel tema e la città, non parole sciolte della richiesta', () => {
    const h = scegli('Come funziona un\'ecografia', ['#ecografia', '#fisioterapia', '#cardiologia'], 'L\'ecografia usa gli ultrasuoni.');
    expect(h).toEqual(['ecografia', 'poliambulatorio', 'centromedico', 'modena', 'poliambulatoriomodena']);
    expect(h).not.toContain('funziona');
  });

  it('«#studioprofessionale» non è un hashtag', () => {
    const h = hashtagDiNicchia(['#studioprofessionale', '#cervicale', '#fisioterapia'], { kit: ['Fisioterapista', 'Fisioterapia', 'Studio professionale'], tema: 'Cervicale e cuscino', sanitario: true, citta: 'Modena' }).hashtag;
    expect(h).not.toContain('studioprofessionale');
    expect(h).toContain('cervicale');
  });

  it('per il fisioterapista gli hashtag restano quelli di prima', () => {
    const kitFisio = ['Fisioterapista', 'fisioterapia e riabilitazione', 'Fisioterapia', 'Osteopatia', 'Massoterapia', 'Mal di schiena'];
    const lista = ['#maldischiena', '#schiena', '#fisioterapia', '#massoterapia', '#cardiologia', '#postura'];
    const base = { kit: kitFisio, tema: 'Mal di schiena che torna dopo i massaggi', sanitario: true, citta: 'Modena' };
    expect(hashtagDiNicchia(lista, { ...base, professione: HASHTAG_PROFESSIONE.fisioterapista })).toEqual(hashtagDiNicchia(lista, base));
    expect(hashtagDiNicchia([], { ...base, professione: HASHTAG_PROFESSIONE.fisioterapista }).hashtag).toContain('fisioterapistamodena');
  });
});
