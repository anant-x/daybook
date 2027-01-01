const $ = (id) => document.getElementById(id);
const make = (tag, txt = "", cls = "") => {
  const el = document.createElement(tag);
  el.textContent = txt;
  el.className = cls;
  return el;
};
let current;
async function api(path, data = {}) {
  const r = await fetch("/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      minutes: Number($("minutes").value),
      version: current?.version,
      ...data,
    }),
  });
  const obj = await r.json();
  if (!r.ok) throw Error(obj.error);
  return obj;
}
function render(data) {
  current = data;
  $("zone").textContent = data.today + "  ·  " + data.tz;
  $("count").textContent = "Open deadlines  ·  " + data.tasks.length;
  $("week").replaceChildren();
  $("tasks").replaceChildren();
  for (const d of data.week.days) {
    const col = make("div", "", "day");
    col.append(
      make(
        "small",
        new Date(d.day + "T12:00:00Z").toLocaleDateString("en-GB", {
          weekday: "short",
          day: "numeric",
          month: "short",
          timeZone: "UTC",
        }),
      ),
    );
    for (const t of data.tasks.filter((t) => t.due === d.day))
      col.append(make("div", "Due · " + t.title, "due"));
    for (const s of d.sessions) col.append(make("div", s, "session"));
    $("week").append(col);
  }
  $("overflow").textContent = data.week.overflow.length
    ? "No available time before deadline — " + data.week.overflow.join(", ")
    : "";
  if (!data.tasks.length)
    $("tasks").append(
      make(
        "p",
        "No deadlines yet. Try a sample notice to plan your first study session.",
        "line",
      ),
    );
  for (const t of data.tasks.sort((a, b) => a.due.localeCompare(b.due))) {
    const card = make("div", "", "line"),
      done = make("button", "Mark done", "secondary");
    card.append(
      make("b", t.title),
      make("p", t.due + (t.due < data.today ? " · Overdue" : "")),
      make("p", t.excerpt || t.source),
      done,
    );
    done.onclick = async () => render(await api("done", { id: t.id }));
    $("tasks").append(card);
  }
}
function draft(line, pick) {
  const pane = make("div", "", "line"),
    form = make("form");
  pane.append(
    make(
      "b",
      pick ? "Check against source" : "Unverified · enter a clear dated notice",
    ),
    make("p", line),
  );
  if (pick) {
    const title = make("input"),
      due = make("input"),
      save = make("button", "Save");
    title.value = pick.title;
    due.type = "date";
    due.value = pick.due;
    for (const [name, input] of [
      ["Title", title],
      ["Due date", due],
    ]) {
      const label = make("label", name);
      label.append(input);
      form.append(label);
    }
    form.append(save);
    pane.append(form);
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (
        !$("notice")
          .value.split(/\r?\n/)
          .some((s) => s.trim() === line)
      )
        throw Error("Notice changed. Run again.");
      render(
        await api("save", {
          task: { title: title.value, due: due.value, excerpt: line },
        }),
      );
      pane.remove();
      $("status").textContent = "Saved on this device.";
    };
  }
  $("review").append(pane);
}
$("minutes").onchange = async () => render(await api("view"));
$("example").onclick = () => {
  $("notice").value =
    "Robotics lab due " +
    current.week.days[3].day +
    "\nDesign critique due " +
    current.week.days[5].day +
    "\nSeminar next Friday";
};
$("file").onchange = async (e) => {
  const f = e.target.files[0];
  if (f && f.size <= 12000) $("notice").value = await f.text();
  else $("status").textContent = "Use a text file under 12 KB.";
};
$("run").onclick = async () => {
  $("run").disabled = true;
  $("review").replaceChildren();
  $("status").textContent = "Reading locally with Qwen…";
  try {
    const text = $("notice").value,
      { lines, picks } = await api("extract", { text });
    if (text !== $("notice").value) throw Error("Notice changed. Run again.");
    $("status").textContent =
      picks.filter(Boolean).length +
      " of " +
      lines.length +
      " dates matched the source. Check each one.";
    lines.forEach((line, i) => draft(line, picks[i]));
  } finally {
    $("run").disabled = false;
  }
};
$("download").onclick = () => {
  const a = make("a");
  a.href = URL.createObjectURL(
    new Blob([$("comments").value], { type: "text/plain" }),
  );
  a.download = "daybook-feedback.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("notice").oninput = () => {
  $("review").replaceChildren();
  $("status").textContent = "";
};
window.onunhandledrejection = (e) => {
  $("status").textContent = e.reason.message;
};
render(await api("view"));
