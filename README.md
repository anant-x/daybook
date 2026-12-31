# Daybook

A local student deadline watcher. See overdue work, today's deadlines and the next ten upcoming tasks in one terminal view. Your data lives in a JSON file you control. No account or external services are required.

## Quick start

Use Node.js 20 or later. There are no package dependencies.

```sh
node src/cli.js add "Calculus assignment" 2027-01-10
node src/cli.js
node src/cli.js done calculus
node src/cli.js review
npm test
```

The default file is `daybook.json` in your current directory. Set `DAYBOOK_FILE` to use another path. Set `DAYBOOK_TZ` to an IANA timezone such as `Asia/Kolkata` to change the default `Asia/Hong_Kong`.

The dashboard lists open items every time. Its new alert count appears once per due task per day. Run `done` with an exact title, unique substring or task ID. If several titles match, Daybook lists the candidates and leaves the file unchanged.

## Calendar sync

```sh
node src/cli.js import timetable.ics
```

Each import replaces the **entire imported calendar** in this file. Use a separate data file per feed. Manual tasks remain untouched. A stable event UID preserves completion through moves and renames. Deleted events disappear. An empty feed cannot clear a previous import unless you explicitly run `node src/cli.js import timetable.ics --allow-empty`.

Supply a complete calendar of individual events with UID, SUMMARY and DTSTART. All-day, floating and TZID values retain the calendar date. UTC timestamps ending in Z are converted to your configured timezone at import. Recurrence rules and conflicting records for a UID are rejected. Export individual occurrences with distinct UIDs before importing.

Data is written through a temporary file. Run one command at a time against a given file. The CLI has no background notification service.

MIT
