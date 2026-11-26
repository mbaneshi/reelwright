import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildPrompt, defaultRunners, humanRunner, llmRunner, registerRunner, registerToolRunner, toolRunner } from "../runners";
import { SKILLS_DIR, loadSkill } from "../skills";
import type { Backend, Stage } from "../types";

const inputs = { byStage: { idea: { text: "Why side projects die" } }, byKind: { idea: { text: "Why side projects die" } }, parentIds: ["d1"] };
const angles: Stage = { key: "angles", docKind: "angles", inputs: ["idea"], runner: { type: "llm", prompt: "angles", backend: "fake" }, fanout: { n: 4, pick: "human" }, gate: "approve" };

test("buildPrompt includes the stage prompt, inputs, the JSON schema, the note and previous errors", () => {
  const p = buildPrompt(angles, inputs, { note: "make them punchier", errors: ["candidates: expected 4"] });
  expect(p).toContain("Why side projects die");
  expect(p).toContain('"candidates"');
  expect(p).toContain("make them punchier");
  expect(p).toContain("candidates: expected 4");
  expect(p).toMatch(/angle/i);
});

test("llm runner calls the stage's backend with the stage's tools and returns parsed JSON", async () => {
  let seen: any;
  const fake: Backend = { name: "fake", model: "fake-1", complete: async (req) => ((seen = req), '```json\n{"candidates":[]}\n```') };
  const out = await llmRunner({ backendFor: () => fake }).produce(
    { ...angles, runner: { type: "llm", prompt: "angles", backend: "fake", tools: ["WebSearch"] } }, inputs, {},
  );
  expect(out.raw).toEqual({ candidates: [] });
  expect(out.producedBy).toEqual({ runner: "llm", backend: "fake", model: "fake-1", prompt: "angles.v1" });
  expect(seen.tools).toEqual(["WebSearch"]);
});

test("human runner returns a placeholder", async () => {
  const out = await humanRunner.produce({ ...angles, runner: { type: "human" } }, inputs, {});
  expect(out.raw).toBeNull();
  expect(out.producedBy.runner).toBe("human");
});

test("tool runner calls a registered tool and errors clearly for an unknown one", async () => {
  registerToolRunner("echo", async (i) => ({ text: (i.byStage.idea as any).text }));
  const out = await toolRunner.produce({ ...angles, runner: { type: "tool", name: "echo" } }, inputs, {});
  expect(out.raw).toEqual({ text: "Why side projects die" });
  await expect(toolRunner.produce({ ...angles, runner: { type: "tool", name: "missing" } }, inputs, {})).rejects.toThrow('no tool runner registered as "missing"');
});

test("loadSkill returns the SKILL.md body without frontmatter", () => {
  const dir = mkdtempSync(join(tmpdir(), "skills-"));
  mkdirSync(join(dir, "demo"));
  writeFileSync(join(dir, "demo", "SKILL.md"), "---\nname: demo\ndescription: x\n---\n\n# Demo\nUse gold.\n");
  expect(loadSkill("demo", dir)).toBe("# Demo\nUse gold.");
});

test("loadSkill names the skill and the path when it is missing", () => {
  const dir = mkdtempSync(join(tmpdir(), "skills-"));
  expect(() => loadSkill("nope", dir)).toThrow(/unknown skill "nope".*nope[\/\\]SKILL\.md/);
});

function skillDir(name: string, body: string) {
  const dir = mkdtempSync(join(tmpdir(), "skills-"));
  mkdirSync(join(dir, name));
  writeFileSync(join(dir, name, "SKILL.md"), `---\nname: ${name}\n---\n${body}\n`);
  return dir;
}
function withOverlay<T>(value: string | undefined, fn: () => T): T {
  const prev = process.env.REELWRIGHT_SKILLS_DIR;
  if (value === undefined) delete process.env.REELWRIGHT_SKILLS_DIR; else process.env.REELWRIGHT_SKILLS_DIR = value;
  try { return fn(); } finally { if (prev === undefined) delete process.env.REELWRIGHT_SKILLS_DIR; else process.env.REELWRIGHT_SKILLS_DIR = prev; }
}

test("loadSkill finds a skill in a REELWRIGHT_SKILLS_DIR overlay", () => {
  const dir = skillDir("only-in-overlay", "overlay body");
  expect(withOverlay(dir, () => loadSkill("only-in-overlay"))).toBe("overlay body");
});

test("overlay dirs are searched in order, colon-separated, before the bundled dir", () => {
  const a = skillDir("shared", "from a"), b = skillDir("shared", "from b");
  expect(withOverlay(`${a}:${b}`, () => loadSkill("shared"))).toBe("from a");
  expect(withOverlay(`${mkdtempSync(join(tmpdir(), "empty-"))}:${b}`, () => loadSkill("shared"))).toBe("from b");
});

test("an overlay wins over a bundled skill of the same name", () => {
  const bundled = existsSync(SKILLS_DIR) ? readdirSync(SKILLS_DIR).find((n) => existsSync(join(SKILLS_DIR, n, "SKILL.md"))) : undefined;
  if (!bundled) return; // a tree with no bundled skills has nothing to shadow
  const dir = skillDir(bundled, "shadowed");
  expect(withOverlay(dir, () => loadSkill(bundled))).toBe("shadowed");
});

test("a missing skill lists every place searched and says how to supply it", () => {
  const dir = mkdtempSync(join(tmpdir(), "empty-"));
  expect(() => withOverlay(dir, () => loadSkill("nowhere"))).toThrow(/unknown skill "nowhere".*REELWRIGHT_SKILLS_DIR/s);
  try { withOverlay(dir, () => loadSkill("nowhere")); } catch (e) {
    expect(String(e)).toContain(join(dir, "nowhere", "SKILL.md"));
    expect(String(e)).toContain(join(SKILLS_DIR, "nowhere", "SKILL.md"));
  }
});

test("buildPrompt fails clearly for a stage that names a missing skill", () => {
  const stage: Stage = { ...angles, runner: { type: "llm", prompt: "angles", backend: "fake", skills: ["definitely-missing"] } };
  expect(() => buildPrompt(stage, inputs, {})).toThrow('unknown skill "definitely-missing"');
});

test("a stored plan's llm spec with no skills field still builds a prompt", () => {
  const p = buildPrompt({ ...angles, runner: { type: "llm", prompt: "angles", backend: "fake" } }, inputs, {});
  expect(p).not.toContain("## Skill:");
});

test("registerRunner adds a runner type without touching the engine", async () => {
  registerRunner("echo2", { produce: async () => ({ raw: { ok: true }, producedBy: { runner: "echo2" } }) });
  const r = defaultRunners();
  expect(Object.keys(r)).toEqual(expect.arrayContaining(["llm", "human", "tool", "echo2"]));
  expect((await r.echo2.produce(angles, inputs, {})).raw).toEqual({ ok: true });
});
