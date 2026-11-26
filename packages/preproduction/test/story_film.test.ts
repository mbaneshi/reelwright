import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { advance, approve, pick, startRun } from "../engine";
import { validateDoc } from "../kinds";
import { getRecipe, resolvePlan, seedStage } from "../recipes";
import { buildPrompt } from "../runners";
import { SKILLS_DIR, loadSkill } from "../skills";
import { MemoryStore } from "../store/memory";
import type { Runner, RunnerContext, Stage } from "../types";

// The story_film stages inline a creative-realm constitution skill. That content is private, so these tests
// supply a stub through the REELWRIGHT_SKILLS_DIR overlay (#420) and exercise the mechanism, not the text.
const MARKER = "STUB-CONSTITUTION-MARKER";
let prevSkillsDir: string | undefined;
beforeAll(() => {
  const overlay = mkdtempSync(join(tmpdir(), "rw-skills-"));
  mkdirSync(join(overlay, "istoryforge"));
  writeFileSync(join(overlay, "istoryforge", "SKILL.md"), `---\nname: istoryforge\n---\n\n${MARKER}\n`);
  prevSkillsDir = process.env.REELWRIGHT_SKILLS_DIR;
  process.env.REELWRIGHT_SKILLS_DIR = overlay;
});
afterAll(() => {
  if (prevSkillsDir === undefined) delete process.env.REELWRIGHT_SKILLS_DIR;
  else process.env.REELWRIGHT_SKILLS_DIR = prevSkillsDir;
});

// Fixtures: one coherent, flag-free story_film run (IStoryForge lane, d-020).
const bi = (s: string) => ({ en: s, fa: `${s} fa` });
const fa = (n: number) => Array.from({ length: n }, () => "کلمه").join(" ");
const en = (n: number) => Array.from({ length: n }, () => "word").join(" ");

const candidate = (i: number) => ({
  title: `Physarum ${i}`,
  phenomenon: "A brainless slime mould avoids its own trail",
  whatHappened: "Plasmodia avoided agar they had already covered",
  primarySource: { citation: "Reid et al. 2012, PNAS", url: "https://doi.org/10.1073/pnas.1215037109" },
  surprise: "Memory without a brain",
  mechanism: "Extracellular slime marks explored ground",
  businessMechanism: "Organisations that externalise memory into their environment",
  visualPotential: { whatWeCanShow: ["time-lapse growth", "a U-shaped trap", "slime trail"], ownCaptureOpening: "our own petri dish", canRecreate: "yes, a kitchen-table demonstration", licensableBroll: "partial", score: 4 },
  storyPotential: 4,
  truthRisk: "Do not call it conscious memory",
});
const claim = (i: number, over: Record<string, unknown> = {}) => ({
  id: `c${i}`, text: `claim ${i} text`, kind: "fact", confidence: "high",
  source: { title: "Reid 2012", url: "https://doi.org/10.1073/pnas.1215037109", tier: "primary" },
  boundary: "not conscious memory", replication: "not-applicable", ...over,
});
const layer = (ids: string[] = []) => ({ findings: ids.length ? ["a finding"] : [], claimIds: ids });
const research = {
  claims: [claim(1), claim(2), claim(3)],
  layers: { facts: layer(["c1", "c2"]), psychology: layer(), behaviour: layer(), behaviouralEconomics: layer(), mechanism: layer(["c3"]), pattern: layer(), connection: layer(), businessRelevance: layer() },
  gaps: ["psychology does not apply"],
};
const verification = {
  verdicts: ["c1", "c2", "c3"].map((id) => ({ claimId: id, verdict: "verified", boundary: "within the paper's setup", note: "matches the paper" })),
  summary: "All three claims hold within the paper's setup",
};
const beats = [
  { id: "b1", type: "hook", purpose: "reverse the familiar", emotion: "surprise", claimIds: ["c1"] },
  { id: "b2", type: "rehook", purpose: "renew curiosity", emotion: "curiosity", claimIds: [] },
  { id: "b3", type: "reveal", purpose: "show the mechanism", emotion: "awe", claimIds: ["c3"] },
  { id: "b4", type: "meaning", purpose: "self-recognition", emotion: "recognition", claimIds: [] },
  { id: "b5", type: "outro", purpose: "music and sign-off", emotion: "warmth", claimIds: [] },
];
const story = {
  questions: {
    whyThisStory: "Business owners rebuild memory every Monday",
    whatIsInteresting: "Memory without a brain",
    mechanismRevealed: "Externalised memory lets simple systems act smart",
    howTheViewerFeelsIt: "Watch the trail form, then watch it steer",
    showNotTell: ["the trail", "the trap"],
    whereWeCut: ["on the first retreat", "on the escape"],
  },
  premise: "A slime mould remembers without a brain",
  tension: "How can something brainless avoid its past?",
  reveal: "It writes its memory into the ground",
  meaning: "Smart systems store memory outside the head",
  meaningLine: "Your team's memory is the trail you leave.",
  beats,
};
const script = () => ({
  title: bi("The brainless memory"),
  lines: ["b1", "b2", "b3", "b4"].map((beatId) => ({ beatId, fa: fa(50), en: en(45) })),
  signOff: bi("I'm Mehdi"),
});
const JOBS = ["direct-attention", "prove", "explain", "emotion", "metaphor", "memory"] as const;
const shot = (i: number, over: Record<string, unknown> = {}) => ({
  shotId: `s${i}`,
  beatId: ["b1", "b2", "b3", "b3", "b4", "b4"][i - 1] ?? "b4",
  narrativeJob: JOBS[(i - 1) % JOBS.length],
  informationJob: `the viewer learns thing ${i}`,
  visualJob: `the image shows step ${i}`,
  evidence: JOBS[(i - 1) % JOBS.length] === "prove" ? ["c1"] : [],
  source: { strategy: "own-capture", licence: "owned" },
  durationSec: { fa: 12, en: 12 },
  cutLogic: "cut on the reveal",
  caption: bi(`caption ${i}`),
  attentionHypothesis: `holds through shot ${i}`,
  ...over,
});
const shotList = (over: Partial<{ shots: unknown[] }> = {}) => ({ shots: [1, 2, 3, 4, 5, 6].map((i) => shot(i)), outro: { enabled: true, notes: "music recap" }, ...over });
const art = {
  look: "mbaneshi", visualLanguage: "the trail is the memory",
  palette: [{ role: "ground", colour: "#1a1a1a" }, { role: "trail", colour: "#d4a017" }],
  gradeByBeat: [{ beatId: "b1", grade: "warm", why: "curiosity" }],
  typography: "Vazirmatn bold", captionStyle: "bottom, white on grey", motion: "slow push-ins",
  sound: "quiet room tone", music: "sparse piano", references: [],
};
const fscore = { score: 4, reason: "solid on s1" };
const critique = (over: Record<string, unknown> = {}) => ({
  scores: { hook: fscore, curiosity: fscore, payoff: fscore, truth: fscore, showNotTell: fscore, astonishment: fscore, businessAuthenticity: fscore, cognitiveLoad: fscore, ...over },
  issues: [],
  verdict: "pass",
});
const editPlan = {
  pacing: [{ beatId: "b1", tempo: "fast", why: "hook" }, { beatId: "b3", tempo: "slow", why: "let the reveal land" }],
  silences: [{ beatId: "b3", why: "before the reveal" }],
  music: "piano under, swells at b4", voiceMix: "voice -6 dB over music", loudnessLufs: -14, captionRules: "one phrase per caption",
};
const inputs = { story_research: research, verification, story };

test("story_film is registered, in the istoryforge lane, and resolves", () => {
  const r = getRecipe("story_film");
  expect(r.lane).toBe("istoryforge");
  expect(r.stages.map((s) => s.key)).toEqual(["mission", "candidates", "research", "verification", "story", "script", "art_direction", "shot_list", "critique", "edit_plan"]);
  const plan = resolvePlan("story_film");
  expect(plan.lane).toBe("istoryforge");
  expect(resolvePlan("instagram_set").lane).toBeUndefined();
});

test("seedStage finds each recipe's human idea stage", () => {
  expect(seedStage("story_film")).toBe("mission");
  expect(seedStage("instagram_set")).toBe("idea");
});

test("every story_film LLM stage loads its prompt and inlines the constitution", () => {
  const ctx = { byStage: {}, byKind: {}, parentIds: [] };
  for (const s of resolvePlan("story_film").stages.filter((x) => x.runner.type === "llm")) {
    const p = buildPrompt(s, ctx, {});
    expect(p).toContain("## Skill: istoryforge");
    expect(p).toContain(MARKER);
  }
});

// Content-integrity check on the private skill file, so it runs only where that file exists (the owner's repo).
test.skipIf(!existsSync(join(SKILLS_DIR, "istoryforge", "SKILL.md")))("the vendored constitution carries all twelve principles", () => {
  const c = loadSkill("istoryforge", SKILLS_DIR);
  for (const p of ["Truth before story", "Understanding before explanation", "Mechanism before lesson", "Story before script", "Show before tell", "Every asset has a narrative job", "Every cut has a reason", "Pacing is attention architecture", "Business relevance must be authentic", "Astonishment is a quality requirement", "Attention is measured, not assumed", "The audience response feeds the next story"]) {
    expect(c).toContain(p);
  }
});

test("candidate: low visual potential and no business mechanism are flagged, not rejected", () => {
  const r = validateDoc("story_candidate", { ...candidate(1), businessMechanism: null, visualPotential: { ...candidate(1).visualPotential, score: 2 } }, {});
  expect(r.ok && r.flags).toEqual(["low_visual_potential", "no_business_mechanism"]);
  expect(validateDoc("story_candidate", { ...candidate(1), visualPotential: { ...candidate(1).visualPotential, whatWeCanShow: ["one"] } }, {}).ok).toBe(false);
});

test("research: a tertiary source can't back a fact; layers cite real claims; behavioural replication is flagged", () => {
  const bad = validateDoc("story_research", { ...research, claims: [claim(1, { source: { ...claim(1).source, tier: "tertiary" } }), claim(2), claim(3)], layers: { ...research.layers, pattern: layer(["c9"]) } }, {});
  expect(bad.ok ? [] : bad.errors).toEqual(["layers.pattern cites c9, which is not a claim", "c1: a tertiary source can't back a fact on its own"]);
  const risky = validateDoc("story_research", { ...research, claims: [...research.claims, claim(4, { kind: "interpretation", replication: "unknown" })], layers: { ...research.layers, psychology: layer(["c4"]) } }, {});
  expect(risky.ok && risky.flags).toEqual(["replication_risk"]);
});

test("verification covers every claim; a rejection is flagged for the Truth gate", () => {
  const missing = validateDoc("verification", { ...verification, verdicts: verification.verdicts.slice(0, 2) }, inputs);
  expect(missing.ok ? [] : missing.errors).toEqual(["claim c3 has no verdict"]);
  const rejected = validateDoc("verification", { ...verification, verdicts: [...verification.verdicts.slice(0, 2), { ...verification.verdicts[2], verdict: "rejected" }] }, inputs);
  expect(rejected.ok && rejected.flags).toEqual(["claims_rejected"]);
});

test("story: hook first, only usable claims, and no mechanism is flagged instead of invented", () => {
  expect(validateDoc("story", story, inputs).ok).toBe(true);
  const rejectedC3 = { ...inputs, verification: { ...verification, verdicts: verification.verdicts.map((v) => (v.claimId === "c3" ? { ...v, verdict: "rejected" } : v)) } };
  const r = validateDoc("story", { ...story, beats: [beats[1], beats[0], ...beats.slice(2)] }, rejectedC3);
  expect(r.ok ? [] : r.errors).toEqual(["the first beat must be the hook", "b3 cites c3, which is not a verified claim"]);
  const none = validateDoc("story", { ...story, questions: { ...story.questions, mechanismRevealed: null } }, inputs);
  expect(none.ok && none.flags).toEqual(["no_mechanism"]);
});

test("film_script: every voiced beat has a line and both languages land in 60–90 s", () => {
  expect(validateDoc("film_script", script(), { story }).ok).toBe(true);
  const short = { ...script(), lines: ["b1", "b2", "b3", "b3"].map((beatId) => ({ beatId, fa: fa(10), en: en(45) })) };
  const r = validateDoc("film_script", short, { story });
  expect(r.ok ? [] : r.errors).toEqual(["beat b4 (meaning) has no narration", "fa narration runs ~13s at 180 words/min; it must be 60–90s"]);
});

test("film_shot_list: a valid plan passes", () => {
  expect(validateDoc("film_shot_list", shotList(), inputs)).toEqual({ ok: true, doc: shotList(), flags: [] });
});

test("film_shot_list: prove needs evidence, editorial-only is refused, generated shots carry no text", () => {
  const shots = shotList().shots as ReturnType<typeof shot>[];
  shots[1] = shot(2, { evidence: [] });
  shots[2] = shot(3, { source: { strategy: "archive", licence: "editorial-only" } });
  shots[3] = shot(4, { source: { strategy: "generated", licence: "owned" }, visualJob: "a headline that says memory" });
  const r = validateDoc("film_shot_list", shotList({ shots }), inputs);
  expect(r.ok ? [] : r.errors).toEqual([
    's2: a "prove" shot must cite the claim it proves',
    "s3: editorial-only footage is never used in branded content",
    's4: a generated shot asks for text ("a headline that says memory"); words go in the caption',
  ]);
});

test("film_shot_list: generic jobs, repeated information and a wrong length fail; an unknown licence is flagged", () => {
  const generic = [1, 2, 3, 4, 5, 6].map((i) => shot(i, { narrativeJob: "explain", evidence: [], informationJob: "how it works", durationSec: { fa: 5, en: 12 } }));
  const r = validateDoc("film_shot_list", shotList({ shots: generic }), inputs);
  expect(r.ok ? [] : r.errors).toEqual([
    '6 of 6 shots have the job "explain"; give each shot the job it really does',
    'informationJob "how it works" is repeated; each shot must add something specific',
    "the fa cut runs 30s before the outro; it must be 60–90s",
  ]);
  const unknown = shotList({ shots: [shot(1, { source: { strategy: "stock", licence: "unknown" } }), ...[2, 3, 4, 5, 6].map((i) => shot(i))] });
  const f = validateDoc("film_shot_list", unknown, inputs);
  expect(f.ok && f.flags).toEqual(["licence_unresolved"]);
});

test("film_critique: astonishment below 4 forces revise and the note asks for a new shot list", () => {
  const r = validateDoc("film_critique", critique({ astonishment: { score: 3, reason: "pleasant, not astonishing" } }), {});
  expect(r.ok && (r.doc as { verdict: string }).verdict).toBe("revise");
  expect(validateDoc("film_critique", critique(), {}).ok && true).toBe(true);
});

test("a story_film run goes mission → Pick → Truth → script pick → plan approval → done", async () => {
  const calls: string[] = [];
  const canned: Record<string, unknown> = {
    candidates: { candidates: [1, 2, 3].map(candidate) },
    research, verification, story,
    script: { candidates: [script(), script(), script()] },
    art_direction: art, shot_list: shotList(), critique: critique(), edit_plan: editPlan,
  };
  const langs = new Set<string | undefined>();
  const runner: Runner = { async produce(stage: Stage, _i, ctx: RunnerContext) { calls.push(stage.key); langs.add(ctx.language); return { raw: canned[stage.key], producedBy: { runner: "llm", backend: "fake" } }; } };
  const deps = { store: new MemoryStore(), runners: { llm: runner } };
  const run = await startRun({ recipe: "story_film", seed: { [seedStage("story_film")]: { text: "Physarum: memory without a brain" } } }, deps);
  expect(run.plan.lane).toBe("istoryforge");
  expect(run.plan.language).toBe("fa");

  let r = await advance(run.id, deps);
  expect([r.stage, r.status]).toEqual(["candidates", "awaiting_approval"]); // Pick
  await pick(run.id, "candidates", 0, deps);
  r = await advance(run.id, deps);
  expect([r.stage, r.status]).toEqual(["verification", "awaiting_approval"]); // Truth
  await approve(run.id, "verification", deps);
  r = await advance(run.id, deps);
  expect([r.stage, r.status]).toEqual(["script", "awaiting_approval"]);
  await pick(run.id, "script", 1, deps);
  r = await advance(run.id, deps);
  expect([r.stage, r.status]).toEqual(["critique", "awaiting_approval"]); // the plan, seen with its critique
  await approve(run.id, "critique", deps);
  r = await advance(run.id, deps);
  expect(r.status).toBe("done");
  expect(calls).toEqual(["candidates", "research", "verification", "story", "script", "art_direction", "shot_list", "critique", "edit_plan"]);
  expect([...langs]).toEqual(["fa"]); // every LLM stage was told the run's language
});

// #391: story_film writes its prose in Persian by default.
test("the plan carries language fa for story_film, none for instagram_set; a run may override it", () => {
  expect(getRecipe("story_film").language).toBe("fa");
  expect(resolvePlan("story_film").language).toBe("fa");
  expect(resolvePlan("story_film", {}, "en").language).toBe("en");
  expect(resolvePlan("instagram_set")).not.toHaveProperty("language");
  expect(() => resolvePlan("story_film", {}, "de" as never)).toThrow('unknown language "de"');
});

test("a rendered story_film prompt carries the language instruction; instagram_set prompts don't", () => {
  const ctx = { byStage: {}, byKind: {}, parentIds: [] };
  for (const s of resolvePlan("story_film").stages.filter((x) => x.runner.type === "llm")) {
    const p = buildPrompt(s, ctx, { language: "fa" });
    expect(p).toContain("## Language");
    expect(p).toContain("human-facing prose field");
    expect(p).toContain("in Persian (Farsi)");
    expect(p).toContain("JSON keys");
    expect(p.indexOf("## Language")).toBeLessThan(p.indexOf("## Output"));
  }
  const script = resolvePlan("story_film").stages.find((x) => x.key === "script")!;
  expect(buildPrompt(script, ctx, { language: "fa" })).toContain("`en` stays English, `fa` stays Persian");
  for (const s of resolvePlan("instagram_set").stages.filter((x) => x.runner.type === "llm")) {
    expect(buildPrompt(s, ctx, {})).not.toContain("## Language");
  }
});

test("language reaches the runner from the plan: override en, and an old plan without language stays English", async () => {
  const seen: (string | undefined)[] = [];
  const runner: Runner = { async produce(_s, _i, ctx) { seen.push(ctx.language); return { raw: { candidates: [1, 2, 3].map(candidate) }, producedBy: { runner: "llm", backend: "fake" } }; } };
  const store = new MemoryStore();
  const deps = { store, runners: { llm: runner } };
  const seed = { mission: { text: "Physarum" } };
  const en = await startRun({ recipe: "story_film", seed, language: "en" }, deps);
  expect(en.plan.language).toBe("en");
  await advance(en.id, deps);
  // A run started before #391: its stored plan has no language, so it keeps writing English mid-run.
  const { language: _drop, ...oldPlan } = resolvePlan("story_film");
  const old = await store.createRun({ title: "old", recipe: "story_film", plan: oldPlan });
  await store.insertDoc({ runId: old.id, stage: "mission", kind: "idea", doc: { text: "Physarum" }, selected: null, approved: true, stale: false, flags: [], parentIds: [], producedBy: { runner: "human" } });
  await advance(old.id, deps);
  expect(seen).toEqual(["en", undefined]);
});

test("Persian prose passes the story_film kinds", () => {
  const p = "کپک لجنی بدون مغز از مسیر قبلی خودش دوری می‌کند";
  expect(validateDoc("story_candidate", { ...candidate(1), title: "فیزاروم", phenomenon: p, whatHappened: p, surprise: "حافظه بدون مغز", mechanism: p, businessMechanism: p, truthRisk: "آگاهی نیست", visualPotential: { ...candidate(1).visualPotential, whatWeCanShow: ["رشد کپک", "تله‌ی U", "رد لجن"], ownCaptureOpening: "ظرف پتری خودمان", canRecreate: "بله، روی میز آشپزخانه" } }, {}).ok).toBe(true);
  const faShots = shotList().shots.map((x, i) => ({ ...(x as object), informationJob: `بیننده نکته‌ی ${i + 1} را می‌فهمد`, visualJob: "تصویر رد لجن را نشان می‌دهد", cutLogic: "برش روی آشکارسازی", attentionHypothesis: "توجه را تا آخر نگه می‌دارد" }));
  expect(validateDoc("film_shot_list", shotList({ shots: faShots }), inputs).ok).toBe(true);
});

test("film_shot_list: a generated shot that asks for text in Persian is refused, whole words only", () => {
  const ask = shotList({ shots: [shot(1, { source: { strategy: "generated", licence: "owned" }, visualJob: "تیتری که می‌گوید حافظه" }), ...[2, 3, 4, 5, 6].map((i) => shot(i))] });
  const r = validateDoc("film_shot_list", ask, inputs);
  expect(r.ok ? [] : r.errors).toEqual(['s1: a generated shot asks for text ("تیتری که می‌گوید حافظه"); words go in the caption']);
  const plural = shotList({ shots: [shot(1, { source: { strategy: "generated", licence: "owned" }, visualJob: "متن‌ها روی دیوار" }), ...[2, 3, 4, 5, 6].map((i) => shot(i))] });
  expect(validateDoc("film_shot_list", plural, inputs).ok).toBe(false);
  const fine = shotList({ shots: [shot(1, { source: { strategy: "generated", licence: "owned" }, visualJob: "نوری متناسب با رشد کپک" }), ...[2, 3, 4, 5, 6].map((i) => shot(i))] });
  expect(validateDoc("film_shot_list", fine, inputs).ok).toBe(true);
});
