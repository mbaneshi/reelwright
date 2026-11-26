import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// Static guards for the P1.3 database boundary (#341). No database needed — these read the source.
const repo = join(import.meta.dir, "../../..");
const SKIP = new Set(["node_modules", ".next", ".eve", ".git", ".worktrees", "dist", ".output"]);

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|tsx|mts|cts|js|mjs|sh)$/.test(name) || (dir.endsWith("scripts") && !name.includes("."))) out.push(p);
  }
  return out;
}
const files = [...sourceFiles(join(repo, "apps")), ...sourceFiles(join(repo, "packages")), ...sourceFiles(join(repo, "scripts")), ...sourceFiles(join(repo, "infra"))];
const rel = (p: string) => relative(repo, p);
const read = (p: string) => readFileSync(p, "utf8");

// P1.6 (#366): the BYPASSRLS `db` export no longer exists. No file may import a `db` binding from
// @reelwright/db (there is none to import), and @reelwright/db must export no unwrapped database client.
// The privileged escape hatch: who may import @reelwright/db/admin or read ADMIN_DATABASE_URL.
const ADMIN_ALLOWLIST = [
  "packages/db/admin.ts", // defines it
  "packages/db/migrate.ts", // migrations
  "packages/db/auth-user.ts", // service-principal (P1.3) / user (P1.4) / membership provisioning
  "packages/db/auth-key.ts", // signing-key registry (P2 G2, #369): public keys only
  "packages/db/keys.ts", // `just keys` (P2 G3, #369): local key files + public-key registration
];
// Test files are exempt: fixtures legitimately need privileged access to a throwaway test DB, and
// test code never runs in an app process. These guards are about application runtime code.
const isTest = (f: string) => /(^|\/)test\//.test(f) || /\.test\.tsx?$/.test(f);
const isAdminAllowed = (f: string) => ADMIN_ALLOWLIST.includes(f) || isTest(f);

describe("database boundary guards", () => {
  test("nothing imports a `db` binding from @reelwright/db (the BYPASSRLS export is gone)", () => {
    const importers = files
      .filter((f) => /import\s*\{[^}]*\bdb\b[^}]*\}\s*from\s*["']@reelwright\/db["']/s.test(read(f)) ||
        /\{[^}]*\bdb\b[^}]*\}\s*=\s*await import\(["']@reelwright\/db["']\)/.test(read(f)))
      .map(rel);
    expect(importers).toEqual([]);
  });

  test("@reelwright/db exports no unwrapped database client", async () => {
    const mod = await import("../client");
    const clients = Object.entries(mod)
      .filter(([, v]) => v && (typeof v === "object" || typeof v === "function") && typeof (v as { select?: unknown }).select === "function"
        && typeof (v as { execute?: unknown }).execute === "function")
      .map(([k]) => k);
    expect(clients).toEqual([]);
    expect(Object.keys(mod)).toContain("withDb");
    expect(Object.keys(mod)).not.toContain("db");
  });

  // No hard-coded org anywhere in application code (P1.6, #366): orgs come from a verified context or
  // a configured service identity. Migrations (the original seed) and tests (fixtures) are exempt.
  test("no hard-coded org id in apps or packages", () => {
    const bad = files
      .map(rel)
      .filter((f) => !f.includes("/migrations/") && !isTest(f) && /^(apps|packages)\//.test(f))
      .filter((f) => /PERSONAL_ORG_ID|00000000-0000-0000-0000-000000000001|\bconst ORG\b/.test(read(join(repo, f))));
    expect(bad).toEqual([]);
  });

  // P1.5 (#357): the web app has no BYPASSRLS path at all — neither the `db` export nor the
  // pre-production DbStore (which wraps it with a hard-coded org) — and no hard-coded org id.
  test("apps/web reaches the database only through withDb / withSql / RlsStore", () => {
    const web = files.filter((f) => rel(f).startsWith("apps/web/") && !/\.test\.tsx?$/.test(f));
    const bypass = web.filter((f) => {
      const src = read(f).replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, ""); // code, not comments
      return /import\s*\{[^}]*\bdb\b[^}]*\}\s*from\s*["']@reelwright\/db["']/s.test(src) || /\bDbStore\b/.test(src);
    }).map(rel);
    expect(bypass).toEqual([]);
    const hardcodedOrg = web.filter((f) => /PERSONAL_ORG_ID|00000000-0000-0000-0000-000000000001/.test(read(f))).map(rel);
    expect(hardcodedOrg).toEqual([]);
  });

  test("nobody imports @reelwright/db as a namespace (it would hide a `db` use)", () => {
    const ns = files.filter((f) => /import\s*\*\s*as\s+\w+\s+from\s*["']@reelwright\/db["']/.test(read(f))).map(rel);
    expect(ns).toEqual([]);
  });

  test("only the admin allowlist imports @reelwright/db/admin", () => {
    const importers = files
      .filter((f) => /from\s*["'](@reelwright\/db\/admin|\.\.?\/(\.\.\/)*admin)["']/.test(read(f)))
      .map(rel)
      .filter((f) => !isAdminAllowed(f));
    expect(importers).toEqual([]);
  });

  // P2 (#369): credentials are infrastructure. Only the context builders and web's worker spawn attach
  // or mint them; application code keeps calling withDb(ctx, …) and never sees a key or a token.
  test("only the context builders import @reelwright/db/identity", () => {
    const BUILDERS = [
      "apps/web/src/lib/auth/context.ts", // the verified human (web session)
      "apps/web/src/app/[domain]/[[...rest]]/preproduction-actions.ts", // mints the worker's human grant
      "apps/agent/adapters/context.ts", // eve and the watchers
      "packages/preproduction/cli.ts", // the worker
    ];
    const importers = files
      .filter((f) => /from\s*["']@reelwright\/db\/identity["']/.test(read(f)))
      .map(rel)
      .filter((f) => !BUILDERS.includes(f) && !isTest(f));
    expect(importers).toEqual([]);
  });

  test("only test files import @reelwright/db/testing", () => {
    const importers = files.filter((f) => /from\s*["']@reelwright\/db\/testing["']/.test(read(f))).map(rel).filter((f) => !isTest(f));
    expect(importers).toEqual([]);
  });

  test("only the admin allowlist reads ADMIN_DATABASE_URL in code", () => {
    const readers = files
      .filter((f) => /ADMIN_DATABASE_URL/.test(read(f)))
      .map(rel)
      .filter((f) => !isAdminAllowed(f) && !f.startsWith("scripts/test") && f !== "scripts/db-set-app-password");
    expect(readers).toEqual([]);
  });

  test("no service path can see the admin credential", () => {
    // The launchd services source ~/.secrets; the admin URL lives in ~/.secrets.admin, which only the
    // `just db-migrate` / `just auth-user` / `just auth-key` / `just keys` recipes read.
    for (const f of readdirSync(join(repo, "infra/launchd")).map((n) => join(repo, "infra/launchd", n))) {
      expect(`${rel(f)}: ${/secrets\.admin/.test(read(f))}`).toBe(`${rel(f)}: false`);
    }
    const just = read(join(repo, "justfile"));
    const readers = [...just.matchAll(/^([a-z][\w-]*)[^\n]*:\n((?:[ \t]+.*\n?)*)/gm)]
      .filter((m) => /secrets\.admin/.test(m[2]!)).map((m) => m[1]).sort();
    expect(readers).toEqual(["auth-key", "auth-user", "db-migrate", "keys"]);
  });

  test("no launchd service script or app env example carries an admin or postgres-role URL", () => {
    const launchd = readdirSync(join(repo, "infra/launchd")).map((n) => join(repo, "infra/launchd", n));
    const envExamples = ["apps/web", "apps/agent", "packages/db", "packages/preproduction"]
      .flatMap((d) => readdirSync(join(repo, d)).filter((n) => /^\.env.*example/.test(n)).map((n) => join(repo, d, n)));
    const bad = [...launchd, ...envExamples].filter((f) => /ADMIN_DATABASE_URL|postgres(ql)?:\/\/(postgres|supabase_admin)[.:@]/.test(read(f)));
    expect(bad.map(rel)).toEqual([]);
  });

  // Approved places that may open a database connection at all. Everything else reaches Postgres only
  // through withDb (or, for the pinned transitional importers, the legacy `db`).
  const CONNECTION_ALLOWLIST = [
    "packages/db/with-db.ts", // the enforced path (app_rls)
    "packages/db/admin.ts", // the explicit escape hatch
    "packages/db/migrate.ts", // drives the migrator over the admin connection
    "apps/web/src/lib/auth/supabase.ts", // Supabase Auth (GoTrue) sessions only — never data; apps/web auth-boundary.test.ts enforces no .from/.rpc/.schema
  ];
  test("no code outside the approved boundary opens a database connection", () => {
    const opens = files
      .filter((f) => {
        const src = read(f).replace(/^\s*import\s+type\b.*$/gm, ""); // type-only imports open nothing
        return /\bpostgres\(|\bdrizzle\(|\bcreateClient\(|\bcreateServerClient\(|new\s+Pool\(|from\s*["'](postgres|pg|@supabase\/supabase-js|@supabase\/ssr)["']/.test(src);
      })
      .map(rel)
      .filter((f) => !CONNECTION_ALLOWLIST.includes(f) && !isTest(f));
    expect(opens).toEqual([]);
  });

  test("@reelwright/db does not re-export the admin client", () => {
    expect(read(join(repo, "packages/db/client.ts"))).not.toMatch(/from\s*["']\.\/admin["']/);
  });
});
