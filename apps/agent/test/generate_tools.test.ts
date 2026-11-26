import { afterAll, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CALL, fixtures } from "./fixtures";

// generate_image / synthesize_speech (#233). Lives outside agent/tools/ on purpose: every file
// there becomes a tool. A local fake AvalAI (Bun.serve, AVALAI_BASE_URL) and a fake whisper keep it
// offline and free. Needs the local Supabase stack (DATABASE_URL); skipped without it. Cleans up.
const ROOT = mkdtempSync(join(tmpdir(), "mytodo-generate-tool-test-"));
process.env.MYTODO_GENERATE_DIR = join(ROOT, "renders");
process.env.MYTODO_SPEND_DIR = join(ROOT, "spend"); // the shared AvalAI spend log (#232), kept out of <data dir>
process.env.MYTODO_ASSET_STATUS = "test"; // D2
process.env.AVALAI_API_KEY = "aa-fake-tool-test-key";
const hasDb = Boolean(process.env.DATABASE_URL);

const ff = (...a: string[]) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]);
const PNG = join(ROOT, "r.png");
ff("-f", "lavfi", "-i", "color=c=0x111010:s=1024x1536,format=rgb24", "-frames:v", "1", PNG);
const WAV = join(ROOT, "t.wav");
ff("-f", "lavfi", "-i", "sine=f=330:d=1:sample_rate=24000", "-ac", "1", "-c:a", "pcm_s16le", WAV);
const SPOKEN = "سلام، این یک آزمون کوتاه برای صدای فارسی است.";
const WHISPER = join(ROOT, "whisper.sh");
writeFileSync(WHISPER, `#!/bin/sh\necho "${SPOKEN}"\n`);
chmodSync(WHISPER, 0o755);
process.env.MYTODO_WHISPER_BIN = WHISPER;

let calls = 0;
const server = Bun.serve({
  port: 0,
  fetch(req) {
    calls++;
    const path = new URL(req.url).pathname;
    if (path === "/v1/images/generations") return Response.json({ data: [{ b64_json: readFileSync(PNG).toString("base64") }] }, { headers: { "avalai-request-id": "tool-img" } });
    if (path === "/v1/audio/speech") return new Response(readFileSync(WAV), { headers: { "content-type": "audio/wav", "avalai-request-id": "tool-tts" } });
    return new Response("no", { status: 404 });
  },
});
process.env.AVALAI_BASE_URL = `http://localhost:${server.port}`;

const createdKeys: string[] = [];
afterAll(async () => {
  server.stop(true);
  if (hasDb && createdKeys.length) {
    const { contentAssets } = await import("@reelwright/db");
    const { db } = fixtures;
    const { inArray, sql } = await import("drizzle-orm");
    await db.delete(contentAssets).where(inArray(sql`${contentAssets.payload}->>'key'`, createdKeys));
  }
  rmSync(ROOT, { recursive: true, force: true });
});

test.skipIf(!hasDb)("generate_image: one paid call, one content_assets row with prompt + request id; a repeat is free", async () => {
  const { default: tool } = await import("../agent/tools/generate_image");
  const { GENERATED_IMAGE } = await import("../adapters/media-assets");
  const input = { prompt: `EP02 test loop ${Date.now()}`, style: "shorts-infographic" };
  const first: any = await (tool as any).execute(input, CALL);
  expect(first.ok).toBe(true);
  createdKeys.push(first.key);
  expect(first.asset_created).toBe(true);
  expect(first.outputs.find((o: any) => o.role === "deliverable")).toMatchObject({ width: 1080, height: 1920 });
  const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(contentAssets).where(eq(contentAssets.id, first.asset_id));
  const p: any = row.payload;
  expect(row.assetType).toBe(GENERATED_IMAGE);
  expect(p).toMatchObject({ status: "test", generator: "avalai", params: { prompt: input.prompt, style: "shorts-infographic" } });
  expect(p.provider).toMatchObject({ model: "gpt-image-2.5-flare", request_id: "tool-img" });
  expect(p.promptFull.startsWith("Vertical 9:16")).toBe(true);
  expect(JSON.stringify(p)).not.toContain("aa-fake-tool-test-key");

  const before = calls;
  const second: any = await (tool as any).execute(input, CALL);
  expect(second).toMatchObject({ ok: true, cached: true, asset_id: first.asset_id, asset_created: false });
  expect(calls).toBe(before);
}, 60_000);

test.skipIf(!hasDb)("synthesize_speech: WAV + transcript recorded", async () => {
  const { default: tool } = await import("../agent/tools/synthesize_speech");
  const r: any = await (tool as any).execute({ text: `${SPOKEN}` }, CALL);
  expect(r.ok).toBe(true);
  createdKeys.push(r.key);
  expect(r.outputs[0]).toMatchObject({ mime: "audio/wav", sample_rate: 24000, channels: 1 });
  const { contentAssets } = await import("@reelwright/db");
  const { db } = fixtures;
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(contentAssets).where(eq(contentAssets.id, r.asset_id));
  expect((row.payload as any).transcript).toBe(SPOKEN);
  expect((row.payload as any).provider).toMatchObject({ voice: "Algenib", request_id: "tool-tts" });
}, 60_000);
