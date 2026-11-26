# Agent filesystem & Markdown contract

- **Issue:** #281
- **Date:** 2026-10-06
- **Status:** draft for owner review. Docs only: nothing here changes runtime behaviour.
- **Evidence:** `2026-10-06-agent-filesystem-contract-research.md` (cited below as *R §n*).
- **Bound by:** d-001, d-005, d-007, d-008, d-010, d-014, d-015, d-016, d-017; `2026-09-14-architecture-principles.md`.

## 0. The idea in one paragraph

An eve agent is already a folder whose names eve understands and nothing else (R §1.1). This contract
adds **no new runtime concepts**. It fixes three things on top of eve's grammar: (1) the *sections* of
the one always-on file, so a human can read any agent the same way; (2) one short, inert `README.md` per
agent that answers the owner's questions the prompt can't; (3) *where everything else lives* — and the
answer is almost always "an existing store": Issues for work, the ledger for decisions, Postgres for
runs, outputs and history, git for the definition. Authority comes from code and those stores, never
from one Markdown file outranking another, because no runtime implements that (R §Q2).

Tags: rules are normative unless marked `[PROPOSAL]` (needs owner approval before it binds) or
`[UNKNOWN]`.

---

## A. The agent filesystem contract

### A.1 Minimum viable agent (every agent and every declared subagent)

```
<agent-root>/                 apps/agent/agent/  or  …/subagents/<id>/
├── agent.ts                  model + description           (eve: required for subagents)
├── instructions.md           the always-on prompt, fixed sections (§B.1)
├── README.md                 human card, never loaded (§B.2)          ← the only new file
└── tools/<name>.ts           one capability per file (exists)
apps/agent/evals/<agent>/…    ≥1 routing eval per tool or subagent the model must choose
```

| File | Human question it answers | Why no existing store answers it |
|---|---|---|
| `agent.ts` `description` | "When does the parent hand work to this agent?" | eve requires it for subagents and shows it to the parent model (R §Q8) |
| `instructions.md` | "What does this agent believe its job is, and what will it refuse?" | It *is* the prompt; eve's single always-on slot (R §1.2) |
| `README.md` | "Who owns it, what can it change in the world, where do its outputs land, which gates stop it, how do I test and stop it?" | `instructions.md` costs tokens on every call and is model-facing; `GET /eve/v1/info` lists capabilities but not owner, side-effect destinations or gates (R §1.4, §4.3) |
| `tools/*.ts` | "What can it actually do?" | eve's tool slot; the description is the routing surface (R §1.2) |
| evals | "How do I know routing still works after an edit?" | eve's eval runner; d-014 §8 made real failures the eval cases |

### A.2 Optional slots — add only when the trigger holds

| Slot | Add when | Don't add when |
|---|---|---|
| `skills/<name>/SKILL.md` | a procedure is needed only for some requests, or is shared with Claude Code/engine (d-014 §6) | it applies to every request (→ instructions) or needs to *enforce* something (→ tool/approval) |
| `subagents/<id>/` | §C test passes | a skill, a tool, or an engine stage would do |
| `hooks/<slug>.ts` | audit/metrics/persisting events | you want to block something — eve hooks are observe-only (R §Q2) |
| `schedules/` (root only) | d-015's supervisor tick | any other clock (one dispatcher, d-015) |
| `sandbox/workspace/**` | the agent needs reference files to read with file tools | the data is in Postgres (expose a tool) |
| `instructions/` directory | `instructions.md` passes ~60 lines and splits cleanly by section | to separate "policy" from "identity" for its own sake — eve concatenates them anyway (R §Q1) |
| `memory/` | **not yet** — see §E | — |

### A.3 Forbidden in an agent folder

`tasks/`, `decisions/`, `history/`, `logs/`, `knowledge/`, `policies/`, `memory/*.md`, `AGENTS.md`-as-prompt.
eve ignores unknown files and warns on unknown directories (R §1.1), and each would fork an existing
truth (§G). `apps/agent/AGENTS.md`/`CLAUDE.md` stay where they are: they are eve's notes for the coding
agent that edits the app, not part of this contract (R §0).

---

## B. Markdown schemas

### B.1 `instructions.md`

**Owner:** human (owner). **Authority:** advisory text, system role, highest of the text sources.
**Lifecycle:** changes by PR; reaches *live* sessions on next deploy/dev reload (R §1.2).
**Loading:** every model call, verbatim — so **no frontmatter, no HTML comments, no history notes**.
**Mutation:** human-owned; an agent may only *propose* changes (§B.4). **Budget:** ≤ ~60 lines.

Required sections, in this order (stable content first helps prompt caching, R §1.2):

```md
# Identity          one or two sentences: who this is and for whom
# Objective         the outcome it serves (link the issue/decision id, not the reasoning)
# Routing           when to use which tool / subagent / skill — cross-tool priorities only;
                    the per-tool "what and when" lives in each tool's description
# Never             hard limits. Each line ends with its enforcement: (code: <file/approval>)
                    or (advisory). An advisory "never" for anything costly is a defect.
# Escalate          when to stop and ask the owner, and through which surface (§D)
# Sources of truth  one line each: work → GitHub Issues; decisions → ledger (via tool, if any);
                    outputs → content_assets; never invent a fact a tool can return
```

Optional: `# Tone` (only when the agent talks to people), `# Output` (only for subagents: the shape of
the result, mirroring the `outputSchema`).

### B.2 `README.md` (the human card)

**Owner:** human. **Authority:** none at runtime (eve never loads it, R §1.1); documentation authority for
people. **Loading:** never. **Mutation:** human-owned; updated in the same PR as any change it describes.
**Budget:** one screen.

```md
---
agent: creative-director            # directory name = eve id
parent: root                        # or the parent subagent id
owner: mbaneshi
status: draft | active | paused | retired
decisions: [d-014, d-017]           # ledger ids this agent implements
issue: 281                          # the issue that created or last reshaped it
---
## What it is for          two lines
## What it can change      every tool with a side effect → what it writes/spends/moves, and its gate
## Where outputs land      table/asset_type, path, or "returned to parent only"
## Human gates             which steps wait for the owner, on which surface (§D)
## How to inspect / test   eve info · GET /eve/v1/info · dashboard route · eval files
## How to stop it          the exact lever (§D "pause")
```

The frontmatter is parsed by nothing today; it is there so a later dashboard page (`Platform › Agent`,
#185) can list agents without a new table. `[PROPOSAL]` A `bun test` check that every tool named under
"What it can change" exists in `tools/` and vice versa, so the card can't silently drift.

### B.3 `SKILL.md`

Follows the Agent Skills standard as eve reads it (R §Q4): directory name = id; frontmatter
`description` (required, written as the *trigger*: "Use when …"), optional `license`, `metadata`
(string → string only — eve throws on anything else). Claude-Code-only fields are no-ops in eve; allowed,
but the body must not depend on them. **Owner:** human. **Loading:** description always, body on
`load_skill`. **Mutation:** proposal-only for agents. **Body rule:** tool-agnostic (no Claude Code tool
names, no host paths) when shared with eve. Source of truth: the repo's `skills/` (d-014 §6); `tokens.json`
inside a skill is *generated* (vendored by `scripts/sync.ts`).

### B.4 Mutation classes (applies to every file in this contract)

| Class | Who writes | What | Path to change |
|---|---|---|---|
| **human-owned** | owner (or Claude Code acting for the owner) | `agent.ts`, `instructions*`, `README.md`, `tools/`, `subagents/**`, `skills/`, `hooks/`, `schedules/`, `channels/`, evals, engine `prompts/*.md` and `recipes/` | issue → worktree → PR → merge |
| **agent-writable** | the agent at runtime, via its own tools only | `content.runs`, `content_assets` (with d-007 status, d-008 lineage), `chat.*`, sandbox `/workspace`, eve session state | the tool call itself; reversible by status (`superseded`/`defective`) |
| **proposal-only** | agent drafts, human decides | changes to any human-owned file; new eval cases; new decisions (ledger `proposed`); new issues | agent output → issue or PR draft; nothing applies until a human merges/locks |
| **generated** | scripts | `.eve/` build output, `skills/*/tokens.json`, `docs/sessions/*/assets.json` | regenerate; never hand-edit |

No agent gets a tool that writes a human-owned path. This is enforced today by structure (eve's file
tools reach only the isolated sandbox, R §Q10) and must stay so.

---

## C. Subagent contract

### C.1 Pick the lightest thing that works

| You need | Use | Test |
|---|---|---|
| one typed action | **tool** | a function could do it (MS Agent Framework rule, R §Q8) |
| a procedure some requests need | **skill** | same identity, same tools, just more instructions |
| fixed steps, gates, resumability, a document trail | **engine recipe stage** (`packages/preproduction`) | the order is known in advance (d-014: the engine is the spine) |
| a different role **and** a narrower tool surface **and** a conversational/exploratory loop the engine can't host | **declared eve subagent** | all three hold; otherwise one of the rows above |
| separate deployment, owner, or lifecycle | **independent agent** (another eve app via `defineRemoteAgent`/workspace peer) | none yet |

### C.2 What a declared subagent must have

1. `agent.ts` with a `description` written as the delegation trigger, an explicit `model` from
   `@reelwright/models` (d-016), and `defaultTools: false` — eve gives a subagent the *framework defaults*
   for any slot it doesn't author, never the root's choices (R §Q8; `eve/docs/subagents/index.mdx:175`).
2. `instructions.md` per §B.1, including `# Output`.
3. Its own narrow `tools/` — only what the role needs; no write tool for a reviewing role.
4. **Input:** a self-contained `message`. The child never sees the parent's history (R §Q8), so the
   parent passes ids (run id, asset ids, issue number), not prose summaries of them.
5. **Output:** a per-call `outputSchema` that mirrors an existing document kind when one exists
   (`packages/preproduction/kinds/*`), condensed (R §Q13: ~1–2k tokens), with paths/ids instead of
   images or long text.
6. **Persistence:** anything that must outlive the parent session is written by a tool to
   `content_assets` with `payload.parents` (d-008) — child sessions die with the parent (R §Q8).
7. **Prompt single-sourcing:** if the engine already hosts the role (research, references, storyboard,
   critique…), the subagent's prompt *is* the engine prompt (`instructions.ts` importing it) — never a
   copy. `[UNKNOWN]` whether eve can import it from `@reelwright/preproduction` (R §5) — spike first.
8. **Gates:** delegation is not an approval boundary (R §Q2). Side-effecting tools carry `approval` in
   the subagent's own `tools/`.
9. **README.md** per §B.2 and ≥1 eval with `t.calledSubagent(<id>)`.

---

## D. Human control model

| Verb | Definition (agent folder) | Running work (runs, outputs) | Conversation (eve session) |
|---|---|---|---|
| **inspect** | repo files; `eve info`; `GET /eve/v1/info` | dashboard Content › Runs (`content.runs` + `content_assets`); `run_status` | eve TUI / session stream; child streams via `subagent.called.data.childSessionId` |
| **edit** | PR (human-owned class) | `regenerate_stage` with a note; status → `superseded`/`defective` (d-007) | send a message; steer a child with its `agentId` |
| **approve / pick** | merge the PR | engine gates in dashboard / `just preprod` / CLI; Telegram later (d-015) | eve tool `approval` prompt (`input.requested`) — **none configured today** |
| **reject** | close the PR | regenerate, or mark `defective` | deny the approval (reason goes to the model) |
| **override** | ledger: new row that `supersedes` | owner's pick beats the critic; critic never approves (d-014 §5) | owner message beats instructions (AGENTS.md convention, R §Q2) |
| **pause / resume** | `README.md` `status: paused` + remove from parent routing (PR) | **not built** — supervisor `mode` (d-015 spec §5.5); today: don't advance | `session.waiting` parks; `task_cancel` stops a child |
| **delegate** | issue assigned to an agent/worker | `start_preproduction` / `advance_run` | parent → subagent tool call |

Rule: **every side effect that spends money, publishes, or touches a physical device has a human gate in
code** — an engine gate or a tool `approval`. Today `generate_image`, `synthesize_speech`,
`obs_start_recording`/`stop` have none (R §0). Fixing that is in §H "implement first".

---

## E. Storage boundary

| Store | Holds | Never holds |
|---|---|---|
| **Markdown/TS in git** (`apps/agent/agent/**`, `skills/`, `packages/preproduction/prompts`) | the agent *definition*: prompts, procedures, tools, recipes, evals | run data, decisions, tasks, memories |
| **Git docs** | decisions (`ledger.jsonl`), specs, session records (`docs/sessions/<id>/`, d-010), `HANDOFF.md` | operational rows |
| **GitHub** | work (Issues), review (PRs), RFCs (Discussions) | agent state |
| **Postgres/Supabase** | runs (`content.runs`), outputs + documents + critiques (`content_assets`, d-007/d-008), chat history, outbox/kv (d-015) | prompts or procedures |
| **`<data dir>/`** | media files (d-010) | anything not referenced by a `content_assets` row or a session record |
| **Next.js** | the control plane: reads the stores above, posts human decisions to the engine | its own copy of any truth |
| **eve runtime** | session history, `defineState`, parked children, workflow runs — all **disposable** | the only record of anything (d-015) |

Exceptions, each deliberate: (1) eve memory slots are deferred — a self-hosted provider would be a
Postgres-backed custom provider, and nothing needs it yet (R §Q3); (2) `ask_claude_code`'s in-process
session `Map` violates the eve-runtime row and is listed in §G.

---

## F. Worked example `[PROPOSAL]`: `creative-director`

**Scenario (real domain):** EP02 of the Persian Claude Code Shorts (d-017, "Claude Code از صفر تا agent"),
recorded once in Persian, repurposed into a Short, a LinkedIn/Instagram carousel and a dideeno.ir guide.

### F.1 Why this is a subagent at all

The engine already runs research → angles → brief → script → references → storyboard → critique
(`recipes/instagram_set.ts`). What it *can't* do is the open-ended part before a recipe starts: turning
"next episode?" into one idea with a series context, or explaining a critique and proposing which stage
to regenerate. That's a different role, needs fewer tools than the root, and is conversational — §C.1
passes for `creative-director` only. Its three helpers do **not** pass on their own: each maps to an
engine stage, so each takes its prompt from the engine (C.2 #7), or is not built.

### F.2 Tree

```
apps/agent/agent/subagents/creative-director/
├── agent.ts            description: "Use when the owner asks what to make next for a series,
│                       wants a content idea shaped before pre-production, or asks why a run's
│                       critique failed and what to redo." model: languageModel("orchestrator")
│                       for now — @reelwright/models has only `orchestrator` and `draft` jobs; a new
│                       job is a d-016 table change [UNKNOWN]
├── instructions.md     §B.1 sections; Objective cites d-017, d-014
├── README.md           §B.2 card; status: draft
├── tools/
│   ├── series_context.ts      read-only: content/series/<slug>/README.md + recent runs + content_assets for the series
│   ├── start_preproduction.ts re-export of the root tool (same file, no copy)
│   ├── run_status.ts          re-export
│   └── regenerate_stage.ts    re-export; approval: always()  (it spends claude-CLI time)
└── subagents/
    ├── researcher/   instructions.ts → engine prompts research.v1 + references.v1   tools: web search only
    ├── strategist/   instructions.ts → engine prompts angles.v1 + brief.v1          tools: none
    └── qa/           instructions.ts → engine prompt critique.v2 + skill brand-mbaneshi  tools: none
```

### F.3 Contracts in one table

| Agent | Input `message` carries | `outputSchema` (mirrors) | Writes | Gate |
|---|---|---|---|---|
| creative-director | owner request + series slug | — (talks to owner) | via `start_preproduction` → `content.runs` | owner confirms the idea before `start_preproduction` (engine `idea`/`angles` gate) |
| researcher | idea + angle + run id | `kinds/research` | nothing (returned) | none (read-only) |
| strategist | idea + research doc id | `kinds/angles` (4) then `kinds/brief` | nothing | owner picks the angle (engine gate) |
| qa | storyboard doc id + brief id | `kinds/critique` | nothing; the engine stores the critique | **never approves** (d-014 §5); owner approves at `critique` |

Outputs that must persist go through the engine, which writes `content_assets` with `payload.status` and
lineage — the subagents return, they don't store (C.2 #6).

### F.4 `instructions.md` (creative-director, abridged)

```md
# Identity
You are the creative director for Mehdi Baneshi's content. You shape ideas; the engine produces them.

# Objective
One strong idea per request, in a series' context. Current series: Persian Claude Code Shorts (d-017),
GEO from zero. Audience rules live in the brand skill.

# Routing
- "What next / shape this idea" → series_context, then propose ONE idea with hook + why now.
- Owner says go → start_preproduction. Never start a run without an explicit go.
- "Why did the critique fail / what to redo" → run_status, then qa with the doc ids; propose one
  regenerate_stage with the note.
- Need facts → researcher. Need angles → strategist.

# Never
- Approve a gate or pick for the owner. (code: this folder has no approve/pick tool and
  defaultTools is off, so no shell to reach the CLI. Engine-side "human-only picks" is still open,
  d-015 spec §9)
- Render, generate images or audio. (code: no such tools in this folder)
- Regenerate without the owner's yes. (code: regenerate_stage approval: always())

# Escalate
Any disagreement between qa and the owner: show both, ask. Never resolve it yourself.

# Sources of truth
Work → GitHub Issues. Decisions → ledger ids, cite don't restate. Outputs → content_assets via run_status.
```

### F.5 What this example is *not*

It does not add a new store, a new decision path, or a second copy of any prompt. If C.2 #7's import
spike fails, the helpers are dropped and `creative-director` calls `start_preproduction` /
`regenerate_stage` directly — the engine is still the specialist host (d-014 §7).

---

## G. Audit against the existing architecture

Default resolution: **reuse the existing truth, don't fork it.**

| # | Contradiction found | Where | Resolution in this spec |
|---|---|---|---|
| 1 | d-014 §7 "no duplicate eve subagents" vs a subagent tree for researcher/strategist/qa | ledger d-014; issue brief | §C.1 + C.2 #7: subagents only for roles the engine can't host; engine roles are single-sourced or not built (§F.5) |
| 2 | d-014 §7 "default shell/file/web tools disabled" — not implemented: no `defaultTools:false`, no `disableTool` files | `apps/agent/agent/agent.ts` | Implement first (§H). Contract rule: tools are opt-in |
| 3 | d-014 §6 "skills/ symlinked to Claude Code **and eve**" — eve supports a `skills/` slot, but our agent has none yet; only the engine inlines via `loadSkill()` | `packages/preproduction/skills.ts` | Keep `skills/` as the one source; eve mount via the open symlink-vs-extension spike `[UNKNOWN]` |
| 4 | Three task stores: GitHub Issues (work truth), `tasks.tasks` (`write_task`), `content.runs` | `tools/write_task.ts` | Issues = engineering/project work; runs = pipeline work; `tasks.tasks` scope needs an owner answer `[UNKNOWN]`. No agent `tasks/` folder |
| 5 | No `approval` on paid/physical tools; omitted approval = `never()` | `tools/generate_image.ts`, `synthesize_speech.ts`, `obs_*` | §D rule; implement first |
| 6 | `ask_claude_code` keeps Claude session ids in an in-process `Map` — lost on restart, violates d-015's "never only in eve" | `tools/ask_claude_code.ts:17` | Move to `chat.conversations` (already stores Backend A sessions) — separate issue |
| 7 | Root `instructions.md` stale: identity predates d-005; no routing for `generate_image`/`synthesize_speech` | `instructions.md:3`, tools list | Rewrite to §B.1 sections (implement first) |
| 8 | Architecture principles: "instructions.md is the **only** place that describes when to use which tool" vs eve: the tool `description` is the routing surface | principles §eve; R §1.2 | Refine: per-tool what/when → description; cross-tool priority → `# Routing`. Edit the principles doc in the same PR as the first implementation (owner rule: update spec on deliberate deviation) |
| 9 | Principles say the root runs `ollama/gemma4`; d-016 made AvalAI the default | principles §eve | Stale text; same PR as #8 |
| 10 | Lineage key: d-008 `payload.parents` vs engine documents' `payload.parentIds` | `packages/media/README.md:33-34` vs `packages/preproduction/store/db.ts:19` | Out of scope to fix here; subagents write through the engine, so no third name. File an issue |
| 11 | "Session" means two things: d-010 human work-session record vs eve runtime session | ledger d-010; eve docs | Vocabulary: *session record* (d-010) vs *eve session*. Neither replaces the other |
| 12 | Claude-Code-style `memory/MEMORY.md` would be a natural import, but eve reserves `memory/` for TS providers and `fileMemory` needs Blob/explicit backend | R §1.1, §Q3 | §A.3 forbids it; memory deferred (§E) |
| 13 | Pause has no surface (supervisor postponed) | d-015 spec §5.5 | §D lists it as a gap; not solved here |
| 14 | Engine picks/approvals aren't human-only in code: the live GEO Part 1 run had angle and script picked "by the agent, standing in for the owner" | `HANDOFF.md` 2026-10-02 afternoon; d-015 spec §9 Q3 | Agents get no approve/pick tool (§F.4); making the engine refuse non-owner picks stays d-015's open question |

No contradiction with d-007 (content_assets is the production record), d-010, d-012, d-013, d-016 or
d-017 was found; the spec routes all agent outputs into those existing records.

---

## H. Recommendation, open questions, risks, sequencing

### RECOMMENDATION

Adopt the contract as **eve's grammar + a sectioned `instructions.md` + an inert `README.md` card +
mutation classes + "reuse the existing truth" storage rules**. Do not add memory, task, decision or
policy files. Treat authority as code + records of truth, and make the missing *gates* the first real
work — they matter more to human control than any folder.

### OPEN QUESTIONS (owner)

1. `tasks.tasks`: personal to-dos (keep, separate scope) or retire in favour of Issues? (§G #4)
2. Approve the `README.md` card as the one new file, including its frontmatter? (§B.2)
3. Which tools get `approval: always()` vs `once()`: proposal — `generate_image`, `synthesize_speech`,
   `obs_start_recording` → `once()` per session; `regenerate_stage` → `always()`. (§D)
4. Build `creative-director` now, or keep §F as a reference until a second series needs it? (§F)

### RISKS

- **Card drift:** `README.md` goes stale against `tools/`. Mitigation: the `bun test` cross-check (§B.2).
- **eve churn:** 0.54.x preview; the discovery grammar or memory API can change (R preamble). Pin the
  version per contract revision; re-run the R §1.1 check on upgrade.
- **Prompt forking:** a subagent copies an engine prompt "just for now". Mitigation: C.2 #7 is a
  review rule; the import spike decides it.
- **Advisory "never":** a rule with no code behind it reads as safety but isn't (R §Q2). Mitigation: the
  `(code: …)/(advisory)` suffix makes it visible in review.
- **Instruction edits change live sessions** on deploy (R §1.2) — review `instructions.md` PRs as behaviour changes.

### WHAT TO IMPLEMENT FIRST (one small PR each, issue first)

1. Root hardening: `defaultTools: false` and re-add only what's used; `approval` on paid/physical tools (§G #2, #5).
2. Rewrite root `instructions.md` to §B.1 (§G #7) and add `apps/agent/agent/README.md`; fix the
   principles doc wording (§G #8, #9) in the same PR.
3. One routing eval per untested tool (today only `render_title_card`, `render_device_mockup` have one).
4. The two spikes, time-boxed: eve importing an engine prompt from `@reelwright/preproduction`; skills
   symlink vs workspace extension.

### WHAT NOT TO IMPLEMENT YET

- Any eve `memory/` slot or custom memory provider.
- `creative-director` and its helpers (§F) until spike 4 passes and the owner answers Q4.
- Per-agent `tasks/`, `decisions/`, `history/`, `policies/` folders — ever, unless a future spec shows a
  question no existing store answers.
- Agent tools that write repo files (self-modification stays proposal-only).
- A dashboard "Agent" page reading `README.md` frontmatter — wait for #185.
