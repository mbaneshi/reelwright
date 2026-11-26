# Master implementation plan — single-org deployment, tenant-safe core

- **Date:** 2026-10-06
- **Status:** **APPROVED** 2026-10-06; each phase starts only after an evidence report and explicit owner approval.
  - **P0 done** (#288–#293, #284).
  - **P1 done and frozen** (#366, PR #368, `f4e2b78`).
  - **P2 in progress:** P2.3's signed identity (#369) has G1–G3 shipped, with G3 shadow mode live since 2026-10-07. G4 (enforce) waits for the shadow window (≥ 2026-10-10) and the owner's go. P2.1, P2.2 and P2.4–P2.7 have not started.
- **Inputs:** `2026-10-06-current-state-audit.md` (current), `2026-10-06-target-architecture.md` (target).
- **Execution rules (house):**
  - one issue → one worktree off `dev` → one PR → merge;
  - `bun test` is the gate;
  - **never run `docker compose` for stateful services from a worktree**: DB work runs against a scratch
    container or the main checkout only, after a verified backup;
  - every phase ends with an evidence report to the owner before the next phase starts.
- **Assumed decisions:** the plan assumes the recommended option for each N-decision. If one changes,
  the phases marked ⚠N# change.

---

## Phase map

| Phase | Objective | Blocking decisions | Rough size |
|---|---|---|---|
| **P0** Safety & recovery | can't lose data, can't be driven from outside, can't spend/act unattended, tests run automatically | N10 | 6 PRs |
| **P1** Identity & tenant boundary | humans sign in; every query runs as `authenticated` under working RLS | N3, N8 | 6 PRs |
| **P2** Execution context & authority | one context from Next to eve to capability; no side effect outside the capability layer | N1, N2, N9, N12 | 7 PRs |
| **P3** Evidence plane | runs, tool calls, approvals, events, costs, artifact provenance in Postgres | N4, N5, N6 | 6 PRs |
| **P4** Evaluation plane | versioned, stored, comparable evals with a CI gate | N7 | 5 PRs |
| **P5** Human OS surfaces | the operator can see and control all of the above | — | 6 PRs |
| **P6** Multi-tenant hardening | only when a second real org is on the horizon | (future) | — |

**Sequencing:** P0 → P1 → P2 → P3 → P4 → P5. P4.1 and P4.2 (eval coverage, #286) can run in parallel
with P1–P2 because they only touch `apps/agent/evals`.

---

## P0 — Safety & recovery

**Objective:** remove the risks that are catastrophic or exploitable today, before any structural change.
**Prerequisites:** none.

| # | Change | Components | Migration work | Tests |
|---|---|---|---|---|
| P0.1 | **Full backup + restore drill.**<br>Nightly full dump (incl. `auth`, `drizzle`) via launchd into `<data dir>/backups/db/`.<br>Separate media backup target.<br>Scripted restore into a **scratch** postgres container, then run the suite against it. | `infra/launchd/`, `scripts/db-backup`, `scripts/db-restore-drill` | none | the drill script itself; documented RPO/RTO |
| P0.2 | **Migration baseline.**<br>Diff the live schema against migrations 0000–0013 (U2).<br>Insert baseline rows into `drizzle.__drizzle_migrations`.<br>Document "migrations only via `drizzle-kit migrate`". | `packages/db`, docs | baseline rows (admin) | `drizzle-kit migrate` on the restored scratch DB is a no-op |
| P0.3 | **Network boundary (N10).**<br>Next binds `127.0.0.1`.<br>Drop the tailnet `allowedDevOrigins` entry.<br>Confirm eve is on loopback only. | `apps/web` dev script, `next.config.ts`, `justfile` | none | `lsof` shows loopback only |
| P0.4 | **eve hardening (#284, amended).**<br>Set `defaultTools: false`.<br>Native `approval` per the risk table: R2 `once()`; R3 `once()`; `regenerate_stage` `always()` until P3.<br>Fix the stale `ask_claude_code` comment. | `apps/agent/agent/{agent.ts,tools/*}` | none | `/eve/v1/info` assertion test (no default tools; `requiresApproval` true on R2/R3); `eve_build.test.ts` |
| P0.5 | **CI skeleton.**<br>Find and fix the `packages/db` test hang.<br>Quarantine the machine-dependent `resolve` test (410≠416) behind `RR_LIVE`.<br>Add a root `just test`.<br>Add GitHub Actions for deterministic suites; DB tests run against a service-container Postgres. | `.github/workflows/ci.yml`, `justfile`, `packages/db/test`, `packages/resolve/test` | none | CI green on a PR |
| P0.6 | **Truth hygiene.**<br>Update HANDOFF.md (AvalAI, shell, chat, current state).<br>Ledger: supersede d-004, retire d-002, annotate d-003/d-006/d-014 §3.<br>Fix #286's command (`pnpm --filter agent eval`).<br>Gitignore `.playwright-mcp/`.<br>Validate `id` in the thumbnail route. | `HANDOFF.md`, `ledger.jsonl` (via PR), `.gitignore`, `api/content/thumbnail` | none | grep checks |

**Acceptance criteria:**
- a restore from last night's dump passes `just test` on a scratch DB;
- the baseline exists and `migrate` is a no-op;
- nothing listens on non-loopback;
- `/info` shows 20 tools, and none of R2/R3 lack approval;
- CI is green and required on `dev`;
- HANDOFF reflects reality.

**Rollback:**
- each PR is independent;
- P0.4 reverts by PR (approvals are config);
- baseline rows can be deleted (admin), with no schema effect.

**Evidence to move on:**
- the drill log;
- CI run URL;
- `/info` JSON excerpt;
- `lsof` output;
- one paid tool call parking for approval in a manual session (screenshot or transcript).

### P0 outcome notes (recorded 2026-10-06, #293)
- **Approval is a gate, not the approval system.** P0.4 uses eve's native `once()`/`always()`, and
  `once()` is **session-scoped**, not run-scoped as the risk table intends for R2. P3's durable
  `ops.approvals` (actor, org, tool, args hash, expiry, decision, consumption) replaces it. Until then,
  P0.4 means only "side-effect tools never run ungated".
- **`ask_question` and `todo` are disabled** along with the other eve defaults (`defaultTools: false`),
  which removes mid-turn clarification. This is a P0 safety trade-off, **not** an architectural
  principle. P2/P3 session semantics should support pause → human input → resume of the same run.
- **Backups are same-disk.** That is an explicit disaster-recovery risk until an off-machine
  destination exists (owner decision).
- **Regression:** #299 (always-on services) re-exposed the dashboard on `*:47913` plus the tailnet
  serve after P0.3. It was fixed in #301/#302 and is now enforced by `apps/web/src/loopback.test.ts`.
  The lesson: operational changes must be bound by the same invariants, enforced as tests, not only
  as configuration.

---

## P1 — Identity & tenant boundary

**Objective:** real users; RLS is the enforced boundary; no app path is BYPASSRLS.

**Prerequisites:** P0 complete; N3 and N8 decided; U1, U2 and U4 resolved.

| # | Change | Components | Migration work | Tests |
|---|---|---|---|---|
| P1.1 | **Tenancy schema repair.** All of it ships as one `--custom` SQL migration:<br>• add `viewer` to `member_role`<br>• `memberships` gets a PK, an FK to `auth.users` and an index<br>• `org_id` indexes on all org tables<br>• `org_id` on `chat.messages` (backfill), plus composite FKs `(org_id,parent)` for the messages, tasks→projects and task_events→tasks children<br>• `created_by`, `actor`, `updated_at` + trigger on mutable tables<br>• move projects to `public.projects` (N3) | `packages/db/domains/*`, migration 0014+ | additive + backfill (single org, so trivial) | migration applies on the restored scratch DB; schema tests |
| P1.2 | **`authz` + policies + grants.**<br>• `authz.is_member` and `authz.has_role` (`SECURITY DEFINER`, `search_path=''`)<br>• drop all old policies; add per-command policies `TO authenticated`, with helper calls wrapped in `(select …)`<br>• `USAGE` and DML grants to `authenticated`; revoke from `anon` | migration (custom SQL) | policy swap | **isolation harness** (spec §D.6) on scratch DB with a fixture second org |
| P1.3 | **`app_rls` role + `withDb(ctx)`.**<br>• bound-claims transaction wrapper; `prepare:false`<br>• `@reelwright/db/admin` split; import-guard test | `packages/db/{client,admin,with-db}.ts` | role creation (admin) | unit tests for the wrapper; import guard; harness passes via `withDb` |
| P1.4 | **Supabase Auth in Next.**<br>• `@supabase/ssr`, `proxy.ts`, sign-in page<br>• `getExecutionContext()`, verified via `getClaims()`<br>• `DISABLE_SIGNUP=true`; admin user script; service principals `eve@system`, `worker@system`, `watcher@system` | `apps/web`, `infra/.env` (via `.env.example` doc), `scripts/` | seed principals (admin) | e2e: unauthenticated request redirects to sign-in; server action without a session is rejected |
| P1.5 | **Cutover web to `withDb`.**<br>Every RSC, action and route uses `withDb(await getExecutionContext())`. Delete `PERSONAL_ORG_ID` from web. Delete dead `lib/supabase.ts`. | `apps/web/src/**` | none | web tests; manual walk through every page signed in; harness |
| P1.6 | **Cutover agent, worker and watchers to `withDb` under service principals** (interim context from config; P2 replaces this for eve). Delete remaining `PERSONAL_ORG_ID`/`ORG` constants. Switch `DATABASE_URL` to `app_rls` everywhere. | `apps/agent/**`, `packages/preproduction/store/db.ts`, `watchers/*` | env change | agent tests; preproduction DB-store tests; one preproduction run end to end |

**Acceptance criteria:**
- signing in is required for every page;
- the harness passes: org B sees 0 of org A's rows, a viewer can't write, a cross-org child insert fails;
- `grep PERSONAL_ORG_ID` → 0;
- no app process connects as `postgres` (`pg_stat_activity` shows `app_rls` only, plus admin jobs);
- full web walk-through works.

**Rollback:**
- policies and role ship in a migration with a paired down-migration (restore old policies);
- the `DATABASE_URL` switch is an env revert;
- run the cutover (P1.5/P1.6) only after P1.2/P1.3 pass the harness on the restored scratch DB;
- take a fresh backup immediately before applying to the live DB.

**Evidence to move on:**
- harness output;
- `pg_stat_activity` sample;
- signed-in walkthrough;
- a before/after query plan for one RLS'd list (index used).

---

## P2 — Execution context & authority

**Objective:** one validated `ExecutionContext` flows Next → eve → capability. No consequential side
effect happens outside the capability layer.

**Prerequisites:** P1 complete; N1, N2, N9 and N12 decided; U7 resolved (spike).

| # | Change | Components | Migration work | Tests |
|---|---|---|---|---|
| P2.1 | **`packages/capabilities` skeleton.**<br>• `ExecutionContext` Zod schema; `contextFrom(eveCtx)`<br>• capability definition with `riskClass`, `version`, a credentials resolver (single-org passthrough), and a `withDb` integration | new package | none | unit tests |
| P2.2 | **Minimal `ops.runs` + `ops.tool_calls`** (pulled forward from P3 so context is observable).<br>Capability wrapper writes start/finish rows. `content.runs` stays live for now. | `packages/db/domains/ops`, migration | new schema `ops` + RLS per §D.2 | harness extended to `ops.*` |
| P2.3 | **Execution grant + eve channel (N2, revised by P2.0 #369: Ed25519, verified in Postgres; steps G1–G5 in `specs/2026-10-07-p2-service-identity-grant-design.md`).**<br>• Next mints a short-lived grant with the full context<br>• eve `AuthFn` verifies it and stamps `principalType:"user"` + `attributes`<br>• replace the scaffold `[vercelOidc, localDev, placeholderAuth]` | `packages/db/identity/*`, context builders, `with-db.ts`; G5: `apps/agent/agent/channels/eve.ts` | per-principal Ed25519 key files (`just keys`) + migration 0019 (`authz.principal_keys`, pgsodium); no shared secret | eve tool echo test reads attributes; forged or expired grant → 401; U7 verified |
| P2.4 | **eve proxy as a route handler with a session ACL.**<br>`app/eve/v1/[...path]/route.ts` replaces the `next.config.ts` rewrite. It checks that session → run → org belongs to the caller, injects the grant, and streams responses. | `apps/web` | `ops.runs.eve_session_id` | test: another org's session id → 403; streaming still works for `useEveAgent` |
| P2.5 | **Port side effects into capabilities.** In order: preproduction (start/advance/regenerate/pick/approve/edit, plus run lease), OBS (scene/record/template launch), media producers (image, speech, Blender, carousel), DL, `ask_claude_code` (timeout, stderr/exit surfaced, session id persisted). eve tools become thin adapters. | `packages/capabilities/*`, `apps/agent/agent/tools/*` | none | existing tests move with the code; new failure-path tests for `ask_claude_code` |
| P2.6 | **Rewire Next actions to the control API → capabilities.**<br>Delete direct `spawn`/`exec`/OBS calls from `apps/web`. Retire chat Backend A (N9): migrate history read-only, remove `/api/chat/direct`. | `apps/web/src/app/**` | none | grep gate: no `child_process`/`@reelwright/obs` imports under `apps/web`; e2e preproduction from the UI |
| P2.7 | **eve production mode (N12).** `eve build && eve start` on loopback under launchd. `.eve/.workflow-data` on the backed-up path. `VERCEL_GIT_COMMIT_SHA`/`REF` set from the deploy script so provenance populates. | `infra/launchd`, `justfile`, `apps/agent` | none | restart drill: kill eve; launchd restarts it; a parked approval survives |

**Acceptance criteria:**
- every tool call row has `org_id`, `initiated_by`, `actor` and `run_id` that match the grant;
- a forged grant or another org's session is rejected;
- `apps/web` contains no side-effect imports;
- `PERSONAL_ORG_ID` is gone from eve paths;
- the eve restart drill passes.

**Rollback:**
- the capability port is incremental, one capability per PR, with the old path deleted only in the
  same PR once the new path is proven;
- the channel `AuthFn` change reverts by PR.

**Evidence to move on:**
- a trace of one chat-initiated preproduction run showing a consistent context across `ops.runs` (parent
  chat_turn → child preproduction), `ops.tool_calls` and artifacts;
- 403 test output;
- the restart drill log.

---

## P3 — Evidence plane

**Objective:** Postgres can reconstruct who did what, why, with which versions, at what cost.

**Prerequisites:** P2 complete; N4, N5 and N6 decided.

| # | Change | Components | Migration work | Tests |
|---|---|---|---|---|
| P3.1 | **`ops.events` + eve evidence hook.** `defineHook({"*"})` → idempotent insert on `meta.id`. `ops.runs.kind='chat_turn'` per turn. | `apps/agent/agent/hooks/evidence.ts`, migration | new table | at-least-once replay test (duplicate events → one row) |
| P3.2 | **`ops.approvals` as system of record.**<br>• hook mirrors `input.requested` / `approval.settled` / `input.resolved`<br>• capabilities enforce R2+ via `action_hash` + `expires_at`<br>• eve `approval.response` authorizer checks role (N5)<br>• control-API path writes approved rows | capabilities, hook, migration | new table | tests: unapproved R2 refused; replayed approval refused; viewer approval rejected; expiry honoured |
| P3.3 | **`ops.costs`.** Dual-write from `@reelwright/models` (JSONL stays as local write-ahead). Budget guard reads the DB once parity holds for 7 days. | `packages/models`, migration | backfill current-month JSONL | parity check script (DB sum = JSONL sum) |
| P3.4 | **Unify runs.** Migrate `content.runs` into `ops.runs` (`kind='preproduction'`). Update the preproduction `DbStore`. Add a lease with `lease_expires_at` (fixes the never-expiring lock). | `packages/preproduction/store`, migration | data migration (9 rows) + view for compatibility during transition | preproduction tests; stuck-lease recovery test |
| P3.5 | **Artifact provenance columns.** `run_id`, `tool_call_id`, `project_id`, `created_by`, `actor`, `status`, `parent_ids[]`, `storage_uri`, `sha256`, `bytes`, `updated_at`. Backfill `status`, `parent_ids` (from `parents`/`parentIds`; settles d-008/#122) and `storage_uri` (U8). Producers write columns. New files go under `orgs/<org>/…`. | `packages/media`, capabilities, migration | backfill 137 rows | backfill verification query; producer tests |
| P3.6 | **RLS-checked artifact serving.** `GET /api/artifacts/:id` replaces the thumbnail route. | `apps/web` | none | traversal test; cross-org 404 |
| (spike) | **`@workflow/world-postgres` on a scratch DB** (U5): compatibility and pooler behaviour. Report only. | worktree, scratch container | none | spike report |

**Acceptance criteria:** for any artifact produced after P3, one query returns:
- org, project, run chain, tool call, capability and tool versions;
- approval (who, when, the exact action hash);
- model(s) and cost;
- parent artifacts.

Also: approvals are enforced identically from chat and from the UI.

**Rollback:**
- tables are additive;
- the runs unification keeps a compatibility view until P5;
- costs dual-write until parity.

**Evidence to move on:** the trace query output for one real chat → preproduction → image → carousel
flow, plus the approval test suite.

---

## P4 — Evaluation plane

**Objective:** agent and tool behaviour is measured, stored, compared, and gated.

**Prerequisites:** P0.5 (CI). P4.1 and P4.2 can start any time. P4.3 onward needs P3.1.

| # | Change | Components | Migration work | Tests |
|---|---|---|---|---|
| P4.1 | **Routing coverage (#286):** one eval per tool, EN+FA where natural. | `apps/agent/evals/routing/*` | none | baseline pass rate recorded |
| P4.2 | **Negative and approval evals:** no default tools; R2/R3 park for approval; `maxToolCalls`; `noFailedActions`; `ask_claude_code` fallback. | `apps/agent/evals/*` | none | — |
| P4.3 | **`evals.eval_runs` / `evals.trials` + custom eve `EvalReporter`.** Trials expand by `repeat_index`. Versions and environment captured. | `packages/db/domains/evals`, `apps/agent/evals/reporter.ts` | new schema | reporter unit test with `mockModel` |
| P4.4 | **GEO eval writes to `evals.*`** instead of overwriting `report.md`. Add a human-grader record path. | `packages/preproduction/evals/run.ts` | none | — |
| P4.5 | **Regression gate.** L1 is required in CI. L2 runs on `agent/**` PRs with a budget cap (N7) and fails on a pass-rate drop past threshold. Nightly L2+L3 run. | CI, `scripts/eval-compare` | none | gate demonstrably fails on an injected routing regression |

**Acceptance criteria:**
- 20/20 tools have routing evals;
- an injected regression (a broken tool description) fails the PR gate;
- eval history is queryable per suite across commits.

**Rollback:** gates can be made advisory by config.

**Evidence to move on:** the comparison report across 2+ commits, and the failed-gate demonstration.

---

## P5 — Human OS surfaces

**Objective:** an operator understands and controls the system from Next.js alone.

**Prerequisites:** P3, and P4.3 for evals.

Each surface is a `domain_registry` row plus a renderer. No new route trees (principles).

| # | Surface | Reads | Controls |
|---|---|---|---|
| P5.1 | **Runs** (list, detail, live events via polling first, Realtime later) | `ops.runs/events/tool_calls` | cancel, retry (via capabilities) |
| P5.2 | **Approvals** queue | `ops.approvals` | approve/deny → eve `inputResponses` / control API |
| P5.3 | **Artifacts** (all asset types, lineage view) | `content_assets` | mark status (defective/superseded) |
| P5.4 | **Projects** (group tasks/runs/artifacts/chats) | `public.projects` + joins | create/archive |
| P5.5 | **Costs** (from `ops.costs`; replaces the JSONL view) | `ops.costs` | budget settings |
| P5.6 | **Agents / Tools / Evaluations / Organization** (read-mostly) | eve `/info`, capability registry in code, `evals.*`, memberships | org member list (owner) |

**Acceptance criteria:** the brief's eleven surfaces exist; every control goes through a capability; a
viewer sees everything and changes nothing.

**Evidence:** a recorded walkthrough of one full flow controlled from the UI.

---

## P6 — Multi-tenant hardening (not scheduled)

Start only when a second real org is planned:
- org switching (cookie-selected active org);
- invitations;
- role management UI;
- per-org credentials (Vault) and integrations;
- watcher and device-to-org mapping;
- quotas and rate limits;
- the Custom Access Token Hook (claims in the JWT);
- `task_events` → `ops.events`;
- an audit export;
- billing, if commercially required.

The P1.2 harness already proves isolation with a fixture second org, so P6 is product work, not a
security retrofit.

---

## What not to build during P0–P5
- Billing, Stripe, quotas, invitations, enterprise RBAC.
- eve memory, skills, subagents, `creative-director`, self-improvement.
- The supervisor (d-015).
- New creative capabilities.
- Moving the 5.9 GB media into Supabase Storage.
- `@workflow/world-postgres` in production (spike only).
- OTel export (evidence lives in `ops.*`).
- Changes to agent-native-lab experiments.

## Mapping to already-filed issues
- **#284** → P0.4 (amended to the risk table).
- **#285** (instructions rewrite + README card) → after P0.4, before P4.1. It pairs with the routing
  baseline.
- **#286** → P4.1. Fix its eval command in P0.6.
