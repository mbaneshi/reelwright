import { expect, test } from "bun:test";
import { MemoryStore } from "../store/memory";

const plan = { recipe: "r", stages: [] };
const base = { runId: "", stage: "idea", kind: "idea", doc: { text: "x" }, selected: null, approved: true, stale: false, flags: [], parentIds: [], producedBy: { runner: "human" as const } };

test("insertDoc versions and supersedes the previous current doc", async () => {
  const s = new MemoryStore();
  const run = await s.createRun({ title: "t", recipe: "r", plan });
  const v1 = await s.insertDoc({ ...base, runId: run.id });
  const v2 = await s.insertDoc({ ...base, runId: run.id, doc: { text: "y" } });
  expect(v1.version).toBe(1);
  expect(v2.version).toBe(2);
  expect((await s.currentDoc(run.id, "idea"))!.id).toBe(v2.id);
});

test("tryLock succeeds once until the status changes", async () => {
  const s = new MemoryStore();
  const run = await s.createRun({ title: "t", recipe: "r", plan });
  expect(await s.tryLock(run.id)).toBe(true);
  expect(await s.tryLock(run.id)).toBe(false);
  await s.updateRun(run.id, { status: "awaiting_approval" });
  expect(await s.tryLock(run.id)).toBe(true);
});

test("updateDoc patches flags in place", async () => {
  const s = new MemoryStore();
  const run = await s.createRun({ title: "t", recipe: "r", plan });
  const d = await s.insertDoc({ ...base, runId: run.id });
  await s.updateDoc(d.id, { stale: true, selected: 2 });
  const cur = await s.currentDoc(run.id, "idea");
  expect(cur!.stale).toBe(true);
  expect(cur!.selected).toBe(2);
});

test("tryQueue sets pending and clears the error unless running", async () => {
  const s = new MemoryStore();
  const run = await s.createRun({ title: "t", recipe: "r", plan });
  await s.updateRun(run.id, { status: "failed", error: "boom" });
  expect(await s.tryQueue(run.id)).toBe(true);
  expect(await s.getRun(run.id)).toMatchObject({ status: "pending", error: null });
  await s.updateRun(run.id, { status: "awaiting_approval" });
  expect(await s.tryQueue(run.id)).toBe(true);
  await s.updateRun(run.id, { status: "running" });
  expect(await s.tryQueue(run.id)).toBe(false);
  expect((await s.getRun(run.id))!.status).toBe("running");
  expect(await s.tryQueue("nope")).toBe(false);
});

test("failIfPending marks failed only while pending", async () => {
  const s = new MemoryStore();
  const run = await s.createRun({ title: "t", recipe: "r", plan });
  expect(await s.failIfPending(run.id, "boom")).toBe(true);
  expect(await s.getRun(run.id)).toMatchObject({ status: "failed", error: "boom" });
  for (const status of ["running", "awaiting_approval", "done"] as const) {
    await s.updateRun(run.id, { status, error: null });
    expect(await s.failIfPending(run.id, "boom")).toBe(false);
    expect(await s.getRun(run.id)).toMatchObject({ status, error: null });
  }
  expect(await s.failIfPending("nope", "boom")).toBe(false);
});
