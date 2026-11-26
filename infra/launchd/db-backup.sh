#!/bin/zsh
# Nightly DB backup, and a restore drill on Sundays (#289, P0.1). Run by launchd
# (<label-prefix>.db-backup.plist). Docker Desktop must be running; if the live container is
# down the backup fails loudly in the log rather than silently skipping.
set -u
source "${0:A:h}/../../scripts/lib/data-root.sh"
export PATH="$HOME/.bun/bin:/usr/local/bin:/opt/homebrew/bin:/Applications/Docker.app/Contents/Resources/bin:$PATH"
REPO="${MYTODO_REPO:-$HOME/mytodo}"
LOG="$REELWRIGHT_DATA_DIR/backups/db-backup.log"
mkdir -p "${LOG:h}"
cd "$REPO" || { echo "$(date -u +%FT%TZ) no repo at $REPO" >> "$LOG"; exit 1; }
backup_rc=0
scripts/db-backup >> "$LOG" 2>&1 || backup_rc=1
# Nightly exposure check (#325): a failure here means something mytodo runs answers off-host.
exposure_rc=0
scripts/check-exposure >> "$LOG" 2>&1 || { exposure_rc=1; echo "$(date -u +%FT%TZ) EXPOSURE CHECK FAILED — see above" >> "$LOG"; }
[ "$backup_rc" = 0 ] || exit 1
if [[ "$(date +%u)" == 7 ]]; then
  scripts/db-restore-drill >> "$LOG" 2>&1
fi
exit "$exposure_rc"
