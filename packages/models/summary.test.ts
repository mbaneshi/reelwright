import { expect, test } from "bun:test";
import { monthSpend, type SpendRecord } from "./spend";
import { callViews, percentile, replyMeta, summarize } from "./summary";

const NOW = new Date(2026, 9, 5, 15, 0, 0); // local time, like monthKey/dayKey
const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m).toISOString();

const recs: SpendRecord[] = [
  // yesterday: one AvalAI call, reconciled to an exact cost
  { type: "call", ts: at(4, 10), job: "orchestrator", model: "gpt-6-luna", request_id: "r1", usage: { input: 5000, output: 20 }, estimate_units: 0.0005, ms: 1200 },
  { type: "cost", ts: at(4, 11), request_id: "r1", units: 0.0007 },
  // today: AvalAI estimate only, with a silently swapped model
  { type: "call", ts: at(5, 9), job: "draft", model: "deepseek-v4-pro", model_answered: "deepseek-v4.1-flash", provider: "avalai", request_id: "r2", usage: {}, estimate_units: 0.002, ms: 3000 },
  // today: a local fallback (free) and a claude CLI reply (notional cost, not billed)
  { type: "call", ts: at(5, 10), job: "orchestrator", model: "gemma4:26b", provider: "ollama", notional: true, request_id: null, usage: {}, estimate_units: 0, ms: 9000 },
  { type: "call", ts: at(5, 11), job: "chat-direct", model: "claude-opus-5-5", provider: "claude-cli", notional: true, request_id: null, usage: {}, estimate_units: 0.04, ms: 6000 },
  // an unpriced AvalAI call (model missing from prices.ts)
  { type: "call", ts: at(5, 12), job: "draft", model: "new-model", provider: "avalai", request_id: "r3", usage: {}, estimate_units: null },
  { type: "alert", ts: at(5, 12), month: "2026-10", threshold: 0.8, ratio: 0.81 },
];

test("callViews: exact cost replaces the estimate; the answered model wins; legacy records are avalai", () => {
  const v = callViews(recs);
  expect(v).toHaveLength(5);
  expect(v[0]).toMatchObject({ provider: "avalai", units: 0.0007, exact: true, notional: false });
  expect(v[1]).toMatchObject({ model: "deepseek-v4.1-flash", units: 0.002, exact: false });
  expect(v[3]).toMatchObject({ provider: "claude-cli", notional: true, units: 0.04 });
});

test("only billable AvalAI calls count toward the budget", () => {
  expect(monthSpend(recs)).toBeCloseTo(0.0027, 6);
  const s = summarize(recs, { month: "2026-10", budget: 10, now: NOW });
  expect(s.spent).toBeCloseTo(0.0027, 6);
  expect(s.monthTotals).toMatchObject({ calls: 5 });
  expect(s.monthTotals.notionalUnits).toBeCloseTo(0.04, 6);
  expect(s.level).toBe("ok");
});

test("today vs month, groupings and counts", () => {
  const s = summarize(recs, { month: "2026-10", budget: 10, now: NOW });
  expect(s.today.calls).toBe(4);
  expect(s.today.units).toBeCloseTo(0.002, 6);
  expect(s.byProvider.map((r) => r.key)).toEqual(["avalai", "claude-cli", "ollama"]);
  expect(s.byJob.find((r) => r.key === "draft")).toMatchObject({ calls: 2 });
  expect(s.counts).toEqual({ calls: 5, exact: 1, estimate: 3, unpriced: 1 });
  expect(s.latency).toEqual({ p50: 3000, p95: 9000, n: 4 });
  expect(s.top[0]).toMatchObject({ provider: "claude-cli", units: 0.04 });
});

test("budget levels at the 80% and 95% marks", () => {
  const big = (units: number): SpendRecord[] => [{ type: "call", ts: at(5, 1), job: "draft", model: "m", request_id: "x", usage: {}, estimate_units: units }];
  expect(summarize(big(7.9), { month: "2026-10", budget: 10, now: NOW }).level).toBe("ok");
  expect(summarize(big(8), { month: "2026-10", budget: 10, now: NOW }).level).toBe("alert");
  expect(summarize(big(9.5), { month: "2026-10", budget: 10, now: NOW }).level).toBe("fallback");
});

test("percentile is nearest-rank and null when empty", () => {
  expect(percentile([], 50)).toBeNull();
  expect(percentile([5], 95)).toBe(5);
  expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10);
  expect(percentile([1, 2, 3, 4], 50)).toBe(2);
});

test("replyMeta sums one reply's calls since it started, model from the last call", () => {
  const two: SpendRecord[] = [
    { type: "call", ts: at(5, 13, 0), job: "orchestrator", model: "gpt-6-luna", request_id: "a", usage: {}, estimate_units: 0.0005, ms: 800 },
    { type: "call", ts: at(5, 14, 0), job: "orchestrator", model: "gpt-6-luna", request_id: "b", usage: {}, estimate_units: 0.0005, ms: 900 },
    { type: "call", ts: at(5, 14, 1), job: "orchestrator", model: "gpt-6-luna", model_answered: "gpt-6-luna-0925", request_id: "c", usage: {}, estimate_units: 0.0006, ms: 1000 },
  ];
  const m = replyMeta(two, at(5, 13, 30));
  expect(m).toMatchObject({ model: "gpt-6-luna-0925", provider: "avalai", ms: 1900 });
  expect(m!.units).toBeCloseTo(0.0011, 6);
  expect(replyMeta(two, at(5, 15))).toBeNull();
});
