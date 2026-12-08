import { z } from "zod";
import { db } from "@/db";
import { actorOf, assertCan, requireApi } from "@/lib/server/auth";
import { jsonHandler } from "@/lib/server/http";
import { revalidateSchool, saveSchool } from "@/lib/server/schools";
import { schoolInputSchema } from "@/lib/school-input";

/** Add a school (both roles; agents only in their départements). */
export const POST = jsonHandler(z.object({ school: schoolInputSchema, publish: z.boolean().default(false) }), async ({ school, publish }) => {
  const u = await requireApi("school.create");
  assertCan(u, "school.create", school.departement);
  const { row } = await db.transaction((tx) => saveSchool(tx, actorOf(u), null, school, { publish, allowNewInfraTypes: u.role === "admin" }));
  if (publish) revalidateSchool(row);
  return { id: row.id, slug: row.slug };
});
