#!/usr/bin/env bash
# Prints the launchd label prefix for `just svc-*` (#408).
#   REELWRIGHT_LABEL_PREFIX wins; the owner's private instance (legacy plists present) keeps its
#   existing labels so running services are untouched; everything else gets dev.reelwright.
root="$(CDPATH= cd "$(dirname "${BASH_SOURCE[0]:-$0}")/../.." && pwd)"
legacy="ir.mbaneshi.mytodo"
if [ -n "${REELWRIGHT_LABEL_PREFIX:-}" ]; then echo "$REELWRIGHT_LABEL_PREFIX"
elif [ -e "$HOME/Library/LaunchAgents/$legacy.eve.plist" ] || [ -e "$root/infra/launchd/$legacy.eve.plist" ]; then echo "$legacy"
else echo "dev.reelwright"; fi
