import { db, schema } from "@/db";

export type Mail = { to: string; subject: string; text: string };

/**
 * Sends a plain-text e-mail. Driver chosen by MAIL_DRIVER:
 * - "resend": Resend HTTP API (RESEND_API_KEY, MAIL_FROM);
 * - "outbox": stored in the outbox_emails table (development and automated tests only).
 * Never put a password in an e-mail: only one-time links and one-time codes.
 */
export async function sendMail(m: Mail): Promise<void> {
  const driver = process.env.MAIL_DRIVER ?? "outbox";
  if (driver === "outbox") {
    if (process.env.VERCEL_ENV === "production") throw new Error("MAIL_DRIVER=outbox is not allowed in production");
    await db.insert(schema.outboxEmails).values({ to: m.to, subject: m.subject, body: m.text });
    return;
  }
  if (driver === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM ?? "KELASI <no-reply@kelasi.gouv.cg>", to: [m.to], subject: m.subject, text: m.text }),
    });
    if (!res.ok) throw new Error(`E-mail not sent (Resend ${res.status})`);
    return;
  }
  throw new Error(`Unknown MAIL_DRIVER: ${driver}`);
}

/** Best effort: a notification failure must not undo the action that triggered it. */
export async function sendMailQuietly(m: Mail) {
  try {
    await sendMail(m);
  } catch (e) {
    console.error("mail", (e as Error).message);
  }
}

export function appUrl(path = ""): string {
  const base = (process.env.APP_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")).replace(/\/$/, "");
  return base + path;
}
