import { afterAll, describe, expect, test } from "bun:test";
import postgres from "postgres";

// P1.1 (#333) structure guarantees, checked against a migrated test DB (CI: the Supabase Postgres
// service; locally: TEST_DATABASE_URL via `just test`). Every case runs inside a transaction that is
// rolled back, so the DB is left as found. Queries use .execute()/await, never a bare PendingQuery
// under `expect().rejects` (see registry.test.ts and #292).
const url = process.env.DATABASE_URL;
const sql = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;
afterAll(async () => { await sql?.end(); });

const migrated = sql
  ? (await sql`select 1 from information_schema.columns
               where table_schema = 'chat' and table_name = 'messages' and column_name = 'org_id'`
      .catch(() => [])).length > 0
  : false;

const ORG_A = "00000000-0000-4000-8000-0000000000a1";
const ORG_B = "00000000-0000-4000-8000-0000000000b1";

// Runs `fn` in a transaction with two fixture orgs, then rolls back. Returns fn's value, or the error.
async function inFixture<T>(fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T | Error> {
  let out: T | Error = new Error("not run");
  await sql!.begin(async (tx) => {
    await tx`insert into public.organizations (id, name) values (${ORG_A}, 'fixture a'), (${ORG_B}, 'fixture b')`;
    try { out = await fn(tx); } catch (e) { out = e as Error; }
    throw new Error("__rollback__");
  }).catch((e) => { if ((e as Error).message !== "__rollback__") throw e; });
  return out;
}

describe.skipIf(!migrated)("tenancy schema (0015)", () => {
  test("member_role has viewer", async () => {
    const [{ r }] = await sql!`select enum_range(null::public.member_role)::text as r`;
    expect(r).toBe("{owner,admin,member,viewer}");
  });

  test("memberships are unique per (org, user) and tied to auth.users", async () => {
    const rows = await sql!`select conname from pg_constraint
      where conrelid = 'public.memberships'::regclass and conname in ('memberships_org_id_user_id_pk', 'memberships_user_id_users_id_fk')`;
    expect(rows.map((r) => r.conname).sort()).toEqual(["memberships_org_id_user_id_pk", "memberships_user_id_users_id_fk"]);
  });

  test("projects live in public (moved from tasks)", async () => {
    const [{ pub, old }] = await sql!`select to_regclass('public.projects') is not null as pub, to_regclass('tasks.projects') is not null as old`;
    expect([pub, old]).toEqual([true, false]);
  });

  test("every org table has an org_id index", async () => {
    const rows = await sql!`select schemaname || '.' || tablename as t from pg_indexes where indexname like '%\\_org\\_id\\_idx' escape '\\'`;
    expect(rows.map((r) => r.t).sort()).toEqual([
      "chat.conversations", "chat.messages", "content.content_assets", "content.obs_templates",
      "content.runs", "public.projects", "tasks.task_events", "tasks.tasks",
    ]);
  });

  test("a message can't belong to a conversation of another org", async () => {
    const r = await inFixture(async (tx) => {
      const [c] = await tx`insert into chat.conversations (org_id, actor) values (${ORG_A}, 'test') returning id`;
      await tx`insert into chat.messages (org_id, conversation_id, role, content, actor) values (${ORG_B}, ${c!.id}, 'user', '{}', 'test')`;
    });
    expect(String(r)).toMatch(/messages_conversation_org_fk/);
  });

  test("a task can't reference a project of another org, nor an event a task of another org", async () => {
    const p = await inFixture(async (tx) => {
      const [proj] = await tx`insert into public.projects (org_id, name, actor) values (${ORG_A}, 'p', 'test') returning id`;
      await tx`insert into tasks.tasks (org_id, title, project_id, actor) values (${ORG_B}, 't', ${proj!.id}, 'test')`;
    });
    expect(String(p)).toMatch(/tasks_project_org_fk/);
    const e = await inFixture(async (tx) => {
      const [task] = await tx`insert into tasks.tasks (org_id, title, actor) values (${ORG_A}, 't', 'test') returning id`;
      await tx`insert into tasks.task_events (org_id, task_id, change_type, payload) values (${ORG_B}, ${task!.id}, 'x', '{}')`;
    });
    expect(String(e)).toMatch(/task_events_task_org_fk/);
  });

  test("a message written without org_id inherits its conversation's org", async () => {
    const r = await inFixture(async (tx) => {
      const [c] = await tx`insert into chat.conversations (org_id, actor) values (${ORG_A}, 'test') returning id`;
      const [m] = await tx`insert into chat.messages (conversation_id, role, content, actor) values (${c!.id}, 'user', '{}', 'test') returning org_id`;
      return m!.org_id as string;
    });
    expect(r).toBe(ORG_A);
  });

  test("a write without attribution fails (0018: actor has no default)", async () => {
    const r = await inFixture(async (tx) => {
      await tx`insert into tasks.tasks (org_id, title) values (${ORG_A}, 't')`;
    });
    expect(r).toBeInstanceOf(Error);
    expect((r as Error).message).toMatch(/null value in column "actor"/);
  });

  test("updated_at is maintained by trigger on update", async () => {
    const r = await inFixture(async (tx) => {
      const [t] = await tx`insert into tasks.tasks (org_id, title, updated_at, actor) values (${ORG_A}, 't', now() - interval '1 day', 'test') returning id`;
      const [u] = await tx`update tasks.tasks set title = 't2' where id = ${t!.id} returning updated_at > now() - interval '1 minute' as fresh`;
      return u!.fresh;
    });
    expect(r).toBe(true);
  });
});
