import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { actorOf, requireApi } from "@/lib/server/auth";
import { HttpError, jsonHandler } from "@/lib/server/http";
import { revalidateSchool, saveSchool } from "@/lib/server/schools";

/** Archive (admin only) or restore a school. Archived schools disappear from public pages. */
export const POST = jsonHandler(z.object({ archived: z.boolean() }), async ({ archived }, { params }: { params: { id: string } }) => {
  const u = await requireApi("school.archive");
  const [cur] = await db.select().from(schema.schools).where(eq(schema.schools.id, params.id)).limit(1);
  if (!cur) throw new HttpError(404, "Établissement introuvable.");
  const { row } = await db.transaction((tx) =>
    saveSchool(tx, actorOf(u), cur.id, {}, { status: archived ? "archived" : "draft", action: archived ? "school.archive" : "school.restore" }),
  );
  revalidateSchool(row);
  return { status: row.status };
});
