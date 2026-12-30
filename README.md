# Daybook

Local-first student deadline watcher. One question every morning: what's due, what's overdue, what do I start today?

Built by a first-year PolyU computing student who kept nearly missing deadlines. No account, no cloud, no chatbot. Your data is one JSON file you own.

## Use
```bash
node src/cli.js add "Calculus assignment" 2027-01-10
node src/cli.js import timetable.ics   # detects added / moved / deleted events
node src/cli.js                        # today + overdue + upcoming (Asia/Hong_Kong)
node src/cli.js done calculus
node src/cli.js review
DAYBOOK_TZ=Asia/Kolkata node src/cli.js
```

## Engineering choices
- Pure core (`src/core.js`), zero dependencies, Node stdlib only
- Dedupe on add and on ICS import; moved/deleted deadline detection
- Never alerts twice for the same task on the same day
- Timezone-correct "today" (HKT/IST travel doesn't shift deadlines)
- Tests: `npm test` (dedupe, buckets, double-alert, ICS diff, timezone)
- CI: GitHub Actions runs tests on every push/PR

## Roadmap
- [ ] 8am phone message (ntfy/Telegram) from a scheduled job
- [ ] Feed-break warning when an ICS import suddenly returns 0 events
- [ ] Weekly review export, PWA today view
- [ ] Semester of real use: missed/false alert log published here

MIT
