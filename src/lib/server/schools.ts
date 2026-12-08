import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cache } from "react";
import { db, schema, type Tx } from "@/db";
import { departementSlug } from "@/lib/format";
import { diffFields } from "@/lib/audit-format";
import { cyclesFromLevels, isApproximate, type PositionInput, type SchoolInput } from "@/lib/school-input";
import { slugify } from "@/lib/import/sheet";
import type { Etablissement, ExamenAnnee, Niveau } from "@/lib/types";
import { audit, type Actor } from "./audit";

type SchoolRow = typeof schema.schools.$inferSelect;
type PositionRow = typeof schema.schoolPositions.$inferSelect;

export type AdminSchool = Etablissement & { id: string; status: SchoolRow["status"]; updatedAt: Date };

/** Current position per school = latest row. */
async function currentPositions(ids: string[]): Promise<Map<string, PositionRow>> {
  if (!ids.length) return new Map();
  const rows = await db
    .selectDistinctOn([schema.schoolPositions.schoolId])
    .from(schema.schoolPositions)
    .where(inArray(schema.schoolPositions.schoolId, ids))
    .orderBy(schema.schoolPositions.schoolId, desc(schema.schoolPositions.setAt), desc(schema.schoolPositions.id));
  return new Map(rows.map((r) => [r.schoolId, r]));
}

async function hydrate(rows: SchoolRow[]): Promise<AdminSchool[]> {
  const ids = rows.map((r) => r.id);
  if (!ids.length) return [];
  const [pos, heads, infra, exams] = await Promise.all([
    currentPositions(ids),
    db.select().from(schema.schoolHeadcounts).where(inArray(schema.schoolHeadcounts.schoolId, ids)).orderBy(desc(schema.schoolHeadcounts.schoolYear)),
    db
      .select({ schoolId: schema.schoolInfrastructure.schoolId, label: schema.infrastructureTypes.label, quantity: schema.schoolInfrastructure.quantity, order: schema.infrastructureTypes.sortOrder })
      .from(schema.schoolInfrastructure)
      .innerJoin(schema.infrastructureTypes, eq(schema.infrastructureTypes.id, schema.schoolInfrastructure.typeId))
      .where(inArray(schema.schoolInfrastructure.schoolId, ids))
      .orderBy(asc(schema.infrastructureTypes.sortOrder), asc(schema.infrastructureTypes.id)),
    db.select().from(schema.schoolExams).where(inArray(schema.schoolExams.schoolId, ids)).orderBy(asc(schema.schoolExams.session)),
  ]);
  const headBy = new Map<string, (typeof heads)[number]>();
  for (const h of heads) if (!headBy.has(h.schoolId)) headBy.set(h.schoolId, h);
  const infraBy = new Map<string, Record<string, number | null>>();
  for (const i of infra) (infraBy.get(i.schoolId) ?? infraBy.set(i.schoolId, {}).get(i.schoolId)!)[i.label] = i.quantity;
  const examBy = new Map<string, Record<string, ExamenAnnee[]>>();
  for (const e of exams) {
    const m = examBy.get(e.schoolId) ?? examBy.set(e.schoolId, {}).get(e.schoolId)!;
    (m[e.exam] ??= []).push({ annee: e.session, inscrits: e.registered, inscritesF: e.registeredGirls, admis: e.passed, admisesF: e.passedGirls });
  }
  return rows.map((r) => {
    const p = pos.get(r.id);
    const h = headBy.get(r.id);
    const hasLycee = r.levels.some((l) => l === "LET" || l === "LEG") || (r.cycles ?? "").includes("Lycée");
    const hasCollege = r.levels.some((l) => l === "CET" || l === "CEG") || (r.cycles ?? "").includes("Collège");
    return {
      id: r.id,
      status: r.status,
      updatedAt: r.updatedAt,
      slug: r.slug,
      nom: r.name,
      sigle: r.acronym,
      nature: r.nature === "Public" ? "Public" : "Privé",
      agrement: r.agrement,
      agrementDetail: r.agrementDetail,
      conventionnement: r.conventionnement,
      departement: r.departement,
      arrondissement: r.arrondissement,
      arrondissementDeduit: r.arrondissementInferred,
      adresse: r.address,
      telephones: r.phones,
      email: r.email,
      horaires: r.hours,
      arrete: r.arreteNumber || r.arreteDate ? { numero: r.arreteNumber, date: r.arreteDate } : null,
      niveaux: r.levels as Niveau[],
      cycles: r.cycles ?? cyclesFromLevels(r.levels),
      lycee: hasLycee ? { niveaux: r.lyceeLevels, series: r.lyceeSeries } : null,
      college: hasCollege ? { niveaux: r.collegeLevels, filieres: r.collegeFilieres } : null,
      source: r.source,
      eleves: { total: h?.studentsTotal ?? null, filles: h?.studentsGirls ?? null },
      enseignants: { total: h?.teachersTotal ?? null, femmes: h?.teachersWomen ?? null },
      administratif: { total: h?.adminTotal ?? null, femmes: h?.adminWomen ?? null },
      capacite: r.capacity,
      infrastructures: infraBy.get(r.id) ?? {},
      examens: examBy.get(r.id) ?? {},
      position: p ? { lat: p.lat, lng: p.lng, approx: p.approximate, precision: p.precision, source: p.source } : null,
    };
  });
}

/** Public pages read only published schools. Memoised per request. */
export const publishedSchools = cache(async (): Promise<AdminSchool[]> => {
  const rows = await db.select().from(schema.schools).where(eq(schema.schools.status, "published")).orderBy(asc(schema.schools.name));
  return hydrate(rows);
});

export async function adminSchools(opts: { departements?: string[] | null; includeArchived?: boolean } = {}): Promise<AdminSchool[]> {
  const conds = [];
  if (opts.departements) conds.push(inArray(schema.schools.departement, opts.departements.length ? opts.departements : ["__none__"]));
  if (!opts.includeArchived) conds.push(sql`${schema.schools.status} <> 'archived'`);
  const rows = await db.select().from(schema.schools).where(conds.length ? and(...conds) : undefined).orderBy(asc(schema.schools.name));
  return hydrate(rows);
}

export async function schoolById(id: string): Promise<AdminSchool | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await db.select().from(schema.schools).where(eq(schema.schools.id, id)).limit(1);
  return (await hydrate(rows))[0] ?? null;
}

export async function positionHistory(schoolId: string) {
  return db.select().from(schema.schoolPositions).where(eq(schema.schoolPositions.schoolId, schoolId)).orderBy(desc(schema.schoolPositions.setAt), desc(schema.schoolPositions.id));
}

// ------------------------------------------------------------------ writes

async function uniqueSlug(tx: Tx, name: string): Promise<string> {
  const base = slugify(name) || "etablissement";
  const rows = await tx.select({ slug: schema.schools.slug }).from(schema.schools).where(sql`${schema.schools.slug} LIKE ${base + "%"}`);
  const taken = new Set(rows.map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

function flatOf(r: SchoolRow | null) {
  if (!r) return {} as Record<string, unknown>;
  return {
    name: r.name, acronym: r.acronym, nature: r.nature, agrement: r.agrement, agrementDetail: r.agrementDetail, arreteNumber: r.arreteNumber,
    arreteDate: r.arreteDate, conventionnement: r.conventionnement, departement: r.departement, arrondissement: r.arrondissement,
    arrondissementInferred: r.arrondissementInferred, address: r.address, phones: r.phones, email: r.email, hours: r.hours, capacity: r.capacity,
    cycles: r.cycles, levels: r.levels, lyceeLevels: r.lyceeLevels, lyceeSeries: r.lyceeSeries, collegeLevels: r.collegeLevels,
    collegeFilieres: r.collegeFilieres, source: r.source, status: r.status,
  } as Record<string, unknown>;
}

export type SaveOptions = { publish?: boolean; status?: SchoolRow["status"]; action?: string; allowNewInfraTypes?: boolean };

/**
 * Creates or updates a school with a partial or full input. Writes one audit entry with field-level
 * before/after (including headcounts, infrastructure and exams). Returns the saved row.
 */
export async function saveSchool(tx: Tx, actor: Actor, id: string | null, input: Partial<SchoolInput>, opts: SaveOptions = {}) {
  const [before] = id ? await tx.select().from(schema.schools).where(eq(schema.schools.id, id)).limit(1).for("update") : [null];
  if (id && !before) throw Object.assign(new Error("Établissement introuvable."), { status: 404 });

  const v: Partial<typeof schema.schools.$inferInsert> = {};
  const keys = ["name", "acronym", "nature", "agrement", "agrementDetail", "arreteNumber", "arreteDate", "conventionnement", "departement", "address", "phones", "email", "hours", "capacity", "levels", "lyceeLevels", "lyceeSeries", "collegeLevels", "collegeFilieres", "source"] as const;
  for (const k of keys) if (input[k] !== undefined) (v as Record<string, unknown>)[k] = input[k];
  if (input.arrondissement !== undefined) {
    v.arrondissement = input.arrondissement;
    v.arrondissementInferred = false;
  }
  if (input.levels) v.cycles = cyclesFromLevels(input.levels);
  if (v.nature === "Public") v.agrement = "public";
  if (opts.status) v.status = opts.status;
  if (opts.publish) v.status = "published";
  if (v.status === "published" && before?.status !== "published") v.publishedAt = new Date();

  let row: SchoolRow;
  if (before) {
    [row] = await tx.update(schema.schools).set({ ...v, updatedAt: new Date() }).where(eq(schema.schools.id, before.id)).returning();
  } else {
    if (!v.name || !v.departement) throw Object.assign(new Error("Nom et département obligatoires."), { status: 400 });
    [row] = await tx.insert(schema.schools).values({ ...(v as typeof schema.schools.$inferInsert), slug: await uniqueSlug(tx, v.name), status: v.status ?? "draft" }).returning();
  }
  const changes = diffFields(flatOf(before), flatOf(row));

  if (input.headcount) {
    const h = input.headcount;
    const [old] = await tx.select().from(schema.schoolHeadcounts).where(and(eq(schema.schoolHeadcounts.schoolId, row.id), eq(schema.schoolHeadcounts.schoolYear, h.schoolYear))).limit(1);
    const vals = { studentsTotal: h.studentsTotal, studentsGirls: h.studentsGirls, teachersTotal: h.teachersTotal, teachersWomen: h.teachersWomen, adminTotal: h.adminTotal, adminWomen: h.adminWomen };
    for (const c of diffFields((old ?? {}) as Record<string, unknown>, vals)) changes.push({ ...c, field: `effectifs ${h.schoolYear}.${c.field}` });
    await tx
      .insert(schema.schoolHeadcounts)
      .values({ schoolId: row.id, schoolYear: h.schoolYear, ...vals })
      .onConflictDoUpdate({ target: [schema.schoolHeadcounts.schoolId, schema.schoolHeadcounts.schoolYear], set: vals });
  }
  if (input.infrastructure) {
    const types = await tx.select().from(schema.infrastructureTypes);
    const byLabel = new Map(types.map((t) => [t.label, t]));
    const old = await tx.select().from(schema.schoolInfrastructure).where(eq(schema.schoolInfrastructure.schoolId, row.id));
    const oldBy = new Map(old.map((o) => [o.typeId, o.quantity]));
    for (const [label, qty] of Object.entries(input.infrastructure)) {
      let t = byLabel.get(label);
      if (!t) {
        if (opts.allowNewInfraTypes === false) throw Object.assign(new Error("Seul un administrateur peut ajouter un type d'infrastructure."), { status: 403 });
        [t] = await tx.insert(schema.infrastructureTypes).values({ label }).onConflictDoNothing().returning();
        t ??= (await tx.select().from(schema.infrastructureTypes).where(eq(schema.infrastructureTypes.label, label)))[0];
        byLabel.set(label, t);
      }
      const prev = oldBy.get(t.id) ?? null;
      if (prev !== qty) changes.push({ field: `infrastructure.${label}`, before: prev, after: qty });
      await tx
        .insert(schema.schoolInfrastructure)
        .values({ schoolId: row.id, typeId: t.id, quantity: qty })
        .onConflictDoUpdate({ target: [schema.schoolInfrastructure.schoolId, schema.schoolInfrastructure.typeId], set: { quantity: qty } });
    }
  }
  if (input.exams) {
    for (const e of input.exams) {
      const [old] = await tx
        .select()
        .from(schema.schoolExams)
        .where(and(eq(schema.schoolExams.schoolId, row.id), eq(schema.schoolExams.exam, e.exam), eq(schema.schoolExams.session, e.session)))
        .limit(1);
      const vals = { registered: e.registered, registeredGirls: e.registeredGirls, passed: e.passed, passedGirls: e.passedGirls };
      for (const c of diffFields((old ?? {}) as Record<string, unknown>, vals)) changes.push({ ...c, field: `${e.exam} ${e.session}.${c.field}` });
      await tx
        .insert(schema.schoolExams)
        .values({ schoolId: row.id, exam: e.exam, session: e.session, ...vals })
        .onConflictDoUpdate({ target: [schema.schoolExams.schoolId, schema.schoolExams.exam, schema.schoolExams.session], set: vals });
    }
  }
  if (changes.length || !before) {
    await audit(tx, { actor, action: opts.action ?? (before ? "school.update" : "school.create"), entity: "school", entityId: row.id, changes });
  }
  return { row, before, changes };
}

export async function setPosition(tx: Tx, actor: Actor, schoolId: string, p: PositionInput & { approximate?: boolean }) {
  const [prev] = await tx
    .select()
    .from(schema.schoolPositions)
    .where(eq(schema.schoolPositions.schoolId, schoolId))
    .orderBy(desc(schema.schoolPositions.setAt), desc(schema.schoolPositions.id))
    .limit(1);
  const approximate = p.approximate ?? isApproximate(p.precision);
  const [row] = await tx
    .insert(schema.schoolPositions)
    .values({ schoolId, lat: p.lat, lng: p.lng, precision: p.precision, approximate, source: p.source ?? null, setBy: actor.label })
    .returning();
  const pick = (r?: PositionRow) => (r ? { lat: r.lat, lng: r.lng, approximate: r.approximate, precision: r.precision, source: r.source } : null);
  await audit(tx, { actor, action: "school.position", entity: "school", entityId: schoolId, changes: [{ field: "position", before: pick(prev), after: pick(row) }] });
  await tx.update(schema.schools).set({ updatedAt: new Date() }).where(eq(schema.schools.id, schoolId));
  return row;
}

/** Refreshes the public pages that show this school: home, lists, its département and its fiche. */
export function revalidateSchool(s: { slug: string; departement: string }, previousDepartement?: string | null) {
  try {
    revalidatePath("/");
    revalidatePath("/etablissements");
    revalidatePath(`/etablissements/${departementSlug(s.departement)}`);
    if (previousDepartement && previousDepartement !== s.departement) revalidatePath(`/etablissements/${departementSlug(previousDepartement)}`);
    revalidatePath(`/etablissement/${s.slug}`);
  } catch {
    // Outside a request (scripts): nothing to revalidate.
  }
}
