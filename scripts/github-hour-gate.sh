#!/usr/bin/env bash
# Exit 0 = run survey batch; exit 1 = skip this hourly trigger.
# Same random hour all day (seed = calendar date). ICT 11:00–20:00.
set -euo pipefail

END_DATE="${END_DATE:-2026-06-15}"
TZ_NAME="${TZ_NAME:-Asia/Ho_Chi_Minh}"
MIN_HOUR="${MIN_HOUR:-11}"
MAX_HOUR="${MAX_HOUR:-20}"

TODAY="$(date +%Y-%m-%d)"
if [[ "$TODAY" > "$END_DATE" ]]; then
  echo "Past END_DATE ($END_DATE). Skip."
  exit 1
fi

read -r TARGET NOW <<EOF
$(python3 <<PY
import random
from datetime import date, datetime
from zoneinfo import ZoneInfo

tz = ZoneInfo("${TZ_NAME}")
today = date.today()
target = random.Random(today.toordinal()).randint(${MIN_HOUR}, ${MAX_HOUR})
now = datetime.now(tz).hour
print(target, now)
PY
)
EOF

echo "Timezone: ${TZ_NAME} | Target hour today: ${TARGET}:00 | Now: ${NOW}:00"

if [[ "$NOW" -eq "$TARGET" ]]; then
  echo "Matched — running survey batch."
  exit 0
fi

echo "Not this hour — skip."
exit 1
