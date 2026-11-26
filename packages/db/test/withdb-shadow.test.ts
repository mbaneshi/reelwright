import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { sql as dsql } from "drizzle-orm";
import postgres from "postgres";
import type { ExecutionContext } from "../context";
import { resetCredentialCache } from "../identity/credentials";
import { asService, asVerifiedHuman, mintGrant, shadowStats } from "../identity";
import { provisionTestKeys } from "../testing";
import { createWithDb } from "../with-db";

// P2 G3 (#369): shadow mode, end to end through withDb/withSql as app_rls (spec §8). Every context
// builder's credential is presented to authz.assume and compared with the P1 claims — which still
// decide — and no outcome, however bad, changes what the transaction does. Fixture rows are committed
// and removed in afterAll; keys are generated per run.
const url = process.env.DATABASE_URL;
const admin = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;
const ready = admin
  ? (await admin`select 1 from pg_proc where proname = 'assume' and pronamespace = 'authz'::regnamespace`.catch(() => [])).length > 0
  : false;

const ORG = "00000000-0000-4000-8000-0000000000d4";
const HUMAN = "00000000-0000-4000-8000-00000000d4a1";
const EVE = "00000000-0000-4000-8000-00000000d4e1";
const WORKER = "00000000-0000-4000-8000-00000000d4c1";
const base = (userId: string, actor: string): ExecutionContext =>
  ({ orgId: ORG, userId, actor, role: "member", source: "script", requestId: "withdb-shadow-test" });

let wd: ReturnType<typeof createWithDb> | null = null;
let keys: Awaited<ReturnType<typeof provisionTestKeys>> | null = null;

beforeAll(async () => {
  if (!ready) return;
  const pw = crypto.randomUUID().replaceAll("-", "");
  await admin!.unsafe(`alter role app_rls password '${pw}'`); // test DB only; scripts/test refuses live
  const u = new URL(url!); u.username = "app_rls"; u.password = pw;
  wd = createWithDb(u.toString());
  await admin!`insert into auth.users (id) values (${HUMAN}), (${EVE}), (${WORKER}) on conflict do nothing`;
  await admin!`insert into public.organizations (id, name) values (${ORG}, 'shadow') on conflict do nothing`;
  await admin!`insert into public.memberships (org_id, user_id, role) values (${ORG}, ${HUMAN}, 'owner'), (${ORG}, ${EVE}, 'member'), (${ORG}, ${WORKER}, 'member') on conflict do nothing`;
  keys = await provisionTestKeys(admin!, [
    { slug: "mytodo:web", principalId: null }, { slug: "agent:eve", principalId: EVE }, { slug: "worker:preproduction", principalId: WORKER },
  ]);
  resetCredentialCache();
});

afterAll(async () => {
  if (ready) {
    await keys?.cleanup();
    await admin!`delete from public.memberships where org_id = ${ORG}`;
    await admin!`delete from public.organizations where id = ${ORG}`;
    await admin!`delete from auth.users where id in (${HUMAN}, ${EVE}, ${WORKER})`;
  }
  await wd?.end(); await admin?.end();
});

// The change in shadow counts caused by `fn`, plus fn's result (which must be unaffected).
async function delta<T>(fn: () => Promise<T>) {
  const before = shadowStats();
  const result = await fn();
  const after = shadowStats();
  const d = Object.fromEntries(Object.entries(after).map(([k, v]) => [k, v - before[k as keyof typeof before]]).filter(([, v]) => v !== 0));
  return { d, result };
}
const one = (tx: any) => tx.execute(dsql`select 1 as one`).then((r: any[]) => r[0].one);

describe.skipIf(!ready)("withDb shadow mode (P2 G3)", () => {
  test("eve (service credential) verifies and matches the P1 claims", async () => {
    const r = await delta(() => wd!.withDb(asService(base(EVE, "agent:eve"), "agent:eve"), one));
    expect(r).toEqual({ d: { ok: 1 }, result: 1 });
  });

  test("web (the verified human) verifies and matches", async () => {
    const r = await delta(() => wd!.withDb(asVerifiedHuman(base(HUMAN, "user")), one));
    expect(r).toEqual({ d: { ok: 1 }, result: 1 });
  });

  test("worker acting for the human under web's grant (canonical example) verifies and matches", async () => {
    const grant = await mintGrant(asVerifiedHuman(base(HUMAN, "user")), "preproduction");
    const r = await delta(() => wd!.withDb(asService(base(WORKER, "worker:preproduction"), "worker:preproduction", grant), one));
    expect(r).toEqual({ d: { ok: 1 }, result: 1 });
  });

  test("withSql (read-only) takes the same path", async () => {
    const r = await delta(() => wd!.withSql(asService(base(EVE, "agent:eve"), "agent:eve"), (tx) => tx`select 1 as one`.then((x) => x[0]!.one), { readOnly: true }));
    expect(r).toEqual({ d: { ok: 1 }, result: 1 });
  });

  test("a mismatch (claims say one principal, credential proves another) is logged; P1 still decides", async () => {
    const r = await delta(() => wd!.withDb(asService(base(HUMAN, "user"), "agent:eve"), one));
    expect(r).toEqual({ d: { mismatch: 1 }, result: 1 });
  });

  test("a rejected credential (revoked key) is logged; the transaction is unaffected", async () => {
    resetCredentialCache();
    await admin!`update authz.principal_keys set status = 'revoked' where principal_slug = 'agent:eve' and kid like 'test-%'`;
    try {
      const r = await delta(() => wd!.withDb(asService(base(EVE, "agent:eve"), "agent:eve"), one));
      expect(r).toEqual({ d: { reject: 1 }, result: 1 });
    } finally {
      await admin!`update authz.principal_keys set status = 'active' where principal_slug = 'agent:eve' and kid like 'test-%'`;
    }
  });

  test("a context without a credential (hand-built) is counted, not refused — until G4", async () => {
    const r = await delta(() => wd!.withDb(base(EVE, "agent:eve"), one));
    expect(r).toEqual({ d: { "no-credential": 1 }, result: 1 });
  });

  test("a missing key file is counted, not refused", async () => {
    const r = await delta(() => wd!.withDb(asService(base(EVE, "watcher:dl"), "watcher:dl"), one));
    expect(r).toEqual({ d: { "no-key": 1 }, result: 1 });
  });
});
