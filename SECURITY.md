# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for a security problem. Use GitHub's private vulnerability
reporting: on this repository, go to **Security → Report a vulnerability**. Include what you
found, how to reproduce it, and the impact you expect.

You should get an acknowledgement within a few days. Reelwright is maintained by one person, so
please allow reasonable time for a fix.

## Scope

In scope: authentication and row-level-security bypasses in `packages/db` and `apps/web`, the
renderer sandbox in `packages/blender`, path or input-root escapes in any producer, and secrets
or personal data accidentally committed to this repository.

Out of scope: findings that need an attacker who already controls your machine or your
`~/.secrets*` files, and denial of service against a locally running development stack.

## Handling secrets

If you find a credential in this repository or its history, report it privately as above rather
than using it.
