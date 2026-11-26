# Database backup and restore

P0.1 of the master plan (#289). The live Postgres runs in the `supabase-db` container. Its data
directory is a bind mount inside the repo checkout (`infra/volumes/db/data`).

## What exists

| Piece | What it does |
|---|---|
| `just backup` / `scripts/db-backup` | Full, verified dump to `<data dir>/backups/db/<UTC ts>/`. Writes `globals.sql` (roles), `postgres.dump` (every schema, including `auth`, `storage` and `drizzle`), `_supabase.dump`, `counts.tsv` and `SHA256SUMS`. The directory is `700` and the files `600`: the dumps hold auth data and role password hashes. Keeps the newest 14. |
| `just restore-drill` / `scripts/db-restore-drill` | Checks the checksums. Restores into a **throwaway** container built from the live image, on loopback, with no host mounts and no compose. Compares exact row counts with `counts.tsv`, runs the DB-backed suites (`packages/preproduction`, `apps/agent`) against the restored DB, then removes the container. Writes `drill-<ts>.log` next to the backup. |
| launchd `<label-prefix>.db-backup` | Backs up nightly at 03:30 local and runs the drill on Sundays. Install instructions are in the plist header. Logs to `<data dir>/backups/db-backup.log`. |

## Rules
- **Run `just backup` before any migration** or anything else that writes schema. Run it from the main
  checkout; it is read-only against the live DB.
- **Never test a restore against the live container**, and never run `docker compose` for stateful
  services from a worktree. The drill always uses its own container.

## RPO / RTO

These are assumptions to revisit when there is more than one user.

- **RPO: ≤ 24 h.** The backup is nightly, plus manual `just backup` before risky changes.
  - At today's write rate (about 300 app rows in total, the hottest table at 137 rows) a day's loss is
    small but real.
  - Tighten to hourly or WAL archiving if writes grow.
- **RTO: ≈ 15 min to a working DB.** Measured: the drill restores and verifies in under 2 min, so the
  remainder is human time.
  - Procedure:
    1. stop the stack;
    2. move the damaged `infra/volumes/db/data` aside (never delete it);
    3. start a fresh `supabase-db`;
    4. load `globals.sql`;
    5. `pg_restore -d postgres --clean --if-exists postgres.dump` (and `_supabase.dump`);
    6. run `just restore-drill` on the new backup you take right after.
  - Rehearse step 5 against the drill container first.

## Known limits
- **Backups live on the same disk** (`<data dir>`). They protect against the
  bind-mount/working-tree accident class (2026-09-17), not against losing the disk or the Mac.
  - There is no off-machine copy yet. Time Machine has **no destination configured**
    (`tmutil destinationinfo`, 2026-10-06).
  - Choosing an off-machine target is an owner decision.
- **Media (`<data dir>`, ~5.9 GB) is not covered** by these scripts; it is the same off-machine
  decision.
- **Row counts are taken right after the dump, not inside its snapshot.** A write landing between the
  two makes the drill report a mismatch. Re-run the backup when the system is quiet. Nightly runs
  happen at 03:30.
- **Restore and default privileges** (found in P1.2, #337): restoring as `supabase_admin` applies Supabase's
  default privileges in `public` to any table whose ACL was NULL in the dump, so `anon` and
  `authenticated` can gain grants the live table never had. Since 0016 every app table has an explicit
  ACL (enforced by `packages/db/test/rls-isolation.test.ts`), so a restore reproduces live grants. After
  any real restore, check `\dp` on the app schemas anyway.
