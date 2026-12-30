#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { addTask, buckets, dueAlerts, parseICS, diffImport, todayIn, weeklyReview } from "./core.js";
const file = process.env.DAYBOOK_FILE ?? "daybook.json";
const tz = process.env.DAYBOOK_TZ ?? "Asia/Hong_Kong";
const load = () => existsSync(file) ? JSON.parse(readFileSync(file,"utf8")) : { tasks: [], imported: [] };
const save = d => writeFileSync(file, JSON.stringify(d, null, 2));
const [cmd, ...args] = process.argv.slice(2);
const data = load(), today = todayIn(tz);
if (cmd === "add") { const r = addTask(data.tasks, { title: args.slice(0,-1).join(" "), due: args.at(-1) }); data.tasks = r.tasks; save(data); console.log(r.added ? "added" : "already there, skipped"); }
else if (cmd === "import") { const ev = parseICS(readFileSync(args[0],"utf8")); const d = diffImport(data.imported, ev);
  for (const e of [...d.added, ...d.moved]) data.tasks = addTask(data.tasks.filter(t=>t.id!==`ics:${e.title.toLowerCase()}:${data.imported.find(p=>p.uid===e.uid)?.due}`), { title:e.title, due:e.due, source:"ics" }).tasks;
  data.imported = ev; save(data); console.log(`added ${d.added.length}, moved ${d.moved.length}, deleted ${d.deleted.length}`); }
else if (cmd === "done") { const q = args.join(" ").toLowerCase(); data.tasks = data.tasks.map(t=>t.title.toLowerCase().includes(q)?{...t,done:true}:t); save(data); console.log("done"); }
else if (cmd === "review") console.log(weeklyReview(data.tasks, today));
else { const b = buckets(data.tasks, today); const a = dueAlerts(data.tasks, today); data.tasks = a.tasks; save(data);
  const show = (label, list) => { if (list.length) console.log(label, ...list.map(t=>`\n  ${t.due}  ${t.title}`)); };
  console.log(`Daybook ${today} (${tz})`); show("OVERDUE", b.overdue); show("TODAY", b.today); show("UPCOMING", b.upcoming);
  if (!b.overdue.length && !b.today.length) console.log("Nothing due. Start:", b.upcoming[0]?.title ?? "nothing queued"); }
