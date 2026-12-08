import React, { useState, useRef, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Eye, Loader2, Video, X, Upload, ArrowLeft, Pencil, Trash2, Save, AlertTriangle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Textarea } from '@/components/ui/textarea';
import { useViralAnalysis } from '@/hooks/useViralAnalysis';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import RisultatoAnalisi from '@/components/RisultatoAnalisi';
import { messaggioErrore } from '@/lib/errors';
import { senzaMarkdown } from '@/lib/testoMarkdown';
import { MAX_VIDEO_MB, controllaFile, inItaliano, linkScriptDaAnalisi, punteggioDelRisultato, tipoDelFile, titoloAnalisi } from '@/lib/analisiPost';
import { ErroreVideo, comprimiVideo, ispezionaVideo, puoComprimere } from '@/lib/comprimiVideo';
import { tempoAnalisiVideo } from '@/lib/tempiAttesa';

/** Un errore che resta a schermo (v5: il messaggio spariva dopo pochi secondi). */
interface ErroreAVista { titolo: string; messaggio: string }

/** Il risultato salvato nello storico, nella forma che mostra la pagina. */
function risultatoDaRiga(a: any): any {
  const eng = a?.engagement_data || {};
  return {
    score: eng.score,
    analysis: eng.analysis || a?.analysis_text,
    patterns: a?.patterns,
    visual_analysis: eng.visual_analysis,
    audio_analysis: eng.audio_analysis,
    takeaways: eng.takeaways || [],
    punteggio_voci: eng.punteggio_voci,
    cosa_migliorare: eng.cosa_migliorare,
    argomento: eng.argomento,
  };
}

const ViralAnalyzer: React.FC = () => {
  const { analyses, analyzing, errore: erroreAnalisi, setErrore: setErroreAnalisi, analyzePost, deleteAnalysis, updateAnalysis } = useViralAnalysis();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [daComprimere, setDaComprimere] = useState(false);
  const [compressione, setCompressione] = useState<number | null>(null);
  const [erroreFile, setErroreFile] = useState<ErroreAVista | null>(null);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const saveEdit = async () => {
    if (!currentId) return;
    setSavingEdit(true);
    const updated = await updateAnalysis(currentId, editText);
    setSavingEdit(false);
    if (updated) {
      setResult((r: any) => ({ ...r, analysis: editText.trim() }));
      setEditing(false);
    }
  };

  const removeAnalysis = async (id: string) => {
    if (!window.confirm("Eliminare questa analisi? Non si può recuperare.")) return;
    const ok = await deleteAnalysis(id);
    if (ok && id === currentId) {
      setResult(null);
      setCurrentId(null);
      setEditing(false);
    }
  };
  const fileInputRef = useRef<HTMLInputElement>(null);

  const acceptFile = useCallback(async (f: File | undefined | null) => {
    if (!f) return;
    setErroreFile(null);
    setErroreAnalisi(null);
    const esito = controllaFile(f.name, f.type, f.size);
    if ('titolo' in esito) {
      setErroreFile({ titolo: esito.titolo, messaggio: esito.messaggio });
      return;
    }
    // Si apre il file prima di caricarlo: una traccia solo audio dentro un .mp4
    // si riconosce qui, e un video da comprimere deve potersi leggere.
    let info: { larghezza: number } | null = null;
    try {
      info = await ispezionaVideo(f);
    } catch (e) {
      if (esito.daComprimere) {
        setErroreFile({
          titolo: 'Non riesco ad aprire il video per comprimerlo',
          messaggio: e instanceof Error ? e.message : 'Esportalo di nuovo in MP4 dal telefono e riprova.',
        });
        return;
      }
      // Sotto i 20 MB il file va comunque al server: alcuni formati del telefono
      // il browser non li apre ma l'analisi sì. Se non va, l'errore arriva in italiano.
    }
    if (info && !info.larghezza) {
      setErroreFile({
        titolo: 'Serve il video, non solo l\'audio',
        messaggio: 'Questo file contiene solo l\'audio: l\'analisi legge anche inquadrature e testi a schermo. Carica il video del reel.',
      });
      return;
    }
    if (esito.daComprimere && !puoComprimere()) {
      setErroreFile({
        titolo: 'Video oltre 20 MB',
        messaggio: 'Questo browser non sa comprimere il video. Prova da Chrome o Safari aggiornati, oppure esporta il reel dal telefono in qualità più bassa (720p).',
      });
      return;
    }
    setVideoFile(f);
    setDaComprimere(esito.daComprimere);
    setResult(null);
  }, [setErroreAnalisi]);

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    acceptFile(e.dataTransfer.files?.[0]);
  };

  const handleAnalyze = async () => {
    if (!videoFile) return;
    if (!user) {
      setErroreFile({ titolo: 'Sessione scaduta', messaggio: 'Esci e rientra, poi carica di nuovo il video.' });
      return;
    }
    setErroreFile(null);
    setErroreAnalisi(null);
    let file = videoFile;
    if (daComprimere) {
      setCompressione(0);
      try {
        file = await comprimiVideo(videoFile, (q) => setCompressione(q));
      } catch (e) {
        setErroreFile({
          titolo: e instanceof ErroreVideo ? e.titolo : 'Compressione non riuscita',
          messaggio: e instanceof Error ? e.message : 'Riprova tenendo aperta questa scheda.',
        });
        setCompressione(null);
        return;
      }
      setCompressione(null);
    }
    setUploading(true);
    try {
      // Tipo senza parametri: il bucket accetta solo video/mp4, video/quicktime, video/webm.
      const tipo = tipoDelFile(file.name, file.type) || 'video/mp4';
      const ext = tipo === 'video/webm' ? 'webm' : tipo === 'video/quicktime' ? 'mov' : 'mp4';
      const path = `${user.id}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('viral-uploads')
        .upload(path, file, { contentType: tipo, upsert: false });
      if (upErr) {
        setErroreFile({ titolo: 'Video non caricato', messaggio: messaggioErrore(upErr) });
        setUploading(false);
        return;
      }
      const res = await analyzePost({
        video_path: path,
        video_mime_type: tipo,
        platform: 'instagram',
        postType: 'reel',
      });
      if (res) { setResult(res); setCurrentId((res as any)._rowId || null); setEditing(false); }
    } finally {
      setUploading(false);
    }
  };

  const removeVideo = () => {
    setVideoFile(null);
    setDaComprimere(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const resetAll = () => {
    setVideoFile(null);
    setDaComprimere(false);
    setErroreFile(null);
    setErroreAnalisi(null);
    setResult(null);
    setCurrentId(null);
    setEditing(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const busy = analyzing || uploading || compressione !== null;
  const erroreAVista: ErroreAVista | null = erroreFile || (erroreAnalisi ? { titolo: 'Analisi non riuscita', messaggio: erroreAnalisi } : null);

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-xl">
          <Eye className="h-6 w-6" /> Analisi dei post
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {erroreAVista && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl p-4"
            style={{ backgroundColor: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.35)' }}
          >
            <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" style={{ color: '#dc2626' }} aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <div className="font-bold text-sm" style={{ color: '#991b1b' }}>{erroreAVista.titolo}</div>
              <div className="text-sm mt-1" style={{ color: 'var(--ink2)' }}>{erroreAVista.messaggio}</div>
            </div>
            <button
              onClick={() => { setErroreFile(null); setErroreAnalisi(null); }}
              className="rounded-full p-1 hover:bg-white/60"
              aria-label="Chiudi il messaggio"
            >
              <X className="h-4 w-4" style={{ color: 'var(--ink3)' }} />
            </button>
          </div>
        )}
        {/* Upload area — drag&drop + click */}
        {!videoFile ? (
          <div
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            className="relative rounded-2xl text-center transition-all"
            style={{
              border: `2px dashed ${isDragging ? 'var(--rosa)' : 'var(--viola)'}`,
              backgroundColor: isDragging ? 'rgba(230,0,126,0.05)' : 'var(--viola-dim)',
              padding: '48px 24px',
              cursor: 'pointer',
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
              onChange={e => { acceptFile(e.target.files?.[0]); e.target.value = ''; }}
              className="hidden"
            />
            <div className="flex flex-col items-center gap-3">
              <div
                className="rounded-full p-4"
                style={{ backgroundColor: 'white' }}
              >
                <Upload className="h-8 w-8" style={{ color: 'var(--viola)' }} />
              </div>
              <div>
                <div className="text-lg font-bold" style={{ color: 'var(--ink)' }}>
                  Trascina qui il video del reel
                </div>
                <div className="text-sm mt-1" style={{ color: 'var(--ink3)' }}>
                  oppure click per selezionare il file
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs mt-2" style={{ color: 'var(--ink3)' }}>
                <Badge variant="outline" className="text-xs">MP4</Badge>
                <Badge variant="outline" className="text-xs">MOV</Badge>
                <Badge variant="outline" className="text-xs">WebM</Badge>
                <span>· oltre {MAX_VIDEO_MB} MB lo comprimo io</span>
              </div>
              <p className="text-xs mt-3 max-w-md leading-relaxed" style={{ color: 'var(--ink3)' }}>
                {/* Niente siti terzi per scaricare i reel (revisione 18/11): si usa il file che si ha già. */}
                Carica il file del tuo video: lo trovi nel rullino del telefono, oppure usa il file originale montato.
                L'intelligenza artificiale analizzerà inquadrature, montaggio, audio e testi a schermo.
                Se il file supera {MAX_VIDEO_MB} MB lo riduco qui prima di caricarlo (ci vuole circa quanto dura il video).
                Il file viene cancellato dopo l'analisi.
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl p-6" style={{ backgroundColor: 'var(--viola-dim)', border: '2px solid var(--viola)' }}>
            <div className="flex items-center gap-4">
              <div className="rounded-xl p-3" style={{ backgroundColor: 'white' }}>
                <Video className="h-6 w-6" style={{ color: 'var(--viola)' }} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate" style={{ color: 'var(--ink)' }}>{videoFile.name}</div>
                <div className="text-sm" style={{ color: 'var(--ink3)' }}>
                  {(videoFile.size / 1024 / 1024).toFixed(1)} MB · {(tipoDelFile(videoFile.name, videoFile.type) || 'video').replace('video/', '').replace('quicktime', 'mov').toUpperCase()}
                  {daComprimere && ` · lo riduco sotto i ${MAX_VIDEO_MB} MB prima di caricarlo`}
                </div>
              </div>
              <button
                onClick={removeVideo}
                disabled={busy}
                className="rounded-full p-2 hover:bg-white/50 transition-colors disabled:opacity-30"
                aria-label="Rimuovi video"
              >
                <X className="h-4 w-4" style={{ color: 'var(--ink3)' }} />
              </button>
            </div>

            {compressione !== null && (
              <div className="mt-5" aria-live="polite">
                <div className="flex justify-between text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                  <span>Riduco il video sotto i {MAX_VIDEO_MB} MB: tieni aperta questa scheda</span>
                  <span>{Math.round(compressione * 100)}%</span>
                </div>
                <div
                  className="h-2 rounded-full overflow-hidden"
                  style={{ backgroundColor: 'white' }}
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(compressione * 100)}
                  aria-label="Compressione del video"
                >
                  <div className="h-full transition-all" style={{ width: `${Math.round(compressione * 100)}%`, backgroundColor: 'var(--viola)' }} />
                </div>
              </div>
            )}
            <Button
              onClick={handleAnalyze}
              disabled={busy}
              className="w-full mt-5 h-12 text-base"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  {compressione !== null ? 'Riduco il video…' : uploading && !analyzing ? 'Carico il video…' : `Analizzo… (${tempoAnalisiVideo(videoFile ? videoFile.size / 1048576 : null)})`}
                </>
              ) : (
                'Analizza video'
              )}
            </Button>
          </div>
        )}

        {/* Result */}
        {result && (
          <div className="space-y-5">
            <Button
              variant="outline"
              onClick={resetAll}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" /> Nuova analisi
            </Button>
            {currentId && !editing && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" className="gap-1.5" onClick={() => { setEditText(result.analysis || ''); setEditing(true); }}>
                  <Pencil className="h-3.5 w-3.5" /> Modifica analisi
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => removeAnalysis(currentId)}
                  style={{ color: '#dc2626', borderColor: 'rgba(220,38,38,0.35)' }}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Elimina analisi
                </Button>
              </div>
            )}
            {editing && (
              <div className="space-y-3 p-5 rounded-xl border" style={{ borderColor: 'var(--viola)' }}>
                <label htmlFor="analisi-modifica" className="text-[10px] font-black uppercase block" style={{ color: 'var(--ink2)', letterSpacing: '0.6px' }}>{titoloAnalisi(punteggioDelRisultato(result))}</label>
                <Textarea id="analisi-modifica" value={editText} onChange={e => setEditText(e.target.value)} rows={6} />
                <div className="flex gap-2">
                  <Button size="sm" onClick={saveEdit} disabled={savingEdit} className="gap-1.5">
                    {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Salva
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditing(false)} className="gap-1.5">
                    <X className="h-3.5 w-3.5" /> Annulla
                  </Button>
                </div>
              </div>
            )}
            <RisultatoAnalisi result={result} onNuovoScript={() => navigate(linkScriptDaAnalisi(result))} />
          </div>
        )}

        {/* History */}
        {analyses.length > 0 && (
          <div>
            <p className="text-sm font-semibold mb-2" style={{ color: 'var(--ink3)' }}>
              Storico analisi ({analyses.length})
            </p>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {analyses.slice(0, 20).map(a => {
                const eng = (a as any).engagement_data || {};
                const score = eng.score;
                return (
                  <div
                    key={a.id}
                    className="flex items-center gap-2 rounded-lg"
                    style={{ backgroundColor: 'var(--bg)', border: a.id === currentId ? '1px solid var(--viola)' : '1px solid var(--line)' }}
                  >
                  <button
                    onClick={() => {
                      setResult(risultatoDaRiga(a));
                      setCurrentId(a.id);
                      setEditing(false);
                    }}
                    className="flex items-center gap-3 text-sm p-3 flex-1 min-w-0 text-left transition-colors"
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}
                  >
                    <Badge variant="outline" className="text-xs">{a.platform === 'instagram' ? 'Instagram' : a.platform}</Badge>
                    <span className="truncate flex-1 font-medium" style={{ color: 'var(--ink)' }}>
                      {a.post_url || eng.argomento || (a.analysis_text ? inItaliano(senzaMarkdown(a.analysis_text)).substring(0, 60) : '') || 'Analisi video'}
                    </span>
                    {typeof score === 'number' && (
                      <span
                        className="font-bold text-xs"
                        style={{ color: score >= 75 ? 'var(--rosa)' : score >= 50 ? 'var(--viola)' : 'var(--ink3)' }}
                      >
                        {score}/100
                      </span>
                    )}
                    <span className="text-xs" style={{ color: 'var(--ink3)' }}>
                      {new Date(a.created_at).toLocaleDateString('it-IT')}
                    </span>
                  </button>
                  <button
                    title="Elimina analisi"
                    aria-label="Elimina analisi"
                    onClick={() => removeAnalysis(a.id)}
                    className="p-2 mr-1 rounded-md hover:bg-red-50"
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#dc2626' }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default ViralAnalyzer;
