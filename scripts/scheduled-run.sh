#!/usr/bin/env bash
# Wrapper for cron / launchd. Runs one fill+submit pass and appends logs.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

mkdir -p "$ROOT/logs"

# Cron has a minimal PATH — set Node explicitly if needed:
#   export NODE="/opt/homebrew/bin/node"
if [[ -z "${NODE:-}" ]]; then
  if command -v node >/dev/null 2>&1; then
    NODE="$(command -v node)"
  elif [[ -x /opt/homebrew/bin/node ]]; then
    NODE="/opt/homebrew/bin/node"
  elif [[ -x /usr/local/bin/node ]]; then
    NODE="/usr/local/bin/node"
  else
    echo "ERROR: node not found. Set NODE= in scripts/scheduled-run.sh or crontab." >&2
    exit 1
  fi
fi

LOG="$ROOT/logs/scheduled-$(date +%Y-%m-%d).log"
{
  echo "======== $(date -Iseconds) ========"
  "$NODE" "$ROOT/scripts/qualtrics-fill.js"
} >>"$LOG" 2>&1
