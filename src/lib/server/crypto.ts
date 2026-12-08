import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export function secret(): string {
  const s = process.env.APP_SECRET;
  if (!s || s.length < 32) throw new Error("APP_SECRET must be set (at least 32 characters)");
  return s;
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** URL-safe random token; 32 bytes = 256 bits. */
export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

export const sixDigitCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

export function hmac(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Salted IP hash: the raw address is never stored (deleted after 90 days, law 29-2019). */
export const ipHash = (ip: string) => hmac(`ip:${ip}`);

/** Signed "form issued at" stamp used for the minimum fill time. */
export function signStamp(ms: number): string {
  return `${ms}.${hmac(`stamp:${ms}`)}`;
}
export function readStamp(stamp: string | null | undefined): number | null {
  if (!stamp) return null;
  const [ms, sig] = stamp.split(".");
  if (!ms || !sig || !safeEqual(sig, hmac(`stamp:${ms}`))) return null;
  const n = Number(ms);
  return Number.isFinite(n) ? n : null;
}
