import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { createWithDb } from "@reelwright/db";
import { explicitAdminDb } from "@reelwright/db/admin";
import { resolveExecutionContext } from "./context";

// P1.4 (#347) against a real migrated test DB: the session's user → membership (read under RLS as
// app_rls) → ExecutionContext → withDb (app_rls) → RLS. The session verifier is the only stand-in: it
// returns the sub a verified Supabase session would carry.
const url = process.env.DATABASE_URL;
if (url && !process.env.ADMIN_DATABASE_URL) process.env.ADMIN_DATABASE_URL = url;
const fx = url ? explicitAdminDb("test:web-auth-fixtures") : null;
const ready = fx ? (await fx.sql`select 1 from pg_roles where rolname = 'app_rls'`.catch(() => [])).length > 0 : false;

const ORG_A = "00000000-0000-4000-8000-0000000000a6";
const ORG_B = "00000000-0000-4000-8000-0000000000b6";
const OWNER_A = "00000000-0000-4000-8000-00000000a0a6";
const VIEWER_A = "00000000-0000-4000-8000-00000000a0f6";
const MEMBER_B = "00000000-0000-4000-8000-00000000b0b6";
let wd: ReturnType<typeof createWithDb> | null = null;

beforeAll(async () => {
  if (!ready) return;
  const pw = crypto.randomUUID().replaceAll("-", "");
  await fx!.sql.unsafe(`alter role app_rls password '${pw}'`); // test DB only
  const u = new URL(url!); u.username = "app_rls"; u.password = pw;
  wd = createWithDb(u.toString());
  await fx!.sql`insert into auth.users (id) values (${OWNER_A}), (${VIEWER_A}), (${MEMBER_B}) on conflict do nothing`;
  await fx!.sql`insert into public.organizations (id, name) values (${ORG_A}, 'web a'), (${ORG_B}, 'web b') on conflict do nothing`;
  await fx!.sql`insert into public.memberships (org_id, user_id, role) values
    (${ORG_A}, ${OWNER_A}, 'owner'), (${ORG_A}, ${VIEWER_A}, 'viewer'), (${ORG_B}, ${MEMBER_B}, 'member') on conflict do nothing`;
  await fx!.sql`insert into tasks.tasks (org_id, title, created_by, actor) values
    (${ORG_A}, 'web-a-task', ${OWNER_A}, 'user'), (${ORG_B}, 'web-b-task', ${MEMBER_B}, 'user')`;
});

afterAll(async () => {
  if (ready) {
    await fx!.sql`delete from tasks.tasks where org_id in (${ORG_A}, ${ORG_B})`;
    await fx!.sql`delete from public.memberships where org_id in (${ORG_A}, ${ORG_B})`;
    await fx!.sql`delete from public.organizations where id in (${ORG_A}, ${ORG_B})`;
    await fx!.sql`delete from auth.users where id in (${OWNER_A}, ${VIEWER_A}, ${MEMBER_B})`;
  }
  await wd?.end(); await fx?.end();
});

const contextFor = (sub: string, extraClaims: Record<string, unknown> = {}) =>
  resolveExecutionContext({ verifiedClaims: async () => ({ sub, ...extraClaims }), membershipsFor: (u) => wd!.membershipsFor(u), requestId: () => "db-test" });
const visibleTitles = async (sub: string) => {
  const r = await contextFor(sub);
  if (!r.ok) throw new Error(r.reason);
  const rows = await wd!.withDb(r.ctx, (tx) => tx.execute(sql`select title from tasks.tasks where org_id in (${ORG_A}, ${ORG_B}) order by title`));
  return rows.map((x) => (x as { title: string }).title);
};

describe.skipIf(!ready)("session → membership → ExecutionContext → withDb → RLS", () => {
  test("the membership lookup returns only the user's own memberships (RLS, app_rls)", async () => {
    expect(await wd!.membershipsFor(OWNER_A)).toEqual([{ orgId: ORG_A, role: "owner" }]);
    expect(await wd!.membershipsFor(MEMBER_B)).toEqual([{ orgId: ORG_B, role: "member" }]);
    expect(await wd!.membershipsFor("00000000-0000-4000-8000-0000000000ee")).toEqual([]); // not a member anywhere
  });

  test("an authenticated user gets their own userId and their org from the database", async () => {
    const r = await contextFor(OWNER_A);
    expect(r.ok && { userId: r.ctx.userId, orgId: r.ctx.orgId, role: r.ctx.role }).toEqual({ userId: OWNER_A, orgId: ORG_A, role: "owner" });
  });

  test("a forged org or elevated role in the token can't move the user to another org or role", async () => {
    const r = await contextFor(VIEWER_A, { org_id: ORG_B, role: "service_role", app_metadata: { role: "owner", org_id: ORG_B } });
    expect(r.ok && { orgId: r.ctx.orgId, role: r.ctx.role }).toEqual({ orgId: ORG_A, role: "viewer" });
  });

  test("wrong-org rows stay invisible under the resolved identity", async () => {
    expect(await visibleTitles(OWNER_A)).toEqual(["web-a-task"]);
    expect(await visibleTitles(MEMBER_B)).toEqual(["web-b-task"]);
  });

  test("a viewer's writes are refused by RLS whatever the app thinks the role is", async () => {
    const r = await contextFor(VIEWER_A);
    if (!r.ok) throw new Error(r.reason);
    const asOwner = { ...r.ctx, role: "owner" as const }; // the app's role field is informational only
    const w = await wd!.withDb(asOwner, (tx) =>
      tx.execute(sql`insert into tasks.tasks (org_id, title, created_by, actor) values (${ORG_A}, 'v', ${VIEWER_A}, 'user')`)).catch((e: Error) => e.message);
    expect(String(w)).toMatch(/row-level security/);
  });

  test("a user with no membership gets no context", async () => {
    expect(await contextFor("00000000-0000-4000-8000-0000000000ee")).toEqual({ ok: false, reason: "no_membership" });
  });
});
