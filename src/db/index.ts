import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export { schema };
export type DB = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

const globalForDb = globalThis as unknown as { kelasiPool?: Pool; kelasiDb?: DB };

function create(): DB {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const pool = new Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_MAX ?? 5) });
  globalForDb.kelasiPool = pool;
  return drizzle(pool, { schema });
}

/** Lazily created so that importing this module never needs the database (unit tests, type checks). */
export const db: DB = new Proxy({} as DB, {
  get(_t, prop) {
    globalForDb.kelasiDb ??= create();
    const v = (globalForDb.kelasiDb as unknown as Record<string | symbol, unknown>)[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(globalForDb.kelasiDb) : v;
  },
});

export async function closeDb() {
  await globalForDb.kelasiPool?.end();
  globalForDb.kelasiPool = undefined;
  globalForDb.kelasiDb = undefined;
}
