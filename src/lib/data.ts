import { DEPARTEMENTS } from "./config";
import { departementSlug } from "./format";
import { publishedSchools } from "./server/schools";
import type { Etablissement } from "./types";

export { departementSlug, formeDe, nf, nomCourt, pct } from "./format";

/** Published schools only (public pages never see drafts or archived schools). */
export async function etablissements(): Promise<Etablissement[]> {
  return publishedSchools();
}

export async function parSlug(slug: string): Promise<Etablissement | undefined> {
  return (await publishedSchools()).find((e) => e.slug === slug);
}

export async function duDepartement(d: string): Promise<Etablissement[]> {
  return (await publishedSchools()).filter((e) => e.departement === d);
}

export function departementDepuisSlug(slug: string): string | undefined {
  return DEPARTEMENTS.find((d) => departementSlug(d) === slug);
}
