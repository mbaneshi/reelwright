import { expect, test } from "bun:test";
import { buildPrompt } from "../runners";
import { getRecipe, listRecipes, resolvePlan } from "../recipes";

test("instagram_set is registered with ten stages in order", () => {
  expect(getRecipe("instagram_set").stages.map((s) => s.key)).toEqual(
    ["idea", "angles", "research", "brief", "script", "references", "storyboard", "critique", "shot_list", "step_map"],
  );
  expect(listRecipes().map((r) => r.key)).toContain("instagram_set");
});

test("unknown recipe throws", () => {
  expect(() => getRecipe("nope")).toThrow('unknown recipe "nope"');
});

test("resolvePlan snapshots a copy; mutating it does not change the recipe", () => {
  const plan = resolvePlan("instagram_set");
  plan.stages[1].gate = "auto";
  expect(getRecipe("instagram_set").stages[1].gate).toBe("approve");
});

test("overrides: skip, swap runner, change gate", () => {
  const plan = resolvePlan("instagram_set", {
    skip: ["brief"],
    runner: { research: { type: "human" } },
    gate: { script: "auto" },
  });
  expect(plan.stages.map((s) => s.key)).not.toContain("brief");
  expect(plan.stages.find((s) => s.key === "research")!.runner).toEqual({ type: "human" });
  expect(plan.stages.find((s) => s.key === "script")!.gate).toBe("auto");
  // a stage whose input was skipped inherits the skipped stage's inputs
  expect(plan.stages.find((s) => s.key === "script")!.inputs).toEqual(["angles", "research", "research"].filter((v, i, a) => a.indexOf(v) === i));
});

test("overrides: insert a stage after another", () => {
  const plan = resolvePlan("instagram_set", {
    insert: [{ after: "brief", stage: { key: "brief_review", docKind: "brief", inputs: ["brief"], runner: { type: "human" }, gate: "approve" } }],
  });
  const keys = plan.stages.map((s) => s.key);
  expect(keys.indexOf("brief_review")).toBe(keys.indexOf("brief") + 1);
});

test("resolvePlan rejects a stage whose input is not an earlier stage", () => {
  expect(() =>
    resolvePlan("instagram_set", { insert: [{ after: "idea", stage: { key: "x", docKind: "brief", inputs: ["script"], runner: { type: "human" }, gate: "auto" } }] }),
  ).toThrow('stage "x" reads "script", which is not an earlier stage');
});

test("resolvePlan rejects an unknown document kind", () => {
  expect(() =>
    resolvePlan("instagram_set", { insert: [{ after: "idea", stage: { key: "x", docKind: "nope", inputs: [], runner: { type: "human" }, gate: "auto" } }] }),
  ).toThrow('unknown document kind "nope"');
});

test("resolvePlan rejects overrides that match no stage", () => {
  expect(() => resolvePlan("instagram_set", { skip: ["zzz"] })).toThrow('cannot skip "zzz": no such stage');
  expect(() => resolvePlan("instagram_set", { runner: { zzz: { type: "human" } } })).toThrow('cannot override runner of "zzz": no such stage');
  expect(() => resolvePlan("instagram_set", { gate: { zzz: "auto" } })).toThrow('cannot override gate of "zzz": no such stage');
  expect(() =>
    resolvePlan("instagram_set", { insert: [{ after: "zzz", stage: { key: "x", docKind: "brief", inputs: [], runner: { type: "human" }, gate: "auto" } }] }),
  ).toThrow('cannot insert after "zzz": no such stage');
});

test("resolvePlan rejects duplicate stage keys", () => {
  expect(() =>
    resolvePlan("instagram_set", { insert: [{ after: "idea", stage: { key: "brief", docKind: "brief", inputs: ["idea"], runner: { type: "human" }, gate: "auto" } }] }),
  ).toThrow('duplicate stage key "brief"');
});

test("storyboard and critique: critic runs before the owner's approval, both inline the brand skill", () => {
  const st = (k: string) => getRecipe("instagram_set").stages.find((s) => s.key === k)!;
  expect(st("storyboard").gate).toBe("auto");
  expect(st("storyboard").fanout).toBeUndefined();
  expect(st("critique").gate).toBe("approve");
  expect(st("critique").inputs).toEqual(["storyboard", "brief", "research"]);
  expect((st("storyboard").runner as any).skills).toEqual(["brand"]);
  expect((st("critique").runner as any).tools ?? []).toEqual([]);
});

test("skipping references leaves the storyboard reading brief, script and research", () => {
  const plan = resolvePlan("instagram_set", { skip: ["references"] });
  expect(plan.stages.find((s) => s.key === "storyboard")!.inputs.sort()).toEqual(["brief", "research", "script"]);
});

test("every llm stage's prompt file exists and builds", () => {
  for (const s of getRecipe("instagram_set").stages.filter((x) => x.runner.type === "llm")) {
    expect(() => buildPrompt(s, { byStage: {}, byKind: {}, parentIds: [] }, {})).not.toThrow();
  }
});

test("critique revises the storyboard at most twice; a revise target must be an earlier stage", () => {
  const c = getRecipe("instagram_set").stages.find((s) => s.key === "critique")!;
  expect(c.revise).toEqual({ target: "storyboard", maxRounds: 2 });
  expect(() => resolvePlan("instagram_set", {
    insert: [{ after: "idea", stage: { key: "early", docKind: "critique", inputs: [], runner: { type: "human" }, revise: { target: "storyboard", maxRounds: 1 }, gate: "auto" } }],
  })).toThrow('stage "early" revises "storyboard", which is not an earlier stage');
});
