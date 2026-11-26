#!/bin/zsh
# The supervised dashboard (#296): `next dev` on 127.0.0.1:47913 — loopback only (#301, P0.3).
# It must not be reachable from the LAN or the tailnet. P1 auth has landed, but loopback-only stays
# (owner decision 2026-10-07, #378) until the owner explicitly lifts it: do NOT drop `-H 127.0.0.1`
# and do NOT add a `tailscale serve` mapping for :47913 (apps/web/src/loopback.test.ts enforces the bind). Deliberately the dev server, not `next build && next start`:
#  - `next build` currently fails its type-check (#148), and the house rule is `bun test`, not tsc;
#  - the dashboard pages read live data; a production build would need a force-dynamic audit
#    first, or it may prerender stale pages;
#  - the owner edits code daily, and hot reload means no rebuild/restart step.
# launchd's KeepAlive gives the reliability: crash → restart, boot → start.
set -u
source "${0:A:h}/svc-env.sh"
# The dashboard acts only as the signed-in human (#366): drop the service identities ~/.secrets carries
# for eve, the worker and the watchers, so no web code path can even read them.
unset MYTODO_ORG_ID MYTODO_EVE_PRINCIPAL_ID MYTODO_WORKER_PRINCIPAL_ID MYTODO_WATCHER_PRINCIPAL_ID
cd "$MYTODO_REPO/apps/web" || { echo "$(stamp) no repo at $MYTODO_REPO"; exit 1; }
echo "$(stamp) web: starting next dev on 127.0.0.1:47913"
exec pnpm exec next dev -H 127.0.0.1 -p 47913
