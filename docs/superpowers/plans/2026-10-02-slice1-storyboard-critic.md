# Slice 1: Storyboard + Critic Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the text-only rungs of the verification ladder (references → storyboard → critique) to the pre-production engine, plus brand tokens and a brand skill. GEO Part 1 is eval case #1.

**Architecture:**
- Three new registry kinds plus three prompts, inserted after `script` in the `instagram_set` recipe.
- The runner type union becomes an open registry. The llm runner gains `skills` (SKILL.md bodies appended to the prompt).
- Brand tokens are published from the website repo and vendored as a snapshot next to a `brand-mbaneshi` skill.
- A standalone eval script runs the storyboard and critic on frozen GEO Part 1 inputs.

**Tech Stack:** Bun 1.3 (runtime + `bun test`; no tsc), TypeScript, zod 4.5.4, pnpm workspace, claude CLI backend.

**Spec:** `docs/superpowers/specs/2026-10-02-slice1-storyboard-critic-design.md`

## Global Constraints

- `bun test` (run in `packages/preproduction`) is the only gate. Never run or cite `tsc`.
- No new dependencies. Use `zod` (4.5.4), `node:fs`, `node:path` and `node:url` only.
- Resolve file paths with `join(dirname(fileURLToPath(import.meta.url)), …)`, never `new URL(dir, import.meta.url)` (Turbopack breaks on it; see `runners/llm.ts`).
- Brand values are exactly the ones in the spec §A JSON. Gold `#E5B53B` is the only text accent.
- Instagram hashtag policy: 3–5 per language. Full policy: instagram 3–5, linkedin 0–3, x 0–1, shorts 2–3, telegram 0.
- Device list (closed): `title-hook`, `big-stat`, `stat-vs-stat`, `comparison-grid`, `checklist`, `flow`, `ai-answer-card`, `myth-vs-fact`, `quote`, `cta-card`.
- Slide jobs (closed): `hook`, `tension`, `proof`, `reframe`, `how`, `recap`, `cta`.
- Chip names (closed): `intro`, `media`, `cut`, `edit`, `fusion`, `color`, `fairlight`, `deliver`, `menu`.
- The existing 65 tests must keep passing.
- End every commit message with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01PxqbsNkaH9QULBHphWKxrs
  ```
- Never run `npm`. Use `pnpm` / `bun`.

## Review Focus

1. Persian digits (`۳۵٪`) in storyboard copy with no `factIds` must fail the digit rule, exactly like Latin digits (Task 4 test).
2. A run that skips `references` via `PlanOverrides.skip` must still resolve the storyboard's inputs (Task 6 test).
3. A stage naming a skill that doesn't exist must fail with an error naming the skill and the path searched, not a bare ENOENT (Task 2 test).
4. A critique with `verdict: "pass"` but a `block` issue or a score ≤ 2 must fail validation (Task 5 test).
5. Plans already stored in the DB (llm specs with no `skills` field) must still run unchanged (Task 2 test).

---

### Task 1: Brand tokens in the website repo

**Repo:** `~/dc/mbaneshi-ir-site`. The controller creates the issue and worktree; the implementer works in the worktree path it's given. This task is independent of Tasks 2–7.

**Files:**
- Create: `public/brand/tokens.json`
- Create: `scripts/check-tokens.mjs`

**Interfaces:**
- Produces: `https://mbaneshi.ir/brand/tokens.json` (after release), with the shape below. Task 3 vendors the same file byte-for-byte.

- [ ] **Step 1: Write the token file** `public/brand/tokens.json`:

```json
{
  "version": 1,
  "neutrals": { "ink": "#1A1A1A", "ink2": "#2A2A2A", "divider": "#3A3A3A", "text": "#FFFFFF", "textMute": "#B8B8B8" },
  "accent": { "gold": "#E5B53B" },
  "chips": {
    "intro": ["#F2C95A", "#E5B53B", "#C39A30"],
    "media": ["#D26060", "#B84545", "#963838"],
    "cut": ["#6FBCC4", "#4FA0A8", "#3E8890"],
    "edit": ["#6BA2DA", "#4A86C5", "#3A6CA5"],
    "fusion": ["#A48BCE", "#8A6FB5", "#6E5896"],
    "color": ["#E47A5B", "#D45B3F", "#B0482F"],
    "fairlight": ["#6CC5B2", "#4FAE9A", "#3E8E7E"],
    "deliver": ["#C97FB6", "#B863A0", "#964F83"],
    "menu": ["#E6DBC2", "#D8C9A8", "#B8A98A"]
  },
  "type": { "display": "Fraunces Variable", "sans": "Inter Variable", "mono": "JetBrains Mono Variable", "rtl": "Vazirmatn Variable" },
  "rules": [
    "gold is the only text accent",
    "gradients appear only as chips — never on text or backgrounds",
    "one chip colour per section/series",
    "mono for metadata only, never sentences",
    "no shadows; flat neutral surfaces",
    "never letter-space or strike through Persian"
  ]
}
```

- [ ] **Step 2: Write the drift check** `scripts/check-tokens.mjs`:

```js
#!/usr/bin/env node
// Fails if public/brand/tokens.json disagrees with branding/palette.css (the CSS is the source until
// it is generated from the tokens). Run: node scripts/check-tokens.mjs
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../branding/palette.css", import.meta.url), "utf8");
const tokens = JSON.parse(readFileSync(new URL("../public/brand/tokens.json", import.meta.url), "utf8"));
const errors = [];
const up = (s) => s.toUpperCase();

const neutral = { ink: "--c-bg", ink2: "--c-chrome", divider: "--c-divider", text: "--c-text", textMute: "--c-text-mute" };
for (const [k, v] of Object.entries(neutral)) {
  const m = css.match(new RegExp(`${v}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) errors.push(`palette.css has no ${v}`);
  else if (up(m[1]) !== up(tokens.neutrals[k])) errors.push(`neutrals.${k} ${tokens.neutrals[k]} ≠ ${v} ${m[1]}`);
}
for (const [name, stops] of Object.entries(tokens.chips)) {
  const m = css.match(new RegExp(`--g-${name}:\\s*linear-gradient\\(90deg,\\s*(#[0-9A-Fa-f]{6})[^,]*,\\s*(#[0-9A-Fa-f]{6})[^,]*,\\s*(#[0-9A-Fa-f]{6})`));
  if (!m) { errors.push(`palette.css has no --g-${name}`); continue; }
  const css3 = [m[1], m[2], m[3]].map(up);
  if (css3.join() !== stops.map(up).join()) errors.push(`chips.${name} ${stops} ≠ --g-${name} ${css3}`);
}
const gold = css.match(/--c-intro-base:\s*(#[0-9a-fA-F]{6})/);
if (!gold || up(gold[1]) !== up(tokens.accent.gold)) errors.push(`accent.gold ${tokens.accent.gold} ≠ --c-intro-base ${gold?.[1]}`);

if (errors.length) { console.error("✗ tokens.json drifted from palette.css:\n  " + errors.join("\n  ")); process.exit(1); }
console.log(`✓ tokens.json matches palette.css (${Object.keys(tokens.chips).length} chips, 5 neutrals, gold)`);
```

- [ ] **Step 3: Run the check, then prove it can fail.**
  - Run: `node scripts/check-tokens.mjs`. Expected: `✓ tokens.json matches palette.css (9 chips, 5 neutrals, gold)`.
  - Then temporarily change `"gold"` to `#E5B53C`, re-run, and expect `✗ … accent.gold`. Revert.

- [ ] **Step 4: Commit**

```bash
chmod +x scripts/check-tokens.mjs
git add public/brand/tokens.json scripts/check-tokens.mjs
git commit -m "brand: machine-readable tokens.json + drift check against palette.css"
```

---

### Task 2: Runner registry + skills on llm stages

**Files:**
- Create: `packages/preproduction/skills.ts`
- Modify: `packages/preproduction/types.ts` (RunnerSpec, ProducedBy)
- Modify: `packages/preproduction/runners/index.ts`, `runners/llm.ts`, `runners/tool.ts`
- Modify: `packages/preproduction/engine.ts:6-12` (EngineDeps.runners type)
- Modify: `packages/preproduction/index.ts` (export `registerRunner`, `loadSkill`, `SKILLS_DIR`)
- Test: `packages/preproduction/test/runners.test.ts` (append)

**Interfaces:**
- Produces:
  - `SKILLS_DIR: string` (absolute `<repo>/skills`);
  - `loadSkill(name: string, dir?: string): string` (the SKILL.md body without YAML frontmatter);
  - `registerRunner(type: string, runner: Runner): void`;
  - `defaultRunners(): Record<string, Runner>`;
  - `LlmRunnerSpec` (with `skills?: string[]`);
  - `llmSpec` (a Zod schema).
- `buildPrompt` appends `## Skill: <name>\n<body>` for each entry in `skills`, right after the stage prompt.

- [ ] **Step 1: Write the failing tests.** Append to `test/runners.test.ts`:

```ts
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadSkill } from "../skills";
import { defaultRunners, registerRunner } from "../runners";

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
```

- [ ] **Step 2: Run them and confirm they fail.**
  Run: `cd packages/preproduction && bun test test/runners.test.ts`.
  Expected: FAIL (`Cannot find module '../skills'`).

- [ ] **Step 3: Create `skills.ts`.**

```ts
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Versioned skills shared by the engine, Claude Code (symlinked) and eve (d-014 §6). */
export const SKILLS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "skills");

/** The SKILL.md body (frontmatter stripped) — what a stage's prompt inlines. */
export function loadSkill(name: string, dir: string = SKILLS_DIR): string {
  const path = join(dir, name, "SKILL.md");
  if (!existsSync(path)) throw new Error(`unknown skill "${name}" (looked for ${path})`);
  return readFileSync(path, "utf8").replace(/^---\n[\s\S]*?\n---\n/, "").trim();
}
```

- [ ] **Step 4: Open the runner spec in `types.ts`.** Replace the `RunnerSpec` type, and change `ProducedBy.runner` to `string`:

```ts
export type LlmRunnerSpec = {
  type: "llm"; prompt: string; promptVersion?: number; backend?: string;
  tools?: string[]; skills?: string[]; timeoutMs?: number;
};
/** Built-in shapes are listed for recipe authoring; any registered runner type is valid (d-014, slice 1). */
export type RunnerSpec = LlmRunnerSpec | { type: "human" } | { type: "tool"; name: string } | { type: string; [k: string]: unknown };
```

```ts
export interface ProducedBy {
  runner: string;
  backend?: string;
  model?: string;
  prompt?: string;
}
```

- [ ] **Step 5: Validate the spec inside the runners.** In `runners/llm.ts`, add the schema and use it in both `buildPrompt` and `produce`. Add the skills block after the stage prompt.

```ts
import { loadSkill } from "../skills";

export const llmSpec = z.object({
  type: z.literal("llm"), prompt: z.string(), promptVersion: z.number().int().optional(), backend: z.string().optional(),
  tools: z.array(z.string()).optional(), skills: z.array(z.string()).optional(), timeoutMs: z.number().optional(),
});

function specOf(stage: Stage) {
  const r = llmSpec.safeParse(stage.runner);
  if (!r.success) throw new Error(`stage "${stage.key}" is not an llm stage`);
  return r.data;
}
```

In `buildPrompt`: replace the `if (stage.runner.type !== "llm") throw …` line with `const spec = specOf(stage);`, use `spec.prompt` / `spec.promptVersion`, and build `parts` as:

```ts
  const parts = [
    loadPrompt(spec.prompt, spec.promptVersion ?? 1).trim(),
    ...(spec.skills ?? []).map((name) => `## Skill: ${name}\n${loadSkill(name)}`),
    `## Inputs\n${JSON.stringify(inputs.byStage, null, 1)}`,
  ];
```

In `produce`: replace the type check and `const spec = stage.runner;` with `const spec = specOf(stage);`.

In `runners/tool.ts`: replace the type check with:

```ts
    const name = (stage.runner as { type: string; name?: unknown }).name;
    if (stage.runner.type !== "tool" || typeof name !== "string") throw new Error(`stage "${stage.key}" is not a tool stage`);
    const fn = tools.get(name);
    if (!fn) throw new Error(`no tool runner registered as "${name}"`);
    return { raw: await fn(inputs, ctx), producedBy: { runner: "tool", model: name } };
```

- [ ] **Step 6: Add the registry.** Replace `defaultRunners` in `runners/index.ts`:

```ts
const extra = new Map<string, Runner>();

/** Add a runner type (e.g. "critic-vision") with no change to types.ts or the engine. */
export function registerRunner(type: string, runner: Runner): void {
  extra.set(type, runner);
}

export function defaultRunners(): Record<string, Runner> {
  return { llm: llmRunner(), human: humanRunner, tool: toolRunner, ...Object.fromEntries(extra) };
}
```

Also export `llmSpec` alongside `buildPrompt, llmRunner`. In `engine.ts`, change the line to `export type EngineDeps = { store: Store; runners?: Record<string, Runner> };`. In `index.ts`, add `export { loadSkill, SKILLS_DIR } from "./skills";`, and make sure `registerRunner` is exported (mirror how `registerToolRunner` is exported today).

- [ ] **Step 7: Run the full suite.**
  Run: `cd packages/preproduction && bun test`.
  Expected: all pass (65 existing + 5 new).

- [ ] **Step 8: Commit**

```bash
git add packages/preproduction
git commit -m "preproduction: open runner registry + skills on llm stages (#175)"
```

---

### Task 3: Brand module + `brand-mbaneshi` skill

**Files:**
- Create: `packages/preproduction/brand.ts`
- Create: `skills/brand-mbaneshi/tokens.json` (byte-identical to the Task 1 JSON)
- Create: `skills/brand-mbaneshi/SKILL.md`
- Create: `skills/brand-mbaneshi/scripts/gen.ts`, `skills/brand-mbaneshi/scripts/sync.ts`
- Modify: `packages/preproduction/index.ts` (export brand constants)
- Test: `packages/preproduction/test/brand.test.ts`

**Interfaces:**
- Consumes: `SKILLS_DIR`, `loadSkill` (Task 2).
- Produces:
  - `CHIP_NAMES` (readonly tuple of the 9 names);
  - `DEVICES` (readonly tuple of the 10 devices);
  - `JOBS` (readonly tuple of the 7 jobs);
  - `HASHTAG_POLICY: Record<"instagram"|"linkedin"|"x"|"shorts"|"telegram", readonly [number, number]>`;
  - `tokensSchema` (Zod) and `type BrandTokens`;
  - `loadBrandTokens(path?: string): BrandTokens`;
  - `renderTokenBlock(t: BrandTokens): string`;
  - `TOKEN_BEGIN = "<!-- tokens:begin -->"` and `TOKEN_END = "<!-- tokens:end -->"`.

- [ ] **Step 1: Write the failing test** `test/brand.test.ts`:

```ts
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHIP_NAMES, DEVICES, HASHTAG_POLICY, JOBS, TOKEN_BEGIN, TOKEN_END, loadBrandTokens, renderTokenBlock } from "../brand";
import { SKILLS_DIR, loadSkill } from "../skills";
import { buildPrompt } from "../runners";
import type { Stage } from "../types";

test("the vendored token snapshot parses and has every chip the kinds allow", () => {
  const t = loadBrandTokens();
  expect(t.accent.gold).toBe("#E5B53B");
  expect(Object.keys(t.chips).sort()).toEqual([...CHIP_NAMES].sort());
});

test("closed lists match the spec", () => {
  expect(DEVICES).toHaveLength(10);
  expect(JOBS).toEqual(["hook", "tension", "proof", "reframe", "how", "recap", "cta"]);
  expect(HASHTAG_POLICY.instagram).toEqual([3, 5]);
  expect(HASHTAG_POLICY.telegram).toEqual([0, 0]);
});

test("SKILL.md's generated token block is current (run skills/brand-mbaneshi/scripts/gen.ts if this fails)", () => {
  const md = readFileSync(join(SKILLS_DIR, "brand-mbaneshi", "SKILL.md"), "utf8");
  const block = md.slice(md.indexOf(TOKEN_BEGIN) + TOKEN_BEGIN.length, md.indexOf(TOKEN_END)).trim();
  expect(block).toBe(renderTokenBlock(loadBrandTokens()).trim());
});

test("the brand skill loads and buildPrompt inlines it", () => {
  const body = loadSkill("brand-mbaneshi");
  expect(body).toContain("#E5B53B");
  expect(body).not.toMatch(/^---/);
  const stage: Stage = { key: "angles", docKind: "angles", inputs: ["idea"], gate: "auto",
    runner: { type: "llm", prompt: "angles", backend: "fake", skills: ["brand-mbaneshi"] } };
  const p = buildPrompt(stage, { byStage: { idea: { text: "x" } }, byKind: {}, parentIds: [] }, {});
  expect(p).toContain("## Skill: brand-mbaneshi");
  expect(p.indexOf("## Skill: brand-mbaneshi")).toBeLessThan(p.indexOf("## Inputs"));
});
```

- [ ] **Step 2: Run it.**
  Run: `bun test test/brand.test.ts`.
  Expected: FAIL (`Cannot find module '../brand'`).

- [ ] **Step 3: Create `brand.ts`.**

```ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { SKILLS_DIR } from "./skills";

// d-013 / d-014: mbaneshi.ir is the single brand source; these lists are what the kinds validate against.
export const CHIP_NAMES = ["intro", "media", "cut", "edit", "fusion", "color", "fairlight", "deliver", "menu"] as const;
export const DEVICES = [
  "title-hook", "big-stat", "stat-vs-stat", "comparison-grid", "checklist",
  "flow", "ai-answer-card", "myth-vs-fact", "quote", "cta-card",
] as const;
export const JOBS = ["hook", "tension", "proof", "reframe", "how", "recap", "cta"] as const;
export const HASHTAG_POLICY = {
  instagram: [3, 5], linkedin: [0, 3], x: [0, 1], shorts: [2, 3], telegram: [0, 0],
} as const satisfies Record<string, readonly [number, number]>;

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
export const tokensSchema = z.object({
  version: z.literal(1),
  neutrals: z.object({ ink: hex, ink2: hex, divider: hex, text: hex, textMute: hex }),
  accent: z.object({ gold: hex }),
  chips: z.record(z.enum(CHIP_NAMES), z.tuple([hex, hex, hex])),
  type: z.object({ display: z.string(), sans: z.string(), mono: z.string(), rtl: z.string() }),
  rules: z.array(z.string()).min(1),
});
export type BrandTokens = z.infer<typeof tokensSchema>;

export const TOKENS_PATH = join(SKILLS_DIR, "brand-mbaneshi", "tokens.json");
export const TOKEN_BEGIN = "<!-- tokens:begin -->";
export const TOKEN_END = "<!-- tokens:end -->";

export function loadBrandTokens(path: string = TOKENS_PATH): BrandTokens {
  return tokensSchema.parse(JSON.parse(readFileSync(path, "utf8")));
}

/** The generated part of SKILL.md: tables an LLM can read, derived only from the tokens. */
export function renderTokenBlock(t: BrandTokens): string {
  const rows = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `| ${k} | \`${v}\` |`).join("\n");
  const chips = Object.entries(t.chips).map(([k, [l, b, s]]) => `| ${k} | \`${l}\` → \`${b}\` → \`${s}\` |`).join("\n");
  return [
    "### Neutrals (surfaces and text)", "| token | hex |", "|---|---|", rows(t.neutrals), "",
    "### Accent", "| token | hex |", "|---|---|", rows(t.accent), "",
    "### Chips (gradient light → base → shadow; chips only)", "| chip | stops |", "|---|---|", chips, "",
    "### Type", "| role | face |", "|---|---|", rows(t.type), "",
    "### Rules", ...t.rules.map((r) => `- ${r}`),
  ].join("\n");
}
```

- [ ] **Step 4: Vendor the tokens.** Create `skills/brand-mbaneshi/tokens.json` with **exactly** the JSON from Task 1 Step 1.

- [ ] **Step 5: Write `skills/brand-mbaneshi/scripts/gen.ts`.**

```ts
#!/usr/bin/env bun
// Rewrites the generated token block in SKILL.md from tokens.json. Run: bun skills/brand-mbaneshi/scripts/gen.ts
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TOKEN_BEGIN, TOKEN_END, loadBrandTokens, renderTokenBlock } from "../../../packages/preproduction/brand";

const skill = join(dirname(fileURLToPath(import.meta.url)), "..", "SKILL.md");
const md = readFileSync(skill, "utf8");
const a = md.indexOf(TOKEN_BEGIN);
const b = md.indexOf(TOKEN_END);
if (a < 0 || b < a) throw new Error(`SKILL.md needs ${TOKEN_BEGIN} … ${TOKEN_END}`);
writeFileSync(skill, `${md.slice(0, a + TOKEN_BEGIN.length)}\n${renderTokenBlock(loadBrandTokens())}\n${md.slice(b)}`);
console.log("✓ SKILL.md token block regenerated");
```

- [ ] **Step 6: Write `skills/brand-mbaneshi/scripts/sync.ts`.**

```ts
#!/usr/bin/env bun
// Pulls the live tokens from the website (the source, d-014 §1), validates, vendors, regenerates SKILL.md.
import { writeFileSync } from "node:fs";
import { TOKENS_PATH, tokensSchema } from "../../../packages/preproduction/brand";

const url = "https://mbaneshi.ir/brand/tokens.json";
const res = await fetch(url);
if (!res.ok) throw new Error(`${url} → ${res.status}`);
const tokens = tokensSchema.parse(await res.json());
writeFileSync(TOKENS_PATH, `${JSON.stringify(tokens, null, 2)}\n`);
console.log(`✓ vendored ${url}`);
await import("./gen");
```

- [ ] **Step 7: Write `skills/brand-mbaneshi/SKILL.md`.** The markers start empty; Step 8 fills them.

````markdown
---
name: brand-mbaneshi
description: Applies the mbaneshi.ir brand (DaVinci-Resolve palette, gold accent, chip-only gradients, Fraunces/Inter/Vazirmatn) to any content for Mehdi Baneshi — carousels, posters, thumbnails, storyboards, captions, hashtags — in English, Persian and Arabic. Use whenever planning, writing or judging owner content; never use the poster skill's built-in brands for it.
---

# mbaneshi brand

The website mbaneshi.ir is the single source (d-013). The values below are generated from
`tokens.json`; never type a colour from memory.

## Voice
- Direct, concrete, evidence-driven, no hype; quietly honest about the hard parts.
- Every number carries its source. Never round a statistic into a bigger claim.
- Banned openers and phrases: "dive in", "the power of", "excited to announce", emoji rockets.
- English source; Persian is written for a Persian reader, never a literal translation.

## Visual rules
- Dark flat surfaces (ink), white text, muted text for secondary lines.
- **Gold is the only text accent** — the one number or word the slide is about.
- Gradients appear **only as chips** (small labels/tabs). Never on text, never as backgrounds.
- One chip colour per series; it marks the series, not decoration.
- Mono only for metadata (dates, part numbers, sources) — never sentences.
- No shadows. No stock-photo clichés. No text inside AI-generated pixels.
- Persian: Vazirmatn, no letter-spacing, no strike-through, no italics; isolate Latin runs.

## Carousel devices (closed list)
| device | use it for |
|---|---|
| title-hook | slide 1: a tension the reader feels in under 2 seconds |
| big-stat | one number that changes the reader's mind, with its source |
| stat-vs-stat | two numbers whose *gap* is the point; the gap is the gold element |
| comparison-grid | before/after or old/new across 2–4 rows |
| checklist | an action the reader can do today, 3–5 items |
| flow | a sequence where order carries meaning, 3–5 nodes |
| ai-answer-card | a mock AI answer showing who gets cited (the GEO signature device) |
| myth-vs-fact | a popular claim and what the evidence actually says |
| quote | a short line from a credible source |
| cta-card | last slide: the next step (follow, save, next part) |

## Hashtags
Instagram 3–5 · LinkedIn 0–3 · X 0–1 · Shorts 2–3 · Telegram 0. Persian posts use Persian tags.
Relevant and specific; never banned or spammy tags.

## Tokens (generated — do not edit by hand)
<!-- tokens:begin -->
<!-- tokens:end -->
````

- [ ] **Step 8: Generate, then run the tests.**
  Run, from the worktree root: `bun skills/brand-mbaneshi/scripts/gen.ts`. Expected: `✓ SKILL.md token block regenerated`.
  Then: `cd packages/preproduction && bun test`. Expected: all pass.
  Add `export { CHIP_NAMES, DEVICES, JOBS, HASHTAG_POLICY, loadBrandTokens } from "./brand";` to `index.ts`.

- [ ] **Step 9: Commit**

```bash
git add skills packages/preproduction
git commit -m "brand: brand-mbaneshi skill generated from website tokens + brand module (#175)"
```

---

### Task 4: `references` and `storyboard` kinds

**Files:**
- Create: `packages/preproduction/kinds/references.ts`, `packages/preproduction/kinds/storyboard.ts`
- Modify: `packages/preproduction/kinds/index.ts` (register both)
- Test: `packages/preproduction/test/storyboard.test.ts`

**Interfaces:**
- Consumes: `CHIP_NAMES`, `DEVICES`, `JOBS`, `HASHTAG_POLICY` from `../brand` (Task 3).
- Produces:
  - kinds `"references"` and `"storyboard"`;
  - `storyboardErrors(doc: Storyboard, research?: { facts: { id: string }[] }): string[]`;
  - `type Storyboard`.

Hard checks, per spec §D (as amended):
- **(a)** The first slide's job is `hook`, and the last slide's job is `cta`.
- **(b)** `head` ≤ 12 words (en) / ≤ 14 (fa); each `body` ≤ 30 words.
- **(c)** Digits (`0-9`, `۰-۹`) in a non-`cta` slide's copy (after removing `N/M` markers) need ≥ 1 `factId`, and every `factId` must exist in research.
- **(d)** No two adjacent slides share a device, and stat devices (`big-stat`, `stat-vs-stat`) cover at most half the slides. (Ruling: the spec's "one stat device per slide" is vacuous, since a slide has exactly one device; "at most half the set" is the meaningful form. Recorded in the spec by the controller.)
- **(e)** Hashtags are 3–5 per language (Instagram policy).
- **(f)** Indexes run 0..n-1, and `concept` is ≤ 25 words.

- [ ] **Step 1: Write the failing test** `test/storyboard.test.ts`:

```ts
import { expect, test } from "bun:test";
import { validateDoc } from "../kinds";
import { storyboardErrors } from "../kinds/storyboard";

const research = { facts: [{ id: "f1" }, { id: "f2" }] };
const slide = (index: number, job: string, device: string, head = "Short head", factIds: string[] = []) =>
  ({ index, job, device, copy: { en: { head }, fa: { head: "سرتیتر کوتاه" } }, factIds });
const good = () => ({
  format: "carousel", aspect: "4:5", concept: "AI answers replace link lists, so being cited is the new rank.", chip: "edit",
  slides: [
    slide(0, "hook", "title-hook", "Your customer asked AI. Were you named?"),
    slide(1, "tension", "ai-answer-card"),
    slide(2, "proof", "stat-vs-stat", "Cited brands got 35% more clicks", ["f1"]),
    slide(3, "how", "checklist"),
    slide(4, "cta", "cta-card", "Next: Part 2 of 6"),
  ],
  caption: { en: "Caption", fa: "کپشن" },
  hashtags: { en: ["#GEO", "#AISearch", "#SEO"], fa: ["#سئو", "#هوش_مصنوعی", "#جستجو"] },
});

test("a well-formed storyboard passes schema and every hard check", () => {
  const r = validateDoc("storyboard", good(), { research });
  expect(r).toEqual({ ok: true, doc: expect.anything(), flags: [] });
});

test("(a) the first slide must be the hook and the last the cta", () => {
  const d = good(); d.slides[0].job = "proof";
  expect(storyboardErrors(d as any, research).join()).toContain("hook");
  const e = good(); e.slides[4].job = "recap";
  expect(storyboardErrors(e as any, research).join()).toContain("cta");
});

test("(b) heads over the word limit fail, per language", () => {
  const d = good(); d.slides[1].copy.en.head = "one two three four five six seven eight nine ten eleven twelve thirteen";
  expect(storyboardErrors(d as any, research).join()).toMatch(/slide 1.*en head.*13 words/);
});

test("(c) a number without a fact id fails — Latin and Persian digits alike", () => {
  const d = good(); d.slides[3].copy.en.head = "Ask 5 questions";
  expect(storyboardErrors(d as any, research).join()).toMatch(/slide 3.*number.*factIds/);
  const p = good(); p.slides[3].copy.fa.head = "۳۵٪ بیشتر";
  expect(storyboardErrors(p as any, research).join()).toMatch(/slide 3.*number.*factIds/);
});

test("(c) series markers and the cta slide are exempt; unknown fact ids fail", () => {
  const d = good(); d.slides[1].copy.en.head = "GEO from zero 1/6";
  expect(storyboardErrors(d as any, research)).toEqual([]);
  const u = good(); u.slides[2].factIds = ["f9"];
  expect(storyboardErrors(u as any, research).join()).toContain('unknown fact id "f9"');
});

test("(d) adjacent slides cannot repeat a device; stats cover at most half", () => {
  const d = good(); d.slides[2].device = "ai-answer-card";
  expect(storyboardErrors(d as any, research).join()).toMatch(/slides 1 and 2.*ai-answer-card/);
  const s = good(); s.slides[1].device = "big-stat"; s.slides[3].device = "big-stat";
  expect(storyboardErrors(s as any, research).join()).toMatch(/stat devices on 3 of 5/);
});

test("(e) Instagram hashtags must be 3–5 per language", () => {
  const d = good(); d.hashtags.en = ["#a", "#b", "#c", "#d", "#e", "#f"];
  expect(storyboardErrors(d as any, research).join()).toMatch(/en hashtags: 6.*3–5/);
});

test("(f) indexes must run 0..n-1 and the concept must be one short sentence", () => {
  const d = good(); d.slides[2].index = 7;
  expect(storyboardErrors(d as any, research).join()).toContain("indexes");
  const c = good(); c.concept = Array(26).fill("word").join(" ");
  expect(storyboardErrors(c as any, research).join()).toContain("concept");
});

test("schema rejects devices, jobs and chips outside the closed lists", () => {
  const d: any = good(); d.slides[1].device = "infographic";
  expect(validateDoc("storyboard", d, { research }).ok).toBe(false);
  const c: any = good(); c.chip = "mint";
  expect(validateDoc("storyboard", c, { research }).ok).toBe(false);
});

test("references needs 6–20 items and 3–8 patterns", () => {
  const item = { source: "https://instagram.com/p/x", platform: "instagram", hook: "h", device: "big-stat", whyItWorks: "w" };
  expect(validateDoc("references", { format: "carousel", items: Array(6).fill(item), patterns: ["a", "b", "c"] }, {}).ok).toBe(true);
  expect(validateDoc("references", { format: "carousel", items: Array(5).fill(item), patterns: ["a", "b", "c"] }, {}).ok).toBe(false);
});
```

- [ ] **Step 2: Run it.**
  Run: `bun test test/storyboard.test.ts`.
  Expected: FAIL (`unknown document kind "storyboard"` / module not found).

- [ ] **Step 3: Create `kinds/references.ts`.**

```ts
import { z } from "zod";
import type { DocKind } from "./index";

// Reference study: what strong posts in this format do, before we storyboard our own (d-014 §5).
const schema = z.object({
  format: z.enum(["carousel", "reel", "post"]),
  items: z.array(z.object({
    source: z.string().min(3),
    platform: z.string().min(2),
    hook: z.string().min(1),
    device: z.string().min(1),
    whyItWorks: z.string().min(3),
  })).min(6).max(20),
  patterns: z.array(z.string().min(3)).min(3).max(8),
});

export const references: DocKind<z.infer<typeof schema>> = { kind: "references", schema };
```

- [ ] **Step 4: Create `kinds/storyboard.ts`.**

```ts
import { z } from "zod";
import { CHIP_NAMES, DEVICES, HASHTAG_POLICY, JOBS } from "../brand";
import type { DocKind } from "./index";

const copy = z.object({ head: z.string().min(1), body: z.string().optional() });
const slide = z.object({
  index: z.number().int().min(0),
  job: z.enum(JOBS),
  device: z.enum(DEVICES),
  copy: z.object({ en: copy, fa: copy }),
  factIds: z.array(z.string()),
  visualNote: z.string().optional(),
});
const schema = z.object({
  format: z.literal("carousel"),
  aspect: z.literal("4:5"),
  concept: z.string().min(3),
  chip: z.enum(CHIP_NAMES),
  slides: z.array(slide).min(5).max(10),
  caption: z.object({ en: z.string().min(1), fa: z.string().min(1) }),
  hashtags: z.object({ en: z.array(z.string()), fa: z.array(z.string()) }),
});
export type Storyboard = z.infer<typeof schema>;

const HEAD_MAX = { en: 12, fa: 14 } as const;
const BODY_MAX = 30;
const SERIES_MARKER = /[0-9۰-۹]+\s*\/\s*[0-9۰-۹]+/g;
const DIGIT = /[0-9۰-۹]/;
const STAT_DEVICES = new Set(["big-stat", "stat-vs-stat"]);
const words = (s?: string) => (s ?? "").trim().split(/\s+/).filter(Boolean).length;

/** The code-side hard checks (spec §D a–f). They block the stage; taste is the critic's job. */
export function storyboardErrors(doc: Storyboard, research?: { facts: { id: string }[] }): string[] {
  const errors: string[] = [];
  const s = doc.slides;
  const factIds = new Set(research?.facts.map((f) => f.id) ?? []);

  if (s[0]?.job !== "hook") errors.push(`slide 0: the first slide must be the hook (job "hook"), got "${s[0]?.job}"`);
  if (s.at(-1)?.job !== "cta") errors.push(`slide ${s.length - 1}: the last slide must be the cta (job "cta"), got "${s.at(-1)?.job}"`);

  s.forEach((sl, i) => {
    for (const lang of ["en", "fa"] as const) {
      const h = words(sl.copy[lang].head);
      if (h > HEAD_MAX[lang]) errors.push(`slide ${i}: ${lang} head is ${h} words (max ${HEAD_MAX[lang]})`);
      const b = words(sl.copy[lang].body);
      if (b > BODY_MAX) errors.push(`slide ${i}: ${lang} body is ${b} words (max ${BODY_MAX})`);
    }
    if (sl.job !== "cta") {
      const text = [sl.copy.en.head, sl.copy.en.body, sl.copy.fa.head, sl.copy.fa.body].join(" ").replace(SERIES_MARKER, "");
      if (DIGIT.test(text) && sl.factIds.length === 0) errors.push(`slide ${i}: states a number but has no factIds`);
    }
    if (research) for (const id of sl.factIds) if (!factIds.has(id)) errors.push(`slide ${i}: unknown fact id "${id}"`);
    if (i > 0 && s[i - 1].device === sl.device) errors.push(`slides ${i - 1} and ${i} both use ${sl.device}; vary the device`);
  });

  const stats = s.filter((sl) => STAT_DEVICES.has(sl.device)).length;
  if (stats > s.length / 2) errors.push(`stat devices on ${stats} of ${s.length} slides (max half); a carousel is not a wall of numbers`);

  const [lo, hi] = HASHTAG_POLICY.instagram;
  for (const lang of ["en", "fa"] as const) {
    const n = doc.hashtags[lang].length;
    if (n < lo || n > hi) errors.push(`${lang} hashtags: ${n} (Instagram policy ${lo}–${hi})`);
  }

  if (s.some((sl, i) => sl.index !== i)) errors.push(`slide indexes must run 0..${s.length - 1} in order`);
  const c = words(doc.concept);
  if (c > 25) errors.push(`concept is ${c} words; make it one sentence of at most 25`);
  return errors;
}

export const storyboard: DocKind<Storyboard> = {
  kind: "storyboard",
  schema,
  check: (doc, inputs) => storyboardErrors(doc, inputs.research as { facts: { id: string }[] } | undefined),
};
```

- [ ] **Step 5: Register both kinds.** In `kinds/index.ts`, import `references` and `storyboard`, and extend the final line:
  `for (const k of [idea, angles, research, brief, script, shotList, stepMap, references, storyboard]) registerKind(k);`

- [ ] **Step 6: Run the full suite.**
  Run: `bun test`. Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add packages/preproduction
git commit -m "preproduction: references + storyboard kinds with code hard checks (#175)"
```

---

### Task 5: `critique` kind

**Files:**
- Create: `packages/preproduction/kinds/critique.ts`
- Modify: `packages/preproduction/kinds/index.ts` (register)
- Test: `packages/preproduction/test/critique.test.ts`

**Interfaces:**
- Produces:
  - kind `"critique"`;
  - `type Critique`;
  - `SCORE_KEYS = ["hook","concept","flow","evidence","brand","clarity"] as const`;
  - flag `"critic_revise"` when `verdict === "revise"`.

- [ ] **Step 1: Write the failing test** `test/critique.test.ts`:

```ts
import { expect, test } from "bun:test";
import { validateDoc } from "../kinds";

const s = (score: number) => ({ score, reason: "because of the evidence" });
const base = () => ({
  scores: { hook: s(4), concept: s(4), flow: s(4), evidence: s(5), brand: s(4), clarity: s(4) },
  issues: [{ slide: 2, severity: "nit", problem: "slightly long head", fix: "cut two words" }],
  verdict: "pass",
});

test("a consistent pass validates with no flags", () => {
  expect(validateDoc("critique", base(), {})).toEqual({ ok: true, doc: expect.anything(), flags: [] });
});

test("revise raises the critic_revise flag", () => {
  const d = { ...base(), verdict: "revise" };
  expect(validateDoc("critique", d, {})).toEqual({ ok: true, doc: expect.anything(), flags: ["critic_revise"] });
});

test("pass with a score of 2 or less is rejected — the rubric overrides the verdict", () => {
  const d = base(); d.scores.hook = s(2);
  const r = validateDoc("critique", d, {});
  expect(r.ok).toBe(false);
  expect(JSON.stringify(r)).toContain('verdict must be "revise"');
  expect(JSON.stringify(r)).toContain("hook");
});

test("pass with a block issue is rejected", () => {
  const d = base(); d.issues.push({ slide: null, severity: "block", problem: "no hook at all", fix: "open with tension" });
  expect(validateDoc("critique", d, {}).ok).toBe(false);
});

test("scores must be integers 1–5 for all six rubric keys", () => {
  const d: any = base(); d.scores.hook = s(6);
  expect(validateDoc("critique", d, {}).ok).toBe(false);
  const m: any = base(); delete m.scores.brand;
  expect(validateDoc("critique", m, {}).ok).toBe(false);
});
```

- [ ] **Step 2: Run it.**
  Run: `bun test test/critique.test.ts`.
  Expected: FAIL (`unknown document kind "critique"`).

- [ ] **Step 3: Create `kinds/critique.ts`.**

```ts
import { z } from "zod";
import type { DocKind } from "./index";

// The critic scores and flags; it never approves (d-014 §5). Hard rubric floors override its verdict.
export const SCORE_KEYS = ["hook", "concept", "flow", "evidence", "brand", "clarity"] as const;
const score = z.object({ score: z.number().int().min(1).max(5), reason: z.string().min(3) });
const schema = z.object({
  scores: z.object(Object.fromEntries(SCORE_KEYS.map((k) => [k, score])) as Record<(typeof SCORE_KEYS)[number], typeof score>),
  issues: z.array(z.object({
    slide: z.number().int().min(0).nullable(),
    severity: z.enum(["block", "fix", "nit"]),
    problem: z.string().min(3),
    fix: z.string().min(3),
  })),
  verdict: z.enum(["pass", "revise"]),
});
export type Critique = z.infer<typeof schema>;

export const critique: DocKind<Critique> = {
  kind: "critique",
  schema,
  check: (doc) => {
    if (doc.verdict !== "pass") return [];
    const low = SCORE_KEYS.filter((k) => doc.scores[k].score <= 2);
    const blocks = doc.issues.filter((i) => i.severity === "block").length;
    if (!low.length && !blocks) return [];
    const why = [low.length ? `scores ≤ 2: ${low.join(", ")}` : "", blocks ? `${blocks} block issue(s)` : ""].filter(Boolean).join("; ");
    return [`verdict must be "revise" (${why})`];
  },
  flags: (doc) => (doc.verdict === "revise" ? ["critic_revise"] : []),
};
```

- [ ] **Step 4: Register it** in `kinds/index.ts` (append `critique` to the registration list). Then run `bun test`. Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add packages/preproduction
git commit -m "preproduction: critique kind — rubric floors override the critic's verdict (#175)"
```

---

### Task 6: Prompts + recipe stages

**Files:**
- Create: `packages/preproduction/prompts/references.v1.md`, `storyboard.v1.md`, `critique.v1.md`
- Modify: `packages/preproduction/recipes/instagram_set.ts`
- Modify: `packages/preproduction/test/recipes.test.ts` (the stage-order assertion), plus any other test that asserts the stage list (grep `"step_map"]` in `test/`)
- Test: `packages/preproduction/test/recipes.test.ts` (append)

**Interfaces:**
- Consumes: kinds `references`/`storyboard`/`critique` (Tasks 4–5); `skills` on llm specs (Task 2); skill `brand-mbaneshi` (Task 3).
- Produces: `instagram_set` stages, in order: `idea, angles, research, brief, script, references, storyboard, critique, shot_list, step_map`.

- [ ] **Step 1: Write the failing tests.** Update the first test's expected list in `test/recipes.test.ts` to the 10 keys above (and rename it to "…ten stages…"), then append:

```ts
test("storyboard and critique: critic runs before the owner's approval, both inline the brand skill", () => {
  const st = (k: string) => getRecipe("instagram_set").stages.find((s) => s.key === k)!;
  expect(st("storyboard").gate).toBe("auto");
  expect(st("storyboard").fanout).toBeUndefined();
  expect(st("critique").gate).toBe("approve");
  expect(st("critique").inputs).toEqual(["storyboard", "brief", "research"]);
  expect((st("storyboard").runner as any).skills).toEqual(["brand-mbaneshi"]);
  expect((st("critique").runner as any).tools ?? []).toEqual([]);
});

test("skipping references leaves the storyboard reading brief, script and research", () => {
  const plan = resolvePlan("instagram_set", { skip: ["references"] });
  expect(plan.stages.find((s) => s.key === "storyboard")!.inputs.sort()).toEqual(["brief", "research", "script"]);
});

test("every llm stage's prompt file exists and builds", () => {
  const { buildPrompt } = require("../runners");
  for (const s of getRecipe("instagram_set").stages.filter((x) => x.runner.type === "llm")) {
    expect(() => buildPrompt(s, { byStage: {}, byKind: {}, parentIds: [] }, {})).not.toThrow();
  }
});
```

- [ ] **Step 2: Run it.**
  Run: `bun test test/recipes.test.ts`.
  Expected: FAIL (stage list mismatch).

- [ ] **Step 3: Insert the stages.** In `recipes/instagram_set.ts`, between the `script` and `shot_list` entries:

```ts
    { key: "references", docKind: "references", inputs: ["brief"], runner: { type: "llm", prompt: "references", backend: "claude", tools: ["WebSearch", "WebFetch"], timeoutMs: 600_000 }, gate: "notify" },
    { key: "storyboard", docKind: "storyboard", inputs: ["brief", "script", "research", "references"], runner: { type: "llm", prompt: "storyboard", backend: "claude", skills: ["brand-mbaneshi"], timeoutMs: 600_000 }, gate: "auto" },
    // The critic runs BEFORE the owner's approval: approving here approves the storyboard, seen with its critique (d-014 §5).
    { key: "critique", docKind: "critique", inputs: ["storyboard", "brief", "research"], runner: { type: "llm", prompt: "critique", backend: "claude", skills: ["brand-mbaneshi"] }, gate: "approve" },
```

- [ ] **Step 4: Write `prompts/references.v1.md`.**

```markdown
You study what already works before we design our own post. From the brief, find 6–20 real,
recent posts in the target format (Instagram carousels unless the brief says otherwise) on the
same topic or a close one, from accounts with real engagement. Prefer posts from the last 12
months. Use web search; never invent a post.

For each item give: source (URL, or account + date if the URL is not reachable), platform,
the hook (the first slide's words, verbatim), the visual device it uses (e.g. big number,
comparison, checklist, mock AI answer, myth vs fact), and why it works in one sentence.

Then give 3–8 patterns: concrete, reusable observations ("slide 1 is a question the reader
answers 'no' to", "one number per slide, the source in small mono at the bottom"), not
generic advice.
```

- [ ] **Step 5: Write `prompts/storyboard.v1.md`.**

```markdown
You storyboard ONE Instagram carousel (4:5, 5–10 slides) from the brief, script and research,
in English (en) and Persian (fa). This is the cheap rung before any design work: get the story
right in text.

Work in this order:
1. **Concept** — one sentence (max 25 words): what the reader will understand by the last slide.
   Every slide must serve it; cut any slide that does not.
2. **Hook** — slide 0 (job "hook", device "title-hook") must create tension the reader feels in
   under 2 seconds: a question they cannot answer, a cost they did not know they pay, or a
   belief the next slide breaks. A topic label ("Part 1: Search changed") is NOT a hook.
3. **Arc** — then tension → proof → reframe → how → recap as needed; the last slide is job "cta"
   with device "cta-card" (follow / save / next part).
4. **One idea per slide.** Pick the device from the brand skill's closed list that makes that
   idea visible at a glance, and say in `visualNote` what the device shows and why it beats a
   sentence. Never use the same device on two adjacent slides; stat devices on at most half.
   Prefer showing the concept (e.g. an ai-answer-card that names some brands and not others)
   over listing numbers.
5. **Copy** — head ≤ 12 words in en (≤ 14 in fa); body ≤ 30 words or omitted. Persian is
   written for a Persian reader, not translated. Any number must come from the research, with
   its fact id in `factIds`; never cite an id the research does not contain.
6. **Brand** — follow the brand skill: choose one `chip` for the series; gold marks the one
   word or number each slide is about.
7. **Caption + hashtags** — caption expands the concept and ends with the action; 3–5 hashtags
   per language, specific and relevant.

If references are present, apply their patterns deliberately.
```

- [ ] **Step 6: Write `prompts/critique.v1.md`.**

```markdown
You are the critic. You did not write this storyboard and you do not fix it — you judge it
against the rubric and the brand skill, and say precisely what to change. Be strict: a
storyboard that is merely correct is a 3, not a 4. Agents grading content skew positive;
correct for that.

Score each 1–5 with a one-line reason that cites slide numbers:
- hook — does slide 0 create tension in under 2 seconds? A topic label scores 1–2.
- concept — after the last slide, would a cold reader be able to state the concept? Does every
  slide serve it?
- flow — does each slide earn the next swipe? Is there one idea per slide?
- evidence — are claims sourced and stated without inflation?
- brand — does it follow the brand skill (devices, gold as the single accent, voice, hashtags)?
- clarity — can each slide be read in a glance on a phone?

List issues: slide (or null for the whole set), severity (block = must change before design;
fix = should change; nit = optional), the problem, and the concrete fix.

Verdict: "revise" if any score ≤ 2 or any block issue; otherwise "pass".

## Calibration (a different topic, so you judge the rubric, not the content)

Weak storyboard — "Why clinic reviews matter", 6 slides:
0 "Reviews: Part 1" (title-hook) · 1 "93% read reviews" (big-stat) · 2 "4.2 stars average"
(big-stat) · 3 "Reviews build trust" (quote) · 4 "Ask for reviews" (checklist) · 5 "Follow" (cta-card)
Scores: hook 1 (a label, no tension) · concept 2 (never says what the clinic should believe or do
differently) · flow 2 (two stat slides back to back with no link between them) · evidence 3
(93% unsourced) · brand 3 · clarity 4. Verdict: revise. Block: slide 0 has no hook.

Strong storyboard — same topic, 6 slides:
0 "A 4.9-star clinic lost this patient. Here's the review that did it." (title-hook) ·
1 the review card, one sentence highlighted in gold (quote) · 2 "Replies win back 1 in 3 unhappy
patients" + source (big-stat) · 3 ignored vs answered reply (comparison-grid) · 4 a 3-step reply
template (checklist) · 5 "Save this for your next 1-star" (cta-card)
Scores: hook 5 · concept 5 · flow 4 · evidence 4 · brand 4 · clarity 4. Verdict: pass.
```

- [ ] **Step 7: Run the full suite.**
  Run: `bun test`. Expected: all pass. If an engine, export or CLI test asserts the old 7-stage list, update its expectation to the 10-stage list; never weaken an assertion in any other way.

- [ ] **Step 8: Commit**

```bash
git add packages/preproduction
git commit -m "preproduction: references → storyboard → critique stages + prompts (#175)"
```

---

### Task 7: Eval case #1 — GEO Part 1

**Files:**
- Already present (exported from run `a4551041`; do not modify): `packages/preproduction/evals/geo-part-1/inputs/{brief,script,research}.json`
- Create: `packages/preproduction/evals/geo-part-1/failed-storyboard.json`
- Create: `packages/preproduction/evals/geo-part-1/expect.json`
- Create: `packages/preproduction/evals/geo-part-1/README.md`
- Create: `packages/preproduction/evals/run.ts`
- Modify: `justfile` (add an `eval` recipe after `preprod`)
- Test: `packages/preproduction/test/eval-fixtures.test.ts`

**Interfaces:**
- Consumes:
  - `validateDoc`, `storyboardErrors` (Task 4);
  - kind `critique` (Task 5);
  - `llmRunner`, `resolvePlan` (existing; Task 6 stages).
- Produces:
  - `bun run packages/preproduction/evals/run.ts <case>`, which writes `evals/<case>/report.md` and exits 1 when any `expect.json` expectation fails;
  - `just eval <case>`.

- [ ] **Step 1: Re-express the failed carousel faithfully** as `failed-storyboard.json` (the storyboard schema).
  - **Source:** `content/series/geo-from-zero/part-1-carousel/en/slide-{1..7}.json` and `fa/slide-{1..7}.json` (the rendered specs), plus `CAPTION.md` (caption, and hashtags exactly as posted: 11 EN, 10 FA).
  - **Rules:** keep the same 7 slides in order, with the same heads and bodies (verbatim). Map each slide's layout to the nearest device. Assign `job`s honestly (slide 0 was a topic label: give it job `hook` / device `title-hook` anyway, because that is what it *tried* to be). `factIds` are what the slide's numbers cite in the research (`inputs/research.json` fact ids), and `[]` where the original cited nothing.
  - **Chip** `"edit"`: the original used an off-brand indigo with no chip; `edit` is the nearest token. Record this in the README.
  - **`concept`:** "Search changed from ten links to one answer, so being cited is the new visibility."
  - Do **not** improve anything. The point is to reproduce the failure.

- [ ] **Step 2: Write `README.md`** (one short paragraph):
  - what the case is;
  - where the inputs came from (run `a4551041-3ca3-4db0-a87c-34a2b855163b`, the brief/script/research current docs, script = the picked candidate);
  - the two re-expression rulings (chip `edit`, `job` hook on slide 0);
  - how to run it: `just eval geo-part-1`.

- [ ] **Step 3: Write the failing test** `test/eval-fixtures.test.ts`:

```ts
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateDoc } from "../kinds";
import { storyboardErrors } from "../kinds/storyboard";

const dir = join(import.meta.dir, "..", "evals", "geo-part-1");
const read = (p: string) => JSON.parse(readFileSync(join(dir, p), "utf8"));

test("the frozen inputs are valid documents of their kinds", () => {
  expect(validateDoc("research", read("inputs/research.json"), {}).ok).toBe(true);
  expect(validateDoc("brief", read("inputs/brief.json"), {}).ok).toBe(true);
  expect(validateDoc("script", read("inputs/script.json"), { research: read("inputs/research.json") }).ok).toBe(true);
});

test("the failed storyboard is schema-valid, and its hard-check outcome is the one expect.json records", () => {
  const failed = read("failed-storyboard.json");
  const research = read("inputs/research.json");
  const exp = read("expect.json");
  const parsed = validateDoc("storyboard", failed, { research });
  // schema must hold; hard checks may or may not fire — expect.json records which, with the errors
  const errors = storyboardErrors(failed, research);
  expect(errors.length > 0).toBe(exp.failed.hardChecksFail);
  for (const e of exp.failed.hardErrorsInclude) expect(errors.join("\n")).toContain(e);
  expect(parsed.ok).toBe(!exp.failed.hardChecksFail);
  expect(slidesOf(failed)).toBe(7);
});

const slidesOf = (d: { slides: unknown[] }) => d.slides.length;
```

If `validateDoc("brief", …)` or `("script", …)` needs other inputs in `byKind` for its `check` (read `kinds/brief.ts` / `kinds/script.ts`), pass exactly what that check reads, from the fixtures.

- [ ] **Step 4: Write `expect.json`.** First run `storyboardErrors` on your fixture, using a scratch `bun -e`:

```bash
cd packages/preproduction && bun -e 'import {storyboardErrors} from "./kinds/storyboard"; const r=(p)=>JSON.parse(require("fs").readFileSync("evals/geo-part-1/"+p,"utf8")); console.log(storyboardErrors(r("failed-storyboard.json"), r("inputs/research.json")))'
```

Then record what it actually prints (at minimum the hashtag error is expected, since the original posted 11/10 tags):

```json
{
  "failed": {
    "hardChecksFail": true,
    "hardErrorsInclude": ["en hashtags: 11"],
    "critic": { "verdict": "revise", "maxScore": { "hook": 2 } }
  },
  "fresh": { "hardChecksFail": false, "critic": { "verdict": "pass" } }
}
```

Add the other substrings the real output contains to `hardErrorsInclude`.

- [ ] **Step 5: Run the test.**
  Run: `bun test test/eval-fixtures.test.ts`. Expected: PASS. (If a frozen input fails its kind, STOP and report `NEEDS_CONTEXT` with the errors; do not edit the inputs.)

- [ ] **Step 6: Write `evals/run.ts`.**

```ts
#!/usr/bin/env bun
// LLM eval for one case (spec §G): fresh storyboard → hard checks → critic, plus the critic on the
// known-failed storyboard. Not a test: it spends subscription calls and is not deterministic.
//   bun run packages/preproduction/evals/run.ts geo-part-1
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { validateDoc } from "../kinds";
import { storyboardErrors } from "../kinds/storyboard";
import { resolvePlan } from "../recipes";
import { llmRunner } from "../runners";
import type { Stage } from "../types";

const name = process.argv[2];
if (!name) { console.error("usage: run.ts <case>"); process.exit(2); }
const dir = join(import.meta.dir, name);
const read = (p: string) => JSON.parse(readFileSync(join(dir, p), "utf8"));
const research = read("inputs/research.json");
const brief = read("inputs/brief.json");
const script = read("inputs/script.json");
const failed = read("failed-storyboard.json");
const exp = read("expect.json");

const plan = resolvePlan("instagram_set", { skip: ["references"] });
const stage = (k: string) => plan.stages.find((s) => s.key === k)!;
const runner = llmRunner();
const timings: string[] = [];

/** Same retry contract as the engine: up to MAX_ATTEMPTS attempts (exported from engine.ts), feeding validation errors back. */
async function produce(st: Stage, byStage: Record<string, unknown>, byKind: Record<string, unknown>) {
  let errors: string[] = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const t0 = Date.now();
    const out = await runner.produce(st, { byStage, byKind, parentIds: [] }, { errors });
    timings.push(`${st.key} attempt ${attempt}: ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    const r = validateDoc(st.docKind, out.raw, byKind);
    if (r.ok) return { doc: r.doc as any, flags: r.flags, attempts: attempt };
    errors = r.errors;
  }
  throw new Error(`${st.key} failed validation ${MAX_ATTEMPTS} times:\n- ${errors.join("\n- ")}`);
}

const fresh = await produce(stage("storyboard"), { brief, script, research }, { brief, script, research });
const critFresh = await produce(stage("critique"), { storyboard: fresh.doc, brief, research }, { storyboard: fresh.doc, brief, research });
// the failed storyboard is judged as-is: the critic must see it even though hard checks reject it
const critFailed = await produce(stage("critique"), { storyboard: failed, brief, research }, { storyboard: failed, brief, research });
const failedHard = storyboardErrors(failed, research);

const results: [string, boolean][] = [
  ["failed: hard checks fail as recorded", (failedHard.length > 0) === exp.failed.hardChecksFail],
  ["failed: critic verdict", critFailed.doc.verdict === exp.failed.critic.verdict],
  ...Object.entries(exp.failed.critic.maxScore as Record<string, number>).map(([k, max]) =>
    [`failed: critic ${k} ≤ ${max}`, critFailed.doc.scores[k].score <= max] as [string, boolean]),
  ["fresh: critic verdict", critFresh.doc.verdict === exp.fresh.critic.verdict],
];

const table = (c: any) => Object.entries(c.scores).map(([k, v]: any) => `| ${k} | ${v.score} | ${v.reason} |`).join("\n");
const issues = (c: any) => c.issues.map((i: any) => `- [${i.severity}] slide ${i.slide ?? "all"}: ${i.problem} → ${i.fix}`).join("\n") || "- none";
const slides = (d: any) => d.slides.map((s: any) =>
  `| ${s.index} | ${s.job} | ${s.device} | ${s.copy.en.head}${s.copy.en.body ? ` — ${s.copy.en.body}` : ""} | ${s.copy.fa.head} | ${s.factIds.join(", ")} |`).join("\n");

const md = `# Eval: ${name}

${results.map(([n, ok]) => `- ${ok ? "✅" : "❌"} ${n}`).join("\n")}

## Fresh storyboard (attempts: ${fresh.attempts})
**Concept:** ${fresh.doc.concept} · **chip:** ${fresh.doc.chip}

| # | job | device | EN | FA | facts |
|---|---|---|---|---|---|
${slides(fresh.doc)}

**Caption (en):** ${fresh.doc.caption.en}
**Hashtags:** ${fresh.doc.hashtags.en.join(" ")} · ${fresh.doc.hashtags.fa.join(" ")}

### Critique of the fresh storyboard — ${critFresh.doc.verdict}
| rubric | score | reason |
|---|---|---|
${table(critFresh.doc)}

${issues(critFresh.doc)}

## Failed storyboard (the #166 carousel)
Hard checks: ${failedHard.length ? failedHard.map((e) => `\n- ${e}`).join("") : "none"}

### Critique of the failed storyboard — ${critFailed.doc.verdict}
| rubric | score | reason |
|---|---|---|
${table(critFailed.doc)}

${issues(critFailed.doc)}

## Cost
${timings.map((t) => `- ${t}`).join("\n")}
`;
writeFileSync(join(dir, "report.md"), md);
writeFileSync(join(dir, "fresh-storyboard.json"), `${JSON.stringify(fresh.doc, null, 2)}\n`);
console.log(md.split("\n").slice(0, results.length + 2).join("\n"));
process.exit(results.every(([, ok]) => ok) ? 0 : 1);
```

- [ ] **Step 7: Add the just recipe** after `preprod` in `justfile`:

```just
# LLM eval of the storyboard + critic on a frozen case (#175): `just eval geo-part-1`.
# Uses the claude CLI's own login; the .env OAuth token is not needed (and is revoked).
[positional-arguments]
eval *args:
    unset CLAUDE_CODE_OAUTH_TOKEN; bun run packages/preproduction/evals/run.ts "$@"
```

- [ ] **Step 8: Run the full suite. Do NOT run the LLM eval** (the controller runs it).
  Run: `cd packages/preproduction && bun test`. Expected: all pass.
  Then smoke-check that the script parses: `bun build packages/preproduction/evals/run.ts --target=bun --outdir=/tmp/evalcheck >/dev/null && echo ok`.

- [ ] **Step 9: Commit**

```bash
git add packages/preproduction/evals packages/preproduction/test justfile
git commit -m "preproduction: eval case #1 — GEO Part 1 storyboard + critic (#175)"
```

---

## After the tasks (controller)

1. Release the site repo's tokens (Task 1), with owner approval for the deploy. Then run `bun skills/brand-mbaneshi/scripts/sync.ts` and confirm there's no diff.
2. Symlink the skill: `ln -s ~/mytodo/skills/brand-mbaneshi ~/.claude/skills/brand-mbaneshi`.
3. Run `just eval geo-part-1` and show the owner `report.md` (the storyboard approval is the real gate).
