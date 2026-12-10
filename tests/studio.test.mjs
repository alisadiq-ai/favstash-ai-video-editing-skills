import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { atomicManifest, validate, VERSION } from "../studio/lib/contract.mjs";
import { hub, manifestAt, scan, storagePlan } from "../studio/lib/workspace.mjs";
import { openStudio } from "../studio/server/server.mjs";
import { usage } from "../studio/server/telemetry.mjs";

const execute = promisify(execFile);
const cli = fileURLToPath(new URL("../studio/bin/studio.mjs", import.meta.url));
const time = "2026-11-27T09:45:00.000Z";
const reel = { schema: VERSION, kind: "reel", id: "first-reel", title: "First reel", progress: 0.2, stage: "edit", updatedAt: time };

async function directory(context) {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "studio-test-")));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  return root;
}

test("contract accepts layered manifests and rejects unsafe or malformed fields", () => {
  for (const value of [
    { schema: VERSION, kind: "workspace", name: "Workspace", roots: ["."], brands: [{ id: "art", name: "Art" }] },
    { schema: VERSION, kind: "brand", id: "art", name: "Art" },
    { schema: VERSION, kind: "project", id: "series", title: "Series", status: "active", updatedAt: time },
    { ...reel, final: null, versions: [{ file: "exports/a.mp4" }] },
  ]) assert.deepEqual(validate(value), []);
  assert.deepEqual(validate({ ...reel, stage: "cutting", progress: 2, final: "../escape", updatedAt: "yesterday" }).sort(),
    ["$.final", "$.progress", "$.stage", "$.updatedAt"]);
  for (const final of ["/private/video.mp4", "C:\\Users\\file.mp4", "a/../file", "./"]) {
    assert.deepEqual(validate({ ...reel, final }), ["$.final"]);
  }
});

test("scanner inherits brand and project, preserves last valid metadata, and leaves old folders alone", async context => {
  const root = await directory(context);
  const brand = path.join(root, "my odd folder");
  const project = path.join(brand, "a pretty long series folder");
  const edit = path.join(project, "first");
  const legacy = path.join(root, "favstash free form");
  await fs.mkdir(edit, { recursive: true });
  await fs.mkdir(path.join(legacy, "exports"), { recursive: true });
  await fs.writeFile(path.join(legacy, "edit.json"), '{"status":"editing"}');
  await atomicManifest(manifestAt(brand), { schema: VERSION, kind: "brand", id: "art", name: "Art" });
  await atomicManifest(manifestAt(project), { schema: VERSION, kind: "project", id: "series", title: "Series", status: "active", updatedAt: time });
  await atomicManifest(manifestAt(edit), reel);
  await fs.mkdir(hub(root));
  await atomicManifest(manifestAt(hub(root)), { schema: VERSION, kind: "workspace", name: "Test", roots: ["."],
    brands: [{ id: "favstash", name: "FavStash" }] });
  const cache = new Map();
  const first = await scan(root, { survey: true, cache });
  assert.equal(first.reels[0].brand, "art");
  assert.equal(first.reels[0].project, "series");
  assert.equal(first.unmanaged[0].brand, "favstash");
  assert.deepEqual((await fs.readdir(legacy)).sort(), ["edit.json", "exports"]);
  await fs.writeFile(manifestAt(edit), "{");
  const second = await scan(root, { cache });
  assert.equal(second.faults.length, 1);
  assert.equal(second.reels[0].title, reel.title);
  await fs.unlink(manifestAt(edit));
  assert.deepEqual((await scan(root, { cache })).reels, []);
});

test("exclusive setup and CLI updates keep old edits untouched", async context => {
  const root = await directory(context);
  const command = async (...args) => (await execute(process.execPath, [cli, ...args, "--workspace", root])).stdout.trim();
  const settings = await command("init", "--name", "Original");
  await command("init", "--name", "Replacement");
  assert.equal(JSON.parse(await fs.readFile(settings)).name, "Original");
  await assert.rejects(atomicManifest(settings, JSON.parse(await fs.readFile(settings)), { create: true }), { code: "EEXIST" });
  const generated = await command("new", "My first edit", "--brand", "art", "--project", "series", "--agent", "codex", "--session", "session-demo");
  assert.equal(path.dirname(generated), path.join(hub(root), "edits"));
  assert.deepEqual(validate(JSON.parse(await fs.readFile(manifestAt(generated)))), []);
  const fresh = JSON.parse(await fs.readFile(manifestAt(generated)));
  assert.deepEqual(fresh.agent, { app: "codex", session: "session-demo" });
  assert.equal(fresh.title, "My first edit");
  assert.equal(fresh.stage, "brief");
  await command("stage", "render", "--edit", generated, "--progress", "0.6", "--note", "Rendering preview");
  assert.equal(JSON.parse(await fs.readFile(manifestAt(generated))).progress, 0.6);
  assert.equal((await fs.readdir(generated)).filter(file => file.endsWith(".tmp")).length, 0);
  const legacy = path.join(hub(root), "edits", "historical");
  await fs.mkdir(legacy);
  await fs.writeFile(path.join(legacy, "edit.json"), "{}");
  await assert.rejects(command("stage", "ready", "--edit", legacy));
  assert.deepEqual(await fs.readdir(legacy), ["edit.json"]);
  await assert.rejects(command("scan", "--write"));
});

test("storage dry run counts files once and protects keep paths and preview assets", async context => {
  const root = await directory(context);
  await fs.mkdir(path.join(root, "work"));
  await fs.writeFile(path.join(root, "work", "take.txt"), "take");
  await fs.writeFile(path.join(root, "work", "preview.mp4"), "preview");
  await fs.writeFile(path.join(root, "work", "scratch.txt"), "scratchfile");
  await fs.symlink(path.join(root, "work"), path.join(root, "work", "shortcut"), process.platform === "win32" ? "junction" : "dir");
  const rows = await storagePlan([{ ...reel, directory: root, final: "work/preview.mp4",
    storage: { keep: ["work/take.txt"], clearable: ["work/", "work/scratch.txt"] }, favstash: { status: "posted" } }]);
  assert.equal(rows.reduce((sum, row) => sum + row.bytes, 0), 22);
  assert.equal(rows.reduce((sum, row) => sum + row.eligible, 0), 11);
  assert.equal(await fs.readFile(path.join(root, "work", "scratch.txt"), "utf8"), "scratchfile");
});

test("event stream updates after an atomic write and serves byte ranges for declared media", { timeout: 8000 }, async context => {
  const root = await directory(context);
  const edit = path.join(root, "new reel");
  await fs.mkdir(edit);
  await atomicManifest(manifestAt(edit), { ...reel, final: "preview.mp4" });
  await fs.writeFile(path.join(edit, "preview.mp4"), "0123456789");
  await fs.writeFile(path.join(edit, "undeclared.mp4"), "hello");
  const server = await openStudio({ workspace: root, port: 0, demo: true });
  context.after(() => server.close());
  const response = await fetch(`${server.url}/events`, { signal: AbortSignal.timeout(6000) });
  const reader = response.body.getReader();
  const readEvent = async () => {
    const next = await reader.read();
    const line = Buffer.from(next.value).toString().split("\n").find(value => value.startsWith("data: "));
    return JSON.parse(line.slice(6));
  };
  const initial = await readEvent();
  assert.equal(initial.reels[0].progress, 0.2);
  await atomicManifest(manifestAt(edit), { ...reel, final: "preview.mp4", progress: 0.8 });
  let next;
  do { next = await readEvent(); } while (next.reels[0].progress !== 0.8);
  await reader.cancel();
  const makeUrl = file => `${server.url}/media?${new URLSearchParams({ reel: next.reels[0].key, file })}`;
  const partial = await fetch(makeUrl("preview.mp4"), { headers: { Range: "bytes=2-4" } });
  assert.equal(partial.status, 206);
  assert.equal(await partial.text(), "234");
  assert.equal((await fetch(makeUrl("undeclared.mp4"))).status, 404);
});

test("agent usage counts local session events once and omits messages", async context => {
  const home = await directory(context);
  const claude = path.join(home, ".claude", "projects", "project");
  const codex = path.join(home, ".codex", "sessions", "2026", "11", "27");
  await fs.mkdir(claude, { recursive: true });
  await fs.mkdir(codex, { recursive: true });
  const records = values => values.map(value => JSON.stringify(value)).join("\n") + "\n";
  const assistant = { timestamp: time, message: { id: "msg1", content: "private string", usage: { output_tokens: 12, cache_read_input_tokens: 17 } } };
  await fs.writeFile(path.join(claude, "claude-session.jsonl"), records([assistant, assistant]));
  const codexUsage = { timestamp: time, payload: { type: "token_count", info: {
    last_token_usage: { output_tokens: 3, cached_input_tokens: 4 }, total_token_usage: { total_tokens: 100 },
  } } };
  await fs.writeFile(path.join(codex, "rollout.jsonl"), records([
    { type: "session_meta", payload: { id: "codex-session" } }, codexUsage, codexUsage,
  ]));
  const result = await usage({ home, now: Date.parse(time) });
  assert.deepEqual(result.byAgent["claude-code"], { output: 12, cached: 17, replies: 1 });
  assert.deepEqual(result.sessions["codex:codex-session"], { output: 3, cached: 4, replies: 1 });
  assert.equal(JSON.stringify(result).includes("private string"), false);
});

test("library shows old folders read-only with brand, project, poster and stage", async context => {
  const { library } = await import("../studio/lib/library.mjs");
  const root = await directory(context);
  const batch = path.join(root, "26-11", "26-11-18-launch-batch");
  const nested = path.join(batch, "d1-first-reel");
  await fs.mkdir(path.join(nested, "exports"), { recursive: true });
  await fs.mkdir(path.join(nested, "previews"), { recursive: true });
  await fs.mkdir(path.join(batch, "reports", "publishing"), { recursive: true });
  await fs.writeFile(path.join(batch, "edit.json"), '{"status":"working"}');
  await fs.writeFile(path.join(nested, "exports", "final.mp4"), "video");
  await fs.writeFile(path.join(nested, "previews", "poster.jpg"), "jpg");
  await fs.writeFile(path.join(nested, "README.md"), "# Client ghosted my quote\n");
  const before = JSON.stringify(await fs.readdir(nested, { recursive: true }));
  const settings = { brands: [{ id: "guy", name: "Guy", match: ["launch"] }], library: [{ path: root, label: "Old edits" }] };
  const found = await library(root, settings);
  const reel = found.reels.find(item => item.directory === nested);
  assert.equal(reel.readOnly, true);
  assert.equal(reel.title, "Client ghosted my quote");
  assert.equal(reel.brand, "guy");
  assert.equal(reel.poster, "previews/poster.jpg");
  assert.equal(reel.final, "exports/final.mp4");
  assert.equal(found.projects.length, 1);
  assert.equal(reel.project, found.projects[0].id);
  assert.equal(JSON.stringify(await fs.readdir(nested, { recursive: true })), before);
});

test("library finds finished files in final/ or out/, and loose in a dated run folder", async context => {
  const { library } = await import("../studio/lib/library.mjs");
  const root = await directory(context);
  const month = path.join(root, "26-10-october");
  const put = async (file, text = "media") => {
    await fs.mkdir(path.dirname(path.join(month, file)), { recursive: true });
    await fs.writeFile(path.join(month, file), text);
  };
  await put("26-10-28-launch-post/final/post.mp4");
  await put("26-10-29-carousel/out/slide-1.png");
  await put("26-11-04-demo-clip/demo.mp4");
  await put("26-11-05-research-only/analysis/notes.md", "# notes\n");
  await put("26-11-06-batch/a/exports/a.mp4");
  await put("26-11-06-batch/refs/look.jpg");
  const found = await library(root, { library: [{ path: root, label: "Old edits" }] });
  const reels = Object.fromEntries(found.reels.map(reel => [path.relative(month, reel.directory), reel]));
  assert.deepEqual(Object.keys(reels).sort(),
    ["26-10-28-launch-post", "26-10-29-carousel", "26-11-04-demo-clip", path.join("26-11-06-batch", "a")],
    "research notes and an undated folder of references are not reels");
  assert.equal(reels["26-10-28-launch-post"].final, "final/post.mp4");
  assert.equal(reels["26-10-29-carousel"].poster, "out/slide-1.png");
  assert.equal(reels["26-11-04-demo-clip"].final, "demo.mp4");
});

test("summary prints counts only and skips the pack checkout and Studio's caches", async context => {
  const root = await directory(context);
  const command = async (...args) => (await execute(process.execPath, [cli, ...args, "--workspace", root])).stdout.trim();
  assert.deepEqual(JSON.parse(await command("summary", "--json")),
    { schema: VERSION, initialized: false, live: 0, review: 0, ready: 0, scheduled: 0, posted: 0 });
  assert.equal(await fs.stat(hub(root)).catch(() => null), null);
  await command("init");
  const stagesSeen = { edit: 2, review: 1, ready: 1, scheduled: 1, posted: 1, archived: 1 };
  let count = 0;
  for (const [stage, total] of Object.entries(stagesSeen)) {
    for (let i = 0; i < total; i += 1) {
      const folder = path.join(hub(root), "edits", `reel-${count}`);
      await fs.mkdir(folder, { recursive: true });
      await atomicManifest(manifestAt(folder), { ...reel, id: `reel-${count++}`, stage });
    }
  }
  // A ready reel FavStash already scheduled counts as scheduled, not ready.
  const handed = path.join(hub(root), "edits", "handed-over");
  await fs.mkdir(handed);
  await atomicManifest(manifestAt(handed), { ...reel, id: "handed-over", stage: "ready", favstash: { status: "scheduled" } });
  // Reels inside the pack's own checkout or Studio's caches are not the creator's.
  for (const folder of ["skills-source/examples/sample", "runtime/sample", "cache/sample", "setup-check/sample"]) {
    const inside = path.join(hub(root), folder);
    await fs.mkdir(inside, { recursive: true });
    await atomicManifest(manifestAt(inside), { ...reel, id: folder.replace(/\W/g, "-") });
  }
  const summary = JSON.parse(await command("summary", "--json"));
  assert.deepEqual(summary, { schema: VERSION, initialized: true, live: 2, review: 1, ready: 1, scheduled: 2, posted: 1 });
  assert.match(await command("summary"), /^2 in progress · 1 to review · 1 ready to post · 2 scheduled · 1 posted$/);
  assert.equal((await scan(root)).reels.length, 8);
});
