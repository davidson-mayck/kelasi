import { z } from "zod";
import { logout } from "@/lib/server/auth";
import { jsonHandler } from "@/lib/server/http";

export const POST = jsonHandler(z.object({}), async () => {
  await logout();
  return { ok: true };
});
