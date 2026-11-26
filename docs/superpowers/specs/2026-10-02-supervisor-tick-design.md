# Supervisor, part 1: the tick, leases, auto-continue, and Telegram gates

- **Issue:** #156 (expanded: calendar + triggers becomes "the supervisor", built in parts)
- **Date:** 2026-10-02
- **Status:** draft, **postponed** by the owner on 2026-10-02 (other priorities first). Nothing here is
  implemented. To resume: answer §9, approve this spec, then write the implementation plan.
- **Owner decisions so far:** option A, locked as `d-015` (the clock is an eve schedule, not a separate
  pg-boss worker). Scope (a), parts 1 and 2 below, was the recommendation the owner left in place when
  postponing; confirm it on resume. The calendar and the governor get their own specs later.

## 1. Goal

Make the pre-production engine move by itself between human decisions.

Today a run only moves when someone types `just preprod advance`, clicks in the dashboard, or asks the
agent. After this spec:

- a run that reaches a gate **tells the owner on Telegram**;
- the owner approves or picks **from Telegram, the dashboard, or the CLI**;
- within about a minute the run **continues on its own** to the next gate or to the end;
- a run whose worker died **recovers on its own** instead of staying `running` forever.

**Success test:** the live GEO Part 1 run (`7d39403a-…`, parked at `critique`) is approved from a
Telegram button and reaches `done` (or its next gate) with nobody typing a command.

## 2. What exists, and the three gaps

The engine (`packages/preproduction/engine.ts`) runs stages in `loop()` until a gate, then sets
`status = 'awaiting_approval'`. The state is in `content.runs` (`status`: `pending | running |
awaiting_approval | failed | done`) and in versioned `content_assets` documents.

| Gap | Where in the code | Effect |
|---|---|---|
| Approval doesn't advance | `approve()` and `pick()` only update the document | The run stays `awaiting_approval` until a separate `advance` |
| The lock never expires | `tryLock()` sets `status = 'running'`, and only the same process clears it | A crashed or killed worker leaves the run `running` forever |
| Nobody is told | No notification path | The owner has to poll the dashboard |

## 3. Shape

```
launchd (dev) / eve start (prod)
        │ every minute
        ▼
apps/agent/agent/schedules/tick.ts      ← thin eve schedule (handler form)
        │ waitUntil(tick())
        ▼
packages/supervisor  (@reelwright/supervisor)
  tick():
    0. take the tick lock (pg_try_advisory_lock); if taken, exit
    1. read mode (kv 'supervisor.mode'); if paused, only do step 4
    2. recover: runs 'running' with an expired lease → 'pending'
    3. continue: pick at most ONE runnable run, lease it, spawn `advance` detached
    4. notify: turn run transitions into outbox rows; deliver due rows to Telegram
    5. listen: poll Telegram once (getUpdates, timeout 0); apply approve/pick buttons
```

**Rule:** all state lives in Postgres. eve is the clock. A parked eve session is never the only record of
anything.

### 3.1 Why a package, not code inside the eve schedule

The tick must be callable from three places: the eve schedule, a `just tick` recipe (manual, and for
tests against a real DB), and later the calendar. Per the architecture principles, the eve file stays
a thin capability wrapper. The logic lives in a package with its own `bun test`.

### 3.2 Why Telegram long-polling, not eve's Telegram channel

eve's `telegramChannel` receives **webhooks** at `POST /eve/v1/telegram`, so it needs a public HTTPS URL.
This machine has a tailnet, not a public endpoint, and opening one is out of scope. Long-polling
(`getUpdates`) needs no inbound connection. It is the pattern `~/bin/outbox` already ships with
21 tests. We reuse its approach (and copy its small helpers), not its CLI or its file-based queue.

A bot cannot use webhooks and `getUpdates` together, and two pollers on one bot steal each other's
updates. So mytodo gets **its own bot**, separate from the bot `~/bin/outbox` uses (see §9, Q1).

## 4. Data

Following the principles (generic buckets, typed columns only under query pressure):

**`content.runs`** gains two typed columns. Both are queried on every tick.

| Column | Type | Meaning |
|---|---|---|
| `lease_until` | `timestamptz null` | While `status = 'running'`, the worker must renew this before it passes. Null otherwise. |
| `attention` | `jsonb null` | The last transition already queued for notification: `{ stage, status, docId }`. Lets the tick detect "new since last time" without a history table. |

**`outbox`** is new and generic. It lives in the core domain (`packages/db/domains/core`, public schema, next to `organizations`). It holds any outbound message, so later the calendar and the
publisher (#157) reuse it.

| Column | Type | Meaning |
|---|---|---|
| `id` | `uuid pk` | |
| `org_id` | `uuid` | RLS seam, like every table |
| `key` | `text unique` | Idempotency: `run:<id>:<stage>:<status>:<docId>`. Insert is `ON CONFLICT DO NOTHING`. |
| `channel` | `text` | `telegram` for now |
| `payload` | `jsonb` | Text, buttons, and the run reference |
| `state` | `text` | `pending → sent`, or `failed` after 5 attempts |
| `attempts` | `int` | |
| `lease_until` | `timestamptz null` | Claimed by a delivering tick |
| `sent_ref` | `text null` | Telegram `message_id`, used to edit the message after a decision |
| `created_at`, `updated_at` | `timestamptz` | |

**`kv`** is new and generic, also in the core domain: `(key text pk, value jsonb, updated_at)`. It holds
`supervisor.mode` (`active | paused`) and `telegram.offset` (the `getUpdates` cursor).

Migrations use drizzle with an RLS migration, the same as `0010_enable-rls-runs.sql`.

## 5. Behaviour

### 5.1 Leases (fixes "the lock never expires")

- `tryLock` also sets `lease_until = now() + 3 min`. It succeeds when `status <> 'running'` **or**
  `lease_until < now()` (taking over a dead lease).
- While `locked()` holds a run, a timer renews the lease every 60 s. Stage calls can take ~10 min
  (`references`), so the lease covers the process being alive, not a single stage.
- On exit (success, gate or failure) the lease is cleared.
- **Recovery** (tick step 2): a run with `running` and `lease_until < now()` becomes `pending` with
  `error = 'recovered: worker lease expired'`. Re-running the current stage is safe: documents are
  versioned, so the stage writes a new version and the half-written attempt never became current.
- Runs that are `running` with **no** lease (written before this change) count as expired on the first
  tick. That is acceptable: today nothing at all clears them.

### 5.2 Auto-continue (fixes "approval doesn't advance")

A run is **runnable** when either:

- `status = 'pending'`, or
- `status = 'awaiting_approval'` **and** its current stage is now settled (the same `settled()` the
  engine uses, exposed via `stageView`). That is true after an approve, a pick or an edit, from any
  surface.

`failed` runs are **not** retried automatically. They notify, and the owner decides (`regenerate` or
`advance`).

Step 3 starts **at most one** run per tick, and only when no other run holds a live lease. That is
the minimal pacing rule for one shared Mac. The real governor (modes, per-resource limits) is part 4.
It spawns the existing detached CLI (`spawnCli(["advance", id])`), so the tick itself returns in
well under a second.

### 5.3 Notify (fixes "nobody is told")

A run needs attention when its `(stage, status, current docId)` differs from `attention`, and its
status is `awaiting_approval`, `failed` or `done`. The tick inserts one outbox row (the idempotent key
makes double inserts harmless) and updates `attention`.

The message is plain and short:

- **at a gate:** the run title; the stage; a 3–5 line summary from the document kind (for example
  critique scores and verdict, or the angle candidates); the dashboard link
  (`https://<tailnet-host>/content/runs/<id>`).
- **buttons:**
  - an approval stage gets **Approve**;
  - a fan-out pick gets **Pick 1 … Pick n**;
  - every message gets **Open** (a URL button).
  - "Revise with a note" stays in the dashboard for now.
- **failed:** the error's first line plus Open.
- **done:** one line.

Delivery claims due rows with a lease, sends with `sendMessage`, and records `sent_ref`. It retries with
backoff up to 5 attempts, then marks the row `failed`. This is at-least-once delivery; a duplicate
message is harmless.

### 5.4 Listen

Step 5 calls `getUpdates(offset, timeout 0)` once, then saves the new offset in `kv`. A
`callback_query` with data `a:<runId>:<stage>` or `p:<runId>:<stage>:<i>`:

1. is accepted only from the configured approval chat **and** the owner's Telegram user id; anything
   else is answered "not allowed" and logged;
2. calls the engine's `approve()` or `pick()`. They already refuse while a run is busy, and that
   refusal is shown in the answer;
3. edits the original message to show "approved ✓ (via Telegram)", so it can't be tapped twice
   meaningfully.

The run then continues on the **next** tick through §5.2. It doesn't happen inline, so there is one
path to "advance", and it is paced.

### 5.5 Pause

`just supervisor pause|resume|status` writes `supervisor.mode`. While paused, steps 2 and 3 are
skipped but notifications still flow. Approvals are recorded and wait.

## 6. Running it

- **Production-like:** `eve build && eve start` fires the schedule every minute (Nitro task runner).
- **Dev:** `eve dev` never fires schedules. A user launchd agent, `com.mytodo.supervisor-tick`
  (`StartInterval 60`), runs `curl -s -X POST http://127.0.0.1:2000/eve/v1/dev/schedules/tick`. When the
  agent is down, curl fails quietly, and nothing else happens.
- **Manual:** `just tick` runs one tick directly through the package (no eve needed).
- **Off switch:** `launchctl bootout` the plist, or `just supervisor pause`.

Config (in `apps/agent/.env`, never committed): `MYTODO_TELEGRAM_BOT_TOKEN`,
`MYTODO_TELEGRAM_CHAT_ID`, `MYTODO_TELEGRAM_OWNER_ID`, `MYTODO_DASHBOARD_URL`. Without the token, notify
and listen are skipped with a single log line, and leases plus auto-continue still work.

**Prerequisite (known issue, HANDOFF):** the revoked `CLAUDE_CODE_OAUTH_TOKEN` in `apps/agent/.env`
makes LLM stages fail when they are spawned from the agent. It must be renewed (`claude setup-token`)
or removed before auto-continue can succeed from eve.

## 7. Files

| File | Change |
|---|---|
| `packages/supervisor/` (new) | `tick.ts`, `leases.ts`, `outbox.ts`, `telegram.ts` (send, poll, callbacks), `summaries.ts` (per-kind message text), `kv.ts`, tests |
| `packages/db/domains/content/schema.ts` | `runs.lease_until`, `runs.attention` |
| `packages/db/domains/core/schema.ts` | `outbox`, `kv` |
| `packages/db/migrations/` | new migration + RLS migration |
| `packages/preproduction/store/db.ts`, `store/memory.ts`, `types.ts` | lease-aware `tryLock`, `renewLease`, `releaseLease`, `recoverExpired`, `listRunnable` |
| `packages/preproduction/engine.ts` | heartbeat timer inside `locked()` |
| `apps/agent/agent/schedules/tick.ts` (new) | handler-form `defineSchedule({ cron: "* * * * *" })` → `waitUntil(tick())` |
| `infra/launchd/com.mytodo.supervisor-tick.plist` (new) | the dev trigger; installed by `just supervisor install`, **never automatically** |
| `justfile` | `tick`, `supervisor pause/resume/status/install/uninstall` |
| `HANDOFF.md` | a short section |

## 8. Testing

All with `bun test`, on the memory store plus an injected clock and a fake Telegram client:

- **Lease:** a second `tryLock` fails while the lease is live and succeeds after expiry; the heartbeat
  renews; recovery turns an expired `running` run into `pending`.
- **Runnable:** pending yes; awaiting with an unsettled gate no; awaiting after `approve()` yes;
  `failed` no; at most one started per tick; none while another lease is live.
- **Notify:**
  - one outbox row per transition;
  - a re-tick inserts nothing;
  - a regenerated document (new docId) notifies again;
  - delivery retries, then fails after 5 attempts.
- **Listen:** an owner callback approves and picks; a stranger is refused; a busy run gets a
  refusal answer; the offset advances; the message is edited.
- **Pause:** no recovery and no starts, but notifications still go out.
- **Overlap:** two concurrent ticks; the advisory lock lets only one through (DB test, `skipIf` without
  `DATABASE_URL`, like the existing agent tests).
- **Live check (manual, owner present):** the GEO Part 1 run, approved from Telegram, reaches the next
  gate or `done`.

## 9. Open questions for the owner

1. **Bot:** create a new bot for mytodo through @BotFather (recommended, see §3.2), or share the
   `~/bin/outbox` bot and retire its `serve` loop?
2. **Dashboard link:** which host should the Open button use, the tailnet name (phone-reachable,
   per #181) or `localhost`?
3. **Agent picks:** the GEO run had candidate picks made by the agent "standing in for the owner".
   Should the supervisor ever auto-pick (`pick: "first"` already exists per stage), or is every pick
   human in v1? This spec assumes **human only**.

## 10. Later parts (not this spec)

- **Part 3, calendar:** `content.calendar_slots`, an idea backlog and pillars; the tick gains a "start
  due slots" step before step 2. This is #156's original scope.
- **Part 4, governor:** PAUSE · ACTIVE · AWAY · NIGHT modes and per-resource leases (Chrome, Ollama,
  Blender), replacing §5.2's "one run at a time" rule.
- **Later:** "revise with a note" from Telegram (a reply-to-message flow), publishing through `outbox`
  (#157), and moving to eve's Telegram channel if the agent ever gets a public endpoint.
