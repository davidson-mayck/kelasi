/**
 * Consensus engine for public contributions (pure, unit-tested).
 *
 * 1. Group: by the school picked; "école absente" submissions are clustered when their normalised
 *    names agree at the rule threshold and their positions are within 200 m.
 * 2. Normalise text: lower case, no accents or punctuation, abbreviations expanded.
 * 3. Compare field by field (text: best of Levenshtein ratio and word overlap; lists: overlap;
 *    numbers: within the number tolerance; positions: within tolerance of the group's median point).
 *    Two submissions agree when the share of matching required fields reaches the threshold.
 * 4. Reference = the submission agreeing with the most others. Consensus when it and the submissions
 *    agreeing with it reach the minimum.
 * 5. Consolidated record: mode for text and lists, median for numbers and position. Fields without
 *    enough agreement are left out and listed as unresolved.
 */
import { fold } from "./text";

export type FieldKind = "text" | "list" | "number" | "position";

export const FIELD_KINDS: Record<string, FieldKind> = {
  name: "text",
  acronym: "text",
  address: "text",
  quartier: "text",
  declaredStatus: "text",
  hours: "text",
  email: "text",
  phones: "list",
  levels: "list",
  series: "list",
  studentsTotal: "number",
  studentsGirls: "number",
  teachersTotal: "number",
  teachersWomen: "number",
  adminTotal: "number",
  adminWomen: "number",
  capacity: "number",
  position: "position",
};

export const FIELD_LABELS: Record<string, string> = {
  name: "Nom",
  acronym: "Sigle",
  address: "Adresse",
  quartier: "Quartier",
  declaredStatus: "Statut déclaré",
  hours: "Horaires",
  email: "E-mail",
  phones: "Téléphones",
  levels: "Niveaux",
  series: "Séries",
  studentsTotal: "Élèves",
  studentsGirls: "Filles",
  teachersTotal: "Enseignants",
  teachersWomen: "Enseignantes",
  adminTotal: "Personnel administratif",
  adminWomen: "Personnel administratif (femmes)",
  capacity: "Capacité",
  position: "Position",
};

export type Values = Record<string, unknown> & { lat?: number | null; lng?: number | null };
export type Contribution = { id: string; schoolId: string | null; values: Values; createdAt: number };

export type ConsensusRule = {
  minMatches: number;
  threshold: number; // percent, 50..100
  positionToleranceM: number;
  numberTolerancePct: number;
  requiredFields: string[];
};

export const DEFAULT_REQUIRED_FIELDS = ["name", "address", "levels", "position"];
export const NEW_SCHOOL_RADIUS_M = 200;

// ------------------------------------------------------------------ normalisation

const ABBREVIATIONS: [RegExp, string][] = [
  [/\bc ?s\b/g, "complexe scolaire"],
  [/\bg ?s\b/g, "groupe scolaire"],
  [/\be ?p\b/g, "ecole primaire"],
  [/\bav\b/g, "avenue"],
];

export function normalizeText(s: unknown): string {
  let n = fold(typeof s === "string" ? s : s == null ? "" : String(s))
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  for (const [re, full] of ABBREVIATIONS) n = n.replace(re, full);
  return n;
}

const normItem = (v: unknown) => (typeof v === "string" && /^[\d\s.+]+$/.test(v) ? v.replace(/\D/g, "").replace(/^242/, "") : normalizeText(v));

export function levenshteinRatio(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}

/** Dice coefficient on words. */
export function wordOverlap(a: string, b: string): number {
  const x = new Set(a.split(" ").filter(Boolean));
  const y = new Set(b.split(" ").filter(Boolean));
  if (!x.size || !y.size) return 0;
  let inter = 0;
  for (const w of x) if (y.has(w)) inter++;
  return (2 * inter) / (x.size + y.size);
}

export function textSimilarity(a: unknown, b: unknown): number {
  const x = normalizeText(a);
  const y = normalizeText(b);
  return Math.max(levenshteinRatio(x, y), wordOverlap(x, y));
}

/** Jaccard overlap of two lists after normalisation (1 when both are empty). */
export function listOverlap(a: unknown[], b: unknown[]): number {
  const x = new Set(a.map(normItem).filter(Boolean));
  const y = new Set(b.map(normItem).filter(Boolean));
  if (!x.size && !y.size) return 1;
  let inter = 0;
  for (const v of x) if (y.has(v)) inter++;
  return inter / (x.size + y.size - inter);
}

export function numbersMatch(a: number, b: number, tolerancePct: number): boolean {
  return Math.abs(a - b) <= (tolerancePct / 100) * Math.max(Math.abs(a), Math.abs(b));
}

export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const posOf = (v: Values) => (typeof v.lat === "number" && typeof v.lng === "number" ? { lat: v.lat, lng: v.lng } : null);

export function medianPoint(list: Values[]): { lat: number; lng: number } | null {
  const pts = list.map(posOf).filter((p): p is { lat: number; lng: number } => !!p);
  if (!pts.length) return null;
  return { lat: median(pts.map((p) => p.lat)), lng: median(pts.map((p) => p.lng)) };
}

function present(v: Values, field: string): boolean {
  const kind = FIELD_KINDS[field] ?? "text";
  if (kind === "position") return !!posOf(v);
  const x = v[field];
  if (x == null || x === "") return false;
  if (Array.isArray(x)) return x.length > 0;
  return true;
}

/** Does `field` match between two submissions? `centre` is the group's median point. */
export function fieldMatches(field: string, a: Values, b: Values, rule: ConsensusRule, centre: { lat: number; lng: number } | null): boolean {
  const kind = FIELD_KINDS[field] ?? "text";
  const t = rule.threshold / 100;
  switch (kind) {
    case "position": {
      const pa = posOf(a);
      const pb = posOf(b);
      if (!pa || !pb || !centre) return false;
      return distanceM(pa, centre) <= rule.positionToleranceM && distanceM(pb, centre) <= rule.positionToleranceM;
    }
    case "number": {
      const x = Number(a[field]);
      const y = Number(b[field]);
      return Number.isFinite(x) && Number.isFinite(y) && numbersMatch(x, y, rule.numberTolerancePct);
    }
    case "list":
      return listOverlap((a[field] as unknown[]) ?? [], (b[field] as unknown[]) ?? []) >= t;
    default:
      return textSimilarity(a[field], b[field]) >= t;
  }
}

/** Share of required fields that match, over fields given by at least one of the two. */
export function agreement(a: Values, b: Values, rule: ConsensusRule, centre: { lat: number; lng: number } | null): number {
  let compared = 0;
  let matched = 0;
  for (const f of rule.requiredFields) {
    if (!present(a, f) && !present(b, f)) continue;
    compared++;
    if (present(a, f) && present(b, f) && fieldMatches(f, a, b, rule, centre)) matched++;
  }
  return compared ? matched / compared : 0;
}

export function agrees(a: Values, b: Values, rule: ConsensusRule, centre: { lat: number; lng: number } | null): boolean {
  return agreement(a, b, rule, centre) >= rule.threshold / 100 - 1e-9;
}

// ------------------------------------------------------------------ grouping

export function groupKey(c: Contribution): string {
  return c.schoolId ? `school:${c.schoolId}` : "new";
}

/** Groups by school; "école absente" submissions are clustered by name (threshold) and position (200 m). */
export function groupContributions(list: Contribution[], rule: ConsensusRule): Contribution[][] {
  const bySchool = new Map<string, Contribution[]>();
  const clusters: Contribution[][] = [];
  for (const c of [...list].sort((a, b) => a.createdAt - b.createdAt)) {
    if (c.schoolId) {
      const k = c.schoolId;
      (bySchool.get(k) ?? bySchool.set(k, []).get(k)!).push(c);
      continue;
    }
    const cluster = clusters.find((g) =>
      g.some((o) => {
        if (textSimilarity(o.values.name, c.values.name) < rule.threshold / 100) return false;
        const p = posOf(o.values);
        const q = posOf(c.values);
        return !p || !q || distanceM(p, q) <= NEW_SCHOOL_RADIUS_M;
      }),
    );
    if (cluster) cluster.push(c);
    else clusters.push([c]);
  }
  return [...bySchool.values(), ...clusters];
}

// ------------------------------------------------------------------ evaluation

export type GroupResult = {
  reached: boolean;
  referenceId: string;
  memberIds: string[];
  /** Consolidated values (only fields with enough agreement). lat/lng when the position is consolidated. */
  consolidated: Values;
  unresolved: string[];
  agreeCounts: Record<string, number>;
};

export function evaluateGroup(group: Contribution[], rule: ConsensusRule): GroupResult {
  const centre = medianPoint(group.map((g) => g.values));
  const counts: Record<string, number> = {};
  const agreeWith = new Map<string, Set<string>>();
  for (const a of group) agreeWith.set(a.id, new Set());
  for (let i = 0; i < group.length; i++)
    for (let j = i + 1; j < group.length; j++)
      if (agrees(group[i].values, group[j].values, rule, centre)) {
        agreeWith.get(group[i].id)!.add(group[j].id);
        agreeWith.get(group[j].id)!.add(group[i].id);
      }
  let ref = group[0];
  for (const c of group) {
    counts[c.id] = agreeWith.get(c.id)!.size;
    if (counts[c.id] > counts[ref.id]) ref = c;
  }
  const members = group.filter((c) => c.id === ref.id || agreeWith.get(ref.id)!.has(c.id));
  const reached = members.length >= rule.minMatches;
  const { consolidated, unresolved } = consolidate(members.map((m) => m.values), rule);
  return { reached, referenceId: ref.id, memberIds: members.map((m) => m.id), consolidated, unresolved, agreeCounts: counts };
}

/** Mode for text and lists, median for numbers and position; a field needs `threshold` % of members behind it. */
export function consolidate(values: Values[], rule: ConsensusRule): { consolidated: Values; unresolved: string[] } {
  const out: Values = {};
  const unresolved: string[] = [];
  const need = (rule.threshold / 100) * values.length - 1e-9;
  const fields = new Set<string>();
  for (const v of values) for (const f of Object.keys(FIELD_KINDS)) if (present(v, f)) fields.add(f);

  for (const f of fields) {
    const kind = FIELD_KINDS[f];
    const withF = values.filter((v) => present(v, f));
    if (kind === "position") {
      const c = medianPoint(withF)!;
      const support = withF.filter((v) => distanceM(posOf(v)!, c) <= rule.positionToleranceM).length;
      if (support >= need) {
        out.lat = c.lat;
        out.lng = c.lng;
      } else unresolved.push(f);
      continue;
    }
    if (kind === "number") {
      const m = median(withF.map((v) => Number(v[f])));
      const support = withF.filter((v) => numbersMatch(Number(v[f]), m, rule.numberTolerancePct)).length;
      if (support >= need) out[f] = Math.round(m);
      else unresolved.push(f);
      continue;
    }
    // text / list: mode of the normalised form, keeping the most common original spelling.
    const keyOf = (x: unknown) => (kind === "list" ? [...new Set((x as unknown[]).map(normItem))].sort().join("|") : normalizeText(x));
    const tally = new Map<string, { n: number; originals: Map<string, number>; sample: unknown }>();
    for (const v of withF) {
      const k = keyOf(v[f]);
      const t = tally.get(k) ?? { n: 0, originals: new Map(), sample: v[f] };
      t.n++;
      const o = JSON.stringify(v[f]);
      t.originals.set(o, (t.originals.get(o) ?? 0) + 1);
      tally.set(k, t);
    }
    const best = [...tally.values()].sort((a, b) => b.n - a.n)[0];
    const original = JSON.parse([...best.originals.entries()].sort((a, b) => b[1] - a[1])[0][0]);
    const probe = { [f]: original } as Values;
    const support = withF.filter((v) => fieldMatches(f, v, probe, rule, null)).length;
    if (support >= need) out[f] = original;
    else unresolved.push(f);
  }
  return { consolidated: out, unresolved };
}

/** Evaluates every group of undecided submissions with the current rule. */
export function evaluateAll(list: Contribution[], rule: ConsensusRule): { group: Contribution[]; result: GroupResult }[] {
  return groupContributions(list, rule).map((group) => ({ group, result: evaluateGroup(group, rule) }));
}
