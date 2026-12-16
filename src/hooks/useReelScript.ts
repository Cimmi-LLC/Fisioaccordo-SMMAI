import { useState, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { invocaFunzione } from '@/lib/invocaFunzione';
import { nuovoGruppo } from '@/lib/codaGenerazioni';
import { useToast } from '@/hooks/use-toast';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { messaggioErrore } from '@/lib/errors';
import { fraseScriptInArchivio, fraseScriptNonUsciti, fraseScriptNonUscitiBreve } from '@/lib/frasiScript';
import { archiveContent } from '@/services/archiveService';
import {
  avvisiConRichiesta, pezziDelloScript, scriptDaRiprovare, temaDiVisitaOEsame, testoReelPerArchivio,
  titoliDiversi, type AngoloReel, type PezziScript,
} from '@/lib/brand/copioneReel';
import { avvisiRipetizioni, lottoRiscritto, lottoSenzaRipetizioni } from '@/lib/brand/lottoReel';
import { brandSanitario } from '@/lib/semaforoBrand';
import type { ContenutoPrecedente } from '@/lib/brand/semaforo';
import type { DomandaReel, ReelScript } from '@/types/reel';

type Durata = 30 | 45 | 60;
export type FaseReel = 'angoli' | 'script' | 'riprova' | 'doppioni' | 'salvataggio' | null;

/**
 * Le chiamate di un lotto, angoli e nuovi tentativi compresi: la funzione ne
 * accetta 25 al minuto, e oltre risponde «troppe richieste».
 */
const CHIAMATE_PER_LOTTO = 24;

interface Richiesta { topic: string; qty: number; durata: Durata }

/**
 * Pezzi da non ripetere, presi dagli angoli scelti. Revisione v7: con l'idea
 * dell'angolo, da non contraddire. Prova dal vivo dell'08/12/2026: con il suo
 * «perché succede», da non usare negli altri script.
 */
function pezziDaAngolo(a: AngoloReel): PezziScript {
  return { gancio: a.gancio, azione: a.azione, cta: a.parola_cta ? `scrivi ${a.parola_cta} nei commenti` : '', tesi: a.idea || a.titolo || '', perche: a.perche || '', titolo: a.titolo || '', paragone: a.immagine || '' };
}

export const useReelScript = () => {
  const { toast } = useToast();
  const { activeBrandId, activeBrand } = useActiveBrand();
  const [scripts, setScripts] = useState<ReelScript[]>([]);
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [fase, setFase] = useState<FaseReel>(null);
  const [avvisi, setAvvisi] = useState<string[]>([]);
  /**
   * L'errore dell'ultima generazione, che resta sulla pagina finché non si
   * riprova. Revisione v5: «al primo tentativo la pagina è tornata vuota senza
   * messaggio». L'errore stava solo in un toast, che si chiude da solo dopo
   * pochi secondi e viene sostituito dal primo toast che arriva dopo: chi
   * aspettava guardando altrove ritrovava la pagina vuota.
   */
  const [errore, setErrore] = useState<string | null>(null);
  /** Il tema degli script mostrati (per il semaforo: dati chiesti e numeri della richiesta). */
  const [tema, setTema] = useState('');
  /** Gli ultimi script in Archivio, per la riga «Già detto» del semaforo. */
  const [ultimi, setUltimi] = useState<ContenutoPrecedente[]>([]);
  /** Il tema non sembra del mestiere: si aspetta la conferma di chi scrive. */
  const [domandaTema, setDomandaTema] = useState<(DomandaReel & Richiesta) | null>(null);
  /**
   * Revisione v7: quanti script non sono arrivati al primo tentativo e sono
   * stati chiesti di nuovo (la pagina lo dice mentre si aspetta).
   */
  const [riprove, setRiprove] = useState(0);
  const ultimaRichiesta = useRef<Richiesta | null>(null);

  const generateScripts = useCallback(async (topic: string, qty: number = 1, durata: Durata = 45, opz: { confermaTema?: boolean } = {}) => {
    if (!topic.trim()) {
      setErrore('Scrivi di cosa vuoi parlare nel reel, poi genera.');
      toast({ title: 'Scrivi un argomento', variant: 'destructive' });
      return;
    }
    const tema = topic.trim();
    const count = Math.max(1, Math.min(10, qty));
    ultimaRichiesta.current = { topic: tema, qty: count, durata };
    const confermaTema = opz.confermaTema === true;
    setGenerating(true);
    setScripts([]);
    setAvvisi([]);
    setErrore(null);
    setDomandaTema(null);
    setRiprove(0);
    setProgress({ done: 0, total: count });

    // Angoli e copioni sono una generazione sola nella coda della scheda.
    const gruppoReel = nuovoGruppo('reel');
    let chiamate = 0;
    const chiama = async (body: Record<string, unknown>) => {
      chiamate++;
      const { data, error } = await invocaFunzione('generate-reel-script', {
        body: { topic: tema, brandId: activeBrandId, durata, ...body },
      }, { gruppo: gruppoReel, nome: 'Copione del reel' });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    };
    // Revisione v7: uno script vuoto o non letto si chiede di nuovo da solo,
    // fino a `volte` volte (uno da solo: una; nel lotto: due), dicendolo a chi
    // aspetta. Non con le troppe richieste, il tempo scaduto o il tema da
    // confermare (scriptDaRiprovare).
    const chiamaScript = async (corpo: Record<string, unknown>, volte: number): Promise<ReelScript | DomandaReel> => {
      for (let prova = 0; ; prova++) {
        try {
          const data = await chiama(corpo);
          if (data?.codice === 'TEMA_FUORI_MESTIERE' || Array.isArray(data?.sezioni)) return data;
          if (prova >= volte) throw new Error('Lo script è arrivato vuoto anche dopo un nuovo tentativo: riprova tra un minuto.');
        } catch (e) {
          if (prova >= volte || !scriptDaRiprovare(e)) throw e;
          console.warn('[reel] script non arrivato, lo chiedo di nuovo:', e);
        }
        setRiprove((n) => n + 1);
        if (count === 1) setFase('riprova');
      }
    };

    try {
      // 1. Con più script si scelgono prima gli angoli, tutti insieme (come i
      // post multipli): ogni script ha la sua idea, il suo gancio, la sua
      // azione e la sua parola della CTA. Prima cinque su cinque erano uguali.
      let angoli: AngoloReel[] = [];
      let avvisiLotto: string[] = [];
      if (count > 1) {
        setFase('angoli');
        try {
          const r = await chiama({ fase: 'angoli', totale: count, confermaTema });
          if (r?.codice === 'TEMA_FUORI_MESTIERE') {
            setDomandaTema({ ...(r as DomandaReel), topic: tema, qty: count, durata });
            return;
          }
          angoli = Array.isArray(r?.angoli) ? r.angoli : [];
          avvisiLotto = Array.isArray(r?.avvisi) ? r.avvisi : [];
        } catch (e) {
          // Senza angoli si va avanti come prima (tipo di gancio a rotazione).
          console.warn('[reel] angoli non scelti:', e);
        }
      }

      // 2. Uno script per angolo, in parallelo: ognuno sa cosa usano gli altri.
      setFase('script');
      const altriDi = (i: number) => angoli.filter((_, j) => j !== i).map(pezziDaAngolo);
      const promises = Array.from({ length: count }, (_, i) => chiamaScript({
        variante: i,
        totale: count,
        angolo: angoli[i],
        altri: angoli[i] ? altriDi(i) : [],
        // Il tema l'ha già controllato la scelta degli angoli.
        confermaTema: confermaTema || angoli.length > 0,
      }, count === 1 ? 1 : 2).then((data) => {
        setProgress((p) => ({ ...p, done: p.done + 1 }));
        return data;
      }));
      const results = await Promise.allSettled(promises);
      const domanda = results.find((r): r is PromiseFulfilledResult<DomandaReel> =>
        r.status === 'fulfilled' && (r.value as DomandaReel)?.codice === 'TEMA_FUORI_MESTIERE');
      if (domanda) {
        setDomandaTema({ ...domanda.value, topic: tema, qty: count, durata });
        return;
      }
      const lotto = results
        .map((r, i) => (r.status === 'fulfilled' ? { i, s: r.value as ReelScript } : null))
        .filter((x): x is { i: number; s: ReelScript } => !!x && Array.isArray(x.s?.sezioni));
      // Prova dal vivo del 16/12/2026, PR #60: 29 script su 30. Quello che non è
      // arrivato nemmeno al terzo tentativo si chiede ancora una volta da solo,
      // quando gli altri hanno finito.
      for (const [i, r] of results.entries()) {
        if (count === 1 || lotto.length === 0 || r.status !== 'rejected' || !scriptDaRiprovare(r.reason) || chiamate >= CHIAMATE_PER_LOTTO) continue;
        setRiprove((n) => n + 1);
        setFase('riprova');
        try {
          const s = await chiama({
            variante: i, totale: count, angolo: angoli[i], confermaTema: true,
            altri: lotto.map((x) => ({ ...pezziDelloScript(x.s.sezioni, x.s.titolo_reel), perche: angoli[x.i]?.perche || '' })),
          });
          if (Array.isArray(s?.sezioni)) {
            lotto.push({ i, s });
            setProgress((p) => ({ ...p, done: p.done + 1 }));
          }
        } catch (e) {
          console.warn('[reel] script non arrivato nemmeno da solo:', e);
        }
      }
      lotto.sort((a, b) => a.i - b.i);
      if (lotto.length === 0) {
        const primo = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        throw primo?.reason ?? new Error('Non è uscito nessuno script: riprova tra poco.');
      }

      // 3. Controllo dopo: se due script hanno gancio, azione o chiusura quasi
      // uguali, o se uno smentisce un altro (revisione v7: «il cuscino non
      // c'entra» contro «la scelta del cuscino»), quello che viene dopo si
      // riscrive una volta, con le tesi degli altri da non contraddire.
      // Prova delle dieci generazioni (10/12/2026): anche il titolo e la cosa
      // da portare alla visita («Come si svolge l'ecografia» tre volte).
      // Prova degli 80 script (16/12/2026): in 5 lotti su 10 restava un
      // doppione. Ora i giri sono due, e una riscrittura si tiene se ripete
      // meno cose di prima (lottoRiscritto).
      const riscritti = await lottoRiscritto(lotto.map((x) => x.s), {
        restano: () => CHIAMATE_PER_LOTTO - chiamate,
        suInizio: () => setFase('doppioni'),
        riscrivi: (indice, altri, perche) => chiama({
          variante: lotto[indice].i,
          totale: count,
          angolo: angoli[lotto[indice].i],
          // Con il «perché» del loro angolo: la riscrittura non spiega come loro.
          altri: altri.map((x) => ({ ...pezziDelloScript(x.script.sezioni, x.script.titolo_reel), perche: angoli[lotto[x.indice].i]?.perche || '' })),
          confermaTema: true,
          rifai: true,
          // PR #61: «racconta la stessa cosa di «…»» chiede un altro argomento, non altre parole.
          motivi: perche,
        }) as Promise<ReelScript>,
      });

      // Parola da commentare e cosa da portare ancora doppie: si sistemano
      // qui, senza il modello. Quello che resta si dice a chi registra.
      const senzaRipetizioni = lottoSenzaRipetizioni(riscritti, {
        parole: lotto.map((x) => angoli[x.i]?.parola_cta),
        visita: temaDiVisitaOEsame(tema),
        durata,
        // Prova dal vivo del 16/12/2026: la stessa chiusura in tutto il lotto.
        io: activeBrand?.persona_scrittura !== 'noi',
        ultime: riscritti.find((s) => Array.isArray(s.ultimi))?.ultimi?.map((u) => u.cta),
      });
      lotto.forEach((x, k) => { x.s = senzaRipetizioni[k]; });

      // Titoli diversi anche in Archivio: un titolo quasi uguale a uno di
      // prima prende la prima frase del suo gancio.
      const titoli = titoliDiversi(lotto.map((x) => ({ titolo: x.s.titolo_reel, gancio: pezziDelloScript(x.s.sezioni).gancio })));
      const finiti = lotto.map((x, k) => (titoli[k] && titoli[k] !== x.s.titolo_reel ? { ...x.s, titolo_reel: titoli[k] } : x.s));
      const falliti = count - finiti.length;
      setScripts(finiti);
      setTema(tema);
      setUltimi(finiti.find((s) => Array.isArray(s.ultimi))?.ultimi || []);
      // Revisione v7: «Ho riscritto la tua richiesta: …» quando la richiesta
      // è stata cambiata, anche se il server non l'ha mandata.
      setAvvisi(avvisiConRichiesta([
        ...avvisiLotto,
        ...finiti.flatMap((s) => s.avvisi || []),
        ...avvisiRipetizioni(finiti),
        ...(falliti > 0 ? [fraseScriptNonUsciti(falliti, count)] : []),
      ], tema, brandSanitario(activeBrand)));

      // 4. Si salvano in Archivio (scheda «Non pubblicato», etichetta Reel):
      // prima cambiando pagina si perdevano.
      setFase('salvataggio');
      const salvati = await Promise.all(finiti.map((s) => archiveContent({
        kind: 'reel',
        brandId: activeBrandId,
        title: s.titolo_reel || tema,
        topic: tema,
        contentText: testoReelPerArchivio(s),
      })));
      const nonSalvati = salvati.filter((id) => !id).length;

      toast({
        title: finiti.length === 1 ? 'Script pronto' : `${finiti.length} script pronti`,
        description: [
          fraseScriptInArchivio(finiti.length, nonSalvati),
          fraseScriptNonUscitiBreve(falliti),
        ].filter(Boolean).join(' '),
      });
    } catch (err: unknown) {
      const msg = messaggioErrore(err);
      setErrore(msg);
      toast({ title: 'Script non generati', description: msg, variant: 'destructive' });
    } finally {
      setGenerating(false);
      setFase(null);
    }
  }, [toast, activeBrandId, activeBrand]);

  /** Il tema fuori mestiere va bene lo stesso: si genera. */
  const confermaTema = useCallback(() => {
    const d = domandaTema;
    setDomandaTema(null);
    if (d) generateScripts(d.topic, d.qty, d.durata, { confermaTema: true });
  }, [domandaTema, generateScripts]);

  const annullaTema = useCallback(() => setDomandaTema(null), []);

  /** Lo script corretto dal semaforo (una frase usata o riscritta con un clic). */
  const aggiornaScript = useCallback((index: number, nuovo: ReelScript) => {
    setScripts((lista) => lista.map((s, i) => (i === index ? nuovo : s)));
  }, []);

  // Backwards-compat alias (single script)
  const generateScript = useCallback(async (topic: string) => {
    await generateScripts(topic, 1);
  }, [generateScripts]);

  const copyScript = useCallback(async (index: number = 0) => {
    const s = scripts[index];
    if (!s) return;
    // Copione da registrare: parlato e, sotto ogni pezzo, il testo a schermo.
    const testo = (s.sezioni || []).some(x => x.testo_a_schermo)
      ? s.sezioni.map(x => `${x.testo}${x.testo_a_schermo ? `\n[A SCHERMO: ${x.testo_a_schermo}]` : ''}`).join('\n\n')
      : s.script_completo;
    try {
      await navigator.clipboard.writeText(testo);
      toast({ title: 'Script copiato' });
    } catch (e) {
      toast({ title: 'Copia non riuscita', description: messaggioErrore(e), variant: 'destructive' });
    }
  }, [scripts, toast]);

  const copyCaption = useCallback(async (index: number = 0) => {
    const s = scripts[index];
    if (!s) return;
    const text = s.caption_instagram + '\n\n' + s.hashtag_suggeriti.map(h => '#' + h.replace(/^#+/, '').toLowerCase()).join(' ');
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: 'Caption copiata' });
    } catch (e) {
      toast({ title: 'Copia non riuscita', description: messaggioErrore(e), variant: 'destructive' });
    }
  }, [scripts, toast]);

  return {
    scripts,
    script: scripts[0] || null,  // backwards-compat
    generating,
    progress,
    fase,
    riprove,
    avvisi,
    errore,
    tema,
    ultimi,
    activeBrand,
    activeBrandId,
    aggiornaScript,
    domandaTema,
    confermaTema,
    annullaTema,
    generateScript,
    generateScripts,
    copyScript,
    copyCaption,
  };
};
