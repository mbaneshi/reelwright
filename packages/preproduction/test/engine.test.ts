import { expect, test } from "bun:test";
import { advance, approve, edit, pick, regenerate, stageView, startRun } from "../engine";
import { MemoryStore } from "../store/memory";
import type { Runner, Stage } from "../types";

const bi = (s: string) => ({ en: s, fa: `${s} fa` });
const angle = (i: number) => ({ title: `Angle ${i}`, audience: "builders", promise: "finish", hook: "Your project died", whyNow: "now", formatFit: "reel" });
const research = { facts: [1, 2, 3].map((i) => ({ id: `f${i}`, claim: `claim ${i}`, source: `https://x.test/${i}`, confidence: "high" })), examples: [], alreadyPosted: [], gaps: [] };
const brief = { audience: "builders", message: "scope kills projects", tone: "direct", cta: "save", brandRules: [], formats: ["reel", "carousel", "post"] };
const script = () => ({
  hook: bi("hook"),
  carousel: { slides: Array.from({ length: 5 }, (_, i) => ({ title: bi(`t${i}`), body: bi(`b${i}`), factIds: ["f1"] })) },
  reel: { beats: [{ startSec: 0, durationSec: 20, text: bi("x"), visualIntent: "a desk lamp", factIds: ["f2"] }] },
  post: { headline: bi("h") }, caption: bi("c"), hashtags: { en: ["#a"], fa: ["#ب"] }, altText: bi("a"),
});
const shots = { shots: [{ shotId: "reel-01", format: "reel", index: 0, startSec: 0, durationSec: 20, aspect: "9:16", visual: { type: "image", description: "a desk lamp" }, overlay: bi("x") }] };
const steps = { shots: [{ shotId: "reel-01", steps: ["image", "overlay"] }], set: { reel: ["stitch", "export"], carousel: [], post: [] } };
const references = {
  format: "carousel",
  items: Array.from({ length: 6 }, (_, i) => ({ source: `https://ref.test/${i}`, platform: "instagram", hook: `hook ${i}`, device: "big number", whyItWorks: "it opens a gap" })),
  patterns: ["one idea per slide", "question hook", "source in small mono"],
};
const devices = ["title-hook", "myth-vs-fact", "comparison-grid", "checklist", "cta-card"] as const;
const jobs = ["hook", "tension", "proof", "how", "cta"] as const;
const NAMES = ["one", "two", "three", "four", "five"];
const storyboard = {
  format: "carousel", aspect: "4:5", concept: "Scope, not motivation, kills side projects", chip: "intro",
  slides: devices.map((device, index) => ({ index, job: jobs[index], device, copy: { en: { head: `Slide ${NAMES[index]}` }, fa: { head: `اسلاید ${NAMES[index]}` } }, factIds: [] })),
  caption: { en: "Save this.", fa: "ذخیره کن." },
  hashtags: { en: ["#a", "#b", "#c"], fa: ["#الف", "#ب", "#پ"] },
};
const score = { score: 4, reason: "solid on slide 1" };
const critique = {
  scores: { hook: score, concept: score, flow: score, evidence: score, brand: score, clarity: score },
  issues: [],
  verdict: "pass",
};

/** Fake llm runner: returns canned output per stage key; counts calls. */
function fakeLlm(over: Record<string, unknown | (() => unknown)> = {}) {
  const calls: string[] = [];
  const canned: Record<string, unknown> = {
    angles: { candidates: [1, 2, 3, 4].map(angle) },
    research, brief,
    script: { candidates: [script(), script(), script()] },
    references, storyboard, critique,
    shot_list: shots, step_map: steps,
  };
  const runner: Runner = {
    async produce(stage: Stage) {
      calls.push(stage.key);
      const v = stage.key in over ? over[stage.key] : canned[stage.key];
      return { raw: typeof v === "function" ? (v as () => unknown)() : v, producedBy: { runner: "llm", backend: "fake" } };
    },
  };
  return { runner, calls };
}

async function setup(over?: Record<string, unknown | (() => unknown)>) {
  const store = new MemoryStore();
  const llm = fakeLlm(over);
  const deps = { store, runners: { llm: llm.runner } };
  const run = await startRun({ recipe: "instagram_set", seed: { idea: { text: "Why side projects die in week 2" } } }, deps);
  return { store, deps, run, calls: llm.calls };
}

test("startRun seeds the idea and titles the run", async () => {
  const { run, store } = await setup();
  expect(run.title).toBe("Why side projects die in week 2");
  expect((await store.currentDoc(run.id, "idea"))!.approved).toBe(true);
});

test("advance stops at the angles pick, then continues after pick to the script pick", async () => {
  const { run, deps, calls } = await setup();
  let r = await advance(run.id, deps);
  expect(r.status).toBe("awaiting_approval");
  expect(r.stage).toBe("angles");
  await pick(run.id, "angles", 2, deps);
  r = await advance(run.id, deps);
  expect(calls).toEqual(["angles", "research", "brief", "script"]);
  expect(r.stage).toBe("script");
  await pick(run.id, "script", 0, deps);
  r = await advance(run.id, deps);
  // the critic runs before the owner's approval: the run waits on the critique
  expect(r.status).toBe("awaiting_approval");
  expect(r.stage).toBe("critique");
  expect(calls).toEqual(["angles", "research", "brief", "script", "references", "storyboard", "critique"]);
  await approve(run.id, "critique", deps);
  r = await advance(run.id, deps);
  expect(r.status).toBe("done");
  expect(calls).toEqual(["angles", "research", "brief", "script", "references", "storyboard", "critique", "shot_list", "step_map"]);
});

test("downstream stages receive the picked candidate, not the whole fan-out", async () => {
  const seen: unknown[] = [];
  const store = new MemoryStore();
  const base = fakeLlm();
  const runner: Runner = { async produce(stage, inputs, ctx) { if (stage.key === "research") seen.push(inputs.byStage.angles); return base.runner.produce(stage, inputs, ctx); } };
  const deps = { store, runners: { llm: runner } };
  const run = await startRun({ recipe: "instagram_set", seed: { idea: { text: "idea text" } } }, deps);
  await advance(run.id, deps);
  await pick(run.id, "angles", 1, deps);
  await advance(run.id, deps);
  expect(seen[0]).toEqual(angle(2));
});

test("a stage that fails validation twice marks the run failed and keeps the raw output", async () => {
  const { run, deps, calls } = await setup({ angles: { candidates: [{ title: "x" }] } });
  const r = await advance(run.id, deps);
  expect(r.status).toBe("failed");
  expect(calls).toEqual(["angles", "angles"]); // one retry
  expect(r.error).toContain("angles");
  expect(r.error).toContain('"title":"x"');
});

test("thin research forces the next stage's gate to approve", async () => {
  const { run, deps, store } = await setup({ research: { ...research, facts: research.facts.slice(0, 1) } });
  await advance(run.id, deps);
  await pick(run.id, "angles", 0, deps);
  const r = await advance(run.id, deps);
  expect(r.stage).toBe("brief");
  expect(r.status).toBe("awaiting_approval");
  expect((await store.currentDoc(run.id, "research"))!.flags).toEqual(["thin_research"]);
  await approve(run.id, "brief", deps);
  expect((await advance(run.id, deps)).stage).toBe("script");
});

test("edit marks downstream stale and advance regenerates it", async () => {
  const { run, deps, store, calls } = await setup();
  await advance(run.id, deps);
  await pick(run.id, "angles", 0, deps);
  await advance(run.id, deps);
  await pick(run.id, "script", 0, deps);
  await advance(run.id, deps);
  await edit(run.id, "brief", { ...brief, message: "a sharper message" }, deps);
  expect((await store.currentDoc(run.id, "script"))!.stale).toBe(true);
  const r = await advance(run.id, deps);
  expect(r.stage).toBe("script"); // regenerated, waiting for a new pick
  expect(calls.filter((c) => c === "script").length).toBe(2);
  expect(calls.filter((c) => c === "brief").length).toBe(1); // edited, not regenerated
});

test("regenerate passes the note to the runner and makes a new version", async () => {
  const notes: (string | undefined)[] = [];
  const store = new MemoryStore();
  const base = fakeLlm();
  const runner: Runner = { async produce(stage, inputs, ctx) { if (stage.key === "angles") notes.push(ctx.note); return base.runner.produce(stage, inputs, ctx); } };
  const deps = { store, runners: { llm: runner } };
  const run = await startRun({ recipe: "instagram_set", seed: { idea: { text: "idea text" } } }, deps);
  await advance(run.id, deps);
  await regenerate(run.id, "angles", "more contrarian", deps);
  expect(notes).toEqual([undefined, "more contrarian"]);
  expect((await store.currentDoc(run.id, "angles"))!.version).toBe(2);
});

test("advance is a no-op while another advance holds the run", async () => {
  const { run, deps, store, calls } = await setup();
  await store.tryLock(run.id);
  const r = await advance(run.id, deps);
  expect(r.status).toBe("running");
  expect(calls).toEqual([]);
});

test("a recipe with a stage swapped to human waits for the person; edit fills it", async () => {
  const store = new MemoryStore();
  const llm = fakeLlm();
  const deps = { store, runners: { llm: llm.runner } };
  const run = await startRun({ recipe: "instagram_set", seed: { idea: { text: "idea text" } }, overrides: { runner: { brief: { type: "human" } } } }, deps);
  await advance(run.id, deps);
  await pick(run.id, "angles", 0, deps);
  let r = await advance(run.id, deps);
  expect(r.stage).toBe("brief");
  expect(r.status).toBe("awaiting_approval");
  expect(llm.calls).not.toContain("brief");
  await edit(run.id, "brief", brief, deps);
  r = await advance(run.id, deps);
  expect(r.stage).toBe("script");
});

test("stageView reports each stage's doc, effective gate and settled state", async () => {
  const { run, deps } = await setup();
  await advance(run.id, deps);
  const v = await stageView(run.id, deps);
  expect(v.stages.map((s) => [s.stage.key, s.settled])).toEqual([
    ["idea", true], ["angles", false], ["research", false], ["brief", false], ["script", false], ["references", false], ["storyboard", false], ["critique", false], ["shot_list", false], ["step_map", false],
  ]);
});

test("regenerate on an unknown stage throws without touching the run", async () => {
  const { run, deps, store } = await setup();
  await advance(run.id, deps);
  await expect(regenerate(run.id, "nope", undefined, deps)).rejects.toThrow('run has no stage "nope"');
  expect((await store.getRun(run.id))!.status).toBe("awaiting_approval");
});

test("pick/approve/edit are rejected while the run is running", async () => {
  const { run, deps, store } = await setup();
  await advance(run.id, deps);
  await store.tryLock(run.id);
  const busy = "run is busy; try again when the current stage finishes";
  await expect(pick(run.id, "angles", 0, deps)).rejects.toThrow(busy);
  await expect(approve(run.id, "angles", deps)).rejects.toThrow(busy);
  const v = (await store.currentDoc(run.id, "angles"))!.version;
  await expect(edit(run.id, "angles", angle(9), deps)).rejects.toThrow(busy);
  expect((await store.currentDoc(run.id, "angles"))!.version).toBe(v);
});

test("pick rejects non-integer indexes", async () => {
  const { run, deps } = await setup();
  await advance(run.id, deps);
  await expect(pick(run.id, "angles", 1.5, deps)).rejects.toThrow('no candidate 1.5 in "angles"');
  await expect(pick(run.id, "angles", NaN, deps)).rejects.toThrow('no candidate NaN in "angles"');
});

test("a successful retry after a failure clears the stale error", async () => {
  let broken = true;
  const { run, deps } = await setup({ angles: () => (broken ? { candidates: [{ title: "x" }] } : { candidates: [1, 2, 3, 4].map(angle) }) });
  const failed = await advance(run.id, deps);
  expect(failed.status).toBe("failed");
  expect(failed.error).toBeTruthy();
  broken = false;
  const ok = await advance(run.id, deps);
  expect(ok.status).toBe("awaiting_approval");
  expect(ok.error).toBeNull();
});

// ── #177: maker↔critic revision loop ──────────────────────────────────────────
const revise = { ...critique, scores: { ...critique.scores, hook: { score: 2, reason: "slide 0 is a topic label" } }, issues: [{ slide: 0, severity: "block", problem: "no hook", fix: "open with the reader's stake" }], verdict: "revise" };

/** Like fakeLlm, but records the revision note each storyboard call received. */
function notingLlm(critiques: unknown[]) {
  const calls: string[] = [];
  const notes: (string | undefined)[] = [];
  const base = fakeLlm().runner;
  let c = 0;
  const runner: Runner = {
    async produce(stage, inputs, ctx) {
      calls.push(stage.key);
      if (stage.key === "storyboard") notes.push(ctx.note);
      if (stage.key === "critique") return { raw: critiques[Math.min(c++, critiques.length - 1)], producedBy: { runner: "llm", backend: "fake" } };
      return base.produce(stage, inputs, ctx);
    },
  };
  return { runner, calls, notes };
}

async function toCritique(critiques: unknown[]) {
  const store = new MemoryStore();
  const llm = notingLlm(critiques);
  const deps = { store, runners: { llm: llm.runner } };
  const run = await startRun({ recipe: "instagram_set", seed: { idea: { text: "Why side projects die in week 2" } } }, deps);
  await advance(run.id, deps);
  await pick(run.id, "angles", 0, deps);
  await advance(run.id, deps);
  await pick(run.id, "script", 0, deps);
  const r = await advance(run.id, deps);
  return { r, llm, store, run };
}

test("a revise verdict regenerates the storyboard with the critic's note, then re-critiques; a pass stops the loop", async () => {
  const { r, llm } = await toCritique([revise, critique]);
  expect(r.stage).toBe("critique");
  expect(r.status).toBe("awaiting_approval");
  expect(llm.calls.filter((k) => k === "storyboard")).toHaveLength(2);
  expect(llm.calls.filter((k) => k === "critique")).toHaveLength(2);
  expect(llm.notes[0]).toBeUndefined();
  expect(llm.notes[1]).toContain('critic returned "revise"');
  expect(llm.notes[1]).toContain("open with the reader's stake");
});

test("the loop stops after maxRounds (2) and leaves the last critique, flagged, at the owner's approve gate", async () => {
  const { r, llm, store, run } = await toCritique([revise]);
  expect(llm.calls.filter((k) => k === "storyboard")).toHaveLength(3); // first try + 2 revisions
  expect(llm.calls.filter((k) => k === "critique")).toHaveLength(3);
  expect(r.stage).toBe("critique");
  expect(r.status).toBe("awaiting_approval");
  const d = (await store.currentDoc(run.id, "critique"))!;
  expect((d.doc as { verdict: string }).verdict).toBe("revise");
  expect(d.flags).toContain("critic_revise");
});

test("a critic note on a pass is null, so a passing first critique costs no extra calls", async () => {
  const { llm } = await toCritique([critique]);
  expect(llm.calls.filter((k) => k === "storyboard")).toHaveLength(1);
  expect(llm.calls.filter((k) => k === "critique")).toHaveLength(1);
});
