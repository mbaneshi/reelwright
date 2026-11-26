# mytodo — task runner (modern make). Run `just` for the recipe list.

set shell := ["zsh", "-cu"]

default:
    @just --list

# ---- infra (self-hosted Supabase stack) ----

up:
    docker compose -f infra/docker-compose.yml up -d

down:
    docker compose -f infra/docker-compose.yml down

restart: down up

logs *args:
    docker compose -f infra/docker-compose.yml logs -f {{args}}

ps:
    docker compose -f infra/docker-compose.yml ps

# Full DB backup → <data dir>/backups/db/<ts>/ (verified; keeps 14). Take one before any migration.
backup:
    scripts/db-backup

# Restore the latest backup into a throwaway container and run the DB-backed suites against it.
restore-drill *args:
    scripts/db-restore-drill {{args}}

# Nothing mytodo runs may answer off-host: probes 47913/2000/5432/6543/8000/8088 on LAN + tailnet IPs
# and checks tailscale serve (#325). Exit 1 = exposed.
check-exposure:
    scripts/check-exposure

# Scan the candidate public ship set for personal identifiers (#405). `just public-check --strict` also fails on owner paths.
public-check *args:
    scripts/public-check {{args}}

# Apply pending migrations (the only way schema changes reach a DB). `just db-migrate --dry-run` lists them.
# Run `just backup` first.
# Runs as ADMIN_DATABASE_URL from ~/.secrets.admin — the privileged escape hatch (#341). That file is
# separate from ~/.secrets on purpose: the launchd services source ~/.secrets, and the admin credential
# must never reach a service process.
db-migrate *args:
    set -a; source ~/.secrets.admin; set +a; cd packages/db && bun migrate.ts {{args}}

# Provision through the admin escape hatch (#341): `just auth-user service eve --org <uuid>` creates a
# non-human principal + membership and prints its id. Humans come with sign-in in P1.4. Uses ~/.secrets.admin.
auth-user *args:
    set -a; source ~/.secrets.admin; set +a; bun packages/db/auth-user.ts {{args}}

# Signing-key registry for P2 credentials (#369): `just auth-key register|retire|revoke|list` — public
# keys only, through the admin escape hatch. Uses ~/.secrets.admin.
auth-key *args:
    set -a; source ~/.secrets.admin; set +a; bun packages/db/auth-key.ts {{args}}

# Signing keys for every principal on this machine (#369): creates missing key files in
# ~/.config/mytodo/keys (mode 600) and registers their public halves. Idempotent. Uses ~/.secrets.admin.
keys:
    set -a; source ~/.secrets.admin; set +a; bun packages/db/keys.ts

# ---- tests ----

# scripts/test (#292): sequential, fixed order, never loads .env, per-package watchdog + summary.
# DB-gated suites run only against TEST_DATABASE_URL (a migrated throwaway DB, never live).

# Run every package's tests deterministically (`just test packages/db` for one package).
test *args:
    scripts/test {{args}}

# ---- app dev servers ----
#
# Every `just` recipe runs in a fresh zsh (see `set shell` above), and a fresh
# zsh always sources ~/.zshenv — which on this machine unconditionally
# prepends ~/.local/bin (an unrelated tool's own bundled Node) ahead of
# anything already on PATH, mise included. `eval "$(mise env -s bash)"` alone
# doesn't win against that (mise's own prepend logic inserts relative to an
# existing mise-managed position in PATH, not necessarily the very front), so
# resolve the pinned Node's directory directly via `mise which` and put it at
# the front ourselves — that's unambiguous regardless of what already sourced.
# Discovered live: `eve dev` still failed its Node >=24 check even with
# .mise.toml + the .envrc mise line both in place, purely because of this.

dev-web:
    export PATH="$(dirname $(mise which node)):$PATH"; pnpm --filter web dev

dev-agent:
    export PATH="$(dirname $(mise which node)):$PATH"; pnpm --filter agent dev

dev:
    export PATH="$(dirname $(mise which node)):$PATH"; pnpm --parallel --filter web --filter agent dev

# Always-on services (#296): eve (`eve start`, :2000) and the dashboard (`next dev`, :47913) under
# launchd, restarted on crash and started at login. They use the same ports as `just dev`, so stop
# `just dev` first; to develop interactively again, run `just svc-stop` then `just dev`.
# Runbook: HANDOFF.md "Always-on M4".
svc-start:
    #!/bin/zsh
    set -u
    uid=$(id -u)
    for s in eve web; do
      label=$(scripts/lib/svc-label.sh).$s
      if launchctl print gui/$uid/$label >/dev/null 2>&1; then echo "$label already loaded"; continue; fi
      port=$([ $s = eve ] && echo 2000 || echo 47913)
      if lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1; then
        echo "✗ port $port is in use (is \`just dev\` running?). Stop it first." >&2; exit 1
      fi
      scripts/lib/svc-install-plist.sh $label $s
      launchctl bootstrap gui/$uid ~/Library/LaunchAgents/$label.plist && echo "✓ $label started"
    done
    echo "logs: just svc-logs   status: just svc-status"

svc-stop:
    #!/bin/zsh
    uid=$(id -u)
    for s in eve web; do
      label=$(scripts/lib/svc-label.sh).$s
      launchctl bootout gui/$uid/$label 2>/dev/null && echo "✓ $label stopped" || echo "$label not loaded"
      rm -f ~/Library/LaunchAgents/$label.plist
    done

svc-status:
    #!/bin/zsh
    uid=$(id -u)
    for s in eve web; do
      label=$(scripts/lib/svc-label.sh).$s
      if launchctl print gui/$uid/$label >/dev/null 2>&1; then
        launchctl print gui/$uid/$label | awk -v l=$label '/^\tstate =|^\tpid =|last exit code/ {gsub(/^\t/,""); printf "%s  %s\n", l, $0}'
      else
        echo "$label  not loaded"
      fi
    done
    printf "eve  /eve/v1/health → %s\n" "$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://127.0.0.1:2000/eve/v1/health)"
    printf "web  /            → %s\n" "$(curl -s -m 30 -o /dev/null -w '%{http_code}' http://localhost:47913/)"

svc-logs *args:
    #!/bin/zsh
    source scripts/lib/data-root.sh
    tail -n 50 {{args}} "$REELWRIGHT_DATA_DIR/logs/eve.log" "$REELWRIGHT_DATA_DIR/logs/web.log"

# Recording sessions (#190): one session = one issue = one folder under <data dir>/sessions/.
# `just session new <issue#> <slug>` (folders + README linking the issue, OBS main take + camera ISO → 1-raw/),
# `just session obs <id>` (resume: repoint OBS), `just session adopt <id> <issue#>` (README for an old folder),
# `just session close [id]` (assets.json), `just session list`. OBS_WS_PASSWORD comes from apps/agent/.env
# (the main checkout's, when run from a worktree).
[positional-arguments]
session *args:
    @env=apps/agent/.env; [ -f $env ] || env="$(git rev-parse --path-format=absolute --git-common-dir)/../apps/agent/.env"; \
     set -a && { [ ! -f $env ] || . $env; } && set +a && bun run packages/session/cli.ts "$@"

# Logs every finished OBS take as a content_assets row; takes inside a session folder get payload.session (#190).
# Needs OBS open. Runs as watcher@system (#366): APP_RLS_DATABASE_URL, MYTODO_ORG_ID and
# MYTODO_WATCHER_PRINCIPAL_ID come from ~/.secrets; OBS_WS_PASSWORD from apps/agent/.env.
obs-watcher:
    set -a && . ~/.secrets && { [ ! -f apps/agent/.env ] || . apps/agent/.env; } && set +a && cd apps/agent && bun run watchers/obs-recording-watcher.ts

# Records every completed DL Sidecar download as a content_assets row (issue #71).
# Needs the DL Sidecar daemon (`dl doctor`) and the Postgres from `just up`. Runs as watcher@system
# (#366): APP_RLS_DATABASE_URL, MYTODO_ORG_ID and MYTODO_WATCHER_PRINCIPAL_ID come from ~/.secrets.
dl-watcher:
    set -a && . ~/.secrets && set +a && cd apps/agent && bun run watchers/dl-watcher.ts

# One-time setup for packages/blender (issue #111): Persian shaping libs for Blender's own
# Python, plus static Vazirmatn weights. Idempotent.
blender-setup:
    scripts/blender-setup

# ---- one-command lifecycle ----
#
# Two entry points to the same teardown, for two different callers:
#   - a human at a terminal runs `start` and hits Ctrl-C — the trap below
#     catches that and calls the shared cleanup.
#   - an agent backgrounds `start` (`just start &`), watches it, then calls
#     `end` directly later — no signal or process-group needed at all, since
#     `end` doesn't signal `start`'s process tree, it just tears down
#     whatever's running (infra + known dev ports) directly. Same end state
#     either way, one source of truth for what "down" means.

# Leading underscore = not listed in `just --list`, still directly callable.
_cleanup:
    #!/usr/bin/env zsh
    echo ""
    echo "==> shutting down..."
    # `|| true`: two long-lived orphan containers on this machine
    # (supabase-vector/supabase-analytics, left over from an older version of
    # this compose file) stay attached to the mytodo_default network, so
    # `docker compose down` can stop/remove everything it manages but still
    # exits non-zero because it can't remove the network out from under them.
    # Not something `end`/`start` should hard-fail over.
    just down || true
    # pnpm --parallel doesn't always propagate SIGINT cleanly to Next.js's
    # child bundler process — belt-and-suspenders port cleanup so a dev
    # server can't survive as an orphan after this exits. Also what makes
    # `end` work standalone: it doesn't need a live process to signal, it
    # just kills whatever's actually listening on these ports right now.
    for port in 47913 2000; do
        pid=$(lsof -ti:$port 2>/dev/null)
        [[ -n "$pid" ]] && kill -9 $pid 2>/dev/null
    done
    # `[[ -n "$pid" ]] && kill ...` evaluates to a false/non-zero exit status
    # whenever a port has nothing listening — since that's the last statement
    # in the loop, it'd otherwise become this whole script's exit code even
    # on a fully successful, nothing-to-clean-up run. End explicitly true.
    true

# Bring up infra + both dev servers together; Ctrl-C (or any exit) tears
# EVERYTHING down together, infra included — no separate `just down` to
# remember. Foreground on purpose: "quit" and "everything's stopped" are the
# same action, trading away a free terminal for never leaving the Docker
# stack running unnoticed in the background.
start:
    #!/usr/bin/env zsh
    set -uo pipefail
    trap 'just _cleanup' EXIT INT TERM
    just up
    just dev

# Explicit teardown for a backgrounded `start` (the agent-friendly path) —
# reaches the same "everything's down" state as Ctrl-C, callable any time,
# harmless no-op if nothing's currently up.
end:
    @just _cleanup

# ---- solo-builder workflow wrappers ----

new-issue *args:
    scripts/new-issue {{args}}

promote *args:
    scripts/promote {{args}}

# Pre-production runs (#154): `just preprod start "<idea>"`, `just preprod advance <runId>`,
# `just preprod regenerate <runId> <stage> "<note>"`, `just preprod status <runId>`,
# `just preprod pick <runId> <stage> <index>`, `just preprod approve <runId> <stage>`, `just preprod show <runId> <stage>`, `just preprod export <runId>`.
# Runs as worker@system (#366): APP_RLS_DATABASE_URL, MYTODO_ORG_ID, MYTODO_WORKER_PRINCIPAL_ID from ~/.secrets.
[positional-arguments]
preprod *args:
    set -a && . ~/.secrets && { [ ! -f apps/agent/.env ] || . apps/agent/.env; } && set +a && bun run packages/preproduction/cli.ts "$@"

# Carousel from a spec (#199): `just carousel packages/carousel/examples/2026-10-04-wrong-question.json [--force]`.
# EN + FA slide PNGs, a LinkedIn document PDF, a contact sheet and captions.md (caption + alt text).
[positional-arguments]
carousel *args:
    bun run packages/carousel/cli.ts "$@"

# LLM eval of the storyboard + critic on a frozen case (#175): `just eval geo-part-1`.
# Uses the claude CLI's own login; the .env OAuth token is not needed (and is revoked).
[positional-arguments]
eval *args:
    unset CLAUDE_CODE_OAUTH_TOKEN; bun run packages/preproduction/evals/run.ts "$@"
