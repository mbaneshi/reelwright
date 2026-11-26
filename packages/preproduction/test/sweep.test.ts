import { expect, test } from "bun:test";
import { parseCli } from "../cli";
import { MemoryStore } from "../store/memory";
import { DEFAULT_STALE_MIN, STALE_RUN_ERROR, staleAfterMs, sweepStaleRuns } from "../sweep";
import type { Plan } from "../types";

const plan: Plan = { recipe: "t", label: "t", stages: [{ key: "idea", docKind: "idea", inputs: [], runner: { type: "human" }, gate: "auto" }] } as unknown as Plan;
const MIN = 60_000;

async function runAt(store: MemoryStore, status: "running" | "pending" | "done", updatedAt: Date) {
  const r = await store.createRun({ title: "x", recipe: "t", plan });
  Object.assign(store.runs.get(r.id)!, { status, updatedAt });
  return r.id;
}

test("a run left running past the threshold is marked failed with the retry message", async () => {
  const store = new MemoryStore();
  const now = new Date("2026-10-06T12:00:00Z");
  const dead = await runAt(store, "running", new Date(+now - 50 * MIN));
  expect(await sweepStaleRuns(store, { now, afterMs: 45 * MIN })).toEqual([dead]);
  const r = (await store.getRun(dead))!;
  expect(r.status).toBe("failed");
  expect(r.error).toBe(STALE_RUN_ERROR);
});

test("a recently updated running run, and non-running runs, are left alone", async () => {
  const store = new MemoryStore();
  const now = new Date("2026-10-06T12:00:00Z");
  const live = await runAt(store, "running", new Date(+now - 10 * MIN));
  const oldPending = await runAt(store, "pending", new Date(+now - 600 * MIN));
  const oldDone = await runAt(store, "done", new Date(+now - 600 * MIN));
  expect(await sweepStaleRuns(store, { now, afterMs: 45 * MIN })).toEqual([]);
  expect((await store.getRun(live))!.status).toBe("running");
  expect((await store.getRun(oldPending))!.status).toBe("pending");
  expect((await store.getRun(oldDone))!.status).toBe("done");
});

test("a swept run can be queued again (Retry works)", async () => {
  const store = new MemoryStore();
  const now = new Date("2026-10-06T12:00:00Z");
  const dead = await runAt(store, "running", new Date(+now - 50 * MIN));
  expect(await store.tryQueue(dead)).toBe(false); // stuck: refused before the sweep
  await sweepStaleRuns(store, { now, afterMs: 45 * MIN });
  expect(await store.tryQueue(dead)).toBe(true);
});

test("tryLock bumps updatedAt, so a just-locked run is never stale", async () => {
  const store = new MemoryStore();
  const id = await runAt(store, "pending", new Date("2020-01-01T00:00:00Z"));
  expect(await store.tryLock(id)).toBe(true);
  expect(await sweepStaleRuns(store, { afterMs: 45 * MIN })).toEqual([]);
});

test("threshold: default 45 min, env override, and no value a healthy stage could exceed", () => {
  expect(staleAfterMs({})).toBe(DEFAULT_STALE_MIN * MIN);
  expect(staleAfterMs({ MYTODO_RUN_STALE_MIN: "90" })).toBe(90 * MIN);
  expect(() => staleAfterMs({ MYTODO_RUN_STALE_MIN: "5" })).toThrow(/≥ 21/);
  expect(() => staleAfterMs({ MYTODO_RUN_STALE_MIN: "soon" })).toThrow();
});

test("cli parses sweep (no arguments)", () => {
  expect(parseCli(["sweep"])).toEqual({ cmd: "sweep" });
  expect(() => parseCli(["sweep", "extra"])).toThrow(/usage/);
});
