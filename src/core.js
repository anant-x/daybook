// Daybook core: pure functions, no I/O. Dates are ISO strings; "today" is
// computed in a named timezone so HKT/IST travel doesn't shift deadlines.
export function todayIn(tz, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
export function addTask(
  tasks,
  { title, due, priority = "normal", source = "manual" },
) {
  if (!title?.trim()) throw new TypeError("title required");
  validateDate(due);
  const id = `${source}:${title.trim().toLowerCase()}:${due}`;
  if (tasks.some((t) => t.id === id && !t.done)) return { tasks, added: false }; // dedupe
  return {
    tasks: [
      ...tasks,
      {
        id,
        title: title.trim(),
        due,
        priority,
        source,
        done: false,
        alertedOn: null,
      },
    ],
    added: true,
  };
}
export function buckets(tasks, today) {
  const open = tasks.filter((t) => !t.done);
  const byDue = (a, b) => a.due.localeCompare(b.due);
  return {
    overdue: open.filter((t) => t.due < today).sort(byDue),
    today: open.filter((t) => t.due === today).sort(byDue),
    upcoming: open
      .filter((t) => t.due > today)
      .sort(byDue)
      .slice(0, 10),
  };
}
// One alert per task per day, ever. Returns tasks to alert + updated list.
export function dueAlerts(tasks, today) {
  const alert = tasks.filter(
    (t) => !t.done && t.due <= today && t.alertedOn !== today,
  );
  const pending = new Set(alert);
  return {
    alert,
    tasks: tasks.map((t) => (pending.has(t) ? { ...t, alertedOn: today } : t)),
  };
}
function validateDate(due) {
  if (
    typeof due !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(due) ||
    !Number.isFinite(Date.parse(due)) ||
    new Date(due).toISOString().slice(0, 10) !== due
  )
    throw new TypeError("due must be a real YYYY-MM-DD date");
  return due;
}

function eventDate(value, tz) {
  const parts =
    /^(\d{4})(\d{2})(\d{2})(?:T([01]\d|2[0-3])([0-5]\d)([0-5]\d)(Z)?)?$/.exec(
      value,
    );
  if (!parts) throw new TypeError("Invalid or missing DTSTART");
  const [, y, m, d, h, min, sec, utc] = parts;
  const date = validateDate(`${y}-${m}-${d}`);
  return utc ? todayIn(tz, new Date(`${date}T${h}:${min}:${sec}Z`)) : date;
}

// Import one complete calendar snapshot. Reject incomplete records before syncing.
export function parseICS(text, tz = "Asia/Hong_Kong") {
  const lines = text
    .replace(/^\uFEFF/, "")
    .replace(/\r?\n[ \t]/g, "")
    .trim()
    .split(/\r?\n/);
  const events = new Map();
  const wrapped = /^BEGIN:VCALENDAR$/i.test(lines[0]);
  if (wrapped && !/^END:VCALENDAR$/i.test(lines.at(-1)))
    throw new Error("Incomplete calendar");
  let fields = null;
  let inAlarm = false;
  for (const line of lines) {
    // VALARM can contain its own SUMMARY. It never names the event.
    if (inAlarm) {
      if (/^END:VALARM$/i.test(line)) inAlarm = false;
      else if (/^(BEGIN|END):/i.test(line))
        throw new Error("Incomplete calendar alarm");
      continue;
    }
    if (fields && /^BEGIN:VALARM$/i.test(line)) {
      inAlarm = true;
      continue;
    }
    if (/^BEGIN:VEVENT$/i.test(line)) {
      if (fields) throw new Error("Incomplete calendar event");
      fields = new Map();
    } else if (/^END:VEVENT$/i.test(line)) {
      if (!fields) throw new Error("Unexpected END:VEVENT");
      const uid = fields.get("UID");
      if (!uid) throw new Error("Calendar event needs a UID");
      if (fields.get("STATUS")?.toUpperCase() !== "CANCELLED") {
        const title = fields
          .get("SUMMARY")
          ?.replace(/\\([nN,;\\])/g, (_, c) => (/[nN]/.test(c) ? " " : c))
          .trim();
        if (!title) throw new Error("Calendar event needs a SUMMARY");
        const due = eventDate(fields.get("DTSTART"), tz);
        const old = events.get(uid);
        if (old && (old.due !== due || old.title !== title))
          throw new Error("Conflicting events with the same UID");
        events.set(uid, { uid, title, due });
      }
      fields = null;
    } else if (fields) {
      const match =
        /^(UID|SUMMARY|DTSTART|STATUS|RRULE|RECURRENCE-ID)(?:;[^:]*)?:(.*)$/i.exec(
          line,
        );
      if (!match) continue;
      const key = match[1].toUpperCase();
      if (key === "RRULE" || key === "RECURRENCE-ID")
        throw new Error("Recurring events are unsupported");
      if (fields.has(key)) throw new Error(`Duplicate ${key} field`);
      fields.set(key, match[2].trim());
    }
  }
  if (fields || (!wrapped && !events.size))
    throw new Error("Invalid or incomplete calendar");
  return [...events.values()];
}

export function diffImport(prev, next) {
  const p = new Map(prev.map((e) => [e.uid, e])),
    n = new Map(next.map((e) => [e.uid, e]));
  return {
    added: next.filter((e) => !p.has(e.uid)),
    moved: next.filter((e) => p.has(e.uid) && p.get(e.uid).due !== e.due),
    renamed: next.filter((e) => p.has(e.uid) && p.get(e.uid).title !== e.title),
    deleted: prev.filter((e) => !n.has(e.uid)),
  };
}

export function syncCalendar(data, events, { allowEmpty = false } = {}) {
  if (!events.length && data.imported.length && !allowEmpty)
    throw new Error(
      "Empty calendar. Check the feed or repeat with --allow-empty to clear imported tasks.",
    );
  // The original version keyed imported tasks by title and date. Match those
  // rows against the previous snapshot once, then use the provider's UID.
  const legacy = new Map(
    data.imported.map((e) => [
      `ics:${e.title.trim().toLowerCase()}:${e.due}`,
      e.uid,
    ]),
  );
  const byUid = new Map();
  const tasks = [];
  for (const t of data.tasks) {
    if (t.source === "ics") byUid.set(t.uid ?? legacy.get(t.id), t);
    else tasks.push(t);
  }
  for (const { title, due, uid } of events) {
    const old = byUid.get(uid);
    tasks.push({
      ...old,
      id: `ics:${uid}`,
      source: "ics",
      uid,
      title,
      due,
      priority: old?.priority ?? "normal",
      done: old?.done ?? false,
      alertedOn: old?.due === due ? old.alertedOn : null,
    });
  }
  return { ...data, tasks, imported: events };
}

export function completeTask(tasks, query) {
  const term = query.trim().toLowerCase();
  if (!term) throw new Error("Give a title or task ID to mark done");
  const open = tasks.filter((t) => !t.done);
  const exactId = open.filter((t) => t.id === query);
  const exactTitle = open.filter((t) => t.title.toLowerCase() === term);
  const matches = exactId.length
    ? exactId
    : exactTitle.length
      ? exactTitle
      : open.filter((t) => t.title.toLowerCase().includes(term));
  if (!matches.length) throw new Error("No matching open task");
  if (matches.length > 1)
    throw new Error(
      "Multiple matches. Use a task ID from this list:\n" +
        matches.map((t) => `${t.due}  ${t.title}  ${t.id}`).join("\n"),
    );
  return tasks.map((t) => (t === matches[0] ? { ...t, done: true } : t));
}

export function weeklyReview(tasks, today) {
  const done = tasks.filter((t) => t.done).length;
  const overdue = tasks.filter((t) => !t.done && t.due < today).length;
  return { total: tasks.length, done, overdue, open: tasks.length - done };
}
