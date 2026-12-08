/** Side-by-side comparison of proposed values with the published school (validation queue). */
import { FIELD_LABELS, normalizeText } from "./consensus";
import { DECLARED_STATUSES } from "./links";
import type { Etablissement } from "./types";

export const EXTRA_LABELS: Record<string, string> = {
  ...FIELD_LABELS,
  departement: "Département",
  arrondissement: "Arrondissement",
  lyceeLevels: "Lycée : niveaux",
  collegeLevels: "Collège : niveaux",
  collegeFilieres: "Collège : filières",
  conventionnement: "Conventionnement",
  agrementDetail: "Type d'agrément",
  arreteNumber: "Arrêté n°",
  arreteDate: "Date de l'arrêté",
  infrastructure: "Infrastructures",
  nature: "Nature",
  agrement: "Statut",
  arrondissementInferred: "Arrondissement déduit de la position",
  status: "État de publication",
  cycles: "Cycles",
  lyceeSeries: "Lycée : séries",
  source: "Source",
  compte: "Compte",
  departements: "Départements",
  role: "Rôle",
  active: "Actif",
  expiresAt: "Expiration",
};

export function publishedValue(e: Etablissement | null, key: string): unknown {
  if (!e) return null;
  switch (key) {
    case "name": return e.nom;
    case "acronym": return e.sigle;
    case "address": return e.adresse;
    case "departement": return e.departement;
    case "arrondissement": return e.arrondissement;
    case "phones": return e.telephones;
    case "email": return e.email;
    case "hours": return e.horaires ?? null;
    case "capacity": return e.capacite;
    case "levels": return e.niveaux;
    case "series": return e.lycee?.series ?? [];
    case "lyceeLevels": return e.lycee?.niveaux ?? null;
    case "collegeLevels": return e.college?.niveaux ?? null;
    case "collegeFilieres": return e.college?.filieres ?? null;
    case "declaredStatus": return e.agrement;
    case "conventionnement": return e.conventionnement;
    case "agrementDetail": return e.agrementDetail;
    case "arreteNumber": return e.arrete?.numero ?? null;
    case "arreteDate": return e.arrete?.date ?? null;
    case "studentsTotal": return e.eleves.total;
    case "studentsGirls": return e.eleves.filles;
    case "teachersTotal": return e.enseignants.total;
    case "teachersWomen": return e.enseignants.femmes;
    case "adminTotal": return e.administratif.total;
    case "adminWomen": return e.administratif.femmes;
    case "infrastructure": return e.infrastructures;
    default: return null;
  }
}

export function show(key: string, v: unknown): string {
  if (v == null || v === "" || (Array.isArray(v) && !v.length)) return "—";
  if (key === "declaredStatus") return DECLARED_STATUSES[v as keyof typeof DECLARED_STATUSES] ?? String(v);
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "object") return Object.entries(v as Record<string, unknown>).filter(([, x]) => x != null).map(([k, x]) => `${k} : ${x}`).join(" · ") || "—";
  return typeof v === "number" ? v.toLocaleString("fr-FR") : String(v);
}

export function differs(key: string, a: unknown, b: unknown): boolean {
  if (b == null || b === "" || (Array.isArray(b) && !b.length)) return false;
  if (typeof b === "number" || typeof a === "number") return Number(a) !== Number(b);
  if (Array.isArray(a) || Array.isArray(b)) {
    const n = (x: unknown) => [...new Set(((x as unknown[]) ?? []).map((y) => normalizeText(y)))].sort().join("|");
    return n(a) !== n(b);
  }
  if (typeof b === "object") {
    const x = (a ?? {}) as Record<string, unknown>;
    return Object.entries(b as Record<string, unknown>).some(([k, v]) => v != null && v !== "" && x[k] !== v);
  }
  return normalizeText(a) !== normalizeText(b);
}
