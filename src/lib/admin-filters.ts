/** Filters of the back-office school table (also used by exports). Pure. */
import { correspond } from "./stats";
import type { Etablissement } from "./types";

export type AdminFilter = {
  q?: string;
  statut?: string[];
  niveau?: string[];
  serie?: string;
  arr?: string;
  departement?: string;
  etat?: string; // draft | published | archived
  sansPosition?: boolean;
  approx?: boolean;
};

export function readFilter(sp: URLSearchParams | Record<string, string | string[] | undefined>): AdminFilter {
  const get = (k: string): string[] => {
    if (sp instanceof URLSearchParams) return sp.getAll(k);
    const v = sp[k];
    return v == null ? [] : Array.isArray(v) ? v : [v];
  };
  return {
    q: get("q")[0] || undefined,
    statut: get("statut").filter(Boolean),
    niveau: get("niveau").filter(Boolean),
    serie: get("serie")[0] || undefined,
    arr: get("arr")[0] || undefined,
    departement: get("departement")[0] || undefined,
    etat: get("etat")[0] || undefined,
    sansPosition: get("sans_position")[0] === "1",
    approx: get("approx")[0] === "1",
  };
}

export function applyFilter<T extends Etablissement & { status?: string }>(list: T[], f: AdminFilter): T[] {
  return list.filter(
    (e) =>
      (!f.q || correspond(e, f.q)) &&
      (!f.statut?.length || f.statut.includes(e.agrement)) &&
      (!f.niveau?.length || f.niveau.some((n) => e.niveaux.includes(n as never))) &&
      (!f.serie || (e.lycee?.series ?? []).includes(f.serie)) &&
      (!f.arr || String(e.arrondissement) === f.arr) &&
      (!f.departement || e.departement === f.departement) &&
      (!f.etat || e.status === f.etat) &&
      (!f.sansPosition || !e.position) &&
      (!f.approx || !!e.position?.approx),
  );
}

export function filterToQuery(f: AdminFilter): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  for (const s of f.statut ?? []) p.append("statut", s);
  for (const n of f.niveau ?? []) p.append("niveau", n);
  if (f.serie) p.set("serie", f.serie);
  if (f.arr) p.set("arr", f.arr);
  if (f.departement) p.set("departement", f.departement);
  if (f.etat) p.set("etat", f.etat);
  if (f.sansPosition) p.set("sans_position", "1");
  if (f.approx) p.set("approx", "1");
  return p.toString();
}
