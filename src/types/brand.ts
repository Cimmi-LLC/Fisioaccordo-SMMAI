import { categorieOptionsFor, type ProfessionId } from '@/lib/brand/profession';

export interface BrandProfile {
  id?: string;
  user_id?: string;
  website_url?: string;
  nome_business: string;
  /**
   * Professione di chi pubblica (slug di src/lib/brand/profession.ts).
   * null = rilevata automaticamente dal codice dai campi del brand kit.
   */
  professione?: ProfessionId | null;
  /** Etichetta libera quando professione = 'altro' (es. "Terapista occupazionale"). */
  professione_custom?: string;
  descrizione: string;
  categorie: string[];
  servizi: string[];
  target_pazienti: string;
  citta: string;
  tono_voce: string;
  vantaggi_competitivi: string[];
  mission: string;
  temi_chiave: string[];
  cta_suggerite: string[];
  persona_scrittura: string;
  /** Fatti veri dello studio (durata della visita, come si prenota, orari): gli unici numeri sullo studio che i generatori citano. */
  fatti_studio?: string;
  // Visual identity
  colore_primario: string;
  colore_secondario: string;
  colore_terziario: string;
  font_intestazioni: string;
  font_body: string;
  logo_url: string;
  avatar_url: string;
  location_photos: string[];
  gallery_photos: string[];
  // Content preferences
  parole_da_evitare: string[];
  // Campi del metodo contenuti (frasi testuali dei pazienti, contrarian take)
  frasi_pazienti: string[];
  convinzione_da_ribaltare: string;
  profilo_detestato: string;
  pubblicazione_automatica: boolean;
  // Pilota automatico delle scoperte: orari italiani "HH:MM" e argomenti
  auto_orari?: string[];
  auto_temi?: string;
  identita_core: string;
  story_templates?: string[];
  // Post template (decorative SVG overlay)
  post_template_id?: string | null;
  post_template_color_role?: 'primary' | 'secondary' | 'terziario';
  post_template_opacity?: number;
  raw_analysis?: any;
}

export const EMPTY_BRAND: BrandProfile = {
  nome_business: '',
  professione: null,
  professione_custom: '',
  descrizione: '',
  categorie: [],
  servizi: [],
  target_pazienti: '',
  citta: '',
  tono_voce: 'professionale',
  vantaggi_competitivi: [],
  mission: '',
  temi_chiave: [],
  cta_suggerite: [],
  persona_scrittura: 'noi',
  colore_primario: '#554697',
  colore_secondario: '#E6007E',
  colore_terziario: '#1a1a2e',
  font_intestazioni: 'Montserrat',
  font_body: 'Montserrat',
  logo_url: '',
  avatar_url: '',
  location_photos: [],
  gallery_photos: [],
  parole_da_evitare: [],
  frasi_pazienti: [],
  convinzione_da_ribaltare: '',
  profilo_detestato: '',
  pubblicazione_automatica: false,
  identita_core: '',
};

/**
 * Categorie storiche (fisioterapia). Le schermate del brand kit usano
 * categorieOptionsFor(professione, selezionate) cosi un nutrizionista vede
 * "Nutrizione Sportiva" e non "Fisioterapia Pediatrica".
 */
export const CATEGORIE_OPTIONS = categorieOptionsFor('fisioterapista');

export { categorieOptionsFor };

export const TONO_OPTIONS = [
  { value: 'professionale', label: 'Professionale' },
  { value: 'empatico', label: 'Empatico' },
  { value: 'informale', label: 'Informale' },
  { value: 'tecnico', label: 'Tecnico' },
];

export const PERSONA_OPTIONS = [
  { value: 'io', label: 'Io — prima persona singolare' },
  { value: 'noi', label: 'Noi — prima persona plurale' },
];

export const FONT_OPTIONS = [
  'Montserrat', 'Poppins', 'Inter', 'Raleway', 'Playfair Display',
  'Nunito', 'Lato', 'Oswald', 'Merriweather', 'Roboto',
  'DM Sans', 'Quicksand', 'Josefin Sans', 'Ubuntu', 'Bebas Neue',
];
