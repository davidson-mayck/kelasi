import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { actorOf, assertCan, requireApi } from "@/lib/server/auth";
import { HttpError, jsonHandler } from "@/lib/server/http";
import { revalidateSchool, setPosition } from "@/lib/server/schools";
import { positionInputSchema } from "@/lib/school-input";

/** Correct a position. Precision "gps" clears the approximate flag. History is kept. */
export const POST = jsonHandler(positionInputSchema, async (p, { params }: { params: { id: string } }) => {
  const u = await requireApi("position.edit");
  const [cur] = await db.select().from(schema.schools).where(eq(schema.schools.id, params.id)).limit(1);
  if (!cur) throw new HttpError(404, "Établissement introuvable.");
  assertCan(u, "position.edit", cur.departement);
  const source =
    p.source ??
    (p.precision === "gps" ? `Relevé GPS par ${u.name}` : p.precision === "manual" ? `Placement sur la carte par ${u.name}` : `OpenStreetMap (Nominatim), choisi par ${u.name}`);
  await db.transaction((tx) => setPosition(tx, actorOf(u), cur.id, { ...p, source: `${source}, ${new Date().toLocaleDateString("fr-FR")}` }));
  if (cur.status === "published") revalidateSchool(cur);
  return { ok: true };
});
