import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { sql as dsql } from "drizzle-orm";
import postgres from "postgres";
import { createWithDb, withDb as sharedWithDb } from "../with-db";
import { explicitAdminDb } from "../admin";
import type { ExecutionContext } from "../context";

// P1.3 (#341): withDb(ctx) is the enforced path. These tests connect AS app_rls — the role every app
// process uses from P1.6 — and prove that anything other than withDb fails closed. Runs against a
// migrated test DB only (CI service / TEST_DATABASE_URL); the fixture connection (DATABASE_URL, a
// privileged test role) sets a throwaway app_rls password in that test DB and commits fixture rows,
// removed in afterAll.
const url = process.env.DATABASE_URL;
const admin = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;

const ready = admin
  ? (await admin`select 1 from pg_roles where rolname = 'app_rls'`.catch(() => [])).length > 0
  : false;

const ORG_A = "00000000-0000-4000-8000-0000000000a3";
const ORG_B = "00000000-0000-4000-8000-0000000000b3";
const USER_A = "00000000-0000-4000-8000-00000000a0a3";
const USER_B = "00000000-0000-4000-8000-00000000b0b3";
const VIEWER_A = "00000000-0000-4000-8000-00000000a0f3";
const ctx = (orgId: string, userId: string, extra: Partial<ExecutionContext> = {}): ExecutionContext => ({
  orgId, userId, actor: "user", role: "member", source: "script", requestId: "withdb-boundary-test", ...extra,
});

let appUrl = "";
let app: postgres.Sql | null = null;
let wd: ReturnType<typeof createWithDb> | null = null;

beforeAll(async () => {
  if (!ready) return;
  const pw = crypto.randomUUID().replaceAll("-", "");
  await admin!.unsafe(`alter role app_rls password '${pw}'`); // test DB only; scripts/test refuses live
  const u = new URL(url!);
  u.username = "app_rls"; u.password = pw;
  appUrl = u.toString();
  app = postgres(appUrl, { max: 1, prepare: false, onnotice: () => {} });
  wd = createWithDb(appUrl);
  await admin!`insert into auth.users (id) values (${USER_A}), (${USER_B}), (${VIEWER_A}) on conflict do nothing`;
  await admin!`insert into public.organizations (id, name) values (${ORG_A}, 'wd a'), (${ORG_B}, 'wd b') on conflict do nothing`;
  await admin!`insert into public.memberships (org_id, user_id, role) values (${ORG_A}, ${USER_A}, 'member'), (${ORG_B}, ${USER_B}, 'member'), (${ORG_A}, ${VIEWER_A}, 'viewer') on conflict do nothing`;
  await admin!`insert into tasks.tasks (org_id, title, created_by, actor) values (${ORG_A}, 'a-task', ${USER_A}, 'user'), (${ORG_B}, 'b-task', ${USER_B}, 'user')`;
});

afterAll(async () => {
  if (ready) {
    await admin!`delete from tasks.tasks where org_id in (${ORG_A}, ${ORG_B})`;
    await admin!`delete from public.memberships where org_id in (${ORG_A}, ${ORG_B})`;
    await admin!`delete from public.organizations where id in (${ORG_A}, ${ORG_B})`;
    await admin!`delete from auth.users where id in (${USER_A}, ${USER_B}, ${VIEWER_A})`;
  }
  await app?.end(); await wd?.end(); await admin?.end();
});

// Runs `q` on the raw app_rls connection inside a transaction that is rolled back; returns the rows'
// count or the error message.
async function raw(q: (tx: postgres.TransactionSql) => Promise<unknown[]>): Promise<number | string> {
  let out: number | string = "not run";
  await app!.begin(async (tx) => {
    try { out = (await q(tx)).length; } catch (e) { out = (e as Error).message; }
    throw new Error("__rollback__");
  }).catch((e) => { if ((e as Error).message !== "__rollback__" && out === "not run") out = (e as Error).message; });
  return out;
}

describe.skipIf(!ready)("withDb is the only way in (app_rls)", () => {
  test("app_rls alone can't read or write anything", async () => {
    expect(String(await raw((tx) => tx`select * from tasks.tasks`))).toMatch(/permission denied/);
    expect(String(await raw((tx) => tx`select * from public.organizations`))).toMatch(/permission denied/);
    expect(String(await raw((tx) => tx`select * from content.content_assets`))).toMatch(/permission denied/);
    expect(String(await raw((tx) => tx`insert into tasks.tasks (org_id, title, actor) values (${ORG_A}, 'x', 'test') returning id`))).toMatch(/permission denied/);
  });

  test("app_rls can't become a privileged role", async () => {
    for (const role of ["postgres", "service_role", "supabase_admin", "anon"]) {
      expect(`${role}: ${await raw((tx) => tx.unsafe(`set local role ${role}`))}`).toMatch(/permission denied/);
    }
  });

  test("switching to authenticated without claims gets nothing", async () => {
    expect(await raw(async (tx) => { await tx`set local role authenticated`; return tx`select * from tasks.tasks where org_id in (${ORG_A}, ${ORG_B})`; })).toBe(0);
    expect(String(await raw(async (tx) => {
      await tx`set local role authenticated`;
      return tx`insert into tasks.tasks (org_id, title, actor) values (${ORG_A}, 'x', 'test') returning id`;
    }))).toMatch(/row-level security/);
  });

  test("withDb sees exactly the caller's org", async () => {
    const titles = await wd!.withDb(ctx(ORG_A, USER_A), (tx) =>
      tx.execute(dsql`select title from tasks.tasks where org_id in (${ORG_A}, ${ORG_B}) order by title`));
    expect(titles.map((r) => (r as { title: string }).title)).toEqual(["a-task"]);
  });

  test("claims for org B can't read or write org A", async () => {
    const seen = await wd!.withDb(ctx(ORG_B, USER_B), (tx) => tx.execute(dsql`select id from tasks.tasks where org_id = ${ORG_A}`));
    expect(seen.length).toBe(0);
    const write = await wd!.withDb(ctx(ORG_B, USER_B), (tx) =>
      tx.execute(dsql`insert into tasks.tasks (org_id, title, created_by, actor) values (${ORG_A}, 'x', ${USER_B}, 'user')`)).catch((e: Error) => e.message);
    expect(String(write)).toMatch(/row-level security/);
  });

  test("a write through withDb is attributed to the context's user", async () => {
    const id = await wd!.withDb(ctx(ORG_A, USER_A), async (tx) => {
      const r = await tx.execute(dsql`insert into tasks.tasks (org_id, title, created_by, actor) values (${ORG_A}, 'attributed', ${USER_A}, 'user') returning id`);
      return (r[0] as { id: string }).id;
    });
    const [row] = await admin!`select created_by, actor from tasks.tasks where id = ${id}`;
    expect(row).toEqual({ created_by: USER_A, actor: "user" });
    const forged = await wd!.withDb(ctx(ORG_A, USER_A), (tx) =>
      tx.execute(dsql`insert into tasks.tasks (org_id, title, created_by, actor) values (${ORG_A}, 'x', ${USER_B}, 'user')`)).catch((e: Error) => e.message);
    expect(String(forged)).toMatch(/row-level security/);
  });

  test("the claims are exactly the context, bound — not interpolated", async () => {
    const claims = await wd!.withDb(ctx(ORG_A, USER_A, { actor: "agent:eve" }), (tx) =>
      tx.execute(dsql`select current_setting('request.jwt.claims') as c, current_setting('request.jwt.claim.sub') as s, current_user as u`));
    const row = claims[0] as { c: string; s: string; u: string };
    expect(JSON.parse(row.c)).toEqual({ sub: USER_A, role: "authenticated", org_id: ORG_A, actor: "agent:eve" });
    expect(row.s).toBe(USER_A);
    expect(row.u).toBe("authenticated");
  });

  test("a malformed context is refused before the database is touched", async () => {
    const bad = [
      ctx("not-a-uuid", USER_A),
      ctx(ORG_A, "'; drop table tasks.tasks; --"),
      ctx(ORG_A, USER_A, { actor: "x'); select pg_sleep(10); --" }),
      { ...ctx(ORG_A, USER_A), role: "superuser" as never },
    ];
    for (const c of bad) {
      await expect(wd!.withDb(c, async () => "ran")).rejects.toThrow();
    }
  });

  test("role and claims don't outlive the transaction (safe on a pooled connection)", async () => {
    // withDb uses set local / set_config(…, true). On one connection (max:1), a committed transaction
    // that set them must leave the next transaction back at app_rls with no claims.
    const one = postgres(appUrl, { max: 1, prepare: false, onnotice: () => {} });
    try {
      await one.begin(async (tx) => {
        await tx`set local role authenticated`;
        await tx`select set_config('request.jwt.claim.sub', ${USER_A}, true), set_config('request.jwt.claims', ${JSON.stringify({ sub: USER_A })}, true)`;
      });
      const [after] = await one`select current_user as u, coalesce(current_setting('request.jwt.claim.sub', true), '') as s,
        coalesce(current_setting('request.jwt.claims', true), '') as c`;
      expect(after).toEqual({ u: "app_rls", s: "", c: "" });
    } finally {
      await one.end();
    }
  });
});

// The owner's eight required proofs (P1.3 brief), in one place. Several overlap with the tests above
// and with rls-isolation.test.ts; these run through withDb as app_rls — the path the app will use.
describe.skipIf(!ready)("P1.3 required proofs", () => {
  const titlesIn = (c: ExecutionContext) =>
    wd!.withDb(c, (tx) => tx.execute(dsql`select title from tasks.tasks where org_id in (${ORG_A}, ${ORG_B}) order by title`))
      .then((r) => r.map((x) => (x as { title: string }).title).filter((t) => t.endsWith("-task")));
  const err = (p: Promise<unknown>) => p.then(() => "succeeded", (e: Error) => e.message);

  test("1. a normal request runs under RLS", async () => {
    expect(await titlesIn(ctx(ORG_A, USER_A))).toEqual(["a-task"]);
  });

  test("2. the wrong org is invisible", async () => {
    expect(await titlesIn(ctx(ORG_B, USER_B))).toEqual(["b-task"]);
  });

  test("3. a viewer cannot write", async () => {
    expect(await titlesIn(ctx(ORG_A, VIEWER_A, { role: "viewer" }))).toEqual(["a-task"]);
    const w = await err(wd!.withDb(ctx(ORG_A, VIEWER_A, { role: "viewer" }), (tx) =>
      tx.execute(dsql`insert into tasks.tasks (org_id, title, created_by, actor) values (${ORG_A}, 'v', ${VIEWER_A}, 'user')`)));
    expect(w).toMatch(/row-level security/);
  });

  test("4. anonymous is denied", async () => {
    expect(String(await raw((tx) => tx`select * from tasks.tasks`))).toMatch(/permission denied/);
    expect(String(await raw(async (tx) => { await tx`set local role anon`; return tx`select 1`; }))).toMatch(/permission denied/);
  });

  test("5. a forged org_id is denied (context says A, row says B)", async () => {
    const w = await err(wd!.withDb(ctx(ORG_A, USER_A), (tx) =>
      tx.execute(dsql`insert into tasks.tasks (org_id, title, created_by, actor) values (${ORG_B}, 'forged', ${USER_A}, 'user')`)));
    expect(w).toMatch(/row-level security/);
  });

  test("6. a cross-org update changes nothing", async () => {
    const n = await wd!.withDb(ctx(ORG_B, USER_B), (tx) =>
      tx.execute(dsql`update tasks.tasks set title = 'hijacked' where org_id = ${ORG_A} returning id`).then((r) => r.length));
    expect(n).toBe(0);
    const [still] = await admin!`select count(*)::int as n from tasks.tasks where org_id = ${ORG_A} and title = 'hijacked'`;
    expect(still!.n).toBe(0);
  });

  test("7. an admin operation works only through the explicit escape hatch", async () => {
    const ORG_C = "00000000-0000-4000-8000-0000000000c3";
    // Through the boundary: creating an org is not something any app caller may do.
    const viaApp = await err(wd!.withDb(ctx(ORG_A, USER_A, { role: "owner" }), (tx) =>
      tx.execute(dsql`insert into public.organizations (id, name) values (${ORG_C}, 'c')`)));
    expect(viaApp).toMatch(/row-level security|permission denied/);
    // Through the escape hatch: explicit, reasoned, and visible as admin:<reason>.
    const prev = process.env.ADMIN_DATABASE_URL;
    process.env.ADMIN_DATABASE_URL = url!;
    const a = explicitAdminDb("test:provision-org");
    try {
      const [{ app }] = await a.sql`select current_setting('application_name') as app`;
      expect(app).toBe("admin:test:provision-org");
      await a.sql`insert into public.organizations (id, name) values (${ORG_C}, 'c')`;
      const [{ n }] = await a.sql`select count(*)::int as n from public.organizations where id = ${ORG_C}`;
      expect(n).toBe(1);
      await a.sql`delete from public.organizations where id = ${ORG_C}`;
    } finally {
      await a.end();
      if (prev === undefined) delete process.env.ADMIN_DATABASE_URL; else process.env.ADMIN_DATABASE_URL = prev;
    }
    expect(() => explicitAdminDb("")).toThrow(/reason/);
    const saved = process.env.ADMIN_DATABASE_URL;
    delete process.env.ADMIN_DATABASE_URL;
    expect(() => explicitAdminDb("test:no-credentials")).toThrow(/ADMIN_DATABASE_URL/);
    if (saved !== undefined) process.env.ADMIN_DATABASE_URL = saved;
  });

  test("8. normal code cannot silently obtain a BYPASSRLS connection", async () => {
    // withDb pointed at the privileged test role refuses before running anything.
    const bypass = createWithDb(url!);
    try {
      expect(await err(bypass.withDb(ctx(ORG_A, USER_A), async () => "ran"))).toMatch(/refuses to run as/);
    } finally {
      await bypass.end();
    }
    // The shared withDb has no fallback to DATABASE_URL (the transitional BYPASSRLS URL).
    const saved = process.env.APP_RLS_DATABASE_URL;
    delete process.env.APP_RLS_DATABASE_URL;
    expect(() => sharedWithDb(ctx(ORG_A, USER_A), async () => "ran")).toThrow(/APP_RLS_DATABASE_URL/);
    if (saved !== undefined) process.env.APP_RLS_DATABASE_URL = saved;
  });
});
