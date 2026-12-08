import { randomUUID } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db, schema } from "@/db";
import { normalizeText } from "@/lib/consensus";
import { contributionSchema } from "@/lib/contribution-input";
import { EXPIRED_MESSAGE, linkState } from "@/lib/links";
import { clientIp } from "@/lib/server/auth";
import { linkByToken, purgeIpHashes, storeSubmission, submissionCount } from "@/lib/server/contributions";
import { hmac, ipHash, readStamp } from "@/lib/server/crypto";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/http";
import { MAX_PDF_BYTES, MAX_PHOTO_BYTES, putFile, sniffType, type StoredFile } from "@/lib/server/storage";

const DEVICE_COOKIE = "kelasi_device";
const MIN_FILL_MS = Number(process.env.MIN_FILL_MS ?? 15_000);
const MAX_PER_HOUR = 10;

/**
 * Receives a contribution. An expired, revoked or full link stores nothing. Abuse protection: one
 * submission per school per device per link (device cookie, or salted IP hash when no cookie),
 * 10 per hour per IP hash, honeypot field, minimum fill time.
 */
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  try {
    assertSameOrigin(req);
    const { token } = await ctx.params;
    const link = await linkByToken(token);
    if (!link) throw new HttpError(404, "Ce lien de contribution n'existe pas.");
    const state = linkState(link, await submissionCount(link.id));
    if (state === "expired" || state === "revoked") throw new HttpError(410, EXPIRED_MESSAGE);
    if (state === "full") throw new HttpError(410, "Ce lien a atteint son nombre maximal de contributions. Contactez le MPTEN pour en obtenir un nouveau.");

    const form = await req.formData();
    const raw = JSON.parse(String(form.get("data") ?? "{}"));
    // Honeypot: a robot filled the hidden field. Pretend success, store nothing.
    if (typeof raw.website === "string" && raw.website.trim()) return NextResponse.json({ ok: true, outcome: "awaiting" });
    const issued = readStamp(raw.stamp);
    if (issued == null || Date.now() - issued > 24 * 3600_000) throw new HttpError(400, "Le formulaire a expiré : rechargez la page.");
    if (Date.now() - issued < MIN_FILL_MS) throw new HttpError(400, "Merci de prendre le temps de vérifier vos réponses avant d'envoyer.");

    const input = contributionSchema.parse(raw);

    // ---- link-type rules
    if (link.type === "representative") {
      input.schoolId = link.schoolId ?? "new";
      if (!input.contactName || !input.contactFunction || !input.contactPhone) throw new HttpError(400, "Votre nom, votre fonction et votre téléphone sont obligatoires.");
    }
    if (link.type === "field_agent") {
      if (input.lat == null || input.positionMethod !== "gps") throw new HttpError(400, "La position GPS de l'appareil est obligatoire pour ce lien : touchez « Utiliser ma position ».");
      if (!input.contactName || !input.contactPhone) throw new HttpError(400, "Votre nom et votre téléphone sont obligatoires.");
    }
    if (input.schoolId === "new") {
      if (!input.name || input.name.length < 3) throw new HttpError(400, "Indiquez le nom de l'établissement.");
      if (!input.departement) throw new HttpError(400, "Choisissez le département de l'établissement.");
      if (link.departements.length && !link.departements.includes(input.departement)) throw new HttpError(400, "Ce lien ne couvre pas ce département.");
    } else {
      const [s] = await db.select().from(schema.schools).where(eq(schema.schools.id, input.schoolId)).limit(1);
      if (!s || s.status === "archived") throw new HttpError(400, "Établissement introuvable.");
      if (link.departements.length && !link.departements.includes(s.departement)) throw new HttpError(400, "Ce lien ne couvre pas cet établissement.");
      input.departement = s.departement as never;
    }

    // ---- abuse protection
    const jar = await cookies();
    const existingDevice = jar.get(DEVICE_COOKIE)?.value;
    const device = existingDevice && /^[0-9a-f-]{36}$/.test(existingDevice) ? existingDevice : randomUUID();
    const deviceHash = hmac(`device:${device}`);
    const ip = ipHash(await clientIp());
    const [{ n: lastHour }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.submissions)
      .where(and(eq(schema.submissions.ipHash, ip), gt(schema.submissions.createdAt, new Date(Date.now() - 3600_000))));
    if (lastHour >= MAX_PER_HOUR) throw new HttpError(429, "Trop de contributions envoyées depuis cette connexion. Réessayez dans une heure.");
    const sameLink = await db
      .select({ schoolId: schema.submissions.schoolId, payload: schema.submissions.payload, deviceHash: schema.submissions.deviceHash, ipHash: schema.submissions.ipHash })
      .from(schema.submissions)
      .where(and(eq(schema.submissions.linkId, link.id), existingDevice ? eq(schema.submissions.deviceHash, deviceHash) : eq(schema.submissions.ipHash, ip)));
    const target = input.schoolId === "new" ? `new:${normalizeText(input.name)}` : input.schoolId;
    if (sameLink.some((s) => (s.schoolId ? s.schoolId : `new:${normalizeText((s.payload as { name?: string }).name)}`) === target)) {
      throw new HttpError(409, "Vous avez déjà envoyé une contribution pour cet établissement avec ce lien. Merci !");
    }

    // ---- files (type by magic bytes, size checked on the server)
    const files: StoredFile[] = [];
    const photos = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
    if (photos.length && link.type !== "field_agent") throw new HttpError(400, "Ce lien n'accepte pas de photos.");
    if (photos.length > 4) throw new HttpError(400, "4 photos au maximum.");
    for (const p of photos) {
      if (p.size > MAX_PHOTO_BYTES) throw new HttpError(400, "Chaque photo doit peser 500 Ko au plus.");
      const buf = Buffer.from(await p.arrayBuffer());
      const type = sniffType(buf);
      if (type !== "image/jpeg" && type !== "image/webp") throw new HttpError(400, "Photos acceptées : JPEG ou WebP.");
      files.push(await putFile(buf, type, "photo"));
    }
    const pdf = form.get("agrement");
    if (pdf instanceof File && pdf.size > 0) {
      if (link.type !== "representative") throw new HttpError(400, "Ce lien n'accepte pas de document.");
      if (pdf.size > MAX_PDF_BYTES) throw new HttpError(400, "Le document d'agrément doit peser 5 Mo au plus.");
      const buf = Buffer.from(await pdf.arrayBuffer());
      if (sniffType(buf) !== "application/pdf") throw new HttpError(400, "Le document d'agrément doit être un PDF.");
      files.push(await putFile(buf, "application/pdf", "agrement.pdf"));
    }

    const r = await storeSubmission(link, input, { deviceHash, ipHash: ip, files });
    if (Math.random() < 0.02) await purgeIpHashes();
    const res = NextResponse.json({ ok: true, outcome: r.outcome });
    if (!existingDevice) res.cookies.set(DEVICE_COOKIE, device, { httpOnly: true, secure: process.env.COOKIE_INSECURE !== "1", sameSite: "lax", path: "/", maxAge: 365 * 86400 });
    return res;
  } catch (e) {
    if (e instanceof SyntaxError) return NextResponse.json({ error: "Données invalides." }, { status: 400 });
    return errorResponse(e);
  }
}
