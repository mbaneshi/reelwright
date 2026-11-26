import { afterAll, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CALL, fixtures } from "./fixtures";

// polish_image (#364). Lives outside agent/tools/ on purpose: every file there becomes a tool.
// Needs the local Supabase stack (DATABASE_URL); the render test also needs the PhotoCraft CLI
// (packages/photocraft findPhotocraft). Skipped without them. Cleans up its own rows.
const ROOT = mkdtempSync(join(tmpdir(), "mytodo-photocraft-tool-test-"));
const MEDIA = join(ROOT, "media");
mkdirSync(MEDIA);
process.env.MYTODO_PHOTOCRAFT_DIR = join(ROOT, "renders");
process.env.MYTODO_PHOTOCRAFT_INPUT_ROOTS = MEDIA;
process.env.MYTODO_ASSET_STATUS = "test"; // D2
const hasDb = Boolean(process.env.DATABASE_URL);
const { findPhotocraft } = await import("@reelwright/photocraft");
const canRender = Boolean(findPhotocraft());

const STILL = join(MEDIA, "still.png");
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1536x1024", "-frames:v", "1", STILL]);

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

test.skipIf(!hasDb || !canRender)("polish_image: one row per identity, a repeat is a cache hit on the same row", async () => {
  const { default: tool } = await import("../agent/tools/polish_image");
  const { POLISHED_IMAGE } = await import("../adapters/media-assets");
  const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
  const { and, eq, sql } = await import("drizzle-orm");
  const params = { image: STILL, preset: "square" as const };

  const first: any = await (tool as any).execute(params, CALL);
  if (!first.ok) throw new Error(`${first.stage}: ${first.error}`);
  createdKeys.push(first.key);
  expect(first.asset_created).toBe(true);
  expect(first.outputs[0]).toMatchObject({ role: "deliverable", mime: "image/png", width: 1080, height: 1080 });

  const second: any = await (tool as any).execute(params, CALL);
  expect(second).toMatchObject({ ok: true, cached: true, asset_created: false, asset_id: first.asset_id });
  const rows = await db.select({ payload: contentAssets.payload }).from(contentAssets)
    .where(and(eq(contentAssets.assetType, POLISHED_IMAGE), sql`${contentAssets.payload}->>'key' = ${first.key}`));
  expect(rows.length).toBe(1);
  expect(rows[0].payload).toMatchObject({ generator: "photocraft-cli", template: "photocraft_polish", status: "test" });
}, 120_000);

test.skipIf(!hasDb)("polish_image: a preset that isn't checked in is refused and records nothing", async () => {
  const { default: tool } = await import("../agent/tools/polish_image");
  const r: any = await (tool as any).execute({ image: STILL, preset: "billboard" }, CALL);
  expect(r).toMatchObject({ ok: false, stage: "validate_params", retryable: false });
  expect(r.asset_id).toBeUndefined();
});

test.skipIf(!hasDb)("polish_image: an unknown asset id is refused before PhotoCraft runs", async () => {
  const { default: tool } = await import("../agent/tools/polish_image");
  const r: any = await (tool as any).execute({ image: "00000000-0000-0000-0000-00000000dead", preset: "square" }, CALL);
  expect(r).toMatchObject({ ok: false, stage: "validate_params" });
  expect(r.error).toContain("image:");
});
