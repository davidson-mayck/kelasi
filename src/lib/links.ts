/** Contribution link types and rule defaults (shared by server and forms). */
import { z } from "zod";
import { DEFAULT_REQUIRED_FIELDS } from "./consensus";

export const LINK_TYPES = {
  public: "Lien public",
  field_agent: "Lien agent de terrain",
  representative: "Lien responsable d'établissement",
} as const;
export type LinkType = keyof typeof LINK_TYPES;

export const MODES = { review: "Validation par un agent", consensus: "Consensus" } as const;
export const VALIDATORS = { any: "Agent ou administrateur", agent: "Agent uniquement", admin: "Administrateur uniquement" } as const;
export const ON_CONSENSUS = { publish: "Publier automatiquement", queue: "Envoyer à un agent" } as const;

export const RULE_FIELDS = ["name", "address", "quartier", "phones", "levels", "series", "declaredStatus", "position", "studentsTotal", "teachersTotal"] as const;

export const ruleSchema = z.object({
  mode: z.enum(["review", "consensus"]),
  validators: z.enum(["any", "agent", "admin"]),
  minMatches: z.number().int().min(2, "Au moins 2 contributions concordantes.").max(50, "50 contributions concordantes au maximum."),
  threshold: z.number().int().min(50, "Seuil d'accord : 50 % au minimum.").max(100, "Seuil d'accord : 100 % au maximum."),
  positionToleranceM: z.number().int().min(10, "Tolérance de position : 10 m au minimum.").max(500, "Tolérance de position : 500 m au maximum."),
  numberTolerancePct: z.number().int().min(0).max(50, "Tolérance sur les nombres : 50 % au maximum."),
  requiredFields: z.array(z.enum(RULE_FIELDS)).min(1, "Choisissez au moins un champ qui doit concorder."),
  onConsensus: z.enum(["publish", "queue"]),
});
export type Rule = z.infer<typeof ruleSchema>;

export function defaultRule(type: LinkType): Rule {
  const common = { validators: "any" as const, minMatches: 5, threshold: 90, positionToleranceM: 50, numberTolerancePct: 10, requiredFields: [...DEFAULT_REQUIRED_FIELDS] as Rule["requiredFields"] };
  return type === "public" ? { ...common, mode: "consensus", onConsensus: "publish" } : { ...common, mode: "review", onConsensus: "queue" };
}

export const EXPIRED_MESSAGE = "Ce lien a expiré. Contactez le MPTEN pour en obtenir un nouveau.";

export type LinkState = "active" | "expired" | "revoked" | "full";
export function linkState(l: { expiresAt: Date; revokedAt: Date | null; maxSubmissions: number | null }, count: number, now = Date.now()): LinkState {
  if (l.revokedAt) return "revoked";
  if (l.expiresAt.getTime() <= now) return "expired";
  if (l.maxSubmissions != null && count >= l.maxSubmissions) return "full";
  return "active";
}
export const LINK_STATE_LABELS: Record<LinkState, string> = { active: "Actif", expired: "Expiré", revoked: "Révoqué", full: "Complet" };

export const DECLARED_STATUSES = {
  public: "École publique",
  agree: "Privé agréé",
  en_cours: "Agrément en cours",
  non_agree: "Privé non agréé",
  non_renseigne: "Je ne sais pas",
} as const;
