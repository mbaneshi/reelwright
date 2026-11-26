# Recording sessions: state of concerns (2026-10-07)

**Status:** audit. Nothing here is decided; §8 lists what the owner has to decide.
**Scope:** the owner's questions after #190 core shipped (PR #381):

1. How do we go back and forth between sessions?
2. How do we make sure prerequisites (research, script…) run before recording?
3. What happens when we later want a month calendar of content?
4. The state of each layer (UI → DB → agent → pipeline → security) with respect to sessions.

**Method:** three read-only audits (web UI, DB/agent/pipeline, security), with file:line evidence,
plus live checks. Findings that matter right now are in §7.

---

## 0. One-paragraph answer

A **session** today is a folder (`<data dir>/sessions/<date>-<slug>/`) plus one string,
`payload.session`, on OBS takes. **Only the terminal knows about sessions.** You can switch
between them from the CLI (`just session obs <id>`), but the dashboard, the DB, eve and
pre-production know nothing about them. The pieces you need for "prerequisites" and a "calendar"
already exist in separate parts that aren't joined:

- the research stage lives inside pre-production runs (#154);
- the calendar and scheduled triggers are designed in the supervisor spec (#156, d-015), but nothing is built;
- `tasks.tasks` already has `dueAt`.

The missing piece is **one join: session ↔ issue ↔ pre-production run ↔ takes ↔ calendar date**.
It can live in the generic tables we already have, without new table-per-type schemas.

---

## 1. Going back and forth between sessions

### What works today (CLI)

| Need | Command | What it does |
|---|---|---|
| See all sessions | `just session list` | Each folder with the issue(s) its README links |
| Switch to a session | `just session obs <id>` | Points OBS's main recording **and** camera ISO at `<id>/1-raw/`. Refuses while recording. |
| Start a new one | `just session new <issue#> <slug>` | Validates the issue on GitHub, creates the layout + README, points OBS |
| Finish one | `just session close <id>` | `assets.json` (every file, size, sha256) |

**"Switching" means switching where OBS writes.** That's the only state a session has today.
Everything else (scripts, research) is files in the folder, and you open them by path.

### What's missing

- **There's no "current session" anywhere except OBS's record path.** Takes recorded in a session
  are tagged with it (by the watcher), but:
  - **eve's `latest`** (`finish_edit`, `render_device_mockup`) means the newest recording **in the
    whole org**, not in the current session (`apps/agent/adapters/media-assets.ts:34-40`). So
    "edit the latest take" can pick the wrong episode's take once two sessions run in parallel.
  - **The dashboard** lists every `obs_recording` with no filter, and never reads
    `payload.session` (`apps/web/src/lib/data/content.ts:6-10`, `page.tsx:269-281`).
  - **The other producers** (carousel, generate, photocraft, filmcraft, blender, motion) write to
    `<data dir>/renders/<tool>/…` and never set `payload.session`. A session's derived media
    can't be found from the session.
- **No UI** to list, open or switch sessions, and no Stop-recording button (the client function
  exists, `packages/obs/client.ts:89`, unused by the web).

### Proposal

1. **Session as a row, not a table:** a `content_assets` row with `asset_type='session'` and
   payload `{id, issues[], folder, status: planned|prep|recording|post|published, plannedFor?}`,
   written by `session new`. That keeps d-007 (content_assets is the production record) and the
   architecture rule against table-per-type (`2026-09-14-architecture-principles.md:60-67, 97-102`).
   Takes and producer outputs point at it through `payload.session` (and `payload.parents` per d-008).
2. **A "current session"**, stored as one row or setting that `session obs` updates. eve's `latest`
   resolves *within* it, and `session:<id>` is accepted wherever `latest` is (#380).
3. **Dashboard:** `/content/sessions` (list + detail: issue, prep status, takes, outputs) and a
   session filter on Content. This fits the existing `[domain]/[[...rest]]` routing as a `content`
   sub-route, so no new route folders are needed.

---

## 2. Prerequisites before recording (research, claims, script)

### What exists

- **Pre-production engine (#154).** `instagram_set` is the **only recipe**:
  - Stages: idea → angles (pick 1 of 4) → **research** (claude + WebSearch) → brief → script
    (pick 1 of 3) → references → storyboard → critique → shot_list → step_map.
  - Each stage has a gate: auto, notify or approve.
  - It's driven from the dashboard (`/content/runs/new`), the CLI (`just preprod`) or eve (`start_preproduction`).
- **The session layout reserves** `0-prep/research/claims.md` and `0-prep/script/`.
  **#255 filled them by hand (with Claude in a chat), not through the engine.**

### Gaps

- **The two prep paths aren't connected.** Pre-production writes only to the DB (`content.runs`
  plus docs in `content_assets`; `export` prints Markdown to stdout). It never writes into
  a session folder, and it knows nothing about issues or sessions.
- **There's no recipe for the routine we actually use** (long-form screen recording in Persian →
  repurposed). `instagram_set` is hard-wired in the UI (`preproduction-actions.ts:52-59`), and
  `listRecipes` and stage skip/insert (`recipes/index.ts:24-49`) aren't exposed.
- **Research can't run on its own.** It's always one stage of a full run.
- **Nothing enforces "ready to record."** `session new` and the OBS buttons don't check that
  research, claims and script are approved.
- **Runs don't advance by themselves after approve.** `approve()`/`pick()` don't continue the run.
  `tryLock` never expires, so a crashed worker leaves a run `running` forever. Nothing notifies at
  gates. These are the supervisor gaps recorded on #156.

### Proposal

1. **A `screen_episode` recipe** that matches the #255 routine:
   claims research → script (FA) → packaging (titles/thumbnails) → on-screen storyboard.
   Each stage has an approve gate.
2. **Link the run to the session:** `payload.session` on its stage docs, plus the run id in the
   session row. At each approved stage, also **write the Markdown into the session folder**
   (`0-prep/research/claims.md`, `0-prep/script/script.md`), so the folder stays the
   human-readable copy.
3. **A readiness check.** Before recording, `session obs`/`new` (and later the web button) print
   or require: claims ✓, script ✓, storyboard ✓. Start with a warning, and make it blocking once
   the routine has settled.

---

## 3. A month calendar of content

### What exists

- **Designed:** #156 and the supervisor spec (`docs/superpowers/specs/2026-10-02-supervisor-tick-design.md`, d-015 locked):
  - One eve schedule ticks every minute over Postgres leases.
  - Part 3 is the calendar: slots, an idea backlog, pillars.
  - At a slot's lead time, the tick starts a pre-production run and advances it to the first approval gate.
  - Telegram notifications at gates.
- **Built:** nothing. `packages/supervisor` and `apps/agent/agent/schedules/` don't exist.
- **In the DB:** `tasks.tasks.dueAt` exists, but the UI never reads it. No other table has a planned date.

### Concern: the spec plans a new table

The supervisor spec plans `content.calendar_slots`. The architecture principles and the target
architecture (D8/D9) say: generic buckets, promote to a typed table only under query pressure.

A slot is very close to a **planned session**. If the session row from §1 carries `plannedFor`,
`format`, `pillar` and `status: planned`, then:

**"calendar of the month" = sessions where `plannedFor` falls in that month.**

The tick then does this: for a planned session whose `plannedFor − leadTime ≤ now` and that has no
run yet, create the issue if it's missing, start its `screen_episode` run, and notify.

That gives one entity across the whole lifecycle, planned → prep → recording → post → published,
instead of slot and session as two things to keep in sync.

### Order

The calendar depends on the supervisor tick (part 1), which depends on the engine gaps above.
Don't build the calendar view before the tick exists. A static month view of planned sessions is
cheap and useful on its own, though, even with no automation behind it.

---

## 4. Layer-by-layer state

| Layer | Exists | Missing for sessions |
|---|---|---|
| **Disk** | Session folders + READMEs linking issues (all backfilled 2026-10-07 except 2 empty folders); `assets.json` on close | Producer outputs land in `renders/`, not the session |
| **CLI** | `just session new/obs/adopt/close/list`, `just obs-watcher` | Readiness check; writing a session row |
| **DB** | `content_assets` (generic bucket), `content.runs`, `content.obs_templates`, `tasks` (with `dueAt`), 20 migrations (0019 = P2 authz) | Session entity; run↔session link; planned dates for content |
| **eve** (23 tools) | OBS start/stop/switch; pre-production tools; media tools that take `latest` | `session:<id>`; session-scoped `latest`; any session awareness in `instructions.md` |
| **Pre-production** | Full engine, `instagram_set` recipe, UI to run it | Our routine's recipe; session link; auto-continue; writing to the folder |
| **Web** | Content list/detail, runs UI, OBS templates, "Run OBS" | Sessions view, session filter, calendar, Stop recording, session-aware OBS |
| **Supervisor / calendar** | Spec + d-015 | Everything |
| **Watcher** | Tags `payload.session` | Not running; not under launchd (#380) |

---

## 5. Security (P1 enforced, P2 G3 shadow) and what sessions must respect

**Today: safe.**
- Every app query goes `ctx → withDb → app_rls → RLS` (`packages/db/BOUNDARY.md`).
- Each process has its own principal: web = signed-in human; eve = `agent:eve`;
  pre-production = `worker:preproduction`; watchers = `watcher:dl` / `watcher:obs`; admin =
  `~/.secrets.admin` only.
- `just session` has **no DB access at all.** It doesn't source `~/.secrets`, and it sends only
  issue numbers to `gh`.

**Rules for anything new that writes sessions** (enforced by `boundary-guards.test.ts` + RLS + 0018):

| New writer | Must use |
|---|---|
| Web "Start session" button | The web context (human, `actor=user`). If it spawns the CLI, it needs a new human grant action (`mintGrant` has only `preproduction`, `credentials.ts:26-28`) |
| eve `session:<id>` tools | `eveContext`. Anything that drives OBS needs `approval: once()`, like `obs_start_recording` |
| `session new/close` writing a session row | Its **own principal**: `just auth-user service …`, an entry in `keys.ts`, `just keys`. Don't borrow the watcher's identity, because that misattributes rows |
| Any new table (avoid) | Backup + migrate, RLS policies, NOT NULL `actor` with no default, and the R3 trigger. G4's "7 attributed tables" count changes |

**G4 (enforce, ≥ 2026-10-10) is at risk for the OBS watcher.** G4 needs an `OK` shadow line from
each principal, from real traffic. The OBS watcher signs only when a take stops. It isn't running,
it isn't under launchd, and its output goes only to the terminal (only `eve.log`/`web.log` exist).
Today's logs show only `OK actor=user`. **Before G4:** run `just obs-watcher`, record one real
take, and keep the output as evidence. Do the same for the dl watcher and eve.

---

## 6. Secrets hygiene: action needed

| Item | State | Action |
|---|---|---|
| `apps/agent/.env.bak-20261005` | **mode 644 (world-readable)**; holds `DATABASE_URL` (the BYPASSRLS `postgres` login), `CLAUDE_CODE_OAUTH_TOKEN`, `OBS_WS_PASSWORD`. Gitignored | Owner: delete, or `chmod 600`. Rotate if the values are still valid |
| `apps/web/.env.local.bak-20261005` | **mode 644**; holds `DATABASE_URL`, `CLAUDE_CODE_OAUTH_TOKEN` | Same |
| `apps/agent/.env`, `apps/web/.env.local` | mode 644; hold only `OBS_WS_PASSWORD` / Supabase public keys | `chmod 600` |
| `~/.secrets`, `~/.secrets.admin` | 600; split enforced by tests | OK |
| `just obs-watcher` / `just preprod` | Source `apps/agent/.env` **after** `~/.secrets`, so `.env` overrides | Keep `.env` to OBS only (the comment in `eve-service.sh:9` still mentions `DATABASE_URL`) |

---

## 7. Bugs and risks found today (fix soon)

1. **The dashboard's OBS buttons fail under launchd.** The always-on web service sources only
   `~/.secrets` (`infra/launchd/svc-env.sh`), which has no `OBS_WS_PASSWORD` (verified). Template
   "Launch" and the live scene/source lists throw "OBS_WS_PASSWORD is not set".
   **Fix:** move `OBS_WS_PASSWORD` into `~/.secrets` (one home for it).
2. **Takes since 2026-09-19 aren't in the DB.** The watcher isn't running, so every #255 / EP01 / EP02
   take is missing from `content_assets`, and eve's `latest` points at a September recording.
   **Fix:** run `just obs-watcher` now; put it under launchd (#380); backfill old takes once
   (session folders → rows tagged with their session).
3. **OBS keeps the new camera-ISO path only if it quits cleanly.** It was repointed on 2026-10-07. A
   force-quit loses it, so check with `just session obs <id>` before the next take.
4. **`just obs-watcher` has no worktree fallback for `.env`.** `just session` has one; `obs-watcher`
   doesn't. It's minor, since it's normally run from the main checkout.
5. **Two empty, issue-less session folders** (`instagram-claim-on-youtube-income`, `next-wordpress`):
   delete them or claim them with an issue.

---

## 8. Proposed sequence and owner decisions

**Sequence** (each step is one issue → PR; it can stop after any step and still be useful):

| # | Step | Unblocks |
|---|---|---|
| 1 | Secrets cleanup (§6) + `OBS_WS_PASSWORD` → `~/.secrets` (§7.1) | Safe baseline; working dashboard OBS |
| 2 | Watcher under launchd + backfill old takes (#380 part) | Takes in DB; G4 evidence for `watcher:obs` |
| 3 | Session row in `content_assets` + "current session" + session-scoped `latest` / `session:<id>` | Back-and-forth that eve and the UI understand |
| 4 | `/content/sessions` view + filter + Stop recording | Switching from the dashboard |
| 5 | `screen_episode` recipe, run↔session link, write-through to `0-prep/`, readiness check | Prerequisites |
| 6 | Supervisor part 1 (tick, leases, auto-continue, notify): resume #156 at spec §9 | Automation |
| 7 | Calendar = planned sessions + month view, then lead-time triggers | Month calendar |

**Decisions only the owner can make:**

1. **A session as a `content_assets` row (recommended) vs. a new `sessions`/`calendar_slots` table.**
   The table goes against D8/D9 and needs new RLS/G4 work.
2. **A calendar slot = a planned session (recommended)**, vs. two separate entities.
3. **Readiness check:** a warning first, then blocking (recommended), vs. blocking from day one.
4. **Delete or rotate** the two `.bak` env files (§6).
5. **Supervisor spec §9:** a new Telegram bot or share `~/bin/outbox`; the dashboard host for links; human-only picks.
6. **Approval for `finish_edit` / `polish_image`:** none (local renders, no spend), or `once()`.
7. **G4 timing:** it needs ≥ 3 days of real traffic from all four principal kinds, and the OBS watcher
   has none yet. Step 2 should land before G4.
