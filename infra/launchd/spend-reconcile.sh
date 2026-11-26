#!/bin/zsh
# Fills exact AvalAI costs into this month's spend log (#266). Run by launchd every 10 minutes
# (<label-prefix>.spend-reconcile.plist). AvalAI books a call's cost ~30 s or more after it;
# until then the Spend page shows the estimate.
# The key comes from ~/.secrets (AVALAI_API_KEY) and is never written to the log.
set -u
source "${0:A:h}/../../scripts/lib/data-root.sh"
source "$HOME/.secrets" >/dev/null 2>&1
LOG="$REELWRIGHT_DATA_DIR/spend/reconcile.log"
mkdir -p "${LOG:h}"
REPO="${MYTODO_REPO:-$HOME/mytodo}"
cd "$REPO" || { echo "$(date -u +%FT%TZ) no repo at $REPO" >> "$LOG"; exit 1; }
"$HOME/.bun/bin/bun" packages/models/cli.ts reconcile >> "$LOG" 2>&1
