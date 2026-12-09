// Revisione 15 (09/12/2026): ogni professione sanitaria riceve esempi, luogo
// e regole suoi. Priorità ai poliambulatori: il centro parla come centro e,
// tema per tema, con lo specialista giusto fra i servizi del Brand Kit.
// Tutti i dati qui sono inventati («Studio Prova», «Centro Medico Prova»).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROFESSIONS, chiPubblica, esempiDi, getProfession, resolveProfession, soloDalBrand, type ProfessionId } from '../profession';
import {
  bloccoChiPubblica, delMovimento, figurePerRiscrivere, profiloDelTema, profiloPerImmagini, regolaDelCentro, specialistaPerTema, specialistiDelKit,
} from '../specialisti';
import {
  REGOLA_SEMAFORO, esempioTono, esteticaPropria, farmaciSenzaMedico, fattiSulloStudio, figureDentro, professionistaDiFuori, regolaAltraProfessione,
  regolaCampoDelloStudio, regolaSemaforo, regolaTono, semaforo, temaDaConfermare, temaFuoriRegole,
} from '../semaforo';
import { TIPI_GANCIO, avvisoAltraProfessione, tipiGancio } from '../copioneReel';
import { REGOLA_AFFERMAZIONI, parolaChiave, parolaChiaveDi, parolaChiaveSicura, regolaAffermazioni, regolaFarmaci, regolaFarmaciDi } from '../postCaroselli';
import { regolaGenereDiChiAscolta } from '../parlato';
import { regolaServiziDelloStudio } from '../serviziDelloStudio';
import { avvisoTema } from '../ideeSicure';
import { briefStorie, chiDelleStorie, compitiDelLotto, conCautelaStoria, promptBlocco, regoleDelloStudio, rifinisciStorie, type ClienteStorie } from '../../storiePrompt';
import { chiDelBrand, opzioniDalBrand } from '../../semaforoBrand';
import { promptCopione, regoleColLuogo, type AnalisiVideo } from '../virali';

const SERVIZI_CENTRO = ['Cardiologia', 'Ortopedia', 'Fisioterapia', 'Nutrizione', 'Ginecologia', 'Dermatologia', 'Ecografie'];
const CENTRO = { nome_business: 'Centro Medico Prova', professione: 'poliambulatorio', servizi: SERVIZI_CENTRO, persona_scrittura: 'noi' };
const prof = (id: string) => resolveProfession({ nome_business: 'Studio Prova', professione: id } as never);
const centro = resolveProfession(CENTRO as never);
const fisio = prof('fisioterapista');
const IDS = PROFESSIONS.map((p) => p.id as ProfessionId);
const DA_FISIO = /\bcoll[oi]\b|cervical|schiena|lombar|cuscin|materass|\bernia\b|vertebr|\bspall[ae]\b|ginocch|fisioterap/iu;
const OGGI = new Date('2026-12-09T10:00:00Z');

describe('catalogo: ogni professione ha i suoi esempi', () => {
  it('14 profili, tutti con esempi completi', () => {
    expect(IDS).toHaveLength(14);
    for (const id of IDS) {
      const e = getProfession(id).esempi;
      for (const v of [e.domanda, e.errore, e.erroreConcreto, e.lista, e.curiosita, e.azione, e.azioneSicura, e.azioneVaga, e.parolaCta, e.inquadratura, e.frasePaziente, e.gancioDaFrase, e.meccanismo, e.immagine, e.disciplina, e.campo, e.unaCausa, e.storie.titolo, e.storie.quiz, e.segnaposto.servizi, e.segnaposto.target, e.segnaposto.trend]) {
        expect(String(v).trim().length, `${id}: esempio vuoto`).toBeGreaterThan(2);
      }
      expect(e.metodo).toHaveLength(2);
      expect(e.senzaGenere).toHaveLength(2);
      for (const tono of ['professionale', 'empatico', 'informale', 'tecnico'] as const) expect(e.tono[tono].length, `${id}/${tono}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('chi non lavora sul movimento non ha esempi su collo, schiena e cuscini', () => {
    for (const id of ['nutrizionista', 'psicologo', 'dentista', 'logopedista', 'ostetrica', 'medico_estetico', 'medico', 'poliambulatorio', 'altro'] as ProfessionId[]) {
      const e = getProfession(id).esempi;
      const testi = [e.domanda, e.errore, e.erroreConcreto, e.lista, ...e.metodo, e.curiosita, e.azione, e.frasePaziente, e.gancioDaFrase, ...Object.values(e.tono).flat(), e.storie.titolo, e.storie.quiz, e.storie.mito, ...e.storie.passi];
      // Servizi e temi d'esempio di un centro nominano anche fisioterapia e mal di schiena: lì è giusto.
      if (id !== 'poliambulatorio') testi.push(e.segnaposto.servizi, e.segnaposto.trend);
      for (const t of testi) expect(DA_FISIO.test(t), `${id}: «${t}»`).toBe(false);
    }
  });

  it('gli esempi di ogni professione passano il semaforo (niente promesse né fatti inventati)', () => {
    for (const id of IDS) {
      const r = prof(id);
      const e = r.profile.esempi;
      const chi = chiPubblica(r);
      for (const t of [e.errore, e.erroreConcreto, e.lista, ...e.metodo, e.curiosita, e.frasePaziente, e.gancioDaFrase, e.meccanismo, e.storie.titolo, e.storie.quiz, e.storie.frase, ...e.storie.sondaggio]) {
        const righe = semaforo(t, { sanitario: id !== 'altro', chi });
        expect(righe.filter((x) => !x.verde && (x.id === 'promesse' || x.id === 'fatti')).map((x) => x.id), `${id}: «${t}»`).toEqual([]);
      }
    }
  });

  it('i temi d\'esempio di ogni professione non chiedono conferma', () => {
    for (const id of IDS) {
      const r = prof(id);
      for (const t of r.profile.temiEsempio) {
        expect(temaDaConfermare(t, `${r.label}\nStudio Prova`, [], chiPubblica(r)), `${id}: «${t}»`).toBeNull();
      }
    }
  });
});

describe('il fisioterapista resta com\'era', () => {
  const e = fisio.profile.esempi;
  it('regole e ganci identici a quelli storici', () => {
    expect(regolaSemaforo()).toBe(REGOLA_SEMAFORO);
    expect(regolaSemaforo(chiPubblica(fisio))).toBe(REGOLA_SEMAFORO);
    expect(tipiGancio(e)).toEqual(TIPI_GANCIO);
    expect(regolaAffermazioni(true)).toBe(REGOLA_AFFERMAZIONI);
    expect(regolaFarmaciDi('la fisioterapia', 'Antinfiammatori o esercizi?')).toBe(regolaFarmaci('Antinfiammatori o esercizi?'));
    expect(regolaGenereDiChiAscolta('Adulti che lavorano in ufficio', e.senzaGenere)).toBe(regolaGenereDiChiAscolta('Adulti che lavorano in ufficio'));
    expect(regolaGenereDiChiAscolta('Adulti che lavorano in ufficio')).toContain('ti svegli col collo bloccato');
    for (const tono of ['professionale', 'empatico', 'informale', 'tecnico']) {
      for (const giro of [1, 2, 3]) expect(regolaTono(tono, giro, e)).toBe(regolaTono(tono, giro));
      expect(esempioTono(tono, e)).toEqual(esempioTono(tono));
    }
    expect(regolaServiziDelloStudio(['Fisioterapia', 'Massoterapia'], { luogo: 'studio', movimento: true })).toBe(regolaServiziDelloStudio(['Fisioterapia', 'Massoterapia']));
  });

  it('il prompt delle storie non cambia con la professione risolta', () => {
    const base: ClienteStorie = {
      name: 'Studio Prova', city: 'Cittàfinta', tone: 'empatico', focus: 'cervicale, vertigini', sanitario: true,
      kit: { servizi: ['Cervicale', 'Vertigini'], persona_scrittura: 'io' } as never,
      profession: { label: fisio.label, settore: fisio.profile.settore, promptContext: fisio.profile.promptContext, clientePlurale: fisio.profile.clientePlurale, photoExamples: fisio.profile.keywordExamples },
    };
    const conRisolta: ClienteStorie = { ...base, profession: { ...base.profession!, resolved: fisio } };
    const compiti = compitiDelLotto(4, ['consiglio', 'mini_esercizio', 'quiz', 'mito_verita'], base, '');
    expect(promptBlocco({ cliente: conRisolta, compiti, oggi: OGGI })).toBe(promptBlocco({ cliente: base, compiti, oggi: OGGI }));
  });
});

describe('poliambulatorio: il centro parla come centro, con lo specialista del tema', () => {
  it('il centro si riconosce dal nome; la scelta fatta nel Kit vince sempre', () => {
    expect(resolveProfession({ nome_business: 'Centro Medico Prova', categorie: ['Fisioterapia'] } as never).id).toBe('poliambulatorio');
    expect(resolveProfession({ nome_business: 'Poliambulatorio Prova' } as never).id).toBe('poliambulatorio');
    expect(resolveProfession({ nome_business: 'Poliambulatorio Prova', professione: 'fisioterapista' } as never).id).toBe('fisioterapista');
    expect(centro.profile.luogo).toBe('centro');
  });

  it('per ogni tema sceglie lo specialista giusto fra quelli del Kit', () => {
    const chi = (tema: string) => specialistaPerTema(tema, SERVIZI_CENTRO)?.id ?? null;
    expect(chi('Pressione alta: quando preoccuparsi')).toBe('cardiologo');
    expect(chi('Mal di schiena da scrivania')).toBe('fisioterapista');
    expect(chi('Come controllare i nei prima dell\'estate')).toBe('dermatologo');
    expect(chi('Fame nervosa del pomeriggio')).toBe('nutrizionista');
    expect(chi('Prima visita ginecologica')).toBe('ginecologo');
    // Chi non è fra i servizi del Kit non parla: resta la voce del centro.
    expect(chi('Carie nei bambini')).toBeNull();
  });

  it('le parole di tutti i giorni non chiamano uno specialista per sbaglio', () => {
    const kit = [...SERVIZI_CENTRO, 'Oculistica', 'Odontoiatria', 'Pediatria', 'Pneumologia', 'Psicologia'];
    const chi = (tema: string) => specialistaPerTema(tema, kit)?.id ?? null;
    expect(chi('Mal di schiena nei runner')).toBe('fisioterapista'); // «nei» preposizione, non i nei della pelle
    expect(chi('In vista dell\'estate')).toBeNull();
    expect(chi('Occhio alla postura')).toBe('fisioterapista');
    expect(chi('Le nostre apparecchiature')).toBeNull();
    expect(chi('Sotto pressione al lavoro')).toBeNull();
    expect(chi('Respirazione e mal di schiena')).toBe('fisioterapista');
    expect(chi('Un neo che cambia colore')).toBe('dermatologo');
    expect(chi('Carie nei bambini')).toBe('dentista');
  });

  it('un aggettivo non porta nel centro un medico che non c\'è', () => {
    expect(specialistiDelKit(['Fisioterapia in area ortopedica', 'Riabilitazione cardiologica'], true).map((s) => s.id)).toEqual(['fisioterapista']);
    expect(specialistiDelKit(SERVIZI_CENTRO, true).map((s) => s.id)).toEqual(expect.arrayContaining(['fisioterapista', 'nutrizionista', 'ginecologo', 'dermatologo', 'cardiologo', 'ortopedico']));
  });

  it('il blocco per i prompt dice chi parla, chi lavora nel centro e cosa non inventare', () => {
    const b = bloccoChiPubblica(centro, { tema: 'Pressione alta', servizi: SERVIZI_CENTRO });
    expect(b).toMatch(/IL CARDIOLOGO/);
    expect(b).toMatch(/mai «studio»/);
    expect(b).toMatch(/il nostro cardiologo/);
    expect(b).toMatch(/Nel centro lavorano \(dai servizi del Brand Kit\)/);
    expect(b).toMatch(/Team, percorso e prenotazione/);
    expect(b).toMatch(/Mai «senza liste d'attesa»/);
    // Gli esempi e il campo sono dello specialista; luogo e professione restano del centro.
    const pt = profiloDelTema(centro, { tema: 'Pressione alta', servizi: SERVIZI_CENTRO });
    expect(pt.specialista?.id).toBe('cardiologo');
    expect(pt.chi.luogo).toBe('centro');
    expect(pt.chi.professione).toBe('poliambulatorio');
    expect(pt.esempi).toBe(getProfession('medico').esempi);
    expect(delMovimento(centro, { tema: 'Pressione alta', servizi: SERVIZI_CENTRO })).toBe(false);
    expect(delMovimento(centro, { tema: 'Mal di schiena', servizi: SERVIZI_CENTRO })).toBe(true);
  });

  it('semaforo: il collega del centro mandato «fuori» si dice con le parole del centro', () => {
    const chi = profiloDelTema(centro, { tema: 'Pressione alta', servizi: SERVIZI_CENTRO }).chi;
    const [v] = professionistaDiFuori('Per la pressione rivolgiti a un cardiologo di fiducia.', 'Centro Medico Prova', SERVIZI_CENTRO, chi);
    expect(v.perche).toMatch(/fra i servizi del tuo centro/);
    expect(v.proposta).toMatch(/«il cardiologo del nostro centro»/);
    // Lo studio di sempre resta «studio».
    const [s] = professionistaDiFuori('Per la dieta serve un nutrizionista.', 'Studio Prova', ['Fisioterapia', 'Nutrizione']);
    expect(s.perche).toMatch(/fra i servizi del tuo studio/);
    expect(figurePerRiscrivere(['cardiologo', 'nutrizionista'])).toMatch(/cardiolog/);
  });

  it('servizi del Kit e avvisi sul tema: parole del centro', () => {
    const r = regolaServiziDelloStudio(SERVIZI_CENTRO, { luogo: 'centro', movimento: false });
    expect(r).toMatch(/Il centro offre: Cardiologia/);
    expect(r).not.toMatch(/Lo studio offre/);
    const chi = chiPubblica(centro);
    // Senza la nutrizione fra i servizi il tema è di un altro; con la nutrizione no.
    expect(avvisoAltraProfessione('La dieta per dimagrire dopo le feste', 'Poliambulatorio', ['Cardiologia'], chi)).toMatch(/nel centro/);
    expect(avvisoAltraProfessione('La dieta per dimagrire dopo le feste', 'Poliambulatorio', SERVIZI_CENTRO, chi)).toBe('');
    expect(avvisoTema('La dieta per dimagrire dopo le feste', { nome_business: 'Centro Medico Prova', servizi: SERVIZI_CENTRO } as never, 'poliambulatorio', chi) || '').not.toMatch(/altra professione/);
  });

  it('immagini: la stanza dello specialista dentro il centro, non la reception per ogni slide', () => {
    const p = profiloPerImmagini(centro, { tema: 'Pressione alta', servizi: SERVIZI_CENTRO });
    expect(p.imageScene).toMatch(/^poliambulatorio moderno in Italia, nella stanza dove lavora il cardiologo/);
    expect(profiloPerImmagini(centro, { tema: 'Gli orari di dicembre', servizi: SERVIZI_CENTRO })).toBe(centro.profile);
    // Senza professione (né scelta né riconosciuta) la scena è neutra, non lo studio di fisioterapia.
    expect(profiloPerImmagini(resolveProfession({ nome_business: 'Prova Srl' } as never), {}).settore).toBe(getProfession('altro').settore);
    expect(profiloPerImmagini(fisio, {})).toBe(fisio.profile);
  });

  it('storie: prompt da centro, con lo specialista del tema', () => {
    const cliente: ClienteStorie = {
      name: 'Centro Medico Prova', tone: 'professionale', sanitario: true, kit: { servizi: SERVIZI_CENTRO, persona_scrittura: 'noi' } as never,
      profession: { label: centro.label, settore: centro.profile.settore, promptContext: centro.profile.promptContext, clientePlurale: centro.profile.clientePlurale, resolved: centro },
    };
    const p = promptBlocco({ cliente, compiti: compitiDelLotto(3, ['consiglio', 'quiz', 'mini_esercizio'], cliente, 'Pressione alta'), tema: 'Pressione alta', oggi: OGGI });
    expect(p).toMatch(/IL CARDIOLOGO/);
    expect(p).toMatch(/noi, il nostro centro/);
    expect(p).not.toMatch(/cervicale e vertigini|collo rigido|Inclina la testa/);
    expect(chiDelleStorie(cliente, 'Pressione alta').movimento).toBe(false);
    expect(chiDelleStorie(cliente, 'Mal di schiena').movimento).toBe(true);
  });
});

describe('le altre professioni: su misura', () => {
  it('ganci, tono e genere con gli esempi della professione', () => {
    for (const id of ['nutrizionista', 'psicologo', 'dentista', 'logopedista', 'ostetrica', 'medico'] as ProfessionId[]) {
      const e = getProfession(id).esempi;
      const ganci = JSON.stringify(tipiGancio(e));
      expect(DA_FISIO.test(ganci), `${id}: ganci`).toBe(false);
      expect(ganci).toContain(e.domanda);
      expect(DA_FISIO.test(regolaTono('empatico', 1, e)), `${id}: tono`).toBe(false);
      expect(regolaGenereDiChiAscolta('Adulti della zona', e.senzaGenere)).toContain(e.senzaGenere[0]);
    }
    // Col plurale il gancio d'autorità è quello del «noi».
    const n = getProfession('nutrizionista').esempi;
    expect(JSON.stringify(tipiGancio(n, true).find((g) => g.id === 'autorita'))).toContain(n.metodo[1]);
  });

  it('chi pubblica: luogo, disciplina e campo propri', () => {
    expect(chiPubblica(prof('personal_trainer')).luogo).toBe('palestra');
    expect(regolaSemaforo(chiPubblica(prof('nutrizionista')))).not.toBe(REGOLA_SEMAFORO);
    expect(delMovimento(prof('osteopata'))).toBe(true);
    expect(delMovimento(prof('psicologo'))).toBe(false);
    // Chi scrive per sé non riceve la domanda «è il lavoro di un'altra professione».
    expect(temaDaConfermare('La dieta giusta dopo le feste', 'Nutrizionista\nStudio Prova', [], chiPubblica(prof('nutrizionista')))).toBeNull();
    expect(temaDaConfermare('La dieta giusta dopo le feste', 'Fisioterapista\nStudio Prova', [], chiPubblica(fisio))?.motivo).toBe('altra_professione');
    // Per il personal trainer dimagrire allenandosi è il suo lavoro; la dieta no.
    const pt = chiPubblica(prof('personal_trainer'));
    expect(temaDaConfermare('Dimagrire con i pesi, non solo cardio', 'Personal Trainer\nPalestra Prova', [], pt)).toBeNull();
    expect(temaDaConfermare('La dieta per dimagrire in un mese', 'Personal Trainer\nPalestra Prova', [], pt)?.motivo).toBe('altra_professione');
  });

  it('medicina estetica: «fuori regole» per gli altri, lavoro proprio per chi la fa', () => {
    const estetico = chiPubblica(prof('medico_estetico'));
    expect(esteticaPropria(estetico, [])).toBe(true);
    expect(esteticaPropria(chiPubblica(centro), [...SERVIZI_CENTRO, 'Medicina estetica'])).toBe(true);
    expect(esteticaPropria(chiPubblica(centro), SERVIZI_CENTRO)).toBe(false);
    expect(esteticaPropria(chiPubblica(fisio), ['Medicina estetica'])).toBe(false);
    expect(temaFuoriRegole('Filler labbra: quanto dura', chiPubblica(fisio), [])[0].perche).toMatch(/fuori dalle regole che conosco/);
    expect(temaFuoriRegole('Filler labbra: quanto dura', estetico, [])[0].perche).toMatch(/la medicina estetica ha regole sue/);
  });

  it('la parola della CTA esce anche dai temi delle altre professioni', () => {
    // Per chi non è fisioterapista i temi delle altre professioni vengono prima.
    expect(parolaChiaveDi(true, 'Il parto senza paura')).toBe('PARTO');
    expect(parolaChiaveDi(true, 'Carie nei bambini')).toBe('DENTI');
    expect(parolaChiaveDi(true, 'Ansia prima di dormire')).toBe('ANSIA');
    expect(parolaChiaveSicura(['Il parto senza paura'], [], true)).toBe('PARTO');
    // I temi di sempre non cambiano, con e senza i temi degli altri.
    for (const altri of [false, true]) {
      expect(parolaChiaveDi(altri, 'Collo rigido al mattino')).toBe('COLLO');
      expect(parolaChiaveDi(altri, 'Mal di schiena')).toBe('SCHIENA');
    }
    expect(parolaChiave('Collo rigido al mattino')).toBe('COLLO');
  });

  it('senza professione (né scelta né riconosciuta) niente lessico da fisioterapista', () => {
    const vuoto = resolveProfession({ nome_business: 'Prova Srl' } as never);
    expect(vuoto.source).toBe('default');
    expect(esempiDi(vuoto)).toBe(getProfession('altro').esempi);
    expect(bloccoChiPubblica(vuoto)).not.toMatch(/FISIOTERAPISTA/);
  });

  it('storie: prompt e cautela su misura per chi non lavora sul movimento', () => {
    const nutri = prof('nutrizionista');
    const cliente: ClienteStorie = {
      name: 'Studio Prova', tone: 'empatico', sanitario: true, kit: { servizi: ['Piano alimentare personalizzato'], persona_scrittura: 'io' } as never,
      profession: { label: nutri.label, settore: nutri.profile.settore, promptContext: nutri.profile.promptContext, clientePlurale: nutri.profile.clientePlurale, resolved: nutri },
    };
    const p = promptBlocco({ cliente, compiti: compitiDelLotto(4, ['consiglio', 'quiz', 'mini_esercizio', 'mito_verita'], cliente, ''), oggi: OGGI });
    expect(p).not.toMatch(/cervicale|collo rigido|Inclina la testa|Girare il busto|parti del corpo che/);
    expect(p).toContain(nutri.profile.esempi.storie.quiz);
    expect(p).toContain(nutri.profile.esempi.storie.passi[0]);
    // Il «Mini Esercizio» di un nutrizionista (un foglio da scrivere) non prende la frase sul sintomo.
    const storia = { type: 'mini_esercizio', cardType: 'normal', headline: 'Il diario di tre giorni', text: '1. Prendi un foglio\n2. Scrivi cosa mangi a colazione\n3. Rileggilo la sera' };
    expect(conCautelaStoria(storia, true, false)).toBe(storia.text);
    expect(conCautelaStoria(storia, true)).not.toBe(storia.text);
  });

  it('il semaforo del sito conosce chi pubblica e i servizi del Kit', () => {
    const o = opzioniDalBrand(CENTRO as never, { richiesta: 'Pressione alta' });
    expect(o.chi?.luogo).toBe('centro');
    expect(o.servizi).toEqual(SERVIZI_CENTRO);
    expect(chiDelBrand({ professione: 'dentista' } as never).esempi).toBe(getProfession('dentista').esempi);
  });
});

describe('Video virali: le regole del copione con le parole del luogo', () => {
  const analisi = {
    lingua: 'en', durata_s: 30, format: 'lista parlata in camera', topic: 'prepararsi alla prima visita', seed: 'tre cose da sapere', contrarian_take: 'la visita comincia a casa',
    trascrizione: [{ t: '0:00', testo: 'Three things nobody tells you before your first visit', it: 'Tre cose che nessuno ti dice prima della prima visita' }],
    testi_a_schermo: [{ t: '0:00', testo: '3 things nobody tells you' }],
    hook: { parlato: 'Three things nobody tells you', testo: '3 things', visivo: 'primo piano', tipo_parlato: 'lista' },
    struttura: ['gancio', 'tre punti', 'invito'], cta: { testo: 'Follow for more', tipo: 'segui' }, layout: 'verticale', inquadratura: 'mezzo busto',
    elementi: ['testo a schermo'], perche_funziona: ['promessa chiara'], semplice: true, cosa_serve: ['telefono'],
  } as unknown as AnalisiVideo;
  const base = { analisi, tipo: 'vicina' as const, bloccoProfessione: 'BLOCCO', origine: { piattaforma: 'instagram', handle: 'profilo_prova', paese: 'US', views: 1000 }, argomento: 'Pressione alta' };

  it('lo studio di sempre non cambia di una virgola', () => {
    const brand = { nome_business: 'Studio Prova', persona_scrittura: 'noi' };
    expect(promptCopione({ ...base, brand, luogo: 'studio' })).toBe(promptCopione({ ...base, brand }));
    expect(promptCopione({ ...base, brand })).toMatch(/Lo studio parla al plurale/);
    expect(regoleColLuogo('Lo studio compare solo nella CTA.', null)).toBe('Lo studio compare solo nella CTA.');
  });

  it('il centro e la palestra non ricevono «nel nostro studio»', () => {
    const c = promptCopione({ ...base, brand: { nome_business: 'Centro Medico Prova', persona_scrittura: 'noi' }, luogo: 'centro' });
    expect(c).toMatch(/Il centro parla al plurale: «noi valutiamo», «nel nostro centro»/);
    expect(c).toMatch(/Il centro compare solo nella CTA/);
    expect(c).toMatch(/Del centro dici solo/);
    expect(c).not.toMatch(/nel nostro studio|Lo studio parla|Lo studio compare|che lo studio non ha/);
    // Il nome del campo del Brand Kit e lo studio di registrazione restano com'erano.
    expect(c).toMatch(/nei Fatti dello studio/);
    expect(c).toMatch(/studio di registrazione/);
    // Il nome del brand e il parlato dell'originale non si toccano.
    const s = promptCopione({ ...base, brand: { nome_business: 'Lo studio compare solo nella CTA Srl', persona_scrittura: 'noi' }, luogo: 'centro' });
    expect(s).toContain('Brand: Lo studio compare solo nella CTA Srl');
    const p = promptCopione({ ...base, brand: { nome_business: 'Palestra Prova', persona_scrittura: 'io' }, luogo: 'palestra' });
    expect(p).toMatch(/«nella mia palestra»/);
    expect(p).toMatch(/La palestra compare solo nella CTA/);
  });
});

// Revisione indipendente della PR #54 (09/12/2026): otto errori, ognuno con il
// suo caso. Regola di fondo: per il fisioterapista scelto nel Kit, regole e
// controlli restano quelli di prima.
describe('revisione della PR #54', () => {
  const ids = (servizi: unknown, daCentro = false) => specialistiDelKit(servizi, daCentro).map((s) => s.id).sort();
  const chiFisio = chiPubblica(fisio);
  const chiCentro = chiPubblica(centro);
  const KIT_FISIO = 'Fisioterapista\nStudio Prova';
  const sorgente = (f: string) => readFileSync(resolve(__dirname, '../../../../', f), 'utf8');

  it('1 · l\'aggettivo di un servizio non porta nello studio una figura che non c\'è', () => {
    for (const daCentro of [false, true]) {
      expect(ids(['Fisioterapia ortopedica e neurologica'], daCentro)).toEqual(['fisioterapista']);
      expect(ids(['Fisioterapia ostetrica'], daCentro)).toEqual(['fisioterapista']);
      expect(ids(['Riabilitazione ortopedica, neurologica e sportiva'], daCentro)).toEqual(['fisioterapista']);
      // Anche scritti con le maiuscole, o in una riga sola con altri servizi.
      expect(ids(['Riabilitazione Ortopedica, Neurologica e Sportiva'], daCentro)).toEqual(['fisioterapista']);
      expect(ids('Fisioterapia Ortopedica, Neurologica, Osteopatia Pediatrica', daCentro)).toEqual(['fisioterapista', 'osteopata']);
      expect(ids(['Riabilitazione ostetrica'], daCentro)).not.toContain('ostetrica');
      expect(ids(['Ecografia muscolo-scheletrica'], daCentro)).toEqual([]);
      expect(ids(['Fisioterapia', 'Osteopatia pediatrica e neonatale'], daCentro)).toEqual(['fisioterapista', 'osteopata']);
      expect(ids(['Psicologia clinica', 'Nutrizione sportiva'], daCentro)).toEqual(['nutrizionista', 'psicologo']);
    }
    expect(ids(['Riabilitazione ostetrica'], true)).toEqual(['fisioterapista']);
    // Il servizio vero continua a portare la sua figura.
    expect(ids(['Ostetricia'], true)).toEqual(['ostetrica']);
    expect(ids(['Visita neurologica', 'Visita ortopedica'], true)).toEqual(['neurologo', 'ortopedico']);
    // Fisioterapista scelto, servizi con gli aggettivi: il neurologo resta «di fuori».
    const servizi = ['Fisioterapia ortopedica e neurologica', 'Fisioterapia ostetrica', 'Ecografia muscolo-scheletrica'];
    const kit = `${KIT_FISIO}\nServizi: ${servizi.join(', ')}`;
    expect(professionistaDiFuori('Per il formicolio rivolgiti a un neurologo.', kit, servizi, chiFisio)).toEqual([]);
    expect(regolaCampoDelloStudio('Formicolio alla mano di notte', kit, servizi, chiFisio)).toBe('');
    // Anche per un altro mestiere l'aggettivo non basta.
    const osteo = chiPubblica(prof('osteopata'));
    expect(figureDentro('Studio Prova', ['Osteopatia pediatrica e neonatale', 'Fisioterapia neurologica'], osteo).map((f) => f.id)).not.toContain('neurologo');
  });

  it('2 · ogni servizio si legge da solo: quello dopo non sparisce', () => {
    expect(ids(['Fisioterapia', 'Oculistica', 'Cardiologia'], true)).toEqual(['cardiologo', 'fisioterapista', 'oculista']);
    expect(ids(['Nutrizione', 'Oculistica'], true)).toEqual(['nutrizionista', 'oculista']);
    expect(ids(['Riabilitazione', 'Diagnostica per immagini'], true)).toEqual(['fisioterapista', 'radiologo']);
    // Anche col testo a capo e con la riga del Kit separata da virgole.
    expect(ids('Fisioterapia\nOculistica\nCardiologia', true)).toEqual(['cardiologo', 'fisioterapista', 'oculista']);
    expect(ids(['Fisioterapia ortopedica, Oculistica, Cardiologia'], true)).toEqual(['cardiologo', 'fisioterapista', 'oculista']);
    expect(ids('fisioterapia ortopedica, oculistica, cardiologia', true)).toEqual(['cardiologo', 'fisioterapista', 'oculista']);
    expect(ids(['Fisioterapia Sportiva, Medicina Estetica'], true)).toEqual(['fisioterapista', 'medico_estetico']);
    // Il semaforo vede le stesse figure.
    const dentro = figureDentro('Centro Medico Prova', ['Fisioterapia', 'Oculistica', 'Cardiologia'], chiCentro).map((f) => f.id);
    expect(dentro).toEqual(expect.arrayContaining(['oculista', 'cardiologo']));
    expect(professionistaDiFuori('Per la vista rivolgiti a un oculista.', 'Centro Medico Prova', ['Nutrizione', 'Oculistica'], chiCentro)).toHaveLength(1);
  });

  it('3 · chi pubblica lo decide solo il Brand Kit, mai il tema', () => {
    const B = { nome_business: 'Studio Bianchi Prova', servizi: [] as string[] };
    for (const tema of ['Piano alimentare e dieta per perdere peso: cosa mangiare a cena', 'Ansia e attacchi di panico']) {
      const chi = chiDelBrand(B as never, tema).chi;
      expect(chi.professione, tema).toBe('fisioterapista');
      expect(chi.indicata, tema).toBe(false);
      expect(opzioniDalBrand(B as never, { richiesta: tema }).chi?.professione, tema).toBe('fisioterapista');
      expect(soloDalBrand(resolveProfession(B as never, tema)).source, tema).toBe('default');
      expect(temaDaConfermare(tema, 'Studio Bianchi Prova', [], chi)?.motivo, tema).toBe('altra_professione');
    }
    // La professione scelta o letta dal Kit non si tocca.
    expect(soloDalBrand(fisio)).toBe(fisio);
    expect(soloDalBrand(centro)).toBe(centro);
    // Il tema continua a scegliere lo specialista dentro un centro.
    expect(chiDelBrand(CENTRO as never, '').esempi).toBe(centro.profile.esempi);
    expect(chiDelBrand(CENTRO as never, 'Pressione alta: cosa controllare').esempi).toBe(getProfession('medico').esempi);
    expect(chiDelBrand(CENTRO as never, 'Colazione: cosa mangiare prima di allenarsi').esempi).toBe(getProfession('nutrizionista').esempi);
    // Le funzioni che scrivono usano la stessa regola.
    for (const f of ['generate-content', 'generate-reel-script', 'find-trends', 'expand-topic']) {
      expect(sorgente(`supabase/functions/${f}/index.ts`), f).toMatch(/soloDalBrand\(prof\)/);
    }
  });

  it('4 · per il fisioterapista scelto regole e controlli sono quelli di prima', () => {
    const dieta = 'La dieta giusta per dimagrire dopo le feste';
    // Tema di un'altra professione: lo stesso testo con e senza «chi pubblica».
    const altra = regolaAltraProfessione(dieta, KIT_FISIO, [], chiFisio);
    expect(altra).toBe(regolaAltraProfessione(dieta, KIT_FISIO, []));
    expect(altra).toContain('- Niente diete, menu, calorie, dosaggi, farmaci o terapie psicologiche; niente invito a venire in studio per quel tema, e la parola da commentare non nomina quel campo.');
    expect(altra).toContain('mai «il nostro nutrizionista», «del nostro studio» o «da noi» per quel professionista.');
    // Dentro lo studio solo le due figure di sempre, anche con tanti servizi.
    const tanti = ['Fisioterapia', 'Nutrizione', 'Podologia', 'Cardiologia', 'Osteopatia'];
    const campo = regolaCampoDelloStudio(dieta, KIT_FISIO, tanti, chiFisio);
    expect(campo).toMatch(/Il nutrizionista è nello studio/);
    expect(campo).not.toMatch(/podolog|cardiolog|osteopat/iu);
    expect(professionistaDiFuori('Rivolgiti a un podologo per il plantare. Chiedi a un cardiologo prima di correre.', KIT_FISIO, tanti, chiFisio)).toEqual([]);
    expect(professionistaDiFuori('Per la dieta rivolgiti a un nutrizionista.', KIT_FISIO, tanti, chiFisio)).toHaveLength(1);
    // Farmaci: il confronto con un'altra cura si segnala solo agli altri mestieri.
    const farmaci = 'Antidolorifici o dieta? Dipende.';
    expect(farmaciSenzaMedico(farmaci, chiFisio)).toEqual(farmaciSenzaMedico(farmaci));
    expect(farmaciSenzaMedico(farmaci, chiFisio).map((v) => v.perche).join(' ')).not.toMatch(/a confronto/);
    expect(farmaciSenzaMedico(farmaci, chiPubblica(prof('nutrizionista'))).map((v) => v.perche).join(' ')).toMatch(/a confronto con il percorso alimentare/);
    // «Nella nostra palestra…» è un inizio da controllare solo per la palestra.
    const palestra = 'Nella nostra palestra facciamo solo corsi con dodici istruttori certificati.';
    expect(fattiSulloStudio(palestra, KIT_FISIO, chiFisio)).toEqual([]);
    expect(fattiSulloStudio(palestra, 'Palestra Prova', chiPubblica(prof('personal_trainer')))).toHaveLength(1);
    // La parola della CTA: vince la parola più lunga del tema, come prima.
    expect(parolaChiave('Lo stress da lavoro e i muscoli tesi')).toBe('MUSCOLI');
    expect(parolaChiave('Forza e mobilità dopo i 60 anni')).toBe('MOBILITA');
    expect(parolaChiaveSicura(['Lo stress da lavoro e i muscoli tesi'], [])).toBe('MUSCOLI');
    // Le funzioni: i testi storici restano per il fisioterapista.
    const reel = sorgente('supabase/functions/generate-reel-script/index.ts');
    expect(reel).toMatch(/fisioDiSempre \? "movimento, postura, abitudini"/);
    expect(reel).toMatch(/fisioDiSempre \? "mai DIETA, FARMACI o simili"/);
    const post = sorgente('supabase/functions/generate-content/index.ts');
    expect(post).toMatch(/contattare \$\{ilLuogo\}/);
    expect(post).not.toMatch(/contattarci/);
    expect(post).toMatch(/parolaChiaveSicura\(\[tema, topic\], paroleEvitare, !fisioDiSempre\)/);
    // Storie: «lo studio», e le figure dello studio come prima.
    const cliente: ClienteStorie = {
      name: 'Studio Prova', sanitario: true, focus: 'Fisioterapia, Nutrizione',
      kit: { servizi: ['Fisioterapia', 'Nutrizione', 'Supporto psicologico'], persona_scrittura: 'noi', convinzione_da_ribaltare: 'Il riposo fa passare tutto', profilo_detestato: 'i venditori di miracoli' } as never,
      profession: { label: fisio.label, settore: fisio.profile.settore, clientePlurale: fisio.profile.clientePlurale },
    };
    const conRisolta: ClienteStorie = { ...cliente, profession: { ...cliente.profession!, resolved: fisio } };
    expect(briefStorie(conRisolta)).toBe(briefStorie(cliente));
    expect(briefStorie(conRisolta)).toContain('LA CONVINZIONE DA RIBALTARE, scelta dallo studio');
    expect(briefStorie(conRisolta)).toContain('Lo studio NON vuole somigliare a: i venditori di miracoli.');
    expect(regoleDelloStudio(conRisolta, dieta)).toBe(regoleDelloStudio(cliente, dieta));
  });

  it('5 · il nome da centro non batte un Kit che dice chiaramente un\'altra professione', () => {
    const di = (nome_business: string, servizi: string[]) => resolveProfession({ nome_business, servizi } as never);
    const studio = di('Centro Medico Fisioterapico Prova', ['Fisioterapia', 'Tecarterapia', 'Riabilitazione']);
    expect([studio.id, studio.source]).toEqual(['fisioterapista', 'rilevata']);
    expect(di('Poliambulatorio Odontoiatrico Prova', ['Implantologia', 'Ortodonzia', 'Igiene dentale']).id).toBe('dentista');
    // Restano centri: nessun servizio, più professioni, più specialità mediche.
    expect(di('Centro Medico Fisioterapico Prova', []).id).toBe('poliambulatorio');
    expect(di('Centro Medico Prova', []).id).toBe('poliambulatorio');
    expect(di('Centro Medico Prova', ['Fisioterapia', 'Nutrizione', 'Psicologia']).id).toBe('poliambulatorio');
    expect(di('Centro Medico Prova', ['Fisioterapia', 'Tecarterapia', 'Visita ortopedica']).id).toBe('poliambulatorio');
    expect(di('Centro Medico Prova', ['Cardiologia', 'Ecocardiogramma', 'Holter']).id).toBe('poliambulatorio');
    expect(di('Poliambulatorio Prova', ['Cardiologia', 'Ginecologia', 'Ortopedia', 'Fisioterapia']).id).toBe('poliambulatorio');
    // La scelta fatta nel Kit vince sempre.
    expect(resolveProfession({ nome_business: 'Centro Medico Fisioterapico Prova', professione: 'poliambulatorio', servizi: ['Fisioterapia'] } as never).id).toBe('poliambulatorio');
  });

  it('6 · Mini Esercizio: la cautela torna per chi non ha una professione e per il centro', () => {
    const cautela = /fatti vedere prima da un medico/;
    const storie = [
      { type: 'mini_esercizio', headline: 'Allunga il collo', text: '1. Siediti dritto.\n2. Inclina piano la testa verso la spalla.\n3. Tieni dieci secondi.' },
      { type: 'mini_esercizio', headline: 'Prepara la visita', text: 'Prendi un foglio e scrivi tre domande per la visita dal dermatologo.' },
    ];
    const senza: ClienteStorie = {
      name: 'Studio Prova', sanitario: true, kit: { servizi: [], persona_scrittura: 'noi' } as never,
      profession: { label: 'Fisioterapista', settore: 'salute', clientePlurale: 'pazienti', resolved: resolveProfession({ nome_business: 'Studio Prova' } as never) },
    };
    expect(senza.profession!.resolved!.source).toBe('default');
    expect(chiDelleStorie(senza).movimento).toBe(true);
    const rifinite = (c: ClienteStorie, tema = '') => rifinisciStorie(storie as never, c, { tema }) as Array<{ text?: unknown }>;
    expect(String(rifinite(senza)[0].text)).toMatch(cautela);
    const servizi = ['Cardiologia', 'Dermatologia', 'Fisioterapia'];
    const delCentro: ClienteStorie = {
      name: 'Centro Medico Prova', sanitario: true, kit: { servizi, persona_scrittura: 'noi' } as never,
      profession: { label: 'Poliambulatorio', settore: 'salute', clientePlurale: 'pazienti', resolved: resolveProfession({ ...CENTRO, servizi } as never) },
    };
    // Il centro: decide il tema del lotto e, senza tema, il testo della storia.
    for (const tema of ['', 'Mal di schiena e cervicale', 'Nei e controlli della pelle']) {
      const fatte = rifinite(delCentro, tema);
      expect(String(fatte[0].text), tema).toMatch(cautela);
      expect(String(fatte[1].text), tema).not.toMatch(cautela);
    }
    // La pagina passa il tema del lotto.
    const pagina = sorgente('src/components/stories/StoriesApp.jsx');
    expect(pagina.match(/rifinisciStorie\([^\n]*tema/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it('7 · modi di dire e inizi di frase', () => {
    const K = ['Cardiologia', 'Psicologia', 'Fisioterapia'];
    expect(specialistaPerTema('Il cuore della prevenzione: muoversi ogni giorno', K)?.id).not.toBe('cardiologo');
    expect(specialistaPerTema('La paura di muoversi dopo un intervento', K)?.id).not.toBe('psicologo');
    expect(specialistaPerTema('Memoria muscolare: come torna la forza', [...K, 'Neurologia'])?.id).not.toBe('neurologo');
    // I temi veri continuano a trovare lo specialista.
    expect(specialistaPerTema('Prevenzione del cuore: i controlli dopo i 50 anni', K)?.id).toBe('cardiologo');
    expect(specialistaPerTema('Il cuore dello sportivo: quando fare una visita', K)?.id).toBe('cardiologo');
    expect(specialistaPerTema('Il cuore di chi corre', K)?.id).toBe('cardiologo');
    expect(specialistaPerTema('Paura di volare: da dove parte', K)?.id).toBe('psicologo');
    expect(specialistaPerTema('Ansia e attacchi di panico', K)?.id).toBe('psicologo');
    // «Nel centro…» e «Al centro…» sono inizi da controllare, per un centro.
    const kit = 'Centro Medico Prova';
    expect(fattiSulloStudio('Nel centro usiamo solo macchinari certificati.', kit, chiCentro)).toHaveLength(1);
    expect(fattiSulloStudio('Al centro abbiamo dodici specialisti.', kit, chiCentro)).toHaveLength(1);
    expect(fattiSulloStudio('Al centro della schiena passa la colonna.', kit, chiCentro)).toEqual([]);
    expect(fattiSulloStudio('Nel centro storico si cammina poco.', kit, chiCentro)).toEqual([]);
  });

  it('8 · con le sole ecografie nessun radiologo', () => {
    expect(ids(['Ginecologia', 'Ecografie'], true)).toEqual(['ginecologo']);
    expect(ids(['Ecografie'], true)).toEqual([]);
    expect(ids(['Ecografia ginecologica e ostetrica'], true)).toEqual([]);
    // Il radiologo entra coi suoi servizi.
    expect(ids(['Radiologia'], true)).toEqual(['radiologo']);
    expect(ids(['Diagnostica per immagini'], true)).toEqual(['radiologo']);
    const opz = { tema: 'Ecografia in gravidanza: come prepararsi', servizi: ['Ginecologia', 'Ecografie'] };
    expect(regolaDelCentro(centro, opz)).not.toMatch(/radiolog/iu);
    expect(bloccoChiPubblica(centro, opz)).not.toMatch(/radiolog/iu);
    expect(figureDentro('Centro Medico Prova', opz.servizi, chiCentro).map((f) => f.id)).not.toContain('radiologo');
  });
});

describe('regole tecniche', () => {
  it('nessun lookbehind nel modulo nuovo', () => {
    const src = readFileSync(resolve(__dirname, '../specialisti.ts'), 'utf8');
    expect(src).not.toMatch(/\(\?<[=!]/);
    // Nemmeno nei pezzi nuovi del semaforo (i centri e la palestra).
    const sem = readFileSync(resolve(__dirname, '../semaforo.ts'), 'utf8');
    const nuovi = sem.slice(sem.indexOf('const INIZIO_CENTRO'), sem.indexOf('function inizioDi'));
    expect(nuovi.length).toBeGreaterThan(50);
    expect(nuovi).not.toMatch(/\(\?<[=!]/);
  });
});
