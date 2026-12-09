// Revisione 16 (note v9): i segnaposto dei campi parlavano da fisioterapista
// anche con «Poliambulatorio» scelto («es. 3 esercizi per il mal di schiena»).
// Ora seguono la professione del Brand Kit. Per il fisioterapista, e quando
// la professione non è indicata, restano quelli di sempre.
import { getProfession, isProfessionId, type ProfessionId, type ResolvedProfession } from '@/lib/brand/profession';

const DI_SEMPRE = {
  reel: 'es. 3 esercizi per il mal di schiena, come prevenire la cervicale...',
  post: 'es. mal di schiena da scrivania, esercizi per la cervicale, come prevenire gli infortuni sportivi...',
  storie: 'es. vertigini quando ti alzi dal letto',
  convinzione: 'il mal di schiena si cura col riposo',
};

// Una convinzione diffusa che chi fa quel mestiere sa essere sbagliata.
const CONVINZIONI: Partial<Record<ProfessionId, string>> = {
  poliambulatorio: 'se non ho sintomi i controlli non servono',
  medico: 'se non ho sintomi i controlli non servono',
  nutrizionista: 'i carboidrati la sera fanno ingrassare',
  personal_trainer: 'per dimagrire basta fare tanti addominali',
  psicologo: 'dallo psicologo va solo chi sta molto male',
  dentista: 'se i denti non fanno male il controllo non serve',
  logopedista: 'parlerà quando sarà pronto, basta aspettare',
  podologo: 'i calli si tolgono da soli a casa',
  ostetrica: 'in gravidanza si mangia per due',
  medico_estetico: 'la protezione solare serve solo d\'estate',
};

const minuscola = (s: string): string => (s ? s.charAt(0).toLocaleLowerCase('it') + s.slice(1) : s);

export type SegnapostoCampi = { reel: string; post: string; storie: string; convinzione: string };

type Chi = Pick<ResolvedProfession, 'id' | 'source' | 'profile'>;

/** I segnaposto dei campi «di cosa vuoi parlare», per la professione del Kit. */
export function segnapostoCampi(chi: Chi | null | undefined): SegnapostoCampi {
  if (!chi || chi.id === 'fisioterapista' || chi.source === 'default') return DI_SEMPRE;
  const temi = (chi.profile?.temiEsempio || []).filter(Boolean).map(minuscola);
  if (temi.length < 3) return { ...DI_SEMPRE, convinzione: esempioConvinzione(chi.id) };
  const [a, b, c] = temi.length >= 4 ? [temi[1], temi[2], temi[3]] : [temi[0], temi[1], temi[2]];
  return {
    reel: `es. ${a}, ${b}...`,
    post: `es. ${a}, ${b}, ${c}...`,
    storie: `es. ${a}`,
    convinzione: esempioConvinzione(chi.id),
  };
}

/** L'esempio sotto «La convinzione del settore da ribaltare» (Brand Kit). */
export function esempioConvinzione(professione: unknown): string {
  return (isProfessionId(professione) && CONVINZIONI[professione]) || DI_SEMPRE.convinzione;
}

/** Comodo per chi ha solo l'id (o niente): i segnaposto di quella professione. */
export function segnapostoDellaProfessione(professione: unknown): SegnapostoCampi {
  if (!isProfessionId(professione)) return DI_SEMPRE;
  return segnapostoCampi({ id: professione, source: 'scelta', profile: getProfession(professione) });
}
