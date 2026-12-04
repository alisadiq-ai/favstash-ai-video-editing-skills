#!/usr/bin/env node
// Keeps a creator's private names out of public commits to the studio. The terms come from
// the creator's own brands/ folder (never from this repository): each brand's id, name and
// channel handles, plus brands/*/private-patterns.txt ("!term" there exempts an automatic term). Runs as the studio's pre-commit and
// pre-push hook once `brand init` turns it on; with no brands/ folder it has nothing to do.
//   --staged   what `git commit` is about to record (default)
//   --push     the commits `git push` is about to send (reads the hook's stdin)
//   --all      every tracked file, for a one-off audit
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";

const root = spawnSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).stdout.trim() || process.cwd();
const brands = path.join(root, "brands");
const git = (...args) => spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 }).stdout ?? "";
const mode = process.argv.includes("--push") ? "push" : process.argv.includes("--all") ? "all" : "staged";

async function terms() {
  const found = [];
  const allowed = new Set();
  const add = (value, source) => {
    const text = String(value ?? "").trim().replace(/^[a-z]+:/, "").replace(/^@/, "");
    if (text.length < 4) return;
    // Whole words only, so a brand called "Main" doesn't flag "maintain"; "@handle" and "handle.com" still match.
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu");
    found.push({ text, source, test: line => pattern.test(line) });
  };
  let entries = [];
  try {
    entries = await fs.readdir(brands, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of entries.filter(item => item.isDirectory() && !item.name.startsWith("."))) {
    const folder = path.join(brands, entry.name);
    try {
      const brand = JSON.parse(await fs.readFile(path.join(folder, "studio.json"), "utf8"));
      const source = `brands/${entry.name}/studio.json`;
      add(brand.id, source);
      add(brand.name, source);
      add(brand.favstash?.teamId, source);
      for (const channel of brand.favstash?.channels ?? []) add(channel, source);
    } catch { /* _house and folders without a manifest only add their pattern file. */ }
    let lines = [];
    try {
      lines = (await fs.readFile(path.join(folder, "private-patterns.txt"), "utf8")).split(/\r?\n/);
    } catch {
      continue;
    }
    const source = `brands/${entry.name}/private-patterns.txt`;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      if (line.startsWith("!")) {
        allowed.add(line.slice(1).trim().toLowerCase());
        continue;
      }
      const regex = /^\/(.+)\/$/.exec(line);
      if (regex) {
        const pattern = new RegExp(regex[1], "i");
        found.push({ text: line, source, test: text => pattern.test(text) });
      } else {
        add(line, source);
      }
    }
  }
  return found.filter(term => !allowed.has(term.text.toLowerCase()));
}

// [file, line number or "message", text] for everything about to become public.
async function candidates() {
  if (mode === "all") {
    const lines = [];
    for (const file of git("ls-files", "-z").split("\0").filter(Boolean)) {
      const full = path.join(root, file);
      const info = await fs.lstat(full).catch(() => null);
      if (!info?.isFile() || info.size > 2 * 1024 * 1024) continue;
      const text = await fs.readFile(full, "utf8");
      if (text.includes("\0")) continue;
      text.split(/\r?\n/).forEach((line, index) => lines.push([file, index + 1, line]));
    }
    return lines;
  }
  const patches = [];
  const messages = [];
  if (mode === "staged") {
    patches.push(git("diff", "--cached", "-U0", "--no-color", "--no-ext-diff"));
  } else {
    const input = await new Promise(resolve => {
      let data = "";
      process.stdin.on("data", chunk => { data += chunk; }).on("end", () => resolve(data));
    });
    for (const line of input.split("\n").filter(Boolean)) {
      const [, local, , remote] = line.split(" ");
      if (!local || /^0+$/.test(local)) continue;
      const range = /^0+$/.test(remote ?? "") ? [local, "--not", "--remotes"] : [`${remote}..${local}`];
      patches.push(git("log", "-p", "-U0", "--no-color", "--no-ext-diff", "--format=", ...range));
      messages.push(...git("log", "--format=%h%x00%B%x01", ...range).split("\x01").map(item => item.trim()).filter(Boolean));
    }
  }
  const lines = [];
  for (const patch of patches) {
    let file = null;
    let number = 0;
    for (const line of patch.split("\n")) {
      if (line.startsWith("+++ ")) file = line.replace(/^\+\+\+ (b\/)?/, "");
      else if (line.startsWith("@@")) number = Number(/\+(\d+)/.exec(line)?.[1] ?? 0);
      else if (line.startsWith("+") && file) lines.push([file, number++, line.slice(1)]);
    }
  }
  for (const message of messages) {
    const [hash, body = ""] = message.split("\0");
    body.split("\n").forEach(line => lines.push([`commit ${hash}`, "message", line]));
  }
  return lines;
}

const guarded = await terms();
if (!guarded.length) process.exit(0);
const hits = [];
for (const [file, line, text] of await candidates()) {
  if (file.startsWith("brands/")) continue;
  for (const term of guarded) if (term.test(text)) hits.push(`  ${file}:${line}  "${term.text}" (from ${term.source})`);
}
if (hits.length) {
  console.error([`Leak guard: ${hits.length} private term(s) would become public:`, ...hits.slice(0, 40),
    hits.length > 40 ? `  …and ${hits.length - 40} more` : "",
    "Move brand-specific material to brands/, or write it generically.",
    "A false alarm? Exempt it with a \"!term\" line in brands/_house/private-patterns.txt."].filter(Boolean).join("\n"));
  process.exit(1);
}
