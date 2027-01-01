import http from "node:http";
import { readFileSync, existsSync, writeFileSync, renameSync } from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { todayIn } from "./core.js";
import { review, confirm, plan } from "./planning.js";

const file = process.env.DAYBOOK_FILE ?? "daybook.json";
const tz = process.env.DAYBOOK_TZ ?? "Asia/Hong_Kong";
const host = "127.0.0.1:" + Number(process.env.PORT || 4181);
const html = readFileSync(new URL("../index.html", import.meta.url));
const state = () =>
  existsSync(file) ? readFileSync(file, "utf8") : '{"tasks":[],"imported":[]}';
const version = (s) => createHash("sha256").update(s).digest("hex");
let busy = false;
function extract(lines) {
  if (busy) throw Error("Another extraction is running.");
  busy = true;
  return new Promise((resolve, reject) => {
    const p = execFile(
      process.env.PYTHON || "python3",
      [fileURLToPath(new URL("../extract.py", import.meta.url))],
      { timeout: 180000 },
      (err, stdout) => {
        busy = false;
        if (err)
          return reject(
            Error("Model unavailable. Check Python setup or use the CLI."),
          );
        try {
          const guesses = JSON.parse(stdout);
          resolve(lines.map((line, i) => review(line, guesses[i])));
        } catch {
          reject(Error("Unreadable prediction. Review manually."));
        }
      },
    );
    p.stdin.on("error", () => {});
    p.stdin.end(JSON.stringify(lines));
  });
}
http
  .createServer(async (req, res) => {
    const json = (x) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(x));
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; img-src data:; script-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    );
    if (req.headers.host !== host) {
      res.writeHead(403).end();
      return;
    }
    if (req.url === "/ui.js" && req.method === "GET") {
      res.setHeader("Content-Type", "text/javascript");
      res.end(readFileSync(new URL("./ui.js", import.meta.url)));
      return;
    }
    if (req.url === "/" && req.method === "GET") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(html);
      return;
    }
    if (
      req.method !== "POST" ||
      req.headers.origin !== "http://" + host ||
      req.headers["content-type"] !== "application/json"
    ) {
      res.writeHead(403).end();
      return;
    }
    try {
      let body = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        body += part;
        if (body.length > 12000) throw Error("Shorten this notice.");
      }
      const input = JSON.parse(body);
      if (req.url === "/extract") {
        const lines = input.text
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (
          !lines.length ||
          lines.length > 6 ||
          lines.some((l) => l.length > 300)
        )
          throw Error("Use 1–6 short lines, up to 300 characters each.");
        json({ lines, picks: await extract(lines) });
        return;
      }
      if (!["/view", "/save", "/done"].includes(req.url))
        throw Error("Unknown request.");
      const prior = state(),
        data = JSON.parse(prior),
        today = todayIn(tz);
      if (!Array.isArray(data.tasks)) throw Error("Invalid task file.");
      const view = req.url === "/view";
      if (!view && input.version !== version(prior))
        throw Error("Data changed. Reload before saving.");
      if (req.url === "/done") {
        const match = data.tasks.filter((t) => t.id === input.id && !t.done);
        if (match.length !== 1) throw Error("Task missing or ambiguous.");
        match[0].done = true;
      }
      const updated = req.url === "/save" ? confirm(data, input.task) : data;
      const week = plan(updated.tasks, today, input.minutes);
      const raw = view ? prior : JSON.stringify(updated, null, 2);
      if (!view) {
        const tmp = file + "." + randomUUID() + ".tmp";
        writeFileSync(tmp, raw, { flag: "wx", mode: 0o600 });
        renameSync(tmp, file);
      }
      json({
        week,
        today,
        tz,
        version: version(raw),
        tasks: updated.tasks.filter((t) => !t.done),
      });
    } catch (err) {
      res.statusCode = 400;
      json({ error: err.message });
    }
  })
  .listen(Number(host.split(":")[1]), "127.0.0.1", () =>
    console.log("http://" + host),
  );
