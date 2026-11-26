import { afterAll, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";

// #284 (P0.4, risk table in target architecture §A.10): the agent runs with eve's default tools off
// and the paid (R2) and physical (R3) tools behind human approval. Two checks:
//   1. what eve actually serves: boot `eve dev` on a spare loopback port (never :2000, the owner's
//      live eve) and read GET /eve/v1/info — the tool list and each tool's requiresApproval flag.
//   2. once() vs always(): /eve/v1/info only says "requires approval", so call each tool's own
//      approval policy as if it had already been approved earlier in the session.
// Nothing here calls a model, AvalAI or OBS. Tools read DATABASE_URL at load, so it needs the env.
const AGENT = join(import.meta.dir, "..");
const hasDb = Boolean(process.env.DATABASE_URL);

const ONCE = [
  "generate_image", "synthesize_speech", "start_preproduction", "advance_run", "ask_claude_code", // R2 paid
  "obs_switch_scene", "obs_start_recording", "obs_stop_recording", // R3 physical
];
const ALWAYS = ["regenerate_stage"];
const GATED = new Set([...ONCE, ...ALWAYS]);
const AUTHORED = readdirSync(join(AGENT, "agent/tools")).filter((f) => f.endsWith(".ts")).map((f) => f.slice(0, -3)).sort();
const EVE_DEFAULTS = ["bash", "read_file", "write_file", "todo", "web_fetch", "web_search", "load_skill", "ask_question", "task_cancel", "agent"];

let dev: ReturnType<typeof Bun.spawn> | undefined;
let port = 0;
afterAll(async () => {
  if (!dev) return;
  dev.kill();
  // eve dev forks a server child; make sure nothing is left on our port.
  const ls = Bun.spawnSync(["lsof", "-ti", `tcp:${port}`, "-sTCP:LISTEN"], { stdout: "pipe" });
  for (const pid of ls.stdout.toString().split("\n").filter(Boolean)) process.kill(Number(pid));
});

test.skipIf(!hasDb)("eve serves only the authored tools, with R2/R3 behind approval (/eve/v1/info)", async () => {
  const probe = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response() });
  port = probe.port;
  probe.stop(true);
  expect(port).not.toBe(2000);

  // mise is optional (CI has none): Bun.spawnSync throws ENOENT on a missing executable (#292).
  const mise = Bun.which("mise") ? Bun.spawnSync(["mise", "which", "node"], { stdout: "pipe", stderr: "ignore" }) : null;
  const nodeDir = mise?.exitCode === 0 ? dirname(mise.stdout.toString().trim()) : "";
  dev = Bun.spawn([join(AGENT, "node_modules/.bin/eve"), "dev", "--no-ui", "--host", "127.0.0.1", "--port", String(port)], {
    cwd: AGENT, stdout: "ignore", stderr: "ignore",
    env: { ...process.env, PATH: [nodeDir, process.env.PATH].filter(Boolean).join(":") },
  });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 120; i++) {
    if (await fetch(`${base}/eve/v1/health`).then((r) => r.ok, () => false)) break;
    await Bun.sleep(500);
  }
  const info = (await (await fetch(`${base}/eve/v1/info`)).json()) as any;
  const tools: { name: string; requiresApproval: boolean }[] = info.tools.static;

  const names = tools.map((t) => t.name).sort();
  expect(names).toEqual(AUTHORED);
  for (const d of EVE_DEFAULTS) expect(names).not.toContain(d);
  // connection_search is the only dynamic tool eve keeps under defaultTools:false (it fronts
  // connection tools; this agent has none). Anything else appearing there is a regression.
  expect(info.tools.dynamic.map((t: any) => t.slug)).toEqual(["connection_search"]);

  const flags = Object.fromEntries(tools.map((t) => [t.name, t.requiresApproval]));
  console.log("tool → requiresApproval:", JSON.stringify(flags));
  for (const name of AUTHORED) expect([name, flags[name]]).toEqual([name, GATED.has(name)]);
}, 120_000);

test.skipIf(!hasDb)("R2/R3 tools use once(), regenerate_stage uses always(), the rest never ask", async () => {
  for (const name of AUTHORED) {
    const tool = (await import(join(AGENT, "agent/tools", `${name}.ts`))).default;
    const ask = (approvedTools: string[]) =>
      typeof tool.approval === "function"
        ? tool.approval({ toolName: name, toolInput: undefined, approvedTools: new Set(approvedTools), callId: "c1", session: {} })
        : "not-applicable";
    const first = await ask([]);
    const later = await ask([name]); // the same tool was already approved earlier in this session
    const expected = ALWAYS.includes(name)
      ? ["user-approval", "user-approval"]
      : ONCE.includes(name)
        ? ["user-approval", "not-applicable"]
        : ["not-applicable", "not-applicable"];
    expect([name, first, later]).toEqual([name, ...expected]);
  }
});
