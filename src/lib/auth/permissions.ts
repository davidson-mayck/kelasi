/**
 * Role and département rules (pure, unit-tested). Every server page, action and API route calls
 * these through requireUser()/assertCan(); the interface only hides what is refused anyway.
 */
export type Role = "admin" | "agent";
export type Principal = { id: string; role: Role; departements: string[] };

export type Action =
  | "account.self" // sign in, change own password
  | "school.create"
  | "export"
  | "users.manage"
  | "school.archive"
  | "links.manage"
  | "school.edit"
  | "position.edit"
  | "submission.decide"
  | "audit.readAll";

const ADMIN_ONLY: Action[] = ["users.manage", "school.archive", "links.manage", "audit.readAll"];
const SCOPED: Action[] = ["school.edit", "position.edit", "submission.decide", "school.create"];

export function can(p: Principal | null, action: Action, departement?: string | null): boolean {
  if (!p) return false;
  if (p.role === "admin") return true;
  if (ADMIN_ONLY.includes(action)) return false;
  if (SCOPED.includes(action) && departement !== undefined) {
    return departement != null && p.departements.includes(departement);
  }
  return true;
}

/** Validator restriction carried by a link rule. */
export function canValidateForRule(p: Principal, validators: string): boolean {
  if (validators === "admin") return p.role === "admin";
  if (validators === "agent") return p.role === "agent";
  return true;
}

export class Forbidden extends Error {
  status = 403;
  constructor(message = "Action non autorisée pour votre compte.") {
    super(message);
  }
}
