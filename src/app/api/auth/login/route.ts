import { z } from "zod";
import { startLogin } from "@/lib/server/auth";
import { HttpError, jsonHandler } from "@/lib/server/http";

export const POST = jsonHandler(z.object({ email: z.string().trim().max(200), password: z.string().max(200) }), async ({ email, password }) => {
  const r = await startLogin(email, password);
  if (!r.ok) throw new HttpError(401, r.error);
  return { ok: true };
});
