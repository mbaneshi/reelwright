// The one way schema changes reach a database (#290, P0.2): drizzle's migrator over the journal in
// ./migrations, tracked in drizzle.__drizzle_migrations. `just db-migrate` runs it against
// ADMIN_DATABASE_URL (the privileged escape hatch, #341 — migrations are admin work, never an app
// connection). Take `just backup` first.
//
// `--dry-run` prints what would be applied without applying it, using the same rule as the migrator
// (every journal entry whose `when` is newer than the newest tracked row's created_at).
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { explicitAdminDb } from "./admin";

const migrationsFolder = join(import.meta.dir, "migrations");
const { sql } = explicitAdminDb("migrate");

try {
  const journal = JSON.parse(readFileSync(join(migrationsFolder, "meta/_journal.json"), "utf8")) as {
    entries: { tag: string; when: number }[];
  };
  const [last] = await sql<{ created_at: string }[]>`
    select created_at from drizzle.__drizzle_migrations order by created_at desc limit 1`.catch(() => []);
  const newest = last ? Number(last.created_at) : -1;
  const pending = journal.entries.filter((e) => e.when > newest).map((e) => e.tag);

  console.log(`tracked up to: ${newest === -1 ? "nothing" : newest}`);
  console.log(`pending: ${pending.length ? pending.join(", ") : "none"}`);
  if (!process.argv.includes("--dry-run") && pending.length) {
    await migrate(drizzle(sql), { migrationsFolder });
    console.log(`applied: ${pending.join(", ")}`);
  }
} finally {
  await sql.end();
}
