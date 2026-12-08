import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { audit } from "@/lib/server/audit";
import { findAccountToken, hashPassword, passwordProblem } from "@/lib/server/auth";
import { HttpError, jsonHandler } from "@/lib/server/http";

/** Account setup (first admin) or invitation: the user chooses their own password. */
export const POST = jsonHandler(z.object({ token: z.string().max(100), password: z.string().max(200), confirm: z.string().max(200) }), async ({ token, password, confirm }) => {
  const t = await findAccountToken(token);
  if (!t) throw new HttpError(410, "Ce lien n'est plus valide. Demandez un nouveau lien à un administrateur.");
  const problem = passwordProblem(password);
  if (problem) throw new HttpError(400, problem);
  if (password !== confirm) throw new HttpError(400, "Les deux mots de passe ne correspondent pas.");
  const hash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await tx.update(schema.users).set({ passwordHash: hash, failedAttempts: 0, lockedUntil: null }).where(eq(schema.users.id, t.u.id));
    await tx.update(schema.userTokens).set({ usedAt: new Date() }).where(eq(schema.userTokens.id, t.t.id));
    await audit(tx, { actor: { type: "user", id: t.u.id, label: `${t.u.name} <${t.u.email}>` }, action: `user.${t.t.kind}_completed`, entity: "user", entityId: t.u.id });
  });
  return { ok: true };
});
