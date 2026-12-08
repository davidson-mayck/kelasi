import type { Agrement, Niveau } from "./types";

/** Les 15 départements de la République du Congo (DSFD §2.2). */
export const DEPARTEMENTS = [
  "Bouenza",
  "Brazzaville",
  "Congo-Oubangui",
  "Cuvette",
  "Cuvette-Ouest",
  "Djoué-Lefini",
  "Kouilou",
  "Lékoumou",
  "Likouala",
  "Niari",
  "Nkéni-Alima",
  "Plateaux",
  "Pointe-Noire",
  "Pool",
  "Sangha",
] as const;

export const ARRONDISSEMENTS_BRAZZAVILLE: Record<number, string> = {
  1: "Makélékélé",
  2: "Bacongo",
  3: "Poto-Poto",
  4: "Moungali",
  5: "Ouenzé",
  6: "Talangaï",
  7: "Mfilou",
  8: "Madibou",
  9: "Djiri",
};

/**
 * Ministères de tutelle (DSFD §2.1). Les adresses des portails officiels ont été
 * retirées du DSFD : le bouton « Découvrir » n'apparaît que lorsqu'une URL est renseignée.
 */
export const MINISTERES: { sigle: string; nom: string; url: string | null }[] = [
  { sigle: "MEPPSA", nom: "Enseignement préscolaire, primaire, secondaire et alphabétisation", url: null },
  { sigle: "METP", nom: "Enseignement technique et professionnel", url: null },
  { sigle: "MES", nom: "Enseignement supérieur", url: null },
];

/** Code couleur du statut (DSFD §3.2), complété d'un gris pour les statuts non renseignés. */
export const STATUTS: Record<Agrement, { label: string; color: string }> = {
  public: { label: "Public", color: "#1f8a4c" },
  agree: { label: "Privé agréé", color: "#1f5fbf" },
  en_cours: { label: "Agrément en cours", color: "#e07b00" },
  non_agree: { label: "Privé non agréé", color: "#c62828" },
  non_renseigne: { label: "Statut non renseigné", color: "#6b7280" },
};

/** Forme du marqueur selon le type d'enseignement (DSFD §3.2). */
export type Forme = "carre" | "cercle" | "triangle";
export const FORMES: Record<Forme, string> = {
  carre: "Enseignement général",
  cercle: "Technique et professionnel",
  triangle: "Supérieur",
};

export const NIVEAUX: Niveau[] = [
  "Préscolaire",
  "Primaire",
  "CEG",
  "CET",
  "LEG",
  "LET",
  "Centre de formation",
  "Université publique",
  "Université privée agréée",
];

export const NIVEAU_LIBELLES: Record<Niveau, string> = {
  Préscolaire: "Préscolaire",
  Primaire: "Primaire",
  CEG: "Collège d'enseignement général (CEG)",
  CET: "Collège d'enseignement technique (CET)",
  LEG: "Lycée d'enseignement général (LEG)",
  LET: "Lycée d'enseignement technique (LET)",
  "Centre de formation": "Centre de formation",
  "Université publique": "Université publique",
  "Université privée agréée": "Université privée agréée",
};

export const CENTRE_BRAZZAVILLE: [number, number] = [-4.265, 15.265];
export const CENTRE_CONGO: [number, number] = [-0.8, 15.2];
