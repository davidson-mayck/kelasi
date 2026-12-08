/** Recreates the e2e database, applies migrations and imports the sheet. Used by playwright.config.ts. */
import { execSync } from "node:child_process";
import { Client } from "pg";

async function main() {
  const url = new URL(process.env.DATABASE_URL!);
  const dbName = url.pathname.slice(1);
  if (!/test/.test(dbName)) throw new Error(`Refusing to reset a non-test database: ${dbName}`);
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const c = new Client({ connectionString: admin.toString() });
  await c.connect();
  await c.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`, [dbName]);
  await c.query(`DROP DATABASE IF EXISTS "${dbName}"`);
  await c.query(`CREATE DATABASE "${dbName}"`);
  await c.end();
  execSync("npx tsx scripts/migrate.ts", { stdio: "inherit" });
  execSync("npx tsx scripts/import.ts data/raw_sheet.json data/positions.csv", { stdio: ["ignore", "ignore", "inherit"] });
  console.log("e2e database ready");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
