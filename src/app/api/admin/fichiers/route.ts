import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireApi } from "@/lib/server/auth";
import { errorResponse, HttpError } from "@/lib/server/http";
import { getFile } from "@/lib/server/storage";

/** Serves a submission file (photo, agrément PDF) to signed-in users allowed on that submission. */
export async function GET(req: Request) {
  try {
    const u = await requireApi("account.self");
    const sp = new URL(req.url).searchParams;
    const id = sp.get("submission") ?? "";
    const key = sp.get("key") ?? "";
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(400, "Requête invalide.");
    const [s] = await db
      .select({ departement: schema.submissions.departement, files: schema.submissions.files })
      .from(schema.submissions)
      .where(and(eq(schema.submissions.id, id), sql`${schema.submissions.files} @> ${JSON.stringify([{ key }])}::jsonb`))
      .limit(1);
    if (!s) throw new HttpError(404, "Fichier introuvable.");
    if (u.role !== "admin" && !u.departements.includes(s.departement)) throw new HttpError(403, "Action non autorisée pour votre compte.");
    const f = (s.files as { key: string; type: string; name: string }[]).find((x) => x.key === key)!;
    const data = await getFile(key);
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": f.type, "Content-Disposition": `inline; filename="${f.type === "application/pdf" ? "agrement.pdf" : "photo"}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
