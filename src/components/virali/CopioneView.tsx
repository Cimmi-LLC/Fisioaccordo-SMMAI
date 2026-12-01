import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Copy, Smartphone, Clapperboard } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { copioneDaLeggere, durataDalleFrasi, senzaNomiDiCampo, type Copione } from '@/lib/brand/virali';
import DaRivedere from '@/components/DaRivedere';
import TestoMarkdown, { InlineMarkdown } from '@/components/TestoMarkdown';
import { senzaMarkdown } from '@/lib/testoMarkdown';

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

const CopioneView: React.FC<{ copione: Copione }> = ({ copione: originale }) => {
  const { toast } = useToast();
  // Anche i copioni salvati prima del 01/12/2026: durata dalle parole dette
  // (non quella dell'originale) e nessun nome di campo a schermo.
  const copione: Copione = {
    ...originale,
    testo_in_alto: senzaNomiDiCampo(originale.testo_in_alto),
    hook_visivo: senzaNomiDiCampo(originale.hook_visivo),
    frasi: originale.frasi.map(senzaNomiDiCampo),
    testi_a_schermo: originale.testi_a_schermo.map((t) => ({ ...t, testo: senzaNomiDiCampo(t.testo) })),
    come_girarlo: originale.come_girarlo.map(senzaNomiDiCampo),
    cosa_serve: originale.cosa_serve.map(senzaNomiDiCampo),
    lead_magnet: senzaNomiDiCampo(originale.lead_magnet),
    durata_stimata_s: durataDalleFrasi(originale.frasi),
  };
  const copia = async (testo: string, cosa: string) => {
    try {
      // Negli appunti senza asterischi: Instagram non legge il markdown.
      await navigator.clipboard.writeText(senzaMarkdown(testo));
      toast({ title: `${cosa} copiato` });
    } catch {
      toast({ title: 'Copia non riuscita', description: 'Seleziona il testo e copialo a mano.', variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-4">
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

      <DaRivedere voci={copione.da_rivedere} quando="registrare" />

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

      <div className="flex flex-wrap gap-2 pt-1">
        <Button size="sm" onClick={() => copia(copioneDaLeggere(copione), 'Copione')}>
          <Copy className="h-4 w-4 mr-1" aria-hidden="true" /> Copia il copione
        </Button>
        {copione.didascalia && (
          <Button size="sm" variant="outline" onClick={() => copia(copione.didascalia, 'Didascalia')}>
            <Copy className="h-4 w-4 mr-1" aria-hidden="true" /> Copia la didascalia
          </Button>
        )}
      </div>
    </div>
  );
};

export default CopioneView;
