/** Canonical JSON (recursively sorted keys): jsonb does not keep key order, so hashes must not depend on it. */
export function canonicalJson(v: unknown): string {
  if (v === undefined) return "null";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
    .join(",")}}`;
}

/** Field-level differences between two flat records (arrays compared by value). */
export function diffFields(before: Record<string, unknown>, after: Record<string, unknown>) {
  const out: { field: string; before: unknown; after: unknown }[] = [];
  for (const k of Object.keys(after)) {
    if (after[k] === undefined) continue;
    const b = before[k] ?? null;
    const a = after[k] ?? null;
    if (canonicalJson(b) !== canonicalJson(a)) out.push({ field: k, before: b, after: a });
  }
  return out;
}
