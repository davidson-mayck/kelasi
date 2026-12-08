import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ruleSchema } from "@/lib/links";
import { audit } from "@/lib/server/audit";
import { actorOf, requireApi } from "@/lib/server/auth";
import { notifyQueue, ruleOf, runConsensus } from "@/lib/server/contributions";
import { randomToken } from "@/lib/server/crypto";
import { HttpError, jsonHandler } from "@/lib/server/http";
import { revalidateSchool } from "@/lib/server/schools";

/** Extend, revoke, duplicate a link or change its rule (admin only). */
export const POST = jsonHandler(
  z.discriminatedUnion("action", [
    z.object({ action: z.literal("extend"), expiresAt: z.iso.datetime({ offset: true }) }),
    z.object({ action: z.literal("revoke") }),
    z.object({ action: z.literal("duplicate"), expiresAt: z.iso.datetime({ offset: true }), label: z.string().trim().min(3).max(120) }),
    z.object({ action: z.literal("rule"), rule: ruleSchema }),
  ]),
  async (input, { params }: { params: { id: string } }) => {
    const admin = await requireApi("links.manage");
    const actor = actorOf(admin);
    const [link] = await db.select().from(schema.contributionLinks).where(eq(schema.contributionLinks.id, params.id)).limit(1);
    if (!link) throw new HttpError(404, "Lien introuvable.");
    switch (input.action) {
      case "extend": {
        const d = new Date(input.expiresAt);
        if (d.getTime() <= Date.now()) throw new HttpError(400, "La date d'expiration doit être dans le futur.");
        if (link.revokedAt) throw new HttpError(409, "Un lien révoqué ne peut pas être prolongé : dupliquez-le.");
        await db.transaction(async (tx) => {
          await tx.update(schema.contributionLinks).set({ expiresAt: d }).where(eq(schema.contributionLinks.id, link.id));
          await audit(tx, { actor, action: "link.extend", entity: "link", entityId: link.id, changes: [{ field: "expiresAt", before: link.expiresAt, after: d }] });
        });
        return { ok: true };
      }
      case "revoke": {
        await db.transaction(async (tx) => {
          await tx.update(schema.contributionLinks).set({ revokedAt: new Date() }).where(eq(schema.contributionLinks.id, link.id));
          await audit(tx, { actor, action: "link.revoke", entity: "link", entityId: link.id });
        });
        return { ok: true };
      }
      case "duplicate": {
        const d = new Date(input.expiresAt);
        if (d.getTime() <= Date.now()) throw new HttpError(400, "La date d'expiration doit être dans le futur.");
        const rule = await ruleOf(db, link.id);
        const copy = await db.transaction(async (tx) => {
          const [c] = await tx
            .insert(schema.contributionLinks)
            .values({ token: randomToken(32), type: link.type, label: input.label, expiresAt: d, departements: link.departements, maxSubmissions: link.maxSubmissions, schoolId: link.schoolId, ruleVersion: 1, createdBy: admin.id })
            .returning();
          const { linkId: _l, version: _v, createdAt: _c, createdBy: _b, ...r } = rule;
          await tx.insert(schema.linkRules).values({ ...r, linkId: c.id, version: 1, createdBy: admin.id });
          await audit(tx, { actor, action: "link.duplicate", entity: "link", entityId: c.id, changes: { from: link.id } });
          return c;
        });
        return { id: copy.id };
      }
      case "rule": {
        // New version; it applies to every submission not yet decided (consensus is re-run now).
        const out = await db.transaction(async (tx) => {
          const prev = await ruleOf(tx, link.id);
          const version = prev.version + 1;
          await tx.insert(schema.linkRules).values({ linkId: link.id, version, ...input.rule, createdBy: admin.id });
          await tx.update(schema.contributionLinks).set({ ruleVersion: version }).where(eq(schema.contributionLinks.id, link.id));
          const { linkId: _l, version: _v, createdAt: _c, createdBy: _b, ...before } = prev;
          await audit(tx, { actor, action: "link.rule_change", entity: "link", entityId: link.id, changes: { version, before, after: input.rule } });
          const rule = await ruleOf(tx, link.id);
          if (rule.mode === "review") {
            // Undecided submissions now need an agent.
            const moved = await tx
              .update(schema.submissions)
              .set({ status: "queued" })
              .where(and(eq(schema.submissions.linkId, link.id), eq(schema.submissions.status, "awaiting_consensus")))
              .returning({ departement: schema.submissions.departement });
            return { results: [] as Awaited<ReturnType<typeof runConsensus>>, queuedDepartements: [...new Set(moved.map((m) => m.departement))] };
          }
          const results = await runConsensus(tx, { ...link, ruleVersion: version }, rule);
          return { results, queuedDepartements: results.filter((r) => !r.published).map((r) => r.departement) };
        });
        for (const r of out.results) if (r.published) revalidateSchool(r.published, r.published.prev);
        for (const d of out.queuedDepartements) await notifyQueue(d, link);
        return { ok: true, decided: out.results.length };
      }
    }
  },
);
