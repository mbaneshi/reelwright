# Agent filesystem & Markdown contract — primary-source research

- **Issue:** #281
- **Date:** 2026-10-06
- **Status:** research basis for `2026-10-06-agent-filesystem-contract.md` (the normative spec)
- **Builds on, does not repeat:** `2026-10-02-eve-harness-engineering-research.md` (eve primitives, Part A),
  `2026-09-14-architecture-principles.md`, `2026-10-02-supervisor-tick-design.md` (d-015).

## How to read this

Every load-bearing claim carries one tag:

- `[SOURCE]` — read in a primary source. eve claims cite the **installed** package, eve **0.54.3**
  (`node_modules/.pnpm/eve@0.54.3_ai@7.0.99_zod@4.5.4_/node_modules/eve/`, shortened below to `eve/`),
  as `eve/docs/<file>:<line>` or `eve/dist/src/<file>` + function name (the dist is minified to one
  line, so a function name is the stable anchor). External claims cite a URL (fetched 2026-10-06).
  mytodo claims cite `path:line`.
- `[INFERENCE]` — my reasoning from sources; not stated by them.
- `[PROPOSAL]` — a recommendation, carried into the spec.
- `[UNKNOWN]` — not established; needs a spike or an owner answer.

eve is in preview and churns (`eve/CHANGELOG.md`; see harness research §Part A framing caveat).
Everything eve-specific here is true **for 0.54.3** only.

---

## 0. Baseline: the agent today

- `apps/agent/agent/` holds `agent.ts` (model = `languageModel("orchestrator")`, d-016), a 34-line
  `instructions.md`, `channels/eve.ts`, and 20 files in `tools/`. No `skills/`, `subagents/`, `hooks/`,
  `schedules/`, `memory/`, `sandbox/` `[SOURCE: ls apps/agent/agent]`.
- `instructions.md` has two sections, `# Identity` and `# Rules` (+ `## Content pre-production`)
  `[SOURCE: apps/agent/agent/instructions.md:1-34]`. Its identity line is stale ("backing the Tasks and Chat
  domains", :3) against d-005 (content coordinator), and it has no routing rule for `generate_image` or
  `synthesize_speech`, which exist as tools `[SOURCE]`.
- **No tool sets an `approval` policy** (`grep approval tools/*.ts` → only a description string in
  `start_preproduction.ts`). Omitted approval "behaves like `never()`" `[SOURCE: eve/docs/tools/human-in-the-loop.md:39]`.
  So paid calls (`generate_image`, `synthesize_speech`) and `obs_start_recording` run without a human
  gate inside eve. The only human gates in the system today are the pre-production engine's
  `approve`/`pick` gates `[SOURCE: packages/preproduction/recipes/instagram_set.ts]`.
- `defaultTools` is not set and no `disableTool()` file exists, so the root still gets eve's optional
  default tools (`bash`, `read_file`, `write_file`, `web_fetch`, `agent`, …) `[SOURCE: apps/agent/agent/agent.ts;
  eve/docs/concepts/built-in-tools.md:14]`. This contradicts d-014 §7 ("default shell/file/web tools disabled").
- `apps/agent/AGENTS.md` and `apps/agent/CLAUDE.md` (`@AGENTS.md`) are **eve's scaffold notes for the
  coding agent that edits the app**, written by `eve init` — not part of the runtime agent `[SOURCE:
  eve/dist/src/setup/scaffold/create/project.js, the "AGENTS.md" and "CLAUDE.md" template entries]`. No
  eve runtime source reads `AGENTS.md` `[SOURCE: grep over eve/dist/src finds it only in scaffold/CLI files]`.

---

## 1. What eve actually discovers and loads

### 1.1 The closed set of names (discovery grammar)

`classifyAgentRootEntry` in `eve/dist/src/discover/filesystem.js` is the whole contract for the agent
root `[SOURCE]`:

| Entry | Kind | Notes |
|---|---|---|
| `agent.{ts,js,…}` | config module | `defineAgent` |
| `instructions.md` / `instructions.{ts,…}` | instructions | not both (`discover/slot-collision`) |
| `instructions/` | instructions directory | non-recursive, `.md` + modules, alphabetical, after the root file |
| `system.md` / `system.ts` | deprecated alias of instructions | warning `discover/deprecated-system-slot` |
| `memory.{ts,…}` / `memory/` | memory slots | **modules only** — not both forms |
| `tools/`, `skills/`, `subagents/`, `hooks/`, `schedules/`, `channels/`, `connections/`, `extensions/`, `sandbox/`, `lib/`, `instrumentation/` | named slots | `channels/`, `schedules/` root-only |
| `.eve`, `.next`, `.output`, `.vercel`, `.devtools`, `node_modules` | ignored | generated |
| **any other directory** | `unknown` → warning `discover/unsupported-directory`: "Ignoring unsupported directory" | `createUnsupportedRootDirectoryDiagnostics` in `discover/grammar.js` |
| **any other file** (e.g. `README.md`, `CHARTER.md`, `AGENTS.md`) | `unknown` → **silently ignored** | no file-level diagnostic exists; only directories get one |

A declared subagent's directory uses the same grammar minus `channels/`, and `schedules/` is an
explicit error there (`classifyLocalSubagentEntry`) `[SOURCE]`.

Consequences:

- **A human-only Markdown file next to `instructions.md` is inert.** It is never compiled, never sent to
  the model `[SOURCE: classification above]`. That makes a per-agent README safe for humans and useless
  for steering `[INFERENCE]`.
- **`memory/` is reserved.** It must hold `defineMemory` modules; `.md` files inside are skipped
  (`discoverMemorySources` passes no Markdown lowerer) `[SOURCE: eve/dist/src/discover/memory.js]`. A
  Claude-Code-style `memory/MEMORY.md` would do nothing `[INFERENCE]`.
- **Invented directories (`tasks/`, `decisions/`, `knowledge/`, `policies/`) are ignored with a warning**
  `[SOURCE]`. They would be repo docs that happen to sit in the agent folder, not agent capability.

### 1.2 How each Markdown surface reaches the model

| Surface | When it enters context | Role | Source |
|---|---|---|---|
| `instructions.md` (+ `instructions/*.md`) | every model call, outside history | system | `eve/docs/instructions.mdx:51`, `:57-59` |
| `instructions.ts` with `role: "user"` | once, pinned in a new session's history | user | `eve/docs/instructions.mdx:53` |
| skill `description` | advertised next to `load_skill` | — | `eve/docs/skills.mdx:10` |
| skill body | appended to the active turn when the model calls `load_skill`; "never a new execution surface" | — | `eve/docs/skills.mdx:10`, `:18` |
| tool / subagent `description` + schema | every call (descriptor) | tool list | `eve/docs/tools/overview.mdx:29`; `eve/docs/subagents/index.mdx:64` |
| markdown schedule body | the prompt of a new task-mode session per fire | user | `eve/docs/schedules.mdx:34-57`, `:91-93` |
| memory recall | before each turn, attributed user-role messages, "never as system instructions" | user | `eve/docs/memory/overview.mdx:65` |
| `sandbox/workspace/**` | top-level entries listed; files read via tools | — | `eve/docs/sandbox.mdx:86-98` |

- **`instructions.md` is sent verbatim.** `lowerInstructionsMarkdown` wraps the raw file as
  `{content, role:"system"}`; unlike skills and schedules it parses **no frontmatter**, so YAML or HTML
  comments in it are prompt tokens on every call `[SOURCE: eve/dist/src/internal/helpers/markdown.js]`.
  Owner/metadata fields therefore don't belong in `instructions.md` `[INFERENCE]`.
- **Edits to system instructions reach live sessions** on the next deploy or dev generation; user-role
  instructions stay pinned `[SOURCE: eve/docs/instructions.mdx:51-53]`. Changing `instructions.md` is a
  real-time behaviour change for every open conversation `[INFERENCE]`.
- **Skill frontmatter:** `description` (required for packaged skills), `license`, string-only `metadata`;
  everything else is "accepted as a no-op"; the skill id is the directory name `[SOURCE: eve/docs/skills.mdx:52;
  harness research Part A §4]`.
- **Authored Markdown is data.** Code-capable frontmatter engines are disabled `[SOURCE: eve/docs/concepts/security-model.md:73-75]`.

### 1.3 Placement guidance eve gives itself

"Put information in the narrowest surface that needs it": permanent rules → system instructions;
optional procedures → skills; typed actions → tools; files → sandbox workspace; a specialist with
separate prompt and capabilities → subagent; cross-session facts → memory
`[SOURCE: eve/docs/concepts/context-control.md:6-19]`. "Keep this file to stable behavior such as identity,
tone, and standing rules" and "Keep instructions short and stable" `[SOURCE: eve/docs/instructions.mdx:16, :71]`.

### 1.4 Introspection a human can use without reading source

`eve info` lists the discovered surface and diagnostics `[SOURCE: eve/docs/getting-started.mdx:159]`.
`GET /eve/v1/info` returns the effective compiled agent: tools, instructions (ordered, with role),
memory slots, skills, channels, schedules, sandbox, hooks, subagents, shadowed/disabled sources
`[SOURCE: eve/docs/concepts/sessions-runs-and-streaming.md:280]`. This is the authoritative answer to
"what can this agent do right now?" — better than any hand-written inventory `[INFERENCE]`.

---

## 2. Research questions

### Q1. Instruction vs identity vs objectives vs policies

- eve has **one** always-on slot (instructions, optionally split into an `instructions/` directory) and
  no separate identity/objective/policy slots `[SOURCE: §1.1]`. Splitting is cosmetic: all system entries
  are concatenated in alphabetical order `[SOURCE: eve/docs/instructions.mdx:57-59]`.
- Claude Code likewise has no identity/policy file types; CLAUDE.md "instructions and rules", and
  enforced policy lives in **settings/permissions/hooks**, not Markdown `[SOURCE: https://code.claude.com/docs/en/memory
  "Claude treats them as context, not enforced configuration"; https://code.claude.com/docs/en/permissions
  "Permission rules are enforced by Claude Code, not by the model"]`.
- OpenAI Agents SDK splits *policy* out of the prompt into code: input/output/tool guardrails that
  raise tripwire exceptions `[SOURCE: https://openai.github.io/openai-agents-python/guardrails/]`.
- **Conclusion** `[INFERENCE]`: "identity", "objective" and "policy" are useful **sections** of one
  instruction file for a human reader; a *policy* that must hold is code (approval, tool absence, schema,
  DB constraint), and the Markdown sentence only explains it. `[PROPOSAL]` One `instructions.md` with
  fixed sections; every "Never" line names the code that enforces it, or is marked advisory.

### Q2. Authority hierarchy — validated, not assumed

The common assumption is "policy > identity > instructions > skills > memory > user". What the sources
actually implement:

| System | Markdown-to-Markdown precedence | What actually enforces | Source |
|---|---|---|---|
| eve | **None.** System instructions + loaded skill bodies + recalled memory are all just context; memory is user-role and should be told it is "untrusted data" | tool presence (static/dynamic), `approval` policies (run before `execute`), in-tool checks, `ctx.ask`; hooks are **observe-only**; delegation "by itself" is not an approval boundary | `eve/docs/memory/overview.mdx:65`; harness research §2.4; `eve/docs/subagents/index.mdx:216` |
| Claude Code memory | **None.** "All discovered files are concatenated into context rather than overriding each other"; if two conflict "Claude may pick one arbitrarily"; user vs project rules: "Neither set overrides the other" | settings precedence managed > CLI > local > project > user; permission rules deny → ask → allow, first match wins; a PreToolUse hook exit 2 blocks even an allow rule | https://code.claude.com/docs/en/memory ; https://code.claude.com/docs/en/settings ; https://code.claude.com/docs/en/permissions |
| Claude Agent SDK | "There is no hard precedence rule between levels; if instructions conflict, the outcome depends on how Claude interprets them. … state precedence explicitly in the more specific file" | hooks / permissions in code | https://code.claude.com/docs/en/agent-sdk/claude-code-features |
| AGENTS.md convention | "closest one takes precedence"; "explicit user chat prompts override everything" — a **convention for tool authors**, not a runtime | — | https://agents.md/ |
| OpenAI Agents SDK | — | guardrail tripwires halt execution | guardrails URL above |
| LangGraph | — | graph edges + `interrupt()` pause for a human; requires a checkpointer | https://docs.langchain.com/oss/python/langgraph/interrupts |

**Finding** `[SOURCE + INFERENCE]`: no surveyed runtime gives Markdown files *authority over each
other*. Position (later = closer, system vs user role) and explicit wording are the only levers inside
text. Real authority has exactly three kinds of carrier in our system:

1. **Code-enforced** — tool presence/absence, `approval`, engine gates, schema validation, DB constraints.
2. **Human records of truth** — `ledger.jsonl` (decisions), GitHub Issues (work), `content_assets`
   status (d-007). Agents read them through tools; they don't argue with them.
3. **Advisory text** — instructions, skills, memory, in that order of trust (system role, on-demand,
   untrusted user role) `[INFERENCE from the role table in §1.2]`.

`[PROPOSAL]` The spec states the hierarchy as *who can override what in practice* (owner > locked
ledger > code gates > instructions > skill > memory/model output), and requires every conflict between
text sources to be resolved by editing the text, never by declaring a precedence rule the runtime can't
honour.

### Q3. Context, knowledge, memory, state, history

Vocabulary that the sources agree on (CoALA, LangGraph, eve):

| Term | Definition (source) | eve home | mytodo home today |
|---|---|---|---|
| **Context** | what is in the model call now — "smallest set of high-signal tokens" (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents, 2025-09-29) | instructions + descriptors + history + loaded skills | — |
| **Working memory** | "active and readily available information … for the current decision cycle" (CoALA, arXiv 2309.02427) | `defineState` — per session, durable, never shared with subagents (`eve/docs/concepts/state.md`) | eve session; `ask_claude_code`'s in-process `Map` (`tools/ask_claude_code.ts:17`, not durable) |
| **Episodic** | "experience from earlier decision cycles" (CoALA) | memory slot / own DB | `content_assets` docs + critiques, `chat.messages`, `docs/sessions/*` (d-010) |
| **Semantic** | "knowledge about the world and itself" (CoALA) | memory slot / skills references | skills (`skills/brand-mbaneshi`), `content/series/*`, specs |
| **Procedural** | LLM weights + "explicit knowledge in agent code" (CoALA); in LangGraph "agent code, and agent's prompt" (https://docs.langchain.com/oss/python/concepts/memory) | instructions, skills, tools, subagents | `apps/agent/agent/**`, `packages/preproduction/prompts/*.md`, `skills/` |
| **State** (workflow) | checkpointed graph state per thread (https://docs.langchain.com/oss/python/langgraph/persistence) | `defineState`, workflow tools | `content.runs` (stage, status) |
| **History** | thread/session messages; OpenAI Sessions prepend stored items (https://openai.github.io/openai-agents-python/sessions/) | eve session store, compaction | eve sessions; `chat.messages` |

- eve **memory** needs a provider; the built-in `fileMemory()` stores one bounded document per scope in
  Vercel Blob, process-local memory under `eve dev`, and "Every other environment: Error asking you for
  an explicit backend" `[SOURCE: eve/docs/memory/file.md:73-81]`. Self-hosted mytodo would need a custom
  provider (`defineMemoryProvider` with `recall`/`capture`) on Postgres `[SOURCE: eve/docs/memory/custom-provider.md]`.
  `byPrincipal` scope is disabled for runtime principals, i.e. schedules `[SOURCE: harness research Part A §1.10]`.
- MemGPT: working context is "writeable only via MemGPT function calls"; long-term is "recall storage"
  and "archival storage" outside the window (arXiv 2310.08560) `[SOURCE]` — memory writes go through
  typed tools, not free-form file edits.
- Anthropic's long-running-agent harness bridges sessions with a progress file, a JSON feature list,
  git history and an init script, and prefers JSON because "the model is less likely to inappropriately
  change or overwrite JSON files compared to Markdown files" (2025-11-26,
  https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) `[SOURCE]`.
- **Conclusion** `[INFERENCE]`: mytodo already has a home for every kind except *agent-learned semantic
  memory*, and d-015 forbids parked eve sessions being the only record. `[PROPOSAL]` No eve memory slot
  yet; lessons become proposals (issue/PR to a skill or eval), state stays in Postgres.

### Q4. Skills

- Same progressive-disclosure model in eve and Claude Code: descriptions always, body on demand
  `[SOURCE: eve/docs/skills.mdx:6-10; https://code.claude.com/docs/en/skills]`. Claude Code: "Create a skill
  … when a section of CLAUDE.md has grown into a procedure rather than a fact" `[SOURCE]`.
- Portable frontmatter is the Agent Skills standard (`name`, `description`, `license`, `compatibility`,
  `metadata`, `allowed-tools`); eve honours only `description`, `license`, string `metadata`
  `[SOURCE: Claude Code skills page; eve/docs/skills.mdx:52]`.
- Skills are scoped per agent in eve; sharing across subagents is via a workspace extension
  `[SOURCE: eve/docs/subagents/index.mdx:190]`. A skill "adds instructions, never a new execution
  surface" — it cannot gate a tool `[SOURCE: eve/docs/skills.mdx:18]`.
- mytodo today: one versioned `skills/brand-mbaneshi/` (d-014 §6), consumed by the **engine** via
  `loadSkill()` inlining the body into a stage prompt `[SOURCE: packages/preproduction/skills.ts]`, and by
  Claude Code via symlink. eve's agent has **no** `skills/` directory, so the "symlinked to eve" half of
  d-014 §6 is unbuilt; the symlink-vs-extension spike is still open `[SOURCE: ls; harness research §4]` `[UNKNOWN]`.

### Q5. Tasks / work

- GitHub Issues are the work truth (`~/.claude/CLAUDE.md` "GitHub is the single source of truth"; issue #281 brief)
  `[SOURCE]`. Pipeline work items are `content.runs` rows `[SOURCE: packages/db/domains/content/schema.ts:41]`.
- eve's own task concepts are runtime-only: background-task receipts, `todo` default tool, `task_cancel`
  `[SOURCE: eve/docs/subagents/index.mdx:35, :66]`.
- Conflict: the agent's `write_task` writes `tasks.tasks` in Postgres (`tools/write_task.ts`), a third
  task store beside Issues and runs `[SOURCE]`. Whether `tasks.tasks` = the owner's personal to-dos (a
  different scope from engineering work) is not written down anywhere `[UNKNOWN]`.
- `[PROPOSAL]` No per-agent `tasks/` folder; an agent's work queue is a query over an existing store.

### Q6. Decisions

- `ledger.jsonl` rows with `status: proposed | locked`, `supersedes`, read by `prostat brief` (the
  Spine); drafting is AI, locking is human `[SOURCE: ledger.jsonl; prostat skill description]`.
- No surveyed framework has a decision store; ADR-style logs are a repo convention `[INFERENCE]`.
- `[PROPOSAL]` Agents never write decisions; they may cite ledger ids in output and propose a `proposed`
  row through the same human-gated path humans use.

### Q7. Handoffs

- OpenAI: a handoff is a tool (`transfer_to_<agent>`), the receiver becomes the active agent and sees
  the full history by default; agents-as-tools keep the manager in control "without transferring the
  conversation" `[SOURCE: https://openai.github.io/openai-agents-python/handoffs/, /multi_agent/]`.
- eve has **no** control-transferring handoff: every subagent is a tool, the parent keeps the
  conversation, the child sees only the `message` `[SOURCE: eve/docs/subagents/index.mdx:198]`.
  eve = agents-as-tools only `[INFERENCE]`.
- Human handoffs between sessions in this repo are `HANDOFF.md` + `docs/sessions/<id>/README.md` (d-010)
  `[SOURCE]`; Anthropic's harness uses a progress file + git log for the same job `[SOURCE: §Q3]`.

### Q8. Subagents

| | eve declared subagent | Claude Code subagent | OpenAI agent-as-tool |
|---|---|---|---|
| Definition | `subagents/<id>/agent.ts` (`description` **required**, compiler rejects without) + optional `instructions.md`, `tools/`, `skills/`, `hooks/`, `sandbox/`, `subagents/` | one `.md` with frontmatter (`name`, `description`, `tools`, `model`, `skills`, `memory`, …) | `Agent.as_tool()` |
| Sees parent history | No — "packs `message` with everything the child needs" | No conversation history; does get CLAUDE.md hierarchy | structured input only |
| Inherits | **Nothing** from root's authored slots; state fresh | tools unless restricted | — |
| Returns | durable background task: receipt `{status:"working", taskId, agentId}`, then a notification; optional per-call `outputSchema`; child parks and can be continued by `agentId` | "only the final summary" | tool output |
| Nesting | unlimited by the directory tree | 3 layers by default | — |
| Persistence | child sessions end when the parent session ends | optional `memory:` dir per subagent | — |

Sources: `eve/docs/subagents/index.mdx:35, :64, :150-161, :175-194, :198-216, :226-234`;
https://code.claude.com/docs/en/sub-agents ; OpenAI multi_agent URL.

- eve's own rule for splitting: "a different prompt or specialist role, a narrower tool surface, or its own
  runtime context. Don't reach for one when a skill would do." `[SOURCE: eve/docs/subagents/index.mdx:238]`.
  Microsoft Agent Framework: "If you can write a function to handle the task, do that instead of using an
  AI agent"; use a workflow when "the process has well-defined steps" `[SOURCE: https://learn.microsoft.com/en-us/agent-framework/overview/]`.
  Anthropic: "workflows … predefined code paths" vs agents that "dynamically direct their own processes";
  start with "the simplest solution possible" (2024-12-19, https://www.anthropic.com/engineering/building-effective-agents) `[SOURCE]`.
- Subagent results must be **persisted by a tool** to survive: the parent holds handles "only for its session
  lifetime" `[SOURCE: eve/docs/subagents/index.mdx:234]`.
- d-014 §7 locked "no duplicate eve subagents" — specialists are engine-hosted runners `[SOURCE: ledger d-014]`.

### Q9. Human-centredness

- Anthropic's agent principles (2025-08-04): humans "retain control over how their goals are pursued,
  particularly before high-stakes decisions"; approval before modifying systems; stop and redirect any
  time; transparency through visible plans/checklists
  (https://www.anthropic.com/news/our-framework-for-developing-safe-and-trustworthy-agents) `[SOURCE]`.
- LangGraph's HITL patterns: approve/reject, review-and-edit state, review tool calls, validate input
  `[SOURCE: interrupts URL]`. eve's equivalents: tool `approval`, `ctx.ask`, `session.waiting` parking "for
  seconds or days" `[SOURCE: eve/docs/tools/human-in-the-loop.md:1-12]`.
- Harness research Part B: ~93% of permission prompts get approved → keep gates few and meaningful
  `[SOURCE: 2026-10-02-eve-harness-engineering-research.md §1]`. d-014 §5 already fixed which gates
  approve vs notify `[SOURCE]`.
- Today's surfaces per control verb are mapped in the spec §D. Gaps `[SOURCE]`: no pause (supervisor not
  built, d-015 spec §5.5), no approval on paid/side-effecting eve tools (§0), no notification at gates.

### Q10. Filesystem vs Supabase; Q11. git vs fs vs DB

- eve sandbox `write_file` runs in the app runtime and proxies into an isolated `/workspace` with "no path
  back into the app runtime" `[SOURCE: eve/docs/concepts/security-model.md:15-30]`; default backend falls
  back to `just-bash`, a pure-JS interpreter `[SOURCE: eve/docs/sandbox.mdx:159-169]`. "Persist important
  artifacts outside the sandbox" `[SOURCE: harness research Part A §1.11]`. So the agent's filesystem is
  scratch, not a store `[INFERENCE]`.
- The agent **definition** is source code compiled into a manifest; module-backed instructions resolve at
  build time `[SOURCE: eve/docs/instructions.mdx:45]`. Git is therefore the natural version store for it
  (review, diff, revert) `[INFERENCE]`.
- Architecture principles: generic buckets with a discriminator; typed columns only under query pressure
  `[SOURCE: 2026-09-14-architecture-principles.md "Supabase/DB"]`; d-007 makes `content_assets` the production
  record; d-010 makes `docs/sessions/<id>/` the session record with media in `<data dir>/` `[SOURCE: ledger]`.
- Rule of thumb that falls out `[INFERENCE]`: *changes rarely + needs review → git Markdown/TS*;
  *changes per run + needs query → Postgres*; *needs discussion/assignment → GitHub*; *dies with the
  conversation → eve runtime*.

### Q12. Self-modification

- CoALA: updating procedural memory "is significantly riskier than writing to episodic or semantic
  memory, as it can easily introduce bugs or allow an agent to subvert its designers' intentions"
  `[SOURCE: arXiv 2309.02427 (HTML)]`. LangGraph documents prompt self-refinement via reflection as a
  procedural-memory technique `[SOURCE: memory concepts URL]` — possible, not advised for us.
- Structural fact: eve agents can't edit their own definition with default tools (sandbox is isolated),
  and edits only take effect after a rebuild/redeploy `[SOURCE: §1.2, Q10]`. An authored tool *could* write the
  repo — none does `[SOURCE: tools/*]`.
- Owner rule: no direct edits on `dev`; issue → worktree → PR → merge `[SOURCE: auto-memory
  feedback_no_direct_dev_edits]`. That is already a proposal-and-approval path `[INFERENCE]`.
- `[PROPOSAL]` four mutation classes (human-owned / agent-writable / proposal-only / generated) — spec §B.

### Q13. Loading policy

- eve fixes most of it: system instructions every call, descriptors every call, skills on demand, memory
  per turn, workspace files on request `[SOURCE: §1.2]`. Claude Code's guidance for the always-on file:
  "target under 200 lines … Longer files consume more context and reduce adherence" `[SOURCE: memory URL]`.
- Images in history are re-sent every call and dropped at compaction; pass file paths
  `[SOURCE: harness research Part A §1.4]`. Subagents should return condensed results (Anthropic: "typically
  1,000-2,000 tokens") `[SOURCE: context-engineering URL]`.
- `[PROPOSAL]` budget: `instructions.md` ≤ ~60 lines per agent; anything situational → skill; anything
  larger than a paragraph of data → tool result or workspace file.

---

## 3. What eve supports today vs convention elsewhere

| Concept | eve 0.54.3 (real) | Convention elsewhere | Use in mytodo? |
|---|---|---|---|
| Always-on instructions | `instructions.md` / `instructions/` (system role, verbatim, no frontmatter) | CLAUDE.md, AGENTS.md, `systemPrompt` | **Yes** — sectioned |
| Identity / policy files | none (one slot) | none in Claude Code either; policies = settings/guardrails | sections, not files |
| Authority between files | none | none (concatenation); AGENTS.md "closest wins" convention | don't pretend; enforce in code |
| Procedures on demand | `skills/` (SKILL.md, `load_skill`) | Agent Skills standard, Claude Code skills | **Yes**, d-014 §6 |
| Typed actions | `tools/<name>.ts`, `approval` | MCP tools, function tools | **Yes** (exists) |
| Subagents | `subagents/<id>/agent.ts` (+dir), agents-as-tools, background receipts, `outputSchema` | Claude Code `.claude/agents/*.md`; OpenAI handoffs + as_tool | only where §C of spec allows |
| Handoff (transfer control) | **not supported** | OpenAI handoffs | no |
| Workflow / deterministic pipeline | `defineWorkflowTool` + `ctx.agent` + `ctx.ask` | LangGraph graphs, MS Agent Framework workflows | engine is our workflow (d-014) |
| HITL pause/resume | `approval`, `ctx.ask`, `session.waiting` | LangGraph `interrupt()` + checkpointer | engine gates + (later) eve approvals |
| Cross-session memory | `memory/` **TS provider slots**; `fileMemory` needs Blob/explicit backend | Claude Code `MEMORY.md` auto memory, subagent `memory:` dirs, LangGraph Store, Letta archival | **not yet** |
| Session state | `defineState` (per session, durable) | LangGraph checkpointer, OpenAI Sessions | Postgres is truth (d-015) |
| Scheduled prompts | `schedules/*.md` (cron frontmatter, task mode, can't park) | cron | d-015 tick (handler form) |
| Observe hooks | `hooks/` — observe-only | Claude Code hooks **can block** | audit only |
| Human-only docs in agent dir | silently ignored files | README convention | **Yes**, `README.md` |
| Introspection | `eve info`, `GET /eve/v1/info` | `/context`, `/agents` in Claude Code | **Yes** — the "inspect" surface |
| Evals | `evals/**/*.eval.ts` (`calledTool`, `calledSubagent`, `loadedSkill`, `parked`) | — | **Yes**, per tool/subagent |

---

## 4. Findings that shape the spec

1. The contract should be **eve's grammar plus sections and ownership**, not new folders. Every invented
   folder is either ignored (files) or warned about (directories) by eve `[SOURCE §1.1]`.
2. **Authority lives in code and in the existing records of truth**, never in Markdown precedence `[Q2]`.
3. One new artifact earns its place: a short, inert, human-facing `README.md` per agent/subagent that
   answers "what is this, who owns it, what can it change, where do its outputs go, how do I stop or test
   it" — the questions neither `instructions.md` (prompt tokens, model-facing) nor `GET /eve/v1/info`
   (capabilities, not ownership or side-effect destinations) answers `[INFERENCE §1.1, §1.4]`.
4. Memory, tasks, decisions, history: **reuse** Postgres / Issues / ledger / sessions; no per-agent stores `[Q3, Q5, Q6]`.
5. Subagents are agents-as-tools with total isolation; d-014 §7 forbids duplicating engine specialists.
   Any eve subagent must either wrap a role the engine doesn't host or take its prompt from the engine's
   single source `[Q8]`.
6. The biggest real gaps are not files but **gates**: no `approval` on paid or physical side effects, default
   tools still on, no pause `[§0, Q9]`.

## 5. Open unknowns

- `[UNKNOWN]` Whether an eve `instructions.ts` (or skill) can import a prompt Markdown from a workspace
  package such as `@reelwright/preproduction` (needed to single-source engine role prompts). The docs reject
  "imports that escape the project package" for asset imports (harness research Part A §4); a normal ESM
  import of an exported string from a dependency is likely fine `[INFERENCE]`, unverified.
- `[UNKNOWN]` Symlink vs workspace extension for sharing `skills/` with eve (carried from d-014 §6 spike).
- `[UNKNOWN]` Scope of `tasks.tasks` vs GitHub Issues (owner).
- `[UNKNOWN]` Whether the eve system prompt that wraps authored instructions (framework text such as the
  `[Agents]` note explanation, `eve/docs/subagents/index.mdx:232`) changes ordering assumptions; the
  composition order beyond "root file, then sorted directory" isn't documented.
