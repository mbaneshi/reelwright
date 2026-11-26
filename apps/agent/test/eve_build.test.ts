import { expect, test } from "bun:test";
import { dirname, join } from "node:path";

// #213: `bun test` runs tool files unbundled, so it couldn't see that eve's bundler (rolldown)
// chokes on a tool that pulls in playwright-core — eve simply refused to start. This runs the real
// bundle + evaluation of every tool. Tools read DATABASE_URL at load, so it needs the agent env.
const AGENT = join(import.meta.dir, "..");

test.skipIf(!process.env.DATABASE_URL)("eve can bundle and load every tool (eve build)", () => {
  // eve is a Node CLI; prefer mise's Node (see the justfile note on PATH order).
  // mise is optional (CI has none): Bun.spawnSync throws ENOENT on a missing executable (#292).
  const mise = Bun.which("mise") ? Bun.spawnSync(["mise", "which", "node"], { stdout: "pipe", stderr: "ignore" }) : null;
  const nodeDir = mise?.exitCode === 0 ? dirname(mise.stdout.toString().trim()) : "";
  const r = Bun.spawnSync([join(AGENT, "node_modules/.bin/eve"), "build"], {
    cwd: AGENT, stdout: "pipe", stderr: "pipe",
    env: { ...process.env, PATH: [nodeDir, process.env.PATH].filter(Boolean).join(":") },
  });
  const out = r.stdout.toString() + r.stderr.toString();
  const failed = out.match(/Failed to evaluate authored module:[\s\S]{0,400}/)?.[0];
  expect(failed ?? "").toBe("");
  expect(r.exitCode).toBe(0);
}, 180_000);
