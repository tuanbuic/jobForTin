#!/usr/bin/env bash
# Once per day: pick 5–10 random run times between DAY_START and DAY_END, then submit.
# Stops after END_DATE (inclusive last day). Unloads launchd the day after END_DATE.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

END_DATE="${END_DATE:-2026-06-15}"
MIN_RUNS="${MIN_RUNS:-5}"
MAX_RUNS="${MAX_RUNS:-10}"
DAY_START_HOUR="${DAY_START_HOUR:-8}"
DAY_END_HOUR="${DAY_END_HOUR:-22}"
PLIST_LABEL="${PLIST_LABEL:-com.qualtrics-fill}"
PLIST_PATH="${PLIST_PATH:-$HOME/Library/LaunchAgents/${PLIST_LABEL}.plist}"

mkdir -p "$ROOT/logs"
LOG="$ROOT/logs/daily-$(date +%Y-%m-%d).log"

log() {
  echo "$(date -Iseconds) $*" | tee -a "$LOG"
}

TODAY="$(date +%Y-%m-%d)"

if [[ "$TODAY" > "$END_DATE" ]]; then
  log "Past END_DATE ($END_DATE). Campaign finished — no runs."
  if launchctl list 2>/dev/null | grep -q "$PLIST_LABEL"; then
    launchctl unload "$PLIST_PATH" 2>/dev/null || true
    log "Unloaded launchd job: $PLIST_LABEL"
  fi
  exit 0
fi

if [[ "$TODAY" == "$END_DATE" ]]; then
  log "Last day of campaign (END_DATE=$END_DATE)."
fi

# Random count between MIN_RUNS and MAX_RUNS (inclusive)
SPAN=$((MAX_RUNS - MIN_RUNS + 1))
N=$((MIN_RUNS + RANDOM % SPAN))

WINDOW_MINUTES=$(((DAY_END_HOUR - DAY_START_HOUR) * 60))
if ((WINDOW_MINUTES < 1)); then
  log "ERROR: DAY_END_HOUR must be after DAY_START_HOUR"
  exit 1
fi

log "Planning $N run(s) today (random ${MIN_RUNS}-${MAX_RUNS}), window ${DAY_START_HOUR}:00–${DAY_END_HOUR}:00."

# N random offsets (minutes from daily start), sorted
offsets=()
for ((i = 0; i < N; i++)); do
  offsets+=($((RANDOM % WINDOW_MINUTES)))
done
IFS=$'\n' sorted=($(sort -n <<<"${offsets[*]}"))
unset IFS

prev=0
run=0
for offset in "${sorted[@]}"; do
  run=$((run + 1))
  wait_min=$((offset - prev))
  prev=$offset

  if [[ "${SCHEDULE_TEST:-}" == "1" ]]; then
    # Test mode: treat offsets as seconds, not minutes
    wait_sec=$((wait_min > 0 ? wait_min : 3))
    log "Run $run/$N — test wait ${wait_sec}s"
    sleep "$wait_sec"
  else
  if ((wait_min > 0)); then
    log "Run $run/$N — waiting ${wait_min} min (next ~$((DAY_START_HOUR + offset / 60)):$((offset % 60)))"
    sleep $((wait_min * 60))
  else
    log "Run $run/$N — starting now"
  fi
  fi

  "$ROOT/scripts/scheduled-run.sh"
done

log "Daily plan complete ($N run(s))."
