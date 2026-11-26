# Multi-account browser automation substrate — design proposal

**Date:** 2026-09-17. Feeds RFC #43 / discussion #44. Designed for the actual target scale
(dozens of accounts, multiple owners, multiple platforms, growing over time) rather than the
Phase-0 two-account proof — the proof stays small; the design underneath it doesn't paint itself
into a corner at account #3.

**On ToS**: noted as a parameter this system needs to track and respect per-account, not a
blocker on the design. All accounts in scope are real, owned accounts — either the operator's own
or a client's, entrusted for the client's own work — not scraped or synthetic identities. The
system tracks each account's platform status (including "blocked"/"flagged") as first-class data
so a real problem shows up as a status, not a surprise; it does not need a resolved industry-wide
ToS opinion before it can be designed correctly.

## 1. What this actually is

A pool of browser-controllable accounts, each capable of driving one or more AI-generation or
data-capture platforms, exposed to `eve` as a single capability: *"get me an asset of type X"* or
*"capture from source Y"*, without eve needing to know which specific account or browser did the
work. Same shape as Anthropic's Computer Use, Microsoft's Copilot browser agents, Perplexity's
Comet, OpenAI's Operator — a browser as a universal interface to a product with no API — built
here from primitives already proven in this estate, not a new framework.

## 2. Design goals, explicit

- **Scale is a first-class input, not an afterthought.** The inventory, router, and concurrency
  model must work the same way at 3 accounts and at 50 — no data model that only makes sense for
  a small hardcoded list.
- **Multi-owner from day one.** An account belongs to exactly one owner: the operator ("self") or
  a named client. The router must never be able to cross that line, even accidentally.
- **Deterministic scripts do the mechanical work; a model only sits at judgment points** — which
  account gets a job, whether a generated asset is acceptable, what to do when a platform's own
  content-policy filter blocks a request. Not: a model reading pixels and clicking through every
  step of every generation.
- **Reuse the account/CDP layer that already works** (`~/smart-standalone-harvestor`) rather than
  building a second one. Reuse the "generic bucket, promote later" DB principle already
  established in this repo rather than over-designing a schema before real query pressure exists.
- **Resource-aware by construction.** N browser profiles do not all run at once by default — the
  design defaults to launch-on-demand with a bounded concurrent pool, because running dozens of
  Chrome instances simultaneously is a real machine-resource ceiling, not a hypothetical one.

## 3. Components

```
                         ┌─────────────────────┐
  eve (request: "make    │   Router/Scheduler   │
   me an X for client Y")│  picks account+       │
            ────────────▶│  platform, enforces   │
                         │  owner isolation      │
                         └──────────┬───────────┘
                                    │
                    ┌───────────────┼───────────────┐
                    ▼               ▼               ▼
             ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
             │ Browser Pool │ │  Platform    │ │  Judgment    │
             │  Manager     │ │  Adapters    │ │  (Ollama)    │
             │ (launch/    │ │ (Flow, Vids, │ │ quality check,│
             │  health/    │ │  ChatGPT     │ │ routing tie-  │
             │  teardown)  │ │  images, ...)│ │ breaks only   │
             └──────┬──────┘ └──────┬──────┘ └──────────────┘
                    │               │
                    ▼               ▼
          ~/smart-standalone-   one deterministic
          harvestor's chrome-   Playwright script
          up/-down/-status,     per platform,
          reused not rebuilt    parameterized by
                                 account alias
```

### 3.1 Account Inventory

The thing that answers "which account has what, and who does it belong to." A real table, not a
generic bucket — this is queried constantly by the router and needs indexed, typed columns from
day one (this is exactly the kind of query pressure the architecture doc's "promote to typed
columns" clause anticipates, unlike a one-off asset log).

```
accounts
  id            uuid, pk
  alias         text, unique         -- matches smart-standalone-harvestor's ALIAS
  provider      text                 -- 'google' | 'openai' | ...
  email         text
  owner_type    text                 -- 'self' | 'client'
  client_name   text, nullable       -- set iff owner_type = 'client'
  cdp_port      integer, nullable    -- from chrome-profiles.conf, if reused directly
  profile_dir   text, nullable
  notes         text, nullable
  created_at    timestamptz

account_platform_status
  id                  uuid, pk
  account_id          uuid, fk -> accounts.id
  platform            text            -- 'flow' | 'vids' | 'chatgpt_images' | ...
  status              text            -- 'active' | 'exhausted' | 'blocked' | 'unknown'
  quota_info          jsonb           -- whatever each platform's own free-tier shape needs
  last_used_at        timestamptz, nullable
  last_checked_at     timestamptz, nullable
```

`quota_info` stays `jsonb` deliberately — every platform's free-tier shape is different (Flow:
daily credits; Vids: monthly avatar + Omni counts; ChatGPT: unclear/unpublished), and this is
exactly the "generic payload, typed columns around it" split the architecture doc already
prescribes elsewhere.

### 3.2 Browser Pool Manager

Wraps `~/smart-standalone-harvestor`'s existing `chrome-up`/`chrome-down`/`chrome-status`
mechanism — same liveness check (`curl http://127.0.0.1:$PORT/json/version`) before deciding to
launch or reuse, same per-alias isolated profile directories. Adds one thing that repo doesn't
need for its own purpose: a **concurrency cap** (e.g. "at most 4 Chrome instances running at
once") with a queue for anything beyond that — the actual resource-scale answer, so 50 accounts
in inventory never implies 50 simultaneous Chrome processes.

Open question (Q3 in the RFC): call into that repo directly as a cross-repo dependency, or port
just this mechanism into mytodo. Either way, don't reimplement the launch/health/teardown logic
that already works.

### 3.3 Platform Adapters

One deterministic script per platform, same "one file, one capability" shape as eve's own tools
— `adapters/flow.ts`, `adapters/vids.ts`, `adapters/chatgpt-images.ts`. Each takes
`(cdpEndpoint, prompt, outputPath)` and returns `(resultPath, creditsUsed, status)`. Built on
Playwright (default) or `browser-use` where a platform's UI is unstable enough that hand-coded
selectors would break often (Q2 in the RFC — Playwright is the default until a specific platform
proves that wrong).

Each adapter owns its platform's specific quirks explicitly — e.g. Flow's adapter needs the
indirect-description-not-literal-dialogue prompt construction rule (already proven tonight) baked
in, plus retry logic for the probabilistic "prominent people" block, not a generic retry wrapper
that doesn't know why it's retrying.

### 3.4 Router/Scheduler

Given a request (`asset type`, optional `client_name`), the router:
1. Filters `accounts` to `owner_type = 'self'` or `client_name = <requested client>` — **hard
   filter, never soft** — a client's account is never selectable for a different client's or the
   operator's own personal work, and vice versa.
2. Filters `account_platform_status` to `status = 'active'` for the target platform.
3. Picks one (round-robin or least-recently-used by default; Ollama only gets involved if a tie
   genuinely needs judgment, e.g. weighing partial-quota accounts against each other).
4. Asks the Browser Pool Manager for a live CDP endpoint for that account.
5. Calls the platform adapter, records the result.
6. Updates `account_platform_status` (quota consumed, `last_used_at`, and `status` if the
   platform signaled exhaustion or a block).

### 3.5 Judgment layer (Ollama)

Deliberately narrow scope: routing tie-breaks (step 3 above, only when needed) and post-hoc asset
quality checks ("is this generated image usable, or was it a garbled/failed generation that still
returned 200"). Never driving the moment-to-moment browser interaction — that stays scripted and
deterministic, same "browser reserved for what has no cheap alternative" rule from `creditmill`.

## 4. Job record — what ties it all together

Reuses `content_assets` (already exists, per PR #40) rather than a new table for the actual
generated output — `asset_type: 'generated_image'` / `'generated_video'` / etc., `payload`
carrying `{ accountAlias, platform, prompt, clientName, creditsUsed }` alongside whatever the
platform itself returns. This is exactly the "generic bucket, promote later" case the schema was
already designed for — a new asset kind is a new `asset_type` string, not a new table.

## 5. Build sequence (design accounts for scale; build order stays incremental)

This section is about *order*, not scope — the design above doesn't change if this ships in one
step or six.

1. **Phase 0** (already scoped in the RFC): one platform, two accounts, one script, no router, no
   inventory tables yet — prove the mechanical path works.
2. **Phase 1**: stand up `accounts` + `account_platform_status`, backfill from
   `chrome-profiles.conf`'s existing 10 rows (real data already exists, just needs migrating in).
3. **Phase 2**: Browser Pool Manager with the concurrency cap, wired to the real
   `chrome-up`/`chrome-down` calls.
4. **Phase 3**: Router with owner-isolation enforcement — this is the one piece worth getting
   right before any client account ever gets used, not something to retrofit later.
5. **Phase 4**: second and third platform adapters (Flow, Vids), each with their own quirks
   handled explicitly.
6. **Phase 5**: wire the router into eve as a callable tool; Ollama judgment layer added only
   once there's a real routing tie or quality-check case to justify it.

## 6. Risks worth naming, not deferring

- **Owner isolation is a correctness requirement, not a nice-to-have**, given client accounts are
  in scope from the start — a router bug that lets a client's account get used for personal
  content (or vice versa) is a real trust problem, not a bug ticket. Phase 3 should have its own
  explicit test for this before Phase 4 adds more accounts.
- **Per-account platform status can go stale** the same way every other doc/ADR staleness pattern
  showed up tonight — `last_checked_at` exists specifically so the router can treat old status as
  suspect rather than trusted indefinitely.
- **Machine resource ceiling** is real (RAM/CPU per Chrome instance) — the concurrency cap in 3.2
  is not optional at real scale, and should be tuned empirically once Phase 2 exists, not guessed.
