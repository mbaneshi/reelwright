# Migrations

**From 2026-10-06 (#290, P0.2) schema changes reach a database only through the migrator.** Applying
SQL files by hand with `psql` is no longer allowed.

## Workflow
1. Write the migration:
   - **schema change:** edit `domains/<name>/schema.ts`, then `drizzle-kit generate`;
   - **policies, grants, functions, seed data:** `drizzle-kit generate --custom` and write the SQL.

   Either way, the journal (`migrations/meta/_journal.json`) gets the entry.
2. Merge the PR.
3. From the main checkout:
   1. `just backup`
   2. `just db-migrate --dry-run` (lists the pending entries)
   3. `just db-migrate`
4. Check that `just db-migrate --dry-run` now prints `pending: none`.

## How tracking works
drizzle-orm's migrator reads the newest row of `drizzle.__drizzle_migrations`. It then applies every
journal entry whose `when` is newer, recording `sha256(file)` and `when` for each one. The stored hash
is never compared, so **never edit a migration that has been applied**. Add a new one instead.

## The 2026-10-06 baseline
Migrations 0000–0013 had been applied by hand, and the tracking table was empty. Before baselining:
- `scripts/db-migration-baseline verify 13` built a scratch DB from the 14 files and diffed its schema
  (public, tasks, chat, content) with live. The result was identical, 266 lines.
- The one data difference found was the `content` row in `domain_registry`. It had been inserted by
  hand in #40 and is now seeded by `0014_content-registry-seed` (idempotent).
- `scripts/db-migration-baseline apply 13` recorded 0000–0013. It checks for an empty table, an empty
  diff and a verified backup less than an hour old, and it saves rollback SQL next to that backup.
- `just db-migrate` then applied 0014, and a second run was a no-op.

## Extension dependency: pgsodium (0019, P2 #369)
`0019_authz-assume` creates the **pgsodium** extension and uses it only through
`authz.verify_ed25519` (`crypto_sign_verify_detached`) to verify the Ed25519 credentials of P2.
- **Supabase lists pgsodium as "pending deprecation"** (decision D2a in the P2 spec, §13). Check that
  it still ships before upgrading the `supabase/postgres` image. Run `just test` against the new image
  first.
- **The CI canary** is the first test in `test/authz-assume.test.ts`. It fails loudly if Ed25519
  verification disappears from Postgres.
- **The pgsodium swap is contained:** a replacement only has to reimplement `authz.verify_ed25519`;
  nothing else calls pgsodium.
- **Restore drills** must recreate the extension. The 2026-10-07 drill (`20261007T053751Z`) did.
- **Signing keys are not schema.** `authz.principal_keys` holds only public keys, registered by
  `just keys` / `just auth-key`. Private keys live in `~/.config/mytodo/keys` and are not in DB backups.
