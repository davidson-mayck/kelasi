import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { DEPARTEMENTS } from "@/lib/config";
import { ruleSchema } from "@/lib/links";
import { audit } from "@/lib/server/audit";
import { actorOf, requireApi } from "@/lib/server/auth";
import { randomToken } from "@/lib/server/crypto";
import { HttpError, jsonHandler } from "@/lib/server/http";

const linkSchema = z.object({
  type: z.enum(["public", "field_agent", "representative"]),
  label: z.string().trim().min(3, "Libellé obligatoire (3 caractères au moins).").max(120),
  expiresAt: z.iso.datetime({ offset: true, message: "Date d'expiration invalide." }),
  departements: z.array(z.enum(DEPARTEMENTS)).default([]),
  maxSubmissions: z.number().int().min(1).max(100_000).nullable().default(null),
  schoolId: z.uuid().nullable().default(null),
  rule: ruleSchema,
});

/** Create a contribution link (admin only). Token: 32 random bytes. */
export const POST = jsonHandler(linkSchema, async (input) => {
  const admin = await requireApi("links.manage");
  const expires = new Date(input.expiresAt);
  if (expires.getTime() <= Date.now()) throw new HttpError(400, "La date d'expiration doit être dans le futur.");
  if (input.type !== "representative" && input.schoolId) throw new HttpError(400, "Seul un lien responsable d'établissement peut être lié à un établissement.");
  if (input.schoolId) {
    const [s] = await db.select({ id: schema.schools.id }).from(schema.schools).where(eq(schema.schools.id, input.schoolId)).limit(1);
    if (!s) throw new HttpError(400, "Établissement introuvable.");
  }
  const link = await db.transaction(async (tx) => {
    const [l] = await tx
      .insert(schema.contributionLinks)
      .values({ token: randomToken(32), type: input.type, label: input.label, expiresAt: expires, departements: input.departements, maxSubmissions: input.maxSubmissions, schoolId: input.schoolId, ruleVersion: 1, createdBy: admin.id })
      .returning();
    await tx.insert(schema.linkRules).values({ linkId: l.id, version: 1, ...input.rule, createdBy: admin.id });
    await audit(tx, { actor: actorOf(admin), action: "link.create", entity: "link", entityId: l.id, changes: { type: l.type, label: l.label, expiresAt: l.expiresAt, departements: l.departements, maxSubmissions: l.maxSubmissions, schoolId: l.schoolId, rule: input.rule } });
    return l;
  });
  return { id: link.id };
});
