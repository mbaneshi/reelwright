# Contributing to Reelwright

Reelwright is a developer preview, and the most useful contribution right now is a report from
someone who tried to set it up. If you got stuck, open an issue with the command you ran, the
output, and your OS.

## Ground rules

- **One issue, one pull request.** Open or comment on an issue first for anything beyond a typo.
- **Keep PRs small and tested.** The gate is `just test` (Bun's test runner). Do not add a
  `tsc` step or report "tsc clean"; correctness here is strict TypeScript plus Zod validation at
  every runtime boundary.
- **Package managers:** `pnpm` for installs, never `npm`; `bun` for scripts and tests.
- **No secrets, no personal data.** Never commit `.env` files, keys or real account names. Run
  `gitleaks git .` before you push.

## Read this before extending anything

[`docs/superpowers/specs/2026-09-14-architecture-principles.md`](docs/superpowers/specs/2026-09-14-architecture-principles.md)
explains why routing, tools and schema are built the way they are: a new capability is a data row
or a new file, never an edit to existing registration code. Reintroducing a folder-per-domain
route or a table-per-type schema will be treated as a regression, not a style choice.

## Adding a media producer

A producer meets the shared contract in [`packages/media`](packages/media/README.md): validated
input, declared input files, content-addressed identity, outputs checked on disk. Start from
`packages/blender` or `packages/carousel` as a worked example, and include tests that run without
the external tool installed.

## Code of conduct

Be kind and be specific. Disagree with the code, not the person.
