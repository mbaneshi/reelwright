import { explicitAdminDb } from "@reelwright/db/admin";
import { provisionTestKeys } from "@reelwright/db/testing";

// Shared DB fixtures for apps/agent tests (P1.6, #366). The code under test runs exactly as in
// production — withDb as app_rls, under RLS, as eve@system in eve's org — so the test DB needs that
// identity: one fixture org, an eve principal and a watcher principal with memberships, and an app_rls
// password. Tests use `fixtures.db` (the admin escape hatch, allowed for tests) only to arrange and
// inspect rows. Initialised once by the preload (setup.ts); torn down there after all files.
export const TEST_ORG = "00000000-0000-4000-8000-0000000a9a9a";
export const TEST_EVE = "00000000-0000-4000-8000-0000000e0e0e";
export const TEST_WATCHER = "00000000-0000-4000-8000-0000000f0f0f";
/** The second argument eve passes to a tool's execute(). */
export const CALL = { callId: "agent-test-call" } as const;

let admin: ReturnType<typeof explicitAdminDb> | null = null;
let keys: Awaited<ReturnType<typeof provisionTestKeys>> | null = null;

export async function initFixtures(): Promise<boolean> {
  const url = process.env.DATABASE_URL;
  if (!url) return false;
  process.env.ADMIN_DATABASE_URL ??= url;
  admin = explicitAdminDb("test:agent-fixtures");
  if ((await admin.sql`select 1 from pg_roles where rolname = 'app_rls'`).length === 0) return false;
  const pw = crypto.randomUUID().replaceAll("-", "");
  await admin.sql.unsafe(`alter role app_rls password '${pw}'`); // test DB only (scripts/test refuses live)
  const u = new URL(url); u.username = "app_rls"; u.password = pw;
  process.env.APP_RLS_DATABASE_URL = u.toString();
  await admin.sql`insert into auth.users (id, email) values (${TEST_EVE}, 'eve-test@system.mytodo'), (${TEST_WATCHER}, 'watcher-test@system.mytodo') on conflict do nothing`;
  await admin.sql`insert into public.organizations (id, name) values (${TEST_ORG}, 'agent tests') on conflict do nothing`;
  await admin.sql`insert into public.memberships (org_id, user_id, role) values (${TEST_ORG}, ${TEST_EVE}, 'member'), (${TEST_ORG}, ${TEST_WATCHER}, 'member') on conflict do nothing`;
  // P2 (#369): signing keys for the principals these tests run as, so eve's and the watchers' context
  // builders present real credentials (shadow mode verifies them; see p2_shadow.test.ts).
  keys = await provisionTestKeys(admin.sql, [
    { slug: "agent:eve", principalId: TEST_EVE }, { slug: "watcher:dl", principalId: TEST_WATCHER }, { slug: "watcher:obs", principalId: TEST_WATCHER },
  ]);
  process.env.MYTODO_ORG_ID = TEST_ORG;
  process.env.MYTODO_EVE_PRINCIPAL_ID = TEST_EVE;
  process.env.MYTODO_WATCHER_PRINCIPAL_ID = TEST_WATCHER;
  return true;
}

export async function teardownFixtures() {
  if (!admin) return;
  for (const t of ["tasks.task_events", "tasks.tasks", "content.content_assets", "content.runs"]) {
    await admin.sql.unsafe(`delete from ${t} where org_id = $1`, [TEST_ORG]);
  }
  await keys?.cleanup();
  await admin.sql`delete from public.memberships where org_id = ${TEST_ORG}`;
  await admin.sql`delete from public.organizations where id = ${TEST_ORG}`;
  await admin.sql`delete from auth.users where id in (${TEST_EVE}, ${TEST_WATCHER})`;
  await admin.end();
  admin = null;
}

export const fixtures = {
  get db() { if (!admin) throw new Error("no test DB fixtures (DATABASE_URL unset)"); return admin.db; },
  get sql() { if (!admin) throw new Error("no test DB fixtures (DATABASE_URL unset)"); return admin.sql; },
};
