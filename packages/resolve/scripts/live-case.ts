// Runs ONE live case (one Lua chunk, one bridge request) under the §20 protocol (#107):
//   breadcrumb line written BEFORE sending, result line AFTER; on timeout/bridge error the run
//   stops, a screenshot is taken, and the exit code is non-zero. No retries, ever.
// usage: bun run scripts/live-case.ts <case-file.lua> [timeout_s]
import { appendFileSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { rr } from "../bridge.ts";
import { ensureFixtures } from "./fixtures.ts";
import { SCRATCH, luaLiteral } from "./lib.ts";

const LOG = join(import.meta.dir, "..", "capabilities", "live", "2026-10-01-r2b-r4.jsonl");
const SHOTS = "/private/tmp/claude-501/-Users-bm-mytodo/0a2eb049-4d64-433c-ab44-b3cfcdec7bad/scratchpad";

const file = process.argv[2];
if (!file) throw new Error("usage: live-case.ts <case.lua> [timeout_s]");
const timeoutMs = Number(process.argv[3] ?? 30) * 1000;
const id = basename(file, ".lua");
const fx = ensureFixtures();
const pre = `SCRATCH=${luaLiteral(SCRATCH)}\nFIX=${luaLiteral(fx)}\n`;
const code = pre + readFileSync(file, "utf8");

const log = (o: Record<string, unknown>) => appendFileSync(LOG, `${JSON.stringify({ t: new Date().toISOString(), case: id, ...o })}\n`);
log({ phase: "sent", timeout_s: timeoutMs / 1000 });
try {
  const r = await rr(code, timeoutMs);
  log({ phase: "reply", ok: r.ok, ms: r.ms, error: r.error ?? null, result: r.result });
  console.log(JSON.stringify({ case: id, ok: r.ok, ms: r.ms, error: r.error ?? null, result: r.result }, null, 1));
  if (!r.ok) process.exitCode = 2;
} catch (e) {
  const shot = join(SHOTS, `live-${id}-${Date.now()}.png`);
  Bun.spawnSync(["screencapture", "-x", shot]);
  log({ phase: "STOP", error: (e as Error).message, screenshot: shot });
  console.error(`STOP: ${(e as Error).message}\nscreenshot: ${shot}`);
  process.exit(3);
}
