import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { DEPARTEMENTS } from "@/lib/config";
import { audit } from "@/lib/server/audit";
import { actorOf, issueAccountLink, requireApi } from "@/lib/server/auth";
import { HttpError, jsonHandler } from "@/lib/server/http";
import { sendMail } from "@/lib/server/mail";
import { diffFields } from "@/lib/audit-format";

/** Update an account (admin only): départements, role, activation, new invitation link. */
export const PATCH = jsonHandler(
  z.object({
    departements: z.array(z.enum(DEPARTEMENTS)).optional(),
    role: z.enum(["admin", "agent"]).optional(),
    active: z.boolean().optional(),
    resendInvite: z.boolean().optional(),
  }),
  async (input, { params }: { params: { id: string } }) => {
    const admin = await requireApi("users.manage");
    const [u] = await db.select().from(schema.users).where(eq(schema.users.id, params.id)).limit(1);
    if (!u) throw new HttpError(404, "Compte introuvable.");
    if (u.id === admin.id && (input.active === false || input.role === "agent")) throw new HttpError(400, "Vous ne pouvez pas désactiver ni rétrograder votre propre compte.");
    const patch: Partial<typeof schema.users.$inferInsert> = {};
    if (input.departements) patch.departements = input.departements;
    if (input.role) patch.role = input.role;
    if (input.active !== undefined) patch.active = input.active;
    await db.transaction(async (tx) => {
      if (Object.keys(patch).length) {
        const changes = diffFields({ departements: u.departements, role: u.role, active: u.active }, patch as Record<string, unknown>);
        await tx.update(schema.users).set(patch).where(eq(schema.users.id, u.id));
        // A deactivated account is signed out at once.
        if (input.active === false) await tx.delete(schema.sessions).where(eq(schema.sessions.userId, u.id));
        await audit(tx, { actor: actorOf(admin), action: input.active === false ? "user.deactivate" : input.active === true ? "user.activate" : "user.update", entity: "user", entityId: u.id, changes });
      }
    });
    if (input.resendInvite) {
      const link = await issueAccountLink(u.id, "invite");
      await sendMail({
        to: u.email,
        subject: "KELASI : nouveau lien pour choisir votre mot de passe",
        text: `Bonjour ${u.name},\n\nVoici un nouveau lien pour choisir votre mot de passe KELASI, valable 72 heures et utilisable une seule fois :\n\n${link.url}\n\nKELASI · MPTEN`,
      });
      await db.transaction((tx) => audit(tx, { actor: actorOf(admin), action: "user.invite_resent", entity: "user", entityId: u.id }));
    }
    return { ok: true };
  },
);
