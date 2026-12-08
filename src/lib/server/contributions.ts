import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { canValidateForRule, Forbidden } from "@/lib/auth/permissions";
import { evaluateAll, FIELD_LABELS, type Contribution, type ConsensusRule } from "@/lib/consensus";
import { PAYLOAD_KEYS, type ContributionInput } from "@/lib/contribution-input";
import { LINK_TYPES, ruleSchema, type LinkType, type Rule } from "@/lib/links";
import type { SchoolInput } from "@/lib/school-input";
import { audit, type Actor } from "./audit";
import { actorOf, type SessionUser } from "./auth";
import { appUrl, sendMailQuietly } from "./mail";
import { revalidateSchool, saveSchool, setPosition } from "./schools";
import type { StoredFile } from "./storage";

type LinkRow = typeof schema.contributionLinks.$inferSelect;
type SubmissionRow = typeof schema.submissions.$inferSelect;
export type RuleRow = typeof schema.linkRules.$inferSelect;

export const linkActor = (l: LinkRow): Actor => ({ type: "link", id: l.id, label: `${LINK_TYPES[l.type]} « ${l.label} »` });

export async function linkByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null;
  const [l] = await db.select().from(schema.contributionLinks).where(eq(schema.contributionLinks.token, token)).limit(1);
  return l ?? null;
}

export async function submissionCount(linkId: string, exec: Tx | typeof db = db) {
  const [{ n }] = await exec.select({ n: sql<number>`count(*)::int` }).from(schema.submissions).where(eq(schema.submissions.linkId, linkId));
  return n;
}

export async function ruleOf(exec: Tx | typeof db, linkId: string, version?: number): Promise<RuleRow> {
  const q = exec.select().from(schema.linkRules).where(version ? and(eq(schema.linkRules.linkId, linkId), eq(schema.linkRules.version, version)) : eq(schema.linkRules.linkId, linkId));
  const [r] = await q.orderBy(desc(schema.linkRules.version)).limit(1);
  if (!r) throw new Error("rule missing");
  return r;
}

export const toEngineRule = (r: RuleRow): ConsensusRule => ({
  minMatches: r.minMatches,
  threshold: r.threshold,
  positionToleranceM: r.positionToleranceM,
  numberTolerancePct: r.numberTolerancePct,
  requiredFields: r.requiredFields,
});

export const ruleFromRow = (r: RuleRow): Rule => ruleSchema.parse({ ...r });

// ------------------------------------------------------------------ applying values to a school

type Values = Record<string, unknown> & { lat?: number | null; lng?: number | null };

/** Turns proposed values (submission payload or consolidated record) into a school input. */
export function valuesToInput(v: Values, opts: { applyStatus: boolean }): Partial<SchoolInput> {
  const out: Partial<SchoolInput> = {};
  const s = (k: string) => (typeof v[k] === "string" && (v[k] as string).trim() ? (v[k] as string).trim() : null);
  const name = s("name");
  if (name) out.name = name;
  if (s("acronym")) out.acronym = s("acronym");
  const address = s("address");
  const quartier = s("quartier");
  if (address || quartier) {
    out.address = [address, quartier && !(address ?? "").toLowerCase().includes(quartier.toLowerCase()) ? `quartier ${quartier}` : null].filter(Boolean).join(", ");
  }
  if (s("departement")) out.departement = s("departement") as SchoolInput["departement"];
  if (typeof v.arrondissement === "number") out.arrondissement = v.arrondissement;
  if (Array.isArray(v.phones) && v.phones.length) out.phones = v.phones as string[];
  for (const k of ["email", "hours", "lyceeLevels", "collegeLevels", "collegeFilieres", "conventionnement", "agrementDetail", "arreteNumber", "arreteDate"] as const) {
    if (s(k)) (out as Record<string, unknown>)[k] = s(k);
  }
  if (typeof v.capacity === "number") out.capacity = v.capacity;
  if (Array.isArray(v.levels) && v.levels.length) out.levels = v.levels as string[];
  if (Array.isArray(v.series) && v.series.length) out.lyceeSeries = v.series as string[];
  const st = s("declaredStatus");
  if (opts.applyStatus && st && st !== "non_renseigne") {
    out.agrement = st as SchoolInput["agrement"];
    out.nature = st === "public" ? "Public" : "Privé";
  }
  if (v.infrastructure && typeof v.infrastructure === "object") {
    const infra = Object.fromEntries(Object.entries(v.infrastructure as Record<string, unknown>).filter(([, q]) => typeof q === "number")) as Record<string, number>;
    if (Object.keys(infra).length) out.infrastructure = infra;
  }
  return out;
}

const HEAD_KEYS = ["studentsTotal", "studentsGirls", "teachersTotal", "teachersWomen", "adminTotal", "adminWomen"] as const;

export type ApplyOptions = {
  applyStatus: boolean;
  position: { precision: "gps" | "manual"; approximate: boolean; source: string; keepExact?: boolean } | null;
};

/** Writes proposed values to a school (or creates it), publishes it and revalidates its pages. */
export async function applyValues(tx: Tx, actor: Actor, schoolId: string | null, v: Values, opts: ApplyOptions) {
  const input = valuesToInput(v, opts);
  if (HEAD_KEYS.some((k) => typeof v[k] === "number")) {
    const year = "2025-2026";
    const [old] = schoolId
      ? await tx.select().from(schema.schoolHeadcounts).where(and(eq(schema.schoolHeadcounts.schoolId, schoolId), eq(schema.schoolHeadcounts.schoolYear, year))).limit(1)
      : [];
    const h = Object.fromEntries(HEAD_KEYS.map((k) => [k, typeof v[k] === "number" ? (v[k] as number) : (old?.[k] ?? null)]));
    input.headcount = { schoolYear: year, ...(h as Record<(typeof HEAD_KEYS)[number], number | null>) };
  }
  if (!schoolId) {
    if (!input.name || !input.departement) throw Object.assign(new Error("Nom et département obligatoires pour un nouvel établissement."), { status: 400 });
    input.nature ??= "Privé";
    input.agrement ??= input.nature === "Public" ? "public" : "non_renseigne";
  }
  const [prev] = schoolId ? await tx.select().from(schema.schools).where(eq(schema.schools.id, schoolId)).limit(1) : [];
  const { row } = await saveSchool(tx, actor, schoolId, input, { publish: true, action: schoolId ? "school.update_from_contribution" : "school.create_from_contribution" });
  let positionKept = false;
  if (opts.position && typeof v.lat === "number" && typeof v.lng === "number") {
    const [cur] = await tx
      .select()
      .from(schema.schoolPositions)
      .where(eq(schema.schoolPositions.schoolId, row.id))
      .orderBy(desc(schema.schoolPositions.setAt), desc(schema.schoolPositions.id))
      .limit(1);
    if (opts.position.keepExact && cur && !cur.approximate && opts.position.approximate) positionKept = true;
    else
      await setPosition(tx, actor, row.id, {
        lat: v.lat,
        lng: v.lng,
        precision: opts.position.precision,
        source: opts.position.source,
        approximate: opts.position.approximate,
      });
  }
  return { row, previousDepartement: prev?.departement ?? null, positionKept };
}

// ------------------------------------------------------------------ submissions

export type SubmitMeta = { deviceHash: string; ipHash: string; files: StoredFile[] };

export function payloadOf(input: ContributionInput) {
  const infra = Object.fromEntries(Object.entries(input.infrastructure ?? {}).filter(([, q]) => q != null));
  return Object.fromEntries(
    PAYLOAD_KEYS.map((k) => [k, k === "infrastructure" ? (Object.keys(infra).length ? infra : null) : input[k]]).filter(([, v]) => v != null && !(Array.isArray(v) && !v.length)),
  );
}

/** Stores one contribution and routes it (review queue or consensus). Caller has checked the link and abuse rules. */
export async function storeSubmission(link: LinkRow, input: ContributionInput, meta: SubmitMeta) {
  return db.transaction(async (tx) => {
    // Serialise per link so concurrent submissions cannot both trigger the same consensus.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${link.id}))`);
    const rule = await ruleOf(tx, link.id);
    const schoolId = input.schoolId === "new" ? null : input.schoolId;
    let departement: string | null = input.departement ?? null;
    if (schoolId) {
      const [s] = await tx.select({ d: schema.schools.departement }).from(schema.schools).where(eq(schema.schools.id, schoolId)).limit(1);
      departement = s?.d ?? null;
    }
    if (!departement) throw Object.assign(new Error("Choisissez le département de l'établissement."), { status: 400 });
    const contact = {
      name: input.contactName,
      phone: input.contactPhone,
      function: input.contactFunction,
      email: input.contactEmail,
    };
    const [sub] = await tx
      .insert(schema.submissions)
      .values({
        linkId: link.id,
        ruleVersion: rule.version,
        schoolId,
        departement,
        payload: payloadOf(input),
        lat: input.lat,
        lng: input.lng,
        gpsAccuracy: input.gpsAccuracy,
        positionMethod: input.positionMethod ?? null,
        contact: Object.values(contact).some(Boolean) ? contact : null,
        files: meta.files,
        deviceHash: meta.deviceHash,
        ipHash: meta.ipHash,
        status: rule.mode === "review" ? "queued" : "awaiting_consensus",
      })
      .returning();
    await audit(tx, { actor: linkActor(link), action: "submission.create", entity: "submission", entityId: sub.id, changes: { schoolId, departement, ruleVersion: rule.version } });
    let outcome: "queued" | "awaiting" | "published" = rule.mode === "review" ? "queued" : "awaiting";
    const notify: { departement: string }[] = rule.mode === "review" ? [{ departement }] : [];
    const revalidate: { slug: string; departement: string; prev: string | null }[] = [];
    if (rule.mode === "consensus") {
      const res = await runConsensus(tx, link, rule);
      if (res.some((r) => r.memberIds.includes(sub.id))) {
        const mine = res.find((r) => r.memberIds.includes(sub.id))!;
        outcome = mine.published ? "published" : "queued";
      }
      for (const r of res) {
        if (r.published) revalidate.push(r.published);
        else notify.push({ departement: r.departement });
      }
    }
    return { submission: sub, outcome, notify, revalidate };
  }).then(async (r) => {
    for (const p of r.revalidate) revalidateSchool(p, p.prev);
    for (const n of r.notify) await notifyQueue(n.departement, link);
    return r;
  });
}

type ConsensusOutcome = { memberIds: string[]; departement: string; published: { slug: string; departement: string; prev: string | null } | null };

/** Evaluates every undecided group of the link with its CURRENT rule; acts on the groups that reached consensus. */
export async function runConsensus(tx: Tx, link: LinkRow, rule: RuleRow): Promise<ConsensusOutcome[]> {
  if (rule.mode !== "consensus") return [];
  const pending = await tx
    .select()
    .from(schema.submissions)
    .where(and(eq(schema.submissions.linkId, link.id), eq(schema.submissions.status, "awaiting_consensus")));
  const byId = new Map(pending.map((p) => [p.id, p]));
  const contribs: Contribution[] = pending.map((p) => ({
    id: p.id,
    schoolId: p.schoolId,
    createdAt: p.createdAt.getTime(),
    values: { ...(p.payload as Record<string, unknown>), lat: p.lat, lng: p.lng },
  }));
  const out: ConsensusOutcome[] = [];
  for (const { group, result } of evaluateAll(contribs, toEngineRule(rule))) {
    if (!result.reached) continue;
    const ref = byId.get(result.referenceId)!;
    const members = result.memberIds.map((id) => byId.get(id)!);
    const allGps = members.every((m) => m.positionMethod === "gps");
    const decision = {
      kind: "consensus",
      ruleVersion: rule.version,
      threshold: rule.threshold,
      minMatches: rule.minMatches,
      groupSize: group.length,
      memberIds: result.memberIds,
      consolidated: result.consolidated,
      unresolved: result.unresolved,
      unresolvedLabels: result.unresolved.map((f) => FIELD_LABELS[f] ?? f),
    };
    const departement = ref.departement;
    if (rule.onConsensus === "publish") {
      const actor: Actor = { type: "link", id: link.id, label: `Consensus de ${members.length} contributions (${LINK_TYPES[link.type]} « ${link.label} », règle v${rule.version})` };
      const applied = await applyValues(tx, actor, ref.schoolId, result.consolidated, {
        applyStatus: false,
        position: { precision: allGps ? "gps" : "manual", approximate: true, source: `Contributions publiques (${members.length})`, keepExact: true },
      });
      await tx
        .update(schema.submissions)
        .set({ status: "validated", groupRef: ref.id, decision: { ...decision, outcome: "published", schoolId: applied.row.id, positionKept: applied.positionKept }, decidedAt: new Date() })
        .where(inArray(schema.submissions.id, result.memberIds));
      if (!ref.schoolId) await tx.update(schema.submissions).set({ schoolId: applied.row.id }).where(inArray(schema.submissions.id, result.memberIds));
      await audit(tx, { actor, action: "consensus.publish", entity: "school", entityId: applied.row.id, changes: decision });
      out.push({ memberIds: result.memberIds, departement, published: { slug: applied.row.slug, departement: applied.row.departement, prev: applied.previousDepartement } });
    } else {
      await tx.update(schema.submissions).set({ status: "queued", groupRef: ref.id, decision: { ...decision, outcome: "queued" } }).where(eq(schema.submissions.id, ref.id));
      const others = result.memberIds.filter((id) => id !== ref.id);
      if (others.length) await tx.update(schema.submissions).set({ status: "grouped", groupRef: ref.id }).where(inArray(schema.submissions.id, others));
      await audit(tx, { actor: linkActor(link), action: "consensus.queue", entity: "submission", entityId: ref.id, changes: decision });
      out.push({ memberIds: result.memberIds, departement, published: null });
    }
  }
  return out;
}

/** E-mails agents of the département and admins when an item enters the queue. */
export async function notifyQueue(departement: string, link: LinkRow) {
  const recipients = await db
    .select({ email: schema.users.email })
    .from(schema.users)
    .where(and(eq(schema.users.active, true), sql`(${schema.users.role} = 'admin' OR ${departement} = ANY(${schema.users.departements}))`));
  for (const r of recipients) {
    await sendMailQuietly({
      to: r.email,
      subject: `KELASI : contribution à valider (${departement})`,
      text: `Bonjour,\n\nUne contribution reçue par le ${LINK_TYPES[link.type].toLowerCase()} « ${link.label} » attend une validation (${departement}).\n\n${appUrl("/admin/a-valider")}\n\nKELASI · MPTEN`,
    });
  }
}

// ------------------------------------------------------------------ decisions

export type DecideInput =
  | { action: "validate" }
  | { action: "correct"; values: Values }
  | { action: "reject"; reason: string };

export async function decideSubmission(user: SessionUser, id: string, input: DecideInput) {
  const out = await db.transaction(async (tx) => {
    const [sub] = await tx.select().from(schema.submissions).where(eq(schema.submissions.id, id)).limit(1).for("update");
    if (!sub) throw Object.assign(new Error("Contribution introuvable."), { status: 404 });
    if (!["queued", "awaiting_consensus"].includes(sub.status)) throw Object.assign(new Error("Cette contribution a déjà été traitée."), { status: 409 });
    const [link] = await tx.select().from(schema.contributionLinks).where(eq(schema.contributionLinks.id, sub.linkId)).limit(1);
    const rule = await ruleOf(tx, link.id);
    // Permissions: département scope + the link rule's validator restriction (current rule version).
    if (user.role !== "admin" && !user.departements.includes(sub.departement)) throw new Forbidden("Cette contribution concerne un département qui ne vous est pas attribué.");
    if (!canValidateForRule(user, rule.validators)) throw new Forbidden("La règle de ce lien réserve la validation à un autre rôle.");

    const actor = actorOf(user);
    const consensus = (sub.decision as { kind?: string } | null)?.kind === "consensus" ? (sub.decision as Record<string, unknown>) : null;
    const memberIds: string[] = consensus ? (consensus.memberIds as string[]) : [sub.id];
    const members = await tx.select().from(schema.submissions).where(inArray(schema.submissions.id, memberIds));
    const base = { ruleVersion: rule.version, decidedBy: actor.label, kind: consensus ? "consensus" : "single" };

    if (input.action === "reject") {
      const reason = input.reason.trim();
      if (reason.length < 3) throw Object.assign(new Error("Le motif du rejet est obligatoire."), { status: 400 });
      await tx
        .update(schema.submissions)
        .set({ status: "rejected", rejectReason: reason, decidedBy: user.id, decidedAt: new Date(), decision: { ...(consensus ?? {}), ...base, outcome: "rejected" } })
        .where(inArray(schema.submissions.id, memberIds));
      await audit(tx, { actor, action: "submission.reject", entity: "submission", entityId: sub.id, changes: { reason, memberIds } });
      return { kind: "rejected" as const, emails: members.map((m) => (m.contact as { email?: string } | null)?.email).filter((e): e is string => !!e), reason, link };
    }

    const proposed: Values =
      input.action === "correct"
        ? input.values
        : consensus
          ? (consensus.consolidated as Values)
          : { ...(sub.payload as Values), lat: sub.lat, lng: sub.lng };
    const isPublic = link.type === "public";
    const gps = input.action === "correct" ? (input.values.positionMethod ?? sub.positionMethod) === "gps" : consensus ? members.every((m) => m.positionMethod === "gps") : sub.positionMethod === "gps";
    const applied = await applyValues(tx, actor, sub.schoolId, proposed, {
      applyStatus: true,
      position: {
        precision: gps ? "gps" : "manual",
        approximate: isPublic || !gps,
        source: consensus
          ? `Contributions publiques (${memberIds.length})`
          : gps
            ? `Relevé GPS (${LINK_TYPES[link.type].toLowerCase()}), validé par ${user.name}`
            : `Placement sur la carte (${LINK_TYPES[link.type].toLowerCase()}), validé par ${user.name}`,
      },
    });
    await tx
      .update(schema.submissions)
      .set({
        status: "validated",
        schoolId: applied.row.id,
        decidedBy: user.id,
        decidedAt: new Date(),
        decision: { ...(consensus ?? {}), ...base, outcome: input.action === "correct" ? "corrected" : "validated", applied: proposed },
      })
      .where(inArray(schema.submissions.id, memberIds));
    await audit(tx, { actor, action: input.action === "correct" ? "submission.correct_validate" : "submission.validate", entity: "submission", entityId: sub.id, changes: { schoolId: applied.row.id, ruleVersion: rule.version, memberIds } });
    return { kind: "validated" as const, school: applied.row, prev: applied.previousDepartement };
  });
  if (out.kind === "validated") revalidateSchool(out.school, out.prev);
  else
    for (const to of out.emails)
      await sendMailQuietly({
        to,
        subject: "KELASI : votre contribution n'a pas été retenue",
        text: `Bonjour,\n\nMerci pour votre contribution à KELASI. Après vérification, elle n'a pas été retenue pour la raison suivante :\n\n${out.reason}\n\nVous pouvez la corriger et la proposer à nouveau avec le lien qui vous a été transmis.\n\nKELASI · MPTEN`,
      });
  return out;
}

/** Law 29-2019: IP hashes are deleted after 90 days. */
export async function purgeIpHashes() {
  const r = await db
    .update(schema.submissions)
    .set({ ipHash: null })
    .where(and(sql`${schema.submissions.ipHash} IS NOT NULL`, lt(schema.submissions.createdAt, new Date(Date.now() - 90 * 86_400_000))))
    .returning({ id: schema.submissions.id });
  return r.length;
}

export type { LinkRow, SubmissionRow, LinkType };
