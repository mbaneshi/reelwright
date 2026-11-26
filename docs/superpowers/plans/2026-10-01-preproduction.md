# Pre-production Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn a raw content idea into a validated chain of documents: idea, angles, research, brief,
script, shot list, step map. The chain runs through a registry-driven engine that the dashboard, eve
and a CLI all drive.

**Architecture:**
- A new workspace package, `@reelwright/preproduction`, holds the swappable pieces as plain registries:
  - **document kinds** (Zod schemas plus checks);
  - **recipes** (ordered stages);
  - **runners** (`llm`, `human`, `tool`);
  - **LLM backends** (`claude` CLI, Ollama).
- An **engine** drives them through a `Store` interface, with an in-memory store for tests and a
  Drizzle store over a new `content.runs` table plus versioned `content.content_assets` rows.
- The dashboard and eve call the engine. Long runs execute in a detached `bun` CLI process, so no web
  request waits on an LLM.

**Tech Stack:** Bun (runtime + `bun test`, no tsc), TypeScript, Zod 4 (`z.toJSONSchema`), Drizzle ORM
0.36 + drizzle-kit 0.28 on the self-hosted Supabase Postgres, Next.js App Router server actions, eve
tools (`defineTool`), the `claude` CLI, and the Ollama HTTP API.

**Spec:** `docs/superpowers/specs/2026-10-01-preproduction-design.md`

## Global Constraints

- **`bun test` is the gate.** Never run or report `tsc`.
- **Package manager is pnpm** for workspace dependencies. **Bun** runs scripts and tests.
- **Every domain table has `org_id` and RLS on**, with the policy `"org members can access"` and the
  same `USING` clause as `0005_enable-rls-content.sql`. The single org is
  `00000000-0000-0000-0000-000000000001`.
- **Generic bucket:** stage documents live in `content.content_assets`. `asset_type` = the document
  kind, and lifecycle status goes in `payload.status` per #138 (`ok`, `test`, `superseded`,
  `defective`). Staleness is a separate `payload.stale` boolean, never a status.
- **Tests that write DB rows set `MYTODO_ASSET_STATUS=test`, skip without `DATABASE_URL`, and delete
  their rows.**
- **Files in `apps/agent/agent/tools/` become eve tools.** Never put tests or helpers there.
- **Bilingual:** every user-facing text field in the script kind is `{ en, fa }`, and both are required.
- **No text inside AI visuals:** `shot_list` rejects a `visual.description` that asks for words, quotes,
  captions, logos or titles.
- **The LLM `claude` backend never gets `Bash`, `Write`, `Edit` or `NotebookEdit`.** It gets `WebSearch`
  and `WebFetch` only when the stage declares them.
- **Never `docker compose` the stateful stack from a worktree.** Run migrations with
  `DATABASE_URL` against the running stack.
- **Commit messages end with:**
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01PxqbsNkaH9QULBHphWKxrs
  ```

## Review Focus

1. **Double-clicked "Advance", or two processes on one run:** the second must exit without producing
   duplicate document versions. Pinned in Task 6 by `advance is a no-op while another advance holds
   the run`.
2. **Model output wrapped in prose or code fences, or not JSON at all:**
   - fences and surrounding prose are stripped;
   - a non-JSON reply triggers one retry carrying the errors;
   - after that the run is `failed` with readable errors and the raw output kept.

   Pinned in Task 4 (`extractJson`) and Task 6 (`a stage that fails validation twice marks the run
   failed and keeps the raw output`).
3. **A script missing Persian, or citing a fact that research never produced:** it must be rejected,
   not stored. Pinned in Task 1 (`script rejects missing fa` and `script rejects unknown fact id`).
4. **Editing or regenerating an upstream stage after downstream documents exist:** downstream becomes
   stale and `advance` regenerates it. Pinned in Task 6 (`edit marks downstream stale and advance
   regenerates it`).
5. **`claude` not on PATH, a hung CLI, or Ollama down:** the run becomes `failed` with a message naming
   the backend. It never hangs forever. Pinned in Task 4 (`claude backend rejects with a clear error
   when the binary is missing` and `ollama backend refuses tool stages`) and by the per-call timeout.

---

## File Structure

```
packages/preproduction/                 @reelwright/preproduction (new workspace package)
  package.json
  index.ts                              public exports
  types.ts                              Stage, Recipe, Plan, Run, StoredDoc, Store, Runner, Backend types
  kinds/index.ts                        kind registry: getKind(), registerKind(), listKinds()
  kinds/{idea,angles,research,brief,script,shot_list,step_map}.ts
  recipes/index.ts                      recipe registry + resolvePlan(recipeKey, overrides)
  recipes/instagram_set.ts              the default recipe (7 stages)
  json.ts                               extractJson()
  backends/index.ts                     backend registry: getBackend()
  backends/claude-cli.ts                claude -p subprocess backend
  backends/ollama.ts                    Ollama /api/chat backend
  prompts/{angles,research,brief,script,shot_list,step_map}.v1.md
  runners/index.ts                      default runners map
  runners/llm.ts  runners/human.ts  runners/tool.ts
  engine.ts                             startRun, runStage, advance, regenerate, pick, approve, edit
  store/memory.ts                       MemoryStore (tests, dry runs)
  store/db.ts                           DbStore (Drizzle)
  cli.ts                                bun run cli.ts advance|regenerate|status <runId> …
  test/{kinds,recipes,json,backends,runners,engine,db-store}.test.ts
packages/db/domains/content/schema.ts   + runs table
packages/db/migrations/0009_*.sql, 0010_enable-rls-runs.sql
apps/agent/agent/tools/{start_preproduction,advance_run,regenerate_stage,run_status}.ts
apps/web/src/app/[domain]/[[...rest]]/
  preproduction-actions.ts              server actions
  runs-view.tsx  new-run-form.tsx  run-view.tsx  doc-view.tsx  auto-refresh.tsx
  page.tsx                              + content/runs routing
justfile                                + preprod recipe
```

---

### Task 1: Package scaffold, types and the document-kind registry

**Files:**
- Create: `packages/preproduction/package.json`, `packages/preproduction/types.ts`,
  `packages/preproduction/kinds/index.ts`, `packages/preproduction/kinds/idea.ts`,
  `packages/preproduction/kinds/angles.ts`, `packages/preproduction/kinds/research.ts`,
  `packages/preproduction/kinds/brief.ts`, `packages/preproduction/kinds/script.ts`,
  `packages/preproduction/kinds/shot_list.ts`, `packages/preproduction/kinds/step_map.ts`
- Test: `packages/preproduction/test/kinds.test.ts`

**Interfaces:**
- Produces:
  - `type Bilingual = { en: string; fa: string }`
  - `interface DocKind<T = unknown> { kind: string; schema: z.ZodType<T>; check?(doc: T, inputsByKind: Record<string, unknown>): string[]; flags?(doc: T): string[] }`
  - `getKind(kind: string): DocKind`, which throws `unknown document kind "<kind>"`
  - `registerKind(k: DocKind): void`
  - `listKinds(): string[]`
  - `validateDoc(kind: string, raw: unknown, inputsByKind: Record<string, unknown>): { ok: true; doc: unknown; flags: string[] } | { ok: false; errors: string[] }`
  - every type in `types.ts`, shown in Step 3

- [ ] **Step 1: Create the package manifest**

`packages/preproduction/package.json`:
```json
{
  "name": "@reelwright/preproduction",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./index.ts"
  },
  "dependencies": {
    "@reelwright/db": "workspace:^",
    "drizzle-orm": "^0.36.0",
    "zod": "4.5.4"
  }
}
```

Run: `cd ~/mytodo/.worktrees/feat/154-preproduction-spec && pnpm install`
Expected: completes and links `@reelwright/preproduction`.

- [ ] **Step 2: Write the failing kind tests**

`packages/preproduction/test/kinds.test.ts`:
```ts
import { expect, test } from "bun:test";
import { getKind, listKinds, validateDoc } from "../kinds";

const bi = (s: string) => ({ en: s, fa: `${s} (fa)` });
const research = {
  facts: [
    { id: "f1", claim: "Most side projects stall in week 2", source: "https://example.com/a", confidence: "medium" },
    { id: "f2", claim: "Scope cuts raise completion", source: "https://example.com/b", confidence: "high" },
    { id: "f3", claim: "Shipping weekly sustains momentum", source: "https://example.com/c", confidence: "low" },
  ],
  examples: ["e1"], alreadyPosted: ["p1"], gaps: ["g1"],
};
const script = () => ({
  hook: bi("Your project didn't die. You killed it."),
  carousel: { slides: Array.from({ length: 5 }, (_, i) => ({ title: bi(`S${i}`), body: bi(`B${i}`), factIds: ["f1"] })) },
  reel: { beats: [
    { startSec: 0, durationSec: 5, text: bi("Hook"), visualIntent: "a dimming desk lamp", factIds: [] },
    { startSec: 5, durationSec: 10, text: bi("Trap"), visualIntent: "a cluttered whiteboard", factIds: ["f2"] },
    { startSec: 15, durationSec: 5, text: bi("CTA"), visualIntent: "a hand closing a laptop", factIds: [] },
  ] },
  post: { headline: bi("Scope kills projects") },
  caption: bi("caption"),
  hashtags: { en: ["#buildinpublic"], fa: ["#برنامه_نویسی"] },
  altText: bi("alt"),
});

test("all seven default kinds are registered", () => {
  expect(listKinds().sort()).toEqual(["angles", "brief", "idea", "research", "script", "shot_list", "step_map"]);
});

test("unknown kind throws a clear error", () => {
  expect(() => getKind("nope")).toThrow('unknown document kind "nope"');
});

test("idea accepts text and rejects empty", () => {
  expect(validateDoc("idea", { text: "Why side projects die" }, {}).ok).toBe(true);
  expect(validateDoc("idea", { text: "" }, {}).ok).toBe(false);
});

test("research with fewer than 3 facts is valid but flagged thin", () => {
  const r = validateDoc("research", { ...research, facts: research.facts.slice(0, 2) }, {});
  expect(r.ok).toBe(true);
  if (r.ok) expect(r.flags).toEqual(["thin_research"]);
});

test("research with 3+ facts has no flags", () => {
  const r = validateDoc("research", research, {});
  expect(r.ok && r.flags).toEqual([]);
});

test("script accepts a complete bilingual script citing known facts", () => {
  expect(validateDoc("script", script(), { research }).ok).toBe(true);
});

test("script rejects missing fa", () => {
  const s: any = script();
  s.caption = { en: "only english" };
  expect(validateDoc("script", s, { research }).ok).toBe(false);
});

test("script rejects unknown fact id", () => {
  const s: any = script();
  s.carousel.slides[0].factIds = ["f99"];
  const r = validateDoc("script", s, { research });
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.errors.join(" ")).toContain("f99");
});

test("script rejects a reel shorter than 15 s or longer than 30 s", () => {
  const s: any = script();
  s.reel.beats = [{ startSec: 0, durationSec: 5, text: bi("x"), visualIntent: "v", factIds: [] }];
  expect(validateDoc("script", s, { research }).ok).toBe(false);
});

const shot = (description: string) => ({
  shotId: "reel-01", format: "reel", index: 0, startSec: 0, durationSec: 5, aspect: "9:16",
  visual: { type: "image", description }, overlay: bi("Hook"),
});

test("shot_list accepts a text-free visual", () => {
  expect(validateDoc("shot_list", { shots: [shot("a desk lamp dimming in a dark room")] }, {}).ok).toBe(true);
});

test("shot_list rejects a visual that asks for words", () => {
  for (const d of ['a sign that says "quit"', "a poster with the title Scope", "a logo on a mug", "caption at the bottom"]) {
    expect(validateDoc("shot_list", { shots: [shot(d)] }, {}).ok).toBe(false);
  }
});

test("step_map rejects a shot id that is not in the shot list", () => {
  const shotList = { shots: [shot("a desk lamp")] };
  const good = { shots: [{ shotId: "reel-01", steps: ["image", "overlay"] }], set: { reel: ["stitch", "music", "export"], carousel: [], post: [] } };
  expect(validateDoc("step_map", good, { shot_list: shotList }).ok).toBe(true);
  const bad = { ...good, shots: [{ shotId: "reel-99", steps: ["image"] }] };
  expect(validateDoc("step_map", bad, { shot_list: shotList }).ok).toBe(false);
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `cd packages/preproduction && bun test test/kinds.test.ts`
Expected: FAIL, `Cannot find module '../kinds'`.

- [ ] **Step 4: Write `types.ts`**

`packages/preproduction/types.ts`:
```ts
import type { z } from "zod";

export type Bilingual = { en: string; fa: string };
export type Gate = "auto" | "notify" | "approve";

export type RunnerSpec =
  | { type: "llm"; prompt: string; promptVersion?: number; backend?: string; tools?: string[]; timeoutMs?: number }
  | { type: "human" }
  | { type: "tool"; name: string };

export interface Stage {
  key: string;
  docKind: string;
  inputs: string[]; // stage keys
  runner: RunnerSpec;
  fanout?: { n: number; pick: "human" | "first" };
  gate: Gate;
}

export interface Recipe {
  key: string;
  label: string;
  stages: Stage[];
}

export interface PlanOverrides {
  skip?: string[];
  runner?: Record<string, RunnerSpec>;
  gate?: Record<string, Gate>;
  insert?: { after: string; stage: Stage }[];
}

export interface Plan {
  recipe: string;
  stages: Stage[];
}

export type RunStatus = "pending" | "running" | "awaiting_approval" | "failed" | "done";

export interface Run {
  id: string;
  title: string;
  recipe: string;
  plan: Plan;
  stage: string;
  status: RunStatus;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProducedBy {
  runner: RunnerSpec["type"];
  backend?: string;
  model?: string;
  prompt?: string;
}

export interface StoredDoc {
  id: string;
  runId: string;
  stage: string;
  kind: string;
  version: number;
  doc: unknown | null; // null = human placeholder; for fanout stages: unknown[] (candidates)
  selected: number | null;
  approved: boolean;
  stale: boolean;
  flags: string[];
  parentIds: string[];
  producedBy: ProducedBy;
  createdAt: Date;
}

export type NewDoc = Omit<StoredDoc, "id" | "version" | "createdAt">;

export interface Store {
  createRun(r: { title: string; recipe: string; plan: Plan }): Promise<Run>;
  getRun(id: string): Promise<Run | undefined>;
  listRuns(): Promise<Run[]>;
  updateRun(id: string, patch: Partial<Pick<Run, "title" | "stage" | "status" | "error">>): Promise<void>;
  /** Atomically set status=running unless it already is. Returns false if another process holds the run. */
  tryLock(id: string): Promise<boolean>;
  /** Latest non-superseded document of a stage. */
  currentDoc(runId: string, stage: string): Promise<StoredDoc | undefined>;
  /** Inserts the next version and marks the previous current version superseded. */
  insertDoc(d: NewDoc): Promise<StoredDoc>;
  updateDoc(id: string, patch: Partial<Pick<StoredDoc, "selected" | "approved" | "stale">>): Promise<void>;
}

export interface StageInputs {
  byStage: Record<string, unknown>;
  byKind: Record<string, unknown>;
  parentIds: string[];
}

export interface RunnerContext {
  note?: string;
  errors?: string[];
}

export interface RunnerOutput {
  raw: unknown | null; // null => human placeholder
  producedBy: ProducedBy;
}

export interface Runner {
  produce(stage: Stage, inputs: StageInputs, ctx: RunnerContext): Promise<RunnerOutput>;
}

export interface Backend {
  name: string;
  model: string;
  complete(req: { prompt: string; tools: string[]; timeoutMs: number }): Promise<string>;
}

export type KindSchema<T> = z.ZodType<T>;
```

- [ ] **Step 5: Write the kinds**

`packages/preproduction/kinds/index.ts`:
```ts
import type { z } from "zod";
import { idea } from "./idea";
import { angles } from "./angles";
import { research } from "./research";
import { brief } from "./brief";
import { script } from "./script";
import { shotList } from "./shot_list";
import { stepMap } from "./step_map";

export interface DocKind<T = any> {
  kind: string;
  schema: z.ZodType<T>;
  /** Cross-document checks; return human-readable error strings (empty = ok). */
  check?(doc: T, inputsByKind: Record<string, unknown>): string[];
  /** Non-fatal flags; any flag forces the next stage's gate to "approve". */
  flags?(doc: T): string[];
}

const registry = new Map<string, DocKind>();

export function registerKind(k: DocKind): void {
  registry.set(k.kind, k);
}

export function getKind(kind: string): DocKind {
  const k = registry.get(kind);
  if (!k) throw new Error(`unknown document kind "${kind}"`);
  return k;
}

export function listKinds(): string[] {
  return [...registry.keys()];
}

export function validateDoc(
  kind: string,
  raw: unknown,
  inputsByKind: Record<string, unknown>,
): { ok: true; doc: unknown; flags: string[] } | { ok: false; errors: string[] } {
  const k = getKind(kind);
  const parsed = k.schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) };
  }
  const errors = k.check?.(parsed.data, inputsByKind) ?? [];
  if (errors.length) return { ok: false, errors };
  return { ok: true, doc: parsed.data, flags: k.flags?.(parsed.data) ?? [] };
}

for (const k of [idea, angles, research, brief, script, shotList, stepMap]) registerKind(k);
```

`packages/preproduction/kinds/idea.ts`:
```ts
import { z } from "zod";
import type { DocKind } from "./index";

const schema = z.object({
  text: z.string().trim().min(3, "Describe the idea in at least a few words"),
  notes: z.string().optional(),
  links: z.array(z.string().url()).optional(),
});

export const idea: DocKind<z.infer<typeof schema>> = { kind: "idea", schema };
```

`packages/preproduction/kinds/angles.ts`:
```ts
import { z } from "zod";
import type { DocKind } from "./index";

// One candidate angle; the angles stage fans out to several and the user picks one.
const schema = z.object({
  title: z.string().min(3),
  audience: z.string().min(3),
  promise: z.string().min(3),
  hook: z.string().min(3),
  whyNow: z.string().min(3),
  formatFit: z.string().min(3),
});

export const angles: DocKind<z.infer<typeof schema>> = { kind: "angles", schema };
```

`packages/preproduction/kinds/research.ts`:
```ts
import { z } from "zod";
import type { DocKind } from "./index";

const fact = z.object({
  id: z.string().regex(/^f\d+$/, "fact ids look like f1, f2, …"),
  claim: z.string().min(3),
  source: z.string().url(),
  confidence: z.enum(["high", "medium", "low"]),
});

const schema = z.object({
  facts: z.array(fact).min(1),
  examples: z.array(z.string()),
  alreadyPosted: z.array(z.string()),
  gaps: z.array(z.string()),
});

export const research: DocKind<z.infer<typeof schema>> = {
  kind: "research",
  schema,
  check: (doc) => {
    const ids = doc.facts.map((f) => f.id);
    return ids.length === new Set(ids).size ? [] : ["facts: fact ids must be unique"];
  },
  flags: (doc) => (doc.facts.length < 3 ? ["thin_research"] : []),
};
```

`packages/preproduction/kinds/brief.ts`:
```ts
import { z } from "zod";
import type { DocKind } from "./index";

const schema = z.object({
  audience: z.string().min(3),
  message: z.string().min(3),
  tone: z.string().min(3),
  cta: z.string().min(3),
  brandRules: z.array(z.string()),
  formats: z.array(z.enum(["carousel", "reel", "post"])).min(1),
});

export const brief: DocKind<z.infer<typeof schema>> = { kind: "brief", schema };
```

`packages/preproduction/kinds/script.ts`:
```ts
import { z } from "zod";
import type { DocKind } from "./index";

const bi = z.object({ en: z.string().min(1), fa: z.string().min(1) });
const factIds = z.array(z.string());

const schema = z.object({
  hook: bi,
  carousel: z.object({
    slides: z.array(z.object({ title: bi, body: bi, factIds })).min(5).max(8),
  }),
  reel: z.object({
    beats: z.array(z.object({
      startSec: z.number().min(0),
      durationSec: z.number().positive(),
      text: bi,
      visualIntent: z.string().min(3),
      factIds,
    })).min(1),
  }),
  post: z.object({ headline: bi }),
  caption: bi,
  hashtags: z.object({ en: z.array(z.string()).min(1), fa: z.array(z.string()).min(1) }),
  altText: bi,
});

type Script = z.infer<typeof schema>;

export const script: DocKind<Script> = {
  kind: "script",
  schema,
  check: (doc, inputsByKind) => {
    const errors: string[] = [];
    const research = inputsByKind.research as { facts: { id: string }[] } | undefined;
    const known = new Set(research?.facts.map((f) => f.id) ?? []);
    const cited = [...doc.carousel.slides.flatMap((s) => s.factIds), ...doc.reel.beats.flatMap((b) => b.factIds)];
    for (const id of cited) if (!known.has(id)) errors.push(`cites fact ${id}, which is not in the research`);
    const total = doc.reel.beats.reduce((t, b) => t + b.durationSec, 0);
    if (total < 15 || total > 30) errors.push(`reel runs ${total}s; it must be 15–30s`);
    return errors;
  },
};
```

`packages/preproduction/kinds/shot_list.ts`:
```ts
import { z } from "zod";
import type { DocKind } from "./index";

// Words, numbers-as-text, logos and captions never go inside AI pixels — they belong in `overlay`.
const TEXT_IN_VISUAL = /["“”«»]|\b(text|caption|captions|logo|title|titles|words?|letters?|typography|label|labels|says|written|headline)\b/i;

const shot = z.object({
  shotId: z.string().min(1),
  format: z.enum(["reel", "carousel", "post"]),
  index: z.number().int().min(0),
  startSec: z.number().min(0).optional(),
  durationSec: z.number().positive().optional(),
  aspect: z.enum(["9:16", "4:5", "1:1"]),
  visual: z.object({
    type: z.enum(["image", "video", "animation", "card", "footage"]),
    description: z.string().min(3),
    mood: z.string().optional(),
  }),
  overlay: z.object({ en: z.string(), fa: z.string() }).nullable(),
  notes: z.string().optional(),
});

const schema = z.object({ shots: z.array(shot).min(1) });

export const shotList: DocKind<z.infer<typeof schema>> = {
  kind: "shot_list",
  schema,
  check: (doc) => {
    const errors: string[] = [];
    for (const s of doc.shots) {
      if (TEXT_IN_VISUAL.test(s.visual.description)) {
        errors.push(`${s.shotId}: visual.description asks for text ("${s.visual.description}"); put words in overlay`);
      }
    }
    const ids = doc.shots.map((s) => s.shotId);
    if (ids.length !== new Set(ids).size) errors.push("shot ids must be unique");
    return errors;
  },
};
```

`packages/preproduction/kinds/step_map.ts`:
```ts
import { z } from "zod";
import type { DocKind } from "./index";

export const STEPS = ["image", "video", "animation", "card", "footage", "overlay", "stitch", "caption", "music", "export"] as const;
const step = z.enum(STEPS);

const schema = z.object({
  shots: z.array(z.object({ shotId: z.string().min(1), steps: z.array(step).min(1) })).min(1),
  set: z.object({ reel: z.array(step), carousel: z.array(step), post: z.array(step) }),
});

export const stepMap: DocKind<z.infer<typeof schema>> = {
  kind: "step_map",
  schema,
  check: (doc, inputsByKind) => {
    const shotList = inputsByKind.shot_list as { shots: { shotId: string }[] } | undefined;
    const known = new Set(shotList?.shots.map((s) => s.shotId) ?? []);
    return doc.shots.filter((s) => !known.has(s.shotId)).map((s) => `${s.shotId} is not in the shot list`);
  },
};
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `cd packages/preproduction && bun test test/kinds.test.ts`
Expected: PASS, 12 tests.

- [ ] **Step 7: Commit**

```bash
git add packages/preproduction pnpm-lock.yaml
git commit -m "preproduction: package scaffold, types, document-kind registry (#154)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01PxqbsNkaH9QULBHphWKxrs"
```

---

### Task 2: Recipe registry and per-run plan resolution

**Files:**
- Create: `packages/preproduction/recipes/index.ts`, `packages/preproduction/recipes/instagram_set.ts`
- Test: `packages/preproduction/test/recipes.test.ts`

**Interfaces:**
- Consumes: `Stage`, `Recipe`, `Plan`, `PlanOverrides` from `types.ts`; `getKind` from `kinds`.
- Produces:
  - `registerRecipe(r: Recipe): void`
  - `getRecipe(key: string): Recipe`, which throws `unknown recipe "<key>"`
  - `listRecipes(): Recipe[]`
  - `resolvePlan(recipeKey: string, overrides?: PlanOverrides): Plan`
  - `instagramSet: Recipe`

- [ ] **Step 1: Write the failing tests**

`packages/preproduction/test/recipes.test.ts`:
```ts
import { expect, test } from "bun:test";
import { getRecipe, listRecipes, resolvePlan } from "../recipes";

test("instagram_set is registered with seven stages in order", () => {
  expect(getRecipe("instagram_set").stages.map((s) => s.key)).toEqual(
    ["idea", "angles", "research", "brief", "script", "shot_list", "step_map"],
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd packages/preproduction && bun test test/recipes.test.ts`
Expected: FAIL, `Cannot find module '../recipes'`.

- [ ] **Step 3: Implement the recipes**

`packages/preproduction/recipes/instagram_set.ts`:
```ts
import type { Recipe } from "../types";

// The default pre-production recipe for one Instagram set (spec §4). Every field is data:
// swap a runner, a gate or a backend here, or per run via PlanOverrides.
export const instagramSet: Recipe = {
  key: "instagram_set",
  label: "Instagram set (caption, post, carousel, reel)",
  stages: [
    { key: "idea", docKind: "idea", inputs: [], runner: { type: "human" }, gate: "auto" },
    { key: "angles", docKind: "angles", inputs: ["idea"], runner: { type: "llm", prompt: "angles", backend: "claude" }, fanout: { n: 4, pick: "human" }, gate: "approve" },
    { key: "research", docKind: "research", inputs: ["idea", "angles"], runner: { type: "llm", prompt: "research", backend: "claude", tools: ["WebSearch", "WebFetch"], timeoutMs: 600_000 }, gate: "notify" },
    { key: "brief", docKind: "brief", inputs: ["angles", "research"], runner: { type: "llm", prompt: "brief", backend: "claude" }, gate: "auto" },
    { key: "script", docKind: "script", inputs: ["brief", "research"], runner: { type: "llm", prompt: "script", backend: "claude", timeoutMs: 600_000 }, fanout: { n: 3, pick: "human" }, gate: "approve" },
    { key: "shot_list", docKind: "shot_list", inputs: ["script"], runner: { type: "llm", prompt: "shot_list", backend: "claude" }, gate: "auto" },
    { key: "step_map", docKind: "step_map", inputs: ["shot_list"], runner: { type: "llm", prompt: "step_map", backend: "claude" }, gate: "notify" },
  ],
};
```

`packages/preproduction/recipes/index.ts`:
```ts
import { getKind } from "../kinds";
import type { Plan, PlanOverrides, Recipe, Stage } from "../types";
import { instagramSet } from "./instagram_set";

const registry = new Map<string, Recipe>();

export function registerRecipe(r: Recipe): void {
  registry.set(r.key, r);
}

export function getRecipe(key: string): Recipe {
  const r = registry.get(key);
  if (!r) throw new Error(`unknown recipe "${key}"`);
  return r;
}

export function listRecipes(): Recipe[] {
  return [...registry.values()];
}

export function resolvePlan(recipeKey: string, overrides: PlanOverrides = {}): Plan {
  let stages: Stage[] = structuredClone(getRecipe(recipeKey).stages);

  for (const key of overrides.skip ?? []) {
    const skipped = stages.find((s) => s.key === key);
    if (!skipped) continue;
    stages = stages.filter((s) => s.key !== key);
    // whoever read the skipped stage now reads what the skipped stage read
    for (const s of stages) {
      if (s.inputs.includes(key)) {
        s.inputs = [...new Set(s.inputs.flatMap((i) => (i === key ? skipped.inputs : [i])))];
      }
    }
  }
  for (const [key, runner] of Object.entries(overrides.runner ?? {})) {
    const s = stages.find((x) => x.key === key);
    if (s) s.runner = runner;
  }
  for (const [key, gate] of Object.entries(overrides.gate ?? {})) {
    const s = stages.find((x) => x.key === key);
    if (s) s.gate = gate;
  }
  for (const { after, stage } of overrides.insert ?? []) {
    const i = stages.findIndex((s) => s.key === after);
    stages.splice(i < 0 ? stages.length : i + 1, 0, structuredClone(stage));
  }

  const seen = new Set<string>();
  for (const s of stages) {
    getKind(s.docKind);
    for (const input of s.inputs) {
      if (!seen.has(input)) throw new Error(`stage "${s.key}" reads "${input}", which is not an earlier stage`);
    }
    seen.add(s.key);
  }
  return { recipe: recipeKey, stages };
}

registerRecipe(instagramSet);
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd packages/preproduction && bun test test/recipes.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add packages/preproduction/recipes packages/preproduction/test/recipes.test.ts
git commit -m "preproduction: recipe registry, instagram_set recipe, per-run plan overrides (#154)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01PxqbsNkaH9QULBHphWKxrs"
```

---

### Task 3: The in-memory store

**Files:**
- Create: `packages/preproduction/store/memory.ts`
- Test: `packages/preproduction/test/memory-store.test.ts`

**Interfaces:**
- Consumes: `Store`, `Run`, `StoredDoc`, `NewDoc`, `Plan` from `types.ts`.
- Produces: `class MemoryStore implements Store`. Task 7 builds `DbStore` with the same behaviour, and
  Task 6's tests run against this class.

- [ ] **Step 1: Write the failing tests**

`packages/preproduction/test/memory-store.test.ts`:
```ts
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
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd packages/preproduction && bun test test/memory-store.test.ts`
Expected: FAIL, `Cannot find module '../store/memory'`.

- [ ] **Step 3: Implement**

`packages/preproduction/store/memory.ts`:
```ts
import type { NewDoc, Plan, Run, Store, StoredDoc } from "../types";

export class MemoryStore implements Store {
  runs = new Map<string, Run>();
  docs: (StoredDoc & { superseded: boolean })[] = [];
  private seq = 0;
  private id = () => `m${++this.seq}`;

  async createRun(r: { title: string; recipe: string; plan: Plan }): Promise<Run> {
    const now = new Date();
    const run: Run = { id: this.id(), title: r.title, recipe: r.recipe, plan: r.plan, stage: r.plan.stages[0]?.key ?? "done", status: "pending", error: null, createdAt: now, updatedAt: now };
    this.runs.set(run.id, run);
    return structuredClone(run);
  }

  async getRun(id: string) {
    const r = this.runs.get(id);
    return r && structuredClone(r);
  }

  async listRuns() {
    return [...this.runs.values()].sort((a, b) => +b.updatedAt - +a.updatedAt).map((r) => structuredClone(r));
  }

  async updateRun(id: string, patch: Partial<Pick<Run, "title" | "stage" | "status" | "error">>) {
    const r = this.runs.get(id);
    if (r) Object.assign(r, patch, { updatedAt: new Date() });
  }

  async tryLock(id: string) {
    const r = this.runs.get(id);
    if (!r || r.status === "running") return false;
    r.status = "running";
    return true;
  }

  async currentDoc(runId: string, stage: string) {
    const d = this.docs.filter((x) => x.runId === runId && x.stage === stage && !x.superseded).at(-1);
    if (!d) return undefined;
    const { superseded, ...rest } = d;
    return structuredClone(rest);
  }

  async insertDoc(d: NewDoc): Promise<StoredDoc> {
    const prev = this.docs.filter((x) => x.runId === d.runId && x.stage === d.stage);
    for (const p of prev) p.superseded = true;
    const doc = { ...structuredClone(d), id: this.id(), version: prev.length + 1, createdAt: new Date(), superseded: false };
    this.docs.push(doc);
    const { superseded, ...rest } = doc;
    return structuredClone(rest);
  }

  async updateDoc(id: string, patch: Partial<Pick<StoredDoc, "selected" | "approved" | "stale">>) {
    const d = this.docs.find((x) => x.id === id);
    if (d) Object.assign(d, patch);
  }
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `cd packages/preproduction && bun test test/memory-store.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 5: Commit**

```bash
git add packages/preproduction/store/memory.ts packages/preproduction/test/memory-store.test.ts
git commit -m "preproduction: in-memory Store for tests and dry runs (#154)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01PxqbsNkaH9QULBHphWKxrs"
```

---

### Task 4: JSON extraction and the swappable LLM backends

**Files:**
- Create: `packages/preproduction/json.ts`, `packages/preproduction/backends/index.ts`,
  `packages/preproduction/backends/claude-cli.ts`, `packages/preproduction/backends/ollama.ts`
- Test: `packages/preproduction/test/json.test.ts`, `packages/preproduction/test/backends.test.ts`

**Interfaces:**
- Consumes: `Backend` from `types.ts`.
- Produces:
  - `extractJson(text: string): unknown`
  - `claudeArgs(prompt: string, tools: string[]): string[]`
  - `claudeCli(opts?: { bin?: string }): Backend`
  - `ollama(opts?: { model?: string; host?: string; fetchImpl?: typeof fetch }): Backend`
  - `registerBackend(b: Backend): void`
  - `getBackend(name: string): Backend`, which throws `unknown LLM backend "<name>"`

- [ ] **Step 1: Write the failing tests**

`packages/preproduction/test/json.test.ts`:
```ts
import { expect, test } from "bun:test";
import { extractJson } from "../json";

test("plain JSON", () => expect(extractJson('{"a":1}')).toEqual({ a: 1 }));
test("fenced JSON with prose around it", () =>
  expect(extractJson('Here you go:\n```json\n{"a":[1,2]}\n```\nHope that helps')).toEqual({ a: [1, 2] }));
test("JSON followed by trailing prose", () => expect(extractJson('{"a":{"b":2}} — done')).toEqual({ a: { b: 2 } }));
test("no JSON at all throws a readable error", () =>
  expect(() => extractJson("I cannot help with that")).toThrow("no JSON"));
```

`packages/preproduction/test/backends.test.ts`:
```ts
import { expect, test } from "bun:test";
import { claudeArgs, claudeCli } from "../backends/claude-cli";
import { ollama } from "../backends/ollama";
import { getBackend } from "../backends";

test("claude args never allow write tools; web tools only when asked", () => {
  const plain = claudeArgs("p", []);
  expect(plain).toContain("--output-format");
  const disallowed = plain[plain.indexOf("--disallowedTools") + 1].split(",");
  for (const t of ["Bash", "Write", "Edit", "NotebookEdit", "WebSearch", "WebFetch"]) expect(disallowed).toContain(t);
  expect(plain).not.toContain("--allowedTools");

  const web = claudeArgs("p", ["WebSearch", "WebFetch"]);
  expect(web[web.indexOf("--allowedTools") + 1]).toBe("WebSearch,WebFetch");
  const webDisallowed = web[web.indexOf("--disallowedTools") + 1].split(",");
  expect(webDisallowed).not.toContain("WebSearch");
  expect(webDisallowed).toContain("Bash");
});

test("claude backend rejects with a clear error when the binary is missing", async () => {
  const b = claudeCli({ bin: "/nonexistent/claude-binary" });
  await expect(b.complete({ prompt: "x", tools: [], timeoutMs: 5_000 })).rejects.toThrow("claude backend");
});

test("ollama backend posts to /api/chat and returns message content", async () => {
  let body: any;
  const fetchImpl = (async (url: string, init: any) => {
    body = { url, ...JSON.parse(init.body) };
    return new Response(JSON.stringify({ message: { content: '{"ok":true}' } }));
  }) as unknown as typeof fetch;
  const b = ollama({ model: "gemma4:26b", host: "http://h:1", fetchImpl });
  expect(await b.complete({ prompt: "hi", tools: [], timeoutMs: 1_000 })).toBe('{"ok":true}');
  expect(body).toMatchObject({ url: "http://h:1/api/chat", model: "gemma4:26b", format: "json", stream: false });
});

test("ollama backend refuses tool stages", async () => {
  const b = ollama({ fetchImpl: (async () => new Response("{}")) as unknown as typeof fetch });
  await expect(b.complete({ prompt: "x", tools: ["WebSearch"], timeoutMs: 1_000 })).rejects.toThrow("ollama backend cannot use tools");
});

test("registry has claude and ollama; unknown throws", () => {
  expect(getBackend("claude").name).toBe("claude");
  expect(getBackend("ollama").name).toBe("ollama");
  expect(() => getBackend("nope")).toThrow('unknown LLM backend "nope"');
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd packages/preproduction && bun test test/json.test.ts test/backends.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement**

`packages/preproduction/json.ts`:
```ts
/** Pull the first JSON value out of model output that may wrap it in prose or code fences. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.search(/[[{]/);
  if (start < 0) throw new Error(`no JSON in model output: ${text.slice(0, 200)}`);
  for (let end = body.length; end > start; end--) {
    const ch = body[end - 1];
    if (ch !== "}" && ch !== "]") continue;
    try {
      return JSON.parse(body.slice(start, end));
    } catch {
      // keep shrinking
    }
  }
  throw new Error(`no JSON in model output: ${text.slice(0, 200)}`);
}
```

`packages/preproduction/backends/claude-cli.ts`:
```ts
import { spawn } from "node:child_process";
import type { Backend } from "../types";

const NEVER = ["Bash", "Write", "Edit", "NotebookEdit"];
const WEB = ["WebSearch", "WebFetch"];

/** Same subprocess mechanism as apps/agent's ask_claude_code: read-only, web only when the stage asks. */
export function claudeArgs(prompt: string, tools: string[]): string[] {
  const allowed = tools.filter((t) => WEB.includes(t));
  const disallowed = [...NEVER, ...WEB.filter((t) => !allowed.includes(t))];
  const args = ["-p", prompt, "--output-format", "json", "--permission-mode", "default", "--disallowedTools", disallowed.join(",")];
  if (allowed.length) args.push("--allowedTools", allowed.join(","));
  return args;
}

export function claudeCli(opts: { bin?: string } = {}): Backend {
  const bin = opts.bin ?? "claude";
  return {
    name: "claude",
    model: "claude-cli-default",
    complete: ({ prompt, tools, timeoutMs }) =>
      new Promise((resolve, reject) => {
        let out = "";
        let err = "";
        const child = spawn(bin, claudeArgs(prompt, tools), { env: process.env, stdio: ["ignore", "pipe", "pipe"] });
        const timer = setTimeout(() => {
          child.kill("SIGTERM");
          reject(new Error(`claude backend timed out after ${Math.round(timeoutMs / 1000)}s`));
        }, timeoutMs);
        child.stdout.on("data", (d: Buffer) => (out += d.toString("utf8")));
        child.stderr.on("data", (d: Buffer) => (err += d.toString("utf8")));
        child.on("error", (e) => {
          clearTimeout(timer);
          reject(new Error(`claude backend could not start "${bin}": ${e.message}`));
        });
        child.on("close", (code) => {
          clearTimeout(timer);
          if (code !== 0) return reject(new Error(`claude backend exited ${code}: ${(err || out).slice(0, 500)}`));
          try {
            const parsed = JSON.parse(out) as { result?: string; is_error?: boolean };
            if (parsed.is_error) return reject(new Error(`claude backend error: ${String(parsed.result).slice(0, 500)}`));
            resolve(String(parsed.result ?? ""));
          } catch {
            reject(new Error(`claude backend returned non-JSON envelope: ${out.slice(0, 300)}`));
          }
        });
      }),
  };
}
```

`packages/preproduction/backends/ollama.ts`:
```ts
import type { Backend } from "../types";

/** Free local fallback. No tool use, so stages that need web research can't run on it. */
export function ollama(opts: { model?: string; host?: string; fetchImpl?: typeof fetch } = {}): Backend {
  const model = opts.model ?? "gemma4:26b";
  const host = opts.host ?? process.env.OLLAMA_HOST ?? "http://127.0.0.1:11434";
  const f = opts.fetchImpl ?? fetch;
  return {
    name: "ollama",
    model,
    async complete({ prompt, tools, timeoutMs }) {
      if (tools.length) throw new Error(`ollama backend cannot use tools (${tools.join(", ")}); use the claude backend for this stage`);
      let res: Response;
      try {
        res = await f(`${host}/api/chat`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }], format: "json", stream: false }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (e) {
        throw new Error(`ollama backend unreachable at ${host}: ${(e as Error).message}`);
      }
      if (!res.ok) throw new Error(`ollama backend HTTP ${res.status}`);
      const json = (await res.json()) as { message?: { content?: string } };
      return json.message?.content ?? "";
    },
  };
}
```

`packages/preproduction/backends/index.ts`:
```ts
import type { Backend } from "../types";
import { claudeCli } from "./claude-cli";
import { ollama } from "./ollama";

const registry = new Map<string, Backend>();

export function registerBackend(b: Backend): void {
  registry.set(b.name, b);
}

export function getBackend(name: string): Backend {
  const b = registry.get(name);
  if (!b) throw new Error(`unknown LLM backend "${name}"`);
  return b;
}

registerBackend(claudeCli());
registerBackend(ollama());
```

- [ ] **Step 4: Run to verify they pass**

Run: `cd packages/preproduction && bun test test/json.test.ts test/backends.test.ts`
Expected: PASS, 9 tests.

- [ ] **Step 5: Commit**

```bash
git add packages/preproduction/json.ts packages/preproduction/backends packages/preproduction/test/json.test.ts packages/preproduction/test/backends.test.ts
git commit -m "preproduction: JSON extraction + swappable LLM backends (claude CLI, Ollama) (#154)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01PxqbsNkaH9QULBHphWKxrs"
```

---

### Task 5: Runners and versioned prompts

**Files:**
- Create: `packages/preproduction/runners/index.ts`, `packages/preproduction/runners/llm.ts`,
  `packages/preproduction/runners/human.ts`, `packages/preproduction/runners/tool.ts`,
  `packages/preproduction/prompts/angles.v1.md`, `packages/preproduction/prompts/research.v1.md`,
  `packages/preproduction/prompts/brief.v1.md`, `packages/preproduction/prompts/script.v1.md`,
  `packages/preproduction/prompts/shot_list.v1.md`, `packages/preproduction/prompts/step_map.v1.md`
- Test: `packages/preproduction/test/runners.test.ts`

**Interfaces:**
- Consumes: `getKind` (Task 1), `getBackend` and `extractJson` (Task 4), and the `Runner`, `Stage`,
  `StageInputs` and `RunnerContext` types.
- Produces:
  - `llmRunner(opts?: { backendFor?: (name: string) => Backend }): Runner`
  - `humanRunner: Runner`
  - `registerToolRunner(name: string, fn: (inputs: StageInputs, ctx: RunnerContext) => Promise<unknown>): void`
  - `toolRunner: Runner`
  - `defaultRunners(): Record<"llm" | "human" | "tool", Runner>`
  - `buildPrompt(stage: Stage, inputs: StageInputs, ctx: RunnerContext): string`

- [ ] **Step 1: Write the failing tests**

`packages/preproduction/test/runners.test.ts`:
```ts
import { expect, test } from "bun:test";
import { buildPrompt, humanRunner, llmRunner, registerToolRunner, toolRunner } from "../runners";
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
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd packages/preproduction && bun test test/runners.test.ts`
Expected: FAIL, `Cannot find module '../runners'`.

- [ ] **Step 3: Write the prompt files**

`packages/preproduction/prompts/angles.v1.md`:
```markdown
You develop raw content ideas for a solo creator who builds software and AI automation and publishes
in English and Persian on Instagram.

Given the idea, propose distinct ANGLES: genuinely different takes, not rewordings. Mix formats such
as a listicle, a personal story, a contrarian take or a how-to. For each angle give: a short title; the
specific audience; the core promise (what the viewer gets); a hook line under 12 words that stops the
scroll; why this matters now; and which Instagram formats it fits best (carousel, reel, single post).

Write in English. Be specific and concrete; avoid generic motivational phrasing.
```

`packages/preproduction/prompts/research.v1.md`:
```markdown
You research a chosen content angle so every claim in the final post is true and sourced.

Use web search. Return:
- facts: 3–8 checkable claims, each with id f1, f2, … in order, the exact source URL you read, and
  your confidence (high / medium / low). Prefer primary sources and recent data. Never invent a URL.
  If you could not verify something, leave it out.
- examples: concrete real-world examples or case stories (one line each).
- alreadyPosted: what is already widely posted on this topic, so we avoid repeating it.
- gaps: angles or facts others miss that this post can own.
```

`packages/preproduction/prompts/brief.v1.md`:
```markdown
You write a one-page creative brief from the chosen angle and its research.

Return: the audience (specific), ONE single message the whole set must land, the tone, the call to
action, brand rules to respect (keep: no text inside AI-generated images; every word is added by
templates; bilingual EN + FA; factual claims only from the research), and which formats this set
includes (carousel, reel, post).
```

`packages/preproduction/prompts/script.v1.md`:
```markdown
You write the full script for one Instagram set from the brief and research, in BOTH English (en)
and Persian (fa). The Persian must be natural, fluent Persian written for a Persian reader, not a
literal translation.

Return:
- hook: the opening line.
- carousel.slides: 5–8 slides, each with a title, a short body, and the fact ids it relies on.
- reel.beats: a time-coded beat sheet totalling 15–30 seconds. Each beat has startSec, durationSec,
  the on-screen text, a visualIntent describing what is SEEN (never words or text in the image),
  and the fact ids it relies on.
- post.headline: the single-image post headline.
- caption, hashtags (5–12 per language, relevant, no banned or spammy tags), altText.

Only state facts that appear in the research, and cite their ids. Never cite an id the research
doesn't contain. Each candidate should use a clearly different hook.
```

`packages/preproduction/prompts/shot_list.v1.md`:
```markdown
You turn the approved script into a shot list: one row per carousel slide, per reel beat, and one
for the single post.

For each shot: a unique shotId (reel-01…, car-01…, post-01), the format, its index, start and
duration for reel beats, the aspect (reel 9:16, carousel 4:5, post 4:5 or 1:1), and the visual:
- type: image, video, animation, card or footage;
- description: what is SEEN, as a scene for an image or video generator.

ABSOLUTE RULE: the visual description must never ask for text, words, letters, numbers-as-text,
quotes, captions, titles, labels or logos. Every word on screen goes in `overlay` ({en, fa}), copied
from the script.
```

`packages/preproduction/prompts/step_map.v1.md`:
```markdown
You map each shot to the ordered production steps it needs, using only this vocabulary:
image, video, animation, card, footage, overlay, stitch, caption, music, export.

Per shot: e.g. an AI still with on-screen text is ["image", "overlay"]; a pure text slide is
["card"]; a moving shot is ["video", "overlay"] or ["image", "animation", "overlay"].
Then the set-level steps per format: e.g. reel ["stitch", "caption", "music", "export"], carousel
["export"], post ["export"]. Use every shotId from the shot list exactly once. Do NOT name tools.
```

- [ ] **Step 4: Implement the runners**

`packages/preproduction/runners/llm.ts`:
```ts
import { readFileSync } from "node:fs";
import { z } from "zod";
import { getBackend } from "../backends";
import { extractJson } from "../json";
import { getKind } from "../kinds";
import type { Backend, Runner, RunnerContext, Stage, StageInputs } from "../types";

const promptsDir = new URL("../prompts/", import.meta.url);

function loadPrompt(name: string, version: number): string {
  return readFileSync(new URL(`${name}.v${version}.md`, promptsDir), "utf8");
}

export function buildPrompt(stage: Stage, inputs: StageInputs, ctx: RunnerContext): string {
  if (stage.runner.type !== "llm") throw new Error(`stage "${stage.key}" is not an llm stage`);
  const kind = getKind(stage.docKind);
  const target = stage.fanout ? z.object({ candidates: z.array(kind.schema).length(stage.fanout.n) }) : kind.schema;
  const parts = [
    loadPrompt(stage.runner.prompt, stage.runner.promptVersion ?? 1).trim(),
    `## Inputs\n${JSON.stringify(inputs.byStage, null, 1)}`,
  ];
  if (stage.fanout) parts.push(`## Candidates\nReturn exactly ${stage.fanout.n} distinct candidates in "candidates".`);
  if (ctx.note) parts.push(`## Revision note from the creator\n${ctx.note}`);
  if (ctx.errors?.length) parts.push(`## Your previous output failed validation. Fix every one of these:\n- ${ctx.errors.join("\n- ")}`);
  parts.push(`## Output\nReturn ONLY one JSON value matching this JSON Schema, with no prose:\n${JSON.stringify(z.toJSONSchema(target), null, 1)}`);
  return parts.join("\n\n");
}

export function llmRunner(opts: { backendFor?: (name: string) => Backend } = {}): Runner {
  const backendFor = opts.backendFor ?? getBackend;
  return {
    async produce(stage, inputs, ctx) {
      if (stage.runner.type !== "llm") throw new Error(`stage "${stage.key}" is not an llm stage`);
      const spec = stage.runner;
      const backend = backendFor(spec.backend ?? "claude");
      const text = await backend.complete({ prompt: buildPrompt(stage, inputs, ctx), tools: spec.tools ?? [], timeoutMs: spec.timeoutMs ?? 300_000 });
      return {
        raw: extractJson(text),
        producedBy: { runner: "llm", backend: backend.name, model: backend.model, prompt: `${spec.prompt}.v${spec.promptVersion ?? 1}` },
      };
    },
  };
}
```

`packages/preproduction/runners/human.ts`:
```ts
import type { Runner } from "../types";

/** A stage a person writes or picks in the dashboard: produce a placeholder and wait. */
export const humanRunner: Runner = {
  async produce() {
    return { raw: null, producedBy: { runner: "human" } };
  },
};
```

`packages/preproduction/runners/tool.ts`:
```ts
import type { Runner, RunnerContext, StageInputs } from "../types";

type ToolFn = (inputs: StageInputs, ctx: RunnerContext) => Promise<unknown>;
const tools = new Map<string, ToolFn>();

/** Hosts (eve, scripts) register deterministic producers by name; stages reference them as { type: "tool", name }. */
export function registerToolRunner(name: string, fn: ToolFn): void {
  tools.set(name, fn);
}

export const toolRunner: Runner = {
  async produce(stage, inputs, ctx) {
    if (stage.runner.type !== "tool") throw new Error(`stage "${stage.key}" is not a tool stage`);
    const fn = tools.get(stage.runner.name);
    if (!fn) throw new Error(`no tool runner registered as "${stage.runner.name}"`);
    return { raw: await fn(inputs, ctx), producedBy: { runner: "tool", model: stage.runner.name } };
  },
};
```

`packages/preproduction/runners/index.ts`:
```ts
import type { Runner } from "../types";
import { humanRunner } from "./human";
import { llmRunner } from "./llm";
import { toolRunner } from "./tool";

export { buildPrompt, llmRunner } from "./llm";
export { humanRunner } from "./human";
export { registerToolRunner, toolRunner } from "./tool";

export function defaultRunners(): Record<"llm" | "human" | "tool", Runner> {
  return { llm: llmRunner(), human: humanRunner, tool: toolRunner };
}
```

- [ ] **Step 5: Run to verify it passes**

Run: `cd packages/preproduction && bun test test/runners.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 6: Commit**

```bash
git add packages/preproduction/runners packages/preproduction/prompts packages/preproduction/test/runners.test.ts
git commit -m "preproduction: llm/human/tool runners + versioned stage prompts (#154)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01PxqbsNkaH9QULBHphWKxrs"
```

---

### Task 6: The engine

**Files:**
- Create: `packages/preproduction/engine.ts`, `packages/preproduction/index.ts`
- Test: `packages/preproduction/test/engine.test.ts`

**Interfaces:**
- Consumes: `Store` (and `MemoryStore` in tests), `validateDoc` (Task 1), `resolvePlan` (Task 2),
  `defaultRunners` (Task 5).
- Produces:
  - `type EngineDeps = { store: Store; runners?: Partial<Record<"llm" | "human" | "tool", Runner>> }`
  - `startRun(input: { recipe: string; seed: Record<string, unknown>; overrides?: PlanOverrides; title?: string }, deps: EngineDeps): Promise<Run>`
  - `advance(runId: string, deps: EngineDeps): Promise<Run>`
  - `regenerate(runId: string, stageKey: string, note: string | undefined, deps: EngineDeps): Promise<Run>`
  - `pick(runId: string, stageKey: string, index: number, deps: EngineDeps): Promise<void>`
  - `approve(runId: string, stageKey: string, deps: EngineDeps): Promise<void>`
  - `edit(runId: string, stageKey: string, doc: unknown, deps: EngineDeps): Promise<void>`
  - `stageView(runId: string, deps: EngineDeps): Promise<{ run: Run; stages: { stage: Stage; doc?: StoredDoc; gate: Gate; settled: boolean }[] }>`
  - The `index.ts` barrel re-exports `engine`, `kinds`, `recipes`, `runners`, `backends`, `json`,
    `store/memory` and `types`.

- [ ] **Step 1: Write the failing tests**

`packages/preproduction/test/engine.test.ts`:
```ts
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

/** Fake llm runner: returns canned output per stage key; counts calls. */
function fakeLlm(over: Record<string, unknown | (() => unknown)> = {}) {
  const calls: string[] = [];
  const canned: Record<string, unknown> = {
    angles: { candidates: [1, 2, 3, 4].map(angle) },
    research, brief,
    script: { candidates: [script(), script(), script()] },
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
  expect(r.status).toBe("done");
  expect(calls).toEqual(["angles", "research", "brief", "script", "shot_list", "step_map"]);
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
    ["idea", true], ["angles", false], ["research", false], ["brief", false], ["script", false], ["shot_list", false], ["step_map", false],
  ]);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd packages/preproduction && bun test test/engine.test.ts`
Expected: FAIL, `Cannot find module '../engine'`.

- [ ] **Step 3: Implement the engine**

`packages/preproduction/engine.ts`:
```ts
import { validateDoc } from "./kinds";
import { resolvePlan } from "./recipes";
import { defaultRunners } from "./runners";
import type { Gate, PlanOverrides, Run, Runner, Stage, StageInputs, Store, StoredDoc } from "./types";

export type EngineDeps = { store: Store; runners?: Partial<Record<"llm" | "human" | "tool", Runner>> };

const runnerFor = (stage: Stage, deps: EngineDeps): Runner => {
  const r = { ...defaultRunners(), ...deps.runners }[stage.runner.type];
  if (!r) throw new Error(`no runner for type "${stage.runner.type}"`);
  return r;
};

/** The value downstream stages read: the picked candidate for fan-out stages. */
const valueOf = (stage: Stage, d: StoredDoc): unknown =>
  stage.fanout ? (d.doc as unknown[])[d.selected ?? 0] : d.doc;

async function docs(run: Run, store: Store): Promise<Record<string, StoredDoc | undefined>> {
  const out: Record<string, StoredDoc | undefined> = {};
  for (const s of run.plan.stages) out[s.key] = await store.currentDoc(run.id, s.key);
  return out;
}

function effectiveGate(run: Run, i: number, ds: Record<string, StoredDoc | undefined>): Gate {
  const prev = i > 0 ? ds[run.plan.stages[i - 1].key] : undefined;
  return prev?.flags.length ? "approve" : run.plan.stages[i].gate;
}

function settled(stage: Stage, d: StoredDoc | undefined, gate: Gate): boolean {
  if (!d || d.stale || d.doc === null) return false;
  if (stage.fanout && d.selected === null) return false;
  if (gate === "approve" && !d.approved) return false;
  return true;
}

function inputsFor(run: Run, stage: Stage, ds: Record<string, StoredDoc | undefined>): StageInputs {
  const byStage: Record<string, unknown> = {};
  const byKind: Record<string, unknown> = {};
  const parentIds: string[] = [];
  for (const key of stage.inputs) {
    const s = run.plan.stages.find((x) => x.key === key)!;
    const d = ds[key];
    if (!d || d.doc === null) throw new Error(`stage "${stage.key}" needs "${key}", which has no document yet`);
    byStage[key] = valueOf(s, d);
    byKind[s.docKind] = byStage[key];
    parentIds.push(d.id);
  }
  return { byStage, byKind, parentIds };
}

async function markStaleAfter(run: Run, stageKey: string, store: Store) {
  const i = run.plan.stages.findIndex((s) => s.key === stageKey);
  for (const s of run.plan.stages.slice(i + 1)) {
    const d = await store.currentDoc(run.id, s.key);
    if (d && !d.stale) await store.updateDoc(d.id, { stale: true });
  }
}

class StageFailure extends Error {}

async function produceStage(run: Run, stage: Stage, note: string | undefined, deps: EngineDeps) {
  const ds = await docs(run, deps.store);
  const inputs = inputsFor(run, stage, ds);
  const runner = runnerFor(stage, deps);
  let errors: string[] = [];
  let lastRaw: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const out = await runner.produce(stage, inputs, { note, errors });
    const base = { runId: run.id, stage: stage.key, kind: stage.docKind, parentIds: inputs.parentIds, producedBy: out.producedBy, stale: false };
    if (out.raw === null) {
      await deps.store.insertDoc({ ...base, doc: null, selected: null, approved: false, flags: [] });
      await markStaleAfter(run, stage.key, deps.store);
      return;
    }
    lastRaw = out.raw;
    if (stage.fanout) {
      const cands = (out.raw as { candidates?: unknown[] })?.candidates;
      const results = Array.isArray(cands) ? cands.map((c) => validateDoc(stage.docKind, c, inputs.byKind)) : [];
      errors = !Array.isArray(cands)
        ? ['expected an object with a "candidates" array']
        : results.flatMap((r, i) => (r.ok ? [] : r.errors.map((e) => `candidate ${i}: ${e}`)));
      if (Array.isArray(cands) && cands.length !== stage.fanout.n) errors.push(`expected ${stage.fanout.n} candidates, got ${cands.length}`);
      if (!errors.length) {
        const docsOk = results.map((r) => (r as { doc: unknown }).doc);
        const flags = [...new Set(results.flatMap((r) => (r.ok ? r.flags : [])))];
        const selected = stage.fanout.pick === "first" ? 0 : null;
        await deps.store.insertDoc({ ...base, doc: docsOk, selected, approved: false, flags });
        await markStaleAfter(run, stage.key, deps.store);
        return;
      }
    } else {
      const r = validateDoc(stage.docKind, out.raw, inputs.byKind);
      if (r.ok) {
        await deps.store.insertDoc({ ...base, doc: r.doc, selected: null, approved: false, flags: r.flags });
        await markStaleAfter(run, stage.key, deps.store);
        return;
      }
      errors = r.errors;
    }
  }
  throw new StageFailure(`stage "${stage.key}" output failed validation twice: ${errors.join("; ")}\nraw: ${JSON.stringify(lastRaw).slice(0, 2000)}`);
}

/** Runs stages until a gate, a human stage or the end. Assumes the caller holds the lock. */
async function loop(runId: string, deps: EngineDeps): Promise<Run> {
  const { store } = deps;
  for (;;) {
    const run = (await store.getRun(runId))!;
    const ds = await docs(run, store);
    const i = run.plan.stages.findIndex((s, idx) => !settled(s, ds[s.key], effectiveGate(run, idx, ds)));
    if (i < 0) {
      await store.updateRun(runId, { stage: "done", status: "done", error: null });
      return (await store.getRun(runId))!;
    }
    const stage = run.plan.stages[i];
    const d = ds[stage.key];
    if (d && !d.stale) {
      // produced, waiting on a person (pick, approve, or a human-written stage)
      await store.updateRun(runId, { stage: stage.key, status: "awaiting_approval" });
      return (await store.getRun(runId))!;
    }
    await store.updateRun(runId, { stage: stage.key });
    await produceStage(run, stage, undefined, deps);
  }
}

async function locked(runId: string, deps: EngineDeps, body: () => Promise<Run>): Promise<Run> {
  if (!(await deps.store.tryLock(runId))) return (await deps.store.getRun(runId))!;
  try {
    return await body();
  } catch (e) {
    await deps.store.updateRun(runId, { status: "failed", error: (e as Error).message });
    return (await deps.store.getRun(runId))!;
  }
}

export async function startRun(
  input: { recipe: string; seed: Record<string, unknown>; overrides?: PlanOverrides; title?: string },
  deps: EngineDeps,
): Promise<Run> {
  const plan = resolvePlan(input.recipe, input.overrides);
  const seeded: { stage: Stage; doc: unknown }[] = [];
  for (const [key, raw] of Object.entries(input.seed)) {
    const stage = plan.stages.find((s) => s.key === key);
    if (!stage) throw new Error(`seed for unknown stage "${key}"`);
    const r = validateDoc(stage.docKind, raw, {});
    if (!r.ok) throw new Error(`seed "${key}" is invalid: ${r.errors.join("; ")}`);
    seeded.push({ stage, doc: r.doc });
  }
  const ideaText = (seeded.find((s) => s.stage.docKind === "idea")?.doc as { text?: string } | undefined)?.text;
  const title = input.title ?? (ideaText ? ideaText.slice(0, 80) : `${input.recipe} run`);
  const run = await deps.store.createRun({ title, recipe: input.recipe, plan });
  for (const { stage, doc } of seeded) {
    await deps.store.insertDoc({ runId: run.id, stage: stage.key, kind: stage.docKind, doc, selected: null, approved: true, stale: false, flags: [], parentIds: [], producedBy: { runner: "human" } });
  }
  return run;
}

export function advance(runId: string, deps: EngineDeps): Promise<Run> {
  return locked(runId, deps, () => loop(runId, deps));
}

export function regenerate(runId: string, stageKey: string, note: string | undefined, deps: EngineDeps): Promise<Run> {
  return locked(runId, deps, async () => {
    const run = (await deps.store.getRun(runId))!;
    const stage = run.plan.stages.find((s) => s.key === stageKey);
    if (!stage) throw new Error(`run has no stage "${stageKey}"`);
    await deps.store.updateRun(runId, { stage: stageKey });
    await produceStage(run, stage, note, deps);
    return loop(runId, deps);
  });
}

async function current(runId: string, stageKey: string, deps: EngineDeps) {
  const run = await deps.store.getRun(runId);
  if (!run) throw new Error(`no run ${runId}`);
  const stage = run.plan.stages.find((s) => s.key === stageKey);
  if (!stage) throw new Error(`run has no stage "${stageKey}"`);
  const d = await deps.store.currentDoc(runId, stageKey);
  return { run, stage, d };
}

/** Choosing a candidate is also approving it. */
export async function pick(runId: string, stageKey: string, index: number, deps: EngineDeps): Promise<void> {
  const { run, stage, d } = await current(runId, stageKey, deps);
  if (!stage.fanout || !d || d.doc === null) throw new Error(`stage "${stageKey}" has nothing to pick from`);
  if (index < 0 || index >= (d.doc as unknown[]).length) throw new Error(`no candidate ${index} in "${stageKey}"`);
  await deps.store.updateDoc(d.id, { selected: index, approved: true });
  await markStaleAfter(run, stageKey, deps.store);
}

export async function approve(runId: string, stageKey: string, deps: EngineDeps): Promise<void> {
  const { d } = await current(runId, stageKey, deps);
  if (!d || d.doc === null) throw new Error(`stage "${stageKey}" has no document to approve`);
  await deps.store.updateDoc(d.id, { approved: true });
}

/** A person's own version of a stage: validated, approved, and invalidates everything downstream. */
export async function edit(runId: string, stageKey: string, raw: unknown, deps: EngineDeps): Promise<void> {
  const { run, stage, d } = await current(runId, stageKey, deps);
  const ds = await docs(run, deps.store);
  const inputs = inputsFor(run, stage, ds);
  const r = validateDoc(stage.docKind, raw, inputs.byKind);
  if (!r.ok) throw new Error(`edit rejected: ${r.errors.join("; ")}`);
  await deps.store.insertDoc({
    runId, stage: stageKey, kind: stage.docKind,
    doc: stage.fanout ? [r.doc] : r.doc, selected: stage.fanout ? 0 : null,
    approved: true, stale: false, flags: r.flags, parentIds: inputs.parentIds ?? d?.parentIds ?? [],
    producedBy: { runner: "human" },
  });
  await markStaleAfter(run, stageKey, deps.store);
}

export async function stageView(runId: string, deps: EngineDeps) {
  const run = await deps.store.getRun(runId);
  if (!run) throw new Error(`no run ${runId}`);
  const ds = await docs(run, deps.store);
  return {
    run,
    stages: run.plan.stages.map((stage, i) => {
      const gate = effectiveGate(run, i, ds);
      return { stage, doc: ds[stage.key], gate, settled: settled(stage, ds[stage.key], gate) };
    }),
  };
}
```

`packages/preproduction/index.ts`:
```ts
export * from "./types";
export * from "./engine";
export { getKind, listKinds, registerKind, validateDoc } from "./kinds";
export { getRecipe, listRecipes, registerRecipe, resolvePlan } from "./recipes";
export { defaultRunners, registerToolRunner } from "./runners";
export { getBackend, registerBackend } from "./backends";
export { extractJson } from "./json";
export { MemoryStore } from "./store/memory";
```

- [ ] **Step 4: Run to verify it passes**

Run: `cd packages/preproduction && bun test`
Expected: PASS, all tests in kinds, recipes, memory-store, json, backends, runners and engine
(engine: 10).

- [ ] **Step 5: Commit**

```bash
git add packages/preproduction/engine.ts packages/preproduction/index.ts packages/preproduction/test/engine.test.ts
git commit -m "preproduction: engine — startRun/advance/regenerate/pick/approve/edit, gates, stale, lock (#154)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01PxqbsNkaH9QULBHphWKxrs"
```

---

### Task 7: `content.runs` table, migrations and DbStore

**Files:**
- Modify: `packages/db/domains/content/schema.ts` (append the `runs` table)
- Create: `packages/db/migrations/0009_<generated>.sql` (generated),
  `packages/db/migrations/0010_enable-rls-runs.sql` (custom), `packages/preproduction/store/db.ts`
- Modify: `packages/preproduction/index.ts` (export `DbStore`)
- Test: `packages/preproduction/test/db-store.test.ts`

**Interfaces:**
- Consumes: `db`, `contentAssets`, `organizations` and `writeStatus` from `@reelwright/db`; the `Store`
  types.
- Produces:
  - `runs` (a Drizzle table) exported from `@reelwright/db`
  - `class DbStore implements Store`, with the same semantics as `MemoryStore`

- [ ] **Step 1: Add the table**

Append to `packages/db/domains/content/schema.ts`. First extend the import line to
`import { pgSchema, uuid, text, jsonb, timestamp, boolean } from "drizzle-orm/pg-core";` (it already
has these), then add:

```ts
// Pre-production runs (#154): one idea's journey through a recipe's stages. A workflow entity,
// constantly listed and filtered by stage/status, so it gets typed columns. Its stage documents live
// in content_assets (asset_type = document kind, payload.runId/stage/version/…).
export const runs = contentSchema.table("runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").references(() => organizations.id).notNull(),
  title: text("title").notNull(),
  recipe: text("recipe").notNull(),
  plan: jsonb("plan").notNull(), // recipe snapshot + per-run overrides
  stage: text("stage").notNull(),
  status: text("status").notNull().default("pending"),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
```

- [ ] **Step 2: Generate and write the migrations, then apply them**

Run:
```bash
cd packages/db && set -a && . ~/mytodo/apps/agent/.env && set +a
pnpm exec drizzle-kit generate
pnpm exec drizzle-kit generate --custom --name enable-rls-runs
```
Expected: `migrations/0009_*.sql` creating `"content"."runs"`, and an empty
`migrations/0010_enable-rls-runs.sql`.

Write `packages/db/migrations/0010_enable-rls-runs.sql`:
```sql
ALTER TABLE "content"."runs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY "org members can access" ON "content"."runs"
  USING (org_id IN (SELECT org_id FROM public.memberships WHERE user_id = auth.uid()));
```

Run: `pnpm exec drizzle-kit migrate`
Expected: `migrations applied successfully`. (This applies to the running stack through
`DATABASE_URL`. It does **not** run `docker compose`.)

- [ ] **Step 3: Write the failing DB store test**

`packages/preproduction/test/db-store.test.ts`:
```ts
import { afterAll, expect, test } from "bun:test";

process.env.MYTODO_ASSET_STATUS = "test";
const hasDb = Boolean(process.env.DATABASE_URL);
const runIds: string[] = [];

afterAll(async () => {
  if (!hasDb) return;
  const { db, runs, contentAssets } = await import("@reelwright/db");
  const { inArray, sql } = await import("drizzle-orm");
  if (runIds.length) {
    await db.delete(contentAssets).where(inArray(sql`${contentAssets.payload}->>'runId'`, runIds));
    await db.delete(runs).where(inArray(runs.id, runIds));
  }
  await (db as any).$client.end();
});

test.skipIf(!hasDb)("DbStore: versions, supersedes, patches and locks like MemoryStore", async () => {
  const { DbStore } = await import("../store/db");
  const s = new DbStore();
  const run = await s.createRun({ title: "db-store test", recipe: "instagram_set", plan: { recipe: "instagram_set", stages: [] } });
  runIds.push(run.id);
  const base = { runId: run.id, stage: "idea", kind: "idea", doc: { text: "x" }, selected: null, approved: true, stale: false, flags: [], parentIds: [], producedBy: { runner: "human" as const } };
  const v1 = await s.insertDoc(base);
  const v2 = await s.insertDoc({ ...base, doc: { text: "y" } });
  expect([v1.version, v2.version]).toEqual([1, 2]);
  expect((await s.currentDoc(run.id, "idea"))!.id).toBe(v2.id);
  await s.updateDoc(v2.id, { stale: true, selected: 1 });
  expect(await s.currentDoc(run.id, "idea")).toMatchObject({ stale: true, selected: 1, doc: { text: "y" } });
  expect(await s.tryLock(run.id)).toBe(true);
  expect(await s.tryLock(run.id)).toBe(false);
  await s.updateRun(run.id, { status: "done", stage: "done" });
  expect((await s.getRun(run.id))!.status).toBe("done");
  expect((await s.listRuns()).some((r) => r.id === run.id)).toBe(true);
});

test.skipIf(!hasDb)("DbStore runs a full engine pass with a fake runner", async () => {
  const { DbStore } = await import("../store/db");
  const { startRun, advance } = await import("../engine");
  const store = new DbStore();
  const runner = { async produce() { return { raw: { candidates: [1, 2, 3, 4].map((i) => ({ title: `A${i}`, audience: "aud", promise: "pro", hook: "hook", whyNow: "now", formatFit: "reel" })) }, producedBy: { runner: "llm" as const } }; } };
  const run = await startRun({ recipe: "instagram_set", seed: { idea: { text: "db engine test idea" } } }, { store, runners: { llm: runner } });
  runIds.push(run.id);
  const r = await advance(run.id, { store, runners: { llm: runner } });
  expect(r).toMatchObject({ stage: "angles", status: "awaiting_approval" });
});
```

- [ ] **Step 4: Run to verify it fails**

Run: `cd packages/preproduction && set -a && . ~/mytodo/apps/agent/.env && set +a && bun test test/db-store.test.ts`
Expected: FAIL, `Cannot find module '../store/db'`.

- [ ] **Step 5: Implement the DbStore**

`packages/preproduction/store/db.ts`:
```ts
import { db, contentAssets, runs, writeStatus } from "@reelwright/db";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import type { NewDoc, Plan, Run, Store, StoredDoc } from "../types";

const ORG = "00000000-0000-0000-0000-000000000001";

type Payload = Omit<StoredDoc, "id" | "kind" | "createdAt"> & { status: string };

const toRun = (r: typeof runs.$inferSelect): Run => ({
  id: r.id, title: r.title, recipe: r.recipe, plan: r.plan as Plan, stage: r.stage,
  status: r.status as Run["status"], error: r.error, createdAt: r.createdAt, updatedAt: r.updatedAt,
});

const toDoc = (r: typeof contentAssets.$inferSelect): StoredDoc => {
  const p = r.payload as Payload;
  return {
    id: r.id, runId: p.runId, stage: p.stage, kind: r.assetType, version: p.version, doc: p.doc,
    selected: p.selected ?? null, approved: Boolean(p.approved), stale: Boolean(p.stale), flags: p.flags ?? [],
    parentIds: p.parentIds ?? [], producedBy: p.producedBy, createdAt: r.createdAt,
  };
};

const notSuperseded = sql`coalesce(${contentAssets.payload}->>'status', 'ok') <> 'superseded'`;
const ofStage = (runId: string, stage: string) =>
  and(sql`${contentAssets.payload}->>'runId' = ${runId}`, sql`${contentAssets.payload}->>'stage' = ${stage}`);

export class DbStore implements Store {
  async createRun(r: { title: string; recipe: string; plan: Plan }): Promise<Run> {
    const [row] = await db.insert(runs).values({ orgId: ORG, title: r.title, recipe: r.recipe, plan: r.plan, stage: r.plan.stages[0]?.key ?? "done", status: "pending" }).returning();
    return toRun(row);
  }

  async getRun(id: string) {
    const [row] = await db.select().from(runs).where(eq(runs.id, id));
    return row && toRun(row);
  }

  async listRuns() {
    return (await db.select().from(runs).where(eq(runs.orgId, ORG)).orderBy(desc(runs.updatedAt))).map(toRun);
  }

  async updateRun(id: string, patch: Partial<Pick<Run, "title" | "stage" | "status" | "error">>) {
    await db.update(runs).set({ ...patch, updatedAt: new Date() }).where(eq(runs.id, id));
  }

  async tryLock(id: string) {
    const rows = await db.update(runs).set({ status: "running", updatedAt: new Date() })
      .where(and(eq(runs.id, id), ne(runs.status, "running"))).returning({ id: runs.id });
    return rows.length === 1;
  }

  async currentDoc(runId: string, stage: string) {
    const [row] = await db.select().from(contentAssets)
      .where(and(ofStage(runId, stage), notSuperseded))
      .orderBy(desc(sql`(${contentAssets.payload}->>'version')::int`)).limit(1);
    return row && toDoc(row);
  }

  async insertDoc(d: NewDoc): Promise<StoredDoc> {
    return db.transaction(async (tx) => {
      const [prev] = await tx.select().from(contentAssets)
        .where(ofStage(d.runId, d.stage))
        .orderBy(desc(sql`(${contentAssets.payload}->>'version')::int`)).limit(1);
      await tx.update(contentAssets)
        .set({ payload: sql`${contentAssets.payload} || '{"status":"superseded"}'::jsonb` })
        .where(and(ofStage(d.runId, d.stage), notSuperseded));
      const version = prev ? (prev.payload as Payload).version + 1 : 1;
      const { kind, ...rest } = d;
      const [row] = await tx.insert(contentAssets).values({
        orgId: ORG, assetType: kind, payload: { ...rest, version, status: writeStatus() },
      }).returning();
      return toDoc(row);
    });
  }

  async updateDoc(id: string, patch: Partial<Pick<StoredDoc, "selected" | "approved" | "stale">>) {
    await db.update(contentAssets)
      .set({ payload: sql`${contentAssets.payload} || ${JSON.stringify(patch)}::jsonb` })
      .where(eq(contentAssets.id, id));
  }
}
```

Add to `packages/preproduction/index.ts`:
```ts
export { DbStore } from "./store/db";
```

- [ ] **Step 6: Run to verify it passes**

Run: `cd packages/preproduction && set -a && . ~/mytodo/apps/agent/.env && set +a && bun test`
Expected: PASS for every suite, with both DB tests running (not skipped).

- [ ] **Step 7: Commit**

```bash
git add packages/db/domains/content/schema.ts packages/db/migrations packages/preproduction/store/db.ts packages/preproduction/index.ts packages/preproduction/test/db-store.test.ts
git commit -m "preproduction: content.runs table (+RLS) and Drizzle DbStore (#154)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01PxqbsNkaH9QULBHphWKxrs"
```

---

### Task 8: CLI and the `just preprod` recipe

**Files:**
- Create: `packages/preproduction/cli.ts`
- Modify: `justfile` (append a recipe)
- Test: `packages/preproduction/test/cli.test.ts`

**Interfaces:**
- Consumes: `DbStore`, `advance`, `regenerate`, `stageView`, `startRun`.
- Produces: `parseCli(argv: string[]): { cmd: "advance" | "regenerate" | "status" | "start"; runId?: string; stage?: string; note?: string; idea?: string; force?: boolean }`.
  It's run as `bun run packages/preproduction/cli.ts <cmd> …`. The dashboard spawns
  `advance <runId>` and `regenerate <runId> <stage> [note]`.

- [ ] **Step 1: Write the failing test**

`packages/preproduction/test/cli.test.ts`:
```ts
import { expect, test } from "bun:test";
import { parseCli } from "../cli";

test("parses each command", () => {
  expect(parseCli(["advance", "r1"])).toEqual({ cmd: "advance", runId: "r1", force: false });
  expect(parseCli(["advance", "r1", "--force"])).toEqual({ cmd: "advance", runId: "r1", force: true });
  expect(parseCli(["regenerate", "r1", "angles", "more", "contrarian"])).toEqual({ cmd: "regenerate", runId: "r1", stage: "angles", note: "more contrarian" });
  expect(parseCli(["status", "r1"])).toEqual({ cmd: "status", runId: "r1" });
  expect(parseCli(["start", "Why", "side", "projects", "die"])).toEqual({ cmd: "start", idea: "Why side projects die" });
});

test("rejects unknown commands and missing ids", () => {
  expect(() => parseCli(["nope"])).toThrow("usage:");
  expect(() => parseCli(["advance"])).toThrow("usage:");
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd packages/preproduction && bun test test/cli.test.ts`
Expected: FAIL, `Cannot find module '../cli'`.

- [ ] **Step 3: Implement the CLI**

`packages/preproduction/cli.ts`:
```ts
const USAGE = "usage: cli.ts start <idea…> | advance <runId> [--force] | regenerate <runId> <stage> [note…] | status <runId>";

export function parseCli(argv: string[]) {
  const [cmd, ...rest] = argv;
  if (cmd === "start" && rest.length) return { cmd, idea: rest.join(" ") } as const;
  if (cmd === "advance" && rest[0]) return { cmd, runId: rest[0], force: rest.includes("--force") } as const;
  if (cmd === "regenerate" && rest[0] && rest[1]) {
    const note = rest.slice(2).join(" ");
    return { cmd, runId: rest[0], stage: rest[1], ...(note ? { note } : {}) } as const;
  }
  if (cmd === "status" && rest[0]) return { cmd, runId: rest[0] } as const;
  throw new Error(USAGE);
}

if (import.meta.main) {
  const { DbStore, advance, regenerate, stageView, startRun } = await import("./index");
  const store = new DbStore();
  const deps = { store };
  const args = parseCli(process.argv.slice(2));
  try {
    if (args.cmd === "start") {
      const run = await startRun({ recipe: "instagram_set", seed: { idea: { text: args.idea } } }, deps);
      console.log(run.id);
    } else if (args.cmd === "advance") {
      // --force recovers a run left "running" by a crashed process
      if (args.force) await store.updateRun(args.runId, { status: "pending" });
      const r = await advance(args.runId, deps);
      console.log(`${r.stage} ${r.status}${r.error ? `: ${r.error}` : ""}`);
    } else if (args.cmd === "regenerate") {
      const r = await regenerate(args.runId, args.stage, args.note, deps);
      console.log(`${r.stage} ${r.status}${r.error ? `: ${r.error}` : ""}`);
    } else {
      const v = await stageView(args.runId, deps);
      console.log(`${v.run.title} — ${v.run.stage} ${v.run.status}`);
      for (const s of v.stages) console.log(`  ${s.settled ? "✓" : "·"} ${s.stage.key} (${s.gate})${s.doc?.stale ? " stale" : ""}`);
    }
  } finally {
    const { db } = await import("@reelwright/db");
    await (db as any).$client.end();
  }
}
```

Append to `justfile`:
```
# Pre-production runs (#154): `just preprod start "<idea>"`, `just preprod advance <runId>`,
# `just preprod regenerate <runId> <stage> "<note>"`, `just preprod status <runId>`.
preprod *args:
    set -a && . apps/agent/.env && set +a && bun run packages/preproduction/cli.ts {{args}}
```

- [ ] **Step 4: Run to verify it passes**

Run: `cd packages/preproduction && bun test test/cli.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 5: Commit**

```bash
git add packages/preproduction/cli.ts packages/preproduction/test/cli.test.ts justfile
git commit -m "preproduction: CLI (start/advance/regenerate/status) + just preprod (#154)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01PxqbsNkaH9QULBHphWKxrs"
```

---

### Task 9: eve tools

**Files:**
- Create: `apps/agent/agent/tools/start_preproduction.ts`, `apps/agent/agent/tools/advance_run.ts`,
  `apps/agent/agent/tools/regenerate_stage.ts`, `apps/agent/agent/tools/run_status.ts`,
  `apps/agent/adapters/preproduction-spawn.ts`
- Modify: `apps/agent/package.json` (add `"@reelwright/preproduction": "workspace:^"`),
  `apps/agent/agent/instructions.md` (one paragraph on when to use them)
- Test: `apps/agent/test/preproduction_tools.test.ts`

**Interfaces:**
- Consumes: `startRun`, `stageView`, `DbStore` from `@reelwright/preproduction`.
- Produces: `spawnCli(args: string[]): void` in `apps/agent/adapters/preproduction-spawn.ts`, which
  starts the CLI detached, so a tool returns at once while the LLM stages run in the background.

- [ ] **Step 1: Add the dependency**

In `apps/agent/package.json` `dependencies`, add `"@reelwright/preproduction": "workspace:^",`.
Run: `cd ~/mytodo/.worktrees/feat/154-preproduction-spec && pnpm install`
Expected: completes.

- [ ] **Step 2: Write the failing test**

`apps/agent/test/preproduction_tools.test.ts`:
```ts
import { expect, test } from "bun:test";
import { cliPath } from "../adapters/preproduction-spawn";

test("the four tools load with descriptions and input schemas", async () => {
  for (const name of ["start_preproduction", "advance_run", "regenerate_stage", "run_status"]) {
    const { default: tool } = await import(`../agent/tools/${name}`);
    expect(typeof (tool as any).description).toBe("string");
    expect((tool as any).inputSchema).toBeDefined();
  }
});

test("the spawn helper points at the package CLI", () => {
  expect(cliPath()).toMatch(/packages\/preproduction\/cli\.ts$/);
});
```

- [ ] **Step 3: Run to verify it fails**

Run: `cd apps/agent && set -a && . ./.env && set +a && bun test test/preproduction_tools.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 4: Implement**

`apps/agent/adapters/preproduction-spawn.ts`:
```ts
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

export function cliPath(): string {
  return fileURLToPath(new URL("../../../packages/preproduction/cli.ts", import.meta.url));
}

/** Run a pre-production CLI command detached: LLM stages take minutes; the caller must not wait. */
export function spawnCli(args: string[]): void {
  spawn("bun", ["run", cliPath(), ...args], { detached: true, stdio: "ignore", env: process.env }).unref();
}
```

`apps/agent/agent/tools/start_preproduction.ts`:
```ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { DbStore, startRun } from "@reelwright/preproduction";
import { spawnCli } from "../../adapters/preproduction-spawn";

export default defineTool({
  description:
    "Start pre-production for a content idea: develops angles, researches, writes a brief, a bilingual script, a shot list and a step map. Runs in the background and stops at approval gates. Use when the user wants to turn an idea into Instagram content.",
  inputSchema: z.object({ idea: z.string().min(3), notes: z.string().optional() }),
  label: { start: ({ idea }) => `Start pre-production: ${idea.slice(0, 40)}` },
  async execute({ idea, notes }) {
    const run = await startRun({ recipe: "instagram_set", seed: { idea: { text: idea, ...(notes ? { notes } : {}) } } }, { store: new DbStore() });
    spawnCli(["advance", run.id]);
    return { runId: run.id, title: run.title, next: "Angles are being developed; review them in the dashboard under Content › Runs." };
  },
});
```

`apps/agent/agent/tools/advance_run.ts`:
```ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { spawnCli } from "../../adapters/preproduction-spawn";

export default defineTool({
  description: "Continue a pre-production run after the user picked or approved something. Runs in the background.",
  inputSchema: z.object({ runId: z.string().uuid() }),
  label: { start: ({ runId }) => `Advance run ${runId.slice(0, 8)}` },
  async execute({ runId }) {
    spawnCli(["advance", runId]);
    return { runId, started: true };
  },
});
```

`apps/agent/agent/tools/regenerate_stage.ts`:
```ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { spawnCli } from "../../adapters/preproduction-spawn";

export default defineTool({
  description: "Redo one stage of a pre-production run (e.g. angles, research, script) with an optional note on what to change. Later stages are marked stale and redone.",
  inputSchema: z.object({ runId: z.string().uuid(), stage: z.string().min(1), note: z.string().optional() }),
  label: { start: ({ stage }) => `Regenerate ${stage}` },
  async execute({ runId, stage, note }) {
    spawnCli(["regenerate", runId, stage, ...(note ? [note] : [])]);
    return { runId, stage, started: true };
  },
});
```

`apps/agent/agent/tools/run_status.ts`:
```ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { DbStore, stageView } from "@reelwright/preproduction";

export default defineTool({
  description: "Show where a pre-production run is: its current stage, status, and which stages are done, stale or waiting.",
  inputSchema: z.object({ runId: z.string().uuid() }),
  label: { start: ({ runId }) => `Run status ${runId.slice(0, 8)}` },
  async execute({ runId }) {
    const v = await stageView(runId, { store: new DbStore() });
    return {
      title: v.run.title, stage: v.run.stage, status: v.run.status, error: v.run.error,
      stages: v.stages.map((s) => ({ key: s.stage.key, settled: s.settled, gate: s.gate, stale: s.doc?.stale ?? false, version: s.doc?.version ?? 0 })),
    };
  },
});
```

Append to `apps/agent/agent/instructions.md`:
```markdown
## Content pre-production

When the user shares a content idea they want turned into posts, call `start_preproduction`. When
they say they picked or approved something in the dashboard, call `advance_run`. To redo a stage with
feedback, call `regenerate_stage`. To report progress, call `run_status`. These run in the
background; tell the user to review in the dashboard under Content › Runs.
```

- [ ] **Step 5: Run to verify it passes**

Run: `cd apps/agent && set -a && . ./.env && set +a && bun test test/preproduction_tools.test.ts`
Expected: PASS, 2 tests. (The tools import `@reelwright/preproduction`, whose barrel loads the DB client, so
`DATABASE_URL` must be set.)

- [ ] **Step 6: Commit**

```bash
git add apps/agent pnpm-lock.yaml
git commit -m "agent: generic pre-production eve tools over the engine (#154)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01PxqbsNkaH9QULBHphWKxrs"
```

---

### Task 10: Dashboard — runs list, new run and run page

**Files:**
- Create: `apps/web/src/app/[domain]/[[...rest]]/preproduction-actions.ts`,
  `apps/web/src/app/[domain]/[[...rest]]/preproduction-forms.ts`,
  `apps/web/src/app/[domain]/[[...rest]]/runs-view.tsx`,
  `apps/web/src/app/[domain]/[[...rest]]/new-run-form.tsx`,
  `apps/web/src/app/[domain]/[[...rest]]/run-view.tsx`,
  `apps/web/src/app/[domain]/[[...rest]]/doc-view.tsx`,
  `apps/web/src/app/[domain]/[[...rest]]/auto-refresh.tsx`
- Modify: `apps/web/src/app/[domain]/[[...rest]]/page.tsx` (route `content/runs…`),
  `apps/web/package.json` (add `"@reelwright/preproduction": "workspace:^"`)
- Test: `apps/web/src/app/[domain]/[[...rest]]/preproduction-actions.test.ts`

**Interfaces:**
- Consumes: `DbStore`, `startRun`, `stageView`, `pick`, `approve`, `edit`, `listRecipes` from
  `@reelwright/preproduction`.
- Produces these server actions:
  - `createRun(formData)`, which redirects to `/content/runs/<id>`
  - `pickCandidate(runId, stage, index)`
  - `approveStage(runId, stage)`
  - `regenerateStage(runId, stage, note)`
  - `saveEdit(runId, stage, json)`, which returns `{ error?: string }`
  - `kickAdvance(runId)`

  Plus a pure helper, `parseNewRunForm(formData): { idea: string; notes?: string; gates: Record<string, Gate> }`.

- [ ] **Step 1: Add the dependency**

In `apps/web/package.json` `dependencies`, add `"@reelwright/preproduction": "workspace:^",`.
Run: `cd ~/mytodo/.worktrees/feat/154-preproduction-spec && pnpm install`
Expected: completes.

- [ ] **Step 2: Write the failing test for the pure form parser**

`apps/web/src/app/[domain]/[[...rest]]/preproduction-actions.test.ts`:
```ts
import { expect, test } from "bun:test";
import { parseNewRunForm } from "./preproduction-forms";

test("parses idea, notes and gate overrides", () => {
  const fd = new FormData();
  fd.set("idea", "  Why side projects die  ");
  fd.set("notes", "");
  fd.set("gate:research", "approve");
  fd.set("gate:script", "auto");
  expect(parseNewRunForm(fd)).toEqual({ idea: "Why side projects die", gates: { research: "approve", script: "auto" } });
});

test("ignores invalid gate values and rejects a too-short idea", () => {
  const fd = new FormData();
  fd.set("idea", "ok");
  fd.set("gate:research", "sometimes");
  expect(() => parseNewRunForm(fd)).toThrow("Describe the idea");
});
```

- [ ] **Step 3: Run to verify it fails**

Run: `cd apps/web && bun test "src/app/[domain]/[[...rest]]/preproduction-actions.test.ts"`
Expected: FAIL, `Cannot find module './preproduction-forms'`.

- [ ] **Step 4: Implement the form parser and the server actions**

`apps/web/src/app/[domain]/[[...rest]]/preproduction-forms.ts`:
```ts
import type { Gate } from "@reelwright/preproduction";

const GATES: Gate[] = ["auto", "notify", "approve"];

export function parseNewRunForm(fd: FormData): { idea: string; notes?: string; gates: Record<string, Gate> } {
  const idea = String(fd.get("idea") ?? "").trim();
  if (idea.length < 3) throw new Error("Describe the idea in at least a few words");
  const notes = String(fd.get("notes") ?? "").trim();
  const gates: Record<string, Gate> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("gate:") && GATES.includes(v as Gate)) gates[k.slice(5)] = v as Gate;
  }
  return { idea, ...(notes ? { notes } : {}), gates };
}
```

`apps/web/src/app/[domain]/[[...rest]]/preproduction-actions.ts`:
```ts
"use server";

import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { DbStore, approve, edit, pick, startRun } from "@reelwright/preproduction";
import { parseNewRunForm } from "./preproduction-forms";

const store = new DbStore();
const deps = { store };

// next dev runs with cwd = apps/web; the CLI lives in the workspace package.
const CLI = resolve(process.cwd(), "../../packages/preproduction/cli.ts");

function spawnCli(args: string[]) {
  spawn("bun", ["run", CLI, ...args], { detached: true, stdio: "ignore", env: process.env }).unref();
}

export async function createRun(fd: FormData) {
  const { idea, notes, gates } = parseNewRunForm(fd);
  const run = await startRun({ recipe: "instagram_set", seed: { idea: { text: idea, ...(notes ? { notes } : {}) } }, overrides: { gate: gates } }, deps);
  spawnCli(["advance", run.id]);
  redirect(`/content/runs/${run.id}`);
}

export async function kickAdvance(runId: string) {
  spawnCli(["advance", runId]);
  revalidatePath(`/content/runs/${runId}`);
}

export async function pickCandidate(runId: string, stage: string, index: number) {
  await pick(runId, stage, index, deps);
  await kickAdvance(runId);
}

export async function approveStage(runId: string, stage: string) {
  await approve(runId, stage, deps);
  await kickAdvance(runId);
}

export async function regenerateStage(runId: string, stage: string, note: string) {
  spawnCli(["regenerate", runId, stage, ...(note.trim() ? [note.trim()] : [])]);
  revalidatePath(`/content/runs/${runId}`);
}

export async function saveEdit(runId: string, stage: string, json: string): Promise<{ error?: string }> {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { error: "That isn't valid JSON. Check brackets and quotes." };
  }
  try {
    await edit(runId, stage, raw, deps);
  } catch (e) {
    return { error: (e as Error).message };
  }
  await kickAdvance(runId);
  return {};
}
```

- [ ] **Step 5: Run to verify the parser test passes**

Run: `cd apps/web && bun test "src/app/[domain]/[[...rest]]/preproduction-actions.test.ts"`
Expected: PASS, 2 tests.

- [ ] **Step 6: Write the views**

`apps/web/src/app/[domain]/[[...rest]]/auto-refresh.tsx`:
```tsx
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Re-render the server page every few seconds while a run is working in the background. */
export function AutoRefresh({ active, everyMs = 4000 }: { active: boolean; everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), everyMs);
    return () => clearInterval(t);
  }, [active, everyMs, router]);
  return null;
}
```

`apps/web/src/app/[domain]/[[...rest]]/doc-view.tsx`:
```tsx
// Generic renderer: any document kind renders without kind-specific code, so new kinds need no UI work.
export function DocView({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="text-muted-foreground">—</span>;
  if (typeof value !== "object") {
    const s = String(value);
    return /^https?:\/\//.test(s)
      ? <a href={s} target="_blank" rel="noreferrer" className="break-all underline">{s}</a>
      : <span dir="auto" className="whitespace-pre-wrap">{s}</span>;
  }
  if (Array.isArray(value)) {
    return (
      <ol className="list-decimal space-y-1 ps-5">
        {value.map((v, i) => <li key={i}><DocView value={v} /></li>)}
      </ol>
    );
  }
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1">
      {Object.entries(value as Record<string, unknown>).map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="min-w-0"><DocView value={v} /></dd>
        </div>
      ))}
    </dl>
  );
}
```

`apps/web/src/app/[domain]/[[...rest]]/runs-view.tsx`:
```tsx
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { Run } from "@reelwright/preproduction";

const tone: Record<Run["status"], "default" | "secondary" | "destructive" | "outline"> = {
  pending: "outline", running: "secondary", awaiting_approval: "default", failed: "destructive", done: "outline",
};

export function RunsView({ runs }: { runs: Run[] }) {
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Runs</h1>
        <Link href="/content/runs/new"><Button size="sm">New run</Button></Link>
      </div>
      {runs.length === 0 ? (
        <p className="text-muted-foreground">No runs yet. Start one from an idea.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {runs.map((r) => (
            <li key={r.id}>
              <Link href={`/content/runs/${r.id}`} className="flex items-center gap-3 px-3 py-2 hover:bg-muted">
                <span className="min-w-0 flex-1 truncate" dir="auto">{r.title}</span>
                <span className="text-sm text-muted-foreground">{r.stage}</span>
                <Badge variant={tone[r.status]}>{r.status.replace("_", " ")}</Badge>
                <span className="text-xs text-muted-foreground tabular-nums">{r.updatedAt.toLocaleString()}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

`apps/web/src/app/[domain]/[[...rest]]/new-run-form.tsx`:
```tsx
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { Recipe } from "@reelwright/preproduction";
import { createRun } from "./preproduction-actions";

export function NewRunForm({ recipe }: { recipe: Recipe }) {
  return (
    <form action={createRun} className="max-w-2xl space-y-5">
      <h1 className="text-xl font-semibold">New run — {recipe.label}</h1>
      <div className="space-y-2">
        <Label htmlFor="idea">Idea</Label>
        <textarea id="idea" name="idea" required minLength={3} rows={3} dir="auto"
          className="w-full rounded-md border bg-background p-2" placeholder="Why most AI side projects die in week 2" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="notes">Notes (optional)</Label>
        <textarea id="notes" name="notes" rows={2} dir="auto" className="w-full rounded-md border bg-background p-2" />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Gates per stage</legend>
        {recipe.stages.filter((s) => s.runner.type !== "human").map((s) => (
          <div key={s.key} className="flex items-center gap-3">
            <label htmlFor={`gate-${s.key}`} className="w-28 text-sm">{s.key}</label>
            <select id={`gate-${s.key}`} name={`gate:${s.key}`} defaultValue={s.gate} className="rounded-md border bg-background px-2 py-1 text-sm">
              <option value="auto">auto</option>
              <option value="notify">notify</option>
              <option value="approve">approve</option>
            </select>
          </div>
        ))}
      </fieldset>
      <Button type="submit">Start</Button>
    </form>
  );
}
```

`apps/web/src/app/[domain]/[[...rest]]/run-view.tsx`:
```tsx
"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DocView } from "./doc-view";
import { approveStage, kickAdvance, pickCandidate, regenerateStage, saveEdit } from "./preproduction-actions";

type StageRow = {
  key: string; docKind: string; gate: string; settled: boolean; fanout: boolean;
  doc?: { version: number; doc: unknown; selected: number | null; approved: boolean; stale: boolean; flags: string[]; producedBy: { runner: string; backend?: string; prompt?: string } };
};

export function RunView({ run, stages }: { run: { id: string; title: string; stage: string; status: string; error: string | null }; stages: StageRow[] }) {
  const [pending, start] = useTransition();
  return (
    <div className="space-y-4">
      <Link href="/content/runs" className="text-sm text-muted-foreground hover:underline">&larr; Runs</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 flex-1 text-xl font-semibold" dir="auto">{run.title}</h1>
        <Badge>{run.status.replace("_", " ")}</Badge>
        {run.status === "failed" && <Button size="sm" disabled={pending} onClick={() => start(() => kickAdvance(run.id))}>Retry</Button>}
      </div>
      {run.error && <pre className="overflow-x-auto whitespace-pre-wrap rounded-md border border-destructive p-3 text-sm">{run.error}</pre>}
      <ol className="space-y-3">
        {stages.map((s) => <StageCard key={s.key} runId={run.id} s={s} current={run.stage === s.key} />)}
      </ol>
    </div>
  );
}

function StageCard({ runId, s, current }: { runId: string; s: StageRow; current: boolean }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const d = s.doc;
  const waiting = current && d && !d.stale && !s.settled;
  return (
    <li className={`rounded-md border p-3 ${current ? "border-primary" : ""}`}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="font-medium">{s.key}</span>
        <Badge variant="outline">{s.gate}</Badge>
        {d && <span className="text-xs text-muted-foreground">v{d.version} · {d.producedBy.runner}{d.producedBy.backend ? `/${d.producedBy.backend}` : ""}{d.producedBy.prompt ? ` · ${d.producedBy.prompt}` : ""}</span>}
        {d?.stale && <Badge variant="destructive">stale</Badge>}
        {d?.flags.map((f) => <Badge key={f} variant="secondary">{f}</Badge>)}
        {s.settled && <span className="text-sm text-muted-foreground">✓</span>}
      </div>

      {!d && <p className="text-sm text-muted-foreground">Not produced yet.</p>}
      {d?.doc === null && <p className="text-sm">Waiting for you to write this stage — use Edit.</p>}

      {d && d.doc !== null && s.fanout && (
        <div className="grid gap-3 md:grid-cols-2">
          {(d.doc as unknown[]).map((c, i) => (
            <div key={i} className={`rounded-md border p-3 text-sm ${d.selected === i ? "border-primary" : ""}`}>
              <DocView value={c} />
              {waiting && d.selected === null && (
                <Button size="sm" className="mt-2" disabled={pending} onClick={() => start(() => pickCandidate(runId, s.key, i))}>Pick this</Button>
              )}
              {d.selected === i && <p className="mt-2 text-xs text-muted-foreground">Picked</p>}
            </div>
          ))}
        </div>
      )}
      {d && d.doc !== null && !s.fanout && <div className="text-sm"><DocView value={d.doc} /></div>}

      {d && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {waiting && !s.fanout && d.doc !== null && (
            <Button size="sm" disabled={pending} onClick={() => start(() => approveStage(runId, s.key))}>Approve</Button>
          )}
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should change?" dir="auto"
            className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-sm" aria-label={`Regenerate note for ${s.key}`} />
          <Button size="sm" variant="outline" disabled={pending} onClick={() => start(() => regenerateStage(runId, s.key, note))}>Regenerate</Button>
          <Button size="sm" variant="outline" onClick={() => {
            const v = s.fanout && d.doc ? (d.doc as unknown[])[d.selected ?? 0] : d.doc;
            setDraft(JSON.stringify(v ?? {}, null, 2)); setEditing(!editing); setError(undefined);
          }}>Edit</Button>
        </div>
      )}
      {editing && (
        <div className="mt-2 space-y-2">
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={14} dir="auto"
            className="w-full rounded-md border bg-background p-2 font-mono text-xs" aria-label={`Edit ${s.key} as JSON`} />
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button size="sm" disabled={pending} onClick={() => start(async () => {
            const r = await saveEdit(runId, s.key, draft);
            if (r.error) setError(r.error); else setEditing(false);
          })}>Save</Button>
        </div>
      )}
    </li>
  );
}
```

- [ ] **Step 7: Route `content/runs` in the page**

In `apps/web/src/app/[domain]/[[...rest]]/page.tsx`, add these imports at the top:
```tsx
import { DbStore, getRecipe, stageView } from "@reelwright/preproduction";
import { RunsView } from "./runs-view";
import { NewRunForm } from "./new-run-form";
import { RunView } from "./run-view";
import { AutoRefresh } from "./auto-refresh";
```

Inside `if (domain === "content") {`, add this as the first branch, before the `templates` branch:
```tsx
    if (rest?.[0] === "runs") {
      const store = new DbStore();
      if (rest[1] === "new") return <NewRunForm recipe={getRecipe("instagram_set")} />;
      if (rest[1]) {
        const v = await stageView(rest[1], { store }).catch(() => undefined);
        if (!v) notFound();
        return (
          <>
            <AutoRefresh active={v.run.status === "running" || v.run.status === "pending"} />
            <RunView
              run={{ id: v.run.id, title: v.run.title, stage: v.run.stage, status: v.run.status, error: v.run.error }}
              stages={v.stages.map((s) => ({
                key: s.stage.key, docKind: s.stage.docKind, gate: s.gate, settled: s.settled, fanout: Boolean(s.stage.fanout),
                doc: s.doc && { version: s.doc.version, doc: s.doc.doc, selected: s.doc.selected, approved: s.doc.approved, stale: s.doc.stale, flags: s.doc.flags, producedBy: s.doc.producedBy },
              }))}
            />
          </>
        );
      }
      return <RunsView runs={await store.listRuns()} />;
    }
```

Also add a "Runs" link next to the existing content header links. In the content list branch,
alongside the existing link to `/content/templates`, add:
```tsx
<Link href="/content/runs" className="text-sm hover:underline">Runs</Link>
```

- [ ] **Step 8: Smoke-test in the browser**

Run: `cd ~/mytodo/.worktrees/feat/154-preproduction-spec && just dev-web` (in the background).
Open `http://localhost:47913/content/runs`.
Expected: the Runs list renders, and "New run" shows the idea form with gate selects for six
stages. No console errors.

- [ ] **Step 9: Commit**

```bash
git add apps/web pnpm-lock.yaml
git commit -m "web: Content › Runs — list, new run, run page with pick/approve/regenerate/edit (#154)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01PxqbsNkaH9QULBHphWKxrs"
```

---

### Task 11: Spec alignment and live acceptance run

**Files:**
- Modify: `docs/superpowers/specs/2026-10-01-preproduction-design.md` (paths and `judge` deferral)

- [ ] **Step 1: Align the spec with the plan's deliberate deviations**

In the spec, replace:
- every `apps/agent/preproduction/` path with `packages/preproduction/` (a workspace package, so the
  dashboard and eve share it);
- `fanout?: { n, pick: human | judge | first }` with `fanout?: { n, pick: human | first }`, adding the
  sentence "A `judge` pick (an LLM choosing the best candidate) arrives with the harness slice, which
  owns selection strategies.";
- in §7 (Dashboard), "with a version switcher" with "with its version number (a full version history
  view comes later; every version stays in `content_assets`)";
- in §4's gate column meaning, add: "`notify` continues like `auto` and is shown as a badge on the run
  page; real notifications (Telegram or desktop) arrive with the calendar slice (#156)."

Commit:
```bash
git add docs/superpowers/specs/2026-10-01-preproduction-design.md
git commit -m "docs: spec — engine lives in packages/preproduction; judge pick deferred to the harness slice (#154)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01PxqbsNkaH9QULBHphWKxrs"
```

- [ ] **Step 2: Run the full test suite**

Run: `cd ~/mytodo/.worktrees/feat/154-preproduction-spec && set -a && . apps/agent/.env && set +a && (cd packages/preproduction && bun test) && (cd apps/agent && bun test test/preproduction_tools.test.ts) && (cd apps/web && bun test "src/app/[domain]/[[...rest]]/preproduction-actions.test.ts")`
Expected: all PASS, with the DB tests running (not skipped).

- [ ] **Step 3: Live acceptance run with a real idea, through the dashboard**

1. `just dev-web`, then open `/content/runs/new`.
2. Enter a real idea from the owner (ask them for one), keep the default gates, and click Start.
3. Wait for the four angles. Pick one, which continues the run through research and brief to the
   script candidates.
4. Read the research facts and check every `source` URL opens.
5. Pick a script and confirm that the Persian reads naturally, that it cites only known facts, and
   that the reel runs 15–30 s.
6. Confirm that the shot list has no text in any `visual.description` and that the step map covers
   every shot.
7. Edit the brief's `message` and confirm that script, shot list and step map show **stale** and are
   regenerated after Advance.

Expected: the run reaches `done`. Record the run id, the timings per stage and any prompt problems on
issue #154.

- [ ] **Step 4: Push and update the PR**

```bash
git push
gh pr edit 155 --title "content: pre-production engine — idea to step map (#154)" --body-file - <<'EOF'
Closes #154.

Spec + implementation of slice 1: a registry-driven pre-production engine (`@reelwright/preproduction`).
Document kinds, recipes, runners (llm / human / tool) and LLM backends (claude CLI, Ollama) are all
swappable data. It also adds the `content.runs` table (RLS), versioned stage documents in
`content_assets` with stale marking, a CLI + `just preprod`, generic eve tools, and Content › Runs in
the dashboard.

Verified: `bun test` across packages/preproduction (incl. DB tests), the agent tools and the web form
parser; plus one live acceptance run (see #154).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
```
