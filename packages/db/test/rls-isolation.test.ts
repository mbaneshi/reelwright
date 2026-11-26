import { afterAll, describe, expect, test } from "bun:test";
import postgres from "postgres";

// P1.2 (#337) tenant isolation harness. Runs against a migrated test DB (CI: the Supabase Postgres
// service; locally: TEST_DATABASE_URL via `just test`) as a role that can SET ROLE authenticated, the
// same switch withDb() makes in P1.3. Fixtures — orgs A and B, users owner-A, member-B, viewer-A,
// one row per org table in each org — are created inside a transaction that is always rolled back.
// Each caller's checks run in a savepoint, so an expected error doesn't end the transaction.
const url = process.env.DATABASE_URL;
const sql = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;
afterAll(async () => { await sql?.end(); });

const migrated = sql
  ? (await sql`select 1 from pg_namespace where nspname = 'authz'`.catch(() => [])).length > 0
  : false;

const ORG_A = "00000000-0000-4000-8000-0000000000a2";
const ORG_B = "00000000-0000-4000-8000-0000000000b2";
const OWNER_A = "00000000-0000-4000-8000-00000000a0a1";
const MEMBER_B = "00000000-0000-4000-8000-00000000b0b1";
const VIEWER_A = "00000000-0000-4000-8000-00000000a0f1";

type Tx = postgres.TransactionSql;
type Caller = { name: string; sub: string | null };
const OWNER: Caller = { name: "owner-A", sub: OWNER_A };
const OTHER: Caller = { name: "member-B", sub: MEMBER_B };
const VIEWER: Caller = { name: "viewer-A", sub: VIEWER_A };
const NOBODY: Caller = { name: "no-claims", sub: null };

// Every org-owned table: how to insert a minimal row for `org` attributed to `by`.
type Tbl = { name: string; insert: (tx: Tx, org: string, by: string | null) => Promise<unknown> };
// The parent row must be visible to the caller; if RLS hides it, the write can't even be addressed.
const firstId = async (tx: Tx, q: string, org: string) => {
  const row = (await tx.unsafe(q, [org]))[0] as { id: string } | undefined;
  if (!row) throw new Error("parent not present (invisible to this caller)");
  return row.id;
};
const TABLES: Tbl[] = [
  { name: "public.projects", insert: (tx, org, by) => tx`insert into public.projects (org_id, name, created_by, actor) values (${org}, 'p', ${by}, 'test')` },
  { name: "tasks.tasks", insert: (tx, org, by) => tx`insert into tasks.tasks (org_id, title, created_by, actor) values (${org}, 't', ${by}, 'test')` },
  {
    name: "tasks.task_events",
    insert: async (tx, org) => {
      const task = await firstId(tx, "select id from tasks.tasks where org_id = $1 limit 1", org);
      return tx`insert into tasks.task_events (org_id, task_id, change_type, payload) values (${org}, ${task}, 'x', '{}')`;
    },
  },
  { name: "chat.conversations", insert: (tx, org, by) => tx`insert into chat.conversations (org_id, created_by, actor) values (${org}, ${by}, 'test')` },
  {
    name: "chat.messages",
    insert: async (tx, org, by) => {
      const conv = await firstId(tx, "select id from chat.conversations where org_id = $1 limit 1", org);
      return tx`insert into chat.messages (org_id, conversation_id, role, content, created_by, actor) values (${org}, ${conv}, 'user', '{}', ${by}, 'test')`;
    },
  },
  { name: "content.content_assets", insert: (tx, org, by) => tx`insert into content.content_assets (org_id, asset_type, payload, created_by, actor) values (${org}, 'test', '{}', ${by}, 'test')` },
  { name: "content.obs_templates", insert: (tx, org, by) => tx`insert into content.obs_templates (org_id, name, target_scene, created_by, actor) values (${org}, 'o', 's', ${by}, 'test')` },
  { name: "content.runs", insert: (tx, org, by) => tx`insert into content.runs (org_id, title, recipe, plan, stage, created_by, actor) values (${org}, 'r', 'x', '{}', 's', ${by}, 'test')` },
];

// Become `caller` for the rest of the current (sub)transaction: the same two statements withDb() runs.
// Both settings are set because auth.uid() differs by GoTrue version: a fresh Supabase image (CI) reads
// only request.jwt.claim.sub, while GoTrue-migrated databases (live) also read request.jwt.claims.
// withDb() must do the same (P1.3).
async function become(tx: Tx, caller: Caller) {
  await tx`set local role authenticated`;
  const claims = caller.sub ? JSON.stringify({ sub: caller.sub, role: "authenticated" }) : "";
  await tx`select set_config('request.jwt.claims', ${claims}, true)`;
  await tx`select set_config('request.jwt.claim.sub', ${caller.sub ?? ""}, true)`;
}

// Run `fn` as `caller` in a savepoint; returns its value or the error, and never aborts the outer tx.
async function as<T>(tx: Tx, caller: Caller, fn: (tx: Tx) => Promise<T>): Promise<T | Error> {
  let out: T | Error = new Error("not run");
  await tx.savepoint(async (sp) => {
    await become(sp, caller);
    try { out = await fn(sp); } catch (e) { out = e as Error; }
    throw new Error("__rollback_sp__");
  }).catch((e) => { if ((e as Error).message !== "__rollback_sp__") throw e; });
  return out;
}

// Fixtures as the privileged test role, then `checks`; the whole transaction is rolled back.
async function withFixtures(checks: (tx: Tx) => Promise<void>) {
  await sql!.begin(async (tx) => {
    await tx`insert into auth.users (id) values (${OWNER_A}), (${MEMBER_B}), (${VIEWER_A})`;
    await tx`insert into public.organizations (id, name) values (${ORG_A}, 'iso a'), (${ORG_B}, 'iso b')`;
    await tx`insert into public.memberships (org_id, user_id, role) values
      (${ORG_A}, ${OWNER_A}, 'owner'), (${ORG_B}, ${MEMBER_B}, 'member'), (${ORG_A}, ${VIEWER_A}, 'viewer')`;
    for (const t of TABLES) {
      await t.insert(tx, ORG_A, OWNER_A);
      await t.insert(tx, ORG_B, MEMBER_B);
    }
    await checks(tx);
    throw new Error("__rollback__");
  }).catch((e) => { if ((e as Error).message !== "__rollback__") throw e; });
}

const countIn = (tx: Tx, table: string, org: string) =>
  tx.unsafe(`select count(*)::int as n from ${table} where org_id = $1`, [org]).then((r) => (r[0] as { n: number }).n);

describe.skipIf(!migrated)("RLS tenant isolation (0016)", () => {
  for (const t of TABLES) {
    test(`${t.name}: own org visible, other org invisible, writes confined to own org`, async () => {
      await withFixtures(async (tx) => {
        // Reads.
        expect(await as(tx, OWNER, (s) => countIn(s, t.name, ORG_A))).toBeGreaterThan(0);
        expect(await as(tx, OWNER, (s) => countIn(s, t.name, ORG_B))).toBe(0);
        expect(await as(tx, OTHER, (s) => countIn(s, t.name, ORG_A))).toBe(0);
        expect(await as(tx, VIEWER, (s) => countIn(s, t.name, ORG_A))).toBeGreaterThan(0);
        expect(await as(tx, NOBODY, (s) => countIn(s, t.name, ORG_A))).toBe(0);
        // Writes: a member writes its own org; nobody writes another org; a viewer writes nothing.
        expect(await as(tx, OWNER, (s) => t.insert(s, ORG_A, OWNER_A))).not.toBeInstanceOf(Error);
        expect(String(await as(tx, OTHER, (s) => t.insert(s, ORG_A, MEMBER_B)))).toMatch(/row-level security|violates|not present/);
        expect(String(await as(tx, VIEWER, (s) => t.insert(s, ORG_A, VIEWER_A)))).toMatch(/row-level security|violates|not present/);
        expect(String(await as(tx, NOBODY, (s) => t.insert(s, ORG_A, null)))).toMatch(/row-level security|violates|not present/);
      });
    });
  }

  test("a write must be attributed to the caller (created_by = auth.uid())", async () => {
    await withFixtures(async (tx) => {
      const forged = await as(tx, OWNER, (s) => s`insert into tasks.tasks (org_id, title, created_by, actor) values (${ORG_A}, 'x', ${VIEWER_A}, 'test')`);
      expect(String(forged)).toMatch(/row-level security/);
      const missing = await as(tx, OWNER, (s) => s`insert into tasks.tasks (org_id, title, actor) values (${ORG_A}, 'x', 'test')`);
      expect(String(missing)).toMatch(/row-level security/);
    });
  });

  test("updates and deletes: member updates own org, can't touch another; delete needs admin", async () => {
    await withFixtures(async (tx) => {
      const upd = (s: Tx, org: string) => s`update tasks.tasks set title = 'u' where org_id = ${org} returning id`.then((r) => r.length);
      expect(await as(tx, OWNER, (s) => upd(s, ORG_A))).toBeGreaterThan(0);
      expect(await as(tx, OTHER, (s) => upd(s, ORG_A))).toBe(0); // invisible → nothing to update
      expect(await as(tx, VIEWER, (s) => upd(s, ORG_A))).toBe(0); // read-only
      const del = (s: Tx, org: string) => s`delete from content.content_assets where org_id = ${org} returning id`.then((r) => r.length);
      expect(await as(tx, OTHER, (s) => del(s, ORG_B))).toBe(0); // member, not admin
      expect(await as(tx, OWNER, (s) => del(s, ORG_A))).toBeGreaterThan(0); // owner ≥ admin
      // Moving a row into another org is refused by the UPDATE check.
      const move = await as(tx, OWNER, (s) => s`update tasks.tasks set org_id = ${ORG_B} where org_id = ${ORG_A}`);
      expect(String(move)).toMatch(/row-level security|violates/);
    });
  });

  test("task_events are append-only for everyone", async () => {
    await withFixtures(async (tx) => {
      const n = await as(tx, OWNER, (s) => s`update tasks.task_events set change_type = 'y' where org_id = ${ORG_A}`.then((r) => r.count));
      expect(String(n)).toMatch(/permission denied|^0$/);
      const d = await as(tx, OWNER, (s) => s`delete from tasks.task_events where org_id = ${ORG_A}`.then((r) => r.count));
      expect(String(d)).toMatch(/permission denied|^0$/);
    });
  });

  test("organizations and memberships: members see their own, only owners change rosters", async () => {
    await withFixtures(async (tx) => {
      expect(await as(tx, OTHER, (s) => s`select id from public.organizations`.then((r) => r.map((x) => x.id)))).toEqual([ORG_B]);
      expect(await as(tx, OWNER, (s) => s`select count(*)::int as n from public.memberships where org_id = ${ORG_B}`.then((r) => r[0]!.n))).toBe(0);
      const grant = await as(tx, OTHER, (s) => s`insert into public.memberships (org_id, user_id, role) values (${ORG_A}, ${MEMBER_B}, 'owner')`);
      expect(String(grant)).toMatch(/row-level security/);
      const promote = await as(tx, VIEWER, (s) => s`update public.memberships set role = 'owner' where user_id = ${VIEWER_A} returning 1`.then((r) => r.length));
      expect(promote).toBe(0);
    });
  });

  test("no recursion and no permission errors for legitimate access", async () => {
    await withFixtures(async (tx) => {
      const r = await as(tx, OWNER, async (s) => {
        await s`select count(*) from public.memberships`;
        await s`select count(*) from public.organizations`;
        await s`select count(*) from public.domain_registry`;
        for (const t of TABLES) await s.unsafe(`select count(*) from ${t.name}`);
        return "ok";
      });
      expect(r).toBe("ok");
    });
  });

  test("anon reaches no app table", async () => {
    await withFixtures(async (tx) => {
      for (const table of ["public.organizations", "public.memberships", "public.projects", "tasks.tasks", "chat.messages", "content.runs"]) {
        let r = "not run";
        await tx.savepoint(async (sp) => {
          await sp`set local role anon`;
          r = await sp.unsafe(`select 1 from ${table} limit 1`).then(() => "readable", (e: Error) => e.message);
          throw new Error("__rollback_sp__");
        }).catch((e) => { if ((e as Error).message !== "__rollback_sp__" && r === "not run") r = (e as Error).message; });
        expect(`${table}: ${r}`).toMatch(/permission denied/);
      }
    });
  });
});

// The policy manifest: any added, dropped, renamed or re-scoped policy fails CI until this list is
// updated in the same PR — so a change to who-can-do-what is always a reviewed diff.
const MANIFEST: Record<string, string[]> = {
  "chat.conversations": ["conversations_delete:DELETE", "conversations_insert:INSERT", "conversations_select:SELECT", "conversations_update:UPDATE"],
  "chat.messages": ["messages_delete:DELETE", "messages_insert:INSERT", "messages_select:SELECT", "messages_update:UPDATE"],
  "content.content_assets": ["content_assets_delete:DELETE", "content_assets_insert:INSERT", "content_assets_select:SELECT", "content_assets_update:UPDATE"],
  "content.obs_templates": ["obs_templates_delete:DELETE", "obs_templates_insert:INSERT", "obs_templates_select:SELECT", "obs_templates_update:UPDATE"],
  "content.runs": ["runs_delete:DELETE", "runs_insert:INSERT", "runs_select:SELECT", "runs_update:UPDATE"],
  "public.domain_registry": ["registry_select:SELECT"],
  "public.memberships": ["membership_delete:DELETE", "membership_insert:INSERT", "membership_select:SELECT", "membership_update:UPDATE"],
  "public.organizations": ["org_select:SELECT", "org_update:UPDATE"],
  "public.projects": ["projects_delete:DELETE", "projects_insert:INSERT", "projects_select:SELECT", "projects_update:UPDATE"],
  "tasks.task_events": ["task_events_insert:INSERT", "task_events_select:SELECT"],
  "tasks.tasks": ["tasks_delete:DELETE", "tasks_insert:INSERT", "tasks_select:SELECT", "tasks_update:UPDATE"],
};

describe.skipIf(!migrated)("policy manifest (0016)", () => {
  test("policies match the reviewed manifest, all TO authenticated", async () => {
    const rows = await sql!`select schemaname || '.' || tablename as t, policyname, cmd, roles::text as roles
      from pg_policies where schemaname in ('public', 'tasks', 'chat', 'content') order by 1, 2`;
    const got: Record<string, string[]> = {};
    for (const r of rows) (got[r.t] ??= []).push(`${r.policyname}:${r.cmd}`);
    expect(got).toEqual(MANIFEST);
    expect(rows.filter((r) => r.roles !== "{authenticated}").map((r) => `${r.t}.${r.policyname}=${r.roles}`)).toEqual([]);
  });

  test("every app table has RLS on and appears in the manifest", async () => {
    const rows = await sql!`select n.nspname || '.' || c.relname as t, c.relrowsecurity as rls
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'r' and n.nspname in ('public', 'tasks', 'chat', 'content') order by 1`;
    expect(rows.filter((r) => !r.rls).map((r) => r.t)).toEqual([]);
    expect(rows.map((r) => r.t).sort()).toEqual(Object.keys(MANIFEST).sort());
  });

  // Every app table carries an explicit ACL after 0016. That matters for recovery as well as access: a
  // table whose ACL is NULL picks up Supabase's default privileges in `public` (anon included) when a
  // dump is restored as supabase_admin, silently widening access. Explicit ACLs restore faithfully.
  test("every app table has an explicit ACL and anon holds no privilege on any of them", async () => {
    const rows = await sql!`select n.nspname || '.' || c.relname as t, c.relacl is not null as explicit,
        has_table_privilege('anon', c.oid, 'select, insert, update, delete') as anon_any
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'r' and n.nspname in ('public', 'tasks', 'chat', 'content') order by 1`;
    expect(rows.filter((r) => !r.explicit).map((r) => r.t)).toEqual([]);
    expect(rows.filter((r) => r.anon_any).map((r) => r.t)).toEqual([]);
  });

  test("authz helpers are security definer with an empty search_path, not callable by anon", async () => {
    const rows = await sql!`select p.proname, p.prosecdef, p.proconfig::text as cfg,
        has_function_privilege('anon', p.oid, 'execute') as anon_exec,
        has_function_privilege('authenticated', p.oid, 'execute') as auth_exec
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'authz' order by 1`;
    // P1.2 helpers, plus the P2 G2 verifier (0019, #369): `authenticated` reaches only the entry points
    // (assume, principal and its accessors); the primitives that read keys or verify signatures are
    // internal. The pure helpers (role_rank, b64url, deny, the accessors) need no definer rights.
    const appCallable = ["acting_principal", "actor", "assume", "has_role", "is_member", "member_org_ids", "org", "org_ids_with_role", "principal", "role_rank", "subject"];
    const plain = ["acting_principal", "actor", "b64url", "deny", "org", "role_rank", "subject"];
    expect(rows.map((r) => r.proname)).toEqual(["acting_principal", "actor", "assume", "b64url", "deny", "has_role", "is_member",
      "member_org_ids", "org", "org_ids_with_role", "principal", "role_rank", "subject", "verify_credential", "verify_ed25519", "verify_jws"]);
    for (const r of rows) {
      expect(`${r.proname}: ${r.cfg}`).toBe(`${r.proname}: {"search_path=\\"\\""}`);
      expect(`${r.proname}: anon ${r.anon_exec}`).toBe(`${r.proname}: anon false`);
      expect(`${r.proname}: authenticated ${r.auth_exec}`).toBe(`${r.proname}: authenticated ${appCallable.includes(r.proname)}`);
      expect(`${r.proname}: definer ${r.prosecdef}`).toBe(`${r.proname}: definer ${!plain.includes(r.proname)}`);
    }
  });
});
