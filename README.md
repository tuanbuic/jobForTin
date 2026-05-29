# Qualtrics form QA (Playwright)

Fills Qualtrics surveys with **one random answer per question** (new random set every run) and **submits** by default.

## Setup

```bash
cd /Users/tuanbui/Documents/Code/research
npm install
npm run install:browsers
```

## Run (fill + submit)

```bash
npm run fill
```

Watch in the browser:

```bash
npm run fill:headed
```

Dry-run (fill + Next, but **no** final Submit):

```bash
npm run fill:dry
npm run fill:headed:dry
```

Multiple runs (different random answers each time):

```bash
RUNS=5 npm run fill
```

## Environment

| Variable   | Default | Description                          |
|-----------|---------|--------------------------------------|
| `FORM_URL`| Kedge URL in script | Survey link              |
| `RUNS`    | `1`     | How many full fill passes            |
| `DRY_RUN` | `0`     | `1` = skip final Submit              |
| `LOG_CHOICES` | `1` | `0` = hide per-question answer log   |
| `HEADLESS`| `1`     | `0` = show browser                   |
| `SLOW_MS` | `200`   | Delay between actions                |
| `MAX_PAGES` | `30`  | Safety limit per run                 |
| `MIN_WAIT_MIN` | `1` | Random pause between runs (minutes) |
| `MAX_WAIT_MIN` | `10` | Random pause between runs (minutes) |

## Run without your Mac (GitHub Actions)

**launchd on your Mac only works while the Mac is on and awake.** For “Mac can be off”, use GitHub’s servers instead.

| | Mac (launchd) | GitHub Actions |
|--|---------------|----------------|
| Mac must be on | Yes (~8:00–22:00) | No |
| Time of day | Random 5–10 slots 8:00–22:00 | **One random hour 11:00–20:00 ICT**, then 5–10 submissions |
| Stops after 15 Jun 2026 | Auto | Auto (`END_DATE` in workflow) |

### Setup (one time)

1. Create a GitHub repo and push this project:

```bash
cd /Users/tuanbui/Documents/Code/research
git init
git add .
git commit -m "Add Qualtrics Playwright automation"
git remote add origin https://github.com/YOUR_USER/YOUR_REPO.git
git push -u origin main
```

2. On GitHub: **Settings → Actions → General** → allow Actions.

3. **Unload the Mac job** (so you don’t double-submit):

```bash
launchctl unload ~/Library/LaunchAgents/com.qualtrics-fill.plist
```

4. Test in the cloud: **Actions** tab → **Qualtrics scheduled fill** → **Run workflow**.

Runs **once per day** starting ~**11:00 ICT** (GitHub may start late). The job **sleeps until a random time 11:00–20:00**, then runs 5–10 submissions. **20:00 catch-up** runs if today’s batch did not finish.

**Why you only saw “skip” before:** The old hourly design expected a **second** GitHub run at 13:00 — GitHub often **never queues** those extra hourly jobs. The new design uses **one job** that waits inside the workflow until the random time.

Edit `scripts/github-hour-gate.sh` (`MIN_HOUR` / `MAX_HOUR`) to change the window.

### Other cloud options

- **VPS** ($5/mo): copy the project, `cron` runs `scripts/scheduled-daily.sh` — same random spread as Mac, server always on.
- **Prevent Mac sleep** (`caffeinate`): still uses your Mac; not the same as “Mac off”.

---

## Automatic schedule on your Mac: 5–10 random runs/day until 15 June

Each morning at **8:00**, `scheduled-daily.sh` picks a **random number between 5 and 10**, then runs the survey at **random times** between 8:00 and 22:00. After **15 June 2026** (inclusive last day), it stops and unloads itself.

### Install (launchd, macOS)

```bash
chmod +x scripts/scheduled-run.sh scripts/scheduled-daily.sh

cp launchd/com.qualtrics-fill.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.qualtrics-fill.plist
launchctl list | grep qualtrics-fill
```

### Test without waiting hours

```bash
npm run schedule:test
# 2–3 runs, a few seconds apart (SCHEDULE_TEST=1)
```

### Logs

- Daily planner: `logs/daily-YYYY-MM-DD.log`
- Each submission: `logs/scheduled-YYYY-MM-DD.log`

### Config (env or edit plist `EnvironmentVariables`)

| Variable | Default | Meaning |
|----------|---------|---------|
| `END_DATE` | `2026-06-15` | Last day to run (stops from 16 June) |
| `MIN_RUNS` | `5` | Minimum runs per day |
| `MAX_RUNS` | `10` | Maximum runs per day |
| `DAY_START_HOUR` | `8` | Earliest run (after 8:00 start) |
| `DAY_END_HOUR` | `22` | Spread runs before this hour |

Example — end date / run count:

```bash
END_DATE=2026-06-15 MIN_RUNS=5 MAX_RUNS=10 npm run schedule:daily
```

### Unload manually

```bash
launchctl unload ~/Library/LaunchAgents/com.qualtrics-fill.plist
```

### Notes

- Mac must stay **on and awake** from ~8:00 until the last run finishes (~22:00).
- If the Mac sleeps, missed runs that day are skipped (no catch-up).
- Reload plist after edits: `launchctl unload …` then `launchctl load …`.
