#!/usr/bin/env bash
# Install the LaunchAgent plist for one service (#418). Usage: svc-install-plist.sh <label> <eve|web>
# Uses the repo's own infra/launchd/<label>.plist when present (the owner's private instance);
# otherwise renders infra/launchd/service.plist.tmpl for this checkout and data dir.
set -euo pipefail
label="${1:?label}"; svc="${2:?eve|web}"
root="$(CDPATH= cd "$(dirname "${BASH_SOURCE[0]:-$0}")/../.." && pwd)"
source "$root/scripts/lib/data-root.sh"
dest="$HOME/Library/LaunchAgents/$label.plist"
mkdir -p "$HOME/Library/LaunchAgents" "$REELWRIGHT_DATA_DIR/logs"
if [ -f "$root/infra/launchd/$label.plist" ]; then
  cp "$root/infra/launchd/$label.plist" "$dest"
else
  sed -e "s#@LABEL@#$label#g" -e "s#@SCRIPT@#$root/infra/launchd/$svc-service.sh#g" \
      -e "s#@LOG@#$REELWRIGHT_DATA_DIR/logs/$svc.log#g" "$root/infra/launchd/service.plist.tmpl" > "$dest"
fi
plutil -lint "$dest" >/dev/null
