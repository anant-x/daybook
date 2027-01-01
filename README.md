# Daybook

## From course notices to a study week

Paste an assignment announcement or load a plain text or Markdown document. Daybook runs Qwen on the device, displays the original line for review, and suggests 25-minute study blocks around confirmed deadlines. A rescheduled lab updates the matching open notice without creating a second reminder.

![Weekly calendar with two accepted assignments](planner.png)

### Run the local planner

Use Node 20+ and Python 3.12. The original CLI below still works without Python.

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements-ai.txt
npm test
node src/web.js
```

Open http://127.0.0.1:4181 and select **Try sample**, then **Find dates with Qwen**. Wait for the initial [Qwen2.5 model](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct) download. The model runner uses ONNX Runtime on CPU. Use `HF_HUB_OFFLINE=1` after caching. Override `PYTHON` if your Python executable has a different name. Set `DAYBOOK_FILE` to a separate path when trying sample data.

1. Use one task per line with one explicit YYYY-MM-DD date. For documents, use a .txt or .md export with up to six short lines.
2. Compare the suggestion with its source. Only a real date and title found in the original line can be saved. The model invented a 2023 date for “Seminar next Friday” during testing. The source check rejected it.
3. Save two notices. Change a due date and resubmit the same title. A matching open notice is updated, so include the course code for assignments with similar titles.
4. Set daily capacity. Earlier deadlines get priority, with one session per open task or two for high priority. A session may fall on the due day. Check exact submission times yourself. Unscheduled blocks are displayed separately.
5. Mark work done or use the CLI to import an updated calendar. Reload after external edits. Use one writer at a time.

The local file stores the accepted source lines in plain text. The web server binds to loopback. Keep private coursework off shared devices. The planner cannot interpret relative dates reliably, assess assignment difficulty or read scanned PDFs. A source match cannot establish that a date is a deadline. Read the line before accepting it.

### Student testing

Try a moved lab, an ambiguous seminar and a capacity conflict. Under **Give feedback**, save a local text note describing what worked or failed. Nothing is uploaded. Only share feedback voluntarily after removing personal details. No user-study results are claimed.

The existing CLI and calendar synchronization are separate from the new local web interface, AI extraction, source review and study planning. The inference helper adapts work from [Sentry Agent Tracing](https://github.com/anant-x/sentry-agent-tracing). Codex assisted with implementation, testing and demo preparation.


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
