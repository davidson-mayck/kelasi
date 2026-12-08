import bcrypt from "bcryptjs";
import { and, eq, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { db, schema } from "@/db";
import { audit } from "@/lib/server/audit";
import { actorOf, hashPassword, passwordProblem, requireApi, SESSION_COOKIE } from "@/lib/server/auth";
import { sha256 } from "@/lib/server/crypto";
import { HttpError, jsonHandler } from "@/lib/server/http";

export const POST = jsonHandler(z.object({ current: z.string().max(200), next: z.string().max(200), confirm: z.string().max(200) }), async ({ current, next, confirm }) => {
  const u = await requireApi("account.self");
  const [row] = await db.select().from(schema.users).where(eq(schema.users.id, u.id)).limit(1);
  if (!row?.passwordHash || !(await bcrypt.compare(current, row.passwordHash))) throw new HttpError(400, "Mot de passe actuel incorrect.");
  const problem = passwordProblem(next);
  if (problem) throw new HttpError(400, problem);
  if (next !== confirm) throw new HttpError(400, "Les deux mots de passe ne correspondent pas.");
  const sid = sha256((await cookies()).get(SESSION_COOKIE)?.value ?? "");
  await db.transaction(async (tx) => {
    await tx.update(schema.users).set({ passwordHash: await hashPassword(next) }).where(eq(schema.users.id, u.id));
    // Other sessions of this account are signed out.
    await tx.delete(schema.sessions).where(and(eq(schema.sessions.userId, u.id), ne(schema.sessions.id, sid)));
    await audit(tx, { actor: actorOf(u), action: "user.password_changed", entity: "user", entityId: u.id });
  });
  return { ok: true };
});
