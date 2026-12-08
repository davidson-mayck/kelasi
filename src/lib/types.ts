export type Agrement = "public" | "agree" | "en_cours" | "non_agree" | "non_renseigne";

export type Niveau =
  | "Préscolaire"
  | "Primaire"
  | "CEG"
  | "CET"
  | "LEG"
  | "LET"
  | "Centre de formation"
  | "Université publique"
  | "Université privée agréée";

export interface Effectif {
  total: number | null;
  filles?: number | null;
  femmes?: number | null;
}

export interface ExamenAnnee {
  annee: string;
  inscrits: number | null;
  inscritesF: number | null;
  admis: number | null;
  admisesF: number | null;
}

export interface Position {
  lat: number;
  lng: number;
  approx: boolean;
  /** "rue" : placée sur la rue ; "quartier" : au centre du quartier ou de l'arrondissement. */
  precision?: "gps" | "rue" | "quartier" | "manual" | null;
  source?: string | null;
}

export interface Etablissement {
  id?: string;
  slug: string;
  nom: string;
  sigle: string | null;
  nature: "Public" | "Privé";
  agrement: Agrement;
  agrementDetail: string | null;
  conventionnement: string | null;
  departement: string;
  arrondissement: number | null;
  /** Vrai quand l'arrondissement vient du géocodage et non de l'adresse. */
  arrondissementDeduit?: boolean;
  adresse: string | null;
  telephones: string[];
  email: string | null;
  horaires?: string | null;
  arrete?: { numero: string | null; date: string | null } | null;
  niveaux: Niveau[];
  cycles: string;
  lycee: { niveaux: string | null; series: string[] } | null;
  college: { niveaux: string | null; filieres: string | null } | null;
  source: string | null;
  eleves: { total: number | null; filles: number | null };
  enseignants: { total: number | null; femmes: number | null };
  administratif: { total: number | null; femmes: number | null };
  capacite: number | null;
  infrastructures: Record<string, number | null>;
  examens: Record<string, ExamenAnnee[]>;
  position: Position | null;
}
