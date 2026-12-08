import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { DEPARTEMENTS } from "@/lib/config";
import { audit } from "@/lib/server/audit";
import { actorOf, issueAccountLink, requireApi } from "@/lib/server/auth";
import { HttpError, jsonHandler } from "@/lib/server/http";
import { sendMail } from "@/lib/server/mail";

const userSchema = z.object({
  name: z.string().trim().min(2, "Nom obligatoire.").max(120),
  email: z.email("Adresse e-mail invalide.").transform((e) => e.trim().toLowerCase()),
  role: z.enum(["admin", "agent"]),
  departements: z.array(z.enum(DEPARTEMENTS)).default([]),
});

/** Create an agent or admin account (admin only) and e-mail a 72 h invitation link. No password is ever sent. */
export const POST = jsonHandler(userSchema, async (input) => {
  const admin = await requireApi("users.manage");
  if (input.role === "agent" && !input.departements.length) throw new HttpError(400, "Attribuez au moins un département à l'agent.");
  const [exists] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, input.email)).limit(1);
  if (exists) throw new HttpError(409, "Un compte existe déjà avec cette adresse.");
  const user = await db.transaction(async (tx) => {
    const [u] = await tx.insert(schema.users).values({ ...input, departements: input.role === "admin" ? [] : input.departements }).returning();
    await audit(tx, { actor: actorOf(admin), action: "user.create", entity: "user", entityId: u.id, changes: [{ field: "compte", before: null, after: { name: u.name, email: u.email, role: u.role, departements: u.departements } }] });
    return u;
  });
  const link = await issueAccountLink(user.id, "invite");
  await sendMail({
    to: user.email,
    subject: "KELASI : invitation à l'espace de gestion",
    text: `Bonjour ${user.name},\n\n${admin.name} vous a créé un compte ${user.role === "admin" ? "administrateur" : "agent"} sur l'espace de gestion KELASI${user.departements.length ? ` (départements : ${user.departements.join(", ")})` : ""}.\n\nChoisissez votre mot de passe avec ce lien, valable 72 heures et utilisable une seule fois :\n\n${link.url}\n\nÀ chaque connexion, un code à 6 chiffres vous sera envoyé à cette adresse.\n\nKELASI · MPTEN`,
  });
  return { id: user.id };
});
