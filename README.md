<p align="center">
  <img src="docs/brand/mark.svg" width="160" alt="Reelwright">
</p>

<h1 align="center">Reelwright</h1>

<p align="center"><strong>The open-source engine for a one-person film studio.</strong></p>

---

Reelwright runs a solo creator's whole production loop as code: **topic → research → script →
storyboard → render → edit → publish**. An AI agent called **eve** coordinates the work, and
deterministic tools do the heavy lifting: headless Blender, ffmpeg, HyperFrames and Remotion,
carousel and photo renderers, and AI generators.

The name joins *reel* (film) with *-wright*, a craftsman who builds, as in wheelwright or
playwright.

## Status: developer preview

Reelwright is extracted from a private, working production system. It is run daily by its author,
but this public tree has **not yet been verified on a clean machine by anyone else**. Expect rough
edges in setup, and expect some tools to assume macOS. Issues that say "I followed the README and
got stuck here" are the most valuable thing you can file right now.

## What is in the box

| Part | What it does |
|---|---|
| `apps/agent` | **eve**, the agent: instructions, tools, watchers and evals |
| `apps/web` | The dashboard (Next.js): one dynamic route for every domain, English and Persian with RTL |
| `packages/preproduction` | The pre-production engine: ideas, research, scripts, shot lists, critique, with recipes and swappable model backends |
| `packages/media` | The shared media contract every producer meets: schema-validated input, content-addressed identity, on-disk output validation |
| `packages/blender` | Headless Blender as a deterministic template renderer, sandboxed |
| `packages/carousel`, `photocraft`, `filmcraft` | Carousel, photo and film finishing producers |
| `packages/motion` | HyperFrames, Remotion and reframing engines |
| `packages/generate`, `models` | AI generators and the model-per-job registry, with a spend log |
| `packages/resolve`, `obs`, `session` | DaVinci Resolve capability layer, OBS control, recording sessions |
| `packages/db` | Postgres schema (Drizzle), row-level security, migrations, signed service identity |

The design rule behind all of it: **a new capability is a data row or a new file, never an edit to
existing routing, schema or registration code.** Read
[`docs/superpowers/specs/2026-09-14-architecture-principles.md`](docs/superpowers/specs/2026-09-14-architecture-principles.md)
before extending anything.

## Requirements

- macOS is the tested platform
- [mise](https://mise.jdx.dev) (pins Node 24; eve refuses older), [pnpm](https://pnpm.io) 9, [Bun](https://bun.sh)
- Docker (the database runs as a self-hosted Supabase stack from `infra/docker-compose.yml`)
- `ffmpeg`
- Optional, per producer: Blender, DaVinci Resolve, OBS

## Quick start

```bash
git clone https://github.com/mbaneshi/reelwright.git
cd reelwright
mise install              # Node 24
pnpm install
just test                 # every package's tests, deterministically
```

To run the full stack you also need the database and secrets:

```bash
cp infra/.env.example infra/.env     # then replace every placeholder secret
just up                              # starts the Postgres/Supabase stack
just db-migrate                      # the only way schema changes reach the database
just dev                             # dashboard (web) and agent (eve) together
```

`just --list` shows every recipe. Two honest caveats:

- Some recipes load secrets from `~/.secrets` and `~/.secrets.admin` (plain env files). The full
  list of variables is not yet documented in one place.
- The dashboard needs a signed-in owner account; first-run provisioning is not yet a one-command
  flow.

## Configuration

| Variable | Meaning | Default |
|---|---|---|
| `REELWRIGHT_DATA_DIR` | Where renders, sessions, spend logs and backups live | `~/.reelwright` |
| `REELWRIGHT_LABEL_PREFIX` | launchd label prefix for `just svc-*` (macOS always-on services) | `dev.reelwright` |
| `REELWRIGHT_BRAND_DIR` | A directory with your own `tokens.json` and `SKILL.md` (see `brand/default/`) | the bundled neutral default theme |
| `REELWRIGHT_SKILLS_DIR` | Colon-separated directories of extra skills (`<name>/SKILL.md`), searched before the bundled ones; how you add your own creative-realm skill | none |

Per-tool settings use the same prefix. Each also accepts the legacy `MYTODO_<NAME>` spelling
(a leftover from the project's previous name) as a deprecated alias; the `REELWRIGHT_` name wins
when both are set.

| Variable | Meaning |
|---|---|
| `REELWRIGHT_<TOOL>_DIR` | Render directory for `BLENDER`, `CAROUSEL`, `FILMCRAFT`, `PHOTOCRAFT`, `GENERATE` (`REELWRIGHT_RENDER_DIR` for Blender) |
| `REELWRIGHT_<TOOL>_INPUT_ROOTS` | Colon-separated directories a tool may read inputs from |
| `REELWRIGHT_FILMCRAFT_BIN`, `REELWRIGHT_PHOTOCRAFT_BIN`, `REELWRIGHT_WHISPER_BIN` | Paths to external tool binaries |
| `REELWRIGHT_WHISPER_MODEL`, `REELWRIGHT_CHROME` | Whisper model file, Chrome binary |
| `REELWRIGHT_SPEND_DIR` | Where the model-spend log is written |
| `REELWRIGHT_MODEL_<JOB>` | Override a job's model chain, e.g. `REELWRIGHT_MODEL_ORCHESTRATOR="provider:model,..."` |
| `REELWRIGHT_ORG_ID` | The organisation the agent and workers act in |

## Safety defaults

- The agent never sends code to a renderer, only schema-validated data to trusted templates.
- Services bind to loopback only; `just check-exposure` verifies nothing answers off-host.
- Database access goes through row-level security; the admin connection is a separate escape hatch
  that must never reach a service process.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a vulnerability, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2026 Mehdi Baneshi
