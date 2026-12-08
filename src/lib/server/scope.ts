import { inArray, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { SessionUser } from "./auth";

/** SQL condition limiting a département column to the user's scope (admins: everything). */
export function deptScope(u: SessionUser, col: AnyPgColumn): SQL | undefined {
  if (u.role === "admin") return undefined;
  return u.departements.length ? inArray(col, u.departements) : sql`false`;
}
