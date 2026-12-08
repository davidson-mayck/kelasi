import type { Etablissement } from "./types";

export function departementSlug(d: string): string {
  return d
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
}

export function nomCourt(e: Etablissement): string {
  return e.sigle ?? e.nom;
}

export function formeDe(e: Etablissement): "carre" | "cercle" | "triangle" {
  if (e.niveaux.some((n) => n.startsWith("Université"))) return "triangle";
  if (e.niveaux.some((n) => n === "CET" || n === "LET" || n === "Centre de formation")) return "cercle";
  return "carre";
}

export const nf = (n: number | null | undefined) => (n == null ? "n.d." : n.toLocaleString("fr-FR"));

export const pct = (x: number | null | undefined, d = 1) =>
  x == null ? "n.d." : `${(x * 100).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d })} %`;
