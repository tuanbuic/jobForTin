#!/usr/bin/env bash
# Sleeps until today's random time between MIN_HOUR and MAX_HOUR (ICT).
# Safe to start late (e.g. GitHub fires at 12:30, target 13:00 → sleep 30 min).
set -euo pipefail

TZ_NAME="${TZ_NAME:-Asia/Ho_Chi_Minh}"
MIN_HOUR="${MIN_HOUR:-11}"
MAX_HOUR="${MAX_HOUR:-20}"
# Leave ~45 min in the job for npm + Playwright + 5–10 runs (job timeout 360 min)
MAX_WAIT_MIN="${MAX_WAIT_MIN:-300}"

read -r TARGET_HOUR TARGET_MIN NOW_HOUR NOW_MIN <<EOF
$(python3 <<PY
import random
from datetime import datetime
from zoneinfo import ZoneInfo

tz = ZoneInfo("${TZ_NAME}")
now = datetime.now(tz)
target_h = random.Random(now.date().toordinal()).randint(${MIN_HOUR}, ${MAX_HOUR})
target_m = random.Random(now.date().toordinal() + 1).randint(0, 59)
print(target_h, target_m, now.hour, now.minute)
PY
)
EOF

now_total=$((NOW_HOUR * 60 + NOW_MIN))
target_total=$((TARGET_HOUR * 60 + TARGET_MIN))
wait_min=$((target_total - now_total))

if ((wait_min < 0)); then
  echo "Target time already passed — running immediately."
  wait_min=0
fi

if ((wait_min > MAX_WAIT_MIN)); then
  echo "WARN: wait ${wait_min}m exceeds cap — using ${MAX_WAIT_MIN}m (late targets use 20:00 catch-up)."
  wait_min=$MAX_WAIT_MIN
fi

echo "Now (ICT): ${NOW_HOUR}:$(printf '%02d' ${NOW_MIN})"
echo "Target (ICT): ${TARGET_HOUR}:$(printf '%02d' ${TARGET_MIN})"
echo "Sleeping ${wait_min} minute(s)…"

if ((wait_min > 0)); then
  sleep $((wait_min * 60))
fi

echo "Wait done — starting survey batch."
