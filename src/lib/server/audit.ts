import { createHash } from "node:crypto";
import { asc, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { canonicalJson } from "@/lib/audit-format";

export type Actor =
  | { type: "user"; id: string; label: string }
  | { type: "link"; id: string; label: string }
  | { type: "public"; id: null; label: string }
  | { type: "system"; id: null; label: string };

export type FieldChange = { field: string; before: unknown; after: unknown };

export type AuditEntry = {
  actor: Actor;
  action: string;
  entity: string;
  entityId?: string | null;
  changes?: FieldChange[] | Record<string, unknown> | null;
};

const GENESIS = "0".repeat(64);

function hashOf(prev: string, at: string, e: AuditEntry): string {
  return createHash("sha256")
    .update(canonicalJson([prev, at, e.actor.type, e.actor.id, e.actor.label, e.action, e.entity, e.entityId ?? null, e.changes ?? null]))
    .digest("hex");
}

export const SYSTEM: Actor = { type: "system", id: null, label: "Système" };

/** Appends one entry to the hash-chained log. Serialised by an advisory lock so the chain stays linear. */
export async function audit(tx: Tx, e: AuditEntry) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(424242)`);
  const last = await tx.execute<{ hash: string }>(sql`SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1`);
  const prev = last.rows[0]?.hash ?? GENESIS;
  const at = new Date();
  const changes = e.changes == null ? null : JSON.parse(JSON.stringify(e.changes));
  const entry = { ...e, changes };
  await tx.insert(schema.auditLog).values({
    at,
    actorType: e.actor.type,
    actorId: e.actor.id,
    actorLabel: e.actor.label,
    action: e.action,
    entity: e.entity,
    entityId: e.entityId ?? null,
    changes,
    prevHash: prev,
    hash: hashOf(prev, at.toISOString(), entry),
  });
}

export async function verifyAuditChain(): Promise<{ ok: boolean; count: number; brokenAt: number | null }> {
  const rows = await db.select().from(schema.auditLog).orderBy(asc(schema.auditLog.id));
  let prev = GENESIS;
  for (const r of rows) {
    const actor = { type: r.actorType, id: r.actorId, label: r.actorLabel } as Actor;
    const h = hashOf(prev, r.at.toISOString(), { actor, action: r.action, entity: r.entity, entityId: r.entityId, changes: r.changes as AuditEntry["changes"] });
    if (r.prevHash !== prev || r.hash !== h) return { ok: false, count: rows.length, brokenAt: r.id };
    prev = r.hash;
  }
  return { ok: true, count: rows.length, brokenAt: null };
}
