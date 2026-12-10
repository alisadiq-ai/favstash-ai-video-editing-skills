import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { isWithin, LOG, MANIFEST, validate, VERSION } from "./contract.mjs";
import { matchBrand } from "./library.mjs";

export const hub = workspace => path.join(workspace, ".favstash-studio");
export const manifestAt = directory => path.join(directory, MANIFEST);
const ignored = new Set([".git", ".dev-private", "node_modules", ".venv"]);
const internal = new Set(["assets", "audio", "exports", "hf", "input", "previews", "references", "renders", "runtime", "work"]);
// Studio's own folders inside the workspace: the pack checkout, its runtime, caches and the
// setup smoke test. Reels live in `.favstash-studio/edits` or a brand's `brands/<id>/edits`.
const hubInternal = new Set(["skills-source", "runtime", "cache", "setup-check"]);
const skipped = (parent, name) => ignored.has(name) || (path.basename(parent) === ".favstash-studio" && hubInternal.has(name));
const keyFor = value => createHash("sha256").update(value).digest("hex").slice(0, 24);

export async function directories(directory) {
  try {
    return await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (["ENOENT", "EACCES", "EPERM", "ENOTDIR"].includes(error.code)) return [];
    throw error;
  }
}

export async function readSmall(file, limit = 512 * 1024) {
  const info = await fs.lstat(file);
  if (!info.isFile() || info.size > limit) throw new Error("Expected a small regular file");
  return fs.readFile(file, "utf8");
}

export async function readWorkspace(directory) {
  try {
    const settingsFile = manifestAt(hub(directory));
    if (await fs.realpath(settingsFile) !== settingsFile) throw new Error("workspace metadata is a symlink");
    const value = JSON.parse(await readSmall(settingsFile));
    if (value.kind !== "workspace" || validate(value).length) throw new Error("invalid workspace metadata");
    return value;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return { schema: VERSION, kind: "workspace", name: "Edit bay", roots: ["."], brands: [], port: 4800 };
  }
}

async function visit(root, action, seen, survey, depth, onFault) {
  let canonical;
  try {
    canonical = await fs.realpath(root);
  } catch (error) {
    if (["ENOENT", "EACCES", "EPERM"].includes(error.code)) return;
    throw error;
  }
  if (seen.has(canonical)) return;
  seen.add(canonical);
  let entries;
  try {
    entries = await fs.readdir(canonical, { withFileTypes: true });
  } catch (error) {
    if (!["ENOENT", "EACCES", "EPERM", "ENOTDIR"].includes(error.code)) throw error;
    onFault(canonical, error.code);
    return;
  }
  await action(canonical, entries);
  if (depth === 0) return;
  for (const entry of entries) {
    if (!entry.isDirectory() || skipped(canonical, entry.name)) continue;
    if (internal.has(entry.name)) continue;
    await visit(path.join(canonical, entry.name), action, seen, survey, depth - 1, onFault);
  }
}

async function activity(directory) {
  const file = path.join(directory, LOG);
  let handle;
  try {
    if (!(await fs.lstat(file)).isFile()) return [];
    handle = await fs.open(file);
    const { size } = await handle.stat();
    const start = Math.max(0, size - 65536);
    const buffer = Buffer.alloc(size - start);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, start);
    return buffer.toString("utf8", 0, bytesRead).split("\n").slice(start ? 1 : 0).flatMap(line => {
      try {
        const entry = JSON.parse(line);
        return entry && typeof entry === "object" && typeof entry.t === "string" && typeof entry.event === "string"
          ? [{ t: entry.t, event: entry.event, note: typeof entry.note === "string" ? entry.note.slice(0, 500) : undefined }]
          : [];
      } catch {
        return [];
      }
    }).slice(-30);
  } catch {
    return [];
  } finally {
    await handle?.close();
  }
}

function nearest(records, directory, kind) {
  for (let current = path.dirname(directory); current !== path.dirname(current); current = path.dirname(current)) {
    const record = records.get(current)?.data;
    if (record?.kind === kind) return record.id;
    if (kind === "brand" && record?.brand) return record.brand;
  }
  return undefined;
}

async function surveyFolder(directory, entries, brands = []) {
  const names = new Set(entries.map(entry => entry.name));
  const slug = path.basename(directory);
  const hasEdit = names.has("edit.json") || names.has("exports") || names.has("hf");
  const name = slug.toLowerCase();
  if (!hasEdit) return null;
  const parent = path.basename(path.dirname(directory)).toLowerCase();
  const brand = matchBrand(`${name} ${parent}`, brands);
  let stage = names.has("exports") ? "review" : names.has("hf") || names.has("work") ? "edit" : "brief";
  const scheduling = await safeFile(directory, path.join("reports", "publishing", "scheduled.json"));
  if (scheduling?.info.isFile()) {
    try {
      const status = JSON.parse(await readSmall(scheduling.file, 32 * 1024));
      if (status.status === "posted" || status.postedAt) stage = "posted";
      else if (status && typeof status === "object") stage = "scheduled";
    } catch { /* Partial metadata leaves the folder-based estimate in place. */ }
  }
  return { directory, brand, stage, unmanaged: true };
}

async function undeclaredSize(directory, managed, legacy) {
  let bytes = 0;
  for (const entry of await directories(directory)) {
    if (skipped(directory, entry.name) || entry.name === "runtime") continue;
    const child = path.join(directory, entry.name);
    if (entry.isDirectory() && !managed.has(child) && !legacy.has(child)) {
      bytes += await undeclaredSize(child, managed, legacy);
    } else if (entry.isFile()) {
      const info = await fs.lstat(child).catch(() => null);
      if (info?.isFile()) bytes += info.size;
    }
  }
  return bytes;
}

export async function scan(workspace, {
  roots, cache = new Map(), survey = false, namesOnly = false, sizes = false, withActivity = false,
} = {}) {
  const settings = await readWorkspace(workspace);
  const records = new Map();
  const unmanaged = [];
  const faults = [];
  const seen = new Set();
  const folders = new Set();
  const observed = new Set();
  const onFault = (file, code) => {
    if (code !== "ENOENT") faults.push({ file, error: `Folder could not be read (${code})` });
  };
  for (const root of roots ?? settings.roots) {
    const requested = path.resolve(workspace, root);
    const canonicalRoot = await fs.realpath(requested).catch(error => {
      if (["ENOENT", "EACCES", "EPERM"].includes(error.code)) return null;
      throw error;
    });
    if (!canonicalRoot) {
      if (survey) faults.push({ file: requested, error: "Root is unavailable" });
      continue;
    }
    await visit(canonicalRoot, async (directory, entries) => {
      if (namesOnly) {
        const relative = path.relative(canonicalRoot, directory);
        if (relative.split(path.sep).length === 2) folders.add(directory);
        return;
      }
      const file = manifestAt(directory);
      if (entries.some(entry => entry.name === MANIFEST && entry.isFile())) {
        observed.add(file);
        try {
          const value = JSON.parse(await readSmall(file));
          const errors = validate(value);
          if (errors.length) throw new Error(errors.join(", "));
          cache.set(file, value);
        } catch (error) {
          faults.push({ file, error: error instanceof SyntaxError ? "Incomplete or invalid JSON" : error.message });
        }
        const data = cache.get(file);
        if (data && data.kind !== "workspace") records.set(directory, { data, directory, key: keyFor(directory) });
      } else if (survey) {
        const candidate = await surveyFolder(directory, entries, settings.brands);
        if (candidate) unmanaged.push(candidate);
      }
    }, seen, survey || namesOnly, namesOnly ? 2 : Infinity, onFault);
  }
  for (const file of cache.keys()) {
    if (!observed.has(file)) cache.delete(file);
  }
  if (survey) {
    const known = new Map(unmanaged.map(item => [item.directory, item]));
    for (const item of unmanaged) {
      if (sizes) item.undeclaredBytes = await undeclaredSize(item.directory, records, known);
      for (let parent = path.dirname(item.directory); parent !== path.dirname(parent); parent = path.dirname(parent)) {
        if (known.has(parent)) {
          item.project = path.basename(parent);
          item.brand ??= known.get(parent).brand;
          break;
        }
      }
    }
  }
  const brands = new Map(settings.brands.map(brand => [brand.id, brand]));
  const projects = [];
  const reels = [];
  const projectRecords = new Map();
  for (const record of records.values()) {
    const { data, directory, key } = record;
    if (data.kind === "brand") brands.set(data.id, { ...brands.get(data.id), ...data });
    if (data.kind === "project") {
      const project = { ...data, key, brand: data.brand ?? nearest(records, directory, "brand") };
      projects.push(project);
      projectRecords.set(project.id, project);
    }
  }
  for (const { directory, data, key } of records.values()) {
    if (data.kind !== "reel") continue;
    const project = data.project ?? nearest(records, directory, "project");
    const brand = data.brand ?? projectRecords.get(project)?.brand ?? nearest(records, directory, "brand");
    reels.push({ ...data, directory, key, brand, project, activity: withActivity ? await activity(directory) : [] });
  }
  for (const id of [...projects, ...reels].map(item => item.brand).filter(Boolean)) {
    if (!brands.has(id)) brands.set(id, { id, name: id });
  }
  const byUpdate = (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  return { workspace: settings, brands: [...brands.values()], projects: projects.sort(byUpdate), reels: reels.sort(byUpdate), unmanaged, folders: [...folders], faults };
}

// Counts only, for the FavStash doctor: no titles, paths or brands leave this function.
// The buckets follow the Now screen: in progress, waiting for review, ready to post, then FavStash.
export function summarize(reels) {
  const order = ["brief", "script", "storyboard", "edit", "render", "review", "ready", "scheduled", "posted", "archived"];
  const counts = { live: 0, review: 0, ready: 0, scheduled: 0, posted: 0 };
  for (const reel of reels) {
    if (reel.stage === "posted" || reel.favstash?.status === "posted") counts.posted += 1;
    else if (reel.stage === "scheduled" || reel.favstash?.status === "scheduled") counts.scheduled += 1;
    else if (reel.stage === "ready" || reel.stage === "review") counts[reel.stage] += 1;
    else if (order.indexOf(reel.stage) < order.indexOf("review")) counts.live += 1;
  }
  return counts;
}

export function declared(reel) {
  return [...new Set([
    reel.poster, reel.final, ...(reel.versions ?? []).map(version => version.file),
    ...(reel.storage?.keep ?? []), ...(reel.storage?.clearable ?? []),
  ].filter(Boolean).map(file => path.normalize(file).replace(/[\\/]$/, "")))];
}

export async function safeFile(directory, relative) {
  const file = path.resolve(directory, relative);
  if (file === directory || !isWithin(directory, file)) return null;
  try {
    const actual = await fs.realpath(file);
    if (actual !== file || !isWithin(directory, actual)) return null;
    return { file, info: await fs.stat(actual) };
  } catch (error) {
    if (["ENOENT", "ENOTDIR", "EACCES", "EPERM"].includes(error.code)) return null;
    throw error;
  }
}

export async function storagePlan(reels) {
  const rows = [];
  for (const reel of reels) {
    const keep = (reel.storage?.keep ?? []).map(file => path.resolve(reel.directory, file));
    const protectedFiles = [reel.poster, reel.final, ...(reel.versions ?? []).map(version => version.file)]
      .filter(Boolean).map(file => path.resolve(reel.directory, file));
    const candidates = new Set((reel.storage?.clearable ?? []).map(file => path.resolve(reel.directory, file)));
    const covered = new Set();
    async function size(item, allowClear) {
      const entry = await safeFile(reel.directory, path.relative(reel.directory, item));
      if (!entry || covered.has(item)) return { bytes: 0, eligible: 0 };
      covered.add(item);
      const clear = (allowClear || candidates.has(item)) && !keep.some(file => isWithin(file, item)) && !protectedFiles.includes(item);
      if (entry.info.isFile()) return { bytes: entry.info.size, eligible: clear ? entry.info.size : 0 };
      if (!entry.info.isDirectory()) return { bytes: 0, eligible: 0 };
      const total = { bytes: 0, eligible: 0 };
      for (const child of await directories(item)) {
        const result = await size(path.join(item, child.name), clear);
        total.bytes += result.bytes;
        total.eligible += result.eligible;
      }
      return total;
    }
    const paths = declared(reel).sort((a, b) => a.split(path.sep).length - b.split(path.sep).length);
    for (const file of paths) {
      const result = await size(path.resolve(reel.directory, file), false);
      rows.push({ reel: reel.key, title: reel.title, brand: reel.brand, path: file, bytes: result.bytes,
        eligible: reel.favstash?.status === "posted" ? result.eligible : 0 });
    }
  }
  return rows;
}
