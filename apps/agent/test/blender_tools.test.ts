import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { CALL, TEST_ORG, fixtures } from "./fixtures";

// Lives outside agent/tools/ on purpose: every file there becomes a tool.
// Needs the local Supabase stack (DATABASE_URL); skipped without it. Cleans up its own rows.
const RENDERS = mkdtempSync(join(tmpdir(), "mytodo-tool-test-"));
process.env.MYTODO_RENDER_DIR = RENDERS;
const hasDb = Boolean(process.env.DATABASE_URL);
// Tests that render need Blender + `just blender-setup`'s cache, the same check packages/blender's
// own suite uses; machines without them (CI) skip those and still run the DB-only ones (#292).
const { findBlender } = await import("@reelwright/blender");
const CACHE = process.env.MYTODO_BLENDER_CACHE ?? join(homedir(), ".cache/mytodo-blender");
const canRender = Boolean(findBlender()) && existsSync(join(CACHE, "pydeps")) && existsSync(join(CACHE, "fonts"));
// D2: everything this suite writes is a test asset (and it can see test assets, e.g. for "latest").
process.env.MYTODO_ASSET_STATUS = "test";

const createdKeys: string[] = [];
const createdIds: string[] = [];
afterAll(async () => {
  if (hasDb && createdKeys.length) {
    const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
    const { inArray, sql } = await import("drizzle-orm");
    await db.delete(contentAssets).where(inArray(sql`${contentAssets.payload}->>'key'`, createdKeys));
  }
  if (hasDb && createdIds.length) {
    const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
    const { inArray } = await import("drizzle-orm");
    await db.delete(contentAssets).where(inArray(contentAssets.id, createdIds));
  }
  rmSync(RENDERS, { recursive: true, force: true });
});

test.skipIf(!hasDb || !canRender)("same logical request twice → one render, one content_assets row, cache hit", async () => {
  const { default: tool } = await import("../agent/tools/render_title_card");
  const { BLENDER_RENDER: ASSET_TYPE } = await import("../adapters/media-assets");
  const { stats } = await import("@reelwright/blender");
  const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
  const { and, eq, sql } = await import("drizzle-orm");
  const params = { title: `آزمون ابزار ${Date.now()}`, duration_s: 1 };

  const first: any = await (tool as any).execute(params, CALL);
  expect(first.ok).toBe(true);
  createdKeys.push(first.key);
  expect(first.cached).toBe(false);
  expect(first.asset_created).toBe(true);
  // the output contract: everything downstream needs, no filesystem guessing
  const deliverable = first.outputs.find((o: any) => o.role === "deliverable");
  expect(deliverable).toMatchObject({ mime: "video/mp4", width: 1080, height: 1920, fps: 30, frames: 30, alpha: false });
  expect(first.outputs.map((o: any) => o.role).sort()).toEqual(["deliverable", "master", "poster"]);

  const launches = stats.blenderLaunches;
  const second: any = await (tool as any).execute(params, CALL);
  expect(second.ok).toBe(true);
  expect(second.cached).toBe(true);
  expect(second.asset_created).toBe(false);
  expect(second.asset_id).toBe(first.asset_id);
  expect(stats.blenderLaunches).toBe(launches);

  const rows = await db.select({ id: contentAssets.id, payload: contentAssets.payload }).from(contentAssets)
    .where(and(eq(contentAssets.assetType, ASSET_TYPE), sql`${contentAssets.payload}->>'key' = ${first.key}`));
  expect(rows.length).toBe(1);
  expect(rows[0].payload).toMatchObject({ generator: "blender", template: "title_card", templateVersion: 2, key: first.key, status: "test" });
  expect(first.asset_status).toBe("test");
}, 180_000);

test.skipIf(!hasDb)("a failed render comes back as structured data, and records nothing", async () => {
  const { default: tool } = await import("../agent/tools/render_title_card");
  const r: any = await (tool as any).execute({ title: "   " }, CALL);
  expect(r).toMatchObject({ ok: false, stage: "validate_params" });
});

test.skipIf(!hasDb || !canRender)("device mockup: \"latest\" resolves the newest OBS recording, links it as parent, then hits cache", async () => {
  const { execFileSync } = await import("node:child_process");
  const { default: tool } = await import("../agent/tools/render_device_mockup");
  const { stats } = await import("@reelwright/blender");
  const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
  const { eq } = await import("drizzle-orm");
  // A stand-in OBS recording: a file inside the render root (an allowed input root) and the
  // content_assets row the OBS watcher would have written for it.
  const rec = join(RENDERS, `obs-${Date.now()}.mp4`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1280x720:r=30:d=3", "-c:v", "libx264", "-pix_fmt", "yuv420p", rec]);
  const [obs] = await db.insert(contentAssets).values({
    orgId: TEST_ORG, actor: "test", assetType: "obs_recording", payload: { status: "test", path: rec, sceneName: "test" },
  }).returning();
  createdIds.push(obs.id);

  const first: any = await (tool as any).execute({ recording: "latest", trim_end_s: 1, aspect: "1:1", camera: "static" }, CALL);
  expect(first.ok).toBe(true);
  createdKeys.push(first.key);
  expect(first.parents).toEqual([obs.id]);
  expect(first.outputs.find((o: any) => o.role === "deliverable")).toMatchObject({ mime: "video/mp4", width: 1080, height: 1080, frames: 30 });
  const [row] = await db.select().from(contentAssets).where(eq(contentAssets.id, first.asset_id));
  expect(row.payload).toMatchObject({ template: "device_mockup", parents: [obs.id] });
  expect((row.payload as any).inputs.recording.trim_s).toEqual([0, 1]);

  // Same logical request by path instead of "latest": same identity, linked to the same parent.
  const launches = stats.blenderLaunches;
  const again: any = await (tool as any).execute({ recording: rec, trim_end_s: 1, aspect: "1:1", camera: "static" }, CALL);
  expect(again).toMatchObject({ ok: true, cached: true, asset_created: false, asset_id: first.asset_id, parents: [obs.id] });
  expect(stats.blenderLaunches).toBe(launches);
}, 180_000);

test.skipIf(!hasDb)("device mockup: an unknown asset id is a structured failure", async () => {
  const { default: tool } = await import("../agent/tools/render_device_mockup");
  const r: any = await (tool as any).execute({ recording: "00000000-0000-0000-0000-00000000dead" }, CALL);
  expect(r).toMatchObject({ ok: false, stage: "validate_params" });
});

test.skipIf(!hasDb || !canRender)("device mockup: a parent learned on a later request is merged into the existing row (review #2)", async () => {
  const { execFileSync } = await import("node:child_process");
  const { default: tool } = await import("../agent/tools/render_device_mockup");
  const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
  const { eq } = await import("drizzle-orm");
  const rec = join(RENDERS, `unlinked-${Date.now()}.mp4`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=2", "-c:v", "libx264", "-pix_fmt", "yuv420p", rec]);
  const params = { trim_end_s: 1, aspect: "1:1", camera: "static" };

  // 1. by a path no row knows → no parent
  const first: any = await (tool as any).execute({ recording: rec, ...params }, CALL);
  expect(first.ok).toBe(true);
  createdKeys.push(first.key);
  expect(first.parents).toEqual([]);

  // 2. the file becomes a known asset; the same render requested by its id → cache hit, parent merged
  const [asset] = await db.insert(contentAssets).values({
    orgId: TEST_ORG, actor: "test", assetType: "obs_recording", payload: { status: "test", path: rec },
  }).returning();
  createdIds.push(asset.id);
  const second: any = await (tool as any).execute({ recording: asset.id, ...params }, CALL);
  expect(second).toMatchObject({ ok: true, cached: true, asset_id: first.asset_id, parents: [asset.id] });
  const [row] = await db.select().from(contentAssets).where(eq(contentAssets.id, first.asset_id));
  expect((row.payload as any).parents).toEqual([asset.id]); // the row agrees with what the tool returned
}, 180_000);

test.skipIf(!hasDb || !canRender)("status (D2): a real request for a render only a test made promotes it to ok; test runs never demote", async () => {
  const { default: tool } = await import("../agent/tools/render_title_card");
  const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
  const { eq } = await import("drizzle-orm");
  const params = { title: `وضعیت ${Date.now()}`, duration_s: 1 };
  const first: any = await (tool as any).execute(params, CALL); // test mode → status test
  expect(first).toMatchObject({ ok: true, asset_status: "test" });
  createdKeys.push(first.key);

  process.env.MYTODO_ASSET_STATUS = "";
  try {
    const real: any = await (tool as any).execute(params, CALL); // production → same row, promoted
    expect(real).toMatchObject({ ok: true, cached: true, asset_id: first.asset_id, asset_status: "ok" });
  } finally {
    process.env.MYTODO_ASSET_STATUS = "test";
  }
  const again: any = await (tool as any).execute(params, CALL); // test again → stays ok
  expect(again.asset_status).toBe("ok");
  const [row] = await db.select().from(contentAssets).where(eq(contentAssets.id, first.asset_id));
  expect((row.payload as any).status).toBe("ok");
}, 180_000);

test.skipIf(!hasDb)("status (D2): production can't see test rows; test runs can", async () => {
  const { resolveMedia: resolve } = await import("../adapters/media-assets");
  const { eveContext } = await import("../adapters/context");
  const resolveMedia = (ref: string) => resolve(eveContext("test:d2"), ref);
  const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
  const rec = join(RENDERS, `hidden-${Date.now()}.mp4`);
  const [row] = await db.insert(contentAssets).values({
    orgId: TEST_ORG, actor: "test", assetType: "obs_recording", payload: { status: "test", path: rec },
  }).returning();
  createdIds.push(row.id);
  const asTest = await resolveMedia("latest");
  expect("error" in asTest ? null : asTest.assetId).toBe(row.id);
  process.env.MYTODO_ASSET_STATUS = "";
  try {
    const asProd = await resolveMedia("latest");
    expect("error" in asProd ? null : asProd.assetId).not.toBe(row.id);
    const byPath = await resolveMedia(rec);
    expect("error" in byPath ? null : byPath.assetId).toBeNull();
  } finally {
    process.env.MYTODO_ASSET_STATUS = "test";
  }
});
