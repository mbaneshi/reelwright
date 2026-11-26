# Source me (bash or zsh): sets REELWRIGHT_DATA_DIR to the one data root. Mirrors
# packages/media/data-root.ts (#407): REELWRIGHT_DATA_DIR, legacy MYTODO_DATA_ROOT / MYTODO_DATA_DIR,
# an existing ~/mytodo-data (nothing is moved), else ~/.reelwright.
if [ -z "${REELWRIGHT_DATA_DIR:-}" ]; then
  if [ -n "${MYTODO_DATA_ROOT:-}" ]; then REELWRIGHT_DATA_DIR="$MYTODO_DATA_ROOT"
  elif [ -n "${MYTODO_DATA_DIR:-}" ]; then REELWRIGHT_DATA_DIR="$MYTODO_DATA_DIR"
  elif [ -d "$HOME/mytodo-data" ]; then REELWRIGHT_DATA_DIR="$HOME/mytodo-data"
  else REELWRIGHT_DATA_DIR="$HOME/.reelwright"; fi
fi
export REELWRIGHT_DATA_DIR
