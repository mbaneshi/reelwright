import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixtures, TEST_EVE, TEST_ORG } from "./fixtures";

// P1.3 (#341): write_task is the first application path through the enforced boundary. This drives
// the real tool module — the code eve runs — against a migrated test DB, connected as app_rls, with
// eve's identity from configuration. It proves the row is written under RLS as eve@system, that a
// misconfigured org is refused by the database, and that a missing identity fails closed.
// The shared fixtures (setup.ts) provide the org, the eve principal and app_rls; this file adds only
// an org eve is not a member of.
const ready = !!process.env.APP_RLS_DATABASE_URL;
const ORG = TEST_ORG;
const OTHER_ORG = "00000000-0000-4000-8000-0000000000b4";
const EVE = TEST_EVE;
const saved = { ...process.env };

beforeAll(async () => {
  if (!ready) return;
  await fixtures.sql`insert into public.organizations (id, name) values (${OTHER_ORG}, 'wt b') on conflict do nothing`;
});

afterAll(async () => {
  if (ready) {
    await fixtures.sql`delete from tasks.tasks where org_id = ${OTHER_ORG}`;
    await fixtures.sql`delete from public.organizations where id = ${OTHER_ORG}`;
  }
  for (const k of ["MYTODO_ORG_ID", "MYTODO_EVE_PRINCIPAL_ID"]) {
    if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  }
});

const run = async (title: string) => {
  const { default: tool } = await import("../agent/tools/write_task");
  return (tool as any).execute({ title }, { callId: "test-call-1" });
};

test.skipIf(!ready)("write_task writes through withDb as app_rls, attributed to eve@system", async () => {
  process.env.MYTODO_ORG_ID = ORG;
  process.env.MYTODO_EVE_PRINCIPAL_ID = EVE;
  const out = await run("rls end-to-end");
  const [row] = await fixtures.sql`select org_id, created_by, actor, source from tasks.tasks where id = ${out.id}`;
  expect(row).toEqual({ org_id: ORG, created_by: EVE, actor: "agent:eve", source: "eve" });
});

test.skipIf(!ready)("an org eve isn't a member of is refused by the database, not by the tool", async () => {
  process.env.MYTODO_ORG_ID = OTHER_ORG;
  process.env.MYTODO_EVE_PRINCIPAL_ID = EVE;
  await expect(run("wrong org")).rejects.toThrow(/row-level security/);
  const [{ n }] = await fixtures.sql`select count(*)::int as n from tasks.tasks where org_id = ${OTHER_ORG}`;
  expect(n).toBe(0);
});

// No identity = neither the id variable nor eve's key file (P2 #369: the key file names its principal).
test.skipIf(!ready)("without a configured identity eve can't write at all", async () => {
  delete process.env.MYTODO_EVE_PRINCIPAL_ID;
  const keys = process.env.MYTODO_KEYS_DIR;
  process.env.MYTODO_KEYS_DIR = mkdtempSync(join(tmpdir(), "no-keys-"));
  try {
    await expect(run("no identity")).rejects.toThrow(/eve has no identity/);
  } finally {
    process.env.MYTODO_KEYS_DIR = keys;
  }
});
