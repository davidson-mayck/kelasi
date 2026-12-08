import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { actorOf, assertCan, requireApi } from "@/lib/server/auth";
import { HttpError, jsonHandler } from "@/lib/server/http";
import { revalidateSchool, saveSchool } from "@/lib/server/schools";
import { schoolInputSchema } from "@/lib/school-input";

/** Correct school information (agents: only schools of their départements, and only into them). */
export const PUT = jsonHandler(
  z.object({ school: schoolInputSchema, publish: z.boolean().default(false) }),
  async ({ school, publish }, { params }: { params: { id: string } }) => {
    const u = await requireApi("school.edit");
    const [cur] = await db.select().from(schema.schools).where(eq(schema.schools.id, params.id)).limit(1);
    if (!cur) throw new HttpError(404, "Établissement introuvable.");
    assertCan(u, "school.edit", cur.departement);
    assertCan(u, "school.edit", school.departement);
    if (cur.status === "archived") throw new HttpError(409, "Établissement archivé : restaurez-le avant de le modifier.");
    const { row } = await db.transaction((tx) => saveSchool(tx, actorOf(u), cur.id, school, { publish, allowNewInfraTypes: u.role === "admin" }));
    if (row.status === "published" || cur.status === "published") revalidateSchool(row, cur.departement);
    return { id: row.id, slug: row.slug, status: row.status };
  },
);
