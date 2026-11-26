#!/bin/zsh
# The supervised eve agent (#296): `eve build` then `eve start` on 127.0.0.1:2000.
# Run by launchd (<label-prefix>.eve.plist), KeepAlive. Unlike `eve dev`, `eve start` runs
# Nitro's schedule runner, so eve schedules fire (the d-015 supervisor, reconcile jobs) and the
# workflow world persists runs under apps/agent/.eve/.workflow-data across restarts.
set -u
source "${0:A:h}/svc-env.sh"
cd "$MYTODO_REPO/apps/agent" || { echo "$(stamp) no repo at $MYTODO_REPO"; exit 1; }
# apps/agent/.env (DATABASE_URL, OBS_WS_PASSWORD) — `eve dev` loads it; for `eve start` we do.
set -a; [ -f .env ] && source .env; set +a
# Loopback-only trust (see agent/channels/eve.ts): `eve start` ignores localDev(), so without this
# the dashboard's /eve/v1 rewrite gets 401. Only safe because we bind 127.0.0.1 below.
export MYTODO_EVE_LOCAL_TRUST=1
echo "$(stamp) eve: building"
pnpm exec eve build || { echo "$(stamp) eve: build failed; launchd will retry"; sleep 30; exit 1; }
echo "$(stamp) eve: starting on 127.0.0.1:${MYTODO_EVE_PORT:-2000}"
exec pnpm exec eve start --host 127.0.0.1 --port "${MYTODO_EVE_PORT:-2000}"
