# apps/web data layer (P1.5, #357)

Every read and write the web app makes, as functions of a trusted `ExecutionContext`. Each one runs
through `withDb(ctx)` (or `withSql(ctx)` for the data browser): as `app_rls`, under RLS, for the
signed-in user's org.

- **No org constants, and no `org_id` filters for access control.** RLS decides what exists for this
  caller. Inserts set `org_id` from `ctx`, which RLS re-checks.
- **Writes are attributed:** `created_by = ctx.userId`, plus an `actor`.
- **Callers only resolve the context:** pages, actions and routes resolve `ctx` (`src/lib/auth/context.ts`)
  and call in here, nothing else.

The cross-org and viewer tests in `data.db.test.ts` drive these same functions as different users in
two orgs.
