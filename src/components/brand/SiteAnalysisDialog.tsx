// Risultato dell'analisi di un sito: per ogni voce mostra il valore attuale e
// quello trovato, e l'utente spunta cosa portare nel Brand Kit.
// Niente viene salvato qui: i dati scelti vanno nel modulo, e si salvano
// solo con "Salva modifiche" (che prima conserva una versione).
//
// Revisione v6 (03/12/2026): ci sono anche logo, persona, città e fatti dello
// studio; i valori si leggono interi (prima si troncavano coi puntini); le
// frasi riscritte o da riscrivere sono segnate in giallo sotto ogni voce.
import React, { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { ArrowRight } from 'lucide-react';
import type { BrandProfile } from '@/types/brand';
import { vociDelConfronto, vociSoloRiformulate, modificheDalleVoci, conLaSede, sedeDelKit, ETICHETTA_PERSONA, type SiteAnalysis, type ChiaveVoce, type VoceConfronto } from '@/lib/analisiSito';
import SceltaSede from '@/components/brand/SceltaSede';

const HEX = /^#[0-9a-f]{6}$/i;

interface Props {
  result: SiteAnalysis | null;
  current: BrandProfile;
  onCancel: () => void;
  /** Applica al modulo le voci scelte. */
  onApply: (patch: Partial<BrandProfile>, chosen: string[], chiavi: ChiaveVoce[]) => void;
  /** Riga in cima, sotto il titolo (es. l'avviso degli studi con più professioni). */
  avviso?: React.ReactNode;
}

const Swatches: React.FC<{ colors: string[] }> = ({ colors }) => (
  <span className="inline-flex gap-1">
    {colors.map((c, i) => (
      <span key={i} title={c || 'non trovato'} style={{ width: 18, height: 18, borderRadius: 5, backgroundColor: HEX.test(c) ? c : 'transparent', border: HEX.test(c) ? '1px solid var(--line)' : '1px dashed var(--line)', display: 'inline-block' }} />
    ))}
  </span>
);

const Logo: React.FC<{ url: string; alt: string }> = ({ url, alt }) => (
  url
    ? <img src={url} alt={alt} style={{ width: 56, height: 56, objectFit: 'contain', borderRadius: 8, border: '1px solid var(--line)', backgroundColor: 'var(--bg)' }} />
    : <span className="inline-flex items-center justify-center text-[10px]" style={{ width: 56, height: 56, borderRadius: 8, border: '1px dashed var(--line)', color: 'var(--ink3)' }}>nessuno</span>
);

/** Il valore intero: le liste una voce per riga, i testi con i loro a capo. */
const Valore: React.FC<{ v: string | string[] }> = ({ v }) => {
  if (Array.isArray(v)) {
    if (v.length === 0) return <span>—</span>;
    return <ul className="list-disc pl-4 space-y-0.5">{v.map((x, i) => <li key={i}>{x}</li>)}</ul>;
  }
  return <span style={{ whiteSpace: 'pre-wrap' }}>{v || '—'}</span>;
};

const ConfrontoVoce: React.FC<{ voce: VoceConfronto }> = ({ voce }) => {
  if (voce.chiave === 'colori') {
    return <div className="flex items-center gap-2"><Swatches colors={voce.ora as string[]} /><ArrowRight className="h-3.5 w-3.5" style={{ color: 'var(--ink3)' }} /><Swatches colors={voce.dalSito as string[]} /></div>;
  }
  if (voce.chiave === 'logo') {
    return <div className="flex items-center gap-2"><Logo url={voce.ora as string} alt="Logo di adesso" /><ArrowRight className="h-3.5 w-3.5" style={{ color: 'var(--ink3)' }} /><Logo url={voce.dalSito as string} alt="Logo del sito" /></div>;
  }
  const persona = (v: string | string[]) => (typeof v === 'string' && (v === 'io' || v === 'noi') ? ETICHETTA_PERSONA[v] : v);
  const ora = voce.chiave === 'persona' ? persona(voce.ora) : voce.ora;
  const dalSito = voce.chiave === 'persona' ? persona(voce.dalSito) : voce.dalSito;
  return (
    <div className="text-[12px] space-y-1.5" style={{ overflowWrap: 'anywhere' }}>
      <div style={{ color: 'var(--ink3)' }}><span className="font-semibold">Ora:</span> <Valore v={ora} /></div>
      <div style={{ color: 'var(--ink)' }}><span className="font-semibold">Dal sito:</span> <Valore v={dalSito} /></div>
    </div>
  );
};

const SiteAnalysisDialog: React.FC<Props> = ({ result: letto, current, onCancel, onApply, avviso }) => {
  // Catene e centri con più sedi (19/12/2026): si parte dalla sede della città
  // già nel Kit, o da quella che la pagina indica; poi vale la scelta fatta qui.
  const proposta = useMemo(() => sedeDelKit(letto, current.citta), [letto, current.citta]);
  const [sceltaSede, setSceltaSede] = useState<{ valore: number | null } | null>(null);
  const sede = sceltaSede ? sceltaSede.valore : proposta;
  const result = useMemo(() => (letto ? conLaSede(letto, sede) : null), [letto, sede]);

  const available = useMemo(() => vociDelConfronto(result, current), [result, current]);
  // Revisione v7: voci che il sito dice come il Kit, con altre parole.
  const riformulate = useMemo(() => vociSoloRiformulate(result, current), [result, current]);

  const [checked, setChecked] = useState<Partial<Record<ChiaveVoce, boolean>>>({});
  useEffect(() => {
    // Nessuna spunta già messa (note revisione v4, 27/11/2026): con Colori
    // preselezionato chi confermava senza leggere si ritrovava la palette
    // cambiata. Si sceglie voce per voce, oppure «Seleziona tutto».
    setChecked({});
    setSceltaSede(null);
  }, [letto]);

  if (!result) return null;
  const chosen = available.filter(({ chiave }) => checked[chiave]);

  const apply = () => {
    const chiavi = chosen.map((v) => v.chiave);
    onApply(modificheDalleVoci(result, current, chiavi), chosen.map((v) => v.etichetta), chiavi);
  };

  return (
    <Dialog open={!!result} onOpenChange={(o) => { if (!o) onCancel(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
        <DialogHeader>
          <DialogTitle style={{ color: 'var(--ink)', fontWeight: 800 }}>Cosa ho trovato su {result.url.replace(/^https?:\/\//, '')}</DialogTitle>
          <DialogDescription style={{ color: 'var(--ink3)' }}>
            Spunta cosa portare nel Brand Kit: niente è già spuntato. Niente viene salvato finché non premi "Salva modifiche", e la versione attuale resta nello storico.
            Le promesse e i vanti del sito sono segnati in giallo sotto ogni voce: nelle liste li ho già riscritti, nei testi la frase intera te la riscrivo nel Brand Kit.
          </DialogDescription>
        </DialogHeader>

        {avviso}

        <SceltaSede sedi={result.sedi} scelta={sede} onScelta={(i) => setSceltaSede({ valore: i })} nome="sede-nella-finestra" />

        {result.siteColors.length === 0 && (
          <p className="text-[11px] p-2 rounded-lg" style={{ backgroundColor: 'rgba(245,158,11,0.1)', color: '#b45309' }}>
            Il sito non permette di leggerne la grafica: i colori non sono stati trovati e restano quelli attuali.
          </p>
        )}

        {riformulate.length > 0 && (
          <p className="text-[11px]" style={{ color: 'var(--ink3)' }} data-testid="voci-riformulate">
            {riformulate.join(', ')}: il sito dice le stesse cose del Brand Kit, con altre parole. Non te {riformulate.length === 1 ? 'la' : 'le'} ripropongo.
          </p>
        )}

        {available.length === 0 ? (
          <p className="text-[13px] py-4 text-center" style={{ color: 'var(--ink2)' }}>Nessuna differenza rispetto al Brand Kit attuale.</p>
        ) : (
          <div className="space-y-2" data-testid="analysis-sections">
            <div className="flex justify-end gap-3 text-[11px]">
              <button type="button" onClick={() => setChecked(Object.fromEntries(available.map(({ chiave }) => [chiave, true])))} style={{ color: 'var(--viola)', background: 'transparent', border: 'none', cursor: 'pointer' }}>Seleziona tutto</button>
              <button type="button" onClick={() => setChecked({})} style={{ color: 'var(--ink3)', background: 'transparent', border: 'none', cursor: 'pointer' }}>Nessuno</button>
            </div>
            {available.map((voce) => {
              const informativa = voce.chiave === 'persona' || voce.chiave === 'fatti_studio';
              return (
                <label key={voce.chiave} className="flex gap-3 p-3 rounded-xl cursor-pointer" data-section={voce.chiave}
                  style={{ border: checked[voce.chiave] ? '1.5px solid var(--viola)' : '1px solid var(--line)', backgroundColor: checked[voce.chiave] ? 'var(--viola-dim)' : 'var(--bg)' }}>
                  <input type="checkbox" checked={!!checked[voce.chiave]} onChange={(e) => setChecked((c) => ({ ...c, [voce.chiave]: e.target.checked }))} className="mt-1 h-4 w-4 flex-shrink-0" aria-label={voce.etichetta} />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="text-[11px] font-black uppercase" style={{ color: 'var(--ink2)', letterSpacing: '0.5px' }}>{voce.etichetta}</div>
                    <ConfrontoVoce voce={voce} />
                    {voce.note.length > 0 && (
                      <ul className="text-[11px] space-y-1 rounded-lg p-2" data-testid={`note-${voce.chiave}`}
                        style={{ backgroundColor: informativa ? 'var(--surface)' : 'rgba(245,158,11,0.12)', color: informativa ? 'var(--ink2)' : '#92400e' }}>
                        {voce.note.map((n, i) => <li key={i}>{n}</li>)}
                      </ul>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row gap-2 pt-2">
          <button type="button" onClick={onCancel}
            className="flex-1 text-[12px] font-bold uppercase py-3 rounded-xl"
            style={{ backgroundColor: 'transparent', color: 'var(--ink2)', border: '1px solid var(--line)', cursor: 'pointer' }}>
            Annulla
          </button>
          <button type="button" onClick={apply} disabled={chosen.length === 0}
            className="flex-1 text-white text-[12px] font-black uppercase py-3 rounded-xl disabled:opacity-40"
            style={{ backgroundColor: 'var(--rosa)', border: 'none', cursor: 'pointer' }}>
            Porta nel Brand Kit ({chosen.length})
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SiteAnalysisDialog;
