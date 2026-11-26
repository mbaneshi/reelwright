import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LanguageModelV4 } from "@ai-sdk/provider";
import {
  appendRecord, avalaiKey, budgetUnits, chatJson, checkGuard, estimateUnits, guardState, languageModel,
  logPath, monthSpend, parseChain, readMonth, reconcile, resolveJob, type ModelRef, type SpendRecord,
} from "./index";

let dir: string;
const NOW = new Date("2026-10-15T12:00:00");
const baseEnv = () => ({ MYTODO_SPEND_DIR: dir, AVALAI_API_KEY: "aa-test", AVALAI_MONTHLY_BUDGET_UNITS: "10" } as Record<string, string | undefined>);

beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "models-spend-")); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const call = (units: number, id: string | null = null): SpendRecord =>
  ({ type: "call", ts: NOW.toISOString(), job: "draft", model: "deepseek-v4.1-flash", request_id: id, usage: {}, estimate_units: units });

// ---------- job table ----------

test("resolveJob: defaults, AvalAI first and Ollama second, criticality per job", () => {
  const o = resolveJob("orchestrator", {});
  expect(o.chain[0].provider).toBe("avalai");
  expect(o.chain.at(-1)).toEqual({ provider: "ollama", model: "gemma4:26b" });
  expect(o.critical).toBe(true);
  expect(resolveJob("draft", {}).critical).toBe(false);
  expect(() => resolveJob("nope", {})).toThrow(/unknown model job "nope"/);
});

test("resolveJob: env override replaces the chain; Ollama tags keep their colon", () => {
  const j = resolveJob("orchestrator", { MYTODO_MODEL_ORCHESTRATOR: "avalai:gemini-3.8-flash, ollama:gemma4:26b" });
  expect(j.chain).toEqual([{ provider: "avalai", model: "gemini-3.8-flash" }, { provider: "ollama", model: "gemma4:26b" }]);
  expect(() => parseChain("openai:gpt")).toThrow(/bad model chain item/);
  expect(() => parseChain("")).toThrow(/empty model chain/);
});

test("price estimate per 1M tokens; unknown model is null, not 0", () => {
  expect(estimateUnits("gpt-6-luna", { input: 1_000_000, output: 1_000_000 })).toBeCloseTo(0.6);
  expect(estimateUnits("mystery", { input: 5 })).toBeNull();
});

test("missing AVALAI_API_KEY fails loudly", () => {
  expect(() => avalaiKey({})).toThrow(/AVALAI_API_KEY is not set/);
});

// ---------- spend + guard ----------

test("monthSpend uses exact cost where reconciled, estimate otherwise", () => {
  const recs: SpendRecord[] = [call(1, "a"), call(2, "b"), { type: "cost", ts: NOW.toISOString(), request_id: "a", units: 0.5 }];
  expect(monthSpend(recs)).toBeCloseTo(2.5);
});

test("guard thresholds: ok < 80% ≤ alert < 95% ≤ fallback", () => {
  const env = baseEnv();
  const deps = { env, now: () => NOW };
  appendRecord(call(7.9), deps);
  expect(guardState(deps).level).toBe("ok");
  appendRecord(call(0.1), deps);
  expect(guardState(deps).level).toBe("alert");
  appendRecord(call(1.5), deps);
  expect(guardState(deps).level).toBe("fallback");
  expect(budgetUnits({})).toBe(10);
  expect(() => budgetUnits({ AVALAI_MONTHLY_BUDGET_UNITS: "-1" })).toThrow();
});

test("80% alert is sent once per month; 95% sends its own once; non-critical stops at 95%", async () => {
  const sent: string[] = [];
  const deps = { env: baseEnv(), now: () => NOW, notify: async (t: string) => { sent.push(t); } };
  appendRecord(call(8.2), deps);
  expect((await checkGuard({ name: "draft", critical: false }, deps)).allowAvalai).toBe(true);
  await checkGuard({ name: "draft", critical: false }, deps);
  expect(sent.length).toBe(1);
  expect(sent[0]).toMatch(/82% of 10 units/);

  appendRecord(call(1.4), deps);
  expect((await checkGuard({ name: "draft", critical: false }, deps)).allowAvalai).toBe(false);
  expect((await checkGuard({ name: "orchestrator", critical: true }, deps)).allowAvalai).toBe(true);
  expect(sent.length).toBe(2);
  expect(sent[1]).toMatch(/Non-critical jobs now use local Ollama/);
  expect(readMonth("2026-10", deps).filter((r) => r.type === "alert").length).toBe(2);
});

test("a failed alert is not recorded, so it retries on the next call", async () => {
  let ok = false;
  const sent: string[] = [];
  const deps = { env: baseEnv(), now: () => NOW, notify: async (t: string) => { if (!ok) throw new Error("telegram down"); sent.push(t); } };
  appendRecord(call(8.5), deps);
  await checkGuard({ name: "draft", critical: false }, deps);
  expect(readMonth("2026-10", deps).some((r) => r.type === "alert")).toBe(false);
  ok = true;
  await checkGuard({ name: "draft", critical: false }, deps);
  expect(sent.length).toBe(1);
});

test("reconcile looks up only unreconciled ids and appends exact costs", async () => {
  const deps = { env: baseEnv(), now: () => NOW } as any;
  appendRecord(call(0.2, "r1"), deps);
  appendRecord(call(0.2, "r2"), deps);
  appendRecord({ type: "cost", ts: NOW.toISOString(), request_id: "r2", units: 0.1 }, deps);
  let body: any;
  deps.fetch = async (url: string, init: any) => {
    expect(url).toBe("https://api.avalai.ir/user/v1/transactions/lookup");
    expect(init.headers.authorization).toBe("Bearer aa-test");
    body = JSON.parse(init.body);
    return new Response(JSON.stringify({ data: [{ id: "r1", cost: { unit: "0.01149500" } }] }));
  };
  expect(await reconcile(deps)).toEqual({ looked_up: 1, filled: 1 });
  expect(body.transaction_ids).toEqual(["r1"]);
  expect(monthSpend(readMonth("2026-10", deps))).toBeCloseTo(0.111495);
  expect(readFileSync(logPath("2026-10", deps.env), "utf8").trim().split("\n").length).toBe(4); // append-only
});

// ---------- fallback chain ----------

type Behaviour = "ok" | "throw" | "stream-error";
function fakeModel(ref: ModelRef, b: Behaviour, calls: string[]): LanguageModelV4 {
  const usage = { inputTokens: { total: 100 }, outputTokens: { total: 20 } };
  return {
    specificationVersion: "v4", provider: ref.provider, modelId: ref.model, supportedUrls: {},
    async doGenerate() {
      calls.push(`${ref.provider}:${ref.model}`);
      if (b !== "ok") throw new Error(`${ref.provider} down`);
      return { content: [{ type: "text", text: `{"by":"${ref.provider}"}` }], finishReason: "stop", usage, warnings: [], response: { headers: { "avalai-request-id": "req-1" } } } as any;
    },
    async doStream() {
      calls.push(`${ref.provider}:${ref.model}`);
      if (b === "throw") throw new Error(`${ref.provider} down`);
      const parts = b === "stream-error"
        ? [{ type: "error", error: new Error("upstream 502") }]
        : [{ type: "text-delta", id: "t", delta: ref.provider }, { type: "finish", finishReason: "stop", usage }];
      return { stream: new ReadableStream({ start(c) { for (const p of parts) c.enqueue(p); c.close(); } }), response: { headers: { "avalai-request-id": "req-2" } } } as any;
    },
  } as unknown as LanguageModelV4;
}

const opts = { prompt: [{ role: "user", content: [{ type: "text", text: "hi" }] }] } as any;

test("chain order: AvalAI answers first and its call is logged with the request id", async () => {
  const calls: string[] = [];
  const deps = { env: baseEnv(), now: () => NOW, log: () => {}, makeModel: (r: ModelRef) => fakeModel(r, "ok", calls) };
  const r = await languageModel("orchestrator", deps).doGenerate(opts);
  expect((r.content[0] as any).text).toBe('{"by":"avalai"}');
  expect(calls).toEqual(["avalai:gpt-6-luna"]);
  const logged = readMonth("2026-10", deps).find((x) => x.type === "call") as any;
  expect(logged.request_id).toBe("req-1");
  expect(logged.estimate_units).toBeCloseTo((100 * 0.1 + 20 * 0.5) / 1e6);
});

test("AvalAI failure falls back to Ollama (generate and stream); Ollama calls aren't logged as spend", async () => {
  const calls: string[] = [];
  const deps = { env: baseEnv(), now: () => NOW, log: () => {}, makeModel: (r: ModelRef) => fakeModel(r, r.provider === "avalai" ? "throw" : "ok", calls) };
  const r = await languageModel("orchestrator", deps).doGenerate(opts);
  expect((r.content[0] as any).text).toBe('{"by":"ollama"}');
  expect(calls).toEqual(["avalai:gpt-6-luna", "ollama:gemma4:26b"]);
  // #266: the local fallback is logged for visibility, but notional (free, never billed).
  const recs = readMonth("2026-10", deps);
  expect(recs).toHaveLength(1);
  expect(recs[0]).toMatchObject({ type: "call", provider: "ollama", notional: true, estimate_units: 0 });
  expect(monthSpend(recs)).toBe(0);

  const calls2: string[] = [];
  const deps2 = { ...deps, makeModel: (r: ModelRef) => fakeModel(r, r.provider === "avalai" ? "stream-error" : "ok", calls2) };
  const s = await languageModel("orchestrator", deps2).doStream(opts);
  const parts: any[] = [];
  for await (const p of s.stream as any) parts.push(p);
  expect(parts[0]).toEqual({ type: "text-delta", id: "t", delta: "ollama" });
  expect(calls2).toEqual(["avalai:gpt-6-luna", "ollama:gemma4:26b"]);
});

test("a successful AvalAI stream logs its usage at the finish part", async () => {
  const calls: string[] = [];
  const deps = { env: baseEnv(), now: () => NOW, log: () => {}, makeModel: (r: ModelRef) => fakeModel(r, "ok", calls) };
  const s = await languageModel("orchestrator", deps).doStream(opts);
  for await (const _ of s.stream as any) { /* drain */ }
  const logged = readMonth("2026-10", deps).find((x) => x.type === "call") as any;
  expect(logged.request_id).toBe("req-2");
});

test("everything down fails loudly, naming each attempt and a missing key", async () => {
  const deps = { env: { MYTODO_SPEND_DIR: dir } as Record<string, string | undefined>, now: () => NOW, log: () => {}, makeModel: (r: ModelRef) => fakeModel(r, "throw", []) };
  await expect(languageModel("orchestrator", deps).doGenerate(opts)).rejects.toThrow(/AVALAI_API_KEY is not set.*ollama:gemma4:26b: ollama down/);
});

test("at ≥95% a non-critical job skips AvalAI; a critical one still uses it", async () => {
  const env = baseEnv();
  const base = { env, now: () => NOW, log: () => {}, notify: async () => {} };
  appendRecord(call(9.6), base);
  const calls: string[] = [];
  const make = (r: ModelRef) => fakeModel(r, "ok", calls);
  await languageModel("draft", { ...base, makeModel: make }).doGenerate(opts);
  expect(calls).toEqual(["ollama:gemma4:26b"]);
  calls.length = 0;
  await languageModel("orchestrator", { ...base, makeModel: make }).doGenerate(opts);
  expect(calls).toEqual(["avalai:gpt-6-luna"]);
});

test("chatJson returns the text of a JSON-mode completion through the chain", async () => {
  const deps = { env: baseEnv(), now: () => NOW, log: () => {}, makeModel: (r: ModelRef) => fakeModel(r, "ok", []) };
  expect(await chatJson("draft", "make json", { timeoutMs: 5_000 }, deps)).toBe('{"by":"avalai"}');
});

test("#266: a stream logs the model the provider reports (response-metadata), its provider and the wall time", async () => {
  const usage = { inputTokens: { total: 100 }, outputTokens: { total: 20 } };
  const swapped: LanguageModelV4 = {
    specificationVersion: "v4", provider: "avalai", modelId: "deepseek-v4-pro", supportedUrls: {},
    async doGenerate() { throw new Error("unused"); },
    async doStream() {
      const parts = [{ type: "response-metadata", modelId: "deepseek-v4.1-flash" }, { type: "text-delta", id: "t", delta: "x" }, { type: "finish", finishReason: "stop", usage }];
      return { stream: new ReadableStream({ start(c) { for (const p of parts) c.enqueue(p); c.close(); } }), response: { headers: { "avalai-request-id": "req-swap" } } } as any;
    },
  } as unknown as LanguageModelV4;
  const deps = { env: { ...baseEnv(), MYTODO_MODEL_DRAFT: "avalai:deepseek-v4-pro" }, now: () => NOW, log: () => {}, makeModel: () => swapped };
  const r = await languageModel("draft", deps).doStream(opts);
  const reader = r.stream.getReader();
  while (!(await reader.read()).done) { /* drain */ }
  const [rec] = readMonth("2026-10", deps) as any[];
  expect(rec).toMatchObject({ provider: "avalai", model: "deepseek-v4-pro", model_answered: "deepseek-v4.1-flash", request_id: "req-swap" });
  expect(typeof rec.ms).toBe("number");
});

test("#266: reconcile only looks up billable AvalAI ids, never claude-cli session ids", async () => {
  const deps = { env: baseEnv(), now: () => NOW };
  appendRecord({ type: "call", ts: NOW.toISOString(), job: "orchestrator", model: "gpt-6-luna", request_id: "av-1", usage: {}, estimate_units: 0.001 }, deps);
  appendRecord({ type: "call", ts: NOW.toISOString(), job: "chat-direct", model: "claude-opus-5-5", provider: "claude-cli", notional: true, request_id: "claude-session-1", usage: {}, estimate_units: 0.04 }, deps);
  let sent: string[] = [];
  const fetch = (async (_u: string, init: any) => { sent = JSON.parse(init.body).transaction_ids; return Response.json({ data: [] }); }) as any;
  await reconcile({ ...deps, fetch });
  expect(sent).toEqual(["av-1"]);
});
