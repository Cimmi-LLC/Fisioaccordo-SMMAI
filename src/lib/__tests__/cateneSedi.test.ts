// Catene e centri con più sedi (19/12/2026): «Mi serve che il singolo centro
// possa fare i post come singolo centro». Tutti i nomi sono inventati.
import { describe, it, expect } from 'vitest';
import { sediDelSito, sedeIndicata, contattiPerSede, contattiDalSito, fattiDalSito, fattiCambiandoSede, fattiSenzaAltreSedi, nomeSede, telefonoPulito } from '@/lib/brand/datiDelSito';
import { risultatoAnalisi, conLaSede, haPiuSedi, sedeDelKit, vociDelConfronto, modificheDalleVoci } from '../analisiSito';
import { resolveProfession, luogoDelBrand, getProfession, chiPubblica, professionPromptBlock, soloDalBrand, delLuogo, nelLuogo } from '@/lib/brand/profession';
import { EMPTY_BRAND, type BrandProfile } from '@/types/brand';
import { regolaSemaforo, rigaTemaDaMedico } from '@/lib/brand/semaforo';
import { regoleDelloStudio } from '../storiePrompt';

const TRE_SEDI = 'Piede Prova, centri di podologia. Le nostre sedi. '
  + 'Modena: Via Roma 20, 41121 Modena (MO), tel 059 000001. Dal lunedì al venerdì 9:00-19:00. '
  + 'Reggio Emilia: Viale Prova 5, 42121 Reggio Emilia (RE), tel 0522 000002. '
  + 'Parma: Corso Prova 7, 43121 Parma (PR), tel 0521 000003. Dal lunedì al sabato 8:00-20:00.';
const CASA = { title: 'Piede Prova | Centri di podologia', bodyText: TRE_SEDI };
const JSON_LD = [['Modena', 'Via Roma, 20', '41121', '059000001'], ['Reggio Emilia', 'V.le Prova 5', '42121', '0522000002'], ['Parma', 'Corso Prova 7', '43121', '0521000003']]
  .map(([citta, via, cap, tel]) => ({ '@type': 'MedicalBusiness', name: `Piede Prova ${citta}`, telephone: tel, address: { '@type': 'PostalAddress', streetAddress: via, postalCode: cap, addressLocality: citta } }));
// Il numero come lo scrive l'app (gli spazi li mette telefonoPulito).
const TEL = { modena: telefonoPulito('059 000001'), reggio: telefonoPulito('0522 000002'), parma: telefonoPulito('0521 000003') };
const PROFILO = { nome_business: 'Piede Prova', professione: 'podologo', servizi: ['Plantari su misura'], categorie: ['Podologia'], persona_scrittura: 'noi' };

describe('sediDelSito: tutte le sedi che il sito dichiara', () => {
  it('tre sedi nel testo: tre voci, ognuna con città, indirizzo e il suo telefono', () => {
    const sedi = sediDelSito(CASA);
    expect(sedi.map((x) => x.citta)).toEqual(['Modena', 'Reggio Emilia', 'Parma']);
    expect(sedi.map((x) => x.telefono)).toEqual([TEL.modena, TEL.reggio, TEL.parma]);
    expect(new Set(Object.values(TEL)).size).toBe(3);
    expect(sedi[2].indirizzo).toBe('Corso Prova 7, 43121 Parma (PR)');
    expect(sedi[0].orari).toMatch(/lunedì al venerdì 9:00-19:00/);
    expect(sedi[1].orari).toBe('');
    expect(sedi[2].orari).toMatch(/lunedì al sabato 8:00-20:00/);
  });

  it('la stessa sede scritta in testata, piè di pagina, pagine e dati strutturati conta una volta', () => {
    const sedi = sediDelSito({ ...CASA, contattiTesto: TRE_SEDI, jsonLd: JSON_LD, pagine: [{ titolo: 'Contatti', testo: TRE_SEDI }] });
    expect(sedi).toHaveLength(3);
    // «Via Roma, 20» dei dati strutturati e «Via Roma 20» del testo sono la stessa sede; «V.le» è «Viale».
    expect(sedi.map((x) => x.citta)).toEqual(['Modena', 'Reggio Emilia', 'Parma']);
  });

  it('uno studio con una sede sola resta con una sede, anche se l\'indirizzo torna dieci volte', () => {
    const uno = 'Studio Prova. Via Roma 20, 41121 Modena. Tel 059 000001.';
    const sedi = sediDelSito({
      title: 'Studio Prova a Modena', bodyText: uno, contattiTesto: uno, address: 'Via Roma 20, 41121 Modena',
      jsonLd: [JSON_LD[0]], pagine: Array.from({ length: 6 }, (_x, i) => ({ titolo: `Pagina ${i}`, testo: uno })),
    });
    expect(sedi).toHaveLength(1);
  });

  it('la sede legale non è una sede da scegliere', () => {
    const sedi = sediDelSito({ bodyText: 'Studio Prova, Via Roma 20, 41121 Modena. Prova Srl, sede legale: Via Finta 1, 20100 Milano.' });
    expect(sedi.map((x) => x.citta)).toEqual(['Modena']);
  });

  it('senza indirizzi, o senza sito, non c\'è niente', () => {
    expect(sediDelSito({ bodyText: 'Ci occupiamo di cura del piede.' })).toEqual([]);
    expect(sediDelSito(null)).toEqual([]);
  });

  it('un sito lunghissimo si legge in pochi millisecondi e le sedi hanno un tetto', () => {
    const tante = Array.from({ length: 300 }, (_x, i) => `Via Prova ${i + 1}, 41121 Modena. `).join('') + 'x'.repeat(200000);
    const t0 = Date.now();
    const sedi = sediDelSito({ bodyText: tante });
    expect(sedi.length).toBeLessThanOrEqual(20);
    expect(Date.now() - t0).toBeLessThan(1500);
  });
});

describe('sedeIndicata: quando si può proporre una sede senza chiedere', () => {
  const sedi = sediDelSito(CASA);
  it('la pagina di una sede sola (titolo o indirizzo della pagina)', () => {
    expect(sedeIndicata(sedi, { titolo: 'Piede Prova Parma | Podologo a Parma' })).toBe(2);
    expect(sedeIndicata(sedi, { url: 'https://piedeprova.example/sedi/reggio-emilia/' })).toBe(1);
  });
  it('la casa della catena, che nomina tutte le città o nessuna: si chiede', () => {
    expect(sedeIndicata(sedi, { titolo: CASA.title, url: 'https://piedeprova.example' })).toBeNull();
    expect(sedeIndicata(sedi, { titolo: 'Podologi a Modena, Reggio Emilia e Parma' })).toBeNull();
  });
  it('«Roma» non si legge dentro «Romagna» o dentro il nome del sito', () => {
    const conRoma = [...sedi, { citta: 'Roma', indirizzo: 'Via Finta 3, 00100 Roma', telefono: '', orari: '' }];
    expect(sedeIndicata(conRoma, { titolo: 'Centri Romagna Prova', url: 'https://centriromagnaprova.example/aromaterapia' })).toBeNull();
  });
  it('la città già nel Kit vale più del titolo; una città che non è fra le sedi non fa indovinare', () => {
    expect(sedeIndicata(sedi, { citta: 'reggio emilia', titolo: 'Podologo a Parma' })).toBe(1);
    expect(sedeIndicata(sedi, { citta: 'Bologna', titolo: 'Podologo a Parma' })).toBeNull();
  });
  it('due sedi nella stessa città: si chiede', () => {
    const due = [{ citta: 'Modena', indirizzo: 'Via Roma 20, 41121 Modena', telefono: '', orari: '' }, { citta: 'Modena', indirizzo: 'Viale Prova 5, 41122 Modena', telefono: '', orari: '' }];
    expect(sedeIndicata(due, { citta: 'Modena', titolo: 'Podologo a Modena' })).toBeNull();
  });
  it('con una sede sola non c\'è niente da indicare', () => {
    expect(sedeIndicata(sedi.slice(0, 1), { titolo: 'Podologo a Modena' })).toBeNull();
  });
});

describe('contattiPerSede: nel Kit solo i dati della propria sede', () => {
  const sedi = sediDelSito(CASA);
  const delSito = contattiDalSito(CASA);
  it('prima: il sito della catena dava la prima sede scritta', () => {
    expect(delSito.citta).toBe('Modena');
    expect(delSito.telefono).toBe('059 000001');
  });
  it('con Parma scelta: città, indirizzo, telefono e orari di Parma', () => {
    const c = contattiPerSede(delSito, sedi, 2);
    expect(c).toMatchObject({ citta: 'Parma', indirizzo: 'Corso Prova 7, 43121 Parma (PR)', telefono: TEL.parma });
    expect(c.orari).toMatch(/sabato 8:00-20:00/);
    expect(fattiDalSito(c)).not.toMatch(/Modena|Reggio|059 000001/);
  });
  it('una sede senza orari suoi non prende quelli di un\'altra', () => {
    expect(contattiPerSede(delSito, sedi, 1).orari).toBe('');
  });
  it('senza scelta: niente città, niente indirizzo, niente telefono di una sede', () => {
    const c = contattiPerSede(delSito, sedi, null);
    expect(c).toMatchObject({ citta: '', indirizzo: '', telefono: '', orari: '' });
    expect(fattiDalSito(c)).not.toMatch(/Via|Viale|Corso|\d{5}/);
  });
  it('il numero unico della catena, che non è di una sede, resta', () => {
    const unico = contattiDalSito({ ...CASA, contattiTesto: 'Prenota al 059 999999.' });
    expect(unico.telefono).toBe('059 999999');
    expect(contattiPerSede(unico, sedi, null).telefono).toBe('059 999999');
    expect(contattiPerSede(unico, sedi, 1).telefono).toBe(TEL.reggio);
  });
  it('con una sede sola i contatti non cambiano', () => {
    expect(contattiPerSede(delSito, sedi.slice(0, 1), null)).toBe(delSito);
  });
  it('il nome nell\'elenco: città e indirizzo', () => {
    expect(nomeSede(sedi[2])).toBe('Parma · Corso Prova 7, 43121 Parma (PR)');
    expect(nomeSede({ citta: '', indirizzo: 'Via Roma 20', telefono: '', orari: '' })).toBe('Via Roma 20');
  });
});

describe('risultatoAnalisi: catena e studio singolo', () => {
  it('casa della catena: tre sedi, nessuna scelta, niente indirizzo nei fatti', () => {
    const r = risultatoAnalisi({ url: 'https://piedeprova.example', scrape: CASA, brandProfile: { ...PROFILO, citta: 'Modena' } });
    expect(haPiuSedi(r)).toBe(true);
    expect(r.sedi).toHaveLength(3);
    expect(r.sedeScelta).toBeNull();
    expect(r.contatti.citta).toBe('');
    expect(r.profile.citta).toBe('');
    expect(r.fatti).not.toMatch(/Via Roma|Modena/);
  });

  it('pagina della sede di Parma: Parma già scelta, con il suo indirizzo', () => {
    const r = risultatoAnalisi({ url: 'https://piedeprova.example/sedi/parma', scrape: { ...CASA, title: 'Piede Prova Parma | Podologo a Parma' }, brandProfile: PROFILO });
    expect(r.sedeScelta).toBe(2);
    expect(r.profile.citta).toBe('Parma');
    expect(r.fatti).toMatch(/Indirizzo: Corso Prova 7, 43121 Parma/);
    expect(r.fatti).toContain(`Si prenota al telefono (${TEL.parma}).`);
    expect(r.fatti).toContain('Orari: Dal lunedì al sabato 8:00-20:00.');
    expect(r.fatti).not.toMatch(/Modena|Reggio/);
  });

  it('conLaSede cambia città, contatti e fatti, e lascia il resto', () => {
    const r = risultatoAnalisi({ url: 'https://piedeprova.example', scrape: CASA, brandProfile: PROFILO });
    const reggio = conLaSede(r, 1);
    expect(reggio.sedeScelta).toBe(1);
    expect(reggio.profile.citta).toBe('Reggio Emilia');
    expect(reggio.fatti).toMatch(/Viale Prova 5, 42121 Reggio Emilia/);
    expect(reggio.profile.servizi).toEqual(r.profile.servizi);
    expect(conLaSede(reggio, null).profile.citta).toBe('');
    expect(conLaSede(r, 99).sedeScelta).toBeNull();
  });

  it('studio con una sede sola: tutto come prima, senza elenco da scegliere', () => {
    const scrape = { title: 'Studio Prova a Modena', bodyText: 'Studio Prova. Via Roma 20, 41121 Modena. Tel 059 000001.' };
    const r = risultatoAnalisi({ url: 'https://studio-prova.example', scrape, brandProfile: { ...PROFILO, nome_business: 'Studio Prova' } });
    expect(haPiuSedi(r)).toBe(false);
    expect('sedi' in r).toBe(false);
    expect(r.contatti).toEqual(contattiDalSito(scrape));
    expect(r.profile.citta).toBe('Modena');
    expect(conLaSede(r, 0)).toBe(r);
  });

  it('Kit già fatto con la sede sbagliata: propone la sede della città del Kit e toglie la riga dell\'altra', () => {
    const r = risultatoAnalisi({ url: 'https://piedeprova.example', scrape: CASA, brandProfile: PROFILO });
    const kit: BrandProfile = { ...EMPTY_BRAND, nome_business: 'Piede Prova', citta: 'Parma', fatti_studio: 'Indirizzo: Via Roma 20, 41121 Modena (MO).\nSi prenota al telefono (059 000001).\nParcheggio davanti all\'ingresso.' };
    expect(sedeDelKit(r, kit.citta)).toBe(2);
    expect(sedeDelKit(r, 'Bologna')).toBeNull();
    const parma = conLaSede(r, sedeDelKit(r, kit.citta));
    const voce = vociDelConfronto(parma, kit).find((v) => v.chiave === 'fatti_studio');
    expect(voce?.dalSito).toMatch(/Corso Prova 7, 43121 Parma/);
    expect(voce?.dalSito).toContain(TEL.parma);
    expect(voce?.dalSito).toMatch(/Parcheggio davanti all'ingresso\./);
    expect(voce?.dalSito).not.toMatch(/Modena|059 000001/);
    expect(voce?.note[0]).toMatch(/^Tolgo le righe di un'altra sede: «Indirizzo: Via Roma 20/);
    expect(modificheDalleVoci(parma, kit, ['fatti_studio']).fatti_studio).toBe(voce?.dalSito);
    // Senza sede scelta non si tocca niente di quello che c'è.
    const senza = vociDelConfronto(r, kit).find((v) => v.chiave === 'fatti_studio');
    expect(senza).toBeUndefined();
  });
});

describe('orari dopo le 20', () => {
  it('«8:00-20:00» si legge intero (prima usciva «8:00-2»)', () => {
    const orari = (t: string) => contattiDalSito({ bodyText: t }).orari;
    expect(orari('Dal lunedì al venerdì 8:00-20:00')).toBe('Dal lunedì al venerdì 8:00-20:00');
    expect(orari('lun-ven 9-21')).toBe('lun-ven 9-21');
    expect(orari('Dal lunedì al sabato dalle 8 alle 20')).toBe('Dal lunedì al sabato dalle 8 alle 20');
    expect(orari('lunedì-venerdì 9:00-13:00 e 15:00-20:30')).toBe('lunedì-venerdì 9:00-13:00 e 15:00-20:30');
    // Gli orari che già si leggevano bene restano uguali.
    expect(orari('Orari: dal lunedì al venerdì 8:30-19:30')).toBe('dal lunedì al venerdì 8:30-19:30');
    expect(orari('sabato 9-13')).toBe('sabato 9-13');
  });
});

describe('i fatti dello studio quando si cambia sede', () => {
  const sedi = sediDelSito(CASA);
  const delSito = contattiDalSito(CASA);
  const fatti = (i: number | null) => fattiDalSito(contattiPerSede(delSito, sedi, i));
  it('escono le righe della sede di prima, entrano quelle della nuova, resta quello scritto a mano', () => {
    const modulo = `${fatti(0)}\nParcheggio davanti all'ingresso.`;
    const dopo = fattiCambiandoSede(modulo, fatti(0), fatti(2));
    expect(dopo).toMatch(/^Indirizzo: Corso Prova 7, 43121 Parma/);
    expect(dopo).toMatch(/Parcheggio davanti all'ingresso\.$/);
    expect(dopo).not.toMatch(/Modena/);
    expect(fattiCambiandoSede(dopo, fatti(2), fatti(null))).toBe('Parcheggio davanti all\'ingresso.');
  });
  it('fattiSenzaAltreSedi non tocca la riga della sede scelta né i fatti di chi ha una sede sola', () => {
    const kit = `Indirizzo: Corso Prova 7, 43121 Parma (PR).\nSi prenota al telefono (${TEL.parma}).`;
    expect(fattiSenzaAltreSedi(kit, sedi, 2)).toEqual({ testo: kit, tolte: [] });
    expect(fattiSenzaAltreSedi(kit, sedi, null).tolte).toEqual([]);
    expect(fattiSenzaAltreSedi(kit, sedi.slice(0, 1), 0).tolte).toEqual([]);
    expect(fattiSenzaAltreSedi(kit, sedi, 0).tolte).toHaveLength(2);
  });
});

describe('«centro» o «studio»: come si chiama chi pubblica', () => {
  const luogo = (b: Record<string, unknown>) => resolveProfession(b as never).profile.luogo;
  const SERVIZI = ['Trattamento unghia incarnita', 'Plantari su misura'];

  it('una catena di centri podologici scrive «centro»', () => {
    const r = resolveProfession({ nome_business: 'Centri Podologici Prova', servizi: SERVIZI } as never);
    expect(r.id).toBe('podologo');
    expect(r.profile.luogo).toBe('centro');
    expect(chiPubblica(r).luogo).toBe('centro');
    expect(professionPromptBlock(r)).toMatch(/il luogo di lavoro "centro"/);
    expect(delLuogo(r.profile)).toBe('del centro');
    expect(nelLuogo(r.profile)).toBe('nel centro');
  });

  it('il profilo della professione non cambia per gli altri', () => {
    resolveProfession({ nome_business: 'Centro Podologico Prova', professione: 'podologo' } as never);
    expect(getProfession('podologo').luogo).toBe('studio');
    const studio = resolveProfession({ nome_business: 'Studio Podologico Prova', professione: 'podologo' } as never);
    expect(studio.profile).toBe(getProfession('podologo'));
  });

  it('chi si chiama studio resta studio, anche se è «in centro»', () => {
    expect(luogo({ nome_business: 'Studio Podologico Prova', professione: 'podologo' })).toBe('studio');
    expect(luogo({ nome_business: 'Studio Prova Centro Storico', professione: 'fisioterapista' })).toBe('studio');
    expect(luogo({ nome_business: 'Fisioterapia Prova in Centro', professione: 'fisioterapista' })).toBe('studio');
    expect(luogo({ nome_business: 'Fisio Prova Centro Città', professione: 'fisioterapista' })).toBe('studio');
    expect(luogo({ nome_business: 'Studio Prova', descrizione: 'Il nostro centro è a Modena.', professione: 'fisioterapista' })).toBe('studio');
    expect(luogo({ nome_business: 'Epicentro Prova', professione: 'fisioterapista' })).toBe('studio');
  });

  it('col nome che non dice niente decide la descrizione', () => {
    expect(luogo({ nome_business: 'Piede Prova', descrizione: 'Rete di centri di podologia in Emilia.', professione: 'podologo' })).toBe('centro');
    expect(luogo({ nome_business: 'Piede Prova', descrizione: 'Nei nostri centri curiamo il piede.', professione: 'podologo' })).toBe('centro');
    expect(luogo({ nome_business: 'Piede Prova', descrizione: 'Lo studio si trova in centro a Modena.', professione: 'podologo' })).toBe('studio');
    expect(luogo({ nome_business: 'Piede Prova', descrizione: 'Il nostro studio è un centro di podologia.', professione: 'podologo' })).toBe('studio');
    expect(luogo({ nome_business: 'Piede Prova', professione: 'podologo' })).toBe('studio');
  });

  it('vale per ogni professione che dice «studio», non per palestra e centro', () => {
    expect(luogo({ nome_business: 'Centro Fisioterapico Prova', professione: 'fisioterapista' })).toBe('centro');
    expect(luogo({ nome_business: 'Poliambulatorio Fisio Prova', professione: 'fisioterapista' })).toBe('centro');
    expect(luogo({ nome_business: 'Centro Nutrizione Prova', professione: 'nutrizionista' })).toBe('centro');
    expect(luogo({ nome_business: 'Centro Fitness Prova', professione: 'personal_trainer' })).toBe('palestra');
    expect(luogo({ nome_business: 'Studio Medico Prova', professione: 'poliambulatorio' })).toBe('centro');
    expect(luogoDelBrand(null, 'studio')).toBe('studio');
    expect(resolveProfession(null).profile.luogo).toBe('studio');
  });

  it('il luogo del brand resta anche quando la professione viene solo dal tema', () => {
    const r = resolveProfession({ nome_business: 'Centro Prova' } as never, 'Plantari su misura e unghia incarnita dal podologo: piede diabetico');
    expect(r.detectedFrom).toBe('topic');
    expect(soloDalBrand(r).id).toBe('fisioterapista');
    expect(soloDalBrand(r).profile.luogo).toBe('centro');
    const senza = resolveProfession({ nome_business: 'Prova' } as never, 'Plantari su misura e unghia incarnita dal podologo: piede diabetico');
    expect(soloDalBrand(senza).profile).toBe(getProfession('fisioterapista'));
  });
});

describe('il fisioterapista che si chiama «centro»', () => {
  const chiDi = (nome: string) => chiPubblica(resolveProfession({ nome_business: nome, professione: 'fisioterapista' } as never));
  const cliente = (nome: string) => {
    const r = resolveProfession({ nome_business: nome, professione: 'fisioterapista' } as never);
    return { name: nome, profession: { label: r.label, settore: r.profile.settore, clientePlurale: r.profile.clientePlurale, resolved: r }, kit: { servizi: ['Fisioterapia', 'Tecarterapia'] } };
  };

  it('le regole del semaforo nominano il centro, non lo studio', () => {
    const regola = regolaSemaforo(chiDi('Centro Fisioterapico Prova') as never);
    expect(regola).toContain('Fatti sul centro');
    expect(regola).toContain('«nel nostro centro…»');
    expect(regola).not.toContain('«in studio…»');
    expect(rigaTemaDaMedico(chiDi('Centro Fisioterapico Prova') as never)).toMatch(/medico del centro/);
  });

  it('lo studio di fisioterapia di sempre non cambia di una virgola', () => {
    expect(regolaSemaforo(chiDi('Studio Prova') as never)).toBe(regolaSemaforo());
    expect(regolaSemaforo(chiDi('Fisio Prova') as never)).toBe(regolaSemaforo());
    expect(regolaSemaforo()).toContain('«in studio…»');
    expect(rigaTemaDaMedico(chiDi('Studio Prova') as never)).toMatch(/medico dello studio/);
  });

  it('nelle storie i servizi sono «del centro» per l\'uno e «dello studio» per l\'altro', () => {
    expect(regoleDelloStudio(cliente('Centro Fisioterapico Prova') as never)).toContain('=== I SERVIZI DEL CENTRO NON SONO MAI L\'ERRORE ===');
    expect(regoleDelloStudio(cliente('Centro Fisioterapico Prova') as never)).toContain('Il centro offre: Fisioterapia · Tecarterapia.');
    expect(regoleDelloStudio(cliente('Studio Prova') as never)).toContain('=== I SERVIZI DELLO STUDIO NON SONO MAI L\'ERRORE ===');
  });
});
