# An IStoryForge lane in mytodo: what to add, change, revise and review

**Status:** accepted by the owner 2026-10-07 (with the amendment below). Tracking: #386. Constitution: `~/istoryforge/ISTORYFORGE.md` v0. First worked example: [Reference Film #001](../../istoryforge/reference-films/001-north-face.md).

**Date:** 2026-10-07 · **For:** the owner, before film #1 and `ISTORYFORGE.md`
**Inputs:** the owner's IStoryForge decisions of 2026-10-07; RFC #383/#384; read-only checks of
`packages/preproduction`, `packages/session`, `apps/web`, and the DB schema.
**Owner answers so far:** narration in the **owner's own voice**, **Persian and English** versions; a short
constitution `ISTORYFORGE.md` is approved (written after this review).

**Principle:** a *lane* is data + one recipe + a tag, not a new system. No tenant, no org, no new
repo, no new tables for film #1. Where a tool is missing, film #1 does that step by hand and the
friction decides what gets built.

> **Amendment (owner, 2026-10-07, later the same evening).** The first version of this review
> reduced IStoryForge to "a production recipe for film #1". That is the wrong definition. The lane
> must encode the **Creative Intelligence layer**:
> discovery → fact/research → psychology/behaviour/economics → mechanism → business relevance →
> storytelling → visual storytelling → asset/B-roll strategy → shot design → cuts/pacing/editing →
> astonishment → attention → learning.
> The four operational decisions (§7) are **production constraints, not the definition**.
> Physarum is film #1 **and the first end-to-end test of this whole system**. See the new §1a.
> The "no new system" principle still holds: the creative layer is encoded in **document kinds,
> prompts and critic rubrics**, i.e. data, not in new infrastructure.

---

## 1a. The Creative Intelligence layer, encoded as data (amendment)

### The model the lane must carry

| Layer | Contents | Where it lives in the recipe |
|---|---|---|
| Audience | Business owners | Constant in every prompt; the critic asks "would a business owner recognise themselves?" |
| World | Any aspect of life | `mission` stage: the search space, never "business topics" |
| Discovery | Surprising, meaningful phenomena | `candidates` stage (fanout → **Pick**) |
| Research | Facts, sources, psychology, human behaviour, behavioural economics, mechanism, patterns, business relevance | `research` kind, **one section per layer** |
| Truth | Claim kind, confidence, boundary, replication status | `verification` kind → **Truth** gate |
| Story | Premise, conflict/tension, curiosity, reveal, meaning, structure | `story` kind |
| Storytelling | Hook, information sequencing, pacing, emotional progression, payoff | `story` kind: a **beat sheet** with one row per beat |
| Visual story | Visual concept, shot design, B-roll, asset gathering, visual proof, metaphor, generated/sourced/original | `art_direction` kind + `shot_list` |
| Filmmaking | Cinematography, editing, cuts, rhythm, sound, music, voice | `shot_list` (cut logic, sound) + `edit_plan` |
| Astonishment | A quality requirement, not a hope | A rubric line in the critic; it can block the Film gate |
| MP4 / Distribution / Attention | Hold, retention, completion, shares, saves, profile visits, conversations | Film record + attention log: **predicted vs actual** |

### The six questions every story must answer (the `story` stage)

The pipeline doesn't assume the picked story is the final story. Before a script exists, the
`story` document must answer, in order:

1. **Why this story?** (and why now, for this audience)
2. **What is actually interesting here?** (the true surprise, not the topic)
3. **What human or business mechanism does it reveal?** (only if authentic; "none" is a valid answer that sends the story back)
4. **How do we make the viewer feel/understand that mechanism?**
5. **What must be shown rather than narrated?**
6. **Where do we cut?** (the beats where expectation, information or emotion turns)

An empty or forced answer to 3 fails the stage. That is the "business relevance is discovered,
never manufactured" rule turned into a check.

### The shot, redefined (replaces C2)

Today a shot is `visual + overlay + duration`. In `story_film` a shot is:

| Field | Required | Meaning |
|---|---|---|
| `beat` | ✓ | Which story beat it serves |
| `narrative_job` | ✓ | teach · prove · explain · direct-attention · clarify · emotion · metaphor · memory |
| `information_job` | ✓ | What the viewer knows after this shot that they didn't before ("nothing" is allowed for pure emotion/rhythm shots, and must be said) |
| `psychological_job` | | Curiosity gap opened/closed, expectation, surprise, tension, release |
| `visual_job` | ✓ | What the image does that words can't |
| `evidence` | for `prove` | Claim id(s) from `verification`; a proving shot without a claim fails |
| `source_strategy` | ✓ | archive · own-footage · 2D · 3D · generated, with licence status |
| `asset` / `b_roll` | | The concrete asset or search brief |
| `framing` | | Shot scale and composition |
| `duration` | ✓ | Per language (FA and EN differ) |
| `cut_logic` | ✓ | Why the cut happens here (on action, on reveal, on sound, on silence…) |
| `sound` | | Voice / music / SFX / silence |
| `attention_hypothesis` | ✓ | What we predict this shot does to attention ("hold through the reveal at 0:12") |
| `caption` | ✓ | Burned-in text per language, timed to the narration phrase (Reference Film #001: every phrase, in all 10 reels) |
| `grade` | | Colour intent for the beat (Reference Film #001: warm/green = easy path, cold/blue = hard path; the grade carries the argument) |

Film-level fields the reference films added: a `rehook` beat type (a second hook ~20 s in), an optional `outro` layer (music, recap, dedication), and the creator `sign_off` constant.

Guard against form-filling: the critic rejects copy-pasted or generic values (a job of "explain" on
every shot is a failure, not a pass). `attention_hypothesis` per shot is what makes predicted vs
actual measurable later.

### The constitution comes first (decision 5)

`ISTORYFORGE.md` v0 is written **before** the pipeline runs: the thesis plus the 12 principles. The
recipe's prompts and critic rubrics quote it, so the constitution is executable, not decorative.
v1 is rewritten after film #1's retro.

### Which Physarum? (the system's first real question)

The library repo's own handoff (`~/istoryforge/HANDOFF.md`) recommends a **different** Physarum
film than this review did:

| Candidate | Source | State |
|---|---|---|
| Physarum **external memory** | Reid et al. 2012, PNAS | Key numbers verified against the paper; rights route = film our own labelled demonstration |
| Physarum **Tokyo rail** | Tero et al. 2010, Science | Source record already in the library; numbers not yet re-verified |
| Millennium Bridge (runner-up) | Belykh et al. 2021 | Opening-day footage not cleared |

### Visual potential is scored at discovery, not discovered later

Every candidate carries, before **Pick**: what we can actually show; whether we can capture or recreate it ourselves; whether licensable B-roll exists; and the likely opening own-capture shot (both top reference reels open on own footage of a real object within the first second). A story with nothing to show fails Pick, however good it reads.

Per the owner's amendment, this is exactly what the pipeline is for: these three go into the
`candidates` stage, the six questions are answered for each, and the **Pick** gate chooses.

---

## 0. What already exists (so we don't rebuild it)

| Need | Exists | Evidence |
|---|---|---|
| A staged pipeline with human gates, fanout → pick, maker⇄critic revise, staleness | ✓ | `packages/preproduction/engine.ts`, `recipes/instagram_set.ts` |
| **Recipes as data:** add a recipe = one file + `registerRecipe` | ✓ | `recipes/index.ts` (`registerRecipe`, `listRecipes`, `resolvePlan` with skip/insert) |
| Stage document kinds | ✓ 10 kinds | `kinds/{idea,angles,research,brief,script,references,storyboard,critique,shot_list,step_map}.ts` |
| A run UI (start, pick, approve, regenerate, edit) | ✓ | `/content/runs` (`run-view.tsx`, `new-run-form.tsx`) |
| A "project" concept spanning domains | ✓ table, unused by content | `packages/db/domains/core/schema.ts:43` (`projects`) |
| Session folders tied to an issue, OBS pointed at `1-raw/` | ✓ | `packages/session`, `just session new` (PR #381) |
| Production tools | ✓ | FilmCraft, PhotoCraft, carousel, motion (HyperFrames/Remotion), Blender, screen-zoom |
| Speech-to-text (for timing and captions) | ✓ | `whisper-cli` (large-v3-turbo) |
| Knowledge library with claim/source/B-roll schemas | ✓ (local) | `~/istoryforge` |

---

## 1. ADD (needed for film #1)

| # | What | Where | Size |
|---|---|---|---|
| A1 | **Recipe `story_film`.** The IStoryForge loop as stages: `mission` (human) → `candidates` (fanout 5, human pick = **gate Pick**) → `research` (layered: facts, psychology/behavior, mechanism, pattern, connection; WebSearch/WebFetch) → `verification` (**gate Truth**, approve) → `story` (beat sheet + the six questions, §1a) → `script` (FA + EN, fanout 3, pick) → `art_direction` → `shot_list` (the redefined shot, §1a) → `edit_plan` (cuts, rhythm, sound) → `critique` (attention + astonishment + truth-payoff critic, revises `shot_list`, approve). Prompts quote `ISTORYFORGE.md` | `packages/preproduction/recipes/story_film.ts` + register | S |
| | **As built (#386 pipeline PR):** `mission` (human, kind `idea`) → `candidates` (`story_candidate`, fanout 3, **Pick**) → `research` (`story_research`, eight layers) → `verification` (**Truth**) → `story` → `script` (`film_script`, fanout 3, pick) → `art_direction` → `shot_list` (`film_shot_list`) → `critique` (`film_critique`, revises `shot_list`, approve) → `edit_plan`. `edit_plan` runs **after** the critic so a revised shot list never leaves a stale edit plan in front of it. Every LLM stage inlines the constitution as skill `istoryforge` (a vendored copy of `ISTORYFORGE.md`; a test checks the twelve principles are present) | | |
| A2 | **New document kinds:** `candidates` (or reuse `angles` with a mission input), `verification` (claims with `kind` fact/interpretation/analogy/speculation, `stance`, **`replication`** status for behavioral claims, source ids), `story` (hook → mystery → evidence → contradiction → reveal → pattern → meaning, plus the short-form arc fascination → tension → revelation → self-recognition → share), `art_direction` (visual language, color, type, motion, sound, music, references) | `packages/preproduction/kinds/*.ts` | M |
| A3 | **Prompts** for the new stages, written to the thesis: *business relevance discovered, never forced*; story and art develop together; astonishment as a criterion | `packages/preproduction/prompts/` | M |
| A4 | **The lane tag.** Every run and asset in the lane carries `lane: "istoryforge"` (run plan + `content_assets.payload.lane`), plus one `projects` row "IStoryForge". **No migration**: payload/plan only | engine plan, `finishMedia`/`recordMedia` | S |
| | **As built:** `Recipe.lane` is copied onto every run's `plan.lane` (jsonb, no migration). The `content_assets` side lands with the film record (A7) | | |
| A5 | **Voice-only recording** in `just session`. A `--lane istoryforge --story <id>` option. The folder gets `2-voice/{fa,en}/` for narration takes. A preflight for voice: mic level + loudness measured with ebur128, no screen capture | `packages/session` | S |
| A6 | **Bilingual timing.** Visuals are designed **per beat**, then retimed per language: whisper word timestamps on each narration → beat boundaries → one composition, two timings | a script next to the HyperFrames composition (by hand for film #1) | M |
| A7 | **Film record.** One `content_assets` row per finished cut: `asset_type: 'film'`, payload `{lane, story, language: fa\|en, aspect, cut, parents}`. No new table | media adapters | S |
| A8 | **An attention log** for each film, entered by hand: platform, URL, date, then at 24h / 7d: views, 3-second hold, retention, saves, shares, profile visits, conversations. Predicted vs actual next to each other | `5-attention/attention.md` in the session folder (by hand for film #1) | XS |

## 2. CHANGE (existing behavior that blocks the lane)

| # | What | Where | Why |
|---|---|---|---|
| C1 | **The run UI is hard-wired to `instagram_set`** | `apps/web/.../preproduction-actions.ts:52-59`, `new-run-form.tsx` | Add a recipe picker (`listRecipes()` already exists) |
| C2 | **A `film_shot_list` kind** with the redefined shot (§1a: beat, narrative/information/psychological/visual job, evidence, source strategy, cut logic, sound, attention hypothesis). A new kind, so `instagram_set`'s `shot_list` stays untouched | `kinds/film_shot_list.ts` (+ prompt) | Every asset has a narrative job; every cut has a reason |
| C3 | **The `critique` stage gets an attention rubric** for this recipe: curiosity gap, payoff, cognitive load, "would it stop the scroll" | prompt for `story_film` only | The `instagram_set` critic stays as it is |
| C4 | **Research output points to the library.** Facts carry source ids in the `istoryforge` format (`sources/<id>.yaml`). For film #1, copy them into the library by hand | the `research`/`verification` kinds | One research format across both repos |

## 3. REVISE (docs and decisions)

| # | What | Where |
|---|---|---|
| R1 | **Ledger decision** `d-020`: IStoryForge is a realm in mytodo (not a tenant); mytodo = engine; `istoryforge` = library; business is the audience, not the subject | `ledger.jsonl` via `prostat` |
| R2 | **North star in CLAUDE.md**: add the attention → recognition → trust chain and the IStoryForge lane in two lines | `CLAUDE.md` |
| R3 | **RFC #384**: record Q0 as resolved (realm, not tenant; one system, three parts); the home question stays open | Discussion comment |
| R4 | **HANDOFF** section for the lane | `HANDOFF.md` |
| R5 | `ISTORYFORGE.md`, the short constitution | `~/istoryforge` (approved) |

## 4. REVIEW (open questions in the code that affect quality)

| # | What | Why |
|---|---|---|
| V1 | **Stage backend = the `claude` CLI on the owner's subscription** (`backend: "claude"`) | Fine for a personal lane. Check run time and limits for a 9-stage recipe with web research; AvalAI (d-016) is the API fallback |
| V2 | **The storyboard uses the `brand-mbaneshi` skill** | **Owner decision:** do IStoryForge films carry the mbaneshi.ir look or their own visual identity? |
| V3 | **Engine gaps from #156:** approve/pick don't auto-advance; a crashed worker leaves a run `running` | Tolerable for one film (advance by hand); fix before the lane runs routinely |
| V4 | **Fixes from today's audit:** `OBS_WS_PASSWORD` missing for the web service; the OBS watcher is off, so takes don't reach the DB | Voice takes should land in the DB with their session |
| V5 | **Where films publish** | **Owner decision:** existing personal accounts, or a separate IStoryForge handle (Persian and English) |

## 5. Do NOT build (for film #1)

- a tenant, an org, a new repo, new DB tables;
- the Asset Hunter as a tool (film #1: find B-roll by hand, using `istoryforge/BROLL-SCHEMA.md`);
- publishing APIs or an analytics pull (film #1: manual attention log);
- the supervisor/calendar;
- write-through from the engine to the library repo;
- a web page for the lane (the run UI + recipe picker is enough).

---

## 6. Suggested order (each step = issue → worktree → PR)

1. **Umbrella issue:** "lane: IStoryForge, film #1", with the sub-issues below.
2. **Docs + decisions:** R1–R4 (and R5 in the `istoryforge` repo). No code.
3. **Pipeline:** A1–A3 + C1–C4 + A4 (the recipe, its kinds and prompts, the picker, the lane tag). Tests via `just test packages/preproduction`.
4. **Session + film records:** A5 + A7 (+ V4 fixes).
5. **Film #1** through the lane:
   - run the recipe → Pick → Truth → script;
   - **you record FA + EN narration**;
   - build visuals per beat (A6);
   - render 9:16 FA + EN;
   - **Film gate**;
   - publish;
   - keep the attention log (A8).
6. **Retro:** what the film's friction says to build next (Asset Hunter, the editor's rhythm tools, write-through, auto-advance).

---

## 7. Owner decisions (answered 2026-10-07)

1. **Story for film #1:** Physarum, as the golden film **and the first end-to-end test of the Creative Intelligence pipeline**. Which Physarum story (external memory vs Tokyo rail) goes through the Pick gate (§1a).
2. **Format:** 9:16, 60–90 s, FA + EN, the owner's voice. **For now; a production constraint, not the definition.**
3. **Visual identity:** mbaneshi.ir look for now, to clear the bottleneck. IStoryForge gets its **own visual language later**.
4. **Publishing:** existing accounts. The goal now is learning from real attention, not building an audience from zero.
5. **Creative constitution first:** `ISTORYFORGE.md` v0 (thesis + 12 principles) before the pipeline runs. Done.

**Open, tested on film #1 (defaults apply):**
- Principle 3 ("never state the moral") vs "earn one meaning line after the mechanism is shown": the most-liked reference reel states its lesson. Test the second; settle in constitution v1.
- Music outro: publish film #1 with and without, compare attention.
