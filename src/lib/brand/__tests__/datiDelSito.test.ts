import { describe, it, expect } from 'vitest';
import {
  contattiDalSito, fattiDalSito, unisciFatti, personaDalTesto, alPlurale, telefonoPulito, testoDelSito,
} from '../datiDelSito';

// Tutti i dati qui sono inventati: nessuno studio, indirizzo o numero vero.

describe('contattiDalSito: dati strutturati (JSON-LD)', () => {
  const jsonLd = [{
    '@context': 'https://schema.org',
    '@type': 'MedicalClinic',
    name: 'Studio Prova',
    telephone: '+39 085 1234567',
    address: { '@type': 'PostalAddress', streetAddress: 'Via delle Prove 12', postalCode: '65100', addressLocality: 'Collinara' },
    openingHoursSpecification: [
      { dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '09:00', closes: '19:00' },
      { dayOfWeek: 'Saturday', opens: '09:00', closes: '13:00' },
    ],
  }];

  it('prende città, indirizzo, telefono e orari dal JSON-LD', () => {
    const c = contattiDalSito({ jsonLd, bodyText: 'Benvenuti' });
    expect(c.citta).toBe('Collinara');
    expect(c.indirizzo).toBe('Via delle Prove 12, 65100 Collinara');
    expect(c.telefono).toBe('+39 085 1234567');
    expect(c.orari).toBe('dal lunedì al venerdì 9:00-19:00; sabato 9:00-13:00');
  });

  it('legge anche @graph e openingHours scritto corto', () => {
    const c = contattiDalSito({ jsonLd: { '@graph': [{ '@type': 'WebSite' }, { '@type': 'Physiotherapy', openingHours: 'Mo-Fr 08:30-20:00' }] } });
    expect(c.orari).toBe('dal lunedì al venerdì 8:30-20:00');
  });
});

describe('contattiDalSito: testo del sito', () => {
  const sito = {
    title: 'Fisioterapia a Borgoalto | Studio Prova',
    bodyText: 'Siamo uno studio di fisioterapia. Ci trovi in Via Roma 45, 12345 Borgoalto (XX). Partita IVA 01234567890. Orari: dal lunedì al venerdì 9:00-19:00. Prenota online in pochi clic.',
    phone: 'tel:0851234567',
    whatsapp: '3331234567',
  };

  it('trova indirizzo con CAP e città, senza la sigla della provincia nella città', () => {
    const c = contattiDalSito(sito);
    expect(c.indirizzo).toBe('Via Roma 45, 12345 Borgoalto (XX)');
    expect(c.citta).toBe('Borgoalto');
  });

  it('telefono dal link tel:, WhatsApp dal link wa.me, prenotazione online dal testo', () => {
    const c = contattiDalSito(sito);
    expect(c.telefono).toBe('085 1234567');
    expect(c.whatsapp).toBe('333 123 4567');
    expect(c.haWhatsapp).toBe(true);
    expect(c.prenotaOnline).toBe(true);
    expect(c.orari).toMatch(/^dal lunedì al venerdì 9:00-19:00/);
  });

  it('la partita IVA non diventa un telefono', () => {
    const c = contattiDalSito({ bodyText: 'P.IVA 01234567890 – Studio Prova' });
    expect(c.telefono).toBe('');
  });

  it('la città nel titolo vale solo se torna anche nel testo', () => {
    expect(contattiDalSito({ title: 'Osteopata a Valfonda', bodyText: 'Lo studio è nel centro di Valfonda.' }).citta).toBe('Valfonda');
    expect(contattiDalSito({ title: 'Osteopata a Valfonda', bodyText: 'Nessun riferimento.' }).citta).toBe('');
    expect(contattiDalSito({ title: 'Fisioterapia a domicilio', bodyText: 'Veniamo a domicilio.' }).citta).toBe('');
  });

  it('il numero WhatsApp scritto nel testo', () => {
    const c = contattiDalSito({ bodyText: 'Scrivici su WhatsApp al 340 765 4321 per prenotare.' });
    expect(c.whatsapp).toBe('340 765 4321');
  });

  it('il modello serve solo per quello che il sito non scrive', () => {
    const c = contattiDalSito({ bodyText: 'Testo senza contatti.' }, { citta: 'Pianello', orari: 'martedì e giovedì 15-19' });
    expect(c.citta).toBe('Pianello');
    expect(c.orari).toBe('martedì e giovedì 15-19');
    const d = contattiDalSito({ jsonLd: [{ address: { addressLocality: 'Collinara' } }] }, { citta: 'Altrove' });
    expect(d.citta).toBe('Collinara');
  });

  it('legge anche le pagine dei servizi e il piè di pagina', () => {
    const t = testoDelSito({ bodyText: 'Home', contattiTesto: 'Via Verdi 3, 54321 Monteprova', pagine: [{ titolo: 'Servizi', testo: 'Visita fisiatrica' }] });
    expect(t).toContain('Via Verdi 3');
    expect(t).toContain('Visita fisiatrica');
    expect(contattiDalSito({ contattiTesto: 'Via Verdi 3, 54321 Monteprova' }).citta).toBe('Monteprova');
  });
});

describe('telefonoPulito', () => {
  it('scrive pulito fissi e cellulari, con o senza +39', () => {
    expect(telefonoPulito('+39 02 1234 5678')).toBe('+39 02 12345678');
    expect(telefonoPulito('333-123-4567')).toBe('333 123 4567');
    expect(telefonoPulito('tel:%2B390851234567')).toBe('+39 085 1234567');
  });
  it('mette lo spazio dopo il prefisso giusto: due, tre o quattro cifre', () => {
    // Milano e Roma: due cifre.
    expect(telefonoPulito('0612345678')).toBe('06 12345678');
    expect(telefonoPulito('02 000 0008')).toBe('02 0000008');
    // Tre cifre: i distretti che finiscono per 0, 1, 5 o 9.
    expect(telefonoPulito('051000004')).toBe('051 000004');
    expect(telefonoPulito('0990000005')).toBe('099 0000005');
    // Quattro cifre, tutti gli altri: prima usciva «052 1000003».
    expect(telefonoPulito('0521 000003')).toBe('0521 000003');
    expect(telefonoPulito('0522.000002')).toBe('0522 000002');
    expect(telefonoPulito('+39 0984 000006')).toBe('+39 0984 000006');
    expect(telefonoPulito('tel:+390733000007')).toBe('+39 0733 000007');
  });
  it('conosce i 28 prefissi a tre cifre e tratta gli altri come a quattro', () => {
    const TRE = [
      '010', '011', '015', '019', '030', '031', '035', '039', '040', '041', '045', '049', '050', '051',
      '055', '059', '070', '071', '075', '079', '080', '081', '085', '089', '090', '091', '095', '099',
    ];
    expect(TRE).toHaveLength(28);
    for (const p of TRE) expect(telefonoPulito(`${p}000001`)).toBe(`${p} 000001`);
    const QUATTRO = ['0125', '0187', '0321', '0382', '0444', '0461', '0549', '0586', '0721', '0789', '0823', '0884', '0934', '0984'];
    for (const p of QUATTRO) expect(telefonoPulito(`${p}000001`)).toBe(`${p} 000001`);
  });
  it('un fisso con prefisso di quattro cifre arriva giusto fino ai fatti dello studio', () => {
    const c = contattiDalSito({ contattiTesto: 'Studio Prova, Via Roma 20, 43121 Parma. Tel. 0521 000003' });
    expect(c.telefono).toBe('0521 000003');
    expect(fattiDalSito(c)).toContain('(0521 000003)');
    expect(fattiDalSito(c)).not.toContain('052 1000003');
  });
  it('scarta quello che non è un telefono', () => {
    expect(telefonoPulito('12345')).toBe('');
    expect(telefonoPulito('01234567890123')).toBe('');
    expect(telefonoPulito(null)).toBe('');
  });
});

describe('fattiDalSito e unisciFatti', () => {
  const c = {
    citta: 'Borgoalto', indirizzo: 'Via Roma 45', telefono: '085 1234567', whatsapp: '333 123 4567',
    haWhatsapp: true, email: '', orari: 'dal lunedì al venerdì 9:00-19:00', prenotaOnline: false,
  };

  it('scrive indirizzo, come si prenota e orari', () => {
    expect(fattiDalSito(c)).toBe([
      'Indirizzo: Via Roma 45, Borgoalto.',
      'Si prenota al telefono (085 1234567) o su WhatsApp (333 123 4567).',
      'Orari: dal lunedì al venerdì 9:00-19:00.',
    ].join('\n'));
  });

  it('niente fatti se il sito non dice niente', () => {
    expect(fattiDalSito({ ...c, indirizzo: '', telefono: '', whatsapp: '', haWhatsapp: false, orari: '' })).toBe('');
    expect(fattiDalSito(null)).toBe('');
  });

  it('non cancella quello che il terapista ha scritto e non ripete le righe', () => {
    const attuali = 'Parcheggio gratuito davanti allo studio.\nOrari: solo su appuntamento.';
    const uniti = unisciFatti(attuali, fattiDalSito(c));
    expect(uniti.startsWith(attuali)).toBe(true);
    expect(uniti).toContain('Indirizzo: Via Roma 45, Borgoalto.');
    expect(uniti.match(/Orari:/g)).toHaveLength(1);
    expect(unisciFatti('', 'Indirizzo: Via X 1.')).toBe('Indirizzo: Via X 1.');
    expect(unisciFatti(uniti, fattiDalSito(c))).toBe(uniti);
  });
});

describe('personaDalTesto', () => {
  it('sito al plurale con più professionisti: «noi»', () => {
    const t = 'Il nostro team. Siamo un poliambulatorio: Dott. Mario Rossini, Dott.ssa Anna Bianchetti e Dr. Luca Verdoni. Ci occupiamo di riabilitazione. Contattaci.';
    const p = personaDalTesto(t);
    expect(p.persona).toBe('noi');
    expect(p.professionisti).toBe(3);
    expect(p.indizi.join(' ')).toMatch(/siamo|il nostro|contattaci/);
  });

  it('sito al singolare: «io»', () => {
    const t = 'Mi chiamo Giulia e sono la fisioterapista dello studio. Mi occupo di dolore cervicale. Nel mio studio ricevo su appuntamento. Contattami.';
    expect(personaDalTesto(t).persona).toBe('io');
  });

  it('quando non è chiaro non decide', () => {
    expect(personaDalTesto('Fisioterapia e riabilitazione. Orari e contatti.').persona).toBeNull();
    expect(personaDalTesto('').persona).toBeNull();
  });

  it('«sono» da solo non basta per dire «io»', () => {
    expect(personaDalTesto('I trattamenti sono personalizzati. Le sedute sono di un\'ora.').persona).toBeNull();
  });
});

describe('alPlurale', () => {
  it('porta le CTA al plurale', () => {
    expect(alPlurale('Chiamami per una prima visita')).toBe('Chiamaci per una prima visita');
    expect(alPlurale('Scrivimi su WhatsApp')).toBe('Scrivici su WhatsApp');
    expect(alPlurale('Vieni a trovarmi nel mio studio')).toBe('Vieni a trovarci nel nostro studio');
    expect(alPlurale('Prenota la tua visita')).toBe('Prenota la tua visita');
  });
});

import { linkDelSito, pagineDaLeggere, whatsappDalHtml, testoTestataPiede, vociDelMenu } from '../datiDelSito';

describe('lettura del sito oltre la home', () => {
  const base = 'https://www.studio-prova.example/';
  const html = `
    <header><nav>
      <a href="/">Home</a>
      <a href="/servizi/">Servizi</a>
      <a href="/servizi/visita-fisiatrica/">Visita fisiatrica</a>
      <a href="https://studio-prova.example/servizi/visita-ortopedica">Visita ortopedica</a>
      <a href="/chi-siamo">Chi siamo</a>
      <a href="/contatti#mappa">Contatti</a>
      <a href="/privacy-policy">Privacy</a>
      <a href="/blog/postura">Blog</a>
      <a href="https://altro-sito.example/servizi">Partner</a>
      <a href="/listino.pdf">Listino</a>
    </nav>Via delle Prove 12, 65100 Collinara</header>
    <main><p>Benvenuti</p><a href="https://wa.me/393331234567">Scrivici su WhatsApp</a></main>
    <footer>Orari: lun-ven 9:00-19:00 · Tel. 085 1234567</footer>`;

  it('tiene solo i link dello stesso sito, senza doppioni né file', () => {
    const l = linkDelSito(html, base).map((x) => x.url);
    expect(l).toContain('https://www.studio-prova.example/servizi/');
    expect(l).toContain('https://studio-prova.example/servizi/visita-ortopedica');
    expect(l.some((u) => u.includes('altro-sito'))).toBe(false);
    expect(l.some((u) => u.endsWith('.pdf'))).toBe(false);
    expect(l.filter((u) => u.includes('contatti'))).toHaveLength(1);
  });

  it('sceglie le pagine dei servizi (prima l\'elenco) e una dei contatti, mai privacy o blog', () => {
    const p = pagineDaLeggere(linkDelSito(html, base), base, 4);
    expect(p[0]).toBe('https://www.studio-prova.example/servizi/');
    expect(p).toHaveLength(4);
    expect(p.slice(1, 3).every((u) => u.includes('/servizi/visita-'))).toBe(true);
    expect(p[3]).toMatch(/chi-siamo|contatti/);
    expect(p.some((u) => /privacy|blog/.test(u))).toBe(false);
  });

  it('WhatsApp, testata e piè di pagina, voci del menu', () => {
    expect(whatsappDalHtml(html)).toEqual({ numero: '393331234567', presente: true });
    expect(whatsappDalHtml('<a href="https://api.whatsapp.com/send?phone=+393401112222&text=ciao">x</a>').numero).toBe('393401112222');
    expect(whatsappDalHtml('<p>niente</p>').presente).toBe(false);
    const tp = testoTestataPiede(html);
    expect(tp).toContain('Via delle Prove 12');
    expect(tp).toContain('Orari: lun-ven 9:00-19:00');
    expect(vociDelMenu(linkDelSito(html, base))).toEqual(expect.arrayContaining(['Servizi', 'Visita fisiatrica', 'Visita ortopedica', 'Contatti']));
    expect(vociDelMenu(linkDelSito(html, base))).not.toContain('Home');
  });

  it('i contatti letti da testata e piè di pagina finiscono nei fatti', () => {
    const c = contattiDalSito({ contattiTesto: testoTestataPiede(html), whatsapp: whatsappDalHtml(html).numero });
    expect(c.indirizzo).toBe('Via delle Prove 12, 65100 Collinara');
    expect(c.whatsapp).toBe('333 123 4567');
    expect(c.telefono).toBe('085 1234567');
    expect(c.orari).toBe('lun-ven 9:00-19:00');
  });
});
