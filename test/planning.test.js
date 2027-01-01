import test from "node:test";
import assert from "node:assert/strict";
import { review, confirm, plan } from "../src/planning.js";
const title = "Design",
  due = "2027-01-04",
  task = { title, due, excerpt: title + " due " + due };
test("invented dates, unrelated titles, ambiguous announcements and invalid dates fail review", () => {
  for (const bad of [
    "Design next week",
    "Math " + due,
    "Design " + due + " or 2027-01-05",
  ])
    assert.equal(review(bad, task), null);
  assert.equal(review("Design 2027-02-30", { title, due: "2027-02-30" }), null);
  assert.deepEqual(review(task.excerpt, task), task);
});
test("a new date replaces the same notice, preserves unrelated tasks and clears a stale alert", () => {
  const data = confirm({ tasks: [{ title, source: "manual" }] }, task);
  data.tasks[1].alertedOn = due;
  const moved = confirm(data, {
    title,
    due: "2027-01-09",
    excerpt: "Design due 2027-01-09",
  });
  assert.equal(moved.tasks.length, 2);
  assert.equal(moved.tasks[1].alertedOn, null);
  assert.equal(moved.tasks[1].due, "2027-01-09");
});
test("seven days honor capacity and deadlines, and skip completed work", () => {
  const week = plan(
    [
      task,
      { ...task, title: "Exam", done: true },
      { title: "Practical", due: "2027-01-02" },
      { ...task, title: "Report", priority: "high" },
    ],
    "2027-01-03",
    25,
  );
  assert.equal(week.days.length, 7);
  assert.deepEqual(week.overflow, ["Practical", "Report"]);
  assert.deepEqual(
    week.days.flatMap((d) => d.sessions),
    ["Design", "Report"],
  );
});
