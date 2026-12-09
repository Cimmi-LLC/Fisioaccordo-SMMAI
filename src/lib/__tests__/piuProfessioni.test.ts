import { describe, it, expect, beforeEach } from 'vitest';
import { piuProfessioni, propostaCentro, testoAvvisoPiuProfessioni, avvisoChiuso, chiudiAvviso, spostaAvvisoChiuso } from '../piuProfessioni';

// Note revisione v6, priorità 3: gli studi con più professioni non sono nella
// prima consegna, «dirlo al primo avvio». Dati inventati.

describe('piuProfessioni: chi è uno studio con più professioni', () => {
  it('fisioterapia, nutrizione e visite mediche nei servizi', () => {
    const e = piuProfessioni([{ servizi: ['Fisioterapia ortopedica', 'Consulenza nutrizionale', 'Visita fisiatrica', 'Tecarterapia'] }]);
    expect(e.piu).toBe(true);
    expect(e.professioni).toEqual(['fisioterapia', 'nutrizione', 'visite mediche']);
  });

  it('lo studio si presenta come poliambulatorio o team multidisciplinare', () => {
    expect(piuProfessioni([{ categorie: ['Poliambulatorio'] }]).parola).toBe('poliambulatorio');
    expect(piuProfessioni([{ descrizione: 'Un\'équipe multidisciplinare a Collinara.' }]).piu).toBe(true);
    expect(piuProfessioni([{ nome_business: 'Centro Medico Prova' }]).piu).toBe(true);
  });

  it('la professione «Poliambulatorio» scelta nel Kit basta', () => {
    expect(piuProfessioni([{ servizi: ['Tecarterapia'] }], { professione: 'poliambulatorio' }).piu).toBe(true);
  });

  it('fisioterapia e osteopatia: una persona sola può farle tutte e due, servono più professionisti', () => {
    const campi = [{ servizi: ['Fisioterapia', 'Osteopatia'] }];
    expect(piuProfessioni(campi).piu).toBe(false);
    expect(piuProfessioni(campi, { professionisti: 1 }).piu).toBe(false);
    expect(piuProfessioni(campi, { professionisti: 3 }).piu).toBe(true);
  });

  it('un fisioterapista da solo non riceve l\'avviso, anche con parole vicine ad altre professioni', () => {
    const e = piuProfessioni([{
      nome_business: 'Studio Prova Fisioterapia',
      descrizione: 'Riabilitazione neurologica e post-operatoria dopo un intervento ortopedico. Conta anche l\'aspetto psicologico del dolore.',
      servizi: ['Rieducazione posturale', 'Terapia manuale', 'Esercizio terapeutico'],
      categorie: ['Fisioterapia'],
    }], { professionisti: 1 });
    expect(e.piu).toBe(false);
  });

  it('una nutrizionista da sola non riceve l\'avviso', () => {
    expect(piuProfessioni([{ servizi: ['Piano alimentare personalizzato', 'Educazione alimentare'], categorie: ['Nutrizione'] }]).piu).toBe(false);
  });

  it('sito e Kit si guardano insieme', () => {
    expect(piuProfessioni([{ servizi: ['Fisioterapia'] }, { servizi: ['Visita nutrizionale'] }]).piu).toBe(true);
  });

  it('campi vuoti o strani non fanno danni', () => {
    expect(piuProfessioni([{ servizi: null, categorie: 3, descrizione: undefined }]).piu).toBe(false);
    expect(piuProfessioni([]).piu).toBe(false);
  });
});

describe('testoAvvisoPiuProfessioni', () => {
  const esito = piuProfessioni([{ servizi: ['Fisioterapia', 'Nutrizione', 'Visita ortopedica'] }]);

  it('dice cosa vede, come scrive e cosa fare', () => {
    const t = testoAvvisoPiuProfessioni(esito, 'fisioterapista');
    expect(t.titolo).toBe('Il tuo studio sembra avere più professioni');
    expect(t.frasi).toEqual([
      // Revisione 16 (note v9): con una specialità medica fra i servizi, l'avviso elenca i servizi letti davvero.
      'Nei servizi vedo Fisioterapia, Nutrizione e Visita ortopedica.',
      'Per ora scrivo come una professione sola, quella scelta nel Brand Kit: Fisioterapista.',
      'Gli argomenti delle altre professioni li tratto come servizi dello studio: prima di pubblicarli, falli rileggere a chi se ne occupa.',
    ]);
  });

  it('revisione 16: l\'avviso elenca i servizi letti davvero, comprese le specialità mediche', () => {
    const centro = piuProfessioni([{ nome_business: 'Centro Medico Prova', servizi: ['Cardiologia', 'Dermatologia', 'Endocrinologia', 'Ecografia', 'Agopuntura', 'Fisioterapia', 'Osteopatia', 'Massoterapia', 'Nutrizione'] }]);
    expect(centro.specialita).toEqual(['Cardiologia', 'Dermatologia', 'Endocrinologia', 'Ecografia', 'Agopuntura']);
    expect(testoAvvisoPiuProfessioni(centro, 'fisioterapista').frasi[0]).toBe('Nei servizi vedo Cardiologia, Dermatologia, Endocrinologia, Ecografia, Agopuntura, Fisioterapia, Osteopatia e Massoterapia, e altri 1.');
    // Senza specialità mediche resta la frase di prima.
    const due = piuProfessioni([{ servizi: ['Fisioterapia', 'Consulenza nutrizionale'] }]);
    expect(due.specialita).toEqual([]);
    expect(testoAvvisoPiuProfessioni(due, 'fisioterapista').frasi[0]).toBe('Sul sito vedo fisioterapia e nutrizione.');
  });

  it('revisione 16: con «Automatica» e specialità mediche nei servizi si propone il Poliambulatorio', () => {
    expect(propostaCentro([{ servizi: ['Cardiologia', 'Dermatologia', 'Fisioterapia'] }])?.specialita).toEqual(['Cardiologia', 'Dermatologia']);
    expect(propostaCentro([{ servizi: ['Fisioterapia', 'Visita ortopedica'] }])?.specialita).toEqual(['Visita ortopedica']);
    expect(propostaCentro([{ nome_business: 'Centro Medico Prova', servizi: ['Cardiologia'] }])?.specialita).toEqual(['Cardiologia']);
    // Una specialità sola, senza altro: è uno studio medico, non un centro.
    expect(propostaCentro([{ nome_business: 'Studio Prova', servizi: ['Cardiologia', 'Elettrocardiogramma'] }])?.specialita ?? null).toEqual(['Cardiologia', 'Elettrocardiogramma']);
    expect(propostaCentro([{ nome_business: 'Studio Prova', servizi: ['Cardiologia'] }])).toBeNull();
    expect(propostaCentro([{ servizi: ['Fisioterapia', 'Osteopatia', 'Tecarterapia'] }])).toBeNull();
    expect(propostaCentro([{ servizi: ['Fisioterapia', 'Consulenza nutrizionale'] }])).toBeNull();
  });

  it('con «Poliambulatorio» scelto scrive come centro, con lo specialista del tema', () => {
    const t = testoAvvisoPiuProfessioni(piuProfessioni([{ categorie: ['Poliambulatorio'] }]), 'poliambulatorio');
    expect(t.titolo).toBe('Il tuo centro ha più professioni');
    expect(t.frasi[0]).toBe('Il centro si presenta come poliambulatorio.');
    expect(t.frasi[1]).toBe('Scrivo come centro: su ogni argomento parla lo specialista che se ne occupa, fra quelli dei servizi del Brand Kit.');
    expect(t.frasi[2]).toMatch(/fai rileggere il contenuto a quello specialista/);
  });

  it('senza professione scelta rimanda al Brand Kit; con «altro» usa il nome scritto', () => {
    expect(testoAvvisoPiuProfessioni(esito, null).frasi[1]).toBe('Per ora scrivo come una professione sola, quella che scegli nel Brand Kit.');
    expect(testoAvvisoPiuProfessioni(esito, 'altro', 'Terapista occupazionale').frasi[1]).toMatch(/: Terapista occupazionale\.$/);
  });
});

describe('avviso una volta sola', () => {
  const memoria = new Map<string, string>();
  beforeEach(() => {
    memoria.clear();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => memoria.get(k) ?? null,
      setItem: (k: string, v: string) => { memoria.set(k, v); },
      removeItem: (k: string) => { memoria.delete(k); },
      clear: () => memoria.clear(),
      key: () => null,
      length: 0,
    } as Storage;
  });

  it('chiuso per un brand non torna, per un altro sì', () => {
    expect(avvisoChiuso('b1')).toBe(false);
    chiudiAvviso('b1');
    expect(avvisoChiuso('b1')).toBe(true);
    expect(avvisoChiuso('b2')).toBe(false);
  });

  it('chiuso nella bozza del primo avvio, resta chiuso nel brand salvato', () => {
    chiudiAvviso('bozza:abc123');
    spostaAvvisoChiuso('bozza:abc123', 'b9');
    expect(avvisoChiuso('b9')).toBe(true);
    expect(avvisoChiuso('bozza:abc123')).toBe(false);
  });

  it('senza memoria del browser non si rompe niente', () => {
    (globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); }, removeItem: () => { throw new Error('no'); } };
    expect(avvisoChiuso('b1')).toBe(false);
    expect(() => chiudiAvviso('b1')).not.toThrow();
    expect(() => spostaAvvisoChiuso('a', 'b')).not.toThrow();
  });
});
