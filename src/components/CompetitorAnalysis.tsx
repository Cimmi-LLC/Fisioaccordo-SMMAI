import React, { useEffect, useId, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Users, Loader2, TrendingUp, TrendingDown, Lightbulb, Sparkles, Hash, BarChart3, ArrowLeft, Pencil, Trash2, Save, X, AlertTriangle } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { useCompetitorAnalysis } from '@/hooks/useCompetitorAnalysis';
import { useActiveBrand } from '@/hooks/useActiveBrand';
import { didascalieDegliAccount, listaAccount, type AccountSeguito } from '@/services/virali';
import { eFuoriNicchia, fuoriNicchia } from '@/lib/brand/virali';
import { notaLetti, numeriVeri, pulisciAnalisiCompetitor, togliNonDeducibili } from '@/lib/brand/analisiCompetitor';
import { resolveProfession } from '@/lib/brand/profession';
import SviluppaIdea from '@/components/SviluppaIdea';
import { TEMPO_COMPETITOR } from '@/lib/tempiAttesa';

const CompetitorAnalysis: React.FC = () => {
  const { analyses, analyzing, errore, analyzeCompetitor, deleteAnalysis, updateAnalysis } = useCompetitorAnalysis();
  // L'analisi e "per" il brand attivo: nome e professione finiscono nel prompt.
  const { activeBrandId, activeBrand } = useActiveBrand();
  const [username, setUsername] = useState('');
  // I profili della nicchia stanno già in «Video virali»: si propongono qui,
  // invece di far scrivere il nome a mano in una casella vuota (revisione 03/11).
  const [suggeriti, setSuggeriti] = useState<AccountSeguito[]>([]);
  useEffect(() => {
    (async () => {
      try {
        const tutti = await listaAccount();
        const professione = (activeBrand as { professione?: string | null } | null)?.professione || null;
        // Note revisione v5 (02/12/2026): fra i suggeriti c'era un profilo di
        // corsa e lifestyle. Regola: fuori gli account segnati «Fuori
        // nicchia» (la stessa di Video virali) e quelli che, dai video già
        // salvati, parlano d'altro rispetto alla professione.
        const attivi = tutti.filter((a) => a.attivo && !eFuoriNicchia(a.ultimo_errore));
        const dellaNicchia = professione ? attivi.filter((a) => a.professione === professione) : attivi;
        // La stessa persona può essere in libreria due volte (Instagram e
        // TikTok): nella lista compare una volta sola.
        const visti = new Set<string>();
        const unici = (dellaNicchia.length > 0 ? dellaNicchia : attivi).filter((a) => {
          const chiave = (a.nome || a.handle || '').trim().toLowerCase() || a.handle;
          if (visti.has(chiave)) return false;
          visti.add(chiave);
          return true;
        });
        const candidati = unici.slice(0, 30);
        let didascalie = new Map<string, string[]>();
        try { didascalie = await didascalieDegliAccount(candidati.map((a) => a.handle)); } catch { /* senza didascalie vale il segno */ }
        const inNicchia = candidati.filter((a) => !fuoriNicchia({ nome: a.nome, didascalie: didascalie.get(a.handle) || [] }, professione || a.professione));
        setSuggeriti(inNicchia.slice(0, 12));
      } catch { /* la sezione virali può non essere disponibile: pazienza */ }
    })();
  }, [activeBrand]);
  const [manualInfo, setManualInfo] = useState('');
  const [platform, setPlatform] = useState('instagram');
  const [result, setResult] = useState<any>(null);
  // Riga dello storico a cui appartiene il risultato aperto (per modifica/elimina).
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const idUsername = useId();
  const idErrore = useId();
  const idNome = useId();
  const idSintesi = useId();
  const sanitario = resolveProfession(activeBrand as Parameters<typeof resolveProfession>[0]).id !== 'altro';

  // Cambiando brand si chiude l'analisi aperta: le «Opportunità per te» erano scritte per l'altro.
  useEffect(() => {
    setResult(null);
    setCurrentId(null);
    setEditing(false);
  }, [activeBrandId]);

  // Anche le analisi già salvate: via i «non deducibile», il punteggio e le
  // idee che un sanitario non pubblica (revisione v4).
  const coseDaNonDire = (activeBrand as { parole_da_evitare?: unknown } | null)?.parole_da_evitare;
  const pulisci = (data: any) => pulisciAnalisiCompetitor(togliNonDeducibili(data), { sanitario, coseDaNonDire });

  const openResult = (data: any, id: string | null) => {
    setResult(pulisci(data));
    setCurrentId(id);
    setEditing(false);
  };

  const startEdit = () => {
    setEditName(result?.competitor_name || '');
    setEditSummary(result?.summary || '');
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!currentId) return;
    setSavingEdit(true);
    const updated = await updateAnalysis(currentId, { competitor_name: editName, summary: editSummary });
    setSavingEdit(false);
    if (updated) {
      setResult(pulisci(updated.analysis_data));
      setEditing(false);
    }
  };

  const removeAnalysis = async (id: string, name: string) => {
    if (!window.confirm(`Eliminare l'analisi di ${name}? Non si può recuperare.`)) return;
    const ok = await deleteAnalysis(id);
    if (ok && id === currentId) {
      setResult(null);
      setCurrentId(null);
      setEditing(false);
    }
  };

  const handleAnalyze = async () => {
    if (!username.trim() && !manualInfo.trim()) return;
    // Note revisione v5: con un profilo inesistente restava a schermo
    // l'analisi di prima, senza avviso. Una nuova analisi chiude la vecchia.
    setResult(null);
    setCurrentId(null);
    setEditing(false);
    const res = await analyzeCompetitor({
      username: username.trim(),
      platform,
      manualInfo: manualInfo.trim() || undefined,
      brandId: activeBrandId,
    });
    if (res) openResult(res, (res as any)._rowId || null);
  };

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-xl">
          <Users className="h-6 w-6" aria-hidden="true" /> Analisi Competitor
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Input */}
        <div className="space-y-2">
          <label htmlFor={idUsername} className="block text-xs font-bold" style={{ color: 'var(--ink)' }}>
            Profilo Instagram del competitor
          </label>
          <div className="flex gap-2">
            <Input
              id={idUsername}
              aria-describedby={errore && !analyzing ? idErrore : undefined}
              placeholder="@username Instagram del competitor"
              value={username}
              onChange={e => setUsername(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleAnalyze(); }}
              className="flex-1 text-base h-11"
            />
            <Button onClick={handleAnalyze} disabled={analyzing || !username.trim()} className="h-11 px-6">
              {analyzing && <Loader2 className="h-4 w-4 animate-spin mr-1" aria-hidden="true" />}
              Analizza
            </Button>
          </div>
          {errore && !analyzing && (
            <div
              id={idErrore}
              role="alert"
              className="flex items-start gap-2 rounded-xl px-3 py-2 text-sm"
              style={{ backgroundColor: 'rgba(217,4,142,0.08)', border: '1px solid var(--rosa)', color: 'var(--ink)' }}
            >
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" style={{ color: 'var(--rosa)' }} aria-hidden="true" /> {errore}
            </div>
          )}
          {analyzing && (
            <p role="status" className="text-sm" style={{ color: 'var(--ink3)' }}>
              Scarico e analizzo i post del competitor… ci vogliono {TEMPO_COMPETITOR}.
            </p>
          )}
          {!analyzing && suggeriti.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold" style={{ color: 'var(--ink3)' }}>
                Dalla tua nicchia (Video virali):
              </span>
              {suggeriti.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setUsername(a.handle)}
                  aria-pressed={username === a.handle}
                  className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
                  style={{
                    border: username === a.handle ? '1.5px solid var(--viola)' : '1px solid var(--line)',
                    backgroundColor: username === a.handle ? 'var(--viola-dim)' : 'var(--bg)',
                    color: username === a.handle ? 'var(--viola)' : 'var(--ink2)',
                    cursor: 'pointer',
                  }}
                >
                  @{a.handle}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Results */}
        {result && (
          <div className="space-y-5">
            <Button
              variant="outline"
              onClick={() => { setResult(null); setCurrentId(null); setEditing(false); setUsername(''); setManualInfo(''); }}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Nuova analisi
            </Button>
            {/* Header */}
            {currentId && !editing && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={startEdit} className="gap-1.5">
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Modifica nome e sintesi
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => removeAnalysis(currentId, result.competitor_name || 'questo profilo')}
                  className="gap-1.5"
                  style={{ color: '#dc2626', borderColor: 'rgba(220,38,38,0.35)' }}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Elimina analisi
                </Button>
              </div>
            )}
            {editing && (
              <div className="space-y-3 p-5 rounded-xl border" style={{ borderColor: 'var(--viola)' }}>
                <div>
                  <label htmlFor={idNome} className="text-[10px] font-black uppercase mb-1 block" style={{ color: 'var(--ink2)', letterSpacing: '0.6px' }}>Nome</label>
                  <Input id={idNome} value={editName} onChange={e => setEditName(e.target.value)} maxLength={120} />
                </div>
                <div>
                  <label htmlFor={idSintesi} className="text-[10px] font-black uppercase mb-1 block" style={{ color: 'var(--ink2)', letterSpacing: '0.6px' }}>Sintesi</label>
                  <Textarea id={idSintesi} value={editSummary} onChange={e => setEditSummary(e.target.value)} rows={5} />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={saveEdit} disabled={savingEdit || !editName.trim()} className="gap-1.5">
                    {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Save className="h-3.5 w-3.5" aria-hidden="true" />} Salva
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditing(false)} className="gap-1.5">
                    <X className="h-3.5 w-3.5" aria-hidden="true" /> Annulla
                  </Button>
                </div>
              </div>
            )}
            {Array.isArray(result.warnings) && result.warnings.length > 0 && (
              <div className="p-3 rounded-xl text-[12px]" style={{ backgroundColor: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.35)', color: 'var(--ink)' }}>
                {result.warnings.map((w: string, i: number) => <div key={i}>{w}</div>)}
              </div>
            )}
            {/* Niente punteggio su 100 (revisione v4: non si sapeva da dove venisse):
                due numeri letti sui post e su cosa si basa l'analisi. */}
            <div className="p-5 rounded-xl space-y-3" style={{ backgroundColor: 'var(--viola-dim)' }}>
              <div className="font-bold text-lg" style={{ color: 'var(--ink)' }}>{result.competitor_name}</div>
              {numeriVeri(result).length > 0 && (
                <div className="grid sm:grid-cols-2 gap-3">
                  {numeriVeri(result).map((n) => (
                    <div key={n.etichetta} className="p-3 rounded-xl bg-white">
                      <div className="text-2xl font-bold" style={{ color: 'var(--ink)' }}>{n.valore}</div>
                      <div className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>{n.etichetta}</div>
                    </div>
                  ))}
                </div>
              )}
              {notaLetti(result) && <p className="text-xs" style={{ color: 'var(--ink3)' }}>{notaLetti(result)}</p>}
            </div>

            {/* Content Strategy */}
            {result.content_strategy && (
              <div className="p-5 rounded-xl border" style={{ borderColor: 'var(--line)' }}>
                <div className="flex items-center gap-2 mb-3">
                  <BarChart3 className="h-5 w-5" style={{ color: 'var(--viola)' }} aria-hidden="true" />
                  <span className="text-base font-bold" style={{ color: 'var(--ink)' }}>Strategia contenuti</span>
                </div>
                <div className="grid sm:grid-cols-2 gap-3 text-sm" style={{ color: 'var(--ink2)' }}>
                  {result.content_strategy.best_content_type && (
                    <div>Miglior formato: <strong style={{ color: 'var(--ink)' }}>{result.content_strategy.best_content_type}</strong></div>
                  )}
                  {result.content_strategy.tone_of_voice && (
                    <div className="sm:col-span-2">Tono: <strong style={{ color: 'var(--ink)' }}>{result.content_strategy.tone_of_voice}</strong></div>
                  )}
                </div>
                {result.content_strategy.main_topics?.length > 0 && (
                  <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--line)' }}>
                    <div className="text-xs font-semibold mb-2" style={{ color: 'var(--ink3)' }}>Argomenti principali</div>
                    <div className="flex flex-wrap gap-2">
                      {result.content_strategy.main_topics.map((t: string, i: number) => (
                        <Badge key={i} variant="outline" className="text-xs px-3 py-1">{t}</Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Strengths + Weaknesses side-by-side */}
            <div className="grid lg:grid-cols-2 gap-4">
              {result.strengths?.length > 0 && (
                <div className="p-5 rounded-xl" style={{ backgroundColor: 'rgba(34,197,94,0.06)' }}>
                  <div className="flex items-center gap-2 mb-3">
                    <TrendingUp className="h-5 w-5" style={{ color: '#22c55e' }} aria-hidden="true" />
                    <span className="text-base font-bold" style={{ color: '#22c55e' }}>Punti di forza nei post letti</span>
                  </div>
                  <ul className="text-sm space-y-2" style={{ color: 'var(--ink2)' }}>
                    {result.strengths.map((s: string, i: number) => (
                      <li key={i} className="flex gap-2">
                        <span style={{ color: '#22c55e', flexShrink: 0 }}>+</span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {result.weaknesses?.length > 0 && (
                <div className="p-5 rounded-xl" style={{ backgroundColor: 'rgba(239,68,68,0.06)' }}>
                  <div className="flex items-center gap-2 mb-3">
                    <TrendingDown className="h-5 w-5" style={{ color: '#ef4444' }} aria-hidden="true" />
                    <span className="text-base font-bold" style={{ color: '#ef4444' }}>Punti deboli nei post letti</span>
                  </div>
                  <ul className="text-sm space-y-2" style={{ color: 'var(--ink2)' }}>
                    {result.weaknesses.map((w: string, i: number) => (
                      <li key={i} className="flex gap-2">
                        <span style={{ color: '#ef4444', flexShrink: 0 }}>−</span>
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Note revisione v4 e v5: le voci tolte si vedono col motivo, come nei Trend. */}
            {Array.isArray(result.tolte_dettaglio) && result.tolte_dettaglio.length > 0 && (
              <details className="rounded-xl px-4 py-3 text-xs" style={{ border: '1px solid var(--line)' }}>
                <summary className="cursor-pointer font-semibold" style={{ color: 'var(--ink)' }}>
                  {result.tolte_dettaglio.length === 1 ? 'Voce tolta: 1' : `Voci tolte: ${result.tolte_dettaglio.length}`}, col motivo
                </summary>
                <ul className="mt-2 space-y-1">
                  {result.tolte_dettaglio.map((t: { testo: string; motivo: string }, i: number) => (
                    <li key={i}>
                      <span className="font-medium">{t.testo}</span>
                      <span style={{ color: 'var(--ink3)' }}> · {t.motivo}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}

            {/* Opportunities */}
            {result.opportunities?.length > 0 && (
              <div className="p-5 rounded-xl" style={{ backgroundColor: 'var(--viola-dim)' }}>
                <div className="flex items-center gap-2 mb-3">
                  <Lightbulb className="h-5 w-5" style={{ color: 'var(--viola)' }} aria-hidden="true" />
                  <span className="text-base font-bold" style={{ color: 'var(--viola)' }}>Opportunità per te</span>
                </div>
                <ul className="text-sm space-y-2" style={{ color: 'var(--ink2)' }}>
                  {result.opportunities.map((o: string, i: number) => (
                    <li key={i} className="flex gap-2">
                      <span style={{ color: 'var(--viola)', flexShrink: 0 }}>→</span>
                      <span>{o}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Content Ideas */}
            {result.content_ideas?.length > 0 && (
              <div className="p-5 rounded-xl border" style={{ borderColor: 'var(--line)' }}>
                <div className="flex items-center gap-2 mb-3">
                  <Sparkles className="h-5 w-5" style={{ color: 'var(--rosa)' }} aria-hidden="true" />
                  <span className="text-base font-bold" style={{ color: 'var(--rosa)' }}>Idee contenuti da creare</span>
                </div>
                <div className="grid md:grid-cols-2 gap-3">
                  {result.content_ideas.map((idea: any, i: number) => (
                    <div key={i} className="p-4 rounded-xl space-y-2" style={{ backgroundColor: 'var(--viola-dim)' }}>
                      <div className="font-semibold text-sm" style={{ color: 'var(--ink)' }}>{idea.idea}</div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {idea.format && <Badge variant="outline" className="text-xs">{idea.format}</Badge>}
                        <span className="text-xs" style={{ color: 'var(--ink3)' }}>{idea.why}</span>
                      </div>
                      {/* Come nei Trend: l'idea si apre nel generatore giusto (revisione v4). */}
                      {idea.idea && <SviluppaIdea topic={String(idea.idea)} formato={idea.format} />}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Hashtag Analysis */}
            {result.hashtag_analysis && (
              <div className="p-5 rounded-xl border" style={{ borderColor: 'var(--line)' }}>
                <div className="flex items-center gap-2 mb-3">
                  <Hash className="h-5 w-5" style={{ color: 'var(--ink3)' }} aria-hidden="true" />
                  <span className="text-base font-bold" style={{ color: 'var(--ink)' }}>Hashtag</span>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  {result.hashtag_analysis.most_used?.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold mb-2" style={{ color: 'var(--ink3)' }}>Usati dal competitor</div>
                      <div className="flex flex-wrap gap-1.5">
                        {result.hashtag_analysis.most_used.map((h: string, i: number) => (
                          <Badge key={i} variant="secondary" className="text-xs">#{h.replace('#', '')}</Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  {result.hashtag_analysis.suggested?.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold mb-2" style={{ color: 'var(--viola)' }}>Suggeriti per te</div>
                      <div className="flex flex-wrap gap-1.5">
                        {result.hashtag_analysis.suggested.map((h: string, i: number) => (
                          <Badge key={i} variant="outline" className="text-xs" style={{ borderColor: 'var(--viola)', color: 'var(--viola)' }}>#{h.replace('#', '')}</Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Summary */}
            {result.summary && (
              <div className="p-5 rounded-xl" style={{ backgroundColor: 'var(--viola-dim)' }}>
                <div className="text-xs font-semibold mb-2" style={{ color: 'var(--ink3)' }}>Sintesi</div>
                <p className="text-base leading-relaxed" style={{ color: 'var(--ink)' }}>
                  {result.summary}
                </p>
              </div>
            )}
          </div>
        )}

        {/* History */}
        {analyses.length > 0 && (
          <div className="pt-2">
            <p className="text-sm font-semibold mb-3" style={{ color: 'var(--ink3)' }}>
              Storico analisi ({analyses.length})
            </p>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {analyses.slice(0, 20).map(a => (
                <div
                  key={a.id}
                  className="flex items-center gap-2 rounded-lg"
                  style={{ backgroundColor: 'var(--bg)', border: a.id === currentId ? '1px solid var(--viola)' : '1px solid var(--line)' }}
                >
                  <button
                    onClick={() => openResult(a.analysis_data, a.id)}
                    className="flex items-center gap-3 text-sm p-3 flex-1 min-w-0 text-left transition-colors"
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}
                  >
                    <Badge variant="outline" className="text-xs">{a.platform}</Badge>
                    <span className="truncate flex-1 font-medium" style={{ color: 'var(--ink)' }}>{a.competitor_name}</span>
                    <span className="text-xs" style={{ color: 'var(--ink3)' }}>{new Date(a.created_at).toLocaleDateString('it-IT')}</span>
                  </button>
                  <button
                    title="Elimina analisi"
                    aria-label={`Elimina l'analisi di ${a.competitor_name}`}
                    onClick={() => removeAnalysis(a.id, a.competitor_name)}
                    className="p-2 mr-1 rounded-md hover:bg-red-50"
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#dc2626' }}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default CompetitorAnalysis;
