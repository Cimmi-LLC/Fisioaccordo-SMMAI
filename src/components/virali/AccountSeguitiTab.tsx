import React, { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Loader2, Plus, RefreshCw, Trash2, ExternalLink, AlertTriangle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { eFuoriNicchia, handleValido, letturaRiuscita, normalizzaHandle, numeroBreve, piattaformaDaLink, riepilogoNicchie, urlProfilo, videoLetti, type Paese, type Piattaforma } from '@/lib/brand/virali';
import { messaggioErrore } from '@/lib/errors';
import {
  accendiRicerca, aggiornaLibreria, ricontrollaNicchie, aggiungiAccount, aggiungiRicerca, contoApify, eliminaAccount, eliminaRicerca, modificaAccount, raccogliAccount, verificaProfilo,
  type AccountSeguito, type ContoApify, type RicercaInserzioni,
} from '@/services/virali';
import { Filtro, OPZIONI_PROFESSIONE, dataBreve, etichettaPaese, etichettaPiattaforma, etichettaProfessione } from './comuni';

const OPZIONI_PAESE = [{ id: 'IT', label: 'Italia' }, { id: 'US', label: 'USA' }, { id: 'ALTRO', label: 'Altro' }];
const OPZIONI_PIATTAFORMA = [{ id: 'instagram', label: 'Instagram' }, { id: 'tiktok', label: 'TikTok' }];

const RigaAccount: React.FC<{
  a: AccountSeguito;
  modificabile: boolean;
  onCambia: () => void;
}> = ({ a, modificabile, onCambia }) => {
  const { toast } = useToast();
  const [lavoro, setLavoro] = useState(false);

  const aggiorna = async () => {
    setLavoro(true);
    try {
      const r = await raccogliAccount(a.id);
      toast({ title: r.errore ? `@${a.handle}: ${r.errore}` : `@${a.handle}: ${videoLetti(r.video)}` });
      onCambia();
    } catch (e) {
      toast({ title: 'Lettura non riuscita', description: messaggioErrore(e), variant: 'destructive' });
    } finally {
      setLavoro(false);
    }
  };
  const elimina = async () => {
    if (!window.confirm(`Togliere @${a.handle} dagli account seguiti?`)) return;
    try { await eliminaAccount(a.id); onCambia(); } catch (e) {
      toast({ title: 'Non eliminato', description: messaggioErrore(e), variant: 'destructive' });
    }
  };
  const attiva = async (attivo: boolean) => {
    try { await modificaAccount(a.id, { attivo }); onCambia(); } catch (e) {
      toast({ title: 'Non salvato', description: messaggioErrore(e), variant: 'destructive' });
    }
  };

  return (
    <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 py-2 border-b last:border-0 text-sm" style={{ color: 'var(--ink)' }}>
      <a href={urlProfilo(a.piattaforma, a.handle)} target="_blank" rel="noopener noreferrer" className="font-bold flex items-center gap-1 w-[220px] shrink-0 truncate">
        @{a.handle} <ExternalLink className="h-3 w-3 shrink-0" style={{ color: 'var(--ink3)' }} aria-hidden="true" />
      </a>
      <span className="text-xs min-w-0 flex-1 sm:truncate" style={{ color: 'var(--ink3)' }} title={a.vende || undefined}>
        {etichettaPiattaforma(a.piattaforma)} · {etichettaPaese(a.paese)} · {etichettaProfessione(a.professione)}
        {a.follower ? ` · ${numeroBreve(a.follower)} follower` : ''}
        {a.media_views ? ` · media ${numeroBreve(a.media_views)} visualizzazioni` : ''}
        {a.vende ? ` · vende: ${a.vende}` : ''}
        {/* Revisione v6: la data è quella di una lettura riuscita; un giro in errore non conta. */}
        {letturaRiuscita(a) ? ` · letto il ${dataBreve(letturaRiuscita(a))}` : a.ultimo_giro ? ' · ultima lettura non riuscita' : ' · mai letto'}
      </span>
      {a.ultimo_errore && (
        // «Fuori nicchia» è un avviso, non un errore: i suoi video escono dalla classifica.
        <span className="flex items-center gap-1 text-xs shrink-0 max-w-[320px]" style={{ color: eFuoriNicchia(a.ultimo_errore) ? '#b45309' : 'var(--rosa)' }}>
          <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" /> {a.ultimo_errore}
        </span>
      )}
      {modificabile && (
        <div className="ml-auto flex items-center gap-2 shrink-0">
          <Switch checked={a.attivo} onCheckedChange={attiva} title="Seguito" aria-label={`Segui @${a.handle}`} />
          <Button size="sm" variant="ghost" onClick={aggiorna} disabled={lavoro} title="Leggi adesso" aria-label={`Leggi adesso i video di @${a.handle}`}>
            {lavoro ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
          </Button>
          <Button size="sm" variant="ghost" onClick={elimina} title="Togli" aria-label={`Togli @${a.handle}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
        </div>
      )}
    </div>
  );
};

const AccountSeguitiTab: React.FC<{
  account: AccountSeguito[];
  ricerche: RicercaInserzioni[];
  onCambia: () => void;
}> = ({ account, ricerche, onCambia }) => {
  const { toast } = useToast();
  const { user } = useAuth();
  const isAdmin = useIsAdmin();
  const { activeBrand, activeBrandId } = useActiveBrand();
  const professioneBrand = (activeBrand as { professione?: string | null } | null)?.professione || 'fisioterapista';

  const [link, setLink] = useState('');
  const [piattaforma, setPiattaforma] = useState<Piattaforma>('instagram');
  const [paese, setPaese] = useState<Paese>('IT');
  const [professione, setProfessione] = useState('');
  const [vende, setVende] = useState('');
  const [inLibreria, setInLibreria] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [aggiornoTutto, setAggiornoTutto] = useState(false);
  const [nuovaRicerca, setNuovaRicerca] = useState({ paese: 'IT' as Paese, professione: 'fisioterapista', ricerca: '' });
  // Esito della verifica, sotto il campo: resta finché non si cambia il link.
  const [avviso, setAvviso] = useState<{ tipo: 'errore' | 'info'; testo: string } | null>(null);
  const idLink = useId();
  const idAvviso = useId();
  const idParole = useId();

  const [conto, setConto] = useState<ContoApify | null>(null);
  useEffect(() => {
    if (!isAdmin) return;
    contoApify().then(setConto).catch((e) => setConto({ ok: false, error: messaggioErrore(e) }));
  }, [isAdmin]);

  const miei = account.filter((a) => a.user_id === user?.id && a.brand_id === activeBrandId);
  const libreria = account.filter((a) => a.brand_id === null);

  const aggiungi = async () => {
    const handle = normalizzaHandle(link);
    const p = piattaformaDaLink(link) || piattaforma;
    if (!handleValido(handle)) {
      toast({ title: 'Account non valido', description: 'Incolla il link del profilo o scrivi @nome.', variant: 'destructive' });
      return;
    }
    const libero = inLibreria && isAdmin;
    if (!libero && !activeBrandId) {
      toast({ title: 'Scegli prima un brand', variant: 'destructive' });
      return;
    }
    if (!libero && libreria.some((a) => a.piattaforma === p && a.handle === handle)) {
      toast({ title: `@${handle} è già nella libreria`, description: 'I suoi video li vedi già in «Video virali».' });
      return;
    }
    setSalvo(true);
    setAvviso(null);
    try {
      // Note revisione v4: un profilo inesistente non dava né un messaggio né
      // una riga, e un profilo inglese finiva fra gli italiani. Prima si guarda il profilo.
      const prof = professione || professioneBrand;
      const v = await verificaProfilo(p, handle, paese, prof);
      if (v.trovato === false) {
        setAvviso({ tipo: 'errore', testo: `@${handle}: profilo non trovato o privato. Controlla il nome: i profili privati non si possono leggere.` });
        return;
      }
      const paeseVero = (v.paese || paese) as Paese;
      const note: string[] = [];
      if (paeseVero !== paese) {
        note.push(`Il profilo è in ${v.lingua_nome || 'un\'altra lingua'}: l'ho messo in «${OPZIONI_PAESE.find((o) => o.id === paeseVero)?.label || paeseVero}», non in «${OPZIONI_PAESE.find((o) => o.id === paese)?.label || paese}».`);
      }
      if (v.fuori_nicchia) note.push(`${v.fuori_nicchia} Lo aggiungo lo stesso, ma i suoi video non entrano in classifica.`);
      if (v.non_verificato) note.push('Non ho potuto controllare il profilo adesso (quota di lettura del mese finita): lo leggo al prossimo giro.');
      if (note.length) setAvviso({ tipo: 'info', testo: note.join(' ') });
      const nuovo = await aggiungiAccount({
        piattaforma: p,
        handle,
        paese: paeseVero,
        nome: v.nome || null,
        professione: prof,
        vende: vende.trim() || null,
        brand_id: libero ? null : activeBrandId,
        user_id: libero ? null : user?.id || null,
      });
      setLink('');
      setVende('');
      onCambia();
      toast({ title: `@${handle} aggiunto`, description: 'Leggo i suoi video, ci vuole circa un minuto…' });
      const r = await raccogliAccount(nuovo.id);
      toast({ title: r.errore ? `@${handle}: ${r.errore}` : `@${handle}: ${videoLetti(r.video)}` });
      onCambia();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast({ title: 'Non aggiunto', description: /duplicate|unico/i.test(msg) ? 'Lo segui già.' : messaggioErrore(e), variant: 'destructive' });
    } finally {
      setSalvo(false);
    }
  };

  const aggiornaTutto = async () => {
    if (!window.confirm('Rileggo tutti gli account adesso? Usa la quota gratuita di Apify del mese, come il giro di ogni settimana.')) return;
    setAggiornoTutto(true);
    try {
      const r = await aggiornaLibreria();
      toast({ title: r.messaggio || (!r.giri ? 'Nessun giro messo in coda' : r.giri === 1 ? 'Messo in coda 1 giro' : `Messi in coda ${r.giri} giri`), description: 'I video arrivano nei prossimi 10-30 minuti.' });
    } catch (e) {
      toast({ title: 'Non avviato', description: messaggioErrore(e), variant: 'destructive' });
    } finally {
      setAggiornoTutto(false);
    }
  };

  const [ricontrollo, setRicontrollo] = useState(false);
  const ricontrollaNicchia = async () => {
    setRicontrollo(true);
    try {
      const r = await ricontrollaNicchie();
      toast({
        title: riepilogoNicchie(r.segnati, r.tolti),
        description: `Dai video già salvati di ${r.account} account, senza usare Apify.`,
      });
      onCambia();
    } catch (e) {
      toast({ title: 'Ricontrollo non riuscito', description: messaggioErrore(e), variant: 'destructive' });
    } finally {
      setRicontrollo(false);
    }
  };

  const salvaRicerca = async () => {
    if (!nuovaRicerca.ricerca.trim()) return;
    try {
      await aggiungiRicerca({ ...nuovaRicerca, ricerca: nuovaRicerca.ricerca.trim().toLowerCase() });
      setNuovaRicerca((r) => ({ ...r, ricerca: '' }));
      onCambia();
    } catch (e) {
      toast({ title: 'Ricerca non salvata', description: messaggioErrore(e), variant: 'destructive' });
    }
  };

  const gruppi = new Map<string, AccountSeguito[]>();
  for (const a of libreria) {
    const k = `${etichettaPaese(a.paese)} · ${etichettaProfessione(a.professione)}`;
    gruppi.set(k, [...(gruppi.get(k) || []), a]);
  }

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border p-4 space-y-3 bg-white">
        <div className="font-black" style={{ color: 'var(--ink)' }}>Aggiungi un competitor</div>
        <p className="text-sm" style={{ color: 'var(--ink3)' }}>
          Incolla il link del profilo Instagram o TikTok. Leggiamo i suoi ultimi 30 video e ti diciamo quali sono andati sopra la sua media.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1 text-xs font-semibold grow min-w-[220px]" style={{ color: 'var(--ink3)' }}>
            <label htmlFor={idLink}>Link o @nome</label>
            <Input id={idLink} value={link} aria-describedby={avviso ? idAvviso : undefined} onChange={(e) => {
              setLink(e.target.value);
              setAvviso(null);
              const p = piattaformaDaLink(e.target.value);
              if (p) setPiattaforma(p);
            }} placeholder="https://www.instagram.com/nome/" />
          </div>
          <Filtro etichetta="Piattaforma" valore={piattaforma} onChange={(v) => setPiattaforma(v as Piattaforma)} opzioni={OPZIONI_PIATTAFORMA} larghezza="w-36" />
          <Filtro etichetta="Paese" valore={paese} onChange={(v) => setPaese(v as Paese)} opzioni={OPZIONI_PAESE} larghezza="w-32" />
          {isAdmin && (
            <>
              <Filtro etichetta="Professione" valore={professione || professioneBrand} onChange={setProfessione} opzioni={OPZIONI_PROFESSIONE} larghezza="w-52" />
              <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: 'var(--ink3)' }}>
                Cosa vende
                <Input value={vende} onChange={(e) => setVende(e.target.value)} placeholder="corso, app, clinica…" className="w-44" />
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold pb-2" style={{ color: 'var(--ink3)' }}>
                <Switch checked={inLibreria} onCheckedChange={setInLibreria} /> Nella libreria di tutti
              </label>
            </>
          )}
          <Button onClick={aggiungi} disabled={salvo || !link.trim()}>
            {salvo ? <Loader2 className="h-4 w-4 animate-spin mr-1" aria-hidden="true" /> : <Plus className="h-4 w-4 mr-1" aria-hidden="true" />} Aggiungi
          </Button>
        </div>
        {salvo && <div role="status" className="text-xs" style={{ color: 'var(--ink3)' }}>Controllo il profilo… ci vuole circa un minuto.</div>}
        {avviso && (
          <div
            id={idAvviso}
            role={avviso.tipo === 'errore' ? 'alert' : 'status'}
            className="flex items-start gap-2 rounded-xl px-3 py-2 text-sm"
            style={avviso.tipo === 'errore'
              ? { backgroundColor: 'rgba(217,4,142,0.08)', border: '1px solid var(--rosa)', color: 'var(--ink)' }
              : { backgroundColor: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.45)', color: 'var(--ink)' }}
          >
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" /> {avviso.testo}
          </div>
        )}
        {miei.length > 0 && (
          <div className="pt-2">
            <div className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: 'var(--ink3)' }}>I tuoi competitor</div>
            {miei.map((a) => <RigaAccount key={a.id} a={a} modificabile onCambia={onCambia} />)}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="font-black" style={{ color: 'var(--ink)' }}>Libreria: {libreria.length} account in Italia e in America</div>
          {isAdmin && (
            <div className="ml-auto flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={ricontrollaNicchia} disabled={ricontrollo} title="Ricalcola «Fuori nicchia» dai video già salvati, senza Apify">
                {ricontrollo ? <Loader2 className="h-4 w-4 animate-spin mr-1" aria-hidden="true" /> : null} Ricontrolla la nicchia
              </Button>
              <Button size="sm" variant="outline" onClick={aggiornaTutto} disabled={aggiornoTutto}>
                {aggiornoTutto ? <Loader2 className="h-4 w-4 animate-spin mr-1" aria-hidden="true" /> : <RefreshCw className="h-4 w-4 mr-1" aria-hidden="true" />} Aggiorna adesso
              </Button>
            </div>
          )}
        </div>
        <p className="text-sm" style={{ color: 'var(--ink3)' }}>
          Professionisti della salute che fanno tante visualizzazioni e vendono con i video. Si rileggono da soli una volta a settimana, nella notte fra domenica e lunedì. Gli account che parlano d'altro sono segnati «Fuori nicchia» (si ricontrolla ogni giorno dai video già letti) e i loro video non entrano in classifica.
        </p>
        {isAdmin && conto && (
          <div className="rounded-xl px-3 py-2 text-xs" style={{ backgroundColor: 'var(--viola-dim)', color: 'var(--ink)' }}>
            {conto.ok
              ? <>Conto Apify: <b>{conto.utente}</b>{conto.email ? ` (${conto.email})` : ''}{conto.piano ? ` · piano ${conto.piano}` : ''} · speso questo mese <b>{conto.usato_usd != null ? `${conto.usato_usd.toFixed(2)} $` : '?'}</b> su un tetto di <b>{conto.tetto_usd != null ? `${conto.tetto_usd} $` : '?'}</b>{conto.ciclo_fine ? ` · si azzera il ${dataBreve(conto.ciclo_fine)}` : ''}</>
              : <>Conto Apify non leggibile: {conto.error}</>}
          </div>
        )}
        {[...gruppi.entries()].map(([titolo, lista]) => (
          <div key={titolo} className="rounded-2xl border p-4 bg-white">
            <div className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: 'var(--ink3)' }}>{titolo} · {lista.length}</div>
            {lista.map((a) => <RigaAccount key={a.id} a={a} modificabile={isAdmin} onCambia={onCambia} />)}
          </div>
        ))}
      </section>

      {isAdmin && (
        <section className="rounded-2xl border p-4 space-y-3 bg-white">
          <div className="font-black" style={{ color: 'var(--ink)' }}>Parole cercate nella Libreria inserzioni</div>
          <p className="text-sm" style={{ color: 'var(--ink3)' }}>Circa una volta al mese si cercano le inserzioni video accese con queste parole, in Italia e in America. Clicca una parola per accenderla o spegnerla.</p>
          <div className="flex flex-wrap items-end gap-3">
            <Filtro etichetta="Paese" valore={nuovaRicerca.paese} onChange={(v) => setNuovaRicerca((r) => ({ ...r, paese: v as Paese }))} opzioni={OPZIONI_PAESE.slice(0, 2)} larghezza="w-32" />
            <Filtro etichetta="Professione" valore={nuovaRicerca.professione} onChange={(v) => setNuovaRicerca((r) => ({ ...r, professione: v }))} opzioni={OPZIONI_PROFESSIONE} larghezza="w-52" />
            <label htmlFor={idParole} className="flex flex-col gap-1 text-xs font-semibold" style={{ color: 'var(--ink3)' }}>
              Parole
              <Input id={idParole} value={nuovaRicerca.ricerca} onChange={(e) => setNuovaRicerca((r) => ({ ...r, ricerca: e.target.value }))} placeholder="mal di schiena" className="w-52" />
            </label>
            <Button variant="outline" onClick={salvaRicerca} disabled={!nuovaRicerca.ricerca.trim()}><Plus className="h-4 w-4 mr-1" aria-hidden="true" /> Aggiungi parola</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {ricerche.map((r) => (
              <span key={r.id} className="flex items-center gap-1 rounded-full border px-3 py-1 text-xs" style={{ color: 'var(--ink)', opacity: r.attiva ? 1 : 0.45 }}>
                <button
                  onClick={async () => { await accendiRicerca(r.id, !r.attiva).catch(() => undefined); onCambia(); }}
                  title={r.attiva ? 'Accesa: clicca per spegnerla' : 'Spenta: clicca per accenderla'}
                  aria-pressed={r.attiva}
                  style={{ textDecoration: r.attiva ? 'none' : 'line-through' }}
                >
                  {etichettaPaese(r.paese)} · {r.ricerca}
                </button>
                <button onClick={async () => { await eliminaRicerca(r.id).catch(() => undefined); onCambia(); }} title="Togli" aria-label={`Togli la parola «${r.ricerca}»`}><Trash2 className="h-3 w-3" aria-hidden="true" /></button>
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default AccountSeguitiTab;
