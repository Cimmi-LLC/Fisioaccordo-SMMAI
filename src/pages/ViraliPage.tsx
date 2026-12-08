import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { listaAccount, listaRicerche, ultimoVideoLetto, type AccountSeguito, type RicercaInserzioni } from '@/services/virali';
import VideoViraliTab from '@/components/virali/VideoViraliTab';
import InserzioniTab from '@/components/virali/InserzioniTab';
import AccountSeguitiTab from '@/components/virali/AccountSeguitiTab';
import CopioniTab from '@/components/virali/CopioniTab';
import { dataBreve } from '@/components/virali/comuni';
import { eFuoriNicchia, letturaLibreria } from '@/lib/brand/virali';

const ViraliPage = () => {
  const { user } = useAuth();
  const { activeBrandId } = useActiveBrand();
  const [account, setAccount] = useState<AccountSeguito[]>([]);
  const [ricerche, setRicerche] = useState<RicercaInserzioni[]>([]);
  const [soloMiei, setSoloMiei] = useState(false);

  const carica = useCallback(async () => {
    try {
      const [a, r] = await Promise.all([listaAccount(), listaRicerche()]);
      setAccount(a);
      setRicerche(r);
    } catch (e) {
      console.error('Video virali: account non caricati', e);
    }
  }, []);

  useEffect(() => { void carica(); }, [carica]);

  // Lista stabile: la griglia ricarica i video solo quando cambia davvero.
  const mieiHandle = useMemo(
    () => account.filter((a) => a.user_id === user?.id && a.brand_id === activeBrandId).map((a) => a.handle),
    [account, user?.id, activeBrandId],
  );
  const soloHandle = useMemo(() => (soloMiei && mieiHandle.length ? mieiHandle : null), [soloMiei, mieiHandle]);
  // Account della libreria che parlano d'altro (running, lifestyle…): i loro
  // video restano fuori dalla classifica (note revisione v4).
  const chiaveFuori = account.filter((a) => a.brand_id === null && eFuoriNicchia(a.ultimo_errore)).map((a) => a.handle).sort().join(',');
  // Lista stabile come mieiHandle: cambia solo se cambiano gli account fuori nicchia.
  const escludiHandle = useMemo(() => (chiaveFuori ? chiaveFuori.split(',') : null), [chiaveFuori]);
  // Data dell'ultima lettura riuscita della libreria (note revisione v5:
  // «Libreria ferma»): se è vecchia lo si dice, con la prossima lettura.
  // Revisione v6: solo i giri riusciti (un account in errore non conta) e
  // la data dell'ultimo video salvato, che c'è solo se una lettura è riuscita.
  const handleLibreria = account.filter((a) => a.brand_id === null).map((a) => a.handle).sort().join(',');
  const [ultimoVideo, setUltimoVideo] = useState<string | null>(null);
  useEffect(() => {
    if (!handleLibreria) { setUltimoVideo(null); return; }
    let vivo = true;
    void ultimoVideoLetto(handleLibreria.split(',')).then((d) => { if (vivo) setUltimoVideo(d); }).catch(() => { /* resta la data degli account */ });
    return () => { vivo = false; };
  }, [handleLibreria]);
  const lettura = useMemo(
    () => letturaLibreria(account.filter((a) => a.brand_id === null), new Date(), ultimoVideo),
    [account, ultimoVideo],
  );
  const giorno = (d: Date) => d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="max-w-6xl mx-auto p-6">
      <h1 className="text-2xl font-black mb-1" style={{ color: 'var(--ink)', letterSpacing: '-0.5px' }}>
        Video virali
      </h1>
      <p className="text-sm mb-3 max-w-3xl" style={{ color: 'var(--ink3)' }}>
        I video che fanno più visualizzazioni nel tuo settore, in Italia e in America, e le inserzioni che restano accese da mesi.
        Trova quello giusto e premi «Duplica questo video»: ti scriviamo il copione per il tuo studio.
      </p>
      {account.some((a) => a.brand_id === null) && (
        <p className="text-xs mb-3" style={{ color: lettura.ferma ? '#b45309' : 'var(--ink3)' }}>
          {lettura.ultima
            ? <>Libreria letta l'ultima volta il {dataBreve(lettura.ultima.toISOString())}{lettura.giorniFa ? ` (${lettura.giorniFa} ${lettura.giorniFa === 1 ? 'giorno' : 'giorni'} fa)` : ''}.</>
            : <>La libreria non è ancora stata letta.</>}
          {lettura.ferma && lettura.ultima ? ' Da allora non si è più aggiornata: i video più recenti non ci sono ancora.' : ''}
          {' '}La prossima lettura automatica è {giorno(lettura.prossima)}; poi ogni lunedì.
        </p>
      )}

      {/* Mini tutorial: la sezione è potente ma non intuitiva (revisione 03/11). */}
      <details className="mb-6 max-w-3xl rounded-2xl" style={{ backgroundColor: 'var(--viola-dim)', border: '1px solid var(--viola)' }}>
        <summary className="cursor-pointer px-4 py-3 text-sm font-bold" style={{ color: 'var(--ink)' }}>
          Come si usa questa sezione (1 minuto)
        </summary>
        <ol className="list-decimal px-9 pb-4 space-y-1.5 text-sm" style={{ color: 'var(--ink)' }}>
          <li><span className="font-semibold">Filtra per la tua professione</span>: vedi i video del tuo settore, non di tutti.</li>
          <li><span className="font-semibold">Guarda il badge «×N»</span>: ×10 vuol dire 10 volte le visualizzazioni medie di quel canale. Più è alto, più il video ha funzionato davvero: è quello da copiare, non quello col canale più grosso.</li>
          <li><span className="font-semibold">Apri il video</span>: ti diciamo perché ha funzionato (format, gancio, struttura).</li>
          <li><span className="font-semibold">Scrivi il TUO argomento</span> nella casella e premi «Copia esatta»: prendiamo la struttura dell'originale e la applichiamo al tuo tema. «Copia vicina» cambia anche angolo e gancio.</li>
          <li><span className="font-semibold">Il copione compare lì sotto</span>, frase per frase, con testi a schermo e indicazioni di ripresa. Resta salvato in «I miei copioni».</li>
          <li><span className="font-semibold">«Inserzioni che durano»</span>: le inserzioni di professionisti sanitari accese da settimane o mesi, senza promesse, promozioni né casi di pazienti. Se uno studio la tiene accesa così a lungo, di solito funziona: sono le inserzioni da studiare.</li>
        </ol>
      </details>

      <Tabs defaultValue="video">
        <TabsList className="mb-5 flex-wrap h-auto">
          <TabsTrigger value="video">Video virali</TabsTrigger>
          <TabsTrigger value="inserzioni">Inserzioni che durano</TabsTrigger>
          <TabsTrigger value="account">Account seguiti</TabsTrigger>
          <TabsTrigger value="copioni">I miei copioni</TabsTrigger>
        </TabsList>

        <TabsContent value="video" className="space-y-4">
          {mieiHandle.length > 0 && (
            <label className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              <Switch checked={soloMiei} onCheckedChange={setSoloMiei} /> Solo i miei competitor ({mieiHandle.length})
            </label>
          )}
          <VideoViraliTab soloHandle={soloHandle} escludiHandle={escludiHandle} />
        </TabsContent>
        <TabsContent value="inserzioni"><InserzioniTab /></TabsContent>
        <TabsContent value="account"><AccountSeguitiTab account={account} ricerche={ricerche} onCambia={carica} /></TabsContent>
        <TabsContent value="copioni"><CopioniTab /></TabsContent>
      </Tabs>
    </div>
  );
};

export default ViraliPage;
