import { addTask } from "./core.js";
export function shift(day, days) {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function review(line, guess) {
  if (typeof line !== "string" || line.length > 300) return null;
  const dates = line.match(/\b\d{4}-\d\d-\d\d\b/g) ?? [];
  const title = typeof guess?.title === "string" ? guess.title.trim() : "";
  if (
    dates.length !== 1 ||
    guess?.due !== dates[0] ||
    !title ||
    !line.includes(title)
  )
    return null;
  try {
    addTask([], { title, due: guess.due });
    return { title, due: guess.due, excerpt: line };
  } catch {
    return null;
  }
}

export function confirm(data, task) {
  const checked = review(task.excerpt, task);
  if (!checked)
    throw new Error("Check the title and date against your source.");
  const same = data.tasks.find(
    (t) =>
      !t.done &&
      t.source === "notice" &&
      t.title.toLowerCase() === checked.title.toLowerCase(),
  );
  if (same) {
    if (same.due !== checked.due) same.alertedOn = null;
    Object.assign(same, checked, {
      id: "notice:" + checked.title.toLowerCase() + ":" + checked.due,
    });
    return data;
  }
  const { tasks } = addTask(data.tasks, { ...checked, source: "notice" });
  tasks.at(-1).excerpt = checked.excerpt;
  return { ...data, tasks };
}

// Earliest deadline first, with a cap per day and a visible overflow list.
export function plan(tasks, today, minutes) {
  const capacity = Math.floor(minutes / 25);
  if (!Number.isInteger(minutes) || capacity < 1 || capacity > 12)
    throw Error("Choose 25–300 minutes.");
  const days = Array.from({ length: 7 }, (_, i) => ({
    day: shift(today, i),
    sessions: [],
  }));
  const overflow = [];
  const open = tasks
    .filter((t) => !t.done)
    .sort((a, b) => a.due.localeCompare(b.due));
  for (const task of open) {
    for (let n = 0; n < (task.priority === "high" ? 2 : 1); n++) {
      const possible = days.filter(
        (d) => d.day <= task.due && d.sessions.length < capacity,
      );
      const slot = possible.sort(
        (a, b) => a.sessions.length - b.sessions.length,
      )[0];
      if (slot) slot.sessions.push(task.title);
      else overflow.push(task.title);
    }
  }
  return { days, overflow };
}
