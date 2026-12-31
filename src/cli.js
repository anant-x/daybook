#!/usr/bin/env node
import {
  readFileSync,
  writeFileSync,
  existsSync,
  renameSync,
  rmSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import {
  addTask,
  buckets,
  completeTask,
  dueAlerts,
  parseICS,
  diffImport,
  syncCalendar,
  todayIn,
  weeklyReview,
} from "./core.js";

const file = process.env.DAYBOOK_FILE ?? "daybook.json";
const tz = process.env.DAYBOOK_TZ ?? "Asia/Hong_Kong";
function save(data) {
  const tmp = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(data, null, 2), {
      flag: "wx",
      mode: 0o600,
    });
    renameSync(tmp, file);
  } finally {
    rmSync(tmp, { force: true });
  }
}

function main([cmd, ...args]) {
  const data = existsSync(file)
    ? JSON.parse(readFileSync(file, "utf8"))
    : { tasks: [], imported: [] };
  const today = todayIn(tz);
  if (cmd === "add") {
    const r = addTask(data.tasks, {
      title: args.slice(0, -1).join(" "),
      due: args.at(-1),
    });
    if (r.added) save({ ...data, tasks: r.tasks });
    console.log(r.added ? "added" : "already there, skipped");
  } else if (cmd === "import") {
    if (
      !args[0] ||
      args.length > 2 ||
      (args.length === 2 && args[1] !== "--allow-empty")
    )
      throw new Error("Usage: import timetable.ics [--allow-empty]");
    const events = parseICS(readFileSync(args[0], "utf8"), tz);
    const d = diffImport(data.imported, events);
    save(
      syncCalendar(data, events, { allowEmpty: args[1] === "--allow-empty" }),
    );
    console.log(
      `added ${d.added.length}, moved ${d.moved.length}, renamed ${d.renamed.length}, deleted ${d.deleted.length}`,
    );
  } else if (cmd === "done") {
    save({ ...data, tasks: completeTask(data.tasks, args.join(" ")) });
    console.log("done");
  } else if (cmd === "review") console.log(weeklyReview(data.tasks, today));
  else if (cmd === undefined) {
    const b = buckets(data.tasks, today);
    const alerts = dueAlerts(data.tasks, today);
    const show = (label, list) => {
      if (list.length)
        console.log(label, ...list.map((t) => `\n  ${t.due}  ${t.title}`));
    };
    console.log(`Daybook ${today} (${tz})`);
    if (alerts.alert.length)
      console.log(`New due alerts: ${alerts.alert.length}`);
    show("OVERDUE", b.overdue);
    show("TODAY", b.today);
    show("UPCOMING", b.upcoming);
    if (!b.overdue.length && !b.today.length)
      console.log(
        "Nothing due. Start:",
        b.upcoming[0]?.title ?? "nothing queued",
      );
    if (alerts.alert.length) save({ ...data, tasks: alerts.tasks });
  } else throw new Error("Expected add, import, done, review or no command");
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(`Daybook: ${error.message}`);
  process.exitCode = 1;
}
