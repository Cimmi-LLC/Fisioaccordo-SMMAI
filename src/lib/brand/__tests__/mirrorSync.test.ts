// Guardia anti-drift: i 5 file prompt-critical devono essere byte-identici
// tra la sorgente (src/lib/brand) e la copia specchio usata da Deno
// (supabase/functions/_shared/brand). Se questo test fallisce, ricopia:
//   cp src/lib/brand/<file>.ts supabase/functions/_shared/brand/<file>.ts
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const ROOT = resolve(__dirname, '../../../..');
const MIRRORED = ['archetypes.ts', 'genome.ts', 'genesisPrompt.ts', 'artDirector.ts', 'profession.ts', 'virali.ts', 'instagramProfile.ts', 'reel.ts', 'layouts.ts', 'layoutCopy.ts', 'metodoCopy.ts', 'carouselSlides.ts', 'fotoBrand.ts', 'copioneReel.ts'];

// Una riga per file, così due PR aperte insieme non toccano la stessa riga.
MIRRORED.push('coloriSito.ts');
MIRRORED.push('analisiCompetitor.ts');
MIRRORED.push('recensioni.ts');
MIRRORED.push('semaforo.ts');
MIRRORED.push('fotoStorie.ts');
MIRRORED.push('kitPulito.ts');
MIRRORED.push('postCaroselli.ts');
MIRRORED.push('ideeSicure.ts');
MIRRORED.push('archivioBrand.ts');
MIRRORED.push('archivioConfronto.ts');
MIRRORED.push('datiDelSito.ts');
MIRRORED.push('fotoSenzaPersone.ts');
MIRRORED.push('layoutScelto.ts');
MIRRORED.push('parlato.ts');
MIRRORED.push('serviziDelloStudio.ts');
MIRRORED.push('analisiStabile.ts');
MIRRORED.push('criteriPunteggio.ts');
MIRRORED.push('logoDaSito.ts');
MIRRORED.push('specialisti.ts');
MIRRORED.push('lottoReel.ts');
MIRRORED.push('jsonModello.ts');
MIRRORED.push('chiusuraReel.ts');
MIRRORED.push('ripetizioniReel.ts');
MIRRORED.push('ritocchiReel.ts');
MIRRORED.push('fotoCopertina.ts');

describe('sincronizzazione mirror Vite <-> Deno', () => {
  it.each(MIRRORED)('%s e byte-identico tra src e _shared', (file) => {
    const src = readFileSync(resolve(ROOT, 'src/lib/brand', file), 'utf8');
    const mirror = readFileSync(resolve(ROOT, 'supabase/functions/_shared/brand', file), 'utf8');
    expect(mirror).toBe(src);
  });
});
