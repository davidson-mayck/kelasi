import { z } from "zod";
import { requireApi } from "@/lib/server/auth";
import { decideSubmission } from "@/lib/server/contributions";
import { jsonHandler } from "@/lib/server/http";

/** Validate, correct-then-validate or reject a submission (both roles, département-scoped, rule validators). */
export const POST = jsonHandler(
  z.discriminatedUnion("action", [
    z.object({ action: z.literal("validate") }),
    z.object({ action: z.literal("correct"), values: z.record(z.string(), z.unknown()) }),
    z.object({ action: z.literal("reject"), reason: z.string().trim().min(3, "Le motif du rejet est obligatoire.").max(1000) }),
  ]),
  async (input, { params }: { params: { id: string } }) => {
    const u = await requireApi("submission.decide");
    const r = await decideSubmission(u, params.id, input as never);
    return r.kind === "validated" ? { ok: true, schoolId: r.school.id } : { ok: true };
  },
);
