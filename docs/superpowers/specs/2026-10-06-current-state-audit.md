# Current-state audit — eve · Supabase · Next.js · evals

- **Date:** 2026-10-06
- **Commit audited:** `dev` @ `885b9c7`
- **Status:** read-only discovery, accepted as the current-state baseline for the approved target architecture (2026-10-06).
- **Method:** four parallel read-only audits (eve runtime, Postgres/Supabase, Next.js, repo + evals),
  then synthesis. The two highest-impact claims were re-verified by the lead (see §K).
- **Tags:** `[SOURCE]` documented in repo/eve docs · `[OBSERVED]` confirmed from code, tests, live DB
  or running processes · `[INFERENCE]` reasoned, not proven · `[UNKNOWN]` not established.
- **Side effects of the audit:** none in the repo or the database. Two notes:
  - `bun test` in `apps/agent` ran against the live DB, because Bun auto-loads `.env`. Its rows are
    `status=test` and clean themselves up: 0 rows were created in the last 3 h, checked after the run.
  - `eve build` refreshed the gitignored `.eve/agent-summary.json`.

---

## A. Current state summary

**The system works as a single-user local workstation, not yet as an observable or controllable operating
system.**

**Processes:** three long-lived processes run on the owner's Mac.
- `next dev` (:47913)
- `eve dev` (:2000)
- self-hosted Supabase in Docker

Each was started by hand in a terminal, except a launchd job that reconciles spend. `[OBSERVED]`

**eve is a thin router.**
- **The model:** AvalAI `gpt-6-luna`, with Ollama `gemma4:26b` as fallback.
- **The routing:** a 34-line `instructions.md` routes requests to 20 authored tools.
- **The live tool surface:** eve also exposes 10 framework default tools (`bash`, `read_file`,
  `write_file`, `web_fetch`, `web_search`, `agent`, …). **All 30 tools run without approval.**
  - The model has already used `bash` 8 times, on 2026-10-04.
- **Missing:** skills, subagents, hooks, schedules and memory.
- **Sessions:** persist only in eve's dev "local world" on disk (`apps/agent/.eve/.workflow-data`).
- **Traces:** written as local OTLP-JSON files, not exported anywhere. `[OBSERVED]`

**Postgres is the durable record for what the apps choose to write:**
- tasks
- chat transcripts (a copy, written by the web app)
- preproduction runs
- `content_assets`, the production record

The schema is clean: the live DB matches all 14 migrations. `[OBSERVED]`

Several things are not durable in Postgres:
- Tool calls, eval results, spend, eve sessions and the `ask_claude_code` session link live in files,
  in memory, or nowhere.
- Migrations are applied by hand, and nothing records which ones were applied.
- RLS is enabled but bypassed: every app connects as a `BYPASSRLS` role.
- There is no full DB backup. `[OBSERVED]`

**Next.js is a mixture.** `[OBSERVED]`
- It is mainly a single-user dashboard and back-office app.
- It is a small API layer.
- It is a reverse proxy to eve (`/eve/v1/*`).
- It is a **local control plane in its own right**: it spawns `claude` CLI runs and detached
  preproduction workers, and it drives OBS directly, without going through eve.
- It has no authentication.

**Evaluation is narrow and manual.** `[OBSERVED]`
- 332 deterministic tests pass, 1 fails, and 1 package hangs.
- There is no CI.
- Routing evals cover 2 of the 20 tools.
- There is one LLM quality eval, for storyboards; its last recorded run fails its own criterion.
- No eval results are persisted or compared across versions.
- Real-world outcomes are not evaluated at all.

---

## B. System map (current, not intended)

```
                              OWNER (browser, local or tailnet; no auth)
                                         │
                     ┌───────────────────┴────────────────────────────┐
                     ▼                                                │
        NEXT.JS  next dev :47913  (apps/web)                          │
        ├─ RSC pages ──── Drizzle (postgres role, BYPASSRLS) ─────────┼──────┐
        ├─ server actions ── spawn `bun preproduction/cli.ts` ──┐     │      │
        │                  └─ OBS WebSocket / `open -a OBS` ─────┼──► OBS     │
        ├─ /api/chat/direct ── spawn `claude -p` (Backend A) ────┼──► Claude CLI (subscription)
        ├─ /api/chat/record ── chat.* bookkeeping                │     │      │
        ├─ /api/content/thumbnail ── ~/.mytodo/thumbnails        │     │      │
        └─ rewrite /eve/v1/* ───────────────┐                    │     │      │
                                            ▼                    │     │      │
        EVE  eve dev :2000  (apps/agent; manual, no supervisor)  │     │      │
        ├─ model: @reelwright/models orchestrator (AvalAI → Ollama) ──────────► spend JSONL
        ├─ 20 authored tools + 10 default tools, approval: none  │     │      │
        │   ├─ write_task ───────────────────────────────────────┼─────┼──► tasks.tasks
        │   ├─ ask_claude_code ── spawn `claude -p` ─────────────┼─────┼──► Claude CLI
        │   ├─ generate_image / synthesize_speech ── AvalAI (paid)┼─────┼──► content_assets + files
        │   ├─ render_* (Blender, carousel) ─────────────────────┼─────┼──► content_assets + files
        │   ├─ obs_* ────────────────────────────────────────────┼─────┼──► OBS
        │   ├─ dl_* ── DL Sidecar :17651                         │     │
        │   ├─ start_preproduction / advance_run / regenerate ───┘     │
        │   └─ bash / read_file / write_file (Docker sandbox), web_fetch (host)
        ├─ sessions: .eve/.workflow-data (disk, gitignored)
        └─ traces:   .eve/traces/v1 (disk; not exported)
                                            │
        PREPRODUCTION WORKER (detached bun process, spawned from web OR eve)
        └─ claude CLI backend ─── content.runs + content_assets(stage docs)
                                            │
        SUPABASE (docker, PGDATA bind-mounted inside repo checkout) ◄──────────┘
        └─ Postgres 17: public.* / tasks.* / chat.* / content.*
           (Auth, Storage, Realtime, PostgREST, edge functions: running, unused)

        FILES  <data dir> (5.4 GB media, spend JSONL, sessions)  ·  ledger.jsonl / docs (git)
        NOT RUNNING: obs-recording-watcher, dl-watcher, supervisor (d-015, unbuilt)
```

---

## C. Component inventory

| Component | Exists | Purpose | Source of truth | Evidence | Confidence |
|---|---|---|---|---|---|
| eve root agent | yes | route requests to tools | `apps/agent/agent/{agent.ts,instructions.md}` | `GET :2000/eve/v1/info` | OBSERVED |
| eve authored tools | 20 | capabilities | `apps/agent/agent/tools/*.ts` (one file per tool) | info JSON, `ls` | OBSERVED |
| eve default tools | 10 + `connection_search` | framework built-ins (bash, files, web, agent, todo, …) | eve 0.54.3 defaults; not disabled | info JSON `composition.disabled=[]` | OBSERVED |
| eve approvals | **no** | — | — | all 30 `requiresApproval:false`; grep finds prose only | OBSERVED |
| eve skills / subagents / hooks / schedules / memory | **no** | — | — | info JSON: all empty | OBSERVED |
| eve session store | yes (dev local world) | durable sessions/turns | `.eve/.workflow-data` (`world-local@5.0.0-beta.43`, 88 runs, 26 MB) | `version.txt`, file counts | OBSERVED |
| eve traces | yes (local files) | spans incl. tool args/results | `.eve/traces/v1` (28 traces) | grep `execute_tool` | OBSERVED |
| OTel export | **no** | — | — | no `instrumentation.ts`, no `OTEL_*`; collector belongs to `~/m4-infra` | OBSERVED |
| eve process supervision | **no** | — | manual `eve dev` in a terminal | `ps`, `launchctl list` | OBSERVED |
| Model layer | yes | job→model chain, budget guard, spend log | `packages/models` (d-016) | `jobs.ts:22-31`, `model.ts:64-150` | OBSERVED |
| Spend ledger | yes (files) | AvalAI cost record | `<data dir>/spend/avalai-YYYY-MM.jsonl` + launchd reconcile (77 runs, exit 0) | `launchctl print` | OBSERVED |
| Postgres schema | yes | durable app state | `packages/db/domains/*/schema.ts` + `migrations/0000–0013` | live DB matches files exactly | OBSERVED |
| Migration tracking | **no** | — | human memory | `drizzle.__drizzle_migrations` exists, 0 rows | OBSERVED |
| RLS | on, ineffective | org isolation | migrations 0001/0003/0005/0007/0010 | app role `postgres` has `rolbypassrls=t` | OBSERVED |
| Auth (Supabase GoTrue) | running, unused | — | — | `supabase.ts` imported by nothing; no middleware | OBSERVED |
| Storage / Realtime / PostgREST / edge fns | running, unused | — | — | 0 buckets, 0 subscriptions, stock functions only | OBSERVED |
| DB backup | **no (full)** | — | — | `<data dir>/backups/` = 2 registry dumps | OBSERVED |
| `content_assets` | yes | production record (d-007), lineage (d-008) | `content.content_assets` (137 rows) | psql group-by | OBSERVED |
| `content.runs` | yes | preproduction run state | `packages/preproduction/store/db.ts` | 9 rows (7 done, 2 awaiting_approval) | OBSERVED |
| `tasks.*` | yes | GTD tasks + event log | `tasks.tasks` (39), `task_events` (8) | psql | OBSERVED |
| `chat.*` | yes | conversation copy (direct + eve) | written by `apps/web/api/chat/*` | 27 conv / 74 msg / 0 tool msgs | OBSERVED |
| Next.js app | yes | dashboard + app + API + proxy + local control plane | `apps/web/src/app/[domain]/[[...rest]]` + `domain_registry` | route inventory, curl 200s | OBSERVED |
| Web auth | **no** | — | — | no middleware; binds `*:47913`; tailnet origin allowed | OBSERVED |
| Preproduction engine | yes | staged pipeline with human gates | `packages/preproduction` | 107 tests pass | OBSERVED |
| Media contract | yes | producer output contract + on-disk validation | `packages/media` (d-006) | 7 tests pass | OBSERVED |
| Watchers (OBS, DL) | code yes, **not running** | record recordings/downloads into `content_assets` | `apps/agent/watchers/*` | `ps` | OBSERVED |
| Supervisor (d-015) | **no** | — | spec only | no tables, no schedule, no launchd | OBSERVED |
| Inventory `sources`/`sync_runs` (d-003) | **no** | — | ledger only | not in any schema | OBSERVED |
| Unit tests | yes | deterministic checks | per-package `bun test` (~350) | §F | OBSERVED |
| CI | **no** | — | — | no `.github/` | OBSERVED |
| Agent routing evals | 2 of 20 tools | tool selection | `apps/agent/evals/routing/` | files | OBSERVED |
| LLM quality eval | 1 case | storyboard + critic | `packages/preproduction/evals/geo-part-1` | committed `report.md` | OBSERVED |
| Eval result store | **no** | — | — | `.eve/evals/` absent; no table | OBSERVED |
| Decisions | yes | locked direction | `ledger.jsonl` (17) | statuses partly stale | SOURCE |
| Narrative state | yes, stale | handoff | `HANDOFF.md` (last touched #261) | 0 mentions of AvalAI | OBSERVED |

---

## D. Data flow — real hops

| Flow | Hop | Exists? | Evidence |
|---|---|---|---|
| **Chat via eve (Backend B)** | browser → Next | yes | `useEveAgent` in `chat-view.tsx:242` |
| | Next → eve | yes, via HTTP rewrite proxy (not in-process) | `next.config.ts:12-14`; `/eve/v1/health` ready |
| | eve → model | yes (AvalAI → Ollama) | `agent.ts:11`, trace span names |
| | eve → tools | yes, no approval | info JSON |
| | tools → Postgres | **only some tools** (write_task, media producers, preproduction) | §E table |
| | eve → Postgres (session/turn/tool calls) | **no**; eve stores to disk | `.eve/.workflow-data` |
| | Next → Postgres (chat copy) | yes, browser-triggered `/api/chat/record` start/session/turn | `record/route.ts:38-84` |
| | Postgres → Next (history) | yes; fallback when eve can't replay | `chat-view.tsx:317-320` |
| **Chat direct (Backend A)** | browser → Next → `claude -p` | yes, **eve not involved** | `api/chat/direct/route.ts` |
| **Preproduction from dashboard** | Next server action → engine (DB) → detached CLI worker | yes, **eve not involved** | `preproduction-actions.ts:16-24` |
| | worker → Postgres → Next | yes, Next polls every 4 s (no realtime) | `auto-refresh.tsx:7-14` |
| **Preproduction from eve** | eve tool → same engine → same worker | yes (a second, parallel control path) | `start_preproduction.ts`, `advance_run.ts` |
| **OBS control** | Next server action → OBS | yes, **bypasses eve** | `template-actions.ts`, `obs-actions.ts` |
| | eve tool → OBS | yes, no approval | `obs_*` tools |
| **Content assets view** | Postgres → Next | yes, but **only `obs_recording`** in the content UI | `page.tsx:228-232` |
| **Recording/download → DB** | watcher → `content_assets` | code exists, **not running** | `ps` |
| **Speech output → DB** | `synthesize_speech` → `content_assets` | path exists; **0 `generated_speech` rows**, real TTS went through scripts | psql |
| **Tool calls → Next** | — | **missing**: never persisted to DB, no UI | 0 `tool` messages |
| **Evals → DB/Next** | — | **missing** | §F |
| **Spend → Next** | JSONL files → `/spend` page | yes (files, not DB) | `spend-view.tsx:36` |

**Missing links relative to the stated direction (described, not designed):**
1. eve ↔ Postgres for sessions, turns and tool calls.
2. eval results → any store.
3. A single control path into the engine and OBS.
4. Auth on the human → Next hop.
5. An approval surface between eve and side-effecting tools.

---

## E. eve state model — where things live today

| Entity | Lives in | Survives restart? | Visible in Next? | Tag |
|---|---|---|---|---|
| Sessions / turns / steps / events / waits | `apps/agent/.eve/.workflow-data` (local world, serialized, gitignored, not backed up); 27 sessions parked "running" across 9 old dev snapshots | yes (disk); resume across snapshots **[UNKNOWN]** | via eve replay only | OBSERVED |
| Chat transcript (eve) | copy in `chat.conversations(mode=eve, agent_session_id)` + `chat.messages`; only for sessions started from the web | yes | yes | OBSERVED |
| Chat transcript (direct) | `chat.*` + Claude CLI session files in `~/.claude` | yes | yes | OBSERVED |
| `ask_claude_code` session link | in-process `Map` (`ask_claude_code.ts:17`) | **no** | no | OBSERVED |
| Tasks | `tasks.tasks` (20 eve / 19 dashboard); `task_events` written only by the dashboard | yes | yes | OBSERVED |
| Runs | `content.runs` (preproduction only); lock never expires (HANDOFF:40) | yes | yes | OBSERVED |
| Events | eve workflow events (disk); `tasks.task_events` (dashboard only); no general event table | partial | no | OBSERVED |
| Tool calls | eve traces + workflow data only (args **and** results, in plain JSON) | yes (disk) | **no** | OBSERVED |
| Artifacts | files in `<data dir>` + rows in `content_assets` (status, params, outputs, lineage as `parents` **or** `parentIds`) | yes | partial (obs_recording, run docs) | OBSERVED |
| Approvals | none in eve; engine gates (`awaiting_approval`) in `content.runs`, acted on via dashboard | yes | yes (runs only) | OBSERVED |
| Evaluations | stdout; GEO `report.md` overwritten in git; `.eve/evals/` never kept | git only | no | OBSERVED |
| Spend | `<data dir>/spend/*.jsonl` | yes | `/spend` | OBSERVED |
| Decisions | `ledger.jsonl` (git) | yes | no | SOURCE |

---

## F. Evaluation model

**Test results** (2026-10-06, per package `bun test`): `[OBSERVED]`

| Package | Pass | Fail | Skip |
|---|---|---|---|
| blender | 68 | 0 | 0 |
| carousel | 35 | 0 | 0 |
| **db** | **hangs (>6 min)** | — | — |
| dl | 6 | 0 | 0 |
| generate | 13 | 0 | 0 |
| media | 7 | 0 | 0 |
| models | 23 | 0 | 0 |
| obs | 2 | 0 | 0 |
| preproduction | 107 | 0 | 4 |
| **resolve** | 13 | **1** | 14 |
| apps/agent | 18 | 0 | 0 |
| apps/web | 40 | 0 | 0 |

The `resolve` failure is `offline.test.ts:37`: it expects 410 methods and gets 416. It reads the installed
Resolve's docs, so it depends on the state of this machine.

**Can be evaluated today**
- **Deterministic code behaviour:**
  - schemas
  - engine
  - stores
  - producers with faked externals
  - the media contract
  - brand hex guard
  - eve bundling (`eve_build.test.ts`)
- **Produced media**, on disk: the `packages/media` validation checks and the `validate_output` stage,
  recorded as `content_assets.status`.
- **Routing for 2 tools** (`render_title_card`, `render_device_mockup`): deterministic assertions over a
  non-deterministic model. Each run is paid and manual.
- **Storyboard quality on one frozen case:** hard checks plus an LLM critic with 6 rubrics. The last
  recorded result is **failing** (`fresh: critic verdict` ❌).

**Cannot be evaluated today**
- **Routing for 18 tools**, misuse of default tools ("must not call bash"), and `ask_claude_code`
  fallback.
- **Agent regressions across versions.** There is no stored baseline, no result history and no CI.
  Evals are not tied to a prompt or model version beyond `producedBy.prompt` strings in run docs.
- **Comparison between runs**, except by diffing a `report.md` that each run overwrites in git.
- **Real task outcomes:** published reach, engagement, leads.
- **eve session quality.** Tool calls aren't in the DB, so nothing can query them.

**How it runs:** by hand, one package at a time. There is no root test command and no CI.
- Whether DB-gated tests write to the live DB depends on the cwd (Bun's `.env` auto-load). `[OBSERVED]`
- `just eval` runs the GEO eval, not the eve routing evals. #286's acceptance line points at the wrong
  command. `[OBSERVED]`

---

## G. Contradictions

| # | Claim (where) | Reality | Tag |
|---|---|---|---|
| 1 | d-014 §7: default shell/file/web tools disabled | enabled; `bash` used 8× on 2026-10-04 | OBSERVED |
| 2 | 2026-10-06 contract spec §B: "file tools reach only the sandbox" as structural safety | true for `bash`/`read_file`/`write_file`; **`web_fetch` runs on the host**, and authored tools write host paths + DB | OBSERVED/SOURCE |
| 3 | d-015: "all state stays in Postgres, never only in a parked eve session" | eve sessions, tool calls, `ask_claude_code` link live outside Postgres | OBSERVED |
| 4 | d-014 §7: "eve is the front door" | dashboard actions, direct chat and OBS control bypass eve; two control paths into one engine | OBSERVED |
| 5 | HANDOFF:586 "RLS everywhere" | policies on, app role bypasses them; memberships policy likely self-recursive | OBSERVED/INFERENCE |
| 6 | HANDOFF:127 / plans: "no drizzle migration table" | table exists, empty; `drizzle-kit migrate` would replay from 0000 | OBSERVED/INFERENCE |
| 7 | d-008: lineage = `payload.parents` | preproduction writes `parentIds` on all 76 docs; producers write `parents` | OBSERVED |
| 8 | d-007: every row has `payload.status` | one `generated_image` row lacks it | OBSERVED |
| 9 | d-003 locked: `sources` + `sync_runs` | tables don't exist | OBSERVED |
| 10 | d-006: Resolve adopts the media contract | `packages/resolve` imports nothing from `media` and has no importers; live Resolve MCP is external | OBSERVED |
| 11 | d-010: session records in `docs/sessions/` | 3 in git vs 10 dirs in `<data dir>/sessions/` | OBSERVED (relation UNKNOWN) |
| 12 | d-004 still `locked`; d-002 still `proposed` | superseded by d-016 / retired | SOURCE |
| 13 | HANDOFF: shell "nothing built"; chat on Ollama; `/api/chat/eve` | #245–247 merged; AvalAI first; route deleted (#270) | OBSERVED |
| 14 | architecture-principles: instructions.md is the only routing surface; root = Ollama | tool descriptions route `generate_image`/`synthesize_speech`; root = AvalAI | OBSERVED |
| 15 | d-016: drafts move to AvalAI | every `instagram_set` stage uses the `claude` backend | OBSERVED (intent UNKNOWN) |
| 16 | Global rule: Bun runtime, no `tsc` | eve runs on Node 24; agent has `"typecheck": "tsc"`; TS 5.9 + 7.0 in lockfile | OBSERVED |
| 17 | `apps/agent/AGENTS.md` (Vercel `eve deploy`) | runs local-only on `eve dev` | SOURCE |
| 18 | d-016: ChatGPT browser automation forbidden | `adapters/chatgpt-images.ts` still present and writes `content_assets` | OBSERVED |
| 19 | Env naming | `MYTODO_DATA_ROOT` vs `MYTODO_DATA_DIR` for the same root | OBSERVED |
| 20 | Dev-push exception (HANDOFF house rules) | memory says no exceptions; practice follows memory | SOURCE |

---

## H. Gaps

### CRITICAL
1. **No human gate on side effects.** 30 tools, 0 approvals: paid generation, OBS (physical), host
   `web_fetch`, sandbox `bash`. `[OBSERVED]`
2. **No authentication.** Next binds all interfaces and allows the tailnet origin. Through it, anyone who
   can reach the machine reaches eve, OBS, the `claude` CLI and paid workers. `[OBSERVED]`
3. **No full database backup.** PGDATA is a bind mount inside the repo checkout, the same shape as the
   2026-09-17 near-loss. `[OBSERVED]`
4. **Migration state is unrecorded.** Migrations are applied by hand, the tracking table is empty, and a
   standard migrate run would fail or half-apply. `[OBSERVED/INFERENCE]`
5. **Agent state is outside the durable store.** Sessions and tool calls live in eve's dev local world on
   disk (not backed up, tied to dev snapshots). The agent runs under no supervisor. `[OBSERVED]`
6. **Agent regressions are undetectable:** 2/20 routing evals, no CI, no stored results. `[OBSERVED]`

### IMPORTANT
- RLS bypassed. The org is a hard-coded constant in at least 5 files. The memberships policy is likely
  recursive.
- Two control paths into preproduction and OBS (web actions vs eve tools).
- Tool calls, eval results and spend are not in Postgres.
- `content_assets` has no actor or `updated_at`. Only the dashboard writes `task_events`.
- `ask_claude_code` has no timeout and swallows stderr and exit codes (a failure comes back as an empty
  answer). Its session map is in memory.
- The preproduction lock never expires, which can wedge a run.
- The watchers are not running, so new recordings and downloads go unrecorded.
- Traces hold full tool args and results in plain files and are not exported.
- The lineage key is split (`parents`/`parentIds`). #122 (a lineage column) is still pending.
- HANDOFF.md, required reading, is materially stale. Ledger statuses are stale.
- `packages/db` tests hang. One `resolve` test fails. Test DB writes depend on the cwd.
- Thumbnail route interpolates an unvalidated `id` into a path. `updateTaskStatus` casts an unvalidated
  enum.
- `.playwright-mcp/` is untracked and not ignored.
- #286 cites the wrong eval command.

### DEFERRED
- Supervisor (d-015), skills, subagents, eve memory, Telegram gates.
- Storage, Realtime and edge functions are unused. There are no jsonb or FK indexes (fine at ~300 rows).
- Real-outcome evaluation (reach/leads) belongs with "client zero → measure".
- Orphan worktree dirs, 33 stale remote-tracking refs.
- Drifted `build-assets-manifest.ts` copies.
- Version spread (zod ×3, TS ×2). Bun unpinned. pnpm store-dir mismatch not encoded in `.npmrc`.

### UNKNOWN
- Whether parked eve sessions resume across dev snapshots.
- Whether `web_search` is actually offered with the custom provider.
- Retention of the sandbox `/workspace`.
- Root cause of the `packages/db` test hang.
- What created the empty drizzle table, and when.
- How `<data dir>/sessions/*` relates to `docs/sessions/*`.
- Purpose of the `distributed-computation` git remote.
- Whether d-003 lives in another estate repo.
- Whether the d-016 draft-backend gap is intentional.

---

## I. Current maturity

Scale: **0** absent · **1** ad hoc · **2** works locally, unguarded · **3** guarded and repeatable ·
**4** observable and measured.

| Area | Score | Evidence |
|---|---|---|
| Agent runtime | **2** | eve routes and runs 20 tools; model fallback works; but dev-mode only, manual process, dev local-world sessions, stale instructions |
| Tooling | **2–3** | one-file-per-tool; media contract + on-disk validation; structured failures; but no approvals, defaults on, `ask_claude_code` silent failures |
| Persistence | **2** | clean schema, no drift, `content_assets` is real; but no backup, no migration tracking, agent state off-DB, split lineage key |
| Observability | **1** | local trace files, spend JSONL; no export, no tool-call or run telemetry in DB, no logs beyond terminal |
| Evaluations | **1** | ~350 unit tests (manual); 2/20 routing evals; 1 LLM eval (failing); no CI, no result store, no regression detection |
| Human control | **1–2** | engine gates + dashboard pick/approve exist for preproduction; nothing gates eve; no pause/stop beyond chat Stop; no auth |
| Next.js UX | **2** | registry-driven shell, tasks/chat/content/runs/spend/database pages; content UI shows only recordings; polling; no eval/agent views |
| Security | **1** | secrets gitignored, no tracked keys; but no auth, RLS bypassed, host `web_fetch`, path interpolation, tailnet exposure |
| Reproducibility | **1–2** | lockfile + Node pin; but Bun unpinned, store-dir mismatch, hand-applied migrations, machine-state-dependent tests, no CI |
| Versioning | **2** | git + ledger + issue→PR rails + tags; but `main` trails by 30, no prompt/model/eval version linkage, ledger statuses stale |

---

## J. Recommendation

**What must be decided before a master implementation plan can safely be produced?**

1. **The deployment and trust boundary.**
   - Is this a single-owner local workstation for the foreseeable future, or does it need to serve other
     people (SMB clients, multi-tenant) or run off the Mac?
   - That answer decides whether auth, RLS, `eve start`/production mode and a hosted runtime come first or
     wait.
2. **Who owns control paths.**
   - Is eve the single front door for side effects (preproduction, OBS, chat), with Next.js only calling
     eve or the API?
   - Or does Next.js stay a peer control plane that acts directly?
   - That answer decides whether to collapse the two paths or formalize both.
3. **Where agent state durably lives.**
   - Adopt eve's Postgres world (`@workflow/world-postgres`)?
   - Or mirror sessions and tool calls into our own tables?
   - Or accept file-based eve state plus backups?
   - The answer also settles what the DB must be able to *prove* (tool calls, approvals, evals, spend).
4. **The approval policy as a product rule.**
   - Which classes of action need a human: paid, physical, external publish, host access?
   - On which surface (web, Telegram, eve UI)?
   - Should eve's default tools be removed or gated?
5. **The evaluation contract.**
   - What counts as "it works" for routing, tools, workflows and real outcomes.
   - Where results are stored.
   - Whether paid eval runs are acceptable in CI.
   - What the regression gate is.
6. **Database operations baseline.**
   - Backup policy.
   - How migrations get applied and recorded from now on.
   - The lineage key, `parents` or `parentIds`, and #122.
7. **Truth hygiene.**
   - Which document is authoritative when HANDOFF, the ledger and the specs disagree.
   - Whether to correct the stale ledger statuses (d-002, d-003, d-004, d-006) before planning against them.

---

## K. Reproducibility — key commands

```bash
# eve: live tool surface and approvals (lead re-verified)
curl -s http://127.0.0.1:2000/eve/v1/info | python3 -c '…walk requiresApproval…'   # 30 tools, any approval: False
grep -rhoE '"name":"execute_tool[^"]*"' apps/agent/.eve/traces/v1 | sort | uniq -c  # bash 8, ask_claude_code 15, …
cat apps/agent/.eve/.workflow-data/version.txt                                      # world-local@5.0.0-beta.43
ps aux | grep -i eve; lsof -nP -iTCP:2000 -sTCP:LISTEN; launchctl list | grep mytodo

# Postgres (read-only)
docker exec supabase-db psql -U postgres -d postgres -c '\dn'
docker exec supabase-db psql -U postgres -d postgres -c "select rolname, rolbypassrls from pg_roles"
docker exec supabase-db psql -U postgres -d postgres -c "select count(*) from drizzle.__drizzle_migrations"  # 0
docker exec supabase-db psql -U postgres -d postgres -c "select asset_type, payload ? 'parents', payload ? 'parentIds', count(*) from content.content_assets group by 1,2,3"
docker exec supabase-db psql -U postgres -d postgres -Atc "select payload->>'status', count(*) from content.content_assets group by 1"

# Next.js
find apps/web/src -type f; grep -rl "'use client'" apps/web/src
curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:47913/{,tasks,chat,content,content/runs,spend,database}
curl -s http://127.0.0.1:47913/eve/v1/health
lsof -iTCP -sTCP:LISTEN -n -P | grep node

# Tests / evals / repo
for p in packages/* apps/*; do (cd $p && bun test); done        # note: .env auto-load decides DB writes
git worktree list; git remote -v; git log --oneline main..dev | wc -l
git check-ignore -v apps/*/.env* packages/db/.env infra/.env; git ls-files | grep -i env
grep -ic avalai HANDOFF.md                                       # 0
```

Sub-audit transcripts were held in-session; this file is the synthesized record.
