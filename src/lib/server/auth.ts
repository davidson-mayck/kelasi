import bcrypt from "bcryptjs";
import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { can, Forbidden, type Action, type Principal } from "@/lib/auth/permissions";
import { audit, type Actor } from "./audit";
import { randomToken, sha256, sixDigitCode } from "./crypto";
import { appUrl, sendMail } from "./mail";

export const SESSION_COOKIE = "kelasi_session";
export const CHALLENGE_COOKIE = "kelasi_challenge";
export const IDLE_MS = 8 * 60 * 60 * 1000;
export const OTP_MS = 10 * 60 * 1000;
export const LOCK_MS = 15 * 60 * 1000;
export const MAX_FAILURES = 5;
export const MIN_PASSWORD = 12;
export const SETUP_MS = 24 * 60 * 60 * 1000;
export const INVITE_MS = 72 * 60 * 60 * 1000;

export type SessionUser = Principal & { name: string; email: string };

export const actorOf = (u: SessionUser): Actor => ({ type: "user", id: u.id, label: `${u.name} <${u.email}>` });

export const cookieOptions = (maxAgeSec?: number) => ({
  httpOnly: true,
  secure: process.env.COOKIE_INSECURE !== "1",
  sameSite: "lax" as const,
  path: "/",
  ...(maxAgeSec ? { maxAge: maxAgeSec } : {}),
});

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}

export function passwordProblem(pw: string): string | null {
  if (pw.length < MIN_PASSWORD) return `Le mot de passe doit contenir au moins ${MIN_PASSWORD} caractères.`;
  if (pw.length > 200) return "Le mot de passe est trop long.";
  return null;
}

/** Current signed-in user, or null. Enforces 8 h inactivity expiry and immediate sign-out of deactivated accounts. */
export async function currentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const id = sha256(token);
  const rows = await db
    .select({ s: schema.sessions, u: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(eq(schema.sessions.id, id))
    .limit(1);
  const r = rows[0];
  if (!r) return null;
  if (!r.u.active || Date.now() - r.s.lastSeenAt.getTime() > IDLE_MS) {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, id));
    return null;
  }
  if (Date.now() - r.s.lastSeenAt.getTime() > 60_000) {
    await db.update(schema.sessions).set({ lastSeenAt: new Date() }).where(eq(schema.sessions.id, id));
  }
  return { id: r.u.id, name: r.u.name, email: r.u.email, role: r.u.role, departements: r.u.departements };
}

/** For server components: redirects to the sign-in page when signed out, 403 page when not allowed. */
export async function requirePage(action: Action = "account.self", departement?: string | null): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect("/admin/connexion");
  if (!can(u, action, departement)) redirect("/admin/interdit");
  return u;
}

/** For route handlers: throws Unauthorized / Forbidden (mapped to 401 / 403 by handle()). */
export async function requireApi(action: Action = "account.self", departement?: string | null): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) throw new Unauthorized();
  if (!can(u, action, departement)) throw new Forbidden();
  return u;
}

export function assertCan(u: SessionUser, action: Action, departement?: string | null) {
  if (!can(u, action, departement)) throw new Forbidden();
}

export class Unauthorized extends Error {
  status = 401;
  constructor() {
    super("Session expirée : reconnectez-vous.");
  }
}

// ---------------------------------------------------------------- sign-in

export type LoginResult = { ok: true } | { ok: false; error: string };

let dummyHash: string | undefined;
const GENERIC = "E-mail ou mot de passe incorrect.";

/** Step 1: password. On success, e-mails a 6-digit code and sets the challenge cookie. */
export async function startLogin(emailRaw: string, password: string): Promise<LoginResult> {
  const email = emailRaw.trim().toLowerCase();
  const [u] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (!u || !u.passwordHash || !u.active) {
    await bcrypt.compare(password, (dummyHash ??= bcrypt.hashSync("timing-equaliser", 12))); // equalise timing
    return { ok: false, error: GENERIC };
  }
  if (u.lockedUntil && u.lockedUntil.getTime() > Date.now()) {
    return { ok: false, error: "Compte verrouillé après 5 échecs. Réessayez dans 15 minutes." };
  }
  if (!(await bcrypt.compare(password, u.passwordHash))) {
    const failures = u.failedAttempts + 1;
    const lock = failures >= MAX_FAILURES;
    await db
      .update(schema.users)
      .set({ failedAttempts: lock ? 0 : failures, lockedUntil: lock ? new Date(Date.now() + LOCK_MS) : null })
      .where(eq(schema.users.id, u.id));
    await db.transaction((tx) =>
      audit(tx, { actor: { type: "public", id: null, label: "Public" }, action: lock ? "auth.locked" : "auth.failed", entity: "user", entityId: u.id }),
    );
    return { ok: false, error: lock ? "Compte verrouillé après 5 échecs. Réessayez dans 15 minutes." : GENERIC };
  }
  const code = sixDigitCode();
  const [c] = await db
    .insert(schema.loginChallenges)
    .values({ userId: u.id, codeHash: sha256(`${u.id}:${code}`), expiresAt: new Date(Date.now() + OTP_MS) })
    .returning();
  await sendMail({
    to: u.email,
    subject: `KELASI : votre code de connexion ${code}`,
    text: `Bonjour ${u.name},\n\nVotre code de connexion à l'espace de gestion KELASI : ${code}\n\nIl est valable 10 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message et prévenez l'administrateur.\n\nKELASI · MPTEN`,
  });
  (await cookies()).set(CHALLENGE_COOKIE, c.id, cookieOptions(OTP_MS / 1000));
  return { ok: true };
}

/** Step 2: the e-mailed code. Creates the session. */
export async function finishLogin(codeRaw: string): Promise<LoginResult> {
  const jar = await cookies();
  const cid = jar.get(CHALLENGE_COOKIE)?.value;
  if (!cid || !/^[0-9a-f-]{36}$/.test(cid)) return { ok: false, error: "Recommencez la connexion." };
  const [c] = await db
    .select()
    .from(schema.loginChallenges)
    .where(and(eq(schema.loginChallenges.id, cid), isNull(schema.loginChallenges.consumedAt), gt(schema.loginChallenges.expiresAt, new Date())))
    .limit(1);
  if (!c || c.attempts >= 5) return { ok: false, error: "Code expiré. Recommencez la connexion." };
  const code = codeRaw.replace(/\D/g, "");
  if (sha256(`${c.userId}:${code}`) !== c.codeHash) {
    await db.update(schema.loginChallenges).set({ attempts: sql`${schema.loginChallenges.attempts} + 1` }).where(eq(schema.loginChallenges.id, c.id));
    return { ok: false, error: "Code incorrect." };
  }
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, c.userId)).limit(1);
  if (!u?.active) return { ok: false, error: "Compte désactivé." };
  await db.update(schema.loginChallenges).set({ consumedAt: new Date() }).where(eq(schema.loginChallenges.id, c.id));
  const token = randomToken();
  await db.insert(schema.sessions).values({ id: sha256(token), userId: u.id });
  await db.update(schema.users).set({ lastLoginAt: new Date(), failedAttempts: 0, lockedUntil: null }).where(eq(schema.users.id, u.id));
  await db.transaction((tx) =>
    audit(tx, { actor: { type: "user", id: u.id, label: `${u.name} <${u.email}>` }, action: "auth.login", entity: "user", entityId: u.id }),
  );
  jar.delete(CHALLENGE_COOKIE);
  jar.set(SESSION_COOKIE, token, cookieOptions());
  // Housekeeping: stale sessions and challenges.
  await db.delete(schema.sessions).where(lt(schema.sessions.lastSeenAt, new Date(Date.now() - IDLE_MS)));
  await db.delete(schema.loginChallenges).where(lt(schema.loginChallenges.expiresAt, new Date(Date.now() - 86_400_000)));
  return { ok: true };
}

export async function logout() {
  const jar = await cookies();
  const t = jar.get(SESSION_COOKIE)?.value;
  if (t) await db.delete(schema.sessions).where(eq(schema.sessions.id, sha256(t)));
  jar.delete(SESSION_COOKIE);
}

// ---------------------------------------------------------------- one-time account links

export async function issueAccountLink(userId: string, kind: "setup" | "invite") {
  const token = randomToken();
  const ms = kind === "setup" ? SETUP_MS : INVITE_MS;
  await db.insert(schema.userTokens).values({ userId, kind, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ms) });
  return { url: appUrl(`/admin/activer/${token}`), expiresAt: new Date(Date.now() + ms) };
}

export async function findAccountToken(token: string) {
  const [t] = await db
    .select({ t: schema.userTokens, u: schema.users })
    .from(schema.userTokens)
    .innerJoin(schema.users, eq(schema.users.id, schema.userTokens.userId))
    .where(and(eq(schema.userTokens.tokenHash, sha256(token)), isNull(schema.userTokens.usedAt), gt(schema.userTokens.expiresAt, new Date())))
    .limit(1);
  return t ?? null;
}

/**
 * First administrator: when no account exists and INITIAL_ADMIN_EMAIL is set, creates the admin and
 * e-mails a setup link valid 24 h. Re-issues the link if the previous one expired unused.
 */
export async function ensureInitialAdmin(): Promise<void> {
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) return;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.users).where(sql`${schema.users.passwordHash} IS NOT NULL`);
  if (n > 0) return;
  let [u] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (!u) {
    [u] = await db.insert(schema.users).values({ name: "Administrateur", email, role: "admin" }).returning();
    await db.transaction((tx) => audit(tx, { actor: { type: "system", id: null, label: "Système" }, action: "user.create_initial_admin", entity: "user", entityId: u.id }));
  }
  const [pending] = await db
    .select()
    .from(schema.userTokens)
    .where(and(eq(schema.userTokens.userId, u.id), isNull(schema.userTokens.usedAt), gt(schema.userTokens.expiresAt, new Date())))
    .limit(1);
  if (pending) return;
  const link = await issueAccountLink(u.id, "setup");
  await sendMail({
    to: email,
    subject: "KELASI : création du compte administrateur",
    text: `Bonjour,\n\nUn compte administrateur KELASI a été créé pour cette adresse. Choisissez votre mot de passe avec ce lien, valable 24 heures et utilisable une seule fois :\n\n${link.url}\n\nKELASI · MPTEN`,
  });
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "0.0.0.0").trim();
}
