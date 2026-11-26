# Scrub audit for the public Reelwright cut (#405, parent #393 §1)

Date: 2026-11-25. Read-only audit plus the tooling that keeps the result true.

## Secret scan
gitleaks 8.30.1 over all 302 commits found 20 hits; none is an owner-issued secret.

- 16 are false positives: JSON field names (`R2bKey`, `key`) and the string `verify_credential`.
- 4 are in `infra/.env.example`. Verified byte-identical to upstream `supabase/supabase`
  `docker/.env.example` (`ANON_KEY`, `SERVICE_ROLE_KEY`, `SECRET_KEY_BASE`,
  `S3_PROTOCOL_ACCESS_KEY_ID`, `S3_PROTOCOL_ACCESS_KEY_SECRET`), so they are public template defaults.
- No real `.env`, `.pem` or key has ever existed in history.

`.gitleaks.toml` allowlists exactly these paths; `gitleaks git .` now exits 0.

## Personal data
Handled by classification, not deletion. `scripts/public-allowlist` lists the paths that stay
private (owner content, journals, machine-specific launchd, owner tooling). `scripts/public-check`
scans everything else against `scripts/public-patterns`:

- `identity` patterns (personal addresses, account aliases) always fail the check.
- `owner` patterns (owner paths, brand, store dir) are warnings until #393 §2 genericises them;
  run `scripts/public-check --strict` to make them fatal. That is the target state before export.

Two specs in `docs/superpowers` named secondary accounts; those lines were reworded.

## Status
- Done: secret verdict, allowlist tooling, identity redaction in the shipped specs.
- Open (#393 §2): owner-path hits (`/Users/bm`, `mytodo-data`, `ir.mbaneshi`, `.pnpm-store-m4`).
- Open: owner confirms the ship/stay split in `scripts/public-allowlist`.
