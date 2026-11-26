# Target architecture — authenticated, org-scoped, eve-controlled, evidence-backed

- **Date:** 2026-10-06
- **Status:** **APPROVED** by the owner on 2026-10-06 (all recommended N-decisions accepted, incl. N1 shared capability layer, N9 retire direct-Claude chat). Implementation proceeds phase by phase with explicit approval per phase; P0 first.
- **Inputs:**
  - Current state: `2026-10-06-current-state-audit.md` (cited as *Audit §x*).
  - Strategic target: the owner's brief of 2026-10-06 (cited as *Brief §x*).
  - Two read-only research passes run today:
    - eve 0.54.3 capabilities (docs, dist and the live `/eve/v1/info`);
    - Supabase/Postgres auth and RLS (live DB inside `BEGIN READ ONLY … ROLLBACK`, plus official docs).
- **Companion plan:** `docs/superpowers/plans/2026-10-06-master-implementation-plan.md` (section H).
- **Binding constraints from the repo:**
  - `2026-09-14-architecture-principles.md`: domain-per-schema, generic buckets promoted only under
    query pressure, org seams. Table-per-type is a regression.
  - Ledger decisions d-001 … d-017.
- **Tags:** `[SOURCE]` documented · `[OBSERVED]` confirmed live/code · `[INFERENCE]` · `[PROPOSAL]` our design ·
  `[UNKNOWN]` (with what would resolve it).

---

## 0. Executive summary

### Current architecture
- **What it is:** a single-owner local workstation. `next dev`, `eve dev` and self-hosted Supabase are
  started by hand on one Mac. *Audit §A* `[OBSERVED]`
- **Next.js:** both dashboard and a peer control plane. It spawns workers and the `claude` CLI and drives
  OBS directly.
- **eve:** a thin router. It exposes 30 tools, none with approval.
- **Postgres:** holds tasks, chat copies, preproduction runs and artifacts. It does **not** hold tool
  calls, approvals, evals, costs or eve sessions.
- **Auth:** none.
- **RLS:** not merely bypassed: **broken**. Proven live as `authenticated` `[OBSERVED]`:
  - the `memberships` policy recurses (`42P17 infinite recursion`);
  - `authenticated` has no `USAGE` on the `tasks`/`chat`/`content` schemas.

### Target architecture
- **Next.js** authenticates humans (Supabase Auth via `@supabase/ssr` + `proxy.ts`) and resolves an
  **ExecutionContext** (user, org, role, project, run).
- **Every database access runs as `authenticated` under RLS.** It goes through one `withDb(ctx)` wrapper
  over a non-BYPASSRLS login role.
- **One capability layer is the only code that performs side effects.** It enforces approval policy and
  writes evidence. It is reached two ways:
  - **eve tools**, for model-initiated actions;
  - **a thin control API**, for deterministic human commands such as "approve stage" or "launch OBS
    template".
- **eve is the only agent runtime and the only place model-initiated side effects happen.** It
  receives tenant context as verified route-auth `attributes`, never from the prompt.
- **A new `ops` schema** records runs, tool calls, approvals, events and costs.
- **A new `evals` schema** records eval runs and trials.
- **Artifacts stay in `content.content_assets`**, promoted with typed provenance columns.

### Biggest architectural risks
1. **The "execution authority" ambiguity.** eve **cannot invoke a tool without a model turn**
   (`[SOURCE]` `docs/tools/overview.mdx:187`, `[OBSERVED]` no such route). A literal "Next → eve → tools
   for everything" would put an LLM in the path of deterministic button clicks. Section E resolves this
   with a shared capability layer. **Needs your decision (N1).**
2. **The RLS cutover.** Fixing recursion, grants and the connection role at once touches every query in
   three apps. A half-cutover either breaks the UI or silently keeps bypassing. It needs a harness that
   proves isolation before and after the switch.
3. **eve durability.** The production-grade Postgres world is experimental. It ships with no auth and
   no encryption, and it has no tenant column (`[SOURCE]` world-postgres README). Evidence must not
   depend on it.
4. **Data loss before any of this.** There is no full backup, and PGDATA sits inside the repo checkout
   (Audit §H-3). Phase 0 has to come first.

### Most important changes
1. Backup and restore drill, migration baseline, localhost binding, eve defaults off, native approvals.
2. Real auth plus a working RLS boundary: the `authz` helpers, grants, `app_rls` role and `withDb`.
3. `ExecutionContext` end to end. eve's channel becomes a custom `AuthFn` that verifies a Next-minted
   grant.
4. A capability layer that absorbs the duplicate web execution paths.
5. The `ops.*` evidence tables, fed by an eve hook plus the capability layer.
6. The `evals.*` result store plus a CI gate.

### Recommended implementation order
Phase 0 Safety → 1 Identity & tenant boundary → 2 Execution context & authority → 3 Evidence plane →
4 Evaluation plane → 5 Human OS surfaces → 6 Multi-tenant hardening. This is the brief's frame with two
evidence-driven changes:
- **CI moves into Phase 0.** Every later phase is a migration that needs an automatic gate, and today
  `packages/db` tests hang with no CI. Audit §F.
- **The minimal `ops.runs` + `ops.tool_calls` mirror starts in Phase 2, not Phase 3.** Execution
  context is untestable without somewhere to see it land.

### Decisions required from you
They are in the decision register (§I) as **N1–N12**. The five that block Phase 1–2:
- **N1** — execution-authority interpretation
- **N2** — Next↔eve trust mechanism
- **N3** — where projects live
- **N5** — approval defaults and who can approve
- **N9** — retire or keep chat Backend A

### What should NOT be built yet
Billing, invitations, org switching UI, per-org credentials, quotas, eve memory, skills and subagents,
the supervisor (d-015), Supabase Storage migration of the 5.9 GB media root, eve's Postgres world in
production, OTel export, `creative-director`.

### First implementation phase
**Phase 0 — Safety & recovery** (plan §P0). It absorbs #284 and fixes #286's command. Exit evidence:
- a restored-from-backup DB passes the test suite;
- `drizzle.__drizzle_migrations` holds a baseline;
- eve `/info` shows no default tools, and approvals are on every paid or physical tool;
- Next and eve listen on loopback only;
- CI runs the deterministic suite green.

---

## A. Target architecture

### A.1 Layers and responsibilities

| Layer | Owns | Must not |
|---|---|---|
| **Supabase Auth (GoTrue)** | identity: humans + service principals | hold authorization data in `user_metadata` (user-editable) `[SOURCE]` |
| **Next.js (Human OS)** | session, org resolution, ExecutionContext minting, human commands, all UI | perform side effects itself; hold a BYPASSRLS connection |
| **Control API** (Next route handlers / server actions, thin) | translate a human command into a capability call with a validated context | contain business logic |
| **eve (agent runtime)** | model-initiated work: routing, tool selection, approvals for model-initiated side effects, sessions | infer tenant from text; expose default host/shell tools; be reachable except through Next |
| **Capability layer** (new `packages/capabilities`, `[PROPOSAL]`) | the *only* code that performs consequential side effects; risk class, approval check, evidence write, credential resolution | be called without an ExecutionContext |
| **Tools** (`apps/agent/agent/tools/*.ts`) | thin eve adapters over capabilities (schema + description) | do side effects directly |
| **Postgres** | durable state + evidence, RLS as the tenant boundary | be reached by app code as a BYPASSRLS role |
| **Filesystem** (`<data dir>`) | artifact bytes for local tools (OBS, Blender, ffmpeg, Resolve) | be the identity or access-control layer |

### A.2 Identity
- **Supabase Auth is the only identity authority.** `[PROPOSAL]`
  - Signups are disabled; today `DISABLE_SIGNUP=false` (`infra/.env:175`) `[OBSERVED]`.
  - Users are added by an admin script until invitations exist (Phase 6).
- **Service principals are real `auth.users` rows**, with no password login: `eve@system` and
  `worker@system`. Each has a `member` membership in the one org. Background work then runs *as someone*
  under RLS, instead of as BYPASSRLS. `[PROPOSAL]`

### A.3 Organization and membership
- **`public.organizations` and `public.memberships` already exist** `[OBSERVED]`. Every domain table
  already has a NOT NULL `org_id` FK. The seam was laid on purpose (principles §4).
- **Needed changes** `[PROPOSAL]`:
  - add `viewer` to `member_role` (today `{owner,admin,member}`);
  - add `PRIMARY KEY (org_id, user_id)`;
  - add an FK `user_id → auth.users ON DELETE CASCADE`;
  - add an index on `user_id`.
- **Role ranks:** `viewer < member < admin < owner`.

### A.4 Authorization
- **RLS is the boundary**, per section D.
- **Application-level role checks are UX only.** Example: hide the Approve button from viewers.
  Policies and the approval response authorizer enforce the rule.

### A.5 Next.js
**Request flow** `[PROPOSAL]`:
1. `proxy.ts` refreshes the session. This is Next 16's renamed middleware (`[SOURCE]` nextjs.org proxy
   docs, v16.0.0).
2. **Every** server function / route calls `getExecutionContext()` itself. Next's docs say not to rely on
   Proxy alone `[SOURCE]`. The helper:
   - verifies via `supabase.auth.getClaims()`, never `getSession()` server-side `[SOURCE]`;
   - resolves the active org: the single membership today, a cookie-selected org later;
   - returns a Zod-validated context.
3. **All DB reads go through `withDb(ctx, tx => …)`.**
4. **All side effects go through the capability layer.**

**Surfaces:** in §A.12, with the build order in the plan's P5.

### A.6 ExecutionContext
`[PROPOSAL]`: one Zod schema in `packages/capabilities/context.ts`.

```ts
ExecutionContext {
  orgId: uuid            // whose world
  userId: uuid           // who initiated (human), or service principal uid
  actor: string          // "user" | "agent:eve" | "worker:preproduction" | "watcher:obs" | …
  role: "owner"|"admin"|"member"|"viewer"   // resolved at mint time; RLS re-checks
  projectId?: uuid
  runId?: uuid           // set once a run exists; children get parentRunId
  source: "web"|"eve"|"telegram"|"schedule"|"watcher"|"eval"
  requestId: string      // idempotency / correlation
}
```

**Where each field comes from:**

| Field | Source |
|---|---|
| `orgId`, `userId`, `role` | verified session + `memberships` lookup (Next), or service-principal config (workers) |
| `projectId` | the UI selection, or the run being acted on |
| `runId` | created by the capability layer when work starts |

**eve never infers or accepts these fields from the model.** It reads them from
`ctx.session.auth.current.attributes`, which only the channel `AuthFn` can set. This is the documented
eve multi-tenant pattern ("The tenant comes from verified route auth, never a prompt, tool argument, or
remote API response", `[SOURCE]` `docs/patterns/multi-tenant-auth.md`).

### A.7 eve
**Channel.**
- Replace the scaffold `[vercelOidc(), localDev(), placeholderAuth()]` with a custom `AuthFn`.
- The `AuthFn` verifies a short-lived **execution grant** minted by Next and returns:
  - `principalType: "user"`, set ourselves, because eve's built-in JWT helpers stamp `"service"`
    `[SOURCE]` `token-claims.js`;
  - `attributes {org_id, user_id, role, project_id?, run_id?, actor, request_id}`, all strings.
- `auth.current` refreshes per turn. `auth.initiator` stays pinned `[SOURCE]`.
- The mechanism is decision **N2**.

**Session ownership.** eve does **not** enforce it `[SOURCE]` (`auth-and-route-protection.md:263`).
- Next's eve proxy must check that the session belongs to a run in the caller's org before forwarding
  `POST /session/:id` (including `inputResponses`) or `/stream`.
- The proxy changes from today's `next.config.ts` rewrite (which cannot inject headers or check
  ownership) to a route handler `app/eve/v1/[...path]/route.ts`.

**Default tools.**
- Set `defaultTools: false`. Re-add a tool only by explicit re-export (`[SOURCE]` `built-in-tools.md`).
- `web_fetch` runs on the host and `bash` has been used 8× (Audit §G-1). Neither returns without a
  decision.

**Approvals.** eve's native approval policy is the gate for model-initiated side effects (§A.10).

**Evidence.** A `defineHook({ "*": … })` mirrors events into `ops.*`, idempotent on the event `meta.id`
`[SOURCE]` `hooks.md:129-163`. Hooks are observe-only and cannot block `[SOURCE]`, so they are evidence,
never enforcement.

**Runtime.** Move from `eve dev` to `eve build && eve start` on loopback, under launchd, with
`.eve/.workflow-data` on backed-up storage (`[SOURCE]` `self-hosting.md`; schedules only fire under
`eve start`).

**Durability.** The local world is backed up. The Postgres world gets a spike, not adoption (N4).

### A.8 Tools and capabilities
**Capability** `[PROPOSAL]`: a typed function `(ctx: ExecutionContext, input) => Result` in
`packages/capabilities/<name>.ts`. Each one declares:
- `riskClass` (§A.10);
- `version` (a content hash or semver, §A.11);
- the credentials it needs (resolved by org, §A.13);
- the evidence it writes: run, tool_call, artifacts, costs.

**Tool:** an eve adapter, `tools/<name>.ts` = schema + description + `execute: (input, ctx) =>
capability(contextFrom(ctx), input)`. That keeps the principles' "one file = one capability" rule. The
file now forwards instead of doing the work.

**Agent:** eve's root agent, and later subagents. An agent selects capabilities; it never holds side
effects of its own.

**Rejected:** a separate "capability registry" table. Capabilities are code, versioned by git. Their
identity in evidence is `name@version`. `[PROPOSAL]`

### A.9 Supabase / Postgres
- **Schemas** (domain-per-schema):
  - existing: `public` (core), `tasks`, `chat`, `content`
  - new: `ops` (execution evidence), `evals` (evaluation evidence), `authz` (helper functions only, not
    exposed to PostgREST)
- **Access:**
  - **all app code:** `withDb(ctx)`;
  - **admin:** the BYPASSRLS client moves to `@reelwright/db/admin`, used only by migrations, backups,
    bootstrap and explicit admin scripts.
- **No raw SQL from eve.** Tools call capabilities, which call typed repositories (Brief §8).

### A.10 Approval model
**Risk classes** `[PROPOSAL]`, declared per capability:

| Class | Meaning | Examples today | Model-initiated | Human-initiated |
|---|---|---|---|---|
| R0 | read / inspect | `run_status`, `obs_list_*`, `dl_inspect`, `dl_jobs` | no approval | no approval |
| R1 | deterministic, local, reversible | `write_task`, `render_title_card`, `render_carousel`, `dl_download` | no approval | no approval |
| R2 | paid model/API spend | `generate_image`, `synthesize_speech`, `start_preproduction`/`advance_run`/`regenerate_stage` (drive claude CLI / AvalAI), `ask_claude_code` | **approval** (default `once` per run, N5) | the click *is* the approval; recorded |
| R3 | physical device / live state | `obs_switch_scene`, `obs_start/stop_recording` | **approval** (`once` per session) | click = approval |
| R4 | external publish / send / delete / irreversible / external mutation | none built yet (publishing, messaging) | **approval** `always` | explicit confirm step |
| R5 | host access | `bash`/`read_file`/`write_file`/`web_fetch` defaults | **removed**, not gated | n/a |

**One `ops.approvals` row answers the brief's nine questions:**

| Question | Column(s) |
|---|---|
| who requested | `requested_by`, `actor` |
| what action | `capability`, `action jsonb` — exact args; eve's `input.requested` carries `action.input` `[SOURCE]` |
| which org | `org_id` |
| which project / run | `project_id`, `run_id`, `tool_call_id` |
| why | `risk_class`, `reason` |
| who approved | `decided_by` — eve's `approval.settled.responderPrincipalId` `[SOURCE]` |
| when | `decided_at` |
| what exactly | `action_hash` — sha256 of canonical args |
| consumed | `consumed_at` — set on `action.result` for the same `callId` |

**Mechanics:**
- **Model-initiated:**
  1. eve approval policy (`always()`/`once()`/custom by risk class) parks the turn durably.
  2. The hook writes a `pending` row.
  3. Next lists pending approvals.
  4. On click, Next sends `inputResponses` to eve through the proxy.
  5. eve's `approval.response` authorizer checks `attributes.role ∈ {owner, admin}` (N5).
  6. The hook records the decision and consumption.
- **No reuse:** eve guarantees "a stale approval never authorizes the earlier tool call" `[SOURCE]`.
- **Human-initiated R2–R4:** the control API writes an `approved` row with
  `requested_by = decided_by = user`, then calls the capability. The capability refuses R2+ without an
  approval row for the exact `action_hash`. That makes it the *single* enforcement point for both
  entry paths.
- **Expiry:** not documented by eve `[UNKNOWN]`. We set it ourselves with `expires_at` on the row.
  A capability refuses expired approvals.

### A.11 Versioning / provenance contract (minimum viable)

| Thing | Version identity | Where captured |
|---|---|---|
| agent | eve `RuntimeIdentity {agentId, eveVersion, build.gitSha}`; set `VERCEL_GIT_COMMIT_SHA` from our deploy script so `gitSha` populates self-hosted `[SOURCE]` `node-step.js` `[INFERENCE]` | `ops.runs.provenance` |
| instructions | sha256 of `instructions.md` at build | `ops.runs.provenance` (we compute; eve exposes no hash at runtime `[OBSERVED]`) |
| model | `step.started.data.modelId` + chain job name (`orchestrator`) + provider actually answering | `ops.costs`, `ops.events` |
| tool | tool name + sha256 of the tool's input/output JSON schema from `/eve/v1/info` | `ops.tool_calls.tool_version` |
| capability | `name@<git sha of packages/capabilities>` (or per-file hash) | `ops.tool_calls.capability_version` |
| prompt (engine) | existing `producedBy.prompt = "<prompt>.v<n>"` | artifact payload (keep) |
| environment | `{host, eve_version, node, bun, git_sha, dirty}` | `ops.runs.provenance`, `evals.eval_runs.environment` |
| evaluation | suite name + git sha of the eval files | `evals.eval_runs` |

A run therefore records `provenance jsonb` once. Children inherit it unless they override it.
**Rejected:** a `provenance` table. Provenance is a property of runs, tool calls and artifacts, not an
entity. `[PROPOSAL]`

### A.12 Next.js as the Human OS
Surfaces map onto the existing registry-driven shell (`domain_registry`, one dynamic route). A surface is
a registry row plus a renderer, never a new route tree (principles):
- Chat, Projects, Runs (with live events), Artifacts, Approvals, Agents (eve info + instructions card),
  Tools (capabilities + risk class + versions), Evaluations, Costs, Organization, Settings.

**Chat becomes an entry point, not a parallel architecture** `[PROPOSAL]`:
- A conversation belongs to an org and, optionally, a project.
- Each eve turn creates an `ops.runs` row (`kind='chat_turn'`), linked to the eve session id.
- Tool calls in that turn hang off that run. A tool that starts longer work (preproduction) creates a
  **child run** (`parent_run_id`).
- Artifacts point at the run that produced them.
- A chat request can therefore be traced: org → project → run(s) → tool calls → artifacts → approvals →
  costs.

### A.13 Credentials
- **Today:** one set of keys, held in `~/.secrets`, `.env` files and the keychain (`claude` CLI login)
  `[OBSERVED]`.
- **Target seam** `[PROPOSAL]`: capabilities resolve credentials through
  `credentials.for(ctx.orgId, "avalai")`. Today it returns the single host key.
  - Credentials never enter model context or tool arguments.
  - Per-org storage (Supabase Vault) is Phase 6.
- **Host-singleton devices** (OBS, Resolve, Blender, the `claude` CLI subscription) are owned by the
  single org. In multi-tenant they become org-assigned "devices". That is deferred and recorded as a
  known limit.

---

## B. Current → target gap map

| # | Area | CURRENT `[OBSERVED]` | TARGET | GAP | RISK | REQUIRED CHANGE | DEPENDS ON |
|---|---|---|---|---|---|---|---|
| G1 | Backup | 2 registry dumps; PGDATA inside repo | nightly full dump incl. `auth`, tested restore; media backup | no recovery | **total data loss** | backup job + restore drill | — |
| G2 | Migrations | hand-applied; tracking table empty | `drizzle-kit migrate` from a verified baseline | unknown applied state | half-applied migration | schema diff, baseline rows, migrate-only policy | G1 |
| G3 | Network | Next on `*:47913`, tailnet origin; eve on loopback but proxied unauthenticated | loopback-only until auth lands; then authenticated | open control plane | anyone on tailnet drives OBS/paid work | bind 127.0.0.1; drop tailnet origin | — |
| G4 | eve defaults | 10 default tools incl. `bash`, host `web_fetch` | `defaultTools:false` | host + shell exposure | unintended host actions | config + eval "must not call bash" | — |
| G5 | Approvals | 0/30 | risk-class policy, native eve approvals, `ops.approvals` | no gate | unbounded spend, physical side effects | P0 native policies (#284); P3 evidence | G4 |
| G6 | CI | none; db tests hang; 1 failing test | deterministic suite on every PR | no regression gate | silent breakage during migrations | fix hang, quarantine machine-dependent test, GitHub Actions | — |
| G7 | Auth | none | Supabase Auth + `@supabase/ssr` + `proxy.ts` | no identity | everything below is moot | auth wiring, sign-in page, admin user script | G3 |
| G8 | RLS | recursive memberships policy; no schema USAGE for `authenticated`; app role BYPASSRLS | `authz` helpers, per-command policies `TO authenticated`, grants, `app_rls` login role, `withDb` | no boundary | cross-tenant leak once a 2nd org exists | migration + db wrapper + isolation harness | G2, G7 |
| G9 | Org constant | `PERSONAL_ORG_ID` in 9+ files | context-derived `orgId` | hard-coded tenant | wrong-org writes | replace with `ctx.orgId` | G8 |
| G10 | Actor | no `created_by`/actor anywhere | `created_by` + `actor` on mutable rows | no attribution | unauditable | columns + capability writes | G8 |
| G11 | Exec context | none; eve sees `local-dev` principal | ExecutionContext minted by Next, verified by eve AuthFn | tenant unknown to tools | cross-org execution | grant mint + AuthFn + `contextFrom(ctx)` | G7, N2 |
| G12 | Execution paths | Next spawns CLI/workers/OBS directly; eve has parallel tools | single capability layer; both entry paths call it | duplicate, unequal enforcement | approvals/evidence bypassed by the "other" path | `packages/capabilities`; rewire actions + tools | G11, N1 |
| G13 | eve session ACL | none (any caller with route auth) | Next proxy checks session→run→org | session hijack across orgs | read/approve another org's run | route-handler proxy | G11 |
| G14 | Runs | `content.runs` = preproduction only | `ops.runs` generic (kind discriminator), with org/project/actor/provenance | most work has no run | untraceable outputs | new table; content.runs migrates in | G8, N3 |
| G15 | Tool calls | eve traces/files only | `ops.tool_calls` | invisible | no audit, no evals on behaviour | eve hook + capability write | G14 |
| G16 | Events | `tasks.task_events` (dashboard only) + eve workflow data | `ops.events` append-only | fragmented | lost history | hook + capability events; fold task_events later | G14 |
| G17 | Costs | spend JSONL files | `ops.costs` (JSONL kept as local write-ahead until parity) | spend not joinable to runs | unattributable cost | dual-write then cut over | G14, N6 |
| G18 | Artifacts | `content_assets` w/o run, actor, sha, `updated_at`; lineage split `parents`/`parentIds` | promoted columns + `parent_ids uuid[]` | weak provenance | can't trace artifact → run → approval | migration + backfill + producers write columns | G14 |
| G19 | Artifact files | global `<data dir>`, thumbnail route path-interpolates `id` | logical identity in DB; new files under `orgs/<org>/…`; served only via RLS-checked route | no file isolation | cross-org file read; traversal | storage_uri column, path policy, serve route | G18 |
| G20 | eve durability | dev local world, not backed up | `eve start` + backed-up local world; evidence in `ops.*` independent of world | session loss | lost parked approvals | launchd + backup path; world-postgres spike | G1, N4 |
| G21 | Evals | 2/20 routing evals; GEO eval overwrites report; no store | `evals.eval_runs` + `evals.trials`, custom eve reporter, CI gate on L1, scheduled L2 | no comparison | regressions ship | schema + reporter + coverage (#286) | G6, G14 |
| G22 | Observability | local OTLP files with full tool args | evidence in `ops.*` is the primary; OTel export deferred | blind | can't debug or audit | hook (G15/G16) | G15 |
| G23 | `ask_claude_code` | no timeout, swallows stderr/exit, in-memory session map | capability with timeout, error surfaced, session in `chat.conversations`/`ops.runs` | silent failure | wrong answers presented as empty success | capability rewrite | G12 |
| G24 | Truth hygiene | HANDOFF stale; d-002/d-003/d-004/d-006 statuses wrong | ledger + HANDOFF reconciled | misleading docs | agents act on false premises | doc PR | — |

---

## C. Canonical domain model

### C.1 Survivors (entities that earned a place)

| Entity | Table | Schema | Status | Why it survives |
|---|---|---|---|---|
| User | `auth.users` | auth | exists | identity authority |
| Organization | `organizations` | public | exists | tenant |
| Membership | `memberships` (+PK, FK, `viewer`) | public | change | role per org |
| Project | `projects` | **public** (moved from `tasks`, N3) | change | groups tasks, runs, artifacts, conversations across domains |
| Task | `tasks.tasks` (+`created_by`, `actor`) | tasks | change | human work items (owner scope, per #285) |
| Run | `ops.runs` | ops | **new** (absorbs `content.runs`) | the unit of execution everything hangs off |
| ToolCall | `ops.tool_calls` | ops | **new** | real query pressure: by run, status, capability, cost; approval FK |
| Approval | `ops.approvals` | ops | **new** | stateful (pending→decided→consumed), queried as a queue |
| Artifact | `content.content_assets` (+promoted columns) | content | change | the production record (d-007); keep, don't fork |
| Event | `ops.events` | ops | **new** | append-only generic bucket (type + payload), the audit trail |
| Evaluation | `evals.eval_runs`, `evals.trials` | evals | **new** | versioned, comparable results |
| Cost | `ops.costs` | ops | **new** (N6) | spend joinable to org/run/tool call; the budget guard reads it |

### C.2 Rejected or folded (with reason)

| Brief entity | Decision | Reason |
|---|---|---|
| RunStep | **folded** into `ops.events` (`step.started/completed`) and child runs | eve "steps" are model calls (events). Preproduction stages are already stage docs (artifacts) and `runs.stage`. No query pressure for a typed step table yet. Promote later if needed (principles §2). |
| Provenance | **folded** into `ops.runs.provenance`, `tool_calls.*_version`, artifact `run_id`/`tool_call_id`/`parent_ids` | it's a property, not an entity |
| Capability / Tool / Agent tables | **rejected** | code in git is the source of truth; evidence records `name@version` |
| Suite / Case tables | **rejected** | suites and cases are code (`*.eval.ts`, frozen inputs in git); results reference them by name + git sha |
| `content.runs` | **migrated** into `ops.runs` (`kind='preproduction'`, `plan` in `input`) | one run model, not two |
| `tasks.task_events` | **kept for now**, folded into `ops.events` in P6 | avoid scope creep |

### C.3 Relationships

```
auth.users ─┬─< memberships >─ organizations ─┬─< projects
            │                                 ├─< tasks.tasks ── projects?
            │                                 ├─< chat.conversations ── projects? ── eve_session_id
            │                                 ├─< ops.runs ── projects?, parent_run_id → ops.runs,
            │                                 │      conversation_id?, task_id?, initiated_by → auth.users
            │                                 │    ├─< ops.tool_calls ─?─ ops.approvals
            │                                 │    ├─< ops.events
            │                                 │    ├─< ops.costs ── tool_call_id?
            │                                 │    └─< content.content_assets (run_id, tool_call_id, parent_ids[])
            │                                 └─< evals.eval_runs ─< evals.trials ── run_id? (the run under test)
            └── created_by / initiated_by / decided_by on all mutable rows
```

**Every org-owned table carries `org_id` directly** (denormalized), including children like
`chat.messages`, `ops.tool_calls` and `ops.events`. `[PROPOSAL]` Reasons:
- RLS stays a single indexed predicate, with no join through a parent.
- Composite FKs `(org_id, parent_id) → parent(org_id, id)` make a cross-org parent reference impossible.
  Today a child can point at a parent in another org `[OBSERVED]`.

### C.4 Minimum columns (new tables)

- **`ops.runs`**
  - Identity and scope: `id`, `org_id`, `project_id?`, `parent_run_id?`, `kind text`
    (`chat_turn|preproduction|media_job|eval_trial|watcher_ingest|…`).
  - State: `status` (`pending|running|awaiting_approval|done|failed|cancelled`), `title`,
    `input jsonb`, `stage?`, `error?`.
  - Who: `initiated_by uuid`, `actor`, `source`.
  - Links: `conversation_id?`, `task_id?`, `eve_session_id?`.
  - Evidence: `provenance jsonb`, `lease_expires_at?` (fixes the never-expiring lock, Audit §H).
  - Time: `created_at`, `updated_at`, `finished_at?`.
- **`ops.tool_calls`**
  - Scope: `id`, `org_id`, `run_id`.
  - Identity: `call_id` (eve, unique per run), `tool`, `capability`, `tool_version`,
    `capability_version`, `risk_class`.
  - Content and outcome: `input jsonb`, `output jsonb?` (with redaction policy), `status`
    (`requested|awaiting_approval|running|ok|failed|denied`), `error?`.
  - Links: `approval_id?`.
  - Time: `started_at`, `finished_at`.
- **`ops.approvals`**: the columns listed in §A.10, plus `status` (`pending|approved|denied|expired`).
- **`ops.events`**: `id`, `org_id`, `run_id?`, `type`, `actor`, `source_event_id unique` (eve
  `meta.id`), `payload jsonb`, `created_at`.
- **`ops.costs`**: `id`, `org_id`, `run_id?`, `tool_call_id?`, `provider`, `model`, `job`,
  `usd numeric`, `tokens jsonb`, `notional bool`, `occurred_at`.
- **`content.content_assets` additions:**
  - `project_id?`, `run_id?`, `tool_call_id?`;
  - `created_by`, `actor`;
  - `status` (promoted from `payload.status`, d-007);
  - `parent_ids uuid[]` (promoted, which settles d-008 and #122);
  - `storage_uri`, `sha256`, `bytes`;
  - `updated_at`.
- **`evals.eval_runs`**: `id`, `org_id`, `suite`, `layer (L1|L2|L3)`, `git_sha`, `environment jsonb`,
  `agent_provenance jsonb`, `started_by`, `status`, `summary jsonb`, `created_at`.
- **`evals.trials`**: `id`, `org_id`, `eval_run_id`, `case_id`, `repeat_index`, `run_id?`, `status`,
  `score numeric?`, `graders jsonb` (per-grader result, a generic bucket), `cost_usd?`, `duration_ms`,
  `created_at`.

---

## D. Authorization / RLS design

### D.1 Why it fails today (proven) `[OBSERVED]`
1. The `memberships` policy subqueries `memberships`. Policy expressions run with the querying user's
   privileges, so the inner SELECT is itself RLS-filtered. The result is `42P17 infinite recursion`.
   Every other policy goes through `memberships`, so all of them fail.
2. `authenticated` lacks `USAGE` on the `tasks`/`chat`/`content` schemas (ACL is owner-only), so queries
   fail with `permission denied` before RLS is even reached.
3. The apps connect as `postgres`, which is BYPASSRLS and owns every table (FORCE is off). So policies
   are never evaluated, and nobody noticed 1 and 2.

Also observed:
- bare `auth.uid()`, not wrapped in `(select …)`;
- policies `TO public`, not `TO authenticated`;
- no `org_id` indexes;
- no PK on `memberships`;
- `anon` holds full DML grants on `public.*`, which Supabase's default ACLs give.

### D.2 Identity → membership → org access `[PROPOSAL]`

**Helper functions** in schema `authz` (not exposed). Each is `SECURITY DEFINER STABLE`,
`set search_path = ''` and owned by `postgres`, so its inner read of `memberships` bypasses RLS. That
breaks the recursion (`[SOURCE]` Supabase RLS guide, PG `ddl-rowsecurity`).

```sql
authz.is_member(org uuid) returns bool
  -- exists(select 1 from public.memberships where org_id=org and user_id=(select auth.uid()))
authz.has_role(org uuid, min public.member_role) returns bool   -- rank comparison
```

`EXECUTE` is granted to `authenticated`, and revoked from `public` and `anon`.

**Policies:** one per command, `TO authenticated`, every helper call wrapped in `(select …)`.

| Table group | SELECT | INSERT / UPDATE (`WITH CHECK`) | DELETE |
|---|---|---|---|
| org-owned domain + ops/evals tables | `is_member(org_id)` | `has_role(org_id,'member')` and, where the column exists, `created_by = (select auth.uid())` | `has_role(org_id,'admin')` |
| `ops.events`, `ops.costs` (append-only) | `is_member(org_id)` | `has_role(org_id,'member')` | none (no policy, so denied) |
| `ops.approvals` | `is_member(org_id)` | INSERT `has_role(org_id,'member')`; UPDATE of a decision `has_role(org_id,'admin')` | none |
| `memberships`, `organizations` | `user_id = (select auth.uid()) or is_member(org_id)` | `has_role(org_id,'owner')` | `has_role(org_id,'owner')` |
| `domain_registry` | `true` for authenticated (global catalog) | none | none |

**Grants:**
- `USAGE` on `tasks`, `chat`, `content`, `ops`, `evals` to `authenticated`.
- Table DML grants are scoped to what the policies allow.
- Revoke `anon` from all app tables.

**Indexes:**
- `org_id` (leading column) on every org table;
- `memberships(user_id, org_id)` unique / PK;
- every FK column.

### D.3 Project access
- **Today:** project access = org membership. A project-level ACL is rejected for now (Brief §4, "don't
  over-engineer RBAC").
- **The seam:** `project_id` is on runs, artifacts, conversations and tasks. A
  `project_members(project_id, user_id, role)` table can be added later and plugged into the helpers.
  No call site would change.

### D.4 How the application runs under RLS `[PROPOSAL]`
1. **New login role `app_rls`:** NOINHERIT, no BYPASSRLS, `GRANT authenticated TO app_rls`. It becomes
   `DATABASE_URL` for web, agent, workers and watchers, with `prepare: false` because the pooler is in
   transaction mode (`[OBSERVED]` `POOLER_POOL_MODE: transaction`; `[SOURCE]` Supabase Drizzle guide).
2. **`withDb(ctx, fn)`** in `packages/db` opens a transaction and runs, as separate statements:
   - `set local role authenticated`
   - `select set_config('request.jwt.claims', $1, true)`, with **bound** JSON
     `{sub, role:'authenticated', org_id, actor}`
   - `fn(tx)`

   This follows Drizzle's documented Supabase RLS pattern (`drizzle-orm/supabase`, already installed at
   0.36.4 `[OBSERVED]`), hardened in two ways:
   - claims go in as a bound parameter, not `sql.raw`;
   - the role comes from a hard-coded allowlist.
3. **The plain `db` export disappears.** `@reelwright/db/admin` holds the BYPASSRLS client behind
   `ADMIN_DATABASE_URL`. A test fails if anything under `apps/` or `packages/` (except `db/admin`
   callers on an allowlist) imports it.
4. **`SET LOCAL` / `set_config(…, true)` are transaction-scoped.** That makes them safe under transaction
   pooling `[INFERENCE]`. A query outside `withDb` runs as `app_rls`, which has no table privileges, so
   **it fails closed** instead of leaking.

### D.5 Privileged, service and background execution
- **eve tools.** They run with the initiating human's rights: `sub = attributes.user_id`,
  `actor = 'agent:eve'`. An agent can never do more than the person who asked.
- **Preproduction worker.** The child process receives `runId` only. It loads the run under its service
  principal (`worker@system`, member of the run's org) and acts within that org. **It never connects as
  `postgres`.**
- **Watchers.** OBS and DL: the `watcher@system` service principal, with org from config. That is safe
  with a single org. Multi-org requires mapping the watch folder to an org (Phase 6).
- **eve schedules (future supervisor).** The `run` handler stamps attributes from an app-owned schedule
  row, per eve's documented dynamic-scheduling pattern `[SOURCE]`.
- **Legitimately privileged (`@reelwright/db/admin`):** migrations, backup and restore, bootstrap of orgs and
  memberships, the admin user script, GoTrue and Storage internals. Nothing in a request path.
- **`service_role` (BYPASSRLS JWT):** not used by any app path.

### D.6 Tenant isolation proof (the harness)
A `bun test` gate, run in CI against a seeded throwaway DB. For **every** org-owned table it checks three
callers:

| Caller | Expected result |
|---|---|
| (a) member of org A | sees A's rows, can write to A |
| (b) member of org B | sees 0 of A's rows; writes to A fail |
| (c) no claims | 0 rows, no error |

It also checks two cases explicitly:
- the composite-FK cross-org child insert fails;
- a viewer's write fails.

A second org exists in the test fixture only. Production stays single-org.

---

## E. Execution architecture

### E.1 The resolution of "Next → eve → tools" (decision N1)

**Facts:**
- eve executes tools **only** when the model calls them. There is no "invoke tool X with args" endpoint
  `[OBSERVED]` (route list), `[SOURCE]` (`tools/overview.mdx:187`).
- Workflow tools are still model-invoked `[SOURCE]`.

**Options:**

| Option | What it means | Verdict |
|---|---|---|
| **A. Literal** | every human command (approve stage, pick candidate, launch OBS template) becomes an eve turn | puts a model, its latency and its cost in the path of deterministic clicks; misrouting becomes possible. **Rejected** |
| **B. Shared capability authority** *(recommended)* | the **capability layer** is the single execution authority for side effects. eve is the only *agent*, and the only path for *model-initiated* actions. The control API is the only path for *human-initiated deterministic* commands. Both pass the same context, the same approval check and the same evidence writes. Next never spawns or drives devices itself | keeps the brief's intent: one enforcement point, no bypass, full evidence |
| **C. eve custom channel / workflow host** | deterministic command endpoints hosted inside the eve process | not documented in eve 0.54.3 `[UNKNOWN]`; revisit if eve adds direct invocation |

Under **B**, "Next.js has direct execution paths that bypass eve" is reframed as **"Next.js has direct
execution paths that bypass the capability layer."** Those paths get removed:
- `preproduction-actions.ts` spawning `bun cli.ts`
- `template-actions.ts` / `obs-actions.ts` driving OBS
- `/api/chat/direct` spawning `claude` (N9)

They become control-API calls into capabilities. **The worker process still exists.** The capability
`preproduction.advance(ctx, runId)` starts it, with a lease and evidence, instead of Next calling
`spawn` itself.

### E.2 Flow (target)

```
Human ─► Next (proxy.ts session) ─► getExecutionContext() ─┬─► Control API ─► capability(ctx) ──┐
                                                          │                                    │
                                                          └─► /eve/v1 route-handler proxy       │
                                                               (session→run→org ACL;            │
                                                                mint execution grant) ─► eve     │
                                                                     AuthFn → attributes        │
                                                                     model selects tool         │
                                                                     approval policy (R2–R4)    │
                                                                     tool → capability(ctx) ────┤
                                                                     hook → ops.events/...      │
                                                                                                ▼
                                   capability: check risk + approval(action_hash) + lease
                                               resolve credentials(ctx.orgId)
                                               withDb(ctx): ops.runs / tool_calls / costs / events
                                               side effect (AvalAI, OBS, Blender, claude CLI, worker spawn)
                                               write artifact row + file under orgs/<org>/…
```

### E.3 Where state and evidence persist

| Hop | Persisted where |
|---|---|
| session/auth | GoTrue (`auth.*`), cookie |
| context mint | `ops.events` (`context.minted`, optional, for audit) |
| eve session | eve world (`.eve/.workflow-data`, backed up); `ops.runs.eve_session_id` links it |
| model call | `ops.events` (step), `ops.costs` |
| approval | eve (durable park) **and** `ops.approvals` (system of record) |
| tool call | `ops.tool_calls` (written by the capability, start and finish) and `ops.events` (hook, idempotent) |
| side effect output | file under `<data dir>/orgs/<org>/…` plus a `content.content_assets` row |
| failure | `ops.tool_calls.error`, `ops.runs.error`, event `turn.failed`/`step.failed` |

**Dual write, intentional:** the capability writes the authoritative tool-call row *before* the side
effect, because hooks run after the fact and can be retried (`[SOURCE]` `hooks.md`). The hook supplies
model-side context (step, model, tokens) that capabilities can't see.

---

## F. Evaluation architecture

```
Suite (code, git) ─► Case (code / frozen inputs, git) ─► eval_run (DB: versions, env, git sha)
   ─► Trial (DB, repeat_index) ─► Run under test (ops.runs, kind=eval_trial, MYTODO_ASSET_STATUS=test)
   ─► Grader(s) → trials.graders jsonb ─► Result (status, score) ─► Regression (compare eval_runs)
```

**Layers:**

| Layer | What it checks | Graders | Runs where | Cost |
|---|---|---|---|---|
| **L1 deterministic** | capability correctness, schema, artifact on disk (`packages/media` validation), DB state, **approval enforced**, **RLS isolation** (§D.6) | code | CI, every PR | free |
| **L2 agent behaviour** | routing (all 20 tools, #286), *negative* routing (no `bash`, no default tools), unnecessary calls (`maxToolCalls`), approval requested for R2+, failure handling | eve deterministic assertions (`calledTool`, `notCalledTool`, `toolOrder`, `noFailedActions`) `[SOURCE]` | scheduled + manual; on PRs that touch `agent/**` (N7) | paid (AvalAI); `mockModel` for structure-only checks |
| **L3 outcome quality** | storyboard/critic (GEO), brand fidelity, visual quality, human judgment, later business outcomes | LLM judges (`t.judge.autoevals`, existing critic), **human grader** recorded from the UI | manual / scheduled | paid |

**Mechanics:**
- **Result store:** a custom eve `EvalReporter` writes `evals.eval_runs` and `evals.trials`
  (`[SOURCE]` `reporters.mdx:67-90`). The preproduction GEO eval writes the same tables instead of
  overwriting `report.md`.
- **Trials:** eve documents no repeats `[UNKNOWN]`. We generate dataset arrays with `repeat_index`.
- **Versions:** every `eval_run` records `git_sha`, eve `RuntimeIdentity`, the instructions hash, model
  chain and environment (§A.11). Every trial links its `run_id`, so tool calls and costs are queryable.
- **Regression:** a query compares the latest `eval_run` per suite with the last run on `dev`, per case.
  - L1 gates CI.
  - L2 reports pass-rate deltas, and gates `agent/**` PRs with a threshold (N7).
  - L3 is advisory.
- **Real outcomes:** reach, engagement and leads come in as L3 trials with a `human` or `metric` grader,
  once publishing exists. Deferred, but the schema already fits.

---

## G. Artifact / provenance architecture

### G.1 Separation of concerns

| Concern | Lives in |
|---|---|
| logical identity | `content.content_assets.id` (+ content-addressed `payload.key` per d-006) |
| ownership | `org_id`, `project_id`, `created_by`, `actor` |
| provenance | `run_id`, `tool_call_id`, `parent_ids[]`, `ops.runs.provenance` |
| physical location | `storage_uri`: `file://<data dir>/orgs/<org>/projects/<project>/runs/<run>/<name>` for new artifacts, `storage://<bucket>/<org>/…` for browser-served objects |
| integrity | `sha256`, `bytes`, existing `packages/media` validation `checks[]` |
| access control | RLS on the row; bytes served **only** through `GET /api/artifacts/:id`, which loads the row under `withDb(ctx)` and then streams. It never builds a path from a URL parameter, which fixes the traversal (Audit §H) |
| QA / status | `status` (`ok|test|superseded|defective`, d-007), evals trials referencing the artifact |

### G.2 Storage mechanism
- **Keep the filesystem as the byte store** for working media. OBS, Blender, ffmpeg and Resolve need
  real paths, and moving 5.9 GB into Storage-on-file only re-hosts the same disk behind HTTP
  `[INFERENCE]`.
- **Use Supabase Storage only for objects served across a network boundary:** previews for remote
  viewers, share links. Its policies use `(storage.foldername(name))[1]::uuid` with
  `authz.is_member` `[SOURCE]`.
- **Legacy files stay where they are.** Their rows get `storage_uri` backfilled from `payload.path`. New
  writes use the org-scoped layout. `[UNKNOWN]`: whether every legacy `payload` path is under
  `<data dir>`. A query sample resolves it.
- **Temporary files:** the eve sandbox `/workspace` is per session. Capabilities write anything durable
  outside it (`[SOURCE]` sandbox docs, "persist important artifacts outside the sandbox").

### G.3 Trace from a final artifact
Each link in the chain comes from a specific field:

| From | To | Via |
|---|---|---|
| artifact | org, project | `org_id`, `project_id` |
| artifact | tool call | `tool_call_id` |
| tool call | capability, tool | `capability@version`, `tool@version` |
| tool call | approval | `approval_id` → `decided_by`, `action_hash` |
| tool call | run | `run_id` |
| run | agent, instructions, environment | `provenance` |
| run | model | `ops.events` / `ops.costs` |
| run | conversation, task | `conversation_id`, `task_id` |
| run | parent run | `parent_run_id` |
| artifact | source artifacts | `parent_ids[]` (recursively) |
| artifact | QA | `evals.trials` / `status` |

---

## H. Master implementation plan
See `docs/superpowers/plans/2026-10-06-master-implementation-plan.md`.

---

## I. Decision register

### DECIDED (implied by the brief, plus the repo's own locked rules)
- **D1.** Single-org deployment, multi-tenant-ready architecture.
- **D2.** Supabase Auth is the identity authority. Roles are owner/admin/member/viewer. No complex RBAC.
- **D3.** RLS is the real tenant boundary. App paths do not run as a BYPASSRLS role.
- **D4.** eve is the only agent runtime. Tenant identity is never inferred from model-visible input.
- **D5.** Postgres is the evidence plane, through typed repositories. No arbitrary SQL from eve.
- **D6.** Approval follows side-effect and economic risk, not tool existence.
- **D7.** Evaluation has three layers (L1/L2/L3), versioned and comparable.
- **D8.** Domain-per-schema, and generic buckets promoted only under query pressure. Hence `ops`/`evals`
  schemas, no table-per-type, and no capability, suite or provenance tables (principles; Audit §G).
- **D9.** `content_assets` stays the production record (d-007). It is extended, not forked.
- **D10.** No billing, Stripe, quotas, invitations, enterprise RBAC, eve memory, self-improvement or new
  creative capabilities in this programme.

### NEEDS HUMAN DECISION
| # | Question | Options | Recommendation |
|---|---|---|---|
| **N1** | What does "execution authority" mean, given eve can't invoke tools without a model turn? | A literal / **B shared capability layer** / C wait for eve | **B** (§E.1) |
| **N2** | How does Next prove the caller to eve? | (a) forward the user's Supabase JWT and verify with `jwtHmac` against the GoTrue secret, with org/project/run as headers; (b) **Next mints its own short-lived HS256 "execution grant"** (shared secret Next↔eve) containing the full context; (c) asymmetric ES256 grant | **(b)**: eve never needs the GoTrue secret, the context is signed as one unit, and run/project are covered by the signature <br>**Superseded 2026-10-07 by P2.0 (#369):** Ed25519, per-principal keys, verified in Postgres (`authz.assume`). With HS256 the verifier (eve) could mint. See `2026-10-07-p2-service-identity-grant-design.md`. |
| **N3** | Where do projects live? | keep `tasks.projects` / **move to `public.projects`** | **move**: projects span tasks, runs, artifacts and chat |
| **N4** | eve durability | **local world on backed-up path + evidence in `ops.*`** / adopt `@workflow/world-postgres` now | **local world now**; world-postgres spike in P3 (experimental, no auth or encryption, needs direct non-pooled connection `[SOURCE]` README) |
| **N5** | Approval defaults and approvers | R2 `once` per run vs `always`; approvers = owner+admin vs owner only | R2 `once` per run, R3 `once` per session, R4 `always`; approvers **owner + admin** |
| **N6** | Costs | **`ops.costs` (JSONL kept as local write-ahead until parity)** / stay JSONL | **`ops.costs`**: cost must join to org/run |
| **N7** | Paid evals in CI | none / **L2 on `agent/**` PRs with a budget cap** / nightly only | **L2 on agent PRs, capped; L3 nightly/manual** |
| **N8** | Migration tool | **Drizzle baseline + `--custom` SQL for policies/grants** / Supabase CLI migrations | **Drizzle** (schema is TS, policies can live beside tables) |
| **N9** | Chat Backend A (direct `claude` CLI, bypasses eve) | keep as an `ask_claude_code`-style capability / **retire, use eve + `ask_claude_code`** | **retire**: one chat path |
| **N10** | Network reach before auth lands | **loopback only** / tailnet with Tailscale ACL | **loopback** in P0; tailnet after P1 |
| **N11** | Legacy media files (5.9 GB) | **leave in place, backfill `storage_uri`** / move into the org layout | **leave in place** |
| **N12** | eve production mode | **`eve start` under launchd** in P2 / stay on `eve dev` | **`eve start`**: dev mode never fires schedules and uses dev snapshots |

### DEFERRED
- **Phase 6 items:** organization switching, invitations, role management UI, quotas and rate limits,
  per-org integrations and credentials (Vault), multi-org watchers and devices, folding
  `tasks.task_events` into `ops.events`.
- **Not in this programme:** billing and usage metering.
- **Platform items:**
  - OTel export to the existing collector (evidence lives in `ops.*` first);
  - Supabase Storage beyond browser-served objects;
  - `@workflow/world-postgres` in production;
  - Custom Access Token Hook (org/role claims in the JWT; optimization only).
- **Agent and roadmap items:**
  - eve memory, skills mount, subagents and `creative-director` (filesystem contract §H);
  - supervisor (d-015);
  - real-outcome metrics ingestion.

### UNKNOWN (and what resolves it)
- **U1.** Does postgres-js through Supavisor work with `prepare: true` today, or are statements quietly
  re-prepared? Resolve with a two-transaction test, then set `prepare:false` regardless.
- **U2.** Are migrations 0000–0013 applied exactly as written? Resolve with
  `pg_dump --schema-only` diffed against `drizzle-kit` output, before baselining.
- **U3.** Does `getClaims()` verify HS256 locally on this GoTrue version? Read the auth-js source, or
  check whether asymmetric `JWT_KEYS` is supported.
- **U4.** Does anything outside this repo use the `postgres.local` connection (n8n, sibling repos)?
  Resolve by sampling `pg_stat_activity` over a day before switching roles.
- **U5.** Is `@workflow/world-postgres` 5.0.x protocol-compatible with eve 0.54.3? Resolve with a
  scratch-DB spike.
- **U6.** eve approval expiry, and what triggers `timed-out`. Read the `approval.candidate` emitters;
  we set our own `expires_at` regardless.
- **U7.** Does `onMessage`-returned auth replace `auth.current` on continuation turns? Resolve with an
  echo-tool spike.
- **U8.** Are all legacy artifact paths under `<data dir>`? Resolve by sampling `payload.path`.
