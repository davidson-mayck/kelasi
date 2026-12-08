import { z } from "zod";
import { finishLogin } from "@/lib/server/auth";
import { HttpError, jsonHandler } from "@/lib/server/http";

export const POST = jsonHandler(z.object({ code: z.string().max(20) }), async ({ code }) => {
  const r = await finishLogin(code);
  if (!r.ok) throw new HttpError(401, r.error);
  return { ok: true };
});
