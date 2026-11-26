# The database boundary (P1.3, #341)

How application code reaches Postgres, and the one exception.

```
HTTP / agent tool / job ──► ExecutionContext ──► withDb(ctx) ──► app_rls ──► RLS (0016) ──► rows
admin operation ──► explicitAdminDb("reason") ──► ADMIN_DATABASE_URL (BYPASSRLS) — audited, allowlisted
```

## ExecutionContext (`context.ts`)
`{ orgId, userId, actor, role, source, requestId, projectId?, runId? }`, Zod-validated.

- **`orgId` / `userId` come from an entry point that has verified the identity**, never from request
  input, a tool argument or model-visible text:
  - a verified session in Next (P1.4);
  - a service principal from process config (eve, the worker, watchers).
- **`actor`** is a slug (`user`, `agent:eve`, `worker:preproduction`, …) recorded on every row written.
- **`role`** is the membership role as resolved at the entry point. It's for UX only; RLS re-checks
  membership itself.

## Service principals (P1.6, #366)
Non-human writers each have their own `auth.users` row (`just auth-user service <name> --org <id>`) and a
`member` membership in the org they work for. They don't sign in; their identity is process config,
in `~/.secrets`:

| Process | Context builder | `userId` from | `actor` | `source` |
|---|---|---|---|---|
| eve tools | `apps/agent/adapters/context.ts` `eveContext` | `MYTODO_EVE_PRINCIPAL_ID` | `agent:eve` | `eve` |
| preproduction CLI | `packages/preproduction/cli.ts` `workerContext` | `MYTODO_WORKER_PRINCIPAL_ID` | `worker:preproduction` | `worker` |
| dl / OBS watchers | `apps/agent/adapters/context.ts` `watcherContext` | `MYTODO_WATCHER_PRINCIPAL_ID` | `watcher:dl` / `watcher:obs` | `watcher` |

- **`orgId`** is `MYTODO_ORG_ID`. The CLI takes `--org <id>` from its spawner (eve or the web action,
  each passing its own context's org), so a run started from the web stays in the user's org.
- **A missing id fails closed:** the builder throws before any query.
- **Membership is still enforced by RLS.** A misconfigured org is refused by the database, not by the
  code.
- **The web service never holds these:** `infra/launchd/web-service.sh` unsets them, and
  `auth-boundary.test.ts` fails if web code names them.
- **`actor` is required** (0018): it has no default, so a write that forgets attribution fails.

## withDb(ctx, fn) (`with-db.ts`)
- **Connects only via `APP_RLS_DATABASE_URL`**, as `app_rls`. There's no fallback to `DATABASE_URL`,
  and it refuses, before its first query, any role that is superuser or BYPASSRLS.
- **Each call is one transaction:**
  1. `set local role authenticated` (a constant);
  2. `set_config('request.jwt.claims', <ctx as JSON>, true)` and
     `set_config('request.jwt.claim.sub', ctx.userId, true)`, both as **bound** parameters. Both are
     needed because `auth.uid()` reads different settings on a fresh Supabase image and on a
     GoTrue-migrated database.
  3. `fn(tx)`.
- **Role and claims are transaction-local**, so they never leak across pooled connections.
- **A malformed context is refused before the database is touched.**

## membershipsFor(userId) (`with-db.ts`, P1.4 #347)
The one read that happens before an ExecutionContext exists: which org and role a verified user has.

- **Same boundary as `withDb`:** `app_rls`, role `authenticated`, and claims carrying only `sub`. The
  `membership_select` policy therefore returns that user's own rows and nothing else.
- **Callers must pass an id taken from a verified session.**
- **Used by `apps/web/src/lib/auth/context.ts`.** The web flow:
  1. the Supabase session is verified with `getClaims()`;
  2. `membershipsFor(sub)` looks up the org and role;
  3. the `ExecutionContext` is built from that: `actor = user`, `source = web`;
  4. queries run through `withDb`.
- **What the web layer never reads:** an org, a role or a user from the body, URL, query, headers or
  token metadata.
- **One membership required.** No membership, or several (org switching is P6), means no context.

## app_rls (migration 0017)
- **`LOGIN NOINHERIT NOBYPASSRLS`, with no privileges of its own.** Its membership in `authenticated` is
  `INHERIT FALSE, SET TRUE`.
- **A bare query as `app_rls` gets `permission denied`.** Switching role without claims gets 0 rows and
  failed writes. It can't become `postgres`, `service_role`, `supabase_admin` or `anon`.
- **Password:** set by `scripts/db-set-app-password` and stored in `~/.secrets` as
  `APP_RLS_DATABASE_URL`.

## explicitAdminDb(reason) (`admin.ts`) — the escape hatch
- **For migrations, provisioning (`auth-user.ts`) and test fixtures only.** Never an application client.
- **Every open names a reason.** The session runs as `application_name = admin:<reason>`, so it's
  visible in `pg_stat_activity` and the logs, and each open is logged to stderr.
- **`ADMIN_DATABASE_URL` lives only in `~/.secrets.admin`**, which the launchd services never source.
  Only `just db-migrate` and `just auth-user` read it.

## Signed credentials (P2, #369) — shadow mode until G4
- **Each context carries a credential.** The builders above (web session, `eveContext`,
  `watcherContext`, `workerContext`) attach a credential signed with that principal's own Ed25519 key.
  Web's key signs for the verified human.
- **`withDb` presents it** to `authz.assume` (migration 0019), which verifies it in Postgres.
- **Until G4 this is shadow mode:** the result is only logged (`[p2-shadow]`), and the P1 claims still
  decide. G4 makes the verified identity authoritative.
- **Keys:** `just keys` creates `~/.config/mytodo/keys/<principal>.json` (mode 600) and registers the
  public halves. `just auth-key retire|revoke|list` manages them.
- **Application code never touches keys or tokens.** Only the builders import `@reelwright/db/identity`.
- Spec: `docs/superpowers/specs/2026-10-07-p2-service-identity-grant-design.md`.

## Guards (`test/boundary-guards.test.ts`, `test/withdb-boundary.test.ts`)

**Static:**
- **`@reelwright/db` exports no client.** Nothing imports a `db` binding from it (static or dynamic); the
  legacy BYPASSRLS export was deleted in P1.6.
- **No hard-coded org id** in `apps/` or `packages/` outside migrations and tests.
- **No code outside the approved files opens a DB connection.**
- **Only the allowlist imports `@reelwright/db/admin`.**
- **No service path sees the admin credential.**

**Against a database** (all as `app_rls`):
- normal request under RLS;
- wrong org invisible;
- viewer can't write;
- anonymous denied;
- forged `org_id` denied;
- cross-org update changes nothing;
- admin work only through the hatch;
- no silent BYPASSRLS.

## Trust boundary (stated, not overclaimed)
- **The database guarantees** that every `withDb` query runs under RLS for *some* claims.
- **It does not verify that a process derived those claims honestly**, because `set_config` isn't
  signed. Correct derivation is the entry points' job.
- **P2's signed Next→eve grant** extends verification across that hop.
