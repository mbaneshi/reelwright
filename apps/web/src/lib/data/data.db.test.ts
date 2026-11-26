import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { endWithDb, type ExecutionContext } from "@reelwright/db";
import { explicitAdminDb } from "@reelwright/db/admin";
import { RlsStore, getRecipe, startRun } from "@reelwright/preproduction";
import { listDomains, getDomainEntry } from "./registry";
import { createTask, listOpenTasks, setTaskStatus, tasksSummary } from "./tasks";
import { addMessage, conversationMessages, createConversation, getConversation, recentConversations, touchConversation } from "./chat";
import { listRecordings, loadArtifact } from "./content";
import { createTemplate, deleteTemplate, getTemplate, listTemplates, updateTemplate } from "./templates";
import { fetchRows, loadCatalog } from "../data-browser-db";

// P1.5 (#357) per-path proofs, against a migrated test DB as app_rls — the exact functions the web
// pages, actions and routes call. Org A (owner, viewer) and org B (member). Fixtures go through the
// admin escape hatch; everything under test goes through withDb/withSql with a context, as in the app.
const url = process.env.DATABASE_URL;
if (url && !process.env.ADMIN_DATABASE_URL) process.env.ADMIN_DATABASE_URL = url;
const fx = url ? explicitAdminDb("test:web-data-fixtures") : null;
const ready = fx ? (await fx.sql`select 1 from pg_roles where rolname = 'app_rls'`.catch(() => [])).length > 0 : false;

const ORG_A = "00000000-0000-4000-8000-0000000000a7";
const ORG_B = "00000000-0000-4000-8000-0000000000b7";
const OWNER_A = "00000000-0000-4000-8000-00000000a0a7";
const VIEWER_A = "00000000-0000-4000-8000-00000000a0f7";
const MEMBER_B = "00000000-0000-4000-8000-00000000b0b7";
const ctx = (orgId: string, userId: string, role: ExecutionContext["role"]): ExecutionContext =>
  ({ orgId, userId, role, actor: "user", source: "web", requestId: "p15-test" });
const A = ctx(ORG_A, OWNER_A, "owner");
const VA = ctx(ORG_A, VIEWER_A, "viewer");
const B = ctx(ORG_B, MEMBER_B, "member");
const saved = process.env.APP_RLS_DATABASE_URL;
const ids = { taskA: "", convoA: "", assetA: "", templateA: "", runA: "" };
const refused = (p: Promise<unknown>) => p.then(() => "allowed", (e: Error) => e.message);

beforeAll(async () => {
  if (!ready) return;
  const pw = crypto.randomUUID().replaceAll("-", "");
  await fx!.sql.unsafe(`alter role app_rls password '${pw}'`); // test DB only
  const u = new URL(url!); u.username = "app_rls"; u.password = pw;
  process.env.APP_RLS_DATABASE_URL = u.toString();
  const s = fx!.sql;
  await s`insert into auth.users (id) values (${OWNER_A}), (${VIEWER_A}), (${MEMBER_B}) on conflict do nothing`;
  await s`insert into public.organizations (id, name) values (${ORG_A}, 'p15 a'), (${ORG_B}, 'p15 b') on conflict do nothing`;
  await s`insert into public.memberships (org_id, user_id, role) values
    (${ORG_A}, ${OWNER_A}, 'owner'), (${ORG_A}, ${VIEWER_A}, 'viewer'), (${ORG_B}, ${MEMBER_B}, 'member') on conflict do nothing`;
  // Org A's data, as the legacy app would have shown it to anyone signed in.
  ids.taskA = (await s`insert into tasks.tasks (org_id, title, created_by, actor) values (${ORG_A}, 'A secret task', ${OWNER_A}, 'user') returning id`)[0]!.id;
  ids.convoA = (await s`insert into chat.conversations (org_id, mode, title, created_by, actor) values (${ORG_A}, 'direct', 'A secret chat', ${OWNER_A}, 'user') returning id`)[0]!.id;
  await s`insert into chat.messages (org_id, conversation_id, role, content, created_by, actor) values (${ORG_A}, ${ids.convoA}, 'user', '{"text":"A secret"}', ${OWNER_A}, 'user')`;
  ids.assetA = (await s`insert into content.content_assets (org_id, asset_type, payload, created_by, actor) values (${ORG_A}, 'obs_recording', '{"path":"/x/a.mkv","status":"ok"}', ${OWNER_A}, 'user') returning id`)[0]!.id;
  ids.templateA = (await s`insert into content.obs_templates (org_id, name, target_scene, created_by, actor) values (${ORG_A}, 'A template', 'Scene', ${OWNER_A}, 'user') returning id`)[0]!.id;
  ids.runA = (await s`insert into content.runs (org_id, title, recipe, plan, stage, status, created_by, actor) values (${ORG_A}, 'A run', 'instagram_set', '{"stages":[]}', 'idea', 'done', ${OWNER_A}, 'user') returning id`)[0]!.id;
});

afterAll(async () => {
  if (ready) {
    const s = fx!.sql;
    for (const t of ["tasks.task_events", "tasks.tasks", "chat.messages", "chat.conversations", "content.content_assets", "content.obs_templates", "content.runs", "public.memberships"]) {
      await s.unsafe(`delete from ${t} where org_id in ($1, $2)`, [ORG_A, ORG_B]);
    }
    await s`delete from public.organizations where id in (${ORG_A}, ${ORG_B})`;
    await s`delete from auth.users where id in (${OWNER_A}, ${VIEWER_A}, ${MEMBER_B})`;
  }
  await endWithDb(); await fx?.end();
  if (saved === undefined) delete process.env.APP_RLS_DATABASE_URL; else process.env.APP_RLS_DATABASE_URL = saved;
});

const titles = (rows: { title: string | null }[]) => rows.map((r) => r.title);

describe.skipIf(!ready)("P1.4 vulnerability regression: org B can't read or modify org A through any web path", () => {
  test("tasks (home summary, /tasks list, create, status change, drop)", async () => {
    expect(titles(await listOpenTasks(A))).toContain("A secret task");
    expect(titles(await listOpenTasks(B))).not.toContain("A secret task");
    expect((await tasksSummary(B)).open).toBe(0);
    expect(await setTaskStatus(B, ids.taskA, "done")).toBe(false);
    expect(await setTaskStatus(B, ids.taskA, "dropped")).toBe(false);
    const [{ status }] = await fx!.sql`select status from tasks.tasks where id = ${ids.taskA}`;
    expect(status).toBe("inbox");
  });

  test("chat (history, open conversation, messages, direct + eve bookkeeping)", async () => {
    expect(titles(await recentConversations(B))).not.toContain("A secret chat");
    expect(await getConversation(B, ids.convoA)).toBeUndefined();
    expect(await conversationMessages(B, ids.convoA)).toEqual([]);
    expect(await refused(addMessage(B, ids.convoA, "user", { text: "intrusion" }))).not.toBe("allowed");
    expect(await touchConversation(B, ids.convoA, { agentSessionId: "hijack" })).toBe(false);
    const [{ agent_session_id }] = await fx!.sql`select agent_session_id from chat.conversations where id = ${ids.convoA}`;
    expect(agent_session_id).toBeNull();
  });

  test("content (recordings list, detail, thumbnail/file loader) — cross-org == nonexistent", async () => {
    expect((await listRecordings(A)).map((r) => r.id)).toContain(ids.assetA);
    expect((await listRecordings(B)).map((r) => r.id)).not.toContain(ids.assetA);
    expect(await loadArtifact(B, ids.assetA)).toBeUndefined();
    expect(await loadArtifact(B, "00000000-0000-4000-8000-0000000000ff")).toBeUndefined(); // same answer
    expect((await loadArtifact(A, ids.assetA))?.id).toBe(ids.assetA);
  });

  test("OBS templates (list, get, update, delete)", async () => {
    expect((await listTemplates(B)).map((t) => t.name)).not.toContain("A template");
    expect(await getTemplate(B, ids.templateA)).toBeUndefined();
    expect(await updateTemplate(B, ids.templateA, { name: "hijacked", targetScene: "S", sourceOverrides: [], autoStartRecording: false })).toBe(false);
    expect(await deleteTemplate(B, ids.templateA)).toBe(false);
    expect((await getTemplate(A, ids.templateA))?.name).toBe("A template");
  });

  test("pre-production runs (list, detail, queue/advance, documents) via RlsStore", async () => {
    const sb = new RlsStore(B);
    expect((await sb.listRuns()).map((r) => r.id)).not.toContain(ids.runA);
    expect(await sb.getRun(ids.runA)).toBeUndefined();
    expect(await sb.tryQueue(ids.runA)).toBe(false);
    expect(await sb.tryLock(ids.runA)).toBe(false);
    expect(await sb.currentDoc(ids.runA, "idea")).toBeUndefined();
    const [{ status }] = await fx!.sql`select status from content.runs where id = ${ids.runA}`;
    expect(status).toBe("done");
    expect((await new RlsStore(A).getRun(ids.runA))?.title).toBe("A run");
  });

  test("data browser (catalog + rows) shows only the caller's org", async () => {
    const catalog = await loadCatalog(B, ["public", "tasks"]);
    const cols = catalog.get("tasks")!.get("tasks")!;
    const res = await fetchRows(B, "tasks", "tasks", cols, { page: 1 } as never);
    expect(res.rows.map((r) => r.title)).not.toContain("A secret task");
    const resA = await fetchRows(A, "tasks", "tasks", cols, { page: 1 } as never);
    expect(resA.rows.map((r) => r.title)).toContain("A secret task");
    expect(catalog.has("auth")).toBe(false);
  });
});

describe.skipIf(!ready)("viewers can't write through any web path (the legacy app assumed privilege)", () => {
  test("tasks", async () => {
    expect(await refused(createTask(VA, { title: "viewer task", notes: null }))).toMatch(/row-level security/);
    expect(await setTaskStatus(VA, ids.taskA, "done")).toBe(false);
  });
  test("chat", async () => {
    expect(await refused(createConversation(VA, "direct", "viewer chat"))).toMatch(/row-level security/);
    expect(await refused(addMessage(VA, ids.convoA, "user", { text: "x" }))).toMatch(/row-level security/);
    expect(await touchConversation(VA, ids.convoA, { agentSessionId: "viewer" })).toBe(false); // the route answers 403
  });
  test("templates", async () => {
    expect(await refused(createTemplate(VA, { name: "v", targetScene: "S", sourceOverrides: [], autoStartRecording: false }))).toMatch(/row-level security/);
    expect(await updateTemplate(VA, ids.templateA, { name: "v", targetScene: "S", sourceOverrides: [], autoStartRecording: false })).toBe(false);
    expect(await deleteTemplate(VA, ids.templateA)).toBe(false);
  });
  test("runs", async () => {
    const sv = new RlsStore(VA);
    expect((await sv.getRun(ids.runA))?.title).toBe("A run"); // viewers can read
    expect(await refused(startRun({ recipe: "instagram_set", seed: { idea: { text: "a viewer trying to start a new run" } } }, { store: sv }))).toMatch(/row-level security/);
    expect(await sv.tryQueue(ids.runA)).toBe(false);
  });
  test("…while a viewer still reads everything in their org", async () => {
    expect(titles(await listOpenTasks(VA))).toContain("A secret task");
    expect(await getConversation(VA, ids.convoA)).toBeDefined();
    expect(await loadArtifact(VA, ids.assetA)).toBeDefined();
  });
});

describe.skipIf(!ready)("correct org: members read and write their own org, attributed", () => {
  test("a member's writes land in their org, attributed to them", async () => {
    const t = await createTask(B, { title: "B task", notes: null });
    expect(t.orgId).toBe(ORG_B);
    const [row] = await fx!.sql`select created_by, actor from tasks.tasks where id = ${t.id}`;
    expect(row).toEqual({ created_by: MEMBER_B, actor: "user" });
    const [ev] = await fx!.sql`select org_id, change_type from tasks.task_events where task_id = ${t.id}`;
    expect(ev).toEqual({ org_id: ORG_B, change_type: "created" });
    expect(await setTaskStatus(B, t.id, "done")).toBe(true);
    const c = await createConversation(B, "eve", "B chat");
    await addMessage(B, c.id, "assistant", { text: "hi" }, "agent:eve");
    const [m] = await fx!.sql`select org_id, created_by, actor from chat.messages where conversation_id = ${c.id}`;
    expect(m).toEqual({ org_id: ORG_B, created_by: MEMBER_B, actor: "agent:eve" });
    const run = await startRun({ recipe: "instagram_set", seed: { idea: { text: "a member of org B starts a run" } } }, { store: new RlsStore(B) });
    const [r] = await fx!.sql`select org_id, created_by, initiated_by, actor from content.runs where id = ${run.id}`;
    expect(r).toEqual({ org_id: ORG_B, created_by: MEMBER_B, initiated_by: MEMBER_B, actor: "user" });
  });

  test("a status that isn't a task status is refused before the database", async () => {
    expect(await setTaskStatus(A, ids.taskA, "owned'; drop table tasks.tasks; --")).toBe(false);
  });

  test("the registry is readable by any signed-in user (global catalog)", async () => {
    expect((await listDomains(B)).length).toBeGreaterThan(0);
    expect(await getDomainEntry(B, "no-such-domain")).toBeUndefined();
  });

  test("a forged context (org A, user B) is refused by the database, not trusted", async () => {
    const forged = ctx(ORG_A, MEMBER_B, "owner");
    expect(titles(await listOpenTasks(forged))).not.toContain("A secret task");
    expect(await refused(createTask(forged, { title: "forged", notes: null }))).toMatch(/row-level security/);
  });
});

// Unused import guard for the recipe helper (keeps the import used if the recipe API changes).
void getRecipe;
