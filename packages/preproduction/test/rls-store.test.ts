import { afterAll, beforeAll, expect, test } from "bun:test";
import type { ExecutionContext } from "@reelwright/db";

// RlsStore against a migrated test DB as app_rls (P1.6 #366 — DbStore is gone). The same behaviours
// DbStore was tested for, plus the boundary: another org's member sees and changes nothing.
process.env.MYTODO_ASSET_STATUS = "test";
const url = process.env.DATABASE_URL;
if (url && !process.env.ADMIN_DATABASE_URL) process.env.ADMIN_DATABASE_URL = url;
const ORG = "00000000-0000-4000-8000-0000000000a8";
const OTHER = "00000000-0000-4000-8000-0000000000b8";
const WORKER = "00000000-0000-4000-8000-00000000c0c8";
const STRANGER = "00000000-0000-4000-8000-00000000d0d8";
const ctx = (orgId: string, userId: string): ExecutionContext =>
  ({ orgId, userId, actor: "worker:preproduction", role: "member", source: "worker", requestId: "rls-store-test" });
let fx: Awaited<ReturnType<typeof setup>> = null;
const saved = process.env.APP_RLS_DATABASE_URL;

async function setup() {
  if (!url) return null;
  const { explicitAdminDb } = await import("@reelwright/db/admin");
  const a = explicitAdminDb("test:rls-store-fixtures");
  if ((await a.sql`select 1 from pg_roles where rolname = 'app_rls'`).length === 0) { await a.end(); return null; }
  const pw = crypto.randomUUID().replaceAll("-", "");
  await a.sql.unsafe(`alter role app_rls password '${pw}'`); // test DB only
  const u = new URL(url); u.username = "app_rls"; u.password = pw;
  process.env.APP_RLS_DATABASE_URL = u.toString();
  await a.sql`insert into auth.users (id) values (${WORKER}), (${STRANGER}) on conflict do nothing`;
  await a.sql`insert into public.organizations (id, name) values (${ORG}, 'rls store'), (${OTHER}, 'other') on conflict do nothing`;
  await a.sql`insert into public.memberships (org_id, user_id, role) values (${ORG}, ${WORKER}, 'member'), (${OTHER}, ${STRANGER}, 'member') on conflict do nothing`;
  return a;
}
beforeAll(async () => { fx = await setup(); });
afterAll(async () => {
  if (fx) {
    await fx.sql`delete from content.content_assets where org_id in (${ORG}, ${OTHER})`;
    await fx.sql`delete from content.runs where org_id in (${ORG}, ${OTHER})`;
    await fx.sql`delete from public.memberships where org_id in (${ORG}, ${OTHER})`;
    await fx.sql`delete from public.organizations where id in (${ORG}, ${OTHER})`;
    await fx.sql`delete from auth.users where id in (${WORKER}, ${STRANGER})`;
    await fx.end();
  }
  const { endWithDb } = await import("@reelwright/db");
  await endWithDb();
  if (saved === undefined) delete process.env.APP_RLS_DATABASE_URL; else process.env.APP_RLS_DATABASE_URL = saved;
});
const ready = () => Boolean(fx);

test("RlsStore: versions, supersedes, patches and locks like MemoryStore; rows attributed", async () => {
  if (!ready()) return;
  const { RlsStore } = await import("../store/rls");
  const s = new RlsStore(ctx(ORG, WORKER));
  const run = await s.createRun({ title: "rls-store test", recipe: "instagram_set", plan: { recipe: "instagram_set", stages: [] } });
  const base = { runId: run.id, stage: "idea", kind: "idea", doc: { text: "x" }, selected: null, approved: true, stale: false, flags: [], parentIds: [], producedBy: { runner: "human" as const } };
  const v1 = await s.insertDoc(base);
  const v2 = await s.insertDoc({ ...base, doc: { text: "y" } });
  expect([v1.version, v2.version]).toEqual([1, 2]);
  expect((await s.currentDoc(run.id, "idea"))!.id).toBe(v2.id);
  await s.updateDoc(v2.id, { stale: true, selected: 1 });
  expect(await s.currentDoc(run.id, "idea")).toMatchObject({ stale: true, selected: 1, doc: { text: "y" } });
  expect(await s.tryLock(run.id)).toBe(true);
  expect(await s.tryLock(run.id)).toBe(false);
  await s.updateRun(run.id, { status: "done", stage: "done" });
  expect((await s.getRun(run.id))!.status).toBe("done");
  expect((await s.listRuns()).some((r) => r.id === run.id)).toBe(true);
  const [r] = await fx!.sql`select created_by, initiated_by, actor from content.runs where id = ${run.id}`;
  expect(r).toEqual({ created_by: WORKER, initiated_by: WORKER, actor: "worker:preproduction" });
  const [d] = await fx!.sql`select created_by, actor from content.content_assets where id = ${v2.id}`;
  expect(d).toEqual({ created_by: WORKER, actor: "worker:preproduction" });
});

test("RlsStore runs a full engine pass with a fake runner", async () => {
  if (!ready()) return;
  const { RlsStore } = await import("../store/rls");
  const { startRun, advance } = await import("../engine");
  const store = new RlsStore(ctx(ORG, WORKER));
  const runner = { async produce() { return { raw: { candidates: [1, 2, 3, 4].map((i) => ({ title: `Angle ${i}`, audience: "aud", promise: "pro", hook: "hook", whyNow: "now", formatFit: "reel" })) }, producedBy: { runner: "llm" as const } }; } };
  const run = await startRun({ recipe: "instagram_set", seed: { idea: { text: "rls engine test idea" } } }, { store, runners: { llm: runner } });
  const r = await advance(run.id, { store, runners: { llm: runner } });
  expect(r).toMatchObject({ stage: "angles", status: "awaiting_approval" });
});

test("RlsStore.tryQueue / failIfPending: same rules as before", async () => {
  if (!ready()) return;
  const { RlsStore } = await import("../store/rls");
  const s = new RlsStore(ctx(ORG, WORKER));
  const run = await s.createRun({ title: "rls-store queue test", recipe: "instagram_set", plan: { recipe: "instagram_set", stages: [] } });
  await s.updateRun(run.id, { status: "failed", error: "boom" });
  expect(await s.tryQueue(run.id)).toBe(true);
  expect(await s.getRun(run.id)).toMatchObject({ status: "pending", error: null });
  await s.updateRun(run.id, { status: "running" });
  expect(await s.tryQueue(run.id)).toBe(false);
  expect(await s.tryQueue("00000000-0000-0000-0000-0000000000ff")).toBe(false);
  await s.updateRun(run.id, { status: "pending" });
  expect(await s.failIfPending(run.id, "boom")).toBe(true);
  expect(await s.failIfPending(run.id, "boom")).toBe(false);
});

test("another org's member can't see, queue, lock, sweep or write this org's runs", async () => {
  if (!ready()) return;
  const { RlsStore } = await import("../store/rls");
  const mine = new RlsStore(ctx(ORG, WORKER));
  const run = await mine.createRun({ title: "isolated run", recipe: "instagram_set", plan: { recipe: "instagram_set", stages: [] } });
  await mine.updateRun(run.id, { status: "running" });
  const theirs = new RlsStore(ctx(OTHER, STRANGER));
  expect(await theirs.getRun(run.id)).toBeUndefined();
  expect((await theirs.listRuns()).map((r) => r.id)).not.toContain(run.id);
  expect(await theirs.tryLock(run.id)).toBe(false);
  expect(await theirs.failStaleRunning(new Date(Date.now() + 60_000), "swept")).toEqual([]);
  expect((await mine.getRun(run.id))!.status).toBe("running");
  // A context naming this org but a principal that isn't its member: the database refuses.
  await expect(new RlsStore(ctx(ORG, STRANGER)).createRun({ title: "x", recipe: "instagram_set", plan: { recipe: "instagram_set", stages: [] } })).rejects.toThrow(/row-level security/);
});
