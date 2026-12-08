// Prova dal vivo dell'08/12/2026 sera (lotto di 5 reel sulla cervicale, brand
// di prova): due limiti del controllo dei doppioni. Testi di fantasia o
// generati sul brand di prova, nessun dato di terzi (il repo è pubblico).
import { describe, it, expect } from 'vitest';
import { daRiscrivereNelLotto, doppioneDi, gestoDellAzione, pezziDelloScript, sistemaAngoli } from '../copioneReel';
import { FRASE_CAUTELA } from '../semaforo';

const sezioni = (gancio: string, azione: string, cta: string) => [
  { nome: 'GANCIO', testo: gancio },
  { nome: 'RISPOSTA', testo: 'Succede a molte persone.' },
  { nome: 'SPIEGAZIONE', testo: 'Il corpo si adatta a come lo usi durante il giorno.' },
  { nome: 'AZIONE', testo: `${azione} ${FRASE_CAUTELA}` },
  { nome: 'CTA', testo: cta },
];

describe('il gesto dell\'azione, senza la cautela', () => {
  it('toglie la frase fissa e quelle che rimandano al medico', () => {
    expect(gestoDellAzione(`Da seduto, inclina piano l'orecchio verso la spalla. ${FRASE_CAUTELA}`)).toBe('Da seduto, inclina piano l\'orecchio verso la spalla.');
    expect(gestoDellAzione('Ruota piano la testa. Se senti dolore, chiedi al tuo medico.')).toBe('Ruota piano la testa.');
  });

  it('un\'azione senza cautela resta com\'è', () => {
    expect(gestoDellAzione('Alza le spalle verso le orecchie e lasciale cadere.')).toBe('Alza le spalle verso le orecchie e lasciale cadere.');
  });
});

describe('due gesti diversi non sono doppioni per colpa della cautela', () => {
  const uno = pezziDelloScript(sezioni('Ti svegli con il collo rigido?', 'Da seduto, prova a inclinare lentamente l\'orecchio verso la spalla.', 'Scrivimi NOTTE nei commenti.'));
  const cinque = pezziDelloScript(sezioni('Il collo rigido forse non dipende dal cuscino.', 'Osserva il tuo respiro da seduto notando se sollevi le spalle.', 'Scrivimi RESPIRO nei commenti.'));

  it('inclinare l\'orecchio e osservare il respiro sono azioni diverse', () => {
    expect(doppioneDi(cinque, [uno]).filter((p) => p.startsWith('l\'azione'))).toEqual([]);
  });

  it('lo stesso gesto resta un doppione, e il messaggio cita il gesto senza cautela', () => {
    const copia = pezziDelloScript(sezioni('Il collo ti fa male al risveglio?', 'Da seduto, inclina lentamente l\'orecchio verso la spalla.', 'Scrivimi SVEGLIA nei commenti.'));
    const perche = doppioneDi(copia, [uno]).filter((p) => p.startsWith('l\'azione'));
    expect(perche.length).toBe(1);
    expect(perche[0]).not.toContain(FRASE_CAUTELA);
  });

  it('nel lotto: nessuna azione segnata quando i gesti sono diversi', () => {
    const lotto = [uno, cinque];
    const daRifare = daRiscrivereNelLotto(lotto, ['', '']);
    expect(daRifare.flatMap((d) => d.perche).filter((p) => p.startsWith('l\'azione'))).toEqual([]);
  });
});

describe('chiusure: parole diverse da commentare, chiusure diverse', () => {
  const cta = (c: string) => ({ gancio: '', azione: '', cta: c });

  it('«Scrivi SPALLA…» e «Scrivi COLLO…» con la stessa frase intorno non sono doppioni', () => {
    expect(doppioneDi(cta('Scrivi SPALLA nei commenti e ti spiego cosa fare.'), [cta('Scrivi COLLO nei commenti e ti spiego cosa fare.')])).toEqual([]);
    expect(doppioneDi(cta('Scrivimi RESPIRO nei commenti.'), [cta('Scrivimi NOTTE nei commenti.')])).toEqual([]);
  });

  it('la stessa parola resta un doppione', () => {
    expect(doppioneDi(cta('Se ti riconosci, scrivimi NOTTE nei commenti.'), [cta('Scrivimi NOTTE nei commenti e ti spiego cosa guardare.')])).toEqual([
      'la chiusura è la stessa di «Scrivimi NOTTE nei commenti e ti spiego cosa guardare.» (parola NOTTE)',
    ]);
  });

  it('senza parola da commentare si confronta la frase', () => {
    expect(doppioneDi(cta('Salva questo video e mandalo a chi ne ha bisogno.'), [cta('Salva questo video e mandalo a chi ne ha bisogno.')]).length).toBe(1);
  });
});

describe('angoli: la cautela non fa scartare un gesto diverso', () => {
  const angolo = (gancio: string, azione: string, parola: string, perche = '') =>
    ({ tipo_gancio: 'domanda', titolo: gancio, idea: 'Idea', perche, gancio, errore: '', azione: `${azione} ${FRASE_CAUTELA}`, parola_cta: parola });

  it('due gesti corti con la stessa cautela restano due angoli', () => {
    const a = sistemaAngoli({ angoli: [angolo('Ti svegli con il collo rigido?', 'Ruota piano la testa.', 'NOTTE'), angolo('Il collo si blocca davanti al computer?', 'Alza le spalle.', 'SCHERMO')] }, 2);
    expect(a.length).toBe(2);
    expect(a[1].azione).toBe('Alza le spalle.');
  });

  it('il «perché succede» resta, e se ripete quello di un altro angolo si svuota', () => {
    const a = sistemaAngoli({ angoli: [
      angolo('Ti svegli con il collo rigido?', 'Ruota piano la testa.', 'NOTTE', 'i muscoli del collo restano contratti per ore durante la notte'),
      angolo('Il collo si blocca davanti al computer?', 'Alza le spalle.', 'SCHERMO', 'i muscoli del collo restano contratti per ore durante la notte'),
      angolo('Respiri con le spalle?', 'Metti una mano sulla pancia e respira.', 'RESPIRO', 'se respiri poco con la pancia lavorano i muscoli del collo'),
    ] }, 3);
    expect(a.map((x) => x.perche)).toEqual([
      'i muscoli del collo restano contratti per ore durante la notte',
      '',
      'se respiri poco con la pancia lavorano i muscoli del collo',
    ]);
  });
});
