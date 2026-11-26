// The registry must never call something verified on evidence weaker than an executed check.
import { describe, expect, test } from "bun:test";
import { buildRegistry } from "../scripts/registry.ts";

describe("registry (from the committed probe results)", () => {
  const { entries } = buildRegistry();
  const get = (n: string) => entries.find((e) => e.name === n)!;

  test("every documented method has exactly one status", () => {
    expect(entries.length).toBeGreaterThanOrEqual(410);
    for (const e of entries) expect(typeof e.status).toBe("string");
  });

  test("nothing is VERIFIED_ON_FREE without having executed", () => {
    for (const e of entries.filter((x) => x.status === "VERIFIED_ON_FREE")) {
      expect(e.executed).toBe(true);
      expect(e.tests.length).toBeGreaterThan(0);
    }
  });

  test("PRESENT_ONLY never claims execution", () => {
    for (const e of entries.filter((x) => x.status === "PRESENT_ONLY")) expect(e.executed).toBe(false);
  });

  test("ImportMedia is verified but flagged partial: the canonical dict form fails on Free", () => {
    const e = get("MediaPool.ImportMedia");
    expect(e.status).toBe("VERIFIED_ON_FREE");
    expect(e.partial).toBe(true);
  });

  test("measured hazards are attached to their API", () => {
    expect(get("ProjectManager.DeleteProject").notes.join(" ")).toMatch(/crashed Resolve/);
  });

  test("deliberately untested calls carry a reason", () => {
    const q = get("Resolve.Quit");
    expect(q.status).toBe("NOT_TESTED");
    expect(q.notes.join(" ")).toMatch(/UNSAFE/);
  });
});
