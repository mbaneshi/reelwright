# Pre-production — from a raw idea to a production step map

**Date:** 2026-10-01 · **Issue:** #154 · **Parent:** #17 (north star) · **Status:** design, awaiting review

## 1. Why

The goal is "one idea → one Instagram set" (caption, hashtags, single image post, carousel, reel), in
English and Persian, as autonomously as possible on free credits. Before any tool runs or any credit
is spent, the idea has to be turned into something worth making:

- a developed angle;
- researched facts;
- a brief;
- a script per format;
- a shot list;
- a map of which production steps each shot needs.

Today this happens ad hoc in chat, where it is lost, unlinked and unrepeatable.

This spec makes pre-production a first-class flow in mytodo, built from the infrastructure that already
exists:

- the `content` DB schema;
- eve tools, one file per capability;
- the dashboard's `content` domain;
- Claude via the `claude` CLI, the same mechanism as `ask_claude_code`.

It is **slice 1** of a larger harness. Later slices (§9) add the tool catalog, the account pool, and
execution. They consume this slice's final document, the step map. Nothing in this slice spends
generation credits.

## 2. Scope

**In scope**

- **A run:** one idea's journey through seven stages, each producing a stored document.
- **Fan-out where it matters:** several angles at stage 2 and several hooks at stage 5. The user (or
  the auto setting) picks one.
- **A gate per stage:** `auto`, `notify` or `approve`.
- **Revision:** regenerate a stage with a note, or edit its document by hand. Downstream documents are
  marked stale.
- **Bilingual output:** English and Persian for every user-facing text (script, caption, hashtags,
  overlays).
- **Dashboard:** a runs list, a new-run form, and a run page with the stage progression and gate actions.

**Out of scope here**

- Voice input. It is noted on #19 and will feed stages 1–2 through the same documents.
- Choosing concrete tools, spending credits, generating media, publishing.
- Formats other than the Instagram set.

## 3. Flexibility first: recipes, stages and runners are data

The owner's requirement is that nothing in this flow is fixed: **extensible** (add a stage, a format or
a document kind without touching the rest), **swappable** (any stage's engine can be replaced: Claude, a
local model, another tool, or a human), and **flexible per run** (one run can skip, add or re-route a
stage without a code change). That follows the architecture principles (registry over hardcoding, "add
a file, not a branch"):

| Concept | What it is | Where it lives | Adding or swapping one means |
|---|---|---|---|
| **Document kind** | A named document shape with a Zod schema and extra checks (e.g. `script` + fact-ID check) | `packages/preproduction/kinds/<kind>.ts` | adding a file |
| **Runner** | *How* a stage is produced. `llm` (prompt file + allowed tools + backend), `tool` (an eve tool), or `human` (wait for the user to write or pick in the dashboard) | `packages/preproduction/runners/<type>.ts`; LLM backends behind one interface (`claude` CLI default, Ollama next) | adding a file; switching a stage's runner is a config value |
| **Stage** | `{ key, docKind, inputs: [stage keys], runner, fanout?: { n, pick: human \| first }, gateDefault }` | inside a recipe | editing a recipe, or overriding it per run. A `judge` pick (an LLM choosing the best candidate) arrives with the harness slice, which owns selection strategies. |
| **Recipe** | An ordered list of stages for one output kind; the seven stages below are the `instagram_set` recipe | `packages/preproduction/recipes/<kind>.ts` | adding a file (e.g. `youtube_long`, `linkedin_post`) |
| **Prompt** | The instruction text for an `llm` runner, versioned | `packages/preproduction/prompts/<stage>.v<n>.md` | a new version file; the version is recorded on every document |

**Runs snapshot their recipe.** When a run starts, the recipe's stage list (plus any per-run overrides:
skip a stage, swap a runner, change a gate, insert a stage) is copied onto the run. Editing a recipe
never breaks runs already in flight, and each run is reproducible.

**Nothing downstream depends on there being seven stages.** The dashboard renders whatever stages the
run's snapshot lists. Later slices consume documents by **kind** (for example the catalog slice reads
the `step_map` kind), not by stage position.

## 4. The default `instagram_set` recipe

Each stage reads its declared inputs and writes one document. Contents are validated with the document
kind's Zod schema at the boundary. `notify` continues like `auto` and is shown as a badge on the run page; real notifications (Telegram or desktop) arrive with the calendar slice (#156).

| # | Stage | Document kind | Contents | Fan-out | Default gate |
|---|---|---|---|---|---|
| 1 | Idea | `idea` | the raw idea as entered, plus optional notes and links | — | auto |
| 2 | Idea development | `angles` | 3–5 angles, each with: audience, core promise, hook line, why now, format fit | yes: 3–5 → **pick 1** | **approve** |
| 3 | Research | `research` | key facts, each with a source URL and confidence; examples; what is already posted on the topic; gaps worth filling | — | notify |
| 4 | Creative brief | `brief` | audience, **single message**, tone, call to action, brand rules applied, formats in this set | — | auto |
| 5 | Script | `script` | carousel (1 line + body per slide, 5–8 slides), reel beat sheet (time-coded beats: seconds, on-screen text, visual intent; 15–30 s), single post headline, caption, hashtags, alt text — all **EN + FA** | hooks: 3 → **pick 1** | **approve** |
| 6 | Shot list | `shot_list` | one row per slide or beat (§4.1) | — | auto |
| 7 | Step map | `step_map` | per shot, the production steps it needs (§4.2), and the set-level steps (stitch, caption, music, export) | — | notify |

**Fact discipline.** Stage 5 may only state facts that appear in stage 3, so the script cites research
fact IDs. A deterministic check rejects a script that references an unknown fact ID. This addresses the
"generated text ran ahead of the facts" failure found in the 2026-10-01 audit.

### 4.1 Shot list row

```ts
{
  shotId: "reel-03" | "car-02" | "post-01",
  format: "reel" | "carousel" | "post",
  index: number,                // slide or beat order
  startSec?: number, durationSec?: number,   // reel only
  aspect: "9:16" | "4:5" | "1:1",
  visual: {
    type: "image" | "video" | "animation" | "card" | "footage",
    description: string,        // what is seen — NEVER contains words to render
    mood?: string,
  },
  overlay: { en: string; fa: string } | null,   // every word on screen lives here, not in the visual
  notes?: string,
}
```

The rule from the 2026-10-01 audit is enforced at this point: **no text inside AI pixels**. A
`visual.description` that asks for words, numbers or logos fails validation. Those belong in `overlay`.

### 4.2 Step map

For each shot, the ordered production steps, chosen from a fixed step vocabulary:

`image` · `video` · `animation` · `card` · `footage` · `overlay` · `stitch` · `caption` · `music` ·
`export`

Plus the set-level steps. For example, a reel beat with an AI still and a text beat maps to
`image → overlay`, and the reel as a whole maps to `stitch → music → export`.

Each shot's first step must produce its visual type: image→image, video→video, card→card, footage→footage, animation→animation or image. Every shot must be mapped (#162).

The step map does **not** name tools. Choosing tools per step, with their consequences in credits, time
and risk, is slice 2 (the catalog). The step map is the contract between the two slices.

## 5. Data model (inside the existing `content` schema)

Following `2026-09-14-architecture-principles.md`:

**`content.runs`** is a new table. A run is a workflow entity that is constantly listed and filtered by
stage and status, so it gets typed columns. That is the same reasoning that gave `obs_templates` its own
table.

| column | type | notes |
|---|---|---|
| `id` | uuid pk | |
| `org_id` | uuid fk → organizations | RLS on, as every table |
| `title` | text | derived from the idea, editable |
| `recipe` | text | recipe key, e.g. `instagram_set` (a discriminator, not an enum) |
| `plan` | jsonb | the recipe snapshot plus per-run overrides, including the gates (§3) |
| `stage` | text | current stage key from the run's plan, or `done` |
| `status` | text | `pending` · `running` · `awaiting_approval` · `failed` · `done` |
| `error` | text | last failure message, cleared on a successful retry |
| `created_at`, `updated_at` | timestamptz | |

**Stage documents go into the existing `content.content_assets` bucket**, with no new table:

- `asset_type`: one of `idea`, `angles`, `research`, `brief`, `script`, `shot_list`, `step_map`
- `payload`:
  - `runId`
  - `stage`
  - `version` (an integer; every regeneration or edit is a new row)
  - `status` (`ok`, `stale` or `superseded`, consistent with #138's payload status)
  - `selected` (for fan-out picks)
  - `parentIds` (the input documents; this becomes #122's real parent links when that lands)
  - `doc` (the validated document)
  - `producedBy` (runner, backend, model and prompt version, or `human`)

Migrations for `content.runs` are applied directly: this local DB has no drizzle migration history, so `drizzle-kit migrate` would replay 0000. This is the same practice as earlier migrations.

This keeps the "generic bucket, promote later" principle. Every final media asset in later slices will
link back through `parentIds` to the script and research that justified it.

## 6. eve tools and the engine

The engine is one small module, `packages/preproduction/engine.ts`, holding:

- `startRun(recipeKey, idea, overrides)`: creates the run with its recipe snapshot.
- `runStage(runId, stageKey, note?)`:
  1. loads the stage's input documents by kind;
  2. calls the stage's **runner**;
  3. validates the result against the document kind (one retry with the validation errors appended);
  4. writes a new `content_assets` version;
  5. marks downstream documents `stale`.
- `advance(runId)`: runs every next stage whose inputs are ready and whose gate allows. It stops at
  `approve` gates and at `human` runners.
- `pick(runId, stageKey, candidateIndex)` and `edit(runId, stageKey, doc)`: the human actions.

**Runners** share one interface: `produce(stage, inputs, ctx) → { doc, producedBy }`.

- The **`llm` runner** builds the prompt from the stage's versioned prompt file and the input
  documents. It calls the configured **LLM backend**:
  - default: the `claude` CLI, the same subprocess mechanism as `ask_claude_code`. It runs with a tool
    allowlist: `--tools` is exactly the stage's web tools (`WebSearch`/`WebFetch`, only for stages that
    declare them, such as research) or none, plus `--strict-mcp-config` so no MCP servers (Slack, DNS,
    Resolve…) are reachable, and `--safe-mode` (no CLAUDE.md, skills, plugins, hooks or memory; built-in
    tools still work). The subprocess runs in an isolated empty temp directory, so no project context
    leaks in. The research stage reads untrusted web pages, so prompt injection is the
    threat this guards against;
  - also available: Ollama `gemma4:26b`, the free local fallback.

  It asks for JSON matching the kind's schema. For `fanout` stages it requests `n` candidates.
- The **`tool` runner** calls an eve tool's `execute` directly.
- The **`human` runner** creates an empty placeholder and sets the run to `awaiting_approval`.

The **eve tools** stay generic, one file per capability, and are thin wrappers over the engine:

- `start_preproduction` (an idea and an optional recipe)
- `advance_run`
- `regenerate_stage` (a stage and a note)
- `run_status`

Human actions (pick, approve, edit) are refused while a stage is running ("run is busy…").
`regenerate` validates the stage before taking the run lock, so a typo never fails a healthy run.
`resolvePlan` rejects override keys that match no stage, and duplicate stage keys.

Adding a stage or a format adds no eve tool. The chat router can drive runs, but the dashboard calls
the engine directly.

## 7. Dashboard (`content` domain sub-views)

Same routing pattern as `templates-view`:

- **Runs:** a list with title, stage, status, updated, filterable by status.
- **New run:** the idea text plus optional notes and links, the gates (prefilled with defaults), and
  the languages.
- **Run page:** a vertical progression of the stages in the run's recipe snapshot (seven for `instagram_set`). Each shows its document rendered readably,
  with its version number (a full version history view comes later; every version stays in `content_assets`) and a stale badge. Gate actions per stage:
  - **Angles:** pick one of the cards.
  - **Script:** pick a hook, edit inline, approve.
  - **Any stage:** "Regenerate with note…", "Edit", "Approve".
  - **Shot list and step map:** shown as tables, with no-text-in-visual violations highlighted.

After approve, pick, edit or retry, the action sets the run to `pending` before starting the background
worker, so the page keeps refreshing. Prompt files are located with a filesystem path, not
`new URL(…, import.meta.url)`, because Next's bundler can't resolve the latter.

Server actions call the engine directly. The dashboard doesn't go through the eve chat router,
so an approval click never depends on a local model's routing.

## 8. Failure handling

- Claude CLI error or timeout: the stage row isn't written, the run goes to `status: failed` with the
  error message, and "Retry" is offered.
- A validation failure after one retry: the same as above, and the raw output is kept in the error
  details for diagnosis.
- Research finds too little (fewer than 3 sourced facts): the stage succeeds but is flagged, and the
  gate is forced to `approve` for the brief.
- A run left `running` by a crashed process is recovered with `just preprod advance <runId> --force`.
- If the CLI itself fails before taking the lock, it marks the run `failed` only while the run is still `pending` (an atomic conditional update). A mistyped command can never mark a healthy or running run failed (#160).
- The CLI also exposes the human gate actions, so a run can be driven end to end without the dashboard: `pick <runId> <stage> <index>`, `approve <runId> <stage>`, `show <runId> <stage>`, plus `start <idea> --notes <text>`. `export <runId>` renders a finished run as one markdown document (chosen candidates in EN and FA, research with sources, shot list, step map) for review and hand-off (#162).
- A user edit invalidates downstream documents: they are marked `stale`, and nothing is deleted.

## 9. Testing

- `bun test`:
  - a recipe with an added, removed or swapped stage runs through the engine with no code change (a fixture recipe);
  - a stage's runner switched from `llm` to `human` produces a placeholder and waits;
  - each stage's Zod schema accepts good fixtures and rejects bad ones (missing FA, text in
    `visual.description`, an unknown fact ID);
  - stale marking;
  - `advance` honours the gates;
  - the Claude call is behind an injectable runner, so the tests use canned outputs.
- **One live acceptance run:** a real idea through all seven stages in the dashboard, in EN and FA.
  The documents are reviewed by eye for sense and fact discipline.

## 10. Slices after this one (for orientation, not specified here)

Every later slice follows the same rule as §3: its concepts (tools, accounts, strategies, calendar
slots, publishers) are registries of swappable entries, not hardcoded branches.

1. **This spec:** pre-production.
2. **Calendar and triggers:** `content.calendar_slots`, plus cron jobs in the local worker (pg-boss,
   paced by the governor from #150) that start runs at lead times.
3. **Tool catalog:** the `content.tools` table seeded from the 38-tool table, and a Toolset page. Step
   map steps get candidate tools with their consequences.
4. **Account pool:** generation versus brand roles (d-012), per-platform status, free-credit counters.
5. **Harness:** a worker that executes a step map with swappable strategies (judge, refine loop,
   cascade, A/B, human pick), constrained by the design-token pack.
6. **First real Instagram set** end to end.
7. **Publishing via Postiz** (self-hosted, official platform APIs), plus the analytics loop. Postiz is
   one publisher behind a publisher interface, so it can be swapped later.
8. **Voice front door** (#19).
