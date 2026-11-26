# Slice 1: storyboard + critic, text only

- **Issue:** #175
- **Decision:** d-014 (RFC #172, decision 8)
- **Date:** 2026-10-02
- **Status:** draft for owner review

## 1. Goal

Add the cheap rungs of the verification ladder to the pre-production engine:
**references → storyboard → critique**, all as validated text, before anything is rendered.

The eval: GEO Part 1 ("Search changed: from 10 links to one answer"). Success means two things:

- the critic **rejects** the failed carousel (#166/#167), re-expressed as a storyboard;
- the critic **passes** the new storyboard, which the owner then approves.

No rendering, no image generation, and no new packages beyond what is listed here.

## 2. Why this slice first

The Part 1 carousel failed on three counts (RFC #172 §Why):

- no hook;
- the concept wasn't conveyed;
- off-brand.

All three are visible in text, before a pixel exists. A storyboard costs about one LLM call. A rendered set costs minutes of render time plus the owner's attention. Catching the failure at the storyboard is the "verify cheaply" lesson (memory: cheap verification ladder).

## 3. Scope

| # | Piece | Where |
|---|---|---|
| A | Brand tokens, published | website repo `public/brand/tokens.json` → `https://mbaneshi.ir/brand/tokens.json` |
| B | Brand skill, generated from tokens + hand-written rules | mytodo `skills/brand-mbaneshi/` (+ vendored `tokens.json` snapshot, `scripts/sync-brand`) |
| C | Runner registry (no hard-coded union) | `packages/preproduction/runners/`, `types.ts` |
| D | Kinds `references`, `storyboard`, `critique` | `packages/preproduction/kinds/` |
| E | Prompts `references.v1`, `storyboard.v1`, `critique.v1` | `packages/preproduction/prompts/` |
| F | Recipe stages after `script` | `recipes/instagram_set.ts` |
| G | Eval case #1: GEO Part 1 | `packages/preproduction/evals/` + `just eval` |

## 4. Design

### A. Brand tokens (website repo)

`public/brand/tokens.json` is the machine-readable form of `branding/palette.css` plus `DESIGN.md` typography:

```json
{
  "version": 1,
  "neutrals": { "ink": "#1A1A1A", "ink2": "#2A2A2A", "divider": "#3A3A3A", "text": "#FFFFFF", "textMute": "#B8B8B8" },
  "accent": { "gold": "#E5B53B" },
  "chips": {
    "intro":    ["#F2C95A", "#E5B53B", "#C39A30"],
    "media":    ["#D26060", "#B84545", "#963838"],
    "cut":      ["#6FBCC4", "#4FA0A8", "#3E8890"],
    "edit":     ["#6BA2DA", "#4A86C5", "#3A6CA5"],
    "fusion":   ["#A48BCE", "#8A6FB5", "#6E5896"],
    "color":    ["#E47A5B", "#D45B3F", "#B0482F"],
    "fairlight":["#6CC5B2", "#4FAE9A", "#3E8E7E"],
    "deliver":  ["#C97FB6", "#B863A0", "#964F83"],
    "menu":     ["#E6DBC2", "#D8C9A8", "#B8A98A"]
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

Values are copied from `palette.css` (the source today).

- A small site-repo check script (`scripts/check-tokens`) fails if `tokens.json` and `palette.css` disagree.
- Generating `palette.css` *from* the tokens is out of scope; that's slice 2.
- Per d-014, the stray "mint" is dropped from content tokens. The site's own mint usage is untouched here.

### B. Brand skill (mytodo)

`skills/brand-mbaneshi/`:

- **`SKILL.md`:** a hand-written body (voice from `brand-kernel.yaml`, the rules above, the hashtag policy, the device list from §D). Its token tables come from `scripts/gen-brand-skill`, which reads `tokens.json` and rewrites the block between `<!-- tokens:begin -->` / `<!-- tokens:end -->`.
- **`tokens.json`:** a vendored snapshot. `scripts/sync-brand` fetches the live URL; a test asserts the snapshot parses and has every field the kinds use.
- **Hashtag policy (d-014 §4):** IG 3–5, LinkedIn 0–3, X 0–1, Shorts 2–3, Telegram 0. FA posts use FA tags.
- Symlinked to `~/.claude/skills/brand-mbaneshi` (d-014 §6). This replaces the poster skill's brands for the owner's content.

The storyboard prompt inlines the skill body, so the engine and Claude Code read the same text.

### C. Runner registry

`RunnerSpec` becomes `{ type: string; [k: string]: unknown }`. The specific shapes (`llm`, `human`, `tool`) are validated by each runner's own Zod schema at `produce` time. A new runner is added with `registerRunner(type, runner)`, with no change to `types.ts`. `defaultRunners()` registers the existing three, so the engine's behaviour is unchanged and all 65 existing tests still pass.

### D. Kinds

**`references`** (optional stage; required only for a new format, d-014 §5):

```
{ format: "carousel"|"reel"|"post",
  items: [{ source: string, platform: string, hook: string, device: string, whyItWorks: string }] (6–20),
  patterns: string[] (3–8) }
```

**`storyboard`** (the core artefact):

```
{ format: "carousel", aspect: "4:5",
  concept: string,            // one sentence: what the reader will understand by the last slide
  chip: ChipName,             // the series' tab colour (one per series)
  slides: [{
    index: number, job: "hook"|"tension"|"proof"|"reframe"|"how"|"recap"|"cta",
    device: Device,
    copy: { en: { head: string, body?: string }, fa: { head: string, body?: string } },
    factIds: string[],        // research facts this slide states
    visualNote?: string       // what the device shows; never words for AI pixels
  }] (5–10),
  caption: { en: string, fa: string },
  hashtags: { en: string[], fa: string[] } }
```

`Device` is a closed list, from the brand skill and the RFC: `title-hook`, `big-stat`, `stat-vs-stat`, `comparison-grid`, `checklist`, `flow`, `ai-answer-card`, `myth-vs-fact`, `quote`, `cta-card`.

**Hard checks (code, block the stage):**

1. Slide 1 has `job: "hook"`, and the last slide has `job: "cta"`.
2. Every `head` is ≤ 12 words (EN) / ≤ 14 words (FA). Every `body` is ≤ 30 words.
3. Every digit in copy belongs to a slide with ≥ 1 `factId`, and every `factId` exists in the research doc.
4. Stat devices (`big-stat`, `stat-vs-stat`) on at most half the slides (a slide has exactly one device, so "one per slide" would be vacuous). No two adjacent slides use the same device.
5. `chip` is a valid token chip name. Hashtag counts follow the IG policy (3–5 per language).
6. Slide indexes run 0..n-1 without gaps, and `concept` is ≤ 25 words. (FA copy is required by the schema. `visualNote` has no text-in-visual check, because every device is drawn by code, not by AI pixels.)

The digit rule (3) counts Latin and Persian digits (`0-9`, `۰-۹`). It ignores `N/M` series markers ("1/6"), and `cta` slides are exempt (they say "Part 2").

**`critique`** (the critic never approves; it scores and flags):

```
{ scores: { hook, concept, flow, evidence, brand, clarity }  // each 1–5 with a one-line reason
  issues: [{ slide: number|null, severity: "block"|"fix"|"nit", problem: string, fix: string }],
  verdict: "pass"|"revise" }
```

Schema normalization (a zod `.overwrite`, not a retry-inducing `check`):

- `verdict` is forced to `"revise"` if any score is ≤ 2 or any issue is a `block`. The critic's own verdict is overridden by its own rubric, so the LLM cannot inflate scores to satisfy a check.

`flags`:

- `verdict === "revise"` raises the flag `critic_revise`. The existing engine rule then forces the next gate to approve, and the dashboard shows the issues.
- Hard checks block, and taste scores annotate (d-014 §5).

### E. Prompts

**`storyboard.v1`:**
- inputs: brief, script, research, references (if present) + the brand skill body;
- instructions: decide the one-sentence concept first; slide 1 must create tension in under 2 seconds; one idea per slide; pick a device per slide from the list, and say why in the `visualNote`.

**`critique.v1`:**
- inputs: storyboard, brief, research + a scoring rubric with **two calibration examples** on a *different* topic: one weak storyboard (scored low, with reasons) and one strong one. They are not GEO Part 1, so the eval can't be passed by recognition;
- runs on the claude backend with **no tools**, in its own call (critic ≠ maker).

### F. Recipe

The stages are inserted after `script` in `instagram_set`. `shot_list` and `step_map` stay unchanged in slice 1 and still read `script`; feeding them from the storyboard is slice 2.

| Stage | Inputs | Runner | Gate |
|---|---|---|---|
| `references` | brief | llm claude + WebSearch/WebFetch | notify (skippable via PlanOverrides; a skipped stage's readers inherit its inputs) |
| `storyboard` | brief, script, research, references | llm claude + `skills: ["brand-mbaneshi"]`, no fanout | auto |
| `critique` | storyboard, brief, research | llm claude, no tools, `skills: ["brand-mbaneshi"]` | **approve**: the owner's storyboard approval happens here, seeing the storyboard *and* its critique |

The critic runs **before** the owner's approval, never after. Regenerating the storyboard marks the critique stale, so it re-runs. The llm `RunnerSpec` gains `skills?: string[]`: `buildPrompt` appends each `skills/<name>/SKILL.md` body.

The concept + hook gate is the existing `angles` approve. The approve gates for the first rendered slide and for publish come in later slices.

Revising works through the existing `regenerate --note`: the owner pastes or accepts the critic's fixes as the note. An automatic maker↔critic loop (cap 2) is **out of scope**; it's slice 1.5, once the critic is calibrated.

### G. Eval case #1: GEO Part 1

`packages/preproduction/evals/geo-part-1/`:

- `inputs/`: the brief, script and research docs from run `a4551041`, exported as JSON.
- `failed-storyboard.json`: the #166 carousel re-expressed in the storyboard schema, faithfully (same 7 slides, copy and devices).
- `expect.json`: `{ failed: { verdict: "revise", maxScore: { hook: 2 } }, fresh: { verdict: "pass" } }`.

`just eval geo-part-1`:

1. loads the inputs into a MemoryStore;
2. runs `storyboard` → hard checks → `critique` on the fresh storyboard, and `critique` on the failed one;
3. writes `evals/geo-part-1/report.md`: both storyboards side by side, scores, issues and pass/fail against `expect.json`.

`bun test` covers only the deterministic parts:

- the schemas;
- the six hard checks (positive and negative fixtures; the failed storyboard must trip ≥ 1 hard check *or* be expected to fail on critic taste alone, and which one is recorded in `expect.json`);
- the critique verdict override;
- the runner registry;
- token snapshot parsing.

The LLM eval is a script, not a test (it costs subscription calls and isn't deterministic).

## 5. Done when

1. `bun test` passes in `packages/preproduction` (existing 65 + new).
2. `just eval geo-part-1`: the failed storyboard gets `revise` with hook ≤ 2, and the fresh storyboard gets `pass`.
3. The owner reads the `report.md` storyboard and approves it, or not. That is the real gate. Rendering it is slice 2.
4. `mbaneshi.ir/brand/tokens.json` returns 200, and `skills/brand-mbaneshi` is symlinked into Claude Code.

## 6. Out of scope

- rendering, `@reelwright/carousel`, the device library's visuals (slice 2);
- generating `palette.css` from tokens;
- the automatic critique loop, gemma drafts, and the vision critic on renders;
- eve specialist wiring beyond the existing generic tools (the generic `advance_run` / `run_status` already cover the new stages, since the engine is registry-driven);
- the #113 tool catalog (parallel slice).

## 7. Risks

| Risk | Mitigation |
|---|---|
| The critic is too lenient (LLMs "skew positive") | Calibration examples, the code-side verdict override, and the failed-Part-1 regression case |
| The hard checks are too strict for FA copy | Word limits per language; tune on the eval rather than guessing |
| The token file drifts from the site CSS | `check-tokens` in the site repo until CSS is generated from tokens |
| Subscription headroom (d-014 §3 open item) | Record the call count and duration per stage in the eval report |
