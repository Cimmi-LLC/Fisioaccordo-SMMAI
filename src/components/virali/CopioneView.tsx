import React, { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Copy, Smartphone, Clapperboard } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  applicaAlCopione, conVociInPiu, copioneDaLeggere, ripulisciCopione, senzaNomiDiCampo, testoPerSemaforo, vociDelCopione, vociFormaDelCopione,
  vociParlatoDelCopione,
  type Copione,
} from '@/lib/brand/virali';
import { testoDelKit } from '@/lib/brand/ideeSicure';
import { brandSanitario, semaforoDelBrand } from '@/lib/semaforoBrand';
import { SemaforoPannello, TestataSemaforo, useControlloSemaforo } from '@/components/semaforo/Semaforo';
import TestoMarkdown, { InlineMarkdown } from '@/components/TestoMarkdown';
import { caricaArchivioBrand } from '@/lib/storieCarica';
import { unisciUltimi } from '@/lib/storieUltimi';
import type { ContenutoPrecedente } from '@/lib/brand/semaforo';
import { senzaMarkdown } from '@/lib/testoMarkdown';
import type { BrandProfile } from '@/types/brand';

// I mattoncini arrivano dal modello coi nomi del metodo («topic», «hook»…):
// a schermo si scrivono in italiano.
const MATTONCINI: Record<string, string> = {
  topic: 'l\'argomento', hook: 'la frase d\'apertura', cta: 'l\'invito finale', format: 'il format',
  contrarian_take: 'la tesi controcorrente', 'contrarian take': 'la tesi controcorrente', seed: 'l\'idea di partenza',
  struttura: 'la struttura', layout: 'l\'impaginazione',
};
const nomeMattoncino = (m: string) => MATTONCINI[m.trim().toLowerCase()] || m;

const Blocco: React.FC<{ titolo: string; children: React.ReactNode }> = ({ titolo, children }) => (
  <div>
    <div className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: 'var(--ink3)' }}>{titolo}</div>
    <div className="text-sm leading-relaxed" style={{ color: 'var(--ink)' }}>{children}</div>
  </div>
);

/** Anche i copioni salvati prima del 01/12/2026: nessun nome di campo a schermo. */
function normalizzato(c: Copione): Copione {
  return {
    ...c,
    testo_in_alto: senzaNomiDiCampo(c.testo_in_alto),
    hook_visivo: senzaNomiDiCampo(c.hook_visivo),
    frasi: c.frasi.map(senzaNomiDiCampo),
    testi_a_schermo: c.testi_a_schermo.map((t) => ({ ...t, testo: senzaNomiDiCampo(t.testo) })),
    come_girarlo: c.come_girarlo.map(senzaNomiDiCampo),
    cosa_serve: c.cosa_serve.map(senzaNomiDiCampo),
    lead_magnet: senzaNomiDiCampo(c.lead_magnet),
  };
}

/**
 * Il copione di «Duplica questo video» con il semaforo comune sotto (note
 * revisione v5, 02/12/2026: il riquadro «Da rivedere prima di registrare» non
 * compariva mai). Il semaforo si calcola sul testo che c'è adesso: le frasi si
 * correggono con un clic e «Copia» passa dal controllo, come nei reel.
 */
const CopioneView: React.FC<{ copione: Copione; brand?: Partial<BrandProfile> | null; brandId?: string | null }> = ({ copione: originale, brand = null, brandId = null }) => {
  const { toast } = useToast();
  const { controlla, dialogo } = useControlloSemaforo();
  // Durata dalle parole dette, intercalari dell'originale e «se seguirai
  // questo profilo» tolti anche dai copioni salvati prima.
  const pulito = useMemo(() => ripulisciCopione(normalizzato(originale)), [originale]);
  const [copione, setCopione] = useState<Copione>(pulito);
  useEffect(() => { setCopione(pulito); }, [pulito]);
  const corretto = copione !== pulito;

  // Rev8 (note v6): «Già detto» guarda tutto l'archivio del brand (post,
  // storie, reel, copioni). Il copione stesso è già salvato: non si confronta
  // con sé.
  const [archivio, setArchivio] = useState<Awaited<ReturnType<typeof caricaArchivioBrand>> | null>(null);
  useEffect(() => {
    let vivo = true;
    setArchivio(null);
    if (!brandId) return undefined;
    caricaArchivioBrand(brandId, { conStorie: true }).then((a) => { if (vivo) setArchivio(a); }).catch(() => {});
    return () => { vivo = false; };
  }, [brandId]);
  const ultimi = useMemo<ContenutoPrecedente[]>(() => {
    if (!archivio) return [];
    const altri = (archivio.copioni || []).filter((r) => {
      const c = (r as { copione?: Partial<Copione> } | null)?.copione;
      return !(c && [originale, pulito].some((x) => c.hook_parlato === x.hook_parlato && c.titolo === x.titolo));
    });
    return unisciUltimi(archivio.storico as never, (archivio.storie || []) as never, archivio.reel as never, { copioni: altri as never });
  }, [archivio, originale, pulito]);

  const testo = useMemo(() => testoPerSemaforo(copione), [copione]);
  const righe = useMemo(() => conVociInPiu(
    semaforoDelBrand(testo, brand, {
      oggi: new Date(),
      ...(copione.argomento ? { richiesta: copione.argomento } : { senzaRichiesta: true }),
      ultimi,
      nuovo: { titolo: copione.argomento || copione.titolo, gancio: copione.hook_parlato || copione.frasi[0] || null, cta: copione.cta || null, formato: 'copione' },
      // Rev8: una sola CTA, nella riga «Durata e forma». Revisione v7: anche
      // «voi», studio al singolare col Kit al plurale, telefono detto a voce,
      // sequenza annunciata senza i passi.
      forma: [
        ...vociFormaDelCopione(copione),
        ...vociParlatoDelCopione(copione, { persona: (brand as { persona_scrittura?: string | null } | null | undefined)?.persona_scrittura }),
      ],
    }),
    // Revisione v6: anche qui la cautela segue la regola dei reel (ogni gesto
    // chiesto al paziente), solo per i profili sanitari come il semaforo.
    vociDelCopione(copione, { kit: brand ? testoDelKit(brand as never) : undefined, sanitario: brandSanitario(brand) }),
  ), [testo, brand, copione, ultimi]);

  const copia = async (testoDaCopiare: string, cosa: string) => {
    try {
      // Negli appunti senza asterischi: Instagram non legge il markdown.
      await navigator.clipboard.writeText(senzaMarkdown(testoDaCopiare));
      toast({ title: `${cosa} copiato` });
    } catch {
      toast({ title: 'Copia non riuscita', description: 'Seleziona il testo e copialo a mano.', variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-4">
      {/* Revisione 16 (note v9): «Tema da medico: fallo leggere al medico…» in testa al copione. */}
      <TestataSemaforo righe={righe} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-lg font-black" style={{ color: 'var(--ink)' }}><InlineMarkdown testo={copione.titolo} /></span>
        <Badge variant="outline">{copione.tipo === 'esatta' ? 'Copia esatta' : 'Copia vicina'}</Badge>
        {copione.durata_stimata_s ? (
          <Badge variant="outline" title="Calcolata dalle parole del copione, a 2,5 parole al secondo">
            circa {Math.round(copione.durata_stimata_s)} secondi detti
          </Badge>
        ) : null}
      </div>

      <div
        className="rounded-xl p-3 flex items-start gap-2 text-sm"
        style={{
          backgroundColor: copione.semplice ? 'var(--viola-dim)' : 'rgba(245,158,11,0.12)',
          border: copione.semplice ? 'none' : '1px solid rgba(245,158,11,0.45)',
          color: 'var(--ink)',
        }}
      >
        {copione.semplice ? <Smartphone className="h-4 w-4 mt-0.5 shrink-0" /> : <Clapperboard className="h-4 w-4 mt-0.5 shrink-0" style={{ color: '#b45309' }} />}
        <span>
          {copione.semplice
            ? 'Semplice: lo registri da solo col telefono, parlando in camera.'
            : <>
                <span className="font-bold">Attenzione ai mezzi:</span> il video originale usa cose che potresti non avere:{' '}
                <InlineMarkdown testo={copione.cosa_serve.join(', ') || 'più del solo telefono'} />. In «Come girarlo» trovi l'alternativa realistica.
              </>}
        </span>
      </div>

      {copione.mattoncini_cambiati.length > 0 && (
        <Blocco titolo="Cosa cambia rispetto all'originale"><InlineMarkdown testo={copione.mattoncini_cambiati.map(nomeMattoncino).join(', ')} /></Blocco>
      )}
      <Blocco titolo="Testo in alto (primi secondi)">
        <span className="font-bold"><InlineMarkdown testo={copione.testo_in_alto} /></span>
      </Blocco>
      <Blocco titolo="Cosa si vede nei primi 3 secondi"><InlineMarkdown testo={copione.hook_visivo} /></Blocco>
      <Blocco titolo="Cosa dici, una frase per riga">
        <ol className="list-decimal pl-5 space-y-1">
          {copione.frasi.map((f, i) => <li key={i}><InlineMarkdown testo={f} /></li>)}
        </ol>
      </Blocco>
      {copione.parola_chiave && (
        <Blocco titolo="Chi commenta riceve">
          Parola da commentare: <span className="font-bold">{copione.parola_chiave}</span>
          {copione.lead_magnet ? <> · <InlineMarkdown testo={copione.lead_magnet} /></> : null}
        </Blocco>
      )}
      {copione.testi_a_schermo.length > 0 && (
        <Blocco titolo="Testi a schermo">
          <ul className="space-y-1">
            {copione.testi_a_schermo.map((t, i) => <li key={i}><span style={{ color: 'var(--ink3)' }}>{t.quando}</span> · <InlineMarkdown testo={t.testo} /></li>)}
          </ul>
        </Blocco>
      )}
      {copione.come_girarlo.length > 0 && (
        <Blocco titolo="Come girarlo">
          <ul className="list-disc pl-5 space-y-1">{copione.come_girarlo.map((c, i) => <li key={i}><InlineMarkdown testo={c} /></li>)}</ul>
        </Blocco>
      )}
      {copione.didascalia && <Blocco titolo="Didascalia"><TestoMarkdown testo={copione.didascalia} /></Blocco>}

      <SemaforoPannello
        righe={righe}
        testo={testo}
        onCambiaTesto={(nuovo) => setCopione((c) => applicaAlCopione(c, nuovo))}
        brandId={brandId}
        titolo="Semaforo prima di registrare"
      />
      {corretto && (
        <p className="text-xs" style={{ color: 'var(--ink3)' }}>
          Le correzioni fatte qui valgono in questa pagina: copia il copione adesso. Nell'archivio resta il copione com'era stato scritto.
        </p>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        <Button size="sm" onClick={() => controlla('copiare', () => righe, () => { void copia(copioneDaLeggere(copione), 'Copione'); })}>
          <Copy className="h-4 w-4 mr-1" aria-hidden="true" /> Copia il copione
        </Button>
        {copione.didascalia && (
          <Button size="sm" variant="outline" onClick={() => controlla('copiare', () => righe, () => { void copia(copione.didascalia, 'Didascalia'); })}>
            <Copy className="h-4 w-4 mr-1" aria-hidden="true" /> Copia la didascalia
          </Button>
        )}
      </div>
      {dialogo}
    </div>
  );
};

export default CopioneView;
