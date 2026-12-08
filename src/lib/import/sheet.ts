/**
 * Pure parser for the "Données_Établissements" sheet export (row 2 = headers, data from row 3)
 * and data/positions.csv. Port of the former scripts/build_data.py; used by scripts/import.ts.
 */
import { fold } from "../text";

export const SESSIONS = ["2021-2022", "2022-2023", "2023-2024", "2024-2025", "2025-2026"] as const;
export const HEADCOUNT_YEAR = "2025-2026";
const MISSING = new Set(["", "n.a.", "n.d.", "à renseigner", "non précisé dans la fiche"]);

const ARRONDISSEMENTS: Record<number, string> = {
  1: "Makélékélé", 2: "Bacongo", 3: "Poto-Poto", 4: "Moungali", 5: "Ouenzé", 6: "Talangaï", 7: "Mfilou", 8: "Madibou", 9: "Djiri",
};

export type Unreadable = { school: string; column: string; value: string };

export type ImportedExam = { exam: string; session: string; registered: number | null; registeredGirls: number | null; passed: number | null; passedGirls: number | null };

export type ImportedSchool = {
  slug: string;
  name: string;
  acronym: string | null;
  nature: "Public" | "Privé";
  agrement: "public" | "agree" | "en_cours" | "non_agree" | "non_renseigne";
  agrementDetail: string | null;
  conventionnement: string | null;
  departement: string;
  arrondissement: number | null;
  arrondissementInferred: boolean;
  address: string | null;
  phones: string[];
  cycles: string;
  levels: string[];
  lyceeLevels: string | null;
  lyceeSeries: string[];
  collegeLevels: string | null;
  collegeFilieres: string | null;
  source: string | null;
  capacity: number | null;
  headcount: { studentsTotal: number | null; studentsGirls: number | null; teachersTotal: number | null; teachersWomen: number | null; adminTotal: number | null; adminWomen: number | null };
  infrastructure: Record<string, number | null>;
  exams: ImportedExam[];
  position: ImportedPosition | null;
};

export type ImportedPosition = { lat: number; lng: number; approximate: boolean; precision: "gps" | "rue" | "quartier" | "manual"; source: string | null; arrondissement: number | null };

export const isMissing = (v: string | null | undefined) => MISSING.has((v ?? "").trim().toLowerCase());

/** Number cell: missing markers → null; spaces (incl. non-breaking) inside numbers are stripped. */
export function parseNumber(v: string | null | undefined, onUnreadable?: (raw: string) => void): number | null {
  const raw = (v ?? "").trim();
  if (isMissing(raw)) return null;
  const s = raw.replace(/[\s  ]/g, "");
  if (/^\d+$/.test(s)) return Number(s);
  onUnreadable?.(raw);
  return null;
}

export const parseText = (v: string | null | undefined) => (isMissing(v) ? null : (v ?? "").trim());

export function slugify(s: string): string {
  return fold(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "");
}

/** Arrondissement only when the address names it ("Arrondissement 8", "Madibou"); never guessed. */
export function arrondissementFromAddress(addr: string | null): number | null {
  if (!addr) return null;
  const a = fold(addr);
  const m = a.match(/arrondissement\s*0?(\d)/);
  if (m) return Number(m[1]);
  for (const [n, name] of Object.entries(ARRONDISSEMENTS)) if (a.includes(fold(name))) return Number(n);
  return null;
}

export function mapAgrement(statut: string, agr: string): ImportedSchool["agrement"] {
  if (statut.trim() === "Public") return "public";
  const a = agr.trim();
  if (a === "Définitif" || a === "Provisoire") return "agree";
  if (a === "Candidat") return "en_cours";
  if (a === "Non agréé") return "non_agree";
  return "non_renseigne";
}

export function parsePositionsCsv(csv: string): Map<string, ImportedPosition> {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim());
  const header = splitCsvLine(lines[0]);
  const out = new Map<string, ImportedPosition>();
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const r = Object.fromEntries(header.map((h, i) => [h, (cells[i] ?? "").trim()]));
    if (!r.slug || !r.lat || !r.lng) continue;
    const precision = (["gps", "rue", "quartier", "manual"].includes(r.precision) ? r.precision : "manual") as ImportedPosition["precision"];
    out.set(r.slug, {
      lat: Number(r.lat),
      lng: Number(r.lng),
      approximate: ["1", "oui", "true"].includes(r.approximative.toLowerCase()),
      precision,
      source: r.source || null,
      arrondissement: /^\d$/.test(r.arrondissement) ? Number(r.arrondissement) : null,
    });
  }
  return out;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

export type ImportResult = { schools: ImportedSchool[]; unreadable: Unreadable[]; infrastructureTypes: string[] };

export function parseSheet(values: string[][], positions: Map<string, ImportedPosition>): ImportResult {
  const header = values[1];
  const width = header.length;
  const rows: string[][] = values.slice(2).filter((r) => r && (r[0] ?? "").trim()).map((r) => [...r, ...Array<string>(Math.max(0, width - r.length)).fill("")]);
  const infraTypes = header.slice(25, 38).map((h) => h.trim());
  const unreadable: Unreadable[] = [];
  const seen = new Map<string, number>();
  const schools: ImportedSchool[] = [];

  for (const r of rows) {
    const name = r[0].trim();
    const num = (i: number) => parseNumber(r[i], (raw) => unreadable.push({ school: name, column: header[i], value: raw }));
    const statut = r[1].trim();
    const agr = (r[2] ?? "").trim();
    const cycles = r[7].trim();
    const levels: string[] = [];
    if (cycles.includes("Lycée")) levels.push("LET");
    if (cycles.includes("Collège")) levels.push("CET");

    let slug = slugify(name);
    const n = (seen.get(slug) ?? 0) + 1;
    seen.set(slug, n);
    if (n > 1) slug = `${slug}-${n}`;

    const address = parseText(r[5]);
    const exams = (offset: number, exam: string): ImportedExam[] => {
      const list = SESSIONS.map((session, i) => {
        const b = offset + i * 6;
        return { exam, session, registered: num(b), registeredGirls: num(b + 1), passed: num(b + 2), passedGirls: num(b + 3) };
      });
      return list.some((e) => e.registered) ? list : [];
    };
    const pos = positions.get(slug) ?? null;
    let arrondissement = arrondissementFromAddress(address);
    let inferred = false;
    if (arrondissement == null && pos?.arrondissement) {
      arrondissement = pos.arrondissement;
      inferred = true;
    }
    const acronym = name.match(/\(([^)]+)\)\s*$/)?.[1]?.trim() ?? null;

    schools.push({
      slug,
      name,
      acronym,
      nature: statut === "Public" ? "Public" : "Privé",
      agrement: mapAgrement(statut, agr),
      agrementDetail: statut === "Public" ? null : agr || null,
      conventionnement: parseText(r[3]),
      departement: r[4].trim() || "Brazzaville",
      arrondissement,
      arrondissementInferred: inferred,
      address,
      phones: (r[6] ?? "").split("/").map((t) => t.trim()).filter(Boolean),
      cycles,
      levels,
      lyceeLevels: cycles.includes("Lycée") ? parseText(r[8]) : null,
      lyceeSeries: cycles.includes("Lycée") ? (r[9] ?? "").split(",").map((s) => s.trim()).filter((s) => s && !isMissing(s)) : [],
      collegeLevels: cycles.includes("Collège") ? parseText(r[10]) : null,
      collegeFilieres: cycles.includes("Collège") ? parseText(r[11]) : null,
      source: parseText(r[12]),
      capacity: num(24),
      headcount: { studentsTotal: num(13), studentsGirls: num(14), teachersTotal: num(20), teachersWomen: num(21), adminTotal: num(22), adminWomen: num(23) },
      infrastructure: Object.fromEntries(infraTypes.map((t, i) => [t, num(25 + i)])),
      exams: [...exams(38, "BAC Technique"), ...exams(68, "BET")],
      position: pos,
    });
  }
  return { schools, unreadable, infrastructureTypes: infraTypes };
}
