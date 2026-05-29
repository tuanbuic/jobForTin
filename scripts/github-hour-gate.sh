#!/usr/bin/env bash
# Exit 0 = run survey batch; exit 1 = skip this hourly trigger.
# Same random hour all day (seed = ICT calendar date). Window 11:00–20:00 ICT.
set -euo pipefail

END_DATE="${END_DATE:-2026-06-15}"
TZ_NAME="${TZ_NAME:-Asia/Ho_Chi_Minh}"
MIN_HOUR="${MIN_HOUR:-11}"
MAX_HOUR="${MAX_HOUR:-20}"

read -r TODAY TARGET NOW <<EOF
$(python3 <<PY
from datetime import datetime
from zoneinfo import ZoneInfo
import random
import sys

tz = ZoneInfo("${TZ_NAME}")
now = datetime.now(tz)
today = now.date().isoformat()
target = random.Random(now.date().toordinal()).randint(${MIN_HOUR}, ${MAX_HOUR})
print(today, target, now.hour)
PY
)
EOF

if [[ "$TODAY" > "$END_DATE" ]]; then
  echo "Past END_DATE ($END_DATE). Skip."
  exit 1
fi

echo "Timezone: ${TZ_NAME} | Date: ${TODAY} | Target hour: ${TARGET}:00 | Now: ${NOW}:00"

if [[ "$NOW" -eq "$TARGET" ]]; then
  echo "Matched — running survey batch."
  exit 0
fi

echo "Not this hour — skip."
exit 1
