/**
 * Imports the METP sheet export and the OSM positions into PostgreSQL. Repeatable: schools are matched
 * by slug, unchanged values write nothing, and a school already edited in the back-office is left alone
 * unless --overwrite is given. Positions are only added to schools that have none yet.
 *
 * Usage: DATABASE_URL=... npx tsx scripts/import.ts [data/raw_sheet.json] [data/positions.csv] [--overwrite]
 */
import { readFileSync } from "node:fs";
import { and, eq, ne, sql } from "drizzle-orm";
import { closeDb, db, schema } from "@/db";
import { parsePositionsCsv, parseSheet } from "@/lib/import/sheet";
import { STATUTS } from "@/lib/config";
import { saveSchool, setPosition } from "@/lib/server/schools";
import type { Actor } from "@/lib/server/audit";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const overwrite = process.argv.includes("--overwrite");
const sheetPath = args[0] ?? "data/raw_sheet.json";
const posPath = args[1] ?? "data/positions.csv";

async function main() {
  const values = JSON.parse(readFileSync(sheetPath, "utf8")).values as string[][];
  const positions = parsePositionsCsv(readFileSync(posPath, "utf8"));
  const { schools, unreadable, infrastructureTypes } = parseSheet(values, positions);
  const actor: Actor = { type: "system", id: null, label: `Import ${sheetPath}` };

  for (const [i, label] of infrastructureTypes.entries()) {
    await db.insert(schema.infrastructureTypes).values({ label, sortOrder: i + 1 }).onConflictDoNothing();
  }

  let created = 0, updated = 0, unchanged = 0, positioned = 0;
  const skipped: string[] = [];
  for (const s of schools) {
    await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(schema.schools).where(eq(schema.schools.slug, s.slug)).limit(1);
      if (existing && !overwrite) {
        const [{ n }] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(schema.auditLog)
          .where(and(eq(schema.auditLog.entity, "school"), eq(schema.auditLog.entityId, existing.id), ne(schema.auditLog.actorType, "system")));
        if (n > 0) {
          skipped.push(s.name);
          return;
        }
      }
      const { row, changes } = await saveSchool(
        tx,
        actor,
        existing?.id ?? null,
        {
          name: s.name, acronym: s.acronym, nature: s.nature, agrement: s.agrement, agrementDetail: s.agrementDetail, conventionnement: s.conventionnement,
          departement: s.departement as never, address: s.address, phones: s.phones, capacity: s.capacity, levels: s.levels, lyceeLevels: s.lyceeLevels,
          lyceeSeries: s.lyceeSeries, collegeLevels: s.collegeLevels, collegeFilieres: s.collegeFilieres, source: s.source,
          headcount: { schoolYear: "2025-2026", ...s.headcount }, infrastructure: s.infrastructure, exams: s.exams as never,
        },
        { publish: true, action: existing ? "school.import_update" : "school.import" },
      );
      // Slug must stay the sheet's one (positions.csv is keyed on it).
      if (row.slug !== s.slug) await tx.update(schema.schools).set({ slug: s.slug }).where(eq(schema.schools.id, row.id));
      // Arrondissement: from the address, else inferred from the geocoded position (flagged).
      await tx.update(schema.schools).set({ arrondissement: s.arrondissement, arrondissementInferred: s.arrondissementInferred }).where(eq(schema.schools.id, row.id));
      if (!existing) created++;
      else if (changes.length) updated++;
      else unchanged++;
      if (s.position) {
        const [has] = await tx.select({ id: schema.schoolPositions.id }).from(schema.schoolPositions).where(eq(schema.schoolPositions.schoolId, row.id)).limit(1);
        if (!has) {
          await setPosition(tx, actor, row.id, { lat: s.position.lat, lng: s.position.lng, precision: s.position.precision, source: s.position.source, approximate: s.position.approximate });
          positioned++;
        }
      }
    });
  }

  // ---------------------------------------------------------------- report
  const line = (k: string, v: unknown) => console.log(`  ${k.padEnd(34)} ${v}`);
  console.log(`\nImport KELASI : ${sheetPath} + ${posPath}`);
  line("Établissements lus", schools.length);
  line("Créés / mis à jour / inchangés", `${created} / ${updated} / ${unchanged}`);
  if (skipped.length) line("Ignorés (modifiés dans l'espace de gestion)", `${skipped.length} : ${skipped.join(" ; ")}`);
  console.log("\n  Par statut :");
  for (const k of Object.keys(STATUTS) as (keyof typeof STATUTS)[]) line(`    ${STATUTS[k].label}`, schools.filter((s) => s.agrement === k).length);
  const placed = schools.filter((s) => s.position);
  console.log("\n  Positions :");
  line("    Placés", `${placed.length} (rue : ${placed.filter((s) => s.position!.precision === "rue").length}, quartier : ${placed.filter((s) => s.position!.precision === "quartier").length})`);
  line("    Nouvelles positions enregistrées", positioned);
  line("    Arrondissement déduit de la position", schools.filter((s) => s.arrondissementInferred).length);
  const unplaced = schools.filter((s) => !s.position);
  console.log(`\n  Sans position (${unplaced.length}) :`);
  for (const s of unplaced) console.log(`    - ${s.name}${s.address ? ` (${s.address})` : ""}`);
  console.log(`\n  Valeurs illisibles (${unreadable.length}) :`);
  for (const u of unreadable) console.log(`    - ${u.school} · ${u.column} : « ${u.value} »`);
  const incoherent = schools.filter((s) => (s.headcount.studentsGirls ?? 0) > (s.headcount.studentsTotal ?? Infinity) || (s.headcount.adminWomen ?? 0) > (s.headcount.adminTotal ?? Infinity) || (s.headcount.teachersWomen ?? 0) > (s.headcount.teachersTotal ?? Infinity));
  console.log(`\n  Incohérences (partie > total, affichées comme telles sur la fiche) : ${incoherent.length}`);
  for (const s of incoherent) console.log(`    - ${s.name}`);
  await closeDb();
}

main().catch(async (e) => {
  console.error(e);
  await closeDb();
  process.exit(1);
});
