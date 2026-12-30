// Daybook core: pure functions, no I/O. Dates are ISO strings; "today" is
// computed in a named timezone so HKT/IST travel doesn't shift deadlines.
export function todayIn(tz, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year:"numeric", month:"2-digit", day:"2-digit" }).format(now);
}
export function addTask(tasks, { title, due, priority = "normal", source = "manual" }) {
  if (!title?.trim()) throw new TypeError("title required");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due ?? "")) throw new TypeError("due must be YYYY-MM-DD");
  const id = `${source}:${title.trim().toLowerCase()}:${due}`;
  if (tasks.some(t => t.id === id && !t.done)) return { tasks, added: false }; // dedupe
  return { tasks: [...tasks, { id, title: title.trim(), due, priority, source, done:false, alertedOn:null }], added: true };
}
export function buckets(tasks, today) {
  const open = tasks.filter(t => !t.done);
  const byDue = (a,b) => a.due.localeCompare(b.due);
  return {
    overdue: open.filter(t => t.due < today).sort(byDue),
    today: open.filter(t => t.due === today).sort(byDue),
    upcoming: open.filter(t => t.due > today).sort(byDue).slice(0, 10),
  };
}
// One alert per task per day, ever. Returns tasks to alert + updated list.
export function dueAlerts(tasks, today) {
  const alert = tasks.filter(t => !t.done && t.due <= today && t.alertedOn !== today);
  const ids = new Set(alert.map(t => t.id));
  return { alert, tasks: tasks.map(t => ids.has(t.id) ? { ...t, alertedOn: today } : t) };
}
// Minimal ICS parser: VEVENT SUMMARY + DTSTART (date or datetime), UID dedupe,
// detects moved/deleted events vs previous import.
export function parseICS(text) {
  const events = [];
  for (const block of text.split("BEGIN:VEVENT").slice(1)) {
    const get = k => block.match(new RegExp(`^${k}[^:]*:(.+)$`, "m"))?.[1]?.trim();
    const summary = get("SUMMARY"), dt = get("DTSTART"), uid = get("UID") ?? summary;
    if (!summary || !dt) continue;
    const due = dt.slice(0,4)+"-"+dt.slice(4,6)+"-"+dt.slice(6,8);
    events.push({ uid, title: summary, due });
  }
  return events;
}
export function diffImport(prev, next) {
  const p = new Map(prev.map(e=>[e.uid,e])), n = new Map(next.map(e=>[e.uid,e]));
  return {
    added: next.filter(e=>!p.has(e.uid)),
    moved: next.filter(e=>p.has(e.uid) && p.get(e.uid).due !== e.due),
    deleted: prev.filter(e=>!n.has(e.uid)),
  };
}
export function weeklyReview(tasks, today) {
  const done = tasks.filter(t=>t.done).length;
  const overdue = tasks.filter(t=>!t.done && t.due < today).length;
  return { total: tasks.length, done, overdue, open: tasks.length-done };
}
