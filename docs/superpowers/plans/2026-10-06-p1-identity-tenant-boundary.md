# P1 plan — identity and tenant boundary

- **Date:** 2026-10-06
- **Status:** **APPROVED as-is by the owner, 2026-10-06** (clarifications PD1–PD6 folded in). Execution starts with P1.0, the blocking gate (#325). Each milestone reports evidence; P1 ends with an evidence report and a stop.
- **Authority:**
  - `docs/superpowers/specs/2026-10-06-target-architecture.md` (APPROVED), §A.2–A.6 and §D;
  - `docs/superpowers/plans/2026-10-06-master-implementation-plan.md` (APPROVED), §P1;
  - the owner's P1 brief and clarifications of 2026-10-06.
- **Baseline:** the P0 final state at `dev` @ `18b6f5a` (P0 PASS).
- **Invariant to preserve:** *every execution has an identity, every identity belongs to an
  organization, every consequential action has an authorization decision, and every consequential
  result leaves durable evidence.* P1 delivers identity, organization membership and the
  **database-level** authorization decision. The capability-level decision is P2; durable evidence
  (`ops.*`) is P3. P1 adds only the identity columns those need.
- **Tags:** `[OBSERVED]` checked live or in code · `[SOURCE]` documented · `[PROPOSAL]` · `[UNKNOWN]`.

## 0. Decisions settled by the owner (2026-10-06)

| # | Decision |
|---|---|
| PD1 | **Keep the approved P1/P2 boundary.** P1: identity, organizations/memberships, DB RLS, the `ExecutionContext` definition, and DB-level enforcement. P2: the signed Next→eve grant, human identity inside eve, and capability-boundary authorization. In P1, eve acts as `eve@system`. **Human provenance for eve-started execution is intentionally incomplete until P2** (§6). |
| PD2 | Keep the approved names: `memberships`, `org_id`, `created_by`, `initiated_by`, `actor`. |
| PD3 | Add the `viewer` role now. |
| PD4 | **P1.0 is a blocking security gate.** Nothing else in P1 starts until it passes. |
| PD5 | Email + password, admin-created accounts, public signup disabled. No magic links, OAuth, invitations or email infrastructure. |
| PD6 | **eve stays localhost-only for all of P1.** Tailnet access to the dashboard is not restored in P1. |

**Out of scope for P1:** billing, invitations, quotas, complex RBAC, memory, autonomous
self-improvement, creative capability expansion, media-storage migration, eve Postgres world, OTel
export, signed eve grants, capability-boundary authorization.

---

## 1. What P0 establishes for P1

| P0 fact | P1 can assume | Evidence |
|---|---|---|
| Verified backup + restore drill | Every P1 migration is preceded by `just backup` and rehearsed on a restored copy | `infra/BACKUP.md`; drill PASS `[OBSERVED]` |
| Migrator-only schema changes, verified baseline | P1 migrations are journal entries **0015+**, applied with `just db-migrate`; scratch-from-files == live is re-checkable | `pending: none` `[OBSERVED]` |
| CI against a migrated `supabase/postgres:17.6.1.136` service | RLS isolation and negative-path tests run on every PR (the image has `auth.*`, `authenticated`, `auth.uid()`) | `.github/workflows/ci.yml` `[OBSERVED]` |
| `just test` never touches live | Fixture orgs and users in tests are safe | `scripts/test` `[OBSERVED]` |
| Next + eve on loopback, guard test | P1 adds compose ports to the same guard | `loopback.test.ts` `[OBSERVED]` |
| eve: no default tools, 9 gated tools; channel trusts any loopback caller (`MYTODO_EVE_LOCAL_TRUST`) | P1 leaves the tool/approval boundary alone; eve's trust is safe **only** while loopback-only, hence PD6 | `/eve/v1/info`; `channels/eve.ts` `[OBSERVED]` |

**Gaps found auditing for P1** `[OBSERVED]`, live 2026-10-06:
- **The pooler publishes `0.0.0.0:5432` and `0.0.0.0:6543`, and the API gateway (Auth, PostgREST,
  Studio) publishes `0.0.0.0:8000`.** All three are reachable from the LAN IP and the tailnet IP.
  - The secrets are custom, not the public defaults, and the gateway answers 401 without a key.
  - But the Postgres password leads to a BYPASSRLS role.
  - Signup is enabled (`DISABLE_SIGNUP=false`).
- **Hard-coded org id in 12 source files:** web ×6, agent ×5 (one is a test),
  `preproduction/store/db.ts`.
- **The pooler authenticates any login role** via `pgbouncer.get_auth` (`require_user: false`), so a
  new `app_rls` role works through it unchanged.
- **One auth user (the owner) and one membership (`owner`) in one org.**
- **GoTrue** signs HS256, `JWT_EXPIRY=3600`, `SITE_URL` stale (`:3000`).

---

## 2. Milestones

Every milestone is one issue → one worktree → one PR → CI green → merge. Live changes follow
`just backup` and a rehearsal on a restored copy. **Each milestone reports:**
- what changed;
- migration/schema evidence;
- RLS policy evidence;
- authorization-path evidence;
- tests added/run;
- known limitations;
- exact remaining risk.

### P1.0 — Blocking security gate: no non-loopback DB or API path
- **Change** (`infra/docker-compose.yml`):
  - publish the pooler as `127.0.0.1:5432` and `127.0.0.1:6543`;
  - publish the API gateway as `127.0.0.1:8000`.

  The `db` container already publishes nothing. Recreate **only** the two stateless containers
  (`supabase-pooler`, `supabase-envoy`), from the main checkout, after `just backup`. Never `db`, never
  from a worktree.
- **Auth config (`infra/.env`):**
  - `DISABLE_SIGNUP=true`;
  - `SITE_URL` and the redirect allow-list set to the dashboard origin.

  Recreate `supabase-auth` (stateless; its state lives in Postgres).
- **Regression coverage, layer 1 (CI):** extend `apps/web/src/loopback.test.ts` to parse **every
  `ports:` mapping in every compose file** under `infra/`. It fails on any mapping not prefixed with
  `127.0.0.1:`. It keeps covering package scripts and launchd scripts.
- **Regression coverage, layer 2 (host, not CI):** `scripts/check-exposure` (`just check-exposure`)
  enumerates this host's LAN and tailnet IPs and attempts TCP connections to every port mytodo owns:
  `47913`, `2000`, `5432`, `6543`, `8000`, `8088`. It also checks `tailscale serve status` for
  mytodo ports and exits non-zero if anything answers. It runs at every P1 milestone gate and in the
  nightly backup job, which logs a failure loudly.
- **Acceptance:**
  - `docker port` and `lsof` show `127.0.0.1` for `5432`, `6543` and `8000`;
  - `just check-exposure` passes;
  - LAN and tailnet probes are refused on all six ports;
  - `POST /auth/v1/signup` is refused;
  - every app still connects;
  - `just restore-drill` passes;
  - the compose guard fails on the pre-fix compose file.
- **Rollback:** revert the compose and `.env` change, then recreate the three stateless containers.

### P1.1 — Tenancy schema (migration 0015, custom SQL + Drizzle parity)
- **Roles:** `member_role` gains `viewer`.
- **`memberships`:**
  - `PRIMARY KEY (org_id, user_id)`;
  - `FK user_id → auth.users ON DELETE CASCADE`;
  - index `(user_id)`.
- **`org_id` indexes** on every org table.
- **`chat.messages.org_id NOT NULL`**, backfilled from its conversation.
- **Composite FKs** (parents gain `UNIQUE (org_id, id)`):
  - messages → conversations;
  - tasks → projects;
  - task_events → tasks.
- **Projects move to `public.projects`** (approved N3); same ids; `tasks.tasks.project_id` re-pointed.
- **Attribution:**
  - `created_by uuid → auth.users` and `actor text NOT NULL` on tasks, projects, conversations,
    messages, content_assets, obs_templates and runs;
  - `content.runs.initiated_by uuid`;
  - backfill: owner + `actor='legacy'`.
- **`updated_at`:** a trigger, and the column added where missing (content_assets, projects).
- **Acceptance:**
  - applies on a restored copy;
  - `db-migration-baseline verify 15` == live after apply;
  - backfills complete (`messages.org_id` 74/74, projects 2/2);
  - `drizzle-kit generate` shows no diff;
  - a cross-org child insert fails.

### P1.2 — `authz` helpers, policies, grants (migration 0016)
- **Schema `authz`** (not exposed to PostgREST):
  - `authz.is_member(org)` and `authz.has_role(org, min member_role)`;
  - `SECURITY DEFINER STABLE`, `search_path=''`;
  - `EXECUTE` to `authenticated` only.
- **Drop all existing (recursive) policies.** Create per-command policies `TO authenticated`, helpers
  wrapped in `(select …)`:

  | Command | Rule |
  |---|---|
  | SELECT | member |
  | INSERT / UPDATE | `has_role ≥ member`, `WITH CHECK created_by = (select auth.uid())` where present |
  | DELETE | `has_role ≥ admin` |
  | `memberships` / `organizations` writes | owner |
  | `domain_registry` | read-only for authenticated |
  | viewer | SELECT only |

- **Grants:**
  - `USAGE` on app schemas + DML to `authenticated`;
  - revoke `anon` from all app tables.
- **Isolation harness** (`packages/db/test/rls-isolation.test.ts`, in CI). Fixtures: orgs A and B; an
  owner-A, a member-B and a viewer-A user, inserted into `auth.users` in the test DB.

  For **every** org table:

  | Caller | Expected |
  |---|---|
  | member-A | reads and writes A |
  | member-B | reads 0 of A; writes into A fail |
  | viewer-A | reads, writes fail |
  | no claims | 0 rows, no error |

  Plus:
  - the cross-org composite-FK insert fails;
  - a **policy manifest** test fails if any table's policies differ from the expected set, or any
    policy targets `public`/`anon`.
- **Acceptance:**
  - harness green in CI;
  - no `42P17` or `permission denied` for legitimate `authenticated` access;
  - `EXPLAIN` of an org-scoped list uses the `org_id` index.

### P1.3 — `withDb(ctx)` as a real enforcement boundary; the admin escape hatch
**`ExecutionContext`** (Zod, `packages/db/context.ts`): `{orgId, userId, actor, role, source,
requestId, projectId?, runId?}`, the approved §A.6 shape. P2 re-exports it and never redefines it.

**`withDb(ctx, fn)`** runs one transaction:
1. `set local role authenticated` (role from a fixed allowlist);
2. `select set_config('request.jwt.claims', $1, true)`, where `$1` is **bound** JSON
   `{sub: ctx.userId, role:'authenticated', org_id, actor}`;
3. `fn(tx)`.

It uses `prepare:false`.

**How access outside `withDb` fails closed.** The guarantee comes from the database, not from
convention:

1. **Login role `app_rls`** (migration 0017 creates it; the password is set by admin script, never in
   git):
   - `LOGIN NOINHERIT NOBYPASSRLS`;
   - **no privileges on any app table, schema or function of its own**;
   - its only grant is membership in `authenticated`.

   Because of `NOINHERIT`, a session connected as `app_rls` **cannot read or write anything** until it
   switches role. Any bare query gets `permission denied`.
2. **Switching role without claims gets nothing.** `auth.uid()` is null, so every policy denies:
   SELECT returns 0 rows, and writes fail `WITH CHECK`.
3. **Every app process holds only `app_rls` credentials.** That covers web, eve, the worker and the
   watchers. The plain `db` export is removed from `@reelwright/db`; the only exported client path is
   `withDb`.

**Negative regression tests** (CI, `packages/db/test/withdb-boundary.test.ts`):
- connect as `app_rls` with a raw postgres client, `select … from tasks.tasks` → `permission denied`;
- `insert` → `permission denied`;
- `set role authenticated` without claims → `select` returns 0 rows, `insert` fails;
- claims for org B cannot read org A rows, and cannot insert a row with `org_id` = A;
- `@reelwright/db` has no export that yields an unwrapped client (an export-surface snapshot test);
- `withDb` refuses an invalid context (Zod) and a role outside the allowlist;
- claims are bound parameters (injection attempt in `actor` stays inert).

**Stated trust boundary** (this is not overclaimed):
- The database enforces that every app query runs under RLS with **some** claims.
- It cannot tell whether a server process derived those claims honestly. `set_config` is not
  signature-verified, and the server processes are the trusted computing base.
- P1 therefore guarantees correct **derivation** at each entry point: `getExecutionContext()` from a
  verified session in Next, and service principals from config in the worker and watchers.
- P2's signed grant extends verification across the Next→eve hop.

**Admin client = privileged escape hatch:**
- **Separate credentials:** `ADMIN_DATABASE_URL` (the BYPASSRLS `postgres` role) lives **only** in
  `~/.secrets`. It is never in `apps/*/.env*`, never in the launchd service env, never in CI secrets
  except the test-DB bootstrap.
- **Explicit, small allowlist of importers/users** of `@reelwright/db/admin`:
  1. `packages/db/migrate.ts` (migrations);
  2. `scripts/auth-user.ts` (provision human users, service principals and memberships);
  3. `packages/db/test/**` fixtures (test DB only).

  Nothing else. In particular **not** the worker: the worker receives `orgId` + `runId` from the
  caller that spawned it and loads the run under `withDb`, so another org's run is "not found".
- **Guard tests:**
  - an import-graph test fails if any file outside the allowlist imports `@reelwright/db/admin` or reads
    `ADMIN_DATABASE_URL`;
  - a test fails if `ADMIN_DATABASE_URL` or a `postgres`-role URL appears in any app `.env` example or
    any launchd script.

**Credentials seam:** `credentials.for(ctx.orgId, name)` in `@reelwright/models` (single-org passthrough).

**Acceptance:**
- all negative tests green in CI;
- the harness passes **through `withDb`**;
- allowlist guards green;
- `ADMIN_DATABASE_URL` is present only in `~/.secrets`.

### P1.4 — Authentication in Next (email + password, admin-created)
- **Session:** `@supabase/ssr` + `proxy.ts` (Next 16), used for session refresh only.
- **Sign-in:** a `/sign-in` page, email + password.
- **`getExecutionContext()`:**
  - `getClaims()`, never `getSession()` server-side;
  - looks up the membership and refuses users with none;
  - returns a validated context.
- **Every** server component, action and route calls it itself.
- **Accounts:**
  - `scripts/auth-user` creates human accounts (admin);
  - service principals `eve@system`, `worker@system`, `watcher@system` are `auth.users` rows that
    cannot sign in, each a `member` of the org;
  - signup stays disabled (P1.0).
- **Acceptance:**
  - no session → `/sign-in` for every page;
  - **every** server action and route handler without a session → 401. The test enumerates them from
    the source, so a new unguarded action fails CI;
  - forged or expired cookie → rejected;
  - service principals cannot sign in;
  - `POST /auth/v1/signup` refused.

### P1.5 — Web cutover and artifact isolation
- **All web DB access through `withDb(await getExecutionContext())`.** Writes set
  `created_by = ctx.userId` and `actor = 'user'`.
- **Remove** the 6 web `PERSONAL_ORG_ID` uses and the dead `lib/supabase.ts`.
- **Artifact isolation.** Inventory every path that exposes artifact data, then route each through
  one loader, `loadArtifact(ctx, id)`, which reads the row under `withDb`:
  - **metadata:** `/content`, `/content/<id>`, run stage docs, the database browser;
  - **thumbnails/previews:** `/api/content/thumbnail/[id]` and any preview;
  - **downloads:** any route that streams a file (none exists today; the inventory confirms it);
  - **filesystem-backed access:** any server code that reads a file path taken from an artifact row.
- **Cross-org and nonexistent ids return the same 404** (identical status, headers and body), so a
  response never reveals whether a resource exists.
- **Guards:**
  - a test asserts the cross-org response equals the nonexistent-id response for each artifact route;
  - a source guard fails if any `apps/web` route or server module reads the filesystem
    (`readFile`/`createReadStream`/`Bun.file`) outside the artifact loader's allowlist.
- **eve proxy:** `/eve/v1` stays a loopback-only rewrite (PD6). Its session ACL is P2.4.
- **Acceptance:**
  - web tests green;
  - signed-in walkthrough of every registry page and action;
  - cross-org metadata, thumbnail and file reads → 404, indistinguishable from nonexistent;
  - the filesystem-read guard is green.

### P1.6 — Agent, worker and watcher cutover; `app_rls` everywhere; hard-coded org guard
- **Who each process acts as:**

  | Process | Context |
  |---|---|
  | eve tools | `{org, userId: eve@system, actor:'agent:eve'}` from config. Human provenance comes in P2 (§6) |
  | worker | `worker@system`, org from its spawn arguments |
  | watchers | `watcher@system` + configured org |

- **Remove every hard-coded org id from production paths.**
- **Regression guard:** a test scans `apps/**` and `packages/**`, excluding `migrations/` and
  test-fixture directories. It fails on the literal org UUID, on any `PERSONAL_ORG_ID`/`ORG` constant,
  or on any other hard-coded UUID used as an `org_id` value.
- **Before the switch (U4):** sample `pg_stat_activity` over normal always-on operation to confirm no
  outside consumer depends on `postgres.local`.
- **Switch `DATABASE_URL` → `app_rls`** in web, agent and the launchd service env; restart the
  services.
- **Acceptance:**
  - agent and preproduction tests green;
  - one real preproduction run end to end, rows `actor='worker:preproduction'`, `initiated_by` set;
  - one eve `write_task`, row `actor='agent:eve'`, `created_by=eve@system`;
  - `pg_stat_activity`: app sessions are `app_rls` only;
  - the org-id guard green; `grep` → 0 hits in production paths.

---

## 3. Final P1 acceptance criteria (all required for P1 PASS)

| # | Criterion | Evidence required |
|---|---|---|
| A1 | **No non-loopback path:** dashboard `47913`, eve `2000`, pooler `5432`/`6543`, gateway `8000`, Traefik `8088` | `just check-exposure` PASS (LAN + tailnet refused); `docker port`/`lsof` loopback; compose-port guard green and proven to fail on the pre-fix file |
| A2 | **eve localhost-only** throughout P1 | A1 + `tailscale serve status` shows no mytodo ports |
| A3 | **Identity:** every page and every server action/route requires a verified session; signup disabled; accounts admin-created; service principals cannot sign in | P1.4 tests (route enumeration), signup refusal, account listing |
| A4 | **Organization + roles:** `memberships` with PK/FK; roles owner/admin/member/viewer | migration 0015 evidence; schema diff |
| A5 | **Real RLS:** isolation harness in CI (cross-org reads 0, cross-org writes fail, viewer read-only, no-claims 0, cross-org child impossible); policy manifest | CI run URL + harness output |
| A6 | **`withDb` is the enforced boundary:** `app_rls` alone can do nothing; role-switch without claims gets nothing; no unwrapped client export | negative regression tests in CI |
| A7 | **No BYPASSRLS in app paths:** app processes connect as `app_rls` only; admin client used only by the 3-entry allowlist; `ADMIN_DATABASE_URL` only in `~/.secrets` | `pg_stat_activity` sample; import/credential guards |
| A8 | **Attribution:** new rows in tasks, projects, chat, content_assets, obs_templates and runs carry `org_id`, `created_by`/`initiated_by` and `actor` | per-writer tests; live rows from P1.6 runs |
| A9 | **One `ExecutionContext`** used by every DB access in web, eve tools, worker and watchers | code + import graph; `withDb`-only access |
| A10 | **Artifact isolation:** metadata, thumbnails/previews, downloads and filesystem reads go through the RLS-checked loader; cross-org == nonexistent 404 | P1.5 tests; filesystem-read guard |
| A11 | **No hard-coded org ids** in production paths, with a regression guard | guard test; grep |
| A12 | **P0 invariants intact:** `pending: none` after each migration; CI green; eve 20 tools / 9 gated; `just restore-drill` PASS on a post-P1 backup | commands and outputs |

**P1 FAIL** if any criterion lacks evidence. Known limitations (§6) do not fail P1; they are recorded
residual risk.

**Rollback:**
- each migration has a paired down-migration;
- the `DATABASE_URL` switch is an env revert plus service restart;
- the cutover (P1.5/P1.6) goes live only after the harness and negative tests pass on a restored copy;
- a fresh backup is taken immediately before each live apply.

---

## 4. Sequencing

**P1.0 (gate) → P1.1 → P1.2 → P1.3 → P1.4 → P1.5 → P1.6 → P1 evidence report → stop.**

P1.1–P1.3 change the database only; the apps keep running as today until the cutover. P1.4 can be
built in parallel with P1.2–P1.3, but merges after P1.3.

## 5. Risks

| Risk | Mitigation |
|---|---|
| The RLS cutover silently breaks a page or writer | Harness + negative tests on a restored copy first; `withDb`-only access fails closed; route-enumeration auth tests; signed-in walkthrough |
| Transaction-mode pooler and session settings | `set local`/`set_config(…, true)` are transaction-scoped; every access runs in a transaction; `prepare:false`; tested through the pooler |
| `getClaims()` with HS256 calls GoTrue per request (U3) | Measure in P1.4; acceptable on loopback |
| An outside consumer depends on `postgres.local` (U4) | `pg_stat_activity` sampling before the switch |
| Recreating containers in P1.0 | Stateless containers only (pooler, envoy, auth); backup first; main checkout only; never `db` |
| A parallel session changes infra mid-phase (as #299 did) | Guards as tests: compose ports, exposure check, policy manifest, admin/credential allowlists, org-id scan |

## 6. Known limitations at P1 exit (recorded, not failures)

- **Human provenance for eve-started execution is intentionally incomplete until P2.** eve-initiated
  rows are attributed to `eve@system` / `actor='agent:eve'`, not to the human who asked. The signed
  Next→eve grant (P2.3) and the session ACL (P2.4) close this.
- **Trust boundary.** The database verifies that every app query runs under RLS, not that a server
  process derived its claims honestly. Server processes are trusted until P2's signed grant extends
  verification to eve.
- **No capability-boundary authorization yet** (P2). Side effects still run where they run today;
  only their DB access is under RLS.
- **No `ops.*` evidence tables** (P3). Approvals are still eve's session-scoped `once()` (P0
  limitation).
- **Single org operationally.** Org switching, invitations and per-org credentials are P6. Tailnet
  access is not restored in P1.
- **Same-disk backups** (P0 residual risk) remain.
