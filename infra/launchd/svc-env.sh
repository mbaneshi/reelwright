#!/bin/zsh
# Shared environment for the mytodo launchd services (#296). launchd starts jobs with a bare PATH and
# none of the shell's config, so each wrapper sources this first.
# Secrets come from ~/.secrets (AVALAI_API_KEY, GEMINI_API_KEY); their values are never logged.
source "$HOME/.secrets" >/dev/null 2>&1
source "${${(%):-%x}:A:h}/../../scripts/lib/data-root.sh"
export MYTODO_REPO="${MYTODO_REPO:-$HOME/mytodo}"
export MYTODO_LOGS="$REELWRIGHT_DATA_DIR/logs"
mkdir -p "$MYTODO_LOGS"
# Node 24 pinned by .mise.toml (eve refuses anything older), then pnpm, bun and Homebrew tools
# (ffmpeg, whisper-cli, vhs), plus the claude CLI in ~/.local/bin.
NODE_BIN="$(/opt/homebrew/bin/mise which node --cd "$MYTODO_REPO" 2>/dev/null)"
export PATH="${NODE_BIN:h}:$HOME/.local/share/mise/installs/pnpm/9.15.4:$HOME/.bun/bin:$HOME/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
stamp() { date -u +%FT%TZ; }
