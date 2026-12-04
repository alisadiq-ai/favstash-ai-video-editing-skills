#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { atomicManifest, events, isWithin, LOG, stages, validate, VERSION } from "../lib/contract.mjs";
import { declared, directories, hub, manifestAt, readSmall, readWorkspace, safeFile, scan, summarize } from "../lib/workspace.mjs";

const execute = promisify(execFile);
const help = `FavStash Studio
  init [--name <name>]
  library <folder> [--label <name>] [--brand <id>]   show an existing folder, read-only
  brand <id> --name <name> [--match <words>]
  new <title> [--brand <id>] [--project <id>] [--agent <claude-code|codex> --session <id>]
  stage <stage> --edit <path> [--progress <0–1>] [--note <text>]
  log <event> --edit <path> [--note <text>]
  select <file> --edit <path>
  scan [--root <path> ...] [--names-only | --sizes]
  check --edit <path>
  summary [--json]                                    counts only: in progress, review, ready, scheduled, posted
  open [--port <number>]
  demo [--port <number>]

Use --workspace <path> when running from the skills checkout.
Scan, check and library folders are read-only. Demo uses a temporary synthetic workspace.
Stages: ${stages.join(", ")}`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    workspace: { type: "string" }, name: { type: "string" }, brand: { type: "string" },
    project: { type: "string" }, agent: { type: "string" }, session: { type: "string" }, edit: { type: "string" }, progress: { type: "string" },
    note: { type: "string" }, root: { type: "string", multiple: true }, port: { type: "string" },
    "names-only": { type: "boolean" }, sizes: { type: "boolean" }, help: { type: "boolean", short: "h" },
    label: { type: "string" }, match: { type: "string" }, color: { type: "string" }, json: { type: "boolean" },
  },
});
const [command, operand, extra] = positionals;

// Managed reels live in the workspace's edits directory or in a brand's own edits folder.
async function editRoots(workspace) {
  const roots = [path.join(hub(workspace), "edits")];
  for (const entry of await directories(path.join(workspace, "brands"))) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const root = await fs.realpath(path.join(workspace, "brands", entry.name, "edits")).catch(() => null);
    if (root) roots.push(root);
  }
  return roots;
}

async function editPath(workspace) {
  const edit = await fs.realpath(path.resolve(workspace, values.edit ?? process.cwd()));
  if (!(await editRoots(workspace)).some(root => edit !== root && isWithin(root, edit))) {
    throw new Error("Use a managed reel from the workspace’s edits directory or a brand’s edits folder");
  }
  return edit;
}

const brandFolder = (workspace, id) => fs.lstat(path.join(workspace, "brands", id, "studio.json")).then(info => info.isFile(), () => false);

async function update(workspace) {
  const edit = await editPath(workspace);
  const file = manifestAt(edit);
  const lock = path.join(edit, ".studio-write.lock");
  // Lock cooperating CLI writers; an agent writing its own sidecar should finish before using the CLI.
  const original = await readSmall(file);
  const current = JSON.parse(original);
  if (current.kind !== "reel" || validate(current).length) throw new Error("This folder has no valid reel manifest");
  const owner = await fs.open(lock, "wx", 0o600);
  try {
    if (original !== await readSmall(file)) throw new Error("Reel metadata changed. Read it and retry.");
    const now = new Date().toISOString();
    const next = { ...current, updatedAt: now };
    const entry = { t: now, note: values.note };
    if (command === "stage") {
      if (!stages.includes(operand)) throw new Error("Choose a valid stage");
      next.stage = operand;
      next.progress = values.progress !== undefined ? Number(values.progress) : operand === current.stage ? current.progress : 0;
      if (values.note !== undefined) next.note = values.note;
      entry.event = operand === current.stage ? "progress" : "stage";
      entry.stage = next.stage;
      entry.progress = next.progress;
    } else if (command === "select") {
      if (!operand) throw new Error("Specify the export relative to the reel");
      const target = await safeFile(edit, operand);
      if (!target?.info.isFile()) throw new Error("Select an existing regular file inside the reel");
      next.final = operand;
      entry.event = "version";
    } else {
      if (!events.includes(operand)) throw new Error(`Choose an event: ${events.join(", ")}`);
      entry.event = operand;
    }
    const log = path.join(edit, LOG);
    if (command !== "log") await atomicManifest(file, next);
    const { constants } = await import("node:fs");
    const handle = await fs.open(log, constants.O_APPEND | constants.O_WRONLY | constants.O_CREAT | (constants.O_NOFOLLOW ?? 0), 0o600);
    try {
      await handle.appendFile(JSON.stringify(entry) + "\n");
    } finally {
      await handle.close();
    }
    console.log(file);
  } finally {
    await owner.close();
    await fs.unlink(lock);
  }
}

async function main() {
  if (values.help || !command) return console.log(help);
  if (extra) throw new Error("Pass the command's title or path as one quoted argument");
  const workspace = await fs.realpath(path.resolve(values.workspace ?? process.cwd()));
  if (command === "init") {
    await fs.mkdir(hub(workspace), { recursive: true });
    if (await fs.realpath(hub(workspace)) !== hub(workspace)) throw new Error("Workspace state cannot be a symlink");
    const file = manifestAt(hub(workspace));
    const initial = { schema: VERSION, kind: "workspace", name: values.name ?? "Edit bay", roots: ["."], brands: [],
      disk: { minFreeGB: 12 }, queue: { lockDir: null }, port: 4800 };
    try {
      await atomicManifest(file, initial, { create: true });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      await readWorkspace(workspace);
    }
    return console.log(file);
  }
  if (command === "library" || command === "brand") {
    // Both only edit Studio's own settings file; the folders they point at are never written.
    const file = manifestAt(hub(workspace));
    const settings = await readWorkspace(workspace);
    if (command === "library") {
      if (!operand) throw new Error("Give the folder to show, for example: library ~/Videos/old-edits");
      const folder = await fs.realpath(path.resolve(operand));
      if (!(await fs.stat(folder)).isDirectory()) throw new Error("That path is not a folder");
      const entries = (settings.library ?? []).filter(item => path.resolve(workspace, item.path) !== folder);
      settings.library = [...entries, { path: folder, label: values.label ?? path.basename(folder), ...(values.brand ? { brand: values.brand } : {}) }];
    } else {
      if (!operand || !values.name) throw new Error("Use: brand <id> --name <name> [--match \"word, other\"]");
      const match = values.match?.split(",").map(word => word.trim().toLowerCase()).filter(Boolean);
      const brand = { ...settings.brands.find(item => item.id === operand), id: operand, name: values.name };
      if (match?.length) brand.match = match;
      if (values.color) brand.color = values.color;
      settings.brands = [...settings.brands.filter(item => item.id !== operand), brand];
    }
    await fs.mkdir(hub(workspace), { recursive: true });
    await atomicManifest(file, settings);
    return console.log(file);
  }
  if (command === "new") {
    if (!operand?.trim()) throw new Error("Give the reel a title");
    const script = fileURLToPath(new URL("../../skills/3-editing/edit-video/scripts/new-edit.mjs", import.meta.url));
    // The standalone skill allocates an exclusive run directory: in the brand's folder when
    // the brand has one, otherwise in the workspace's own edits directory.
    if (values.brand === undefined || !(await brandFolder(workspace, values.brand))) {
      const root = path.join(hub(workspace), "edits");
      await fs.mkdir(root, { recursive: true });
      if (await fs.realpath(root) !== root) throw new Error("Managed edits cannot be a symlink");
    }
    const args = [script, "--workspace", workspace, "--slug", operand];
    if (values.brand !== undefined) args.push("--brand", values.brand);
    if (values.project !== undefined) args.push("--project", values.project);
    if (values.agent !== undefined) args.push("--agent", values.agent);
    if (values.session !== undefined) args.push("--session", values.session);
    const { stdout } = await execute(process.execPath, args);
    const edit = stdout.trim();
    return console.log(edit);
  }
  if (["stage", "log", "select"].includes(command)) return update(workspace);
  if (command === "scan") {
    if (values["names-only"] && values.sizes) throw new Error("Choose --names-only or --sizes");
    return console.log(JSON.stringify(await scan(workspace, {
      roots: values.root, survey: true, namesOnly: values["names-only"], sizes: values.sizes,
    }), null, 2));
  }
  if (command === "summary") {
    // Read-only. A folder without Studio settings has no managed reels, so it is not walked at all.
    const initialized = await fs.lstat(manifestAt(hub(workspace))).then(info => info.isFile(), () => false);
    const counts = initialized ? summarize((await scan(workspace)).reels) : summarize([]);
    if (values.json) return console.log(JSON.stringify({ schema: VERSION, initialized, ...counts }));
    return console.log(initialized
      ? `${counts.live} in progress · ${counts.review} to review · ${counts.ready} ready to post · ${counts.scheduled} scheduled · ${counts.posted} posted`
      : "No FavStash Studio in this folder yet. Run: init");
  }
  if (command === "check") {
    const edit = await fs.realpath(path.resolve(workspace, values.edit ?? process.cwd()));
    const data = JSON.parse(await readSmall(manifestAt(edit)));
    if (data.kind !== "reel" || validate(data).length) throw new Error("This folder has no valid reel manifest");
    const paths = declared(data);
    const uncovered = [];
    async function inspect(directory) {
      for (const entry of await directories(directory)) {
        if ([LOG, "studio.json"].includes(entry.name)) continue;
        const file = path.join(directory, entry.name);
        const relative = path.relative(edit, file);
        if (paths.some(item => isWithin(path.resolve(edit, item), file))) continue;
        if (entry.isDirectory() && paths.some(item => isWithin(file, path.resolve(edit, item)))) {
          await inspect(file);
        } else {
          uncovered.push(relative);
        }
      }
    }
    await inspect(edit);
    return console.log(JSON.stringify({ edit, uncovered }, null, 2));
  }
  if (command === "open" || command === "demo") {
    const { openStudio } = await import("../server/server.mjs");
    const { createDemo, driveDemo } = await import("../lib/demo.mjs");
    const target = command === "demo" ? await createDemo() : workspace;
    const settings = await readWorkspace(target);
    const port = values.port === undefined ? settings.port ?? 4800 : Number(values.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Port must be 1–65535");
    let app;
    // Without an explicit --port, step past a port that is already taken (another studio, say).
    const tries = values.port === undefined ? 10 : 1;
    for (let attempt = 0; !app; attempt += 1) {
      try {
        app = await openStudio({ workspace: target, port: port + attempt, demo: command === "demo" });
      } catch (error) {
        if (error.code === "EADDRINUSE" && attempt + 1 < tries) continue;
        if (command === "demo") await fs.rm(target, { recursive: true, force: true });
        throw error.code === "EADDRINUSE" ? new Error(`Port ${port + attempt} is already in use. Pick another with --port`) : error;
      }
    }
    const stopDemo = command === "demo" ? driveDemo(target) : null;
    for (const signal of ["SIGINT", "SIGTERM"]) {
      process.once(signal, async () => {
        stopDemo?.();
        await app.close();
        if (command === "demo") await fs.rm(target, { recursive: true, force: true });
      });
    }
    console.log(`FavStash Studio · ${app.url}`);
    return;
  }
  throw new Error(`Unknown Studio command: ${command}\n${help}`);
}

try {
  await main();
} catch (error) {
  console.error(`Studio: ${error.message}`);
  process.exitCode = 1;
}
