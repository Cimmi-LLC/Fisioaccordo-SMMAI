import React, { useRef, useState } from 'react';
import { Upload, X, Loader2, Tag as TagIcon, Palette } from 'lucide-react';
import { useBrandPhotos, type BrandPhoto } from '@/hooks/useBrandPhotos';
import { TAG_PICCOLA, haTestoSopra, tagVisibili } from '@/lib/brand/fotoBrand';
import { avvisoFotoPiccola, fotoPiccola, misuraFile, LATO_CORTO_MINIMO } from '@/lib/fotoMisura';
import { useAzioneConAnnulla } from '@/hooks/useAzioneConAnnulla';
import { useToast } from '@/hooks/use-toast';
import PuntoFocale from '@/components/stories/PuntoFocale';
import { fuocoDaTag } from '@/lib/brand/fotoBrand';
import { messaggioErrore } from '@/lib/errors';
import { titoloElencoFoto } from '@/lib/elencoFoto';

interface Props {
  brandId: string | null;
  /**
   * Immagini per lo stile (brands.gallery_photos, spesso prese dal sito):
   * stanno nello stesso elenco delle foto, con la loro etichetta. Revisione
   * v4 del reparto social: «"Le tue immagini (6)" e "Foto del brand (5)"
   * sono due elenchi con numeri diversi» → «un solo elenco».
   */
  immaginiStile?: string[];
  /** Riceve le immagini per lo stile cambiate (si salvano con «Salva modifiche»). */
  onImmaginiStile?: (v: string[]) => void;
}

/**
 * Le foto dello studio in un elenco solo: quelle caricate qui (usate prima
 * delle foto di repertorio nei post e nelle storie) e le immagini per lo
 * stile, segnate «Solo per lo stile», che si possono passare ai post con un
 * clic. Didascalia e parole chiave aiutano a scegliere la foto giusta.
 */
const BrandPhotoGallery: React.FC<Props> = ({ brandId, immaginiStile = [], onImmaginiStile }) => {
  const { photos, loading, busy, addFromFile, remove, updateMeta, setFuoco, segnaMisura } = useBrandPhotos(brandId);
  // Foto di cui si sceglie il punto focale (ritaglio sul volto nelle storie, revisione v4).
  const [fuocoDi, setFuocoDi] = useState<BrandPhoto | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftCaption, setDraftCaption] = useState('');
  const [draftTags, setDraftTags] = useState('');
  // Misura vera di ogni foto (per l'avviso «troppo piccola»).
  const [misure, setMisure] = useState<Record<string, { w: number; h: number }>>({});
  // Foto eliminate da meno di 10 secondi: nascoste, si possono ancora riavere.
  const [nascoste, setNascoste] = useState<Set<string>>(new Set());
  // Le stesse due cose per le immagini per lo stile (chiave: l'indirizzo).
  const [nascosteStile, setNascosteStile] = useState<Set<string>>(new Set());
  const [inCopia, setInCopia] = useState<string | null>(null);
  const conAnnulla = useAzioneConAnnulla();
  const { toast } = useToast();

  if (!brandId) {
    return (
      <p className="text-[12px]" style={{ color: 'var(--ink3)' }}>
        Seleziona prima un brand per gestire le foto.
      </p>
    );
  }

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    const piccole: string[] = [];
    for (const f of Array.from(files)) {
      if (f.size > 8 * 1024 * 1024) {
        toast({ title: 'Foto troppo pesante', description: `«${f.name}» supera 8 MB: riducila e riprova.`, variant: 'destructive' });
        continue;
      }
      const m = await misuraFile(f);
      const piccola = !!m && fotoPiccola(m.larghezza, m.altezza);
      if (m && piccola) piccole.push(`${f.name} (${m.larghezza}×${m.altezza} px)`);
      // Revisione 16 (note v9): la foto piccola si segna, e non entra nei contenuti.
      await addFromFile(f, undefined, piccola ? [TAG_PICCOLA] : undefined);
    }
    if (piccole.length) {
      toast({
        title: piccole.length === 1 ? 'Una foto è piccola' : `${piccole.length} foto sono piccole`,
        description: `${piccole.join(', ')}: sulle slide escono sgranate, quindi non le uso nei contenuti finché non le sostituisci. Meglio foto di almeno ${LATO_CORTO_MINIMO} pixel sul lato corto.`,
      });
    }
  };

  const elimina = (photo: BrandPhoto) => {
    const mostra = () => setNascoste((prev) => { const n = new Set(prev); n.delete(photo.id); return n; });
    setNascoste((prev) => new Set(prev).add(photo.id));
    conAnnulla({
      titolo: 'Foto eliminata',
      esegui: async () => { await remove(photo); mostra(); },
      ripristina: mostra,
    });
  };
  const visibili = photos.filter((p) => !nascoste.has(p.id));
  const stileVisibili = immaginiStile.filter((u) => !nascosteStile.has(u));
  const piccole = [
    ...visibili.map((p) => misure[p.id]),
    ...stileVisibili.map((u) => misure[`stile:${u}`]),
  ].filter((m) => m && fotoPiccola(m.w, m.h)).length;

  const eliminaStile = (url: string) => {
    const mostra = () => setNascosteStile((prev) => { const n = new Set(prev); n.delete(url); return n; });
    setNascosteStile((prev) => new Set(prev).add(url));
    conAnnulla({
      titolo: 'Immagine tolta',
      esegui: async () => { onImmaginiStile?.(immaginiStile.filter((u) => u !== url)); mostra(); },
      ripristina: mostra,
    });
  };

  // «Usala nei post»: l'immagine diventa una foto come le altre (caricata,
  // con etichette e punto focale) ed esce dalle immagini per lo stile.
  const usaNeiPost = async (url: string, n: number) => {
    setInCopia(url);
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const blob = await r.blob();
      const tipo = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
      const ext = tipo.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
      const nuova = await addFromFile(new File([blob], `immagine-stile-${n}.${ext}`, { type: tipo }));
      if (nuova) onImmaginiStile?.(immaginiStile.filter((u) => u !== url));
    } catch (e) {
      toast({
        title: 'Non riesco a usarla nei post',
        description: `${messaggioErrore(e)} Puoi scaricarla e caricarla con «Aggiungi foto».`,
        variant: 'destructive',
      });
    } finally {
      setInCopia(null);
    }
  };

  const startEdit = (photo: BrandPhoto) => {
    setEditingId(photo.id);
    setDraftCaption(photo.caption || '');
    setDraftTags(tagVisibili(photo.tags).join(', '));
  };
  const saveEdit = async (photo: BrandPhoto) => {
    const tags = draftTags
      .split(',')
      .map(t => t.trim().toLowerCase())
      .filter(Boolean);
    // I tag di servizio (foto già guardata, testo sopra, volto) restano.
    const diServizio = photo.tags.filter(t => t.startsWith('__'));
    await updateMeta(photo, { caption: draftCaption.trim() || null, tags: [...new Set([...tags, ...diServizio])] });
    setEditingId(null);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-[14px] font-black" style={{ color: 'var(--ink)' }}>
            {titoloElencoFoto(visibili.length + stileVisibili.length)}
          </h2>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--ink3)' }}>
            Le tue foto vengono usate prima delle foto di repertorio. Una didascalia e qualche parola chiave aiutano a sceglierle per il contenuto giusto.
          </p>
          {stileVisibili.length > 0 && (
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--ink3)' }}>
              Quelle segnate «Solo per lo stile» servono a capire colori e atmosfera quando crei il template: nei post entrano solo se non hai altre foto.
              Con «Usala nei post» diventano foto come le altre. Togliere un'immagine per lo stile vale dopo «Salva modifiche».
            </p>
          )}
          {piccole > 0 && (
            <p className="text-[11px] mt-1 font-semibold" style={{ color: '#92400e' }}>
              {piccole === 1 ? '1 foto è piccola' : `${piccole} foto sono piccole`} per una slide da 1080×1350: escono sgranate. Sostituiscile con foto di almeno {LATO_CORTO_MINIMO} pixel sul lato corto.
            </p>
          )}
        </div>
        <button
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="flex items-center gap-1.5 text-[11px] font-bold px-3 py-2 rounded-lg disabled:opacity-50"
          style={{ background: 'var(--rosa)', color: '#fff', border: 'none', cursor: busy ? 'wait' : 'pointer', letterSpacing: '0.4px' }}
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : <Upload className="h-3 w-3" aria-hidden="true" />}
          {busy ? 'Carico…' : 'Aggiungi foto'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          aria-label="Aggiungi foto per post e storie"
          className="hidden"
          onChange={e => { handleFiles(e.target.files); e.target.value = ''; }}
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin" style={{ color: 'var(--viola)' }} />
        </div>
      ) : visibili.length + stileVisibili.length === 0 ? (
        <div
          className="text-center py-10 rounded-xl"
          style={{ border: '2px dashed var(--line)', background: 'var(--bg)' }}
        >
          <Upload className="h-6 w-6 mx-auto mb-2 opacity-30" style={{ color: 'var(--ink3)' }} />
          <p className="text-[12px]" style={{ color: 'var(--ink3)' }}>
            Nessuna foto. Aggiungi 5-15 foto del tuo studio (esercizi, trattamenti, ambienti) per usarle nei post.
          </p>
        </div>
      ) : (
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
          {visibili.map(photo => {
            const isEditing = editingId === photo.id;
            const m = misure[photo.id];
            const avviso = m ? avvisoFotoPiccola(m.w, m.h) : null;
            return (
              <div
                key={photo.id}
                className="relative rounded-xl overflow-hidden group"
                style={{ border: avviso ? '2px solid #f59e0b' : '1px solid var(--line)', background: 'var(--bg)' }}
              >
                <div className="relative" style={{ aspectRatio: '1 / 1' }}>
                  <img src={photo.url} alt={photo.caption || 'Foto del brand'} className="w-full h-full object-cover"
                    onLoad={e => { const im = e.currentTarget; const w = im.naturalWidth, h = im.naturalHeight; setMisure(prev => ({ ...prev, [photo.id]: { w, h } })); if (w > 0 && h > 0) void segnaMisura(photo, fotoPiccola(w, h)); }} />
                  <button
                    type="button"
                    onClick={() => elimina(photo)}
                    disabled={busy}
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                    style={{ background: 'rgba(0,0,0,0.6)', border: 'none', color: '#fff', cursor: 'pointer' }}
                    title="Elimina foto"
                    aria-label={`Elimina la foto${photo.caption ? ` «${photo.caption}»` : ''}`}
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
                {avviso && <div className="px-2 pt-1.5 text-[9px] font-semibold leading-tight" style={{ color: '#92400e' }}>{avviso}</div>}
                {isEditing ? (
                  <div className="p-2 flex flex-col gap-1.5">
                    <input
                      value={draftCaption}
                      onChange={e => setDraftCaption(e.target.value)}
                      placeholder="Didascalia"
                      aria-label="Didascalia della foto"
                      className="text-[10px] rounded px-1.5 py-1 outline-none"
                      style={{ border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink)' }}
                    />
                    <input
                      value={draftTags}
                      onChange={e => setDraftTags(e.target.value)}
                      placeholder="parole chiave, separate da virgole"
                      aria-label="Parole chiave della foto"
                      className="text-[10px] rounded px-1.5 py-1 outline-none"
                      style={{ border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink)' }}
                    />
                    <div className="flex gap-1">
                      <button
                        onClick={() => saveEdit(photo)}
                        className="flex-1 text-[10px] font-bold py-1 rounded"
                        style={{ background: 'var(--viola)', color: '#fff', border: 'none', cursor: 'pointer' }}
                      >
                        Salva
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="flex-1 text-[10px] py-1 rounded"
                        style={{ background: 'transparent', color: 'var(--ink3)', border: '1px solid var(--line)', cursor: 'pointer' }}
                      >
                        Annulla
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                  <button type="button" className="p-2 flex flex-col gap-1 cursor-pointer text-left w-full" onClick={() => startEdit(photo)} title="Clicca per modificare" aria-label="Modifica didascalia e parole chiave" style={{ background: 'transparent', border: 'none' }}>
                    <div className="text-[10px] truncate" style={{ color: photo.caption ? 'var(--ink)' : 'var(--ink3)', fontStyle: photo.caption ? 'normal' : 'italic' }}>
                      {photo.caption || '+ aggiungi didascalia'}
                    </div>
                    <div className="flex flex-wrap gap-0.5 items-center min-h-[14px]">
                      {tagVisibili(photo.tags).length > 0 ? (
                        tagVisibili(photo.tags).slice(0, 3).map(t => (
                          <span key={t} className="text-[8px] px-1 py-0.5 rounded" style={{ background: 'var(--viola-dim)', color: 'var(--viola)' }}>{t}</span>
                        ))
                      ) : (
                        <span className="text-[8px] flex items-center gap-0.5" style={{ color: 'var(--ink3)' }}>
                          <TagIcon className="h-2 w-2" aria-hidden="true" /> nessuna parola chiave
                        </span>
                      )}
                      {tagVisibili(photo.tags).length > 3 && (
                        <span className="text-[8px]" style={{ color: 'var(--ink3)' }}>+{tagVisibili(photo.tags).length - 3}</span>
                      )}
                    </div>
                    {haTestoSopra(photo.tags) && (
                      <div className="text-[9px] font-semibold leading-tight" style={{ color: '#b45309' }}>
                        Ha già testo o logo sopra: non la usiamo come sfondo.
                      </div>
                    )}
                  </button>
                  <button type="button" onClick={() => setFuocoDi(photo)} className="px-2 pb-2 text-left text-[9px] font-semibold underline" style={{ background: 'transparent', border: 'none', color: 'var(--viola)', cursor: 'pointer' }}>
                    {fuocoDaTag(photo.tags)?.aMano ? 'Punto focale scelto: cambia' : 'Scegli il punto focale'}
                  </button>
                  </>
                )}
              </div>
            );
          })}
          {stileVisibili.map((url, i) => {
            const m = misure[`stile:${url}`];
            const avviso = m ? avvisoFotoPiccola(m.w, m.h) : null;
            return (
              <div
                key={`stile-${url}`}
                className="relative rounded-xl overflow-hidden group"
                style={{ border: avviso ? '2px solid #f59e0b' : '1px dashed var(--line)', background: 'var(--bg)' }}
                data-testid="immagine-stile"
              >
                <div className="relative" style={{ aspectRatio: '1 / 1' }}>
                  <img src={url} alt={`Immagine per lo stile ${i + 1}`} className="w-full h-full object-cover"
                    onLoad={e => { const im = e.currentTarget; setMisure(prev => ({ ...prev, [`stile:${url}`]: { w: im.naturalWidth, h: im.naturalHeight } })); }} />
                  <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded"
                    style={{ background: 'rgba(255,255,255,0.92)', color: 'var(--ink)' }}>
                    <Palette className="h-2.5 w-2.5" aria-hidden="true" /> Solo per lo stile
                  </span>
                  {onImmaginiStile && (
                    <button
                      type="button"
                      onClick={() => eliminaStile(url)}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                      style={{ background: 'rgba(0,0,0,0.6)', border: 'none', color: '#fff', cursor: 'pointer' }}
                      title="Togli l'immagine"
                      aria-label={`Togli l'immagine per lo stile ${i + 1}`}
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
                {avviso && <div className="px-2 pt-1.5 text-[9px] font-semibold leading-tight" style={{ color: '#92400e' }}>{avviso}</div>}
                {onImmaginiStile && (
                  <button
                    type="button"
                    onClick={() => usaNeiPost(url, i + 1)}
                    disabled={busy || inCopia !== null}
                    className="m-2 text-[10px] font-bold py-1 px-2 rounded inline-flex items-center gap-1 disabled:opacity-50"
                    style={{ background: 'var(--viola)', color: '#fff', border: 'none', cursor: 'pointer' }}
                  >
                    {inCopia === url && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                    Usala nei post
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {fuocoDi && (
        <PuntoFocale
          key={fuocoDi.id}
          aperto
          url={fuocoDi.url}
          tags={fuocoDi.tags}
          onSalva={(punto) => setFuoco(fuocoDi, punto)}
          onChiudi={() => setFuocoDi(null)}
        />
      )}
    </div>
  );
};

export default BrandPhotoGallery;
