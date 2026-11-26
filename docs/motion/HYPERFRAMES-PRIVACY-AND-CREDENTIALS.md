# HyperFrames: privacy and credentials (policy)

Issue #354. Applies to `hyperframes@0.8.137` (the version pinned in `packages/motion/package.json`), the
HyperFrames Studio it serves, the `heygen` CLI v0.8.1 and the installed `media-use` skill. Verified
2026-10-06 by reading the installed package code (`node_modules/.pnpm/hyperframes@0.8.137/.../dist`) and the
CLI's own status commands. **No secret values are recorded here. Nothing was revoked or disabled;** the
"Policy" section says what we do, and the owner decides the switches.

## TL;DR

- **Telemetry is on** for hand-run CLI commands and Studio, and sends more than its help text lists:
  hardware, OS, and agent/terminal details on every event. **After a HeyGen login it is tied to the HeyGen
  account email.** Turning it off changes no functionality in this version. Pipeline renders through
  `packages/motion` already run with telemetry off (§7).
- **A HeyGen OAuth login is active** (free plan, both credit buckets empty). `media-use` prefers HeyGen for
  voice, music, images and avatar video while it exists.
- **`GEMINI_API_KEY` is set in the owner's shell**, so a plain `hyperframes snapshot` sends frames to Gemini
  by default.
- **Our pipeline's render path is local.** The provider-backed commands are `cloud`, `publish`, `lambda`,
  `cloudrun`, `snapshot`/`capture` vision, and `media-use`/`heygen` generation. None is called from
  `packages/motion`.

## 1. What telemetry collects

**Where it goes:** PostHog, `https://us.i.posthog.com`, with an API key baked into the build. Events are
batched and flushed at exit, and the CLI sets `$ip: null` on each event.

**What the help text says it collects** (`hyperframes telemetry`): command names, render performance,
template choices, and OS / architecture / Node / CLI version. It says it does *not* collect file paths,
project names, video content, IPs or PII.

**What the code actually attaches to every event** (`trackEvent`, `src/telemetry/*`):

| Field | Meaning |
|---|---|
| `distinct_id` | a persistent `anonymousId` from `~/.hyperframes/config.json`. **After a HeyGen login, a `$identify` event links it to `identityKey(user) = user.email ?? user.username`**, so from then on usage is tied to the HeyGen account email. The `media-use` skill's own telemetry module says so too: *"If you sign in to HeyGen, usage links to your account email or username."* |
| system | `cli_version`, `os`, `arch`, `node_version`, `os_release`, `cpu_count`, `cpu_model`, `cpu_speed`, `memory_total_mb`, `is_docker`, `is_ci`, `ci_name`, `is_wsl`, `is_tty` |
| agent / terminal | `agent_runtime` (e.g. Claude Code detected), `agent_hint`, `execution_harness_hint`, `term_program`, and `agent_env_hints`: up to 16 environment-variable **names** matching agent patterns (names only, not values) |
| install / run ids | `invocation_id`, install-identity diagnostics, canary cohort flags (`$feature/canary-*`) |

**Event-specific fields** worth knowing:

| Event | Extra data |
|---|---|
| `cli_command`, `cli_command_result` | command name, exit code, duration |
| `render_observation` | render phases and timings, `composition_hash`, worker count, encoder flags; messages pass through a path-redaction step |
| `cli_error` | error name, message (redacted, ≤1,000 chars), stack trace (redacted, ≤2,000 chars) |
| `cli_catalog_search_miss` | **the raw search query text** you typed into `catalog` |
| `auth_login_*` | login method and outcome, under the account identity |
| `lint_report`, `check_report`, `registry_item_added`, `init_template` | rule ids / counts, registry item names (≤40), template names |

**Studio** (the browser app that `preview` serves) has its own PostHog client. It sends Studio events with
browser details: user agent, language, screen size and pixel ratio, timezone offset, Studio version,
agent runtime.

Not collected, as far as the code shows: video frames, project file contents, or environment-variable
values. Error and render messages are redacted for paths, but redaction is pattern-based, so treat it as
best effort.

## 2. How to disable telemetry

Any one of these works; nothing has been changed on this machine.

| Method | Scope |
|---|---|
| `hyperframes telemetry disable` | persists `telemetryEnabled: false` in `~/.hyperframes/config.json` |
| `HYPERFRAMES_NO_TELEMETRY=1` or `DO_NOT_TRACK=1` in the environment | per process; overrides the config (`telemetry status` then reports the env var as the source) |
| Studio | follows the CLI: the preview server injects `window.__HF_CLI_TELEMETRY_DISABLED`. Also off when the browser sends Do-Not-Track or the page's local storage has `hf-studio-telemetry-opt-out = "1"` |

`hyperframes telemetry status` shows the effective state and its source. Today: **enabled, source `config`,
227 tracked commands.**

## 3. Does disabling it change Studio/CLI functionality?

**No, not in 0.8.137.**
- Telemetry gates only one other mechanism, canary feature rollouts. With telemetry off every canary
  resolves to `telemetry_opt_out` (disabled).
- The only canaries defined in this version are `calibration-10` and `calibration-50`, which the code
  describes as inert ("gate nothing").
- A deliberate `HF_CANARY_<NAME>=1` override still works with telemetry off.

Separate from telemetry, and **not** switched off by it:
- the npm update check (`lastUpdateCheck` in the config);
- `feedback` prompts;
- the network fetches listed in §8.

**Re-check this on every HyperFrames upgrade.** A future canary could gate real behaviour.

## 4. What credentials are present

Presence and type only; no values were read into this document.

| Credential | Where | Type / state | Read by |
|---|---|---|---|
| HeyGen OAuth | `~/.heygen/credentials` (mode 600) | access + refresh token, scope `openid profile email`, expires 2026-10-16 but **refreshable** (so it persists); also caches the account profile (email, first/last name, username) | `hyperframes` (`auth`, `cloud`, `publish`, media-use HeyGen providers) **and** the `heygen` CLI v0.8.1 (same file) |
| HeyGen account | server side (`heygen auth status`) | plan `free`, billing type `subscription`, premium credits and add-on credits **empty** | — |
| `GEMINI_API_KEY` | owner's shell environment | API key (name present; value not inspected) | `snapshot` (vision descriptions, **on by default**), `capture` (asset descriptions; also `GOOGLE_API_KEY`, `OPENROUTER_API_KEY`), media-use Lyria music when HeyGen isn't available |
| Google Cloud ADC | `~/.config/gcloud/application_default_credentials.json`, an active gcloud project | application default credentials | `cloudrun` (deploys to the owner's GCP project) |
| AWS | none (`~/.aws` absent, no `AWS_*` variables) | — | `lambda` would fail |
| Claude Code subscription login | macOS Keychain / `~/.claude/.credentials.json` | Claude Code's own OAuth | **read by `hyperframes usage`** (an unlisted command, "read remaining harness subscription usage") to call Anthropic's usage endpoint. Read-only, but it is a credential read |
| HyperFrames install id | `~/.hyperframes/config.json` | `anonymousId`, `bucketSeed` (identifiers, not secrets) | telemetry, canaries |

## 5. What the credentials authorize

- **HeyGen OAuth:** the scope string lists only identity scopes (`openid profile email`), but the CLI
  sends the same bearer token to HeyGen's API for everything else:
  - cloud renders (`cloud render|list|get|delete`);
  - project hosting (`publish`);
  - HeyGen media catalog search (music, images);
  - HeyGen generation: TTS voice, avatar video, lipsync, video translate, background removal.

  What the API actually allows is decided server-side by the account's plan and allowance. That can't be
  verified from the client without calling it, which wasn't done. `publish` uploads the **whole project**
  to a stable URL (private by default), a content-disclosure risk as well as a spend risk.
- **Gemini key:** whatever the key's Google project allows. Frames sent by `snapshot`/`capture` leave the
  machine.
- **GCP ADC:** deploying and running Cloud Run services in the active project, billed to it.
- **Claude Code OAuth:** `usage` reads it only to query remaining subscription usage.

## 6. Commands that can consume HeyGen or other provider credits

| Command / path | Provider | What it spends |
|---|---|---|
| `hyperframes cloud render` | HeyGen | cloud render allowance / credits |
| `hyperframes publish` | HeyGen | hosting; uploads project content |
| `media-use resolve --type voice` (skill) | HeyGen first, then ElevenLabs if `ELEVENLABS_API_KEY` is set, else local Kokoro | HeyGen free TTS allowance → credits |
| `media-use resolve --type bgm` / `music` | HeyGen catalog first, then Lyria (Gemini key), else local MusicGen | HeyGen allowance / Gemini usage |
| `media-use resolve --type image` / `video` | HeyGen catalog / HeyGen avatar video first | HeyGen allowance / credits |
| `heygen …` (lipsync, video-translate, background-removal, avatar video) | HeyGen | credits |
| `hyperframes snapshot` (default `--describe`) | Gemini, whenever `GEMINI_API_KEY` is set | Gemini API usage |
| `hyperframes capture` | OpenRouter / Gemini when a key is set | vision API usage |
| `hyperframes lambda …` | AWS | the owner's AWS bill (no credentials today) |
| `hyperframes cloudrun …` | GCP | the owner's GCP bill (ADC present) |

On today's **free plan with empty credit buckets**, HeyGen spend is bounded by the free allowance. What
happens when the allowance is used up wasn't tested.

## 7. Keeping local rendering local

**Our code path is already local, and already telemetry-free.**
- `packages/motion/hyperframes/catalog.ts` is the single HyperFrames CLI call site (guarded by
  `run.test.ts`), and it runs `render` only: local Chrome + ffmpeg. `render` has no cloud mode (`--docker`
  is local Docker).
- It spawns with `HYPERFRAMES_NO_TELEMETRY=1` and `DO_NOT_TRACK=1`.

What *does* report today:
- hand-run `hyperframes …` commands (for example the #339 benchmark, run directly);
- Studio sessions started with `hyperframes preview`;
- the `media-use` skill's scripts.

**Policy** (for agents and scripts):
1. **Never call** `cloud`, `publish`, `lambda`, `cloudrun` or `heygen …` from code. They are owner-run,
   one-off commands.
2. **`snapshot`: always pass `--describe false`** unless the owner asked for a Gemini description.
3. **`media-use`: pass `--local-only`** (Kokoro, MusicGen, local background removal). Use HeyGen only when
   the owner chose it for that asset.
4. **In pipelines, keep** `HYPERFRAMES_NO_TELEMETRY=1` (as `catalog.ts` does), and don't pass provider
   keys (`GEMINI_API_KEY`, `GOOGLE_API_KEY`, `OPENROUTER_API_KEY`, `ELEVENLABS_API_KEY`) into HyperFrames
   processes that don't need them.
5. **The d-012 boundary still holds:** generation accounts aren't publishing accounts. The HeyGen login is
   a generation account.

**Possible follow-up** (not done): extend the `run.test.ts` guard so that `packages/motion` contains no
`cloud`, `publish`, `lambda`, `cloudrun` or `snapshot` without `--describe false`.

## 8. Local/free vs. provider-backed/paid

| Operation | Runs | Cost / account |
|---|---|---|
| `render`, `preview`/Studio, `timeline`, `history`, `info`, `compositions`, `lint`, `check`, `compare`, `keyframes`, `beats`, `benchmark` | local | free |
| `snapshot --describe false` | local | free |
| `tts` (Kokoro-82M), `transcribe` (whisper / parakeet), `remove-background` (u2net), `catalog --query` semantic search | local, on-device models (first use downloads a model) | free |
| `add`, `catalog` | registry fetch from GitHub | free, network |
| `check` / `snapshot` fonts | Google Fonts fetched once, then cached | free, network |
| update check, `feedback` | npm registry / HyperFrames | free, network |
| `usage` | reads the Claude Code login, queries Anthropic | free, credential read |
| `snapshot` (default) / `capture` with a key set | Gemini / OpenRouter | **provider usage** |
| `cloud`, `publish`, media-use HeyGen paths, `heygen …` | HeyGen | **allowance → credits** |
| `lambda`, `cloudrun` | AWS / GCP | **owner's cloud bill** |

## Owner decisions (open)

1. Disable HyperFrames telemetry (`hyperframes telemetry disable`), or keep it?
2. Keep the HeyGen login (needed only for HeyGen media/cloud), or log out (`hyperframes auth logout`)?
   Logging out also stops telemetry being linked to the account email.
3. Keep `GEMINI_API_KEY` in the global shell environment, or scope it to the processes that need it?
