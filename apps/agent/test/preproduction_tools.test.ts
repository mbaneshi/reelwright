import { expect, test } from "bun:test";
import { cliPath } from "../adapters/preproduction-spawn";
import { CALL } from "./fixtures";

// Importing a tool module loads @reelwright/db, which throws without DATABASE_URL.
const hasDb = Boolean(process.env.DATABASE_URL);

test.skipIf(!hasDb)("the four tools load with descriptions and input schemas", async () => {
  for (const name of ["start_preproduction", "advance_run", "regenerate_stage", "run_status"]) {
    const { default: tool } = await import(`../agent/tools/${name}`);
    expect(typeof (tool as any).description).toBe("string");
    expect((tool as any).inputSchema).toBeDefined();
  }
});

test("the spawn helper points at the package CLI", () => {
  expect(cliPath()).toMatch(/packages\/preproduction\/cli\.ts$/);
});

test.skipIf(!hasDb)("regenerate_stage rejects flag-like stage names", async () => {
  const { default: tool } = await import("../agent/tools/regenerate_stage");
  const schema = (tool as any).inputSchema;
  const runId = "5b1f0c3e-8a4d-4e6b-9c2a-0d7e1f3a5b9c";
  expect(schema.safeParse({ runId, stage: "--force" }).success).toBe(false);
  expect(schema.safeParse({ runId, stage: "shot_list" }).success).toBe(true);
});

test.skipIf(!hasDb)("advance_run on a missing run does not spawn", async () => {
  const { default: tool } = await import("../agent/tools/advance_run");
  const r = await (tool as any).execute({ runId: "00000000-0000-0000-0000-0000000000ff" }, CALL);
  expect(r.started).toBe(false);
  expect(r.error).toContain("no such run");
});
