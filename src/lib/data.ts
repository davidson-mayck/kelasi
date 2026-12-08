import brut from "@/data/etablissements.json";
import { DEPARTEMENTS } from "./config";
import { departementSlug } from "./format";
import type { Etablissement } from "./types";

export { departementSlug, formeDe, nf, nomCourt, pct } from "./format";

export const ETABLISSEMENTS = (brut as { etablissements: Etablissement[] }).etablissements;

export function parSlug(slug: string): Etablissement | undefined {
  return ETABLISSEMENTS.find((e) => e.slug === slug);
}

export function departementDepuisSlug(slug: string): string | undefined {
  return DEPARTEMENTS.find((d) => departementSlug(d) === slug);
}

export function duDepartement(d: string): Etablissement[] {
  return ETABLISSEMENTS.filter((e) => e.departement === d);
}
