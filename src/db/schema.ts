import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const agrementEnum = pgEnum("agrement", ["public", "agree", "en_cours", "non_agree", "non_renseigne"]);
export const schoolStatusEnum = pgEnum("school_status", ["draft", "published", "archived"]);
export const precisionEnum = pgEnum("position_precision", ["gps", "rue", "quartier", "manual"]);
export const roleEnum = pgEnum("user_role", ["admin", "agent"]);
export const linkTypeEnum = pgEnum("link_type", ["public", "field_agent", "representative"]);
export const submissionStatusEnum = pgEnum("submission_status", [
  "awaiting_consensus",
  "queued",
  "grouped",
  "validated",
  "rejected",
]);

export const schools = pgTable(
  "schools",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    acronym: text("acronym"),
    nature: text("nature").notNull().default("Privé"), // "Public" | "Privé"
    agrement: agrementEnum("agrement").notNull().default("non_renseigne"),
    agrementDetail: text("agrement_detail"),
    arreteNumber: text("arrete_number"),
    arreteDate: date("arrete_date", { mode: "string" }),
    arreteScanKey: text("arrete_scan_key"),
    conventionnement: text("conventionnement"),
    departement: text("departement").notNull(),
    arrondissement: smallint("arrondissement"),
    arrondissementInferred: boolean("arrondissement_inferred").notNull().default(false),
    address: text("address"),
    phones: text("phones").array().notNull().default(sql`'{}'::text[]`),
    email: text("email"),
    hours: text("hours"),
    capacity: integer("capacity"),
    cycles: text("cycles"),
    levels: text("levels").array().notNull().default(sql`'{}'::text[]`),
    lyceeLevels: text("lycee_levels"),
    lyceeSeries: text("lycee_series").array().notNull().default(sql`'{}'::text[]`),
    collegeLevels: text("college_levels"),
    collegeFilieres: text("college_filieres"),
    source: text("source"),
    status: schoolStatusEnum("status").notNull().default("draft"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
    publishedAt: ts("published_at"),
  },
  (t) => [index("schools_departement_idx").on(t.departement), index("schools_status_idx").on(t.status)],
);

/** Position history: the latest row (by set_at, then id) is the current position. */
export const schoolPositions = pgTable(
  "school_positions",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    approximate: boolean("approximate").notNull(),
    precision: precisionEnum("precision").notNull(),
    source: text("source"),
    setBy: text("set_by").notNull(),
    setAt: ts("set_at").notNull().defaultNow(),
  },
  (t) => [index("school_positions_school_idx").on(t.schoolId, t.setAt)],
);

export const schoolHeadcounts = pgTable(
  "school_headcounts",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    schoolYear: text("school_year").notNull(),
    studentsTotal: integer("students_total"),
    studentsGirls: integer("students_girls"),
    teachersTotal: integer("teachers_total"),
    teachersWomen: integer("teachers_women"),
    adminTotal: integer("admin_total"),
    adminWomen: integer("admin_women"),
  },
  (t) => [primaryKey({ columns: [t.schoolId, t.schoolYear] })],
);

export const infrastructureTypes = pgTable("infrastructure_types", {
  id: serial("id").primaryKey(),
  label: text("label").notNull().unique(),
  sortOrder: integer("sort_order").notNull().default(100),
});

export const schoolInfrastructure = pgTable(
  "school_infrastructure",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    typeId: integer("type_id")
      .notNull()
      .references(() => infrastructureTypes.id),
    quantity: integer("quantity"),
  },
  (t) => [primaryKey({ columns: [t.schoolId, t.typeId] })],
);

export const schoolExams = pgTable(
  "school_exams",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    exam: text("exam").notNull(), // "BAC Technique" | "BET"
    session: text("session").notNull(), // "2024-2025"
    registered: integer("registered"),
    registeredGirls: integer("registered_girls"),
    passed: integer("passed"),
    passedGirls: integer("passed_girls"),
  },
  (t) => [primaryKey({ columns: [t.schoolId, t.exam, t.session] })],
);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(), // stored lower-case
  role: roleEnum("role").notNull(),
  departements: text("departements").array().notNull().default(sql`'{}'::text[]`),
  passwordHash: text("password_hash"),
  active: boolean("active").notNull().default(true),
  lastLoginAt: ts("last_login_at"),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: ts("locked_until"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

/** One-time links for account setup (first admin, 24 h) and invitations (72 h). Only the SHA-256 is stored. */
export const userTokens = pgTable("user_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // "setup" | "invite"
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: ts("expires_at").notNull(),
  usedAt: ts("used_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

/** Second sign-in factor: 6-digit code e-mailed after the password check. */
export const loginChallenges = pgTable("login_challenges", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  codeHash: text("code_hash").notNull(),
  expiresAt: ts("expires_at").notNull(),
  attempts: integer("attempts").notNull().default(0),
  consumedAt: ts("consumed_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // SHA-256 of the cookie value
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: ts("created_at").notNull().defaultNow(),
  lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
});

export const contributionLinks = pgTable("contribution_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  token: text("token").notNull().unique(),
  type: linkTypeEnum("type").notNull(),
  label: text("label").notNull(),
  expiresAt: ts("expires_at").notNull(),
  revokedAt: ts("revoked_at"),
  departements: text("departements").array().notNull().default(sql`'{}'::text[]`),
  maxSubmissions: integer("max_submissions"),
  schoolId: uuid("school_id").references(() => schools.id),
  ruleVersion: integer("rule_version").notNull().default(1),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: ts("created_at").notNull().defaultNow(),
});

/** Every rule change creates a new version; decisions record the version they used. */
export const linkRules = pgTable(
  "link_rules",
  {
    linkId: uuid("link_id")
      .notNull()
      .references(() => contributionLinks.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    mode: text("mode").notNull(), // "review" | "consensus"
    validators: text("validators").notNull(), // "any" | "agent" | "admin"
    minMatches: integer("min_matches").notNull(),
    threshold: integer("threshold").notNull(), // percent
    positionToleranceM: integer("position_tolerance_m").notNull(),
    numberTolerancePct: integer("number_tolerance_pct").notNull(),
    requiredFields: text("required_fields").array().notNull(),
    onConsensus: text("on_consensus").notNull(), // "publish" | "queue"
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.linkId, t.version] })],
);

export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    linkId: uuid("link_id")
      .notNull()
      .references(() => contributionLinks.id),
    ruleVersion: integer("rule_version").notNull(),
    schoolId: uuid("school_id").references(() => schools.id),
    departement: text("departement").notNull(),
    payload: jsonb("payload").notNull(),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    gpsAccuracy: doublePrecision("gps_accuracy"),
    positionMethod: text("position_method"), // "gps" | "map"
    /** Submitter's own details: never published, never exported. */
    contact: jsonb("contact"),
    files: jsonb("files").notNull().default(sql`'[]'::jsonb`),
    deviceHash: text("device_hash"),
    ipHash: text("ip_hash"),
    status: submissionStatusEnum("status").notNull(),
    groupRef: uuid("group_ref"),
    decision: jsonb("decision"),
    decidedBy: uuid("decided_by").references(() => users.id),
    decidedAt: ts("decided_at"),
    rejectReason: text("reject_reason"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("submissions_link_idx").on(t.linkId, t.status),
    index("submissions_ip_idx").on(t.ipHash, t.createdAt),
  ],
);

/** Development / test mailbox: written only when MAIL_DRIVER=outbox. */
export const outboxEmails = pgTable("outbox_emails", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  to: text("to").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

/** Append-only (database triggers refuse UPDATE, DELETE and TRUNCATE), hash-chained. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    at: ts("at").notNull().defaultNow(),
    actorType: text("actor_type").notNull(), // "user" | "link" | "public" | "system"
    actorId: text("actor_id"),
    actorLabel: text("actor_label").notNull(),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    changes: jsonb("changes"),
    prevHash: text("prev_hash").notNull(),
    hash: text("hash").notNull(),
  },
  (t) => [index("audit_actor_idx").on(t.actorId), index("audit_entity_idx").on(t.entity, t.entityId)],
);
