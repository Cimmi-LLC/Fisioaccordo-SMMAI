import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { RotateCcw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { useToast } from '@/hooks/use-toast';
import { useAzioneConAnnulla } from '@/hooks/useAzioneConAnnulla';
import { useContentCache } from '@/contexts/ContentCacheContext';
import { COSA_RESTA, COSA_SI_SVUOTA, chiaviLocali, riepilogoPulizia, svuotaBrand, type ClientePulizia } from '@/services/ricominciaDaCapo';

// «Cambia studio / ricomincia da capo» (note revisione v6, 04/12/2026).
// Conferma con l'elenco di cosa si svuota e cosa resta, poi i 10 secondi
// per annullare (come «Elimina» in Archivio), poi le cancellazioni e il
// riepilogo onesto di cosa è stato tolto e cosa no.

const RicominciaDaCapo: React.FC = () => {
  const { user } = useAuth();
  const { brands, activeBrand, activeBrandId } = useActiveBrand();
  const { toast } = useToast();
  const conAnnulla = useAzioneConAnnulla();
  const { clearCache } = useContentCache();
  const [aperta, setAperta] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const nome = (activeBrand as { nome_business?: string | null } | null)?.nome_business || 'questo studio';
  const piuStudi = (brands?.length || 0) > 1;

  const svuota = async (brandId: string, userId: string) => {
    try {
      const esito = await svuotaBrand(supabase as unknown as ClientePulizia, { userId, brandId, unSoloStudio: !piuStudi });
      for (const k of chiaviLocali(brandId)) {
        try { window.localStorage.removeItem(k); } catch { /* storage bloccato: resta solo la copia locale */ }
      }
      clearCache();
      const r = riepilogoPulizia(esito);
      toast({ title: r.titolo, description: r.testo, variant: r.tuttoBene ? undefined : 'destructive', duration: 12_000 });
    } catch {
      toast({ title: 'Non sono riuscito a svuotare lo studio', description: 'Non è stato tolto niente. Riprova tra poco.', variant: 'destructive' });
    } finally {
      setOccupato(false);
    }
  };

  const conferma = () => {
    setAperta(false);
    if (!activeBrandId || !user?.id) {
      toast({ title: 'Nessuno studio attivo', description: 'Seleziona prima uno studio.', variant: 'destructive' });
      return;
    }
    const brandId = activeBrandId;
    const userId = user.id;
    setOccupato(true);
    conAnnulla({
      titolo: `Svuoto «${nome}» tra 10 secondi`,
      descrizione: 'Hai 10 secondi per annullare. Il Brand Kit resta.',
      esegui: () => svuota(brandId, userId),
      ripristina: () => setOccupato(false),
    });
  };

  return (
    <Card className="panel-card">
      <CardHeader style={{ padding: '22px 24px', borderBottom: '1px solid var(--line)' }}>
        <CardTitle className="flex items-center gap-2" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--ink)' }}>
          <RotateCcw className="h-4 w-4" style={{ color: 'var(--rosa)' }} />
          Ricomincia da capo
        </CardTitle>
      </CardHeader>
      <CardContent style={{ padding: '22px 24px' }}>
        <p className="text-xs mb-3" style={{ color: 'var(--ink3)' }}>
          Hai cambiato studio o vuoi ripartire? Svuoti l&apos;Archivio, lo storico e le ricerche di «{nome}». Il Brand Kit resta com&apos;è.
        </p>
        <button
          type="button"
          onClick={() => setAperta(true)}
          disabled={occupato || !activeBrandId}
          className="inline-flex items-center gap-2 text-[12px] font-bold uppercase px-4 py-2.5 rounded-lg transition-all"
          style={{ backgroundColor: 'transparent', color: '#b91c1c', border: '1px solid #fca5a5', cursor: occupato ? 'wait' : 'pointer', letterSpacing: '0.5px', opacity: occupato ? 0.6 : 1 }}
        >
          <RotateCcw className="h-4 w-4" />
          {occupato ? 'Sto svuotando…' : 'Ricomincia da capo'}
        </button>
      </CardContent>

      <AlertDialog open={aperta} onOpenChange={setAperta}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Svuotare «{nome}»?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm">
                <div>
                  <p className="font-semibold" style={{ color: 'var(--ink)' }}>Si svuotano:</p>
                  <ul className="list-disc pl-5">
                    {COSA_SI_SVUOTA.map((v) => <li key={v}>{v}</li>)}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold" style={{ color: 'var(--ink)' }}>Restano:</p>
                  <ul className="list-disc pl-5">
                    {COSA_RESTA.map((v) => <li key={v}>{v}</li>)}
                  </ul>
                </div>
                {piuStudi && (
                  <p>Hai più studi: si svuota solo «{nome}». Le cose vecchie che non dicono di quale studio sono restano, e alla fine ti dico quante.</p>
                )}
                <p>Dopo la conferma hai 10 secondi per annullare. Poi non si torna indietro.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annulla</AlertDialogCancel>
            <AlertDialogAction onClick={conferma} style={{ backgroundColor: '#b91c1c', color: '#fff' }}>Sì, svuota</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};

export default RicominciaDaCapo;
