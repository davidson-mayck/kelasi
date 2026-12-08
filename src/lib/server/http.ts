import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/**
 * CSRF protection for state-changing route handlers: the request must come from this site
 * (Origin header, or Sec-Fetch-Site: same-origin). Cookies are also SameSite=Lax.
 */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const site = req.headers.get("sec-fetch-site");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin) {
    try {
      if (new URL(origin).host === host) return;
    } catch {
      /* fall through */
    }
    throw new HttpError(403, "Requête refusée (origine).");
  }
  if (site === "same-origin") return;
  throw new HttpError(403, "Requête refusée (origine).");
}

export function errorResponse(e: unknown) {
  if (e instanceof ZodError) {
    const first = e.issues[0];
    return NextResponse.json({ error: first?.message ?? "Données invalides.", issues: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 400 });
  }
  const status = (e as { status?: number }).status;
  if (typeof status === "number" && status >= 400 && status < 500) {
    return NextResponse.json({ error: (e as Error).message }, { status });
  }
  console.error(e);
  return NextResponse.json({ error: "Erreur interne. Réessayez." }, { status: 500 });
}

/** Wraps a mutating JSON route handler: same-origin check, JSON body parsed with the schema, errors mapped. */
export function jsonHandler<S extends z.ZodType, P = Record<string, string>>(
  schema: S,
  fn: (body: z.infer<S>, ctx: { req: Request; params: P }) => Promise<unknown>,
) {
  return async (req: Request, ctx: { params: Promise<P> }) => {
    try {
      assertSameOrigin(req);
      const raw = req.headers.get("content-type")?.includes("application/json") ? await req.json() : {};
      const body = schema.parse(raw);
      const out = await fn(body, { req, params: await ctx.params });
      return out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
    } catch (e) {
      return errorResponse(e);
    }
  };
}
