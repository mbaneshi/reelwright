import { afterAll, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CALL, fixtures } from "./fixtures";

// finish_edit (#362). Lives outside agent/tools/ on purpose: every file there becomes a tool.
// Needs the local Supabase stack (DATABASE_URL); the render test also needs the FilmCraft CLI
// (packages/filmcraft findFilmcraft). Skipped without them. Cleans up its own rows.
const ROOT = mkdtempSync(join(tmpdir(), "mytodo-filmcraft-tool-test-"));
const MEDIA = join(ROOT, "media");
mkdirSync(MEDIA);
process.env.MYTODO_FILMCRAFT_DIR = join(ROOT, "renders");
process.env.MYTODO_FILMCRAFT_INPUT_ROOTS = MEDIA;
process.env.MYTODO_ASSET_STATUS = "test"; // D2
const hasDb = Boolean(process.env.DATABASE_URL);
const { findFilmcraft } = await import("@reelwright/filmcraft");
const canRender = Boolean(findFilmcraft());

const CLIP = join(MEDIA, "c.mp4");
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1280x720:r=30:d=2", "-c:v", "libx264", "-pix_fmt", "yuv420p", CLIP]);

const createdKeys: string[] = [];
afterAll(async () => {
  if (hasDb && createdKeys.length) {
    const { contentAssets } = await import("@reelwright/db");
    const { db } = fixtures;
    const { inArray, sql } = await import("drizzle-orm");
    await db.delete(contentAssets).where(inArray(sql`${contentAssets.payload}->>'key'`, createdKeys));
  }
  rmSync(ROOT, { recursive: true, force: true });
});

test.skipIf(!hasDb || !canRender)("finish_edit: one row per identity, a repeat is a cache hit on the same row", async () => {
  const { default: tool } = await import("../agent/tools/finish_edit");
  const { FINISHED_EDIT } = await import("../adapters/media-assets");
  const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
  const { and, eq, sql } = await import("drizzle-orm");
  const params = { clips: [{ media: CLIP, in_s: 0, out_s: 2 }], steps: [{ op: "grade" as const, clip: 0, exposure: 0.5 }] };

  const first: any = await (tool as any).execute(params, CALL);
  if (!first.ok) throw new Error(`${first.stage}: ${first.error}`);
  createdKeys.push(first.key);
  expect(first.asset_created).toBe(true);
  expect(first.outputs[0]).toMatchObject({ role: "deliverable", mime: "video/mp4", width: 1280, height: 720, frames: 60 });

  const second: any = await (tool as any).execute(params, CALL);
  expect(second).toMatchObject({ ok: true, cached: true, asset_created: false, asset_id: first.asset_id });
  const rows = await db.select({ payload: contentAssets.payload }).from(contentAssets)
    .where(and(eq(contentAssets.assetType, FINISHED_EDIT), sql`${contentAssets.payload}->>'key' = ${first.key}`));
  expect(rows.length).toBe(1);
  expect(rows[0].payload).toMatchObject({ generator: "filmcraft-cli", template: "filmcraft_finish", status: "test" });
}, 180_000);

test.skipIf(!hasDb)("finish_edit: a refused request comes back as structured data and records nothing", async () => {
  const { default: tool } = await import("../agent/tools/finish_edit");
  const r: any = await (tool as any).execute({ clips: [{ media: CLIP, in_s: 0, out_s: 1 }], steps: [{ op: "trim", clip: 3, edge: "in", frames: 1 }] }, CALL);
  expect(r).toMatchObject({ ok: false, stage: "validate_params", retryable: false });
  expect(r.asset_id).toBeUndefined();
});

test.skipIf(!hasDb)("finish_edit: an unknown media reference is refused before FilmCraft runs", async () => {
  const { default: tool } = await import("../agent/tools/finish_edit");
  const r: any = await (tool as any).execute({ clips: [{ media: "00000000-0000-0000-0000-00000000dead", in_s: 0, out_s: 1 }] }, CALL);
  expect(r).toMatchObject({ ok: false, stage: "validate_params" });
  expect(r.error).toContain("clips.0");
});
