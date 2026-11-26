import { afterAll, expect, test } from "bun:test";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CALL, TEST_ORG, fixtures } from "./fixtures";

// render_carousel (#206). Lives outside agent/tools/ on purpose: every file there becomes a tool.
// Renders into a throwaway root; the avatar is the producer's test fixture, copied into an input
// root. Needs the local Supabase stack (DATABASE_URL) and Chrome; skipped without them. Cleans up
// its own rows.
const ROOT = mkdtempSync(join(tmpdir(), "mytodo-carousel-tool-test-"));
const INPUTS = join(ROOT, "inputs");
mkdirSync(INPUTS, { recursive: true });
process.env.MYTODO_CAROUSEL_DIR = join(ROOT, "renders");
process.env.MYTODO_CAROUSEL_INPUT_ROOTS = INPUTS;
const AVATAR = join(INPUTS, "avatar.png");
copyFileSync(join(import.meta.dir, "../../../packages/carousel/test-fixtures/avatar.png"), AVATAR);
// D2: everything this suite writes is a test asset.
process.env.MYTODO_ASSET_STATUS = "test";

const hasDb = Boolean(process.env.DATABASE_URL);
const { chromeVersion } = await import("../../../packages/carousel/render");
const canRender = Boolean(await chromeVersion());

const createdKeys: string[] = [];
afterAll(async () => {
  if (hasDb && createdKeys.length) {
    const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
    const { and, eq, inArray, sql } = await import("drizzle-orm");
    const { CAROUSEL } = await import("../adapters/media-assets");
    await db.delete(contentAssets).where(and(eq(contentAssets.assetType, CAROUSEL), inArray(sql`${contentAssets.payload}->>'key'`, createdKeys)));
  }
  rmSync(ROOT, { recursive: true, force: true });
});

const spec = (slug: string, fa: unknown = { caption: "یک کپشن.", slides: [{ blocks: [{ type: "headline", text: "یک ==API== تازه" }], alt: "اسلاید آزمایشی با یک تیتر." }] }) => ({
  slug,
  author: { avatar: AVATAR },
  langs: {
    en: {
      caption: "A caption.",
      hashtags: ["#test"],
      slides: [{ blocks: [{ type: "kicker", text: "~~Old question?~~" }, { type: "title", text: "A new ==question==." }], alt: "Title slide with a new question." }],
    },
    fa,
  },
});

async function rowsFor(key: string) {
  const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
  const { and, eq, sql } = await import("drizzle-orm");
  const { CAROUSEL } = await import("../adapters/media-assets");
  return db.select({ id: contentAssets.id, payload: contentAssets.payload }).from(contentAssets)
    .where(and(eq(contentAssets.assetType, CAROUSEL), sql`${contentAssets.payload}->>'key' = ${key}`));
}

test.skipIf(!hasDb || !canRender)("renders a spec: one content_assets row per identity; a repeat is a cache hit on the same row", async () => {
  const { default: tool } = await import("../agent/tools/render_carousel");
  const input = { spec: spec(`tool-test-${Date.now()}`) };

  const first: any = await (tool as any).execute(input, CALL);
  if (!first.ok) throw new Error(`${first.stage}: ${first.error}`);
  expect(first).toMatchObject({ cached: false, asset_created: true });
  expect(Object.keys(first.langs).sort()).toEqual(["en", "fa"]);
  expect(first.langs.en.slides).toBe(1);
  for (const l of ["en", "fa"]) {
    for (const f of ["sheet", "linkedin_pdf", "captions"]) expect(existsSync(first.langs[l][f])).toBe(true);
  }
  const { key } = await rowsById(first.asset_id);
  createdKeys.push(key);
  const rows = await rowsFor(key);
  expect(rows.length).toBe(1);
  expect(rows[0].payload).toMatchObject({ template: "carousel", status: "test", parents: [] });

  // The producer runs in a child process (#213); its own suite proves a cache hit doesn't start Chrome.
  const second: any = await (tool as any).execute(input, CALL);
  expect(second).toMatchObject({ ok: true, cached: true, asset_created: false, asset_id: first.asset_id });
  expect((await rowsFor(key)).length).toBe(1);
}, 180_000);

async function rowsById(id: string): Promise<{ key: string }> {
  const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(contentAssets).where(eq(contentAssets.id, id));
  return { key: (row.payload as any).key };
}

test.skipIf(!hasDb || !canRender)("spec_path: a file under the media root renders like the inline spec", async () => {
  const { default: tool } = await import("../agent/tools/render_carousel");
  const was = process.env.MYTODO_DATA_ROOT;
  process.env.MYTODO_DATA_ROOT = ROOT; // scoped: other suites share this process
  try {
    const file = join(ROOT, "spec.json");
    const enOnly: any = spec(`tool-path-${Date.now()}`);
    delete enOnly.langs.fa;
    writeFileSync(file, JSON.stringify(enOnly));
    const r: any = await (tool as any).execute({ spec_path: file }, CALL);
    if (!r.ok) throw new Error(`${r.stage}: ${r.error}`);
    createdKeys.push((await rowsById(r.asset_id)).key); // before asserting, so a failure still cleans up
    expect(Object.keys(r.langs)).toEqual(["en"]);
  } finally {
    if (was === undefined) delete process.env.MYTODO_DATA_ROOT;
    else process.env.MYTODO_DATA_ROOT = was;
  }
}, 180_000);

test.skipIf(!hasDb)("a failing spec (Persian strike-through) returns its stage and writes no row", async () => {
  const { default: tool } = await import("../agent/tools/render_carousel");
  const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
  const { and, eq, sql } = await import("drizzle-orm");
  const { CAROUSEL } = await import("../adapters/media-assets");
  const slug = `tool-fail-${Date.now()}`;
  const r: any = await (tool as any).execute({
    spec: spec(slug, { caption: "c", slides: [{ blocks: [{ type: "headline", text: "~~وردپرس~~" }], alt: "an alt text" }] }),
  }, CALL);
  expect(r).toMatchObject({ ok: false, stage: "validate_params" });
  expect(r.error).toMatch(/strike/);
  const rows = await db.select({ id: contentAssets.id }).from(contentAssets)
    .where(and(eq(contentAssets.assetType, CAROUSEL), sql`${contentAssets.payload}->'params'->>'slug' = ${slug}`));
  expect(rows.length).toBe(0);
});

// Needs no rows, but importing the tool loads @reelwright/db, which throws without DATABASE_URL. It only
// passed DB-less runs before because Bun auto-loaded apps/agent/.env (#292).
test.skipIf(!hasDb)("refuses a spec_path outside the allowed roots, and needs exactly one of spec_path / spec", async () => {
  const { default: tool } = await import("../agent/tools/render_carousel");
  const outside = join(tmpdir(), `mytodo-outside-${Date.now()}.json`);
  writeFileSync(outside, "{}");
  try {
    const r: any = await (tool as any).execute({ spec_path: outside }, CALL);
    expect(r).toMatchObject({ ok: false, stage: "validate_params" });
    expect(r.error).toMatch(/Refused/);
  } finally {
    rmSync(outside, { force: true });
  }
  expect(await (tool as any).execute({}, CALL)).toMatchObject({ ok: false, stage: "validate_params" });
  expect(await (tool as any).execute({ spec_path: outside, spec: spec("x-y") }, CALL)).toMatchObject({ ok: false, stage: "validate_params" });
});
