#!/usr/bin/env bash
# Cloud / CI runner: random 5–10 submissions in one job (no Mac required).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

END_DATE="${END_DATE:-2026-06-15}"
MIN_RUNS="${MIN_RUNS:-5}"
MAX_RUNS="${MAX_RUNS:-10}"

TODAY="$(date +%Y-%m-%d)"
if [[ "$TODAY" > "$END_DATE" ]]; then
  echo "Past END_DATE ($END_DATE). Skipping."
  exit 0
fi

SPAN=$((MAX_RUNS - MIN_RUNS + 1))
RUNS=$((MIN_RUNS + RANDOM % SPAN))

echo "Date: $TODAY | END_DATE: $END_DATE | RUNS: $RUNS"
export RUNS
export LOG_CHOICES="${LOG_CHOICES:-0}"

if command -v node >/dev/null 2>&1; then
  node "$ROOT/scripts/qualtrics-fill.js"
else
  echo "ERROR: node not found" >&2
  exit 1
fi
