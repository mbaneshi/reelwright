# Content studio as eve specialists — harness engineering research (RFC basis)

**Date:** 2026-10-02 · **Issue:** #170 · **Discussion:** the RFC thread linked from #170
**Sources:** Part A is eve 0.54.3's installed docs and source (`docs/<path>#<heading>`, `dist/src/...`). Part B is
23 first-party industry sources (Anthropic, OpenAI, Google ADK; URLs and dates in Part B). Part C is the mytodo
estate (file:line).
Tags in the parts: ✅ primary · 📄 secondary · ⚠ inference.

## 0. Why

The first "GEO from zero" carousel (#166/#167) failed on three things the owner named on 2026-10-02:
1. **Wrong tool for the job.** A tool was chosen by capability, not purpose (`poster-build` for a carousel story).
2. **Rendered before checking.** Expensive rendering came before cheap verification: no reference study, no text
   storyboard.
3. **Brand ignored.** It used the poster skill's built-in brands, not mbaneshi.ir (now `d-013`).

The goal is to make those mistakes **structurally impossible** in the agent, not merely remembered by one session.

## 1. What the research establishes

| Finding | Source | Consequence |
|---|---|---|
| eve has the four primitives needed: **tools** (description = how the model chooses), **skills** (load on demand, SKILL.md standard), **declared subagents** (own folder, own tools/skills/instructions/model/sandbox, typed results via `outputSchema`), and **workflow tools** (code-owned order, human waits) | A | Specialists can be *narrowed*: a researcher simply has no render tool |
| **eve hooks only observe; they cannot block a tool call** | A | Gates use the documented mechanisms: tools that are only exposed when a condition holds (re-evaluated before every model call), approval policies, and checks inside the tool against session state |
| Start with the simplest thing (workflow > agent; single agent before multi). **Multi-agent costs about 15× chat tokens** | B | Specialists only where a separate role earns its cost. The engine stays the deterministic spine |
| **Separate the critic from the maker.** Agents "skew positive" when grading themselves. The critic uses a rubric, is calibrated on scored examples, and looks at **screenshots of the real output** | B (Anthropic harness design, 2026-03-24; OpenAI image-evals cookbook) | A critic specialist with a rubric that gets the **render file path**, never self-review |
| **Put rules in the environment, not the prompt. Keep human gates few** (≈93% of permission prompts are approved) | B | The ladder is enforced by tool availability; only a few durable approval gates |
| **Evals from real failures,** 20–50 cases, graded on output | B | The weak GEO Part 1 carousel is regression case #1 |
| None of the three lessons is in code. The engine's runner set is a closed union (3 files to edit). Four brand sources still contradict `d-013`. Hashtag rules contradict each other (brand kernel 0, script kind ≥1, plan 8–11) | C | Prerequisites before specialists |
| The isolated claude backend allows web tools only, so it **can't see renders**. The Ollama backend is text-only, although gemma4 has vision | C | The critic needs an image-capable path |
| Subagents may use different models, but a conditionally available subagent needs string model ids, so not Ollama. The USD cost cap ignores Ollama (cap by tokens). Images are re-sent on every call and dropped at compaction | A | Pass renders as file paths; always-available specialists if they run on Ollama |
| eve's skill format matches Claude Code's (string `description` required; name from the directory). Bodies that call Claude Code tools don't port. The documented way to share is a workspace extension; symlinks are unverified | A | One skill source needs a spike before committing |
| eve docs contradict each other on whether declared subagents work inside the `Workflow` tool | A | A spike before depending on it. The engine-as-workflow-tool avoids the question |

## 2. Proposal (for discussion)

```
pre-production engine  =  the deterministic spine (registry-driven recipes, documents, gates, versions)
  stage runners (new "agent" runner type, registry not union):
   ├─ researcher    references    15–20 reference posts → patterns         tools: web, ig-fetch (no render)
   ├─ storyboarder  storyboard    hook + per-slide job/visual device/copy   skills: brand, ladder, hooks
   ├─ critic        critique      rubric scores (text, then the render)     flags only; never approves
   ├─ designer      render        wireframe → 1 slide → set                 render tools EXIST only after storyboard approved
   ├─ producer      generate      AI images/video last                      approval before any credit is spent
   └─ publisher     publish       Postiz (#157)                             always approval-gated; d-012 allowlist
shared skills: brand (tokens + DESIGN rules) · tool cards · cheap-verification ladder · hook formulas · rubric
data: content.tools (tool cards as rows, #113) · one brand token file (assets#28) · eval cases from real failures
```

**Engine-first, eve-second.** The engine hosts the specialists (deterministic, resumable, in the dashboard). eve
stays the conversational front door that starts and steers runs. Declaring the same roles as eve subagents is
optional (decision 7).

## 3. Decisions for the owner (the RFC's open questions)

1. **Brand token file home:** the website repo, `mbaneshi-assets/brand/`, or a mytodo package. Who resolves the
   stray "mint" colour?
2. **Carousel renderer of record:** a token-driven mode in `poster-build`, the capture-lake carousel
   (`scenario.json`), or a new package. Retire the rest.
3. **Brain per role:** the claude CLI (subscription; stronger, slower, sequential) vs local gemma4 (free; has
   vision). For example: claude for storyboarder and critic, gemma4 for drafts?
4. **One hashtag policy,** per platform if needed, encoded in the brand skill.
5. **Gate strictness:** which rungs are `approve` and which `notify`; reference study only for new formats?; do
   critic flags block or annotate?
6. **One skill source:** `~/.agents/skills` vs a versioned `skills/` in mytodo, shared with Claude Code and eve
   (a spike on symlinks vs an extension).
7. **eve's role:** engine-hosted specialists only, or eve subagents too.
8. **First slice:** the tool catalog (#113 half) first, or **storyboard + critic only** (text rungs; the cheapest
   proof of the ladder).

## 4. Recommended first slice (if the owner agrees)

Storyboard + critic, text only:
- add the `references` and `storyboard` kinds;
- add a rubric `critique` kind with the GEO Part 1 failure as eval case #1;
- add the brand skill, generated from the website tokens;
- turn the runner registry into a registry (no union).

Then re-run Part 1 through it and compare the storyboard against the failed carousel **before any render**.

---


---

## Part A — eve 0.54.3 primitives and their documented best practices

Research for issue #170 (content studio as eve specialists). Primary source: the installed docs at
`node_modules/.pnpm/eve@0.54.3_ai@7.0.99_zod@4.5.4_/node_modules/eve/docs/` (cited as `docs/<path>#<heading>`), plus
the package source under `.../eve/dist/src/` (cited as `dist/src/<path>`) and `CHANGELOG.md` where the docs are
silent. Every claim carries a citation. Where something is my inference rather than the docs' words, it is marked
**(inference)**.

Framing caveat: eve is in preview, so "the framework, APIs, documentation, and behavior may change before general
availability" (`docs/README.md#legal-and-safeguards`). The CHANGELOG shows real churn: `task_update` was removed in
0.54.1, `ctx.agent` simplified in 0.53.0, and `defineWorkspaceAgent` added in 0.54.3 (`CHANGELOG.md#0.54.1`, `#0.53.0`, `#0.54.3`).

---

### 0. Baseline: what mytodo's eve agent is today

- **Model:** the root runs `ollama("gemma4:26b")` via `ollama-ai-provider-v2`, with `modelContextWindowTokens: 262_144`
  hand-set because Ollama isn't in the Gateway catalog (`apps/agent/agent/agent.ts`). That's the documented
  escape hatch for unlisted models (`docs/agent-config.md#choose-the-model-dynamically`, the selection-object bullet;
  `dist/src/shared/agent-definition.d.ts`, `PublicAgentDefinition`).
- **Shape:** one flat root agent with 17 tools in `agent/tools/` and *all* routing rules in `agent/instructions.md`
  (a "router, not a reasoner"). It has no `skills/`, `subagents/`, `hooks/`, `memory/`, `schedules/`, or `sandbox/`
  (`apps/agent/agent/`).
- **Default tools are still on.** `defaultTools` isn't set to `false`, so the root also gets `bash`, `read_file`,
  `write_file`, `web_fetch`, `todo`, `ask_question`, `agent`, and `task_cancel`, plus `web_search` where the provider
  supports it (`docs/concepts/built-in-tools.md#default-tools`).
- **Delegation to Claude:** `ask_claude_code` spawns the `claude` CLI as an async-generator tool. It keeps
  Claude session continuity in an in-process `Map` (`apps/agent/agent/tools/ask_claude_code.ts`). That state isn't
  durable across restarts or replays (see §5, durability).
- **Pre-production:** `start_preproduction` / `advance_run` / `regenerate_stage` / `run_status` start a run in
  `@reelwright/preproduction` and shell out to a CLI (`spawnCli`). The orchestration runs outside eve's durable runtime
  (`apps/agent/agent/tools/start_preproduction.ts`).
- **Evals:** two deterministic routing evals (`evals/routing/*.eval.ts`) with no judge (`evals/evals.config.ts`).
- **Channel:** `eveChannel` with `[vercelOidc(), localDev(), placeholderAuth()]` (`agent/channels/eve.ts`). That's the
  scaffold default, which stays closed in production until it's replaced (`docs/concepts/security-model.md#auth-fails-closed`).

---

### 1. Primitive-by-primitive reference

#### Summary table

| Primitive | Directory | How the model sees it | Documented best practice |
|---|---|---|---|
| **Agent config** | `agent/agent.ts` (`defineAgent`) | Not seen; it sets the model, reasoning, compaction, limits, and `outputSchema` | `model` is required when the file exists. Prefer `session.started` for a dynamic model, because prompt caches are per model (`docs/agent-config.md#choose-the-model-dynamically`) |
| **Instructions** | `agent/instructions.md` / `.ts` / `instructions/` | System role: on every model call, outside history. User role: appended to history once | "Keep instructions short and stable"; long or situational procedures belong in skills (`docs/instructions.mdx#instructions-vs-skills`) |
| **Skills** | `agent/skills/<name>.md` or `<name>/SKILL.md` (+`references/ assets/ scripts/`) | Only the **description** is advertised. The body enters context when the model calls `load_skill` | "The description is a routing hint, not a label. Write it as the task that should trigger activation" (`docs/skills.mdx#how-loading-works`) |
| **Tools** | `agent/tools/<name>.ts` (`defineTool`) | Filename = tool name; `description` + `inputSchema`; result (or `toModelOutput` projection) | The description is "written for the model". Project rich output down with `toModelOutput`; make side effects idempotent or gate them (`docs/tools/overview.mdx#define-a-tool`, `#shape-what-the-model-sees-with-tomodeloutput`) |
| **Workflow tools** | `agent/tools/<name>.ts` (`defineWorkflowTool`, `"use workflow"`) | An ordinary tool name. The model sees one result, or a receipt if run in the background | Side effects go in `"use step"`; the body must be deterministic (`docs/tools/workflows.mdx#rules`) |
| **Built-in / opt-in tools** | Same slot (`agent/tools/bash.ts` …); `disableTool()` removes one | Advertised only when available for the session | "Disable, wrap, restrict, or require approval for any tool that can access the filesystem, network, shell, or sensitive data" (`docs/concepts/built-in-tools.md#connection_search`) |
| **Declared subagents** | `agent/subagents/<id>/agent.ts` (+ own instructions/tools/skills/hooks/sandbox/connections/subagents) | A tool named `<id>` with input `{message, agentId?, outputSchema?}` and the subagent's `description` | Split only for a different prompt/role, a narrower tool surface, or its own runtime context. "Don't reach for one when a skill would do" (`docs/subagents/index.mdx#when-to-split`) |
| **Built-in `agent`** | Framework default; `agent/tools/agent.ts` to disable | Tool `agent`, same input shape | Root-only copy of the root with a shared sandbox. "Give parallel children non-overlapping write scopes" (`docs/subagents/index.mdx#the-built-in-agent-tool`) |
| **`Workflow` (code mode)** | `agent/tools/workflow.ts` exporting `experimental_workflow({maxSubagents})` | Tool `Workflow`: the model writes JS whose only callable operations are subagents | Use it for fan-out, map-reduce, or dependent pipelines, not for one delegation (`dist/src/harness/workflow-tool-description.js`) |
| **Remote agents** | `agent/subagents/<id>.ts` (`defineRemoteAgent` / `defineWorkspaceAgent`) | Same as a declared subagent | The message must carry the full task (`docs/guides/remote-agents.md#calling-a-remote-agent`) |
| **Hooks** | `agent/hooks/<slug>.ts` (`defineHook`) | **Not seen.** Observe-only | Audit, metrics, persistence. Hooks are at-least-once (`docs/guides/hooks.md#persist-events-to-your-own-database`) |
| **Dynamic capabilities** | `defineDynamic` in any of model/subagent/tools/skills/instructions/connections | The resolved set for that session, turn, or step | Keep resolvers idempotent. Prefer session scope for cache stability (`docs/guides/dynamic-capabilities.md#events`, `#dynamic-instructions`) |
| **State** | `defineState(name, init)` from `eve/context` (module scope, e.g. `agent/lib/`) | Not seen directly; read and written by tools, hooks, and resolvers | Per-session working memory, never shared with subagents (`docs/concepts/state.md`) |
| **Memory** | `agent/memory.ts` or `agent/memory/<slot>.ts` (`defineMemory`) | Recalled as attributed **user-role** messages before each turn, plus provider tools `<slot>__<tool>` | Tell the model memory is untrusted data and what not to save (`docs/memory/overview.mdx#tell-the-model-how-to-use-memory`) |
| **Sandbox** | `agent/sandbox.ts` or `agent/sandbox/sandbox.ts` + `sandbox/workspace/**` | A workspace hint plus file/shell tools | "Do not paste a file tree or large working dataset into the prompt"; seed the workspace (`docs/concepts/context-control.md#put-runtime-files-in-the-workspace-not-the-prompt`) |
| **Connections** | `agent/connections/<name>.ts` (MCP / OpenAPI) | Discovered via `connection_search`, called as `<conn>__<tool>` | Least-privilege tokens; approval for mutating tools (`docs/connections/overview.mdx#per-connection-approval`) |
| **Schedules** | `agent/schedules/<name>.ts` / `.md` (root-only) | A prompt in a new task-mode session (markdown form) | Store cross-fire data outside session state (`docs/schedules.mdx#session-continuity`) |
| **Extensions** | Package with `extension/…`; mounted at `agent/extensions/<ns>.ts` | Contributions prefixed `<ns>__` | The way to share one skill across agents and subagents (`docs/skills.mdx#skills-are-scoped-per-agent`) |
| **Evals** | `evals/**/*.eval.ts` + `evals/evals.config.ts` (beside `agent/`) | n/a (they drive the real HTTP surface) | A few smoke evals; `eve eval --strict` in CI (`docs/evals/overview.mdx#a-good-baseline`) |
| **Channels** | `agent/channels/` (root-only) | n/a | Verify signatures; replace `placeholderAuth()` (`docs/concepts/security-model.md#pre-production-checklist`) |

#### 1.1 Agent config (`defineAgent`)
- **What:** one root agent assembled from `agent/`. `agent.ts` is optional; without it eve uses a default config.
  `model` is required when the file exists (`docs/agent-config.md#set-the-model`).
- **Model input forms:**
  - a Gateway id string, or a provider-authored `LanguageModel` such as `anthropic(...)` or, here, `ollama(...)`;
  - a direct-provider model "remains a runtime entry" (`docs/agent-config.md#set-the-model`).
- **Fields:**
  - `reasoning` (`provider-default`…`xhigh`);
  - `modelOptions`;
  - `compaction.thresholdPercent` (default 0.9);
  - `limits`;
  - `outputSchema`;
  - `defaultTools`;
  - `build.externalDependencies`;
  - `experimental.workflow.{world, modelCallsPerStep, retention}`;
  - `description`, which is required on subagents.

  Sources: `docs/agent-config.md#other-definedagent-fields`, `docs/concepts/built-in-tools.md#disable-optional-default-tools`.
- **Compaction model override:** `compaction.model` and `compaction.modelContextWindowTokens` let summaries run on
  a different model than the turn model (`dist/src/shared/agent-definition.d.ts`, `PublicAgentCompactionDefinition`).
  The docs only say "the summary uses the active turn model unless you override it" (`docs/concepts/default-harness.md#compaction`).
- **Limits:**
  - **Per-session caps:** `maxInputTokensPerSession` (root default 40M), `maxOutputTokensPerSession`,
    `maxTokenCostUsdPerSession`, and `sessionTimeoutMs` (default 30 days). Crossing a cap pauses the session with an
    Approve/Stop continuation prompt.
  - **Task-mode sessions** (schedules, and delegated runs without input proxying) fail instead, with
    `SESSION_TOKEN_LIMIT_REACHED` or `SESSION_TOKEN_COST_LIMIT_REACHED`.
  - **Children** get an even split of the parent's remaining quota (`docs/agent-config.md#runtime-limits`).

#### 1.2 Instructions
- **System vs user role:**
  - System-role instructions sit outside history and go on every call. Existing sessions pick up newly deployed
    system instructions.
  - User-role instructions are appended to a new session's history once and stay pinned there
    (`docs/instructions.mdx#system-and-user-roles`).
- **Directory form:** `agent/instructions/` composes `.md` and `.ts` entries alphabetically, after the root file
  (`docs/instructions.mdx#split-instructions-across-a-directory`).
- **Do:** keep the file "to stable behavior such as identity, tone, and standing rules"
  (`docs/instructions.mdx#author-instructions`). Put stable system content before frequently changing context so the
  provider can reuse the prompt prefix (`docs/instructions.mdx#history-controls-and-prompt-caching`).
- **Don't:**
  - put long or situational procedures here; they belong in skills (`docs/instructions.mdx#instructions-vs-skills`);
  - expect instructions to run code at runtime: "Static instructions never run code at runtime… reach for a tool"
    (`ibid.`).
- **Dynamic instructions:** resolvers run at `session.started` / `turn.started` only. A user-role result appends to
  history each time it's returned; there's no deduplication (`docs/guides/dynamic-capabilities.md#dynamic-instructions`).

#### 1.3 Skills
- **What it is:** a model-loadable procedure following the `SKILL.md` convention, using progressive disclosure.
  "a skill authored against that standard ports over as-is" (`docs/skills.mdx`, intro).
- **Lifecycle:**
  - eve advertises each description alongside the framework `load_skill` tool. On a match, the model calls
    `load_skill` and the body is appended to the active turn's context (`docs/skills.mdx#how-loading-works`).
  - Static skills need no sandbox. Supporting files live at `$HOME/.agents/skills/<skill>/` inside the sandbox, and
    sibling references resolve relative to that `SKILL.md` (`ibid.`).
  - Tools and hooks read packaged files via `ctx.getSkill(id).file(path)` (`docs/skills.mdx#read-skill-files-at-runtime`).
- **Routing:**
  - "Write it as the task that should trigger activation" (`docs/skills.mdx#how-loading-works`).
  - A flat `.md` with no `description` falls back to its first body line, which is "a weak routing hint"
    (`docs/skills.mdx#markdown-vs-defineskill`).
- **Limits:**
  - "Loading a skill adds instructions, never a new execution surface. Tools stay visible whether a skill is loaded or
    not" (`docs/skills.mdx#how-loading-works`). So a skill can't gate a tool **(inference: gating must come from §2.4
    mechanisms)**.
  - Skills are scoped per agent: a subagent's skills are invisible to the root and vice versa. Share them through a
    workspace extension (`docs/skills.mdx#skills-are-scoped-per-agent`).
- **Dynamic skills** resolve on `session.started` / `turn.started` and can serve per-principal playbooks
  (`docs/guides/dynamic-capabilities.md#dynamic-skills`).
- **Community skills:** `eve registry search … --registry @skills` / `eve add @skills/...`. Review the source first
  (`docs/skills.mdx#find-and-install-community-skills`).

#### 1.4 Tools
- **What it is:** a typed action in code you control. It runs **in the app runtime** with full `process.env`, not in
  the sandbox (`docs/tools/overview.mdx`, intro).
- **Required parts:**
  - the filename, which becomes the tool name;
  - `description`, "what the tool does, written for the model";
  - `inputSchema` (Zod / Standard Schema / JSON Schema);
  - `execute(input, ctx)`.

  `outputSchema` is optional (`docs/tools/overview.mdx#define-a-tool`).
- **How the model sees it:** descriptors first. "only what it actually calls gets executed"
  (`docs/tools/overview.mdx#the-ctx-parameter`). `toModelOutput` lets the model see a summary while channels and hooks
  get the full output (`docs/tools/overview.mdx#shape-what-the-model-sees-with-tomodeloutput`).
- **Presentation:** `label.start/delta/complete` changes only the activity UI, never model input
  (`docs/tools/overview.mdx#label-tool-activity`).
- **Streaming:**
  - With `defineTool`, an async generator's earlier yields are `action.partial` snapshots; only the final yield is the
    result (`docs/tools/overview.mdx#stream-preliminary-tool-results`).
  - With a workflow tool, the explicit `return` is the result (`docs/tools/overview.mdx#yield-and-return`).
- **Images:**
  - `toolOutput.content([...toolOutputPart.file(base64, {mediaType})])` sends pixels to a vision model.
  - Image payloads persist in history and are re-sent on every later call; eve warns above 3 MiB.
  - Compaction drops them to a stub. "if the agent may need an artifact again later, write it to the sandbox and
    return its path" (`docs/tools/overview.mdx#send-images-to-the-model-with-content-parts`).
- **Errors:** a throw becomes a tool error to the model. There's no automatic retry policy, so handle retries inside
  the tool (`docs/tools/overview.mdx#when-a-tool-throws`).
- **Don't:**
  - return secrets or unbounded sensitive content (`docs/tools/overview.mdx#send-images-to-the-model-with-content-parts`);
  - rely on step completion to protect writes. Use an idempotency key, an operation record, or approval, in that order
    (`docs/tools/overview.mdx#when-a-tool-throws`).

#### 1.5 Workflow tools (`defineWorkflowTool`)
- **What it is:** each call is a durable Workflow run. The `"use workflow"` body can `await` `ctx.ask` (a human),
  `createWebhook`, `createHook`, or `sleep` without holding compute (`docs/tools/workflows.mdx#how-suspension-works`).
- **Rules:**
  - Side effects, clocks, randomness, and `process.env` go in `"use step"` functions; the body is replayed and must be
    deterministic.
  - Static tools only (not usable from `defineDynamic`).
  - `getSandbox` / `getSkill` are unavailable in the body (`docs/tools/workflows.mdx#rules`).
- **`ctx.agent(name, {message, outputSchema})`** calls a visible subagent and *waits* for its typed result. Calls get
  replay-stable identities, including parallel ones (`docs/tools/workflows.mdx#delegate-work-ctxagent`).
- **`ctx.ask`** publishes `input.requested` and can be raced against `sleep` for deadlines and escalation. "A
  response never steers" (`docs/tools/workflows.mdx#ask-a-human-ctxask`).
- **Execution modes:** default (the model waits for the result) or `execution: "background"` (receipt, then a task
  notification; `yield task.postMessage()` pings the parent) (`docs/tools/workflows.mdx#wait-or-run-in-the-background`).
- **Sharp edges:**
  - **Dispatch:** dispatch can be retried, so "both may execute"; use an application idempotency key.
  - **Versioning:** the workflow id derives from module path and function name, so renaming or moving it creates a new
    workflow, and in-flight runs need the old code (`docs/tools/workflows.mdx#semantics`).
  - **Cancellation:** a body parked on a hook or `sleep` doesn't observe the abort signal
    (`docs/tools/workflows.mdx#cancel-and-clean-up-ctxabortsignal`).

#### 1.6 Declared subagents
- **What it is:** `agent/subagents/<id>/agent.ts` using the same `defineAgent`. `description` is required, and the
  compiler rejects a subagent without one (`docs/subagents/index.mdx#declared-subagents`).
- **Directory:**
  - `agent.ts` (required);
  - optional `instructions.md`, `tools/`, `extensions/`, `skills/`, `sandbox/`, and `subagents/`
    (`docs/subagents/index.mdx#conditional-availability`, "Minimum files");
  - also `connections/`, `hooks/`, and `lib/` (`docs/getting-started.mdx#local-subagents`);
  - its own memory slots (`docs/memory/overview.mdx#declare-slots`).
- **Isolation:**
  - "A declared subagent inherits nothing from the root's authored slots."
  - Instructions, tools, connections, skills, sandbox, hooks, and extensions are all its own. State is fresh; channels
    and schedules are root-only (`docs/subagents/index.mdx#the-isolation-boundary`, table).
  - The sandbox can be shared deliberately with `defineSandbox(({parent}) => parent.sandbox)`
    (`docs/sandbox.mdx#sharing-a-parents-sandbox`).
- **How the parent sees it:** a tool named after the directory, taking `{message, agentId?, outputSchema?}`. "The
  parent packs `message` with everything the child needs, since the child never sees the parent's history." Names
  collide with tool names, and collisions are rejected at build time (`docs/subagents/index.mdx#what-the-parent-sees`).
- **Lifecycle:**
  - Always a durable **background task**: `{status:"working", taskId, agentId}`, then notifications
    (`docs/subagents/index.mdx#declared-subagents`).
  - The child parks after answering and can be continued or steered with `agentId`. An `[Agents]` note lists parked
    children (`docs/subagents/index.mdx#agent-messaging`).
  - Overlapping tasks form a **cohort**, and successful results are delivered together once the cohort settles
    (`docs/subagents/index.mdx#completion-batching`).
- **Nesting:** no depth limit beyond the directory tree (`docs/subagents/index.mdx#what-the-parent-sees`).
- **Retries:** up to 3 fresh model-call attempts on transient provider errors (`ibid.`).
- **Do / don't:**
  - "Do not rely on subagent delegation by itself as an approval boundary" (`docs/subagents/index.mdx#what-the-parent-sees`).
  - "Do not include sensitive data in a subagent request unless that child… [is] appropriate for that data"
    (`docs/subagents/index.mdx#the-built-in-agent-tool`).

#### 1.7 Hooks
- **What it is:** stream-event subscribers (`session.started`, `turn.completed`, `message.completed`,
  `action.partial`, `action.result`, `*`). **"Handlers are observe-only. They cannot inject model context."**
  (`docs/guides/hooks.md#define-a-hook`).
- **Ordering:** hooks run *after* the event is durably recorded. Return values are ignored
  (`docs/guides/hooks.md#execution-order`).
- **Failure:** a thrown handler surfaces as `turn.failed`. In a conversation session, a throw in `turn.started` or the
  first `step.started` ends the turn with `session.waiting` (`docs/guides/hooks.md#what-happens-when-a-hook-throws`).
- **Scope:** subagent hooks fire only in the subagent scope, and parent hooks don't fire for subagent turns
  (`docs/guides/hooks.md#subagent-isolation`).
- **Guidance:** hooks are at-least-once. Key once-per-turn side effects on `turnId`/`stepIndex`/`sequence`, and stored
  content on `meta.id` (`docs/guides/hooks.md#persist-events-to-your-own-database`).
- **Typed results:** `toolResultFrom(event.data.result, toolDef)` gives typed tool results in hooks
  (`docs/guides/hooks.md#narrowing-tool-results`).

#### 1.8 Dynamic capabilities (`defineDynamic`)
- **Slots:** model, subagents, connections, tools, skills, instructions (`docs/guides/dynamic-capabilities.md`, intro).
- **Events:**
  - `session.started`, `turn.started`, and `step.started`. `step.started` is for tools and models only; not for
    subagents, skills, or instructions.
  - "The tool loop reads the current set right before each model call, so a mid-turn update is visible on the next
    call" (`docs/guides/dynamic-capabilities.md#execution-order`).
- **Conflicts:** a dynamic capability overrides a same-named authored one; two dynamic ones emitting the same name
  throw (`docs/guides/dynamic-capabilities.md#conflicts`).
- **Dynamic subagents:**
  - Return `defineAgent(...)` or `null`. eve re-checks availability before dispatch (`SUBAGENT_UNAVAILABLE`).
  - "Treat conditional availability as capability composition, not as the only authorization boundary"
    (`docs/guides/dynamic-capabilities.md#dynamic-subagents`).
- **Replayable callbacks:** closure values must be JSON-serializable, and callbacks must be inline in an authored
  module (`docs/guides/dynamic-capabilities.md#author-replayable-callbacks`).

#### 1.9 State (`defineState`)
- Typed, named, durable per-session slot with `get()` / `update(fn)`. It survives crashes and redeploys
  (`docs/concepts/state.md`).
- Declare it at module scope. Using it outside tools, hooks, or framework-managed code throws (`ibid.`).
- **Never shared with subagents**, of either kind (`docs/concepts/state.md#state-is-never-shared-with-subagents`).
- It's short-term memory that "lives and dies with the session". Use memory for anything cross-session
  (`docs/concepts/state.md#state-vs-connection-side-storage`).
- Example gate pattern: a tool reads state and throws when a budget is exhausted (`docs/concepts/state.md`, the
  `spend.ts` example).

#### 1.10 Memory (`defineMemory`)
- **What it is:** slot = provider + scope + namespace. eve owns *when* recall and capture run (`turn.started` /
  `turn.completed`, plus around compaction); the provider owns storage and retrieval
  (`docs/memory/overview.mdx#how-a-memory-slot-works`).
- **How the model sees it:** recalled content enters context as attributed **user-role** messages, "never as system
  instructions", plus provider tools named `<slot>__<tool>` (`ibid.`).
- **Built-in provider:** `fileMemory()` keeps one bounded document per scope, with model-driven
  `save_memory`/`remove_memory`, a 4,000-character recall cap, 2 KB per entry, and 64 KB per document. It has no
  automatic capture (`docs/memory/file.md#how-it-behaves`).
- **Scope:**
  - Scope must come from trusted auth/channel context, never model input. `null` disables the slot
    (`docs/memory/overview.mdx#scope`).
  - `byPrincipal` **disables memory for anonymous and runtime principals** (`ibid.`). Scheduled sessions run as the
    runtime app principal (`docs/guides/session-context.md#ctxsession`).
- **Do:** state in instructions that memory is untrusted and what never to save
  (`docs/memory/overview.mdx#tell-the-model-how-to-use-memory`).

#### 1.11 Sandbox
- **What it is:** one per agent, rooted at `/workspace`. Only shell commands run there; even `bash`/`read_file`/
  `write_file` live in the app runtime and proxy in. There are no secrets in the sandbox
  (`docs/concepts/security-model.md#trust-boundaries`).
- **Backends:** `defaultBackend()` picks Vercel → Docker → microsandbox → just-bash (`docs/sandbox.mdx#backends`).
- **Seeding:** `agent/sandbox/workspace/**` is mirrored into `/workspace`, and top-level entries are listed to the
  model automatically (`docs/sandbox.mdx#seeding-workspace`).
- **Hooks:** `bootstrap` is template-scoped; `onSession` runs per session (`docs/sandbox.mdx#lifecycle`).
- **Network:**
  - Default egress is `allow-all`. Use `deny-all` or an allow-list for sensitive work.
  - Enforce the security baseline on the backend factory, because a provider-loss replacement doesn't rerun
    `onSession` (`docs/sandbox.mdx#network-policy`).
- **Persistence:** "Persist important artifacts outside the sandbox" (`docs/sandbox.mdx#lifecycle`).

#### 1.12 Connections, schedules, extensions, channels (brief)
- **Connections:**
  - The model never sees URLs or credentials; it uses `connection_search`, then `<conn>__<tool>`.
  - `approval: once()` puts every tool on a connection behind a human (`docs/connections/overview.mdx`, intro and
    `#per-connection-approval`).
  - A user-scoped auth in a schedule fails with `principal_required` (`docs/connections/overview.mdx#choose-app-vs-user-auth`).
- **Schedules:**
  - Root-only. Each provides `cron` plus `markdown` (task mode, which **cannot park** for a human or OAuth) or `run`
    (handler, can park, delivers via `to(channel).send`).
  - "`eve dev` never fires schedules on their cron cadence"; use `POST /eve/v1/dev/schedules/:id`.
  - Every fire starts a new session (`docs/schedules.mdx`, §§ Markdown form, Handler form, Session continuity, Trigger
    a schedule while iterating).
  - Dynamic schedules use one minute-cron dispatcher plus CRUD tools over your own table
    (`docs/patterns/dynamic-scheduling.md`).
- **Extensions:**
  - They package tools, skills, subagents, hooks, schedules, and instruction fragments, prefixed by the mount
    namespace.
  - "Hooks and instruction fragments are additive, so they cannot be replaced."
  - Workspace (monorepo) extensions are the documented way to share a skill between agents and subagents
    (`docs/extensions.md#use-an-extension-in-a-workspace`, `#override-a-contribution`).

---

### 2. Composing primitives into a multi-specialist workflow

#### 2.1 Context placement (the docs' own layout)
`docs/concepts/context-control.md#recommended-context-layout` gives the canonical mapping:
- permanent rules → system instructions;
- optional procedures → skills;
- typed actions → tools;
- files → the sandbox workspace;
- "a specialist with a separate prompt and capabilities" → a subagent (the parent sees "a receipt followed by
  background task notifications");
- caller-varying capabilities → `defineDynamic`;
- cross-session facts → memory.

The guiding sentence: "put information in the narrowest surface that needs it" (`ibid.`, intro).

#### 2.2 Declared subagents vs built-in `agent` vs `Workflow` vs workflow tools

| Mechanism | Who decides the shape | Tools / skills | Blocking? | Use when |
|---|---|---|---|---|
| Built-in `agent` | Model | Inherits the root's (minus `agent`/`Workflow`); **shares the root's sandbox** | Background | Parallel copies of the same agent on split work (`docs/subagents/index.mdx#the-built-in-agent-tool`) |
| Declared subagent | Model picks it; the author defines it | **Only its own**: narrowed tools, own skills, hooks, instructions, sandbox, model | Background (receipt + notification) | A distinct role, narrower tool surface, or own context (`docs/subagents/index.mdx#when-to-split`) |
| `Workflow` (`experimental_workflow`) | **Model writes JS** | Inside, only subagents: "no filesystem, network, shell, or other tools". Default budget 100 calls | One durable step | Fan-out or map-reduce over runtime data, dependent pipelines, deterministic aggregation (`dist/src/harness/workflow-tool-description.js`; `dist/src/tools/workflow.d.ts`) |
| `defineWorkflowTool` + `ctx.agent` | **Author writes the code** | Calls any visible subagent with a typed `outputSchema`; can `ctx.ask` a human, sleep, wait on webhooks | Waits (default) or background | A deterministic, code-owned pipeline with human gates and durable waits (`docs/tools/workflows.mdx#delegate-work-ctxagent`) |

Notes:
- **Root-only:** `agent` and `Workflow` are root-only. Children "receive neither `Workflow` nor the built-in
  `agent`" but can call their own declared subagents (`docs/subagents/index.mdx#what-the-parent-sees`).
- **Doc inconsistency:** `docs/subagents/index.mdx#what-the-parent-sees` says "Background subagents… are not available
  inside a model-authored `Workflow` program". But the Workflow tool's own runtime description says "Declared
  subagents use the same API — e.g. `tools.<name>(...)`" (`dist/src/harness/workflow-tool-description.js`), and
  `docs/guides/dynamic-capabilities.md#dynamic-subagents` says background subagents "are not exposed inside the
  model-authored `Workflow` tool". **(inference)** Verify with a spike before depending on Workflow to call declared
  specialists. `ctx.agent` in a `defineWorkflowTool` is the documented, stable path.

#### 2.3 Structured returns (`outputSchema`)
- **Per call:** every subagent tool accepts `outputSchema` per call. "the child remains available for follow-up
  messages afterward" (`docs/subagents/index.mdx#what-the-parent-sees`).
- **Agent-level:** `defineAgent({ outputSchema })` is the "structured return type for function-like invocations such
  as a subagent turn, schedule, or remote job. Ordinary interactive turns ignore it unless the client supplies a
  per-message schema" (`docs/agent-config.md#other-definedagent-fields`).
- **Typed results in workflow tools:** `ctx.agent(..., {outputSchema})` infers the result type
  (`docs/tools/workflows.mdx#delegate-work-ctxagent`).
- **Client side:** the runtime makes the model satisfy the schema before the turn settles and emits
  `result.completed`. The server is authoritative for validation (`docs/guides/client/output-schema.mdx`).
- **Evals:** `turn.outputEquals` / `.outputMatches(schema)` (`docs/evals/assertions.mdx#scoped-assertions`).

#### 2.4 Gates and guardrails: can a hook block a tool call until a condition holds?
**No.** Hooks are "observe-only" and "cannot inject model context". They fire after the event is recorded, and their
return values are ignored (`docs/guides/hooks.md#define-a-hook`, `#execution-order`). A hook *can* throw, but that
fails the whole turn (`turn.failed`) rather than vetoing one call (`docs/guides/hooks.md#what-happens-when-a-hook-throws`).
That's a blunt instrument, not a gate.

The documented gate mechanisms, from strongest to softest:
1. **Capability absence via dynamic tools/subagents at `step.started` / `turn.started`.** Return the tool (or
   subagent) only when a condition holds; the set is re-read before every model call
   (`docs/guides/dynamic-capabilities.md#execution-order`, `#events`). Resolvers can read session state
   (`docs/concepts/state.md#what-to-read-next`: "Read state inside dynamic resolvers"). eve re-checks subagent
   availability at dispatch (`SUBAGENT_UNAVAILABLE`) (`docs/guides/dynamic-capabilities.md#dynamic-subagents`).
2. **Approval policies on the tool.** `approval: (ctx) => …` receives the session context plus
   `{toolName, toolInput, approvedTools, callId}`. It can return `"user-approval"`, `"not-applicable"`, `"approved"`,
   or `{type:"denied", reason}`, and the model receives the reason. It runs *before* `execute`
   (`docs/tools/human-in-the-loop.md#approvals`). Example: a cost-estimate gate (`docs/tutorial/guard-the-spend.mdx#estimate-then-gate`).
   **(inference)** Policies probably can call `state.get()`, since they get "the same session context as tool
   execution", but the docs don't show it. Verify.
3. **Precondition checks inside `execute`.** Read `defineState` and throw an actionable error. The model sees a tool
   error and can do the prerequisite first (`docs/concepts/state.md`, `spend.ts` example;
   `docs/tools/overview.mdx#when-a-tool-throws`).
4. **`ctx.ask` inside a workflow tool,** for human sign-off mid-pipeline. Deadlines come from racing it with `sleep`
   (`docs/tools/workflows.mdx#ask-a-human-ctxask`).
5. **Override built-ins with a guard wrapper,** e.g. `write_file` limited to `/workspace` or `web_fetch` to one host
   (`docs/concepts/built-in-tools.md#write_file`, `#web_fetch`).

#### 2.5 Background tasks and cohorts
- **Receipts:** background tools, subagents, and remote agents all return receipts. After launches, eve tells the
  model to acknowledge that the work started without waiting (`docs/tools/overview.mdx#background-execution`).
- **Cohorts:** successful results of overlapping tasks are held until the cohort settles, then delivered in one parent
  turn. User messages, input requests, failures, and cancellation don't wait (`docs/subagents/index.mdx#completion-batching`).
- **Cancellation:** `task_cancel` stops an admitted task, and admitted tasks survive cancellation of the launching turn
  (`ibid.`, `#what-the-parent-sees`).
- **Progress:** follow it by subscribing to the child stream. `task_update` was removed (`CHANGELOG.md#0.54.1`;
  `docs/subagents/index.mdx#what-the-parent-sees`).

#### 2.6 State and memory for cross-session facts
- **State is session-only** and never crosses into subagents (`docs/concepts/state.md`), so each specialist's working
  memory is private.
- **Cross-session facts** (brand decisions, past critiques) belong in a memory slot or the app database
  (`docs/concepts/state.md#state-vs-connection-side-storage`).
- **Subagent memory:** a subagent declares its *own* memory slots (`docs/memory/overview.mdx#declare-slots`).
- **Schedules and memory:** schedules start a new session per fire, so "Store data that must survive across fires
  outside session state" (`docs/schedules.mdx#session-continuity`).

#### 2.7 Schedules as cron triggers
- **Placement:** root-only (`docs/subagents/index.mdx#conditional-availability`; `docs/schedules.mdx`).
- **Unattended fires:** markdown task mode can't wait for a human. Use the `run` handler with `to(channel).send(...,
  {auth: appAuth})` when a step needs HITL (`docs/schedules.mdx#handler-form-run`).
- **Approval on scheduled turns:** policies can skip approval by matching the app principal
  (`docs/tools/human-in-the-loop.md#skipping-approval-for-schedule-dispatched-turns`). Pair that with idempotency keys
  because replays re-fire (`ibid.`).
- **Hosting:** on a self-hosted machine, schedules fire only under `eve start` or a Nitro-task-capable host
  (`docs/schedules.mdx#self-deployed-hosts`).

#### 2.8 Evals for regression-testing agent behavior
- **Shape:** `defineEval({ test(t) })` drives the real HTTP surface (`docs/evals/overview.mdx`).
- **Routing assertions:**
  - `t.calledTool(name, {input, output, count})`, `t.notCalledTool`, `t.toolOrder`, `t.maxToolCalls`;
  - `t.loadedSkill(skill)` to check **skill routing**;
  - `t.calledSubagent(name, {output, status, count})` and `turn.eventOrder([subagent.called…])` for **delegation**;
  - `t.parked()` / `t.requireInputRequest()` / `t.respond()` for **gates**
    (`docs/evals/assertions.mdx#scoped-assertions`, `#the-matcher-mini-language`; `docs/evals/cases.mdx#the-drive-api`).
- **Judging:**
  - `t.judge.autoevals.closedQA/factuality(...)` is soft by default; `.gate(x)` makes it hard.
  - The judge model is "never the model under test" (`docs/evals/judge.mdx#configuring-the-judge-model`).
  - **(inference)** A Gateway string id needs Gateway credentials; a `LanguageModel` instance (e.g. Ollama) can be the
    judge (`ibid.`).
- **Determinism and scheduling:** `mockModel()` gives deterministic fixtures (`docs/evals/overview.mdx#deterministic-fixture-models`).
  `t.target.dispatchSchedule(id)` tests schedules (`docs/evals/targets.mdx#target-helpers`).
- **CI:** `eve eval --strict --junit …` (`docs/evals/running.mdx#ci`).

---

### 3. Model configuration per agent / subagent

- **Per-agent:** each declared subagent has its own `agent.ts` with its own required `model`
  (`docs/agent-config.md`, intro; `docs/subagents/index.mdx#declared-subagents`). The built-in `agent` copy uses the
  root's configuration (`docs/subagents/index.mdx#the-built-in-agent-tool`).
- **Accepted forms:**
  - a Gateway id string (routes through the Vercel AI Gateway, needs `AI_GATEWAY_API_KEY` or OIDC);
  - a provider `LanguageModel` (install the provider package and set its key) (`docs/agent-config.md#set-the-model`;
    `docs/getting-started.mdx#prerequisites`).

  The root's `ollama("gemma4:26b")` is the second form.
- **Mixed local and remote models: yes.** Nothing in the docs ties a child's model to the parent's. A static subagent
  can set `model: ollama("…")` while a sibling sets `"anthropic/…"` or `chatgpt()` **(inference from per-agent
  `defineAgent`; not shown as a worked example)**.
- **Constraint:** a **dynamic** (conditionally available) subagent's returned config "must use a static model… Runtime-
  selected models must use string model IDs" (`docs/guides/dynamic-capabilities.md#dynamic-subagents`). Dynamic model
  selections at session or turn scope "must be model id strings; return live `LanguageModel` objects only from
  `step.started`" (`docs/agent-config.md#choose-the-model-dynamically`). **So an Ollama-backed specialist should be a
  static subagent, not one wrapped in `defineDynamic`.**
- **Unlisted models:** set `modelContextWindowTokens` for any model outside the Gateway catalog
  (`docs/agent-config.md#choose-the-model-dynamically`). The compaction model has its own override
  (`dist/src/shared/agent-definition.d.ts`).
- **No-API-key path:** `chatgpt()` from `eve/models/openai` serves OpenAI models through a local ChatGPT subscription
  login (`docs/reference/typescript-api.md#chatgpt-subscription-models`).
  - It's local-only: "`eve deploy` blocks agents whose active model is `chatgpt()`" (`ibid.`).
  - There's no equivalent for a Claude subscription in the docs. mytodo's `ask_claude_code` CLI tool is the existing
    bridge.
- **Cost guidance:**
  - Prefer `session.started` for dynamic models, because "prompt caches are per model, so every switch re-ingests the
    conversation at uncached prices" (`docs/agent-config.md#choose-the-model-dynamically`).
  - Dynamic system content that changes often reduces prompt-cache reuse (`docs/guides/dynamic-capabilities.md#dynamic-instructions`).
  - Keep stable system content first (`docs/instructions.mdx#history-controls-and-prompt-caching`).
  - `maxTokenCostUsdPerSession` counts only steps with reported cost ("AI Gateway supplies this value… steps without
    reported cost do not add to the limit") (`docs/agent-config.md#runtime-limits`). **Local Ollama steps are
    invisible to the cost cap**; use the token caps instead.
  - `web_search` "appears only for supported model providers" (`docs/concepts/built-in-tools.md#web_search`).
  - Judges burn tokens: "reach for one only when nothing deterministic will do" (`docs/evals/judge.mdx#soft-scoring-and-thresholds`).

---

### 4. Skills interop: can `~/.claude/skills/*/SKILL.md` be the same files?

What eve actually parses (`dist/src/internal/helpers/markdown.js`, `lowerSkillMarkdown`; `dist/src/discover/skills.js`):
- **Structure:**
  - A packaged skill is a **directory** containing `SKILL.md` (case-insensitive match).
  - Sibling `references/`, `assets/`, and `scripts/` are recognized (`discoverSkillPackagePaths`).
  - A flat `<name>.md` file also works (`docs/skills.mdx#markdown-vs-defineskill`).
- **Frontmatter:**
  - `description` is **required** for packaged skills and must be a string.
  - `license` is an optional string.
  - `metadata` is optional and must be an object of **string → string**; anything else throws a discovery error.
  - Everything else is "accepted as a no-op" (`docs/skills.mdx#markdown-vs-defineskill`). That includes Claude
    Code's `name` and `allowed-tools` **(inference: no-op, not rejected)**.
  - YAML only; `---js` engines are disabled (`docs/concepts/security-model.md#authored-markdown-is-data`).
- **Identity:** the skill name is the **directory name** (`skillId: e.entryName`), not the `name` frontmatter.
  Package names must match `^[A-Za-z0-9][A-Za-z0-9._-]*$` (`dist/src/shared/skill-package.js`,
  `assertSafeSkillPackageName`, applied to `defineSkill` packages). Claude Code's skill dirs (`fa`, `poster`,
  `grilling`) already fit, and Claude Code's `name: fa` matches its dir (`~/.claude/skills/fa/SKILL.md`).
- **So the format is compatible.** A Claude Code `SKILL.md` with `name` + `description` frontmatter loads in eve as-is.
  This matches "a skill authored against that standard ports over as-is" (`docs/skills.mdx`, intro).
- **The *content* may not port.** Where it breaks:
  - **Tool names in the body.** Claude Code skills name Claude Code tools (Bash, Read, the Skill tool, Artifact). eve
    exposes `bash` / `read_file` / authored tools instead.
  - **File locations.** Supporting files are materialized at `$HOME/.agents/skills/<skill>/` **inside the sandbox**,
    and scripts run in the sandbox as `vercel-sandbox` with no host secrets (`docs/skills.mdx#how-loading-works`;
    `docs/sandbox.mdx#backends`). Absolute host paths like `~/.claude/...`, or host apps such as headless Chrome, won't
    exist there.
  - **Discovery location.** eve discovers skills only under the agent's own `skills/`, per agent
    (`docs/skills.mdx#skills-are-scoped-per-agent`).
- **Sharing mechanics:**
  - Documented: a workspace extension mounted per agent and subagent (`docs/extensions.md#use-an-extension-in-a-workspace`).
  - Undocumented, verify before relying on it: symlinking `agent/skills/<x>` → `~/.claude/skills/<x>`. eve's own
    AGENTS.md notes that package-manager links can hide files from glob tools (`apps/agent/AGENTS.md`).
  - Also note "Imports that escape the project package are rejected" for asset imports
    (`docs/reference/typescript-api.md#asset-imports`). That suggests the skill source should live *inside* the repo
    (or a workspace package), with Claude Code pointing at it rather than the reverse **(inference)**.

---

### 5. Gaps and sharp edges the docs warn about

1. **No pre-execution hook veto.** Gates must use dynamic availability, approval policies, in-tool checks, or
   `ctx.ask` (§2.4; `docs/guides/hooks.md#define-a-hook`).
2. **Delegation isn't authorization.**
   - Subagent delegation isn't an approval boundary (`docs/subagents/index.mdx#what-the-parent-sees`).
   - Dynamic availability isn't the only authorization boundary (`docs/guides/dynamic-capabilities.md#dynamic-subagents`).
   - Omitted `approval` means `never()` (`docs/tools/human-in-the-loop.md#approvals`).
3. **Replay re-runs side effects.**
   - An interrupted step re-runs its tools, and hooks are at-least-once. Workflow-tool dispatch can start two runs.
   - Raising `modelCallsPerStep` above 1 widens the replay unit.
   - Use idempotency keys (`docs/concepts/execution-model-and-durability.mdx#resuming-after-a-crash`;
     `docs/tools/workflows.mdx#semantics`; `docs/agent-config.md#workflow-checkpoint-batching`).
   - mytodo's in-memory `Map` in `ask_claude_code` and `spawnCli` background processes sit outside this model.
4. **Isolation is total for declared subagents.** Skills, hooks, tools, and instructions all have to be re-authored or
   mounted, and state is never shared (`docs/subagents/index.mdx#the-isolation-boundary`).
5. **The child never sees parent history.** The `message` must be self-contained
   (`docs/subagents/index.mdx#what-the-parent-sees`).
6. **Local-model specifics.**
   - Dynamic subagents and session/turn model selections need string ids, so no `ollama()` there.
   - Cost caps ignore uncosted steps.
   - `web_search` may be absent.
   - `modelContextWindowTokens` must be set by hand (§3).
7. **Schedules.**
   - Root-only. Never fire in `eve dev`. Markdown task mode can't park.
   - New session per fire (`docs/schedules.mdx`).
   - `byPrincipal` memory is disabled for runtime principals (`docs/memory/overview.mdx#scope`).
   - User-scoped connections fail with `principal_required` (`docs/connections/overview.mdx#choose-app-vs-user-auth`).
8. **Images in history are expensive and ephemeral.** They're re-sent every call, warned above 3 MiB, and dropped at
   compaction. Write renders to the sandbox or app storage and return paths
   (`docs/tools/overview.mdx#send-images-to-the-model-with-content-parts`).
9. **Built-in `agent` copies share one sandbox.** Overlapping writes collide (`docs/subagents/index.mdx#the-built-in-agent-tool`).
10. **`Workflow` is experimental.**
    - Root-only, capped at 100 calls by default.
    - No tools inside, and a docs inconsistency about declared subagents inside it (§2.2).
11. **Skill loading adds text, not capability.** A specialist that "needs" a tool must have it in its own `tools/`
    (`docs/skills.mdx#how-loading-works`).
12. **Default tools are permissive, and so are the sandbox defaults.**
    - The root gets shell, file, and web tools unless `defaultTools: false` is set
      (`docs/concepts/built-in-tools.md#disable-optional-default-tools`).
    - Egress defaults to allow-all (`docs/sandbox.mdx#network-policy`).
    - "Do not rely on model behavior alone to prevent sensitive or irreversible actions" (`docs/README.md#legal-and-safeguards`).
13. **Deploys change live sessions.**
    - A new deploy changes system instructions, model, and tools for existing sessions, while user-role instructions
      stay pinned (`docs/concepts/execution-model-and-durability.mdx#sessions-turns-and-steps`).
    - Renaming a workflow-tool function orphans in-flight runs (`docs/tools/workflows.mdx#semantics`).
14. **Preview churn:** see the CHANGELOG removals and renames (`CHANGELOG.md#0.54.1`, `#0.53.0`).
15. **Diagnostics exist; use them.** `eve info` and `GET /eve/v1/info` show the effective tools, skills, subagents, and
    shadowed sources (`docs/getting-started.mdx#debug-file-discovery`;
    `docs/concepts/sessions-runs-and-streaming.md#inspect-the-agent-over-http`).

---

#### Implications for the content studio

- **Tool cards belong in tool `description`s, plus `label` for the UI.** The description is the documented routing
  surface "written for the model". Pair each one with a routing eval (`t.calledTool` / `t.notCalledTool`) so "poster
  used for a carousel" becomes a failing gate, not a lesson re-learned (`docs/tools/overview.mdx#define-a-tool`;
  `docs/evals/assertions.mdx#scoped-assertions`).
- **Make each specialist a static declared subagent:** `researcher`, `storyboarder`, `critic`, `designer`. Each gets a
  sharp `description`, its own narrowed `tools/`, its own `skills/`, and a per-call `outputSchema` (e.g. storyboard
  JSON, critique verdict) so the parent composes typed results rather than prose
  (`docs/subagents/index.mdx#declared-subagents`, `#what-the-parent-sees`).
- **Keep the pre-production engine as the deterministic spine via `defineWorkflowTool`.** `"use step"` side effects,
  `ctx.agent(...)` for specialists, and `ctx.ask` for the human pick/approve gates. That replaces today's out-of-runtime
  `spawnCli` with durable, replay-safe orchestration, and leaves the model-authored `Workflow` for ad-hoc fan-out only
  (`docs/tools/workflows.mdx`).
- **Build the cheap-verification ladder structurally, not from hooks.** Hooks can't block. Expose `render_*` tools
  only once a storyboard-approved flag exists in `defineState` (dynamic tool at `step.started`), and/or add an
  `approval` policy that denies with a reason until the ladder is satisfied. Hooks stay for the audit trail
  (`docs/guides/hooks.md#define-a-hook`; `docs/guides/dynamic-capabilities.md#execution-order`;
  `docs/tools/human-in-the-loop.md#approvals`).
- **Ship brand tokens (d-013) as two pieces: a packaged skill and a tool.**
  - The skill tells the model *when and how* to apply the brand. The tool returns the tokens and enforces them in
    render code, because "loading a skill adds instructions, never a new execution surface" (`docs/skills.mdx#how-loading-works`).
  - Mount the brand skill into every specialist through one workspace extension, since subagents inherit nothing
    (`docs/extensions.md#use-an-extension-in-a-workspace`).
- **Split judgment roles by model.**
  - Routing and cheap roles stay static subagents on Ollama with `modelContextWindowTokens` set.
  - Heavier judgment goes either through the existing `ask_claude_code` bridge (wrapped as a critic subagent's tool) or
    through `chatgpt()` (local-only, blocks deploy). Don't put Ollama behind `defineDynamic`, because that requires
    string model ids.
  - Use token caps rather than USD caps for local models (§3).
- **One skill source for Claude Code and eve is format-compatible.** That's `description` (required), string-only
  `metadata`, and the dir name as id. Plan for body-level tool-name drift and sandbox-path differences: keep shared
  skills tool-agnostic, put host-side work in eve tools (app runtime), and verify the symlink vs workspace-extension
  mechanism with a spike (§4).
- **Keep critic and designer renders out of model history.** Write renders to app storage or the sandbox and pass
  paths. Send image content parts only for the one "look at this now" critique step
  (`docs/tools/overview.mdx#send-images-to-the-model-with-content-parts`).
- **Harden the root now.**
  - Set `defaultTools: false` and re-add only what's needed.
  - Move `ask_claude_code`'s session map into durable state or the DB.
  - Add evals per specialist: `t.calledSubagent`, `t.loadedSkill`, and `t.parked()` at each gate. Promote judge
    criteria with `.gate()` only where they're deterministic enough (`docs/concepts/built-in-tools.md#disable-optional-default-tools`;
    `docs/evals/assertions.mdx`).

---

## Part B — Harness / agent-automation engineering practice (primary sources)

Research slice B for issue #170 (content-production studio as a multi-agent harness).
Retrieved 2026-10-02. Tags: ✅ primary (read directly at the URL) · 📄 secondary · ⚠ unverified (e.g. date not shown on page).

### Sources read

| # | Source | Publisher | Date | Tag |
|---|---|---|---|---|
| S1 | [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) | Anthropic | 2024-12-19 | ✅ |
| S2 | [How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system) | Anthropic | 2025-06-13 | ✅ |
| S3 | [Writing effective tools for agents — with agents](https://www.anthropic.com/engineering/writing-tools-for-agents) | Anthropic | 2025-09-11 | ✅ |
| S4 | [Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) | Anthropic | 2025-09-29 | ✅ |
| S5 | [Equipping agents for the real world with Agent Skills](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills) | Anthropic | 2025-10-16 (upd. 2025-12-18: open standard) | ✅ |
| S6 | [Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) | Anthropic | 2025-11-26 | ✅ |
| S7 | [Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) | Anthropic | 2026-01-09 | ✅ |
| S8 | [Building a C compiler with a team of parallel Claudes](https://www.anthropic.com/engineering/building-c-compiler) | Anthropic | 2026-02-05 | ✅ |
| S9 | [Harness design for long-running application development](https://www.anthropic.com/engineering/harness-design-long-running-apps) | Anthropic | 2026-03-24 | ✅ |
| S10 | [How we built Claude Code auto mode](https://www.anthropic.com/engineering/claude-code-auto-mode) | Anthropic | 2026-03-25 | ✅ |
| S11 | [Scaling Managed Agents: decoupling the brain from the hands](https://www.anthropic.com/engineering/managed-agents) | Anthropic | 2026-04-08 | ✅ |
| S12 | [How we contain Claude across products](https://www.anthropic.com/engineering/how-we-contain-claude) | Anthropic | 2026-05-25 | ✅ |
| S13 | [Agent Skills specification](https://agentskills.io/specification) | agentskills.io (open standard) | undated | ✅ |
| S14 | [Skill authoring best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices) | Anthropic docs | living doc | ✅ |
| S15 | [Claude Code: Extend Claude Code (features overview)](https://code.claude.com/docs/en/features-overview) | Anthropic docs | living doc | ✅ |
| S16 | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) | Anthropic docs | living doc | ✅ |
| S17 | [Claude Code: Hooks reference](https://code.claude.com/docs/en/hooks) | Anthropic docs | living doc | ✅ |
| S18 | [Agent SDK: Configure permissions](https://code.claude.com/docs/en/agent-sdk/permissions) | Anthropic docs | living doc | ✅ |
| S19 | [Claude Code: Dynamic workflows](https://code.claude.com/docs/en/workflows) | Anthropic docs | living doc | ✅ |
| S20 | [A practical guide to building agents (PDF)](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf) | OpenAI | ⚠ 2025 (date not printed in PDF; widely reported as Apr 2025) | ✅ content |
| S21 | [OpenAI Agents SDK — overview](https://openai.github.io/openai-agents-python/), [multi-agent](https://openai.github.io/openai-agents-python/multi_agent/), [guardrails](https://openai.github.io/openai-agents-python/guardrails/), [human-in-the-loop](https://openai.github.io/openai-agents-python/human_in_the_loop/) | OpenAI docs | living doc | ✅ |
| S22 | [Image evals for image generation and editing](https://developers.openai.com/cookbook/examples/multimodal/image_evals) | OpenAI Cookbook | ⚠ undated | ✅ |
| S23 | [ADK workflow patterns](https://adk.dev/workflows/patterns/) | Google ADK docs | living doc (ADK TS 2.0 GA noted) | ✅ |

### 1. Fixed workflow vs autonomous agent; the core patterns

**Definitions.** Workflows = "systems where LLMs and tools are orchestrated through predefined code paths"; agents = "systems where LLMs dynamically direct their own processes and tool usage" ([S1](https://www.anthropic.com/engineering/building-effective-agents)) ✅. OpenAI draws the same line between *LLM-orchestrated* (open-ended, the model plans) and *code-orchestrated* flow ("deterministic … more predictable regarding speed, cost, and performance") ([S21 multi-agent](https://openai.github.io/openai-agents-python/multi_agent/)) ✅.

**Default to the simplest thing.** "Find the simplest solution possible, and only increase complexity when needed"; agentic systems "trade latency and cost for better task performance"; add complexity "only when it demonstrably improves outcomes" ([S1](https://www.anthropic.com/engineering/building-effective-agents)) ✅. OpenAI: build an agent only for (a) complex judgment, (b) unmaintainable rule sets, (c) heavy unstructured data — "Otherwise, a deterministic solution may suffice"; and "maximize a single agent's capabilities first" ([S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf)) ✅.

**Frameworks.** Start with LLM APIs directly; frameworks "create extra layers of abstraction that can obscure the underlying prompts and responses" ([S1](https://www.anthropic.com/engineering/building-effective-agents)) ✅. OpenAI argues for code-first over declarative graphs that "quickly become cumbersome" ([S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf)) ✅.

**Harnesses decay as models improve.** "Every component in a harness encodes an assumption about what the model can't do on its own, and those assumptions are worth stress testing"; when Opus 4.6 arrived, sprint decomposition was removed ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps), 2026-03) ✅. Same theme in [S11](https://www.anthropic.com/engineering/managed-agents) (assumptions "go stale as models improve"; build around stable interfaces — session log / harness / sandbox) ✅.

**Plan in code vs plan in the model (Claude Code, 2026).** Subagents/skills: "Claude decides turn by turn"; dynamic workflows: "the script decides", intermediate results live in script variables, runs are resumable, and the script can embed "a repeatable quality pattern" such as adversarial cross-review ([S19](https://code.claude.com/docs/en/workflows)) ✅. Workflows have **no mid-run user input** — "for sign-off between stages, run each stage as its own workflow" ([S19](https://code.claude.com/docs/en/workflows)) ✅ — directly relevant to human gates between storyboard and render.

#### Pattern → when it fits → cost/risk

| Pattern | When it fits (source wording) | Cost / risk | Studio stage it maps to |
|---|---|---|---|
| **Prompt chaining** (sequential pipeline) | Task "cleanly decomposed into fixed subtasks"; add programmatic gates between steps ([S1](https://www.anthropic.com/engineering/building-effective-agents)); ADK "Sequential Pipeline" via `output_key` state ([S23](https://adk.dev/workflows/patterns/)) | Latency adds up; errors propagate unless gated | research → brief → script → storyboard spine |
| **Routing** (coordinator/dispatcher) | "Distinct categories … better handled separately" and classification is accurate ([S1](https://www.anthropic.com/engineering/building-effective-agents)); route to cheaper models for easy cases ([S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf)) | Misroute = wrong specialist; needs routing eval | format choice (carousel / short / long-form), language (EN/FA) |
| **Parallelization — sectioning** | Independent subtasks for speed ([S1](https://www.anthropic.com/engineering/building-effective-agents)); ADK fan-out/gather to distinct state keys ([S23](https://adk.dev/workflows/patterns/)) | Token multiple; merge step needed | per-slide / per-scene drafting; per-platform publish variants |
| **Parallelization — voting** | "Multiple perspectives or attempts" for confidence ([S1](https://www.anthropic.com/engineering/building-effective-agents)); `/deep-research` "votes on each claim" ([S19](https://code.claude.com/docs/en/workflows)) | N× cost per item | fact-check claims; pick best of N hooks/thumbnails |
| **Orchestrator-workers** | "Can't predict the subtasks needed" ([S1](https://www.anthropic.com/engineering/building-effective-agents)); breadth-first research ([S2](https://www.anthropic.com/engineering/multi-agent-research-system)) | ~15× chat tokens; coordination bugs; poor fit for tightly coupled work ([S2](https://www.anthropic.com/engineering/multi-agent-research-system)) | open-ended topic research only |
| **Evaluator-optimizer** (generator-critic, iterative refinement) | "Clear evaluation criteria" and iteration gives "measurable value" ([S1](https://www.anthropic.com/engineering/building-effective-agents)); ADK `LoopAgent` ends on `max_iterations` or `escalate` ([S23](https://adk.dev/workflows/patterns/)) | 5–15 iterations seen in design tasks ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps)); only worth it "beyond what the current model does reliably solo" | storyboard critique; rendered-frame critique |
| **Planner → generator → evaluator** (long-running harness) | Multi-hour builds; planner prevents under-scoping; generator & evaluator agree a "sprint contract" on what done means before work ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps)) | Solo 20 min/$9 vs harness 6 h/$200 on one task ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps)) | whole-episode/series production |
| **Handoff** (decentralized) | Specialist should take over and talk to the user directly ([S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf), [S21](https://openai.github.io/openai-agents-python/multi_agent/)) | Loses central synthesis | rarely needed in a batch studio |
| **Agents-as-tools** (manager) | One agent "owns the final answer, combine outputs from multiple specialists" ([S21](https://openai.github.io/openai-agents-python/multi_agent/)) | Manager context grows with results | producer agent calling researcher/critic |
| **Human-in-the-loop gate** | High-risk/irreversible actions, or exceeded failure thresholds ([S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf)); ADK: policy-based HITL recommended ([S23](https://adk.dev/workflows/patterns/)) | Approval fatigue: users approved ~93% of prompts ([S10](https://www.anthropic.com/engineering/claude-code-auto-mode), [S12](https://www.anthropic.com/engineering/how-we-contain-claude)) | approve storyboard before render; approve publish |

### 2. Tool design rules

- **Treat the agent-computer interface (ACI) like HCI**; apply poka-yoke (e.g. switching to absolute file paths eliminated a class of errors); keep formats "close to what the model has seen naturally occurring in text"; avoid line-counting/escaping overhead; document examples, edge cases, boundaries ([S1](https://www.anthropic.com/engineering/building-effective-agents)) ✅.
- **Don't wrap every endpoint — consolidate around tasks** (`schedule_event` instead of `list_users`+`list_events`+`create_event`) ([S3](https://www.anthropic.com/engineering/writing-tools-for-agents)) ✅.
- **Namespace** related tools with common prefixes ([S3](https://www.anthropic.com/engineering/writing-tools-for-agents)) ✅; in skills reference MCP tools fully qualified `Server:tool` ([S14](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)) ✅.
- **Return meaningful context**: semantic names over UUIDs; offer a `response_format` enum (`concise`/`detailed`) ([S3](https://www.anthropic.com/engineering/writing-tools-for-agents)) ✅.
- **Token efficiency**: pagination, range selection, filtering, truncation with sensible defaults; Claude Code caps tool responses ~25k tokens by default ([S3](https://www.anthropic.com/engineering/writing-tools-for-agents)) ✅. Test/verifier output should print "a few lines" and log the rest to a file, with grep-able single-line `ERROR` prefixes; add a `--fast` sampled mode ([S8](https://www.anthropic.com/engineering/building-c-compiler)) ✅.
- **Actionable errors**: steer the agent to a better strategy instead of opaque codes ([S3](https://www.anthropic.com/engineering/writing-tools-for-agents)) ✅; e.g. "Field 'signature_date' not found. Available fields: …" ([S14](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)) ✅.
- **Descriptions are the interface** — make implicit context explicit; clear names ([S3](https://www.anthropic.com/engineering/writing-tools-for-agents)) ✅.
- **Tool overload is about overlap, not count**: some agents handle >15 distinct tools, others fail with <10 overlapping ones; split agents only if clearer naming/descriptions don't fix it ([S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf)) ✅.
- **Tool taxonomy**: data, action, orchestration (agents as tools) ([S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf)) ✅; risk-rate each tool low/med/high by read-vs-write, reversibility, permissions, financial impact, and gate high-risk calls ([S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf)) ✅.
- **Evaluate tools with agents**: realistic multi-call tasks, held-out set, track runtime / tool-call count / tokens / errors, then paste concatenated transcripts into Claude Code to improve the tools ([S3](https://www.anthropic.com/engineering/writing-tools-for-agents)) ✅.

### 3. Context engineering

- **Context is a finite "attention budget"**; "context rot" — recall degrades as context grows, "a performance gradient rather than a hard cliff" ([S4](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)) ✅.
- **System prompt at the "right altitude"**: between brittle hard-coded logic and vague guidance ([S4](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)) ✅. Curate a few "diverse, canonical examples" rather than exhaustive edge-case lists ([S4](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)) ✅.
- **Just-in-time retrieval / progressive disclosure**: hold lightweight identifiers (paths, IDs) and load on demand via tools; hybrid = some upfront, rest explored ([S4](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)) ✅. Skills implement this as 3 levels (metadata ~100 tokens → SKILL.md <5k tokens → resources as needed) ([S13](https://agentskills.io/specification), [S5](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)) ✅. MCP tool schemas are deferred until used ([S15](https://code.claude.com/docs/en/features-overview)) ✅.
- **Long-horizon techniques**: compaction; structured note-taking to external files; sub-agents returning "condensed, distilled summary (often 1,000–2,000 tokens)" ([S4](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)) ✅.
- **Context resets beat compaction for some models**: compaction "doesn't give the agent a clean slate", so "context anxiety" persisted with Sonnet 4.5 ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps)) ✅. Hand off via structured artifacts between sessions ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps), [S6](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)) ✅.
- **State on disk, not in the transcript**: JSON feature list with a `passes` boolean the agent may only flip ("unacceptable to remove or edit tests"), a progress file, git commits; fixed session-startup routine (pwd → read git log + progress → health check → pick next item) ([S6](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)) ✅. JSON was more robust than Markdown against inappropriate edits — reported in secondary coverage of S6 📄 ([ZenML summary](https://www.zenml.io/llmops-database/long-running-agent-harness-for-multi-context-software-development)).
- **Session as durable event log**: the harness is stateless and recovers via `wake(sessionId)`; the brain can "interrogate context by selecting positional slices of the event stream" instead of irreversible trimming ([S11](https://www.anthropic.com/engineering/managed-agents)) ✅.
- **Subagent isolation** keeps verbose output (tests, docs, logs) out of the main window; use main conversation when phases "share significant context" or need back-and-forth ([S16](https://code.claude.com/docs/en/sub-agents)) ✅. Pass work through the filesystem to avoid a "game of telephone" ([S2](https://www.anthropic.com/engineering/multi-agent-research-system)) ✅.
- **Always-on context budget**: keep CLAUDE.md under 200 lines; move reference to skills / path-scoped rules ([S15](https://code.claude.com/docs/en/features-overview)) ✅.

### 4. Multi-agent: division of labour, briefing, cost, when not to

- **Orchestrator-worker** with a lead agent, parallel subagents, a CitationAgent, and external memory near the 200k limit; Opus-lead + Sonnet-subagents beat single-agent Opus by 90.2% on their internal research eval ([S2](https://www.anthropic.com/engineering/multi-agent-research-system), 2025-06) ✅.
- **Cost**: agents ≈ 4× chat tokens; multi-agent ≈ 15×; token usage alone explains 80% of performance variance ([S2](https://www.anthropic.com/engineering/multi-agent-research-system)) ✅. Parallel C-compiler build: ~$20k, ~2,000 sessions, 2B input tokens ([S8](https://www.anthropic.com/engineering/building-c-compiler)) ✅. Claude Code flags workflows >25 agents or >1.5M projected tokens; advice: run on a small slice first ([S19](https://code.claude.com/docs/en/workflows)) ✅.
- **Briefing subagents**: each needs "an objective, an output format, guidance on the tools and sources to use, and clear task boundaries"; scale effort to complexity (simple: 1 agent, 3–10 tool calls; complex: 10+ subagents) ([S2](https://www.anthropic.com/engineering/multi-agent-research-system)) ✅.
- **Specialized roles** work for long parallel builds (dedupe, perf, critique, docs agents); coordinate via lock files in git ([S8](https://www.anthropic.com/engineering/building-c-compiler)) ✅. The "verifier must be nearly perfect, otherwise Claude will solve the wrong problem" ([S8](https://www.anthropic.com/engineering/building-c-compiler)) ✅.
- **When NOT to use multi-agent**: tasks where agents must "share the same context or involve many dependencies between agents", e.g. most coding ([S2](https://www.anthropic.com/engineering/multi-agent-research-system)) ✅. OpenAI: split only on complex conditional logic or overlapping-tool overload ([S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf)) ✅. Claude Code: main conversation when "latency matters" or iterative refinement is needed ([S16](https://code.claude.com/docs/en/sub-agents)) ✅.
- **Model tiering**: prototype every step on the most capable model to set an eval baseline, then swap in smaller models where they still pass ([S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf)) ✅; route subagents to cheaper models ([S16](https://code.claude.com/docs/en/sub-agents)) ✅.
- **Production reliability**: agents are stateful, so resume from checkpoints rather than restarting; rainbow deploys; full tracing ([S2](https://www.anthropic.com/engineering/multi-agent-research-system)) ✅. OpenAI SDK ships tracing as a core primitive ([S21](https://openai.github.io/openai-agents-python/)) ✅. Claude Code workflows are resumable; completed agents return cached results ([S19](https://code.claude.com/docs/en/workflows)) ✅.
- **Mechanics**: Claude Code subagents run with their own context, prompt, tools, permissions; depth 1 (can't spawn subagents) by default ([S16](https://code.claude.com/docs/en/sub-agents)) ✅. Structured output via `schema` on workflow `agent()` calls, validated with retries ([S19](https://code.claude.com/docs/en/workflows)) ✅.

### 5. Guardrails, human gates, critic loops, evals

**Guardrails**
- Layered defense; no single guardrail suffices: relevance, safety/jailbreak, PII, moderation, tool risk ratings, rules-based (regex/blocklists), output validation (brand alignment) ([S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf)) ✅. OpenAI SDK: input / output / tool guardrails; input guardrails run on the first agent only, output on the final agent, tool guardrails on every guarded call; tripwires halt the run; parallel (latency) vs blocking (cost) modes ([S21 guardrails](https://openai.github.io/openai-agents-python/guardrails/)) ✅.
- **Enforce in the environment, not the prompt**: "supervise what it's able to do by enforcing access boundaries"; credentials never enter the sandbox; egress/filesystem limits must be "deterministic, not probabilistic" ([S12](https://www.anthropic.com/engineering/how-we-contain-claude), [S11](https://www.anthropic.com/engineering/managed-agents)) ✅. "An instruction like 'never edit .env' … is a request, not a guarantee. A PreToolUse hook that blocks the edit is enforcement" ([S15](https://code.claude.com/docs/en/features-overview)) ✅.
- **Claude Code / Agent SDK mechanics**: permission order = hooks → deny → ask → mode → allow → `canUseTool`; deny applies even in `bypassPermissions`; for headless agents pair `allowedTools` with `dontAsk` ([S18](https://code.claude.com/docs/en/agent-sdk/permissions)) ✅. Hooks: `PreToolUse` can `deny/ask/allow`; exit 2 blocks; `Stop`/`PostToolUse` can return `decision: block` with a reason; hook types include `command`, `http`, `mcp_tool`, `prompt`, `agent` ([S17](https://code.claude.com/docs/en/hooks)) ✅.

**Human-in-the-loop**
- Triggers: exceeded failure/retry thresholds; sensitive/irreversible/high-stakes actions ([S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf)) ✅. Pause at checkpoints, plus max-iteration stopping conditions ([S1](https://www.anthropic.com/engineering/building-effective-agents)) ✅.
- Durable approvals: tool `needs_approval` → run pauses with `interruptions` → serialize `RunState`, `approve/reject`, resume later, even across processes ([S21 HITL](https://openai.github.io/openai-agents-python/human_in_the_loop/)) ✅.
- Approval fatigue is real (~93% approve rate) → fewer, higher-value gates; auto-mode classifier accepts 0.4% FP / 17% FN on overeager actions ([S10](https://www.anthropic.com/engineering/claude-code-auto-mode)) ✅.

**Evaluator / critic loops**
- **Separate the critic from the generator**: "agents reliably skew positive when grading their own work", especially on subjective tasks like design ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps)) ✅.
- **Rubric with weighted criteria** — S9's frontend-design rubric: design quality ("coherent whole rather than a collection of parts"), originality (custom decisions vs template defaults), craft (typography, spacing, colour, contrast), functionality; weight the criteria the model is *weak* on ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps)) ✅.
- **Calibrate the critic** with few-shot examples carrying detailed score breakdowns to curb drift; give it eyes on the real artefact (Playwright screenshots of the live page) ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps)) ✅.
- **Agree "done" before generating** (sprint contract) and use hard thresholds ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps)) ✅.
- Critic is conditional: "worth the cost when the task sits beyond what the current model does reliably solo" ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps)) ✅.

**Evals and regression**
- Vocabulary: task, trial, grader, transcript, outcome, eval harness vs agent harness ([S7](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)) ✅.
- Graders: code-based (fast, brittle), model-based (rubrics, pairwise; needs human calibration), human (gold standard, slow) — combine them ([S7](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)) ✅.
- **Capability evals** (start low, hill-climb) vs **regression evals** (~100% pass; a drop = breakage) ([S7](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)) ✅.
- pass@k (≥1 success of k) vs pass^k (all k succeed) — the latter for reliability ([S7](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)) ✅.
- Start with "20–50 simple tasks drawn from real failures"; "grade what the agent produced, not the path it took"; read transcripts so "failures seem fair" ([S7](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)) ✅. ~20 queries were enough early on; single LLM-judge call, 0.0–1.0 score, plus human testing ([S2](https://www.anthropic.com/engineering/multi-agent-research-system)) ✅.
- Subjective outputs: "LLM-based rubrics should be frequently calibrated against expert human judgment" ([S7](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)) ✅.

### 6. Skills vs tools vs instructions; the standard

**Placement rules (Claude Code docs, [S15](https://code.claude.com/docs/en/features-overview))** ✅

| Put it in… | When | Load cost |
|---|---|---|
| CLAUDE.md / always-on instructions | "Always do X" conventions every session needs; <200 lines | Every request |
| Skill | Reference material needed *sometimes* or a repeatable workflow needing judgement ("you paste the same playbook … for the third time") | Description every request; body on use |
| Tool / MCP | Access to an external system or action (data, action) | Names at start, schema on use |
| Script inside a skill | Deterministic, fragile operations — "prefer scripts for deterministic operations"; only output enters context ([S14](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)) | Output only |
| Hook | Must happen the same way every time, no reasoning; guardrails | Zero unless it returns output |
| Subagent | Isolation, parallel work, specialised workers, verbose output | Separate window |
| Workflow script | Orchestration that should be code, repeatable, resumable, dozens+ agents ([S19](https://code.claude.com/docs/en/workflows)) | Final result only |

- Skill + MCP compose: "MCP provides the connection; a skill teaches Claude how to use it well" ([S15](https://code.claude.com/docs/en/features-overview)) ✅. Skills can be *reference* or *action*; mark side-effecting skills `disable-model-invocation: true` ([S15](https://code.claude.com/docs/en/features-overview)) ✅.
- **Degrees of freedom**: high (text heuristics) when many approaches are valid; medium (parameterised pseudocode/templates); low (exact script, "Do not modify the command") for fragile sequences — "narrow bridge vs open field" ([S14](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)) ✅.
- **Spec structure** ([S13](https://agentskills.io/specification)) ✅: directory `skill-name/` with required `SKILL.md` (YAML frontmatter + Markdown body) and optional `scripts/`, `references/`, `assets/`. Frontmatter: `name` (required; ≤64 chars, lowercase/digits/hyphens, no leading/trailing/double hyphen, must match the directory), `description` (required; ≤1024 chars; what + when + keywords), optional `license`, `compatibility` (≤500), `metadata` (string map), `allowed-tools` (experimental). Body <5,000 tokens / <500 lines; references one level deep; validate with `skills-ref validate`. Anthropic adds: description in third person; no "anthropic"/"claude" in names; gerund names ([S14](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)) ✅.
- **Build skills eval-first**: identify gaps on representative tasks without the skill, write ≥3 evals, baseline, then write minimal instructions; iterate "Claude A authors / Claude B uses"; test on every model tier you'll run ([S14](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices), [S5](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)) ✅.
- **Feedback loops & plan-validate-execute**: write an intermediate plan file (e.g. `changes.json`), validate it with a script, then execute — for batch, destructive, or high-stakes ops ([S14](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)) ✅. Style-guide-as-validator loop for content without code ([S14](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)) ✅.
- Security: install skills only from trusted sources; audit bundled code and network calls ([S5](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)) ✅.

### 7. Creative / content-generation specifics

First-party sources say **less** here than on coding/research; what exists:

- **Rubric-driven aesthetic critique** — the most directly applicable first-party source is S9's frontend-design experiment: separate evaluator, weighted rubric (coherence, originality vs template defaults, craft, function), few-shot calibrated scores, evaluator inspects the *rendered* artefact via screenshots, 5–15 iterations per generation ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps)) ✅. This maps nearly 1:1 to storyboard/carousel/thumbnail critique.
- **Vision evals for generated images** — OpenAI Cookbook: hard pass/fail gates (text correctness, required elements, preservation) before 0–5 soft scores (hierarchy, brand fit); vision judge given prompt + **reference images** + output, returns JSON per-metric scores and verdict; humans on "vibe" dimensions with calibration anchors re-scored to detect drift; log artefact paths, scores, reasons, run params, failure-mode tags. "A good vision eval does not score 'a pretty picture.' It scores whether the model is reliable for a specific workflow." ([S22](https://developers.openai.com/cookbook/examples/multimodal/image_evals)) ✅ (⚠ undated).
- **Reference-driven generation** — no Anthropic/OpenAI engineering post describes reference-conditioned generation as a harness pattern; the closest are S22's reference-vs-output grading and S14's "examples pattern" (input/output pairs convey style better than descriptions) ([S14](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)) ✅. Treat reference-driven generation as **not covered by first-party harness guidance**.
- **Cheap draft before expensive render** — not stated as a named pattern for media. Closest primary analogues: plan-validate-execute with a validated intermediate file ([S14](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)); sprint contracts agreeing "done" before work ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps)); run on "a small slice first" to gauge spend ([S19](https://code.claude.com/docs/en/workflows)); `--fast` sampled verification ([S8](https://www.anthropic.com/engineering/building-c-compiler)); prototype on the best model, then downshift ([S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf)). The inference "approve a cheap storyboard/animatic before rendering" is ours, not a cited claim.
- **Brand guardrails** — OpenAI lists output validation for brand alignment as a guardrail class ([S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf)) ✅; S22 scores "style consistency with brand/character requirements" ✅.
- **Grounded research content** — research outputs graded on groundedness, coverage, and source quality ([S7](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)) ✅; dedicated citation agent ([S2](https://www.anthropic.com/engineering/multi-agent-research-system)) ✅; cross-check + vote on claims ([S19](https://code.claude.com/docs/en/workflows)) ✅.

#### Principles to adopt

1. **Workflow first, agent only where judgement lives.** Make research → storyboard → critique → render → publish a code-orchestrated pipeline with gates; allow autonomous orchestrator-workers only inside open-ended research ([S1](https://www.anthropic.com/engineering/building-effective-agents), [S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf), [S19](https://code.claude.com/docs/en/workflows)).
2. **One stage = one bounded unit with a written "done" contract** and a structured artefact on disk (JSON spec / storyboard file) that the next stage reads — never pass state through transcripts ([S6](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents), [S9](https://www.anthropic.com/engineering/harness-design-long-running-apps), [S2](https://www.anthropic.com/engineering/multi-agent-research-system)).
3. **Critic ≠ creator.** Use a separate evaluator with a weighted, few-shot-calibrated rubric that looks at the rendered artefact (screenshots/frames), with hard gates before soft scores and a max-iteration cap ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps), [S22](https://developers.openai.com/cookbook/examples/multimodal/image_evals), [S1](https://www.anthropic.com/engineering/building-effective-agents)).
4. **Cheap before expensive.** Validate a low-cost intermediate (outline/storyboard/animatic) — plan-validate-execute — before any paid render or publish ([S14](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices), [S19](https://code.claude.com/docs/en/workflows)).
5. **Few, meaningful human gates**: approve storyboard before render and anything before publish; avoid gate spam (93% rubber-stamp rate). Make approvals durable/resumable ([S10](https://www.anthropic.com/engineering/claude-code-auto-mode), [S21](https://openai.github.io/openai-agents-python/human_in_the_loop/)).
6. **Guardrails as code, not prose**: publish/spend/credential rules live in hooks, permission deny-lists, and tool risk ratings; credentials stay out of agent sandboxes ([S15](https://code.claude.com/docs/en/features-overview), [S18](https://code.claude.com/docs/en/agent-sdk/permissions), [S12](https://www.anthropic.com/engineering/how-we-contain-claude)).
7. **Task-shaped, namespaced tools with token-lean outputs** (concise/detailed switch, pagination, logs to file, actionable errors) ([S3](https://www.anthropic.com/engineering/writing-tools-for-agents), [S8](https://www.anthropic.com/engineering/building-c-compiler)).
8. **Skills for know-how, scripts for determinism, MCP for access**: brand kit/style guide/platform specs as on-demand skills (spec-compliant, <500 lines, refs one level deep); renderers and validators as scripts ([S13](https://agentskills.io/specification), [S14](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices), [S15](https://code.claude.com/docs/en/features-overview)).
9. **Brief subagents fully** (objective, output format/schema, tools/sources, boundaries) and get back ≤2k-token summaries or file references ([S2](https://www.anthropic.com/engineering/multi-agent-research-system), [S4](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)).
10. **Budget tokens explicitly**: multi-agent ≈15× chat; fan out only on independent work, test on a small slice, tier models (best for baseline, cheaper where evals still pass) ([S2](https://www.anthropic.com/engineering/multi-agent-research-system), [S19](https://code.claude.com/docs/en/workflows), [S20](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf)).
11. **Eval-driven from day one**: 20–50 tasks from real past failures, regression suite at ~100%, grade outcomes, calibrate LLM judges against your own taste, read transcripts ([S7](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)).
12. **Treat every harness component as a dated assumption** — re-test and delete scaffolding when a new model makes it unnecessary; build on stable interfaces (event log, artefact files) rather than clever orchestration ([S9](https://www.anthropic.com/engineering/harness-design-long-running-apps), [S11](https://www.anthropic.com/engineering/managed-agents)).

---

## Part C — the current estate, the lessons, the constraints (for RFC #170)

Research date 2026-10-02, read-only. Paths are absolute or relative to `~/mytodo` unless they start
with `~`. `⚠` marks an inference rather than something read directly.

### 0. TL;DR

- **The deterministic spine already exists.** `packages/preproduction` has registries for document kinds,
  recipes, runners and backends. Every stage document is validated by Zod plus cross-document checks, and every
  stage has a gate. That makes it the obvious host for specialists. Its runner set, though, is a **closed union**
  (`llm | human | tool`, `packages/preproduction/types.ts:6-9`, `engine.ts:6`, `runners/index.ts:10`). Adding an
  `agent` runner means editing three files. That breaks the "add a file, not a branch" rule
  (`docs/superpowers/specs/2026-09-14-architecture-principles.md:7-9`), so the RFC should open the union first.
- **None of the three lessons is encoded anywhere in code yet:**
  - **Tool cards.** The 38-row tool catalog exists only as a Persian HTML page,
    `~/.claude/fa/2026-10-01-content-toolset-catalog.html`. It has no "use when / don't use when / how" columns.
    The `content.tools` table doesn't exist: the content schema has only `content_assets`, `obs_templates` and
    `runs` (`packages/db/domains/content/schema.ts:13,26,41`).
  - **Brand tokens.** `brief.brandRules` is a free `string[]` (`packages/preproduction/kinds/brief.ts:9`), and no
    token file exists (mbaneshi-assets#28, step 2 is still open).
  - **The cheap-verification ladder.** The recipe ends at `step_map`. It has no reference-study, storyboard,
    wireframe or critic stage (`packages/preproduction/recipes/instagram_set.ts:9-15`).
- **At least four brand sources still contradict d-013:**
  - the poster skill's ADR 0003 two-brand split (`~/.claude/skills/poster/SKILL.md:50-65`);
  - the Blender title-card defaults, navy `1E2A44` and orange `FF7A1A` (`packages/blender/templates/title_card.ts:22-32`);
  - Taban carousel CSS with gold `#F4C44E` (`content/case-studies/taban-dental/instagram/system/carousel.css`);
  - the GEO Part 1 carousel itself (`content/series/geo-from-zero/part-1-carousel/README.md:3-5`).
- **The brand voice conflicts with the content schema on hashtags.** The brand kernel bans hashtags ("hashtags
  (zero)", `~/dc/mbaneshi-ir-site/branding/brand-kernel.yaml:103`; DESIGN.md:15), but the `script` kind requires
  at least one hashtag per language (`packages/preproduction/kinds/script.ts:23`). The GEO series plans 8–11
  (`content/series/geo-from-zero/README.md:29`), and the `linkedin-post` skill asks for 3–5.
- **Judgment without a paid API is already solved for text** by the isolated `claude` CLI backend
  (`backends/claude-cli.ts:15-27`). It is **not** solved for a critic that has to look at renders: the
  allowlist permits only `WebSearch`/`WebFetch`, so the model can't `Read` an image. The Ollama backend refuses
  tools and sends text only (`backends/ollama.ts:12,18`), even though `gemma4:26b` reports `vision` and `tools`
  capabilities (`ollama show gemma4:26b`).

### 1. Inventory: content-production capabilities today

Legend for the lesson columns:

- **Card** = a when / don't-when / how card exists (lesson 1, `feedback_tool_cards_when_how.md`).
- **Brand** = reads the d-013 tokens (lesson 3).
- **Ladder** = guarded by a cheap check before the expensive step (lesson 2, `feedback_cheap_verification_ladder.md`).

Cell values: ✅ satisfies · ◐ partial · ✗ violates or absent · n/a.

#### 1.1 Thinking and text (pre-production)

| Capability | Where it lives | Status | Card | Brand | Ladder | Evidence / note |
|---|---|---|---|---|---|---|
| Pre-production engine (idea → angles → research → brief → script → shot list → step map) | `packages/preproduction/engine.ts`, `recipes/instagram_set.ts` | ✅ live; 6 GEO runs done | n/a | ✗ `brandRules` free text | ◐ gates `approve` at angles and script; no storyboard or visual stage | engine `loop()` stops at gates, `engine.ts:104-125`; HANDOFF.md:31-38 |
| Document kinds plus deterministic checks | `packages/preproduction/kinds/*.ts` | ✅ | n/a | ✗ | ✅ (cheapest rung): fact-ID check (script); no text in visuals (`shot_list.ts:5,28-38`); first step matches the visual (`step_map.ts:8-39`); thin-research flag (`research.ts:25`) | registry in `kinds/index.ts:19-50`, but registration is a central list at line 50 ⚠ (a soft violation of "add a file") |
| LLM runner plus backends (claude CLI, Ollama) | `runners/llm.ts`, `backends/claude-cli.ts`, `backends/ollama.ts` | ✅ | n/a | n/a | ✅ validate, then one retry with the errors appended (`engine.ts:67-101`) | claude: `--safe-mode --strict-mcp-config --tools <web or none>`, empty temp cwd (`claude-cli.ts:10-27`) |
| `tool` runner (host-registered deterministic producers) | `runners/tool.ts` | ✅ code; **no registrations found** ⚠ | ✗ | ✗ | n/a | `registerToolRunner(name, fn)`, `tool.ts:7-9` |
| `human` runner | `runners/human.ts` | ✅ | n/a | n/a | ✅ (a gate by construction) | |
| Prompts (versioned) | `packages/preproduction/prompts/*.v<n>.md` | ✅ 7 files | n/a | ◐ `brief.v1.md:4` names one brand rule (no text in AI images) and no tokens | n/a | |
| Pre-production CLI | `packages/preproduction/cli.ts`, `just preprod …` (justfile:124) | ✅ | n/a | n/a | n/a | spec §8, `2026-10-01-preproduction-design.md:246-247` |
| Pre-production eve tools | `apps/agent/agent/tools/{start_preproduction,advance_run,regenerate_stage,run_status}.ts` | ✅ | ◐ the description is the only card | n/a | n/a | spawned detached via `apps/agent/adapters/preproduction-spawn.ts` |
| Dashboard **Content › Runs** | `apps/web` (content domain sub-views) | ✅ | n/a | n/a | ✅ gate UI | spec §7 |
| Research skill (Claude Code) | `~/.claude/skills/research` → `~/.agents/skills/research` (symlink) | ✅ | ◐ description only | n/a | n/a | 12-line SKILL.md; follows the standard |
| Content strategy, copywriting, social, linkedin-post, lead-magnets, edit-article, writing-* (Claude Code) | `~/.claude/skills/<name>/SKILL.md` | ✅ installed | ◐ "Use when…" descriptions, no "don't use when" | ✗ `linkedin-post` wants 3–5 hashtags (`SKILL.md` §post contract 5) vs the kernel's zero | ✗ | all have SKILL.md with frontmatter |
| `ask_claude_code` (chat fallback) | `apps/agent/agent/tools/ask_claude_code.ts` | ✅ | ◐ | n/a | n/a | **not isolated:** no `--safe-mode` or `--strict-mcp-config`, inherits cwd and `Read`, `ask_claude_code.ts:29-48`, unlike the preproduction backend |
| Root router (eve, gemma4:26b) | `apps/agent/agent/agent.ts:8-13`, `instructions.md` | ✅ | ◐ routing hints in `instructions.md:9-32` | n/a | ✅ routing evals for 2 tools (`apps/agent/evals/routing/*.eval.ts`) | no `agent/skills/` or `agent/subagents/` directories exist yet |
| content-os `cos run` (summarise → rewrite → QC) | `~/cod/ship/content-os` | 🔧 not run here | ✗ | ✗ | ◐ | catalog row; audit §11 |

#### 1.2 Visual and media production

| Capability | Where it lives | Status | Card | Brand | Ladder | Evidence / note |
|---|---|---|---|---|---|---|
| Poster / infographic / carousel slide | Claude Code skill `~/.claude/skills/poster` + `~/bin/poster-build.ts` + MCP `~/bin/poster-mcp.ts` (tools `poster_canvases`, `poster_render`, `poster_fitcheck`, `poster_open`) | ✅ | ◐ richest card in the estate (archetype "right when", traps), but its own text says carousels belong to `~/lake/bin/carousel` (`SKILL.md:194-202`), and that wasn't surfaced at choice time | **✗ ADR 0003 two brands** (`SKILL.md:50-65`, `assets/poster.css`, gold `#F2B544` per assets#28) | ◐ "render, then LOOK" (`SKILL.md:100-121`); `fitcheck` is geometry only | the tool used for the GEO Part 1 carousel (lesson 1) |
| Carousel renderer (`scenario.json`: hook / point / cta) | `~/lake/bin/carousel` → `~/zix-freelancer-capture/org/capture-lake/scripts/render-carousel.ts` | 🔧 exists, unused for GEO | ✗ | ✗ ⚠ (unchecked) | ✗ | one of the "four duplicate carousel/card renderers" (`docs/CONTENT-AUTOMATION-ENVIRONMENT-AUDIT.md` §11) |
| GEO Part 1 carousel (EN + FA) | `content/series/geo-from-zero/part-1-carousel/` (poster-build specs, `carousel-scale.css`, `rerender.ts`) | ✅ rendered; owner judged it poor | ✗ | **✗** Leverage indigo/gold + AiAutoBiz teal (`README.md:3-5`) | **✗** rendered straight from the script | the failure behind #170 |
| Taban case-study cards and carousels | `~/mbaneshi-assets` `case-study-cards/system/tokens.css`; `content/case-studies/taban-dental/instagram/system/carousel.css` | ✅ | ✗ | ✗ gold `#F4C44E`, bg `#161616` (assets#28 table) | ✗ | |
| Title card (Blender) | eve tool `render_title_card.ts` → `packages/blender/templates/title_card.{ts,py}` | ✅ + routing eval | ◐ description = "use for…" | **✗** defaults navy/orange (`title_card.ts:22-32`), with a comment saying "until the unified…" | ✗ | |
| Device mockup (Blender) | eve tool `render_device_mockup.ts` | ✅ + routing eval | ◐ | ✗ ⚠ | ✗ | |
| AI images on free web credits | `apps/agent/adapters/chatgpt-images.ts` (attach over raw CDP) | ✅ Phase 0, script only, not an eve tool | ✗ | n/a (no text in pixels) | ✗ no gate before spending credits | `chatgpt-images.ts:4-26`; d-012 |
| Flow/Veo, Vids, Kling, CapCut, Suno, Udio | none (catalog rows marked ✋ manual) | ✋ | ◐ the catalog's "consequence" column | n/a | ✗ | `~/.claude/fa/2026-10-01-content-toolset-catalog.html` |
| Video edit / cut / caption | ffmpeg, melt (skill `~/.claude/skills/rendering-video-with-melt`), `~/obs/pipeline/reel.sh`, FableCut, Resolve (human seat, d-009) | ✅ tools; no eve tool | ◐ melt skill has "Use when" | ✗ | ✗ | audit §12; d-009 |
| Subtitles / transcription | whisper-cli; `dl_transcript` eve tool | ✅ | ◐ | ✗ (caption style not tokenised) | n/a | |
| Recording / ingest | eve `obs_*` (5 tools), `dl_*` (4 tools), watchers in `apps/agent/watchers/` | ✅ | ◐ one-line descriptions, e.g. `obs_start_recording.ts:6` "Start recording in OBS Studio." | n/a | n/a | |
| QC | ffprobe / ebur128 / vmaf, `poster_fitcheck` | ✅ CLI | ✗ | ✗ no brand-compliance check exists anywhere ⚠ | ◐ technical checks only; the GEO lesson says technical checks passed a visually poor set | memory `feedback_cheap_verification_ladder.md:11-14` |
| Asset record | `content.content_assets` (+ `payload.status` d-007, lineage d-008) | ✅ | n/a | n/a | n/a | |
| Publishing | `outbox` → Telegram only; Postiz (#157) not built | 🔧 / ⛔ | ✗ | ✗ | ✗ | d-012: official APIs only |
| Tool catalog (38 tools across 10 stages) | **only** `~/.claude/fa/2026-10-01-content-toolset-catalog.html` (Persian; columns: stage · tool · type · status · free cap or cost · main consequence) | 📄 a document, not data | ✗ no use-when / don't-when / how / traps / quality bar | ✗ "brand tokens: single source not decided" (now decided by d-013) | n/a | spec §10.3 plans `content.tools` "seeded from the 38-tool table" (`2026-10-01-preproduction-design.md:271`); #113 is the generator contract (body has no card fields) |
| Persian HTML digests | Claude Code skill `fa` | ✅ | n/a | ◐ own emerald identity; it's for the owner's reading, not public content ⚠ | n/a | |

#### 1.3 Skills: which follow the SKILL.md standard

- **Standard SKILL.md with `name` and `description` frontmatter.** That's every entry under `~/.claude/skills/`
  except `synced/` (an opaque UUID directory, no SKILL.md) and `solo-builder-flow.md` (a flat file with
  frontmatter).
- **Symlinked from `~/.agents/skills/`.** About 40 skills (research, code-review, grilling, to-spec, …) are
  symlinked in (`ls -la ~/.claude/skills`). That's an existing precedent for one shared skill source with several
  consumers.
- **eve consumes the same standard.** eve skills follow "the `SKILL.md` convention… a skill authored against that
  standard ports over as-is" (`apps/agent/node_modules/eve/docs/skills.mdx:6`). Packaged skills need
  `description` frontmatter, and eve reads only `description`, `license` and `metadata`. Other keys, `name`
  included, are a no-op (`skills.mdx:37-48`).
- **Content-related skills:**
  - **Visual output:** poster (234 lines, plus assets), rendering-video-with-melt.
  - **Writing:** linkedin-post, social, content-strategy, copywriting, edit-article, writing-fragments,
    writing-beats, writing-shape.
  - **Marketing:** lead-magnets, launch, competitors, product-marketing, offers, marketing-plan.
  - **Personal output:** fa.
  - **Research:** research.
- **None of them is brand-token aware. Only poster carries brand logic, and it's the retired logic.**

### 2. Constraints that shape the design

1. **No paid API.**
   - The owner has no budget for paid APIs. Free web-UI credits are the point
     (`memory/project_free_web_credits_no_api_budget.md:7-16`).
   - Subscription auth can't go through the Agent SDK. Both chat backends therefore spawn the `claude` CLI (d-004
     rationale, `ledger.jsonl` line 4).
   - So a judgment role has two model paths:
     - **(a) the `claude` CLI subprocess** on the keychain login;
     - **(b) local Ollama `gemma4:26b`**, which has vision, tools and thinking capabilities and a 262k context
       (`ollama show`; `apps/agent/agent/agent.ts:9-12`).

   An eve subagent's own `model` would have to be an Ollama provider model. Claude-grade judgment inside eve can
   only arrive as a tool that shells out to `claude` ⚠. The eve subagent docs show `model:
   "anthropic/claude-opus-4.8"`, which is a gateway or API model and off the table here
   (`node_modules/eve/docs/subagents/index.mdx:56-61`).
2. **The isolation pattern to copy.**
   - The preproduction claude backend runs `-p … --output-format json --permission-mode default --safe-mode
     --strict-mcp-config --tools <WebSearch,WebFetch | "">`.
   - It denies `Bash`, `Write`, `Edit` and `NotebookEdit` as defense-in-depth, and runs from an empty `mkdtemp`
     cwd (`packages/preproduction/backends/claude-cli.ts:7-27,38`).
   - **Gap for a visual critic:** the allowlist admits only web tools, so the model can't `Read` a rendered PNG. An
     image-reading critic needs `Read` scoped to a copied-in render directory (for example, the temp cwd holds only
     the renders) ⚠.
   - `ask_claude_code` doesn't follow this pattern (`ask_claude_code.ts:29-48`). It should be aligned, or
     specialists must not reuse it.
   - **Ops caveat:** `CLAUDE_CODE_OAUTH_TOKEN` in `apps/agent/.env` is revoked. CLI runs work only while it is
     unset (HANDOFF.md:46-48).
3. **Single Mac (M4), shared with the human.**
   - Browser jobs are paced by the governor modes PAUSE 0 · ACTIVE 1 · AWAY 3 · NIGHT 4, through pg-boss
     (`docs/superpowers/specs/2026-10-01-browser-automation-architecture-research.md:57-65`). That governor isn't
     built yet.
   - Ollama `gemma4:26b` is an 18 GB model, so it competes with Blender and Chrome for memory ⚠.
   - The specialists should run sequentially through the engine, not as a parallel swarm ⚠.
4. **Attach, never launch.**
   - Only `make -C ~/smart-standalone-harvestor chrome-up ALIAS=…` launches Chrome. Adapters attach over CDP, and
     under Bun that means raw CDP.
   - Claude sessions never spawn browsers ("one writer per profile").
   - Sources: `research…md:35-41,52-54`; `memory/feedback_browser_attach_never_launch_real_profiles.md`;
     HANDOFF.md:14-19.
   - A "designer" or "researcher" specialist must never get a browser-launch tool.
5. **d-012.**
   - Generation accounts are disjoint from brand and publishing accounts, and publishing goes through official
     APIs only (`ledger.jsonl:12`).
   - So a publisher specialist can't share a tool surface or credentials with the generation adapters.
6. **d-013.**
   - The site's design system is the single brand for every medium and language. The poster ADR 0003 split is
     retired (`ledger.jsonl:13`).
   - Token source: `~/dc/mbaneshi-ir-site/branding/palette.css:9-38` (9 `--c-*-base` values, 9 `--g-*` gradients,
     5 neutrals), plus `DESIGN.md:21-66` for the rules (chips only, mono for metadata only, Vazirmatn, no shadows,
     contrast ≥ 4.5:1).
   - The rationale says: "brand compliance is checked at the storyboard stage before rendering", so the gate is
     already part of the decision.
   - Voice and banned phrases live in `branding/brand-kernel.yaml:100-103`.
   - **Drift inside the source:** DESIGN.md refers to a `mint` colour (lines 59, 72, 99) that has no token in
     its colour table or in `palette.css` ⚠. The token file needs to resolve that.
7. **d-005.** mytodo is the coordinator. It reuses the estate's working tools as eve tools and never rewrites
   them (`ledger.jsonl:5`, `CLAUDE.md:9-12`). So the specialists wrap `poster-build`, the capture-lake carousel,
   Blender, melt and whisper, not new renderers.
8. **The architecture principles.**
   - One file per capability; the filename is the tool name.
   - `instructions.md` is the only "when" text.
   - The router is small and local; frontier models go only where they're needed.
   - Registries over hardcoded lists; generic buckets with discriminators.
   - Sources: `2026-09-14-architecture-principles.md:34-48,60-67,85-93`; preproduction spec §3 (lines 52-74).

   For specialists this means: each specialist is a directory (eve's own convention is `agent/subagents/<id>/`,
   `subagents/index.mdx:52-61`), each card is a row or file, and each new stage is a recipe entry. No new
   dispatch branches.
9. **Records.**
   - Every produced artifact is a `content_assets` row with `payload.status` (d-007) and `parents` (d-008), under
     one media root, `<data dir>/` (d-010).
   - The GEO carousel already follows this (`part-1-carousel/README.md:10-12`).
10. **Process.** Every change goes issue → worktree → PR (memory `feedback_no_direct_dev_edits.md`). The RFC
    ships as a spec file plus a Discussion (#170 "Output").

### 3. Proposal skeleton for the RFC

#### 3.1 Principle: the engine is the spine; specialists are runners; eve hosts them

```
idea ─▶ [engine: recipe snapshot, kinds, gates, versions in content_assets]
          │ stage.runner = { type: "agent", agent: "<specialist>", … }
          ▼
      agent runner ──▶ specialist package: instructions + skills + tool allowlist + model path
                         │ returns JSON for the stage's docKind
          ▲              ▼
      Zod + check() + gate (approve / notify / auto)  ◀── critic stages are just more stages
```

- **The engine stays deterministic.** It keeps owning order, validation, retries and gates. Specialists never
  call each other directly; the recipe sequences them ⚠. This keeps eve's "background cohort" semantics out of
  the critical path.
- **Two hosts for one specialist definition:**
  - **Engine-hosted** (the default, used by the dashboard and the CLI): the `agent` runner turns the specialist's
    folder into an isolated `claude -p` call or an Ollama call.
  - **eve-hosted** (conversational): the same folder is mounted as `apps/agent/agent/subagents/<id>/`, so chat can
    say "storyboard this run". Its model is `ollama("gemma4:26b")`, and it gets one tool that calls the engine ⚠.

#### 3.2 Roster

The ladder rungs come from `feedback_cheap_verification_ladder.md:7-9`: references → concept and hook →
storyboard → wireframe → one render → full set → AI generation.

**Researcher**
- **Stages and kinds:** `research` (exists); new `references` (top posts in the niche for the format).
- **Model path:** claude CLI with `WebSearch` and `WebFetch`, isolated as today.
- **Tools and skills:** web tools; `dl_transcript` / `dl_inspect` for reference videos; skill `research`.
- **Gate:**
  - `research`: the fact-ID discipline (exists), plus `thin_research`, which forces `approve`;
  - `references`: `approve`, the owner confirms the study.

**Storyboarder**
- **Stages and kinds:** new `storyboard`, placed after `script` and before or replacing `shot_list` ⚠. One row
  per slide or beat: job · visual device · copy EN/FA · CTA · `brandTab` (one of the 9) · `archetype` / tool
  family.
- **Model path:** claude CLI, no tools; or Ollama for drafts.
- **Tools and skills:** read-only access to the brand tokens and tool cards. Skills: `storyboard` (new),
  `brand-mbaneshi` (new), `social` / `copywriting` as references.
- **Gate:** `approve`, plus deterministic checks:
  - each slide has exactly one idea;
  - the overlay length fits the canvas;
  - the brand tab is a valid token;
  - hashtag policy (see Q4);
  - banned phrases from `brand-kernel.yaml:102`.

**Critic (judge)**
- **Stages and kinds:** new `critique` after `storyboard`, `wireframe` and `render`. It scores a rubric:
  - stops the scroll in about 1 s;
  - one idea per slide;
  - a visual device on every slide;
  - save-worthy;
  - the CTA has a comment keyword and a lead magnet;
  - brand compliance.
- **Model path:**
  - text rungs: claude CLI, no tools;
  - image rungs: claude CLI with `Read` scoped to a copied render directory, or gemma4 vision via Ollama
    `images[]` (the backend needs a small extension).
- **Tools and skills:** read-only, plus the `critique-rubric` skill.
- **Gate:**
  - The critic never approves; it can only **block or annotate**. Its `flags` force the next gate to `approve`
    through the existing mechanism (`engine.ts:24-27`).
  - It runs on a different model or prompt from the producer ⚠ (the evaluator-optimizer pattern).

**Designer (renderer)**
- **Stages and kinds:** new `wireframe` (1–2 slides at low fidelity), then `render_one`, then `render_set`.
  Outputs are `content_assets` rows with media.
- **Model path:** the deterministic `tool` runner. An LLM only fills specs (JSON) from the approved storyboard.
- **Tools:** eve or engine tools `render_card_set`, a carousel tool that wraps the capture-lake renderer or a
  token-driven `poster-build` (decision Q2), `render_title_card`, and `render_device_mockup`. All read the
  tokens. Skills: `poster` (rewritten for d-013), `rendering-video-with-melt`.
- **Gate:** `approve` after `render_one`, before the full set. `poster_fitcheck` geometry checks plus a token
  linter (no hex value outside the token file) run as `check()`.

**Producer (AI generation)**
- **Stages and kinds:** executes `step_map` image and video steps last (harness slice 5,
  `preproduction-design.md:274-275`).
- **Model path:** a deterministic adapter (attach over CDP); an LLM only for the repair step
  (`research…md:42-50`).
- **Tools:** the generator-contract tools (#113), leased through the governor or pool.
- **Gate:** `approve` before any credit is spent. Failure outcomes are data (`needs_login`, `quota_exhausted`, …).

**Publisher**
- **Stages and kinds:** schedule and publish (#157 Postiz).
- **Model path:** none, deterministic.
- **Tools:** the Postiz or outbox publisher interface. It can **never** be on the same allowlist as the generator
  tools (d-012).
- **Gate:** `approve` always ⚠.

The **router** (the existing eve root on gemma4) stays a router, `architecture-principles.md:45-48`.

#### 3.3 Engine change: an `agent` runner (and opening the runner registry)

- **Open the runner registry.** Change `RunnerSpec` (`types.ts:6-9`) and `defaultRunners()`
  (`runners/index.ts:10-12`) from a closed union to a registry keyed by `type`, mirroring
  `registerBackend` / `registerRecipe` / `registerKind`. Then `runners/agent.ts` is "adding a file". The current
  `EngineDeps.runners` type (`engine.ts:6`) also hard-codes the three names.
- **The spec shape:** `{ type: "agent", agent: "storyboarder", backend?: "claude" | "ollama", tools?: string[],
  skills?: string[] }`. The runner:
  1. loads `<agentDir>/instructions.md` and the listed skills' `SKILL.md` bodies as the system part of the prompt,
     doing progressive disclosure statically: only the declared skills, never the whole library;
  2. loads the relevant **tool cards** and the **token file** as data;
  3. calls the backend with the specialist's allowlist;
  4. returns JSON for the `docKind`.

  `llmRunner` already does steps 3 and 4 (`runners/llm.ts:17-45`). `agent` can be `llm` plus a context assembler,
  so it's a small diff ⚠.
- **Provenance.** `producedBy` (`types.ts:52-57`) gains `agent` and the skill versions, so each document records
  which specialist, skills and tokens made it.

#### 3.4 Where things live

- **Specialist definitions:** `packages/specialists/<id>/` with `agent.ts` (eve `defineAgent` with a
  `description`), `instructions.md`, `skills/`, `tools.json` (the allowlist) ⚠. eve mounts them under
  `apps/agent/agent/subagents/<id>/` by symlink or re-export (whether the eve compiler follows symlinks is
  unverified ⚠), and the engine's `agent` runner reads the same folder.
- **Tool cards:**
  - The source of truth is `content.tools`, the bucket the spec already plans (`preproduction-design.md:271`).
  - Each row's `payload` holds the card: purpose · use when · **don't use when** · in → out · invoke · traps ·
    quality bar plus a reference example · cost · `brandAware` · `ladderRung`.
  - It's seeded from the 38-row catalog. Persian and English labels are a rendering concern.
  - Mirror each card as `cards/<tool>.md` (generated) so Claude Code and eve skills can load it; eve tool
    `description` strings should be generated from the card's purpose and use-when ⚠.
  - "When a tool surprises you, add the trap to its card" (`feedback_tool_cards_when_how.md:15-16`) becomes a row
    update.
- **Brand tokens:**
  - One machine-readable file (assets#28 step 2, e.g. `brand/tokens.json`), generated from or owned beside
    `~/dc/mbaneshi-ir-site/branding/palette.css`.
  - Consumed by CSS generation (website, cards, carousel, poster), Blender template defaults, the Resolve kit, the
    storyboard `check()` and the critic rubric.
  - Exposed to agents as a `brand-mbaneshi` skill (rules from DESIGN.md and the kernel voice) plus a
    `brand_tokens` read tool ⚠.
  - Which repo owns the file is open (Q1).
- **Skills: one source, two consumers.**
  - Author content skills once, in SKILL.md form, in one directory (candidates: `~/.agents/skills/`, already the
    shared source for about 40 Claude Code skills, or a `skills/` folder in mytodo).
  - Claude Code picks them up through `~/.claude/skills/<name>` symlinks, as it does today.
  - eve picks them up through `apps/agent/agent/skills/<name>/SKILL.md` (packaged form; needs `description`;
    eve ignores `name`, `skills.mdx:37-48`).
  - The engine's `agent` runner reads the same files.
  - The poster skill is rewritten for d-013, and its ADR 0003 table is removed.

#### 3.5 New recipe shape (sketch)

`instagram_set_v2`:

```
idea → angles(pick) → references(approve) → research → brief → script(pick) → storyboard(approve)
→ critique(flags) → shot_list → step_map → wireframe(approve) → render_one(approve) → render_set
→ [AI steps last]
```

- The recipe is data; no engine change beyond §3.3 ⚠.
- `brief.brandRules` becomes `brand: { tokensVersion, tab }` instead of free strings, and the brief prompt is fed
  from the brand skill.
- `script.hashtags` gets its minimum relaxed or set per platform (Q4).

### 4. Open questions only the owner can answer (phrased as decisions)

1. **The token file's home.**
   - (a) `~/dc/mbaneshi-ir-site/branding/tokens.json`: the site is the source, and others copy or generate from
     it;
   - (b) `mbaneshi-assets/brand/` as assets#28 proposes;
   - (c) a mytodo package.

   Also: who resolves the stray `mint` colour in DESIGN.md?
2. **Carousel renderer of record.**
   - (a) a new token-driven carousel mode inside `poster-build`;
   - (b) adopt the capture-lake `render-carousel.ts` (`scenario.json` hook / point / cta), which the poster skill
     itself recommends (`SKILL.md:199-202`);
   - (c) a new mytodo package.

   The other renderers get retired. There are four today.
3. **Judgment model per role.** Is the claude CLI (subscription, sequential, about 5–10 min per stage today) the
   default for the critic and the storyboarder, with gemma4 only for drafts? Or does gemma4, which is local and
   has vision, take the critic role to save subscription quota?
4. **The hashtag policy.**
   - The brand kernel says zero hashtags (`brand-kernel.yaml:103`).
   - The script kind requires them (`kinds/script.ts:23`).
   - The GEO series plans 8–11; the linkedin-post skill uses 3–5.

   Decide one policy, per platform if needed, and encode it in the tokens or brand skill.
5. **Ladder strictness.**
   - Which rungs are mandatory `approve` gates and which are `notify`?
   - Is the reference study required only for a new format?
   - Must the critic's flags block, or only annotate?
6. **One skill source location.**
   - (a) `~/.agents/skills/` (machine-global, shared with Claude Code, outside git for mytodo);
   - (b) a versioned `skills/` folder in mytodo, symlinked into `~/.claude/skills` and into eve.

   Content skills are a mytodo asset, and that argues for (b) ⚠.
7. **eve's role.**
   - (a) Engine-hosted specialists only, with eve as a chat front door to the engine.
   - (b) Also declare eve subagents for ad-hoc conversational use. That doubles the surface; it needs an Ollama
     model per subagent, plus a claude-CLI tool for anything frontier.
8. **Catalog first or specialists first?** Should `content.tools` with the card fields (#113's catalog half) land
   *before* the designer specialist, so the designer chooses tools from cards from day one? Or should the first
   slice be storyboard plus critic only, text rungs with no rendering, as the cheapest proof of the ladder?

### 5. Gaps in this slice

- **The 38-tool table** was found only in `~/.claude/fa/2026-10-01-content-toolset-catalog.html`, through
  claude-mem observation #44783. The file has 48 `<tr>` rows: 9 metadata rows, 1 header and 38 tool rows. Neither
  issue #113 nor any repo doc holds it.
- **Not inspected:**
  - `apps/web`'s dashboard code;
  - the capture-lake carousel renderer's internals;
  - whether eve follows symlinked skill or subagent directories at compile time.
