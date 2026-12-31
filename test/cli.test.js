import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addTask, parseICS, syncCalendar } from "../src/core.js";

function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), "daybook-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const file = join(dir, "tasks.json"),
    calendar = join(dir, "test.ics");
  const run = (...args) => {
    const r = spawnSync(process.execPath, ["src/cli.js", ...args], {
      env: { ...process.env, DAYBOOK_FILE: file, DAYBOOK_TZ: "Asia/Hong_Kong" },
      encoding: "utf8",
    });
    if (r.error) throw r.error;
    return r;
  };
  const ok = (...args) => {
    const r = run(...args);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const read = () => readFileSync(file, "utf8");
  return { run, ok, read, calendar, tasks: () => JSON.parse(read()).tasks };
}
const event = (uid, title, date) =>
  `BEGIN:VEVENT\nUID:${uid}\nSUMMARY:${title}\nDTSTART:${date}\nEND:VEVENT`;
const feed = (...events) =>
  ["BEGIN:VCALENDAR", ...events, "END:VCALENDAR"].join("\n");

test("edits preserve identity and manual tasks while deleted events disappear", (t) => {
  const { calendar, ok, tasks, read } = sandbox(t);
  ok("add", "Essay", "2027-01-01");
  writeFileSync(
    calendar,
    feed(event("one", "Essay", "20270101"), event("two", "Lab", "20270101")),
  );
  ok("import", calendar);
  assert.equal(tasks().length, 3);
  ok("done", "ics:one");
  writeFileSync(calendar, feed(event("one", "Research essay", "20270102")));
  assert.match(ok("import", calendar), /moved 1, renamed 1, deleted 1/);
  const [manual, updated] = tasks();
  assert.equal(tasks().length, 2);
  assert.equal(manual.done, false);
  assert.equal(updated.done, true);
  assert.equal(updated.title, "Research essay");
  assert.equal(updated.due, "2027-01-02");
  const before = read();
  ok("import", calendar);
  assert.equal(read(), before);
});

test("bad and empty imports leave the saved file byte-for-byte unchanged", (t) => {
  const { calendar, run, ok, read, tasks } = sandbox(t);
  ok("add", "Manual", "2027-01-01");
  const valid = event("one", "Test", "20270101");
  writeFileSync(calendar, feed(valid));
  ok("import", calendar);
  const before = read();
  for (const raw of [
    "",
    "invalid",
    feed(valid).slice(0, -7),
    feed(valid, event("two", "Lab", "20270229")),
    feed(valid, event("one", "Lab", "20270102")),
    feed(),
  ]) {
    writeFileSync(calendar, raw);
    assert.equal(run("import", calendar).status, 1);
    assert.equal(read(), before);
  }
  ok("import", calendar, "--allow-empty");
  assert.deepEqual(
    tasks().map((t) => t.title),
    ["Manual"],
  );
});

test("empty, ambiguous and unknown commands never change the file", (t) => {
  const { ok, run, read, tasks } = sandbox(t);
  ok("add", "Calc lab", "2027-01-01");
  ok("add", "Calc exam", "2027-01-02");
  const before = read();
  for (const args of [
    ["done"],
    ["done", "calc"],
    ["done", "  "],
    ["done", "missing"],
    ["typo"],
  ]) {
    assert.equal(run(...args).status, 1);
    assert.equal(read(), before);
  }
  ok("done", "exam");
  assert.deepEqual(
    tasks().map((t) => t.done),
    [false, true],
  );
});

test("due alerts only fire once while overdue tasks stay visible", (t) => {
  const { ok } = sandbox(t);
  ok("add", "Overdue", "2000-01-01");
  assert.match(ok(), /New due alerts: 1/);
  const second = ok();
  assert.doesNotMatch(second, /New due alerts/);
  assert.match(second, /Overdue/);
});

test("UID deduplication keeps distinct events with the same title and date", () => {
  const a = event("a", "Lab", "20270101"),
    b = event("b", "Lab", "20270101");
  const events = parseICS(feed(a, a, b));
  assert.deepEqual(
    events.map((e) => e.uid),
    ["a", "b"],
  );
  const result = syncCalendar({ tasks: [], imported: [] }, events);
  assert.deepEqual(
    result.tasks.map((t) => t.id),
    ["ics:a", "ics:b"],
  );
});

test("legacy completed tasks migrate to the original event UID", () => {
  const old = { uid: "123", title: "Lab", due: "2027-01-01" };
  const { tasks } = addTask([], { ...old, source: "ics" });
  tasks[0].done = true;
  const migrated = syncCalendar({ tasks, imported: [old] }, [
    { ...old, title: "New" },
  ]);
  assert.equal(migrated.tasks[0].done, true);
  assert.equal(migrated.tasks[0].id, "ics:123");
});

test("folded lines, escaped text, UTC date boundaries and calendar validation", () => {
  const raw = event("a", "Quiz\\, week\r\n  one", "20270101T170000Z");
  const [e] = parseICS(raw, "Asia/Hong_Kong");
  assert.equal(e.due, "2027-01-02");
  assert.equal(e.title, "Quiz, week one");
  assert.equal(parseICS(raw, "Asia/Kolkata")[0].due, "2027-01-01");
  assert.throws(
    () => addTask([], { title: "x", due: "2027-02-29" }),
    TypeError,
  );
  assert.equal(addTask([], { title: "x", due: "2028-02-29" }).added, true);
  assert.throws(() => parseICS(raw.replace("UID:a", "UID:")));
  assert.throws(() =>
    parseICS(raw.replace("UID:a", "UID:a\nRRULE:FREQ=WEEKLY")),
  );
});

test("an embedded reminder cannot override an event title", () => {
  const input = event("a", "Lab", "20270101").replace(
    "END:VEVENT",
    "BEGIN:VALARM\nSUMMARY:Reminder\nEND:VALARM\nEND:VEVENT",
  );
  assert.equal(parseICS(input)[0].title, "Lab");
  assert.throws(() => parseICS(input.replace("END:VALARM", "")));
});
