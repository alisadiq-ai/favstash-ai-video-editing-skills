import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

// Read-only view of folders made before Studio existed. Nothing here writes, moves or
// renames anything: Studio only lists what it finds and keeps its guesses in memory.
const skip = new Set([".git", ".dev-private", ".favstash-studio", "node_modules", ".venv", "runtime", "tmp", "frames", "renders", "work"]);
// Folders that hold finished files; older habits and other editors name them differently.
const deliveries = ["exports", "final", "finals", "deliver", "out"];
// A run's own working folders: never a reel by themselves, and not walked once their run is found.
const internal = new Set([...deliveries, "hf", "previews", "assets", "audio", "input", "references", "analysis", "reports", "review", "archive", "tools", "thumbnails"]);
const posterFolders = ["previews", ...deliveries, "review", "review-gallery/posters", "references", "."];
const images = /\.(jpe?g|png|webp)$/i;
const videos = /\.(mp4|m4v|mov|webm)$/i;
const RECENT = 20 * 60 * 1000;
const STALE = 3 * 24 * 60 * 60 * 1000;
const keyFor = value => createHash("sha256").update(value).digest("hex").slice(0, 24);

async function entries(directory) {
  try {
    return await fs.readdir(directory, { withFileTypes: true });
  } catch {
    return [];
  }
}

async function small(file, limit = 64 * 1024) {
  try {
    const info = await fs.lstat(file);
    if (!info.isFile() || info.size > limit) return null;
    return await fs.readFile(file, "utf8");
  } catch {
    return null;
  }
}

const words = term => new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`);

// A brand matches when one of its words (its id, or its "match" list) appears as a whole word in a folder name.
export function matchBrand(text, brands = []) {
  const haystack = text.toLowerCase();
  for (const brand of brands) {
    const terms = (brand.match?.length ? brand.match : [brand.id]).map(term => String(term).toLowerCase().trim()).filter(term => term.length > 1);
    if (terms.some(term => words(term).test(haystack))) return brand.id;
  }
  return undefined;
}

const dated = /^\d{2,4}[-_.]\d{1,2}[-_.]\d{1,2}([-_ ]|$)/;
const tidy = slug => {
  const words = slug.replace(/^\d{2,4}[-_.]\d{1,2}[-_.]\d{1,2}[-_ ]*/, "").replace(/[-_]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : slug;
};

async function newestMedia(directory, pattern, limit = 6) {
  const found = [];
  for (const entry of await entries(directory)) {
    if (!entry.isFile() || !pattern.test(entry.name)) continue;
    const info = await fs.stat(path.join(directory, entry.name)).catch(() => null);
    if (info && info.size > 0 && info.size < 4 * 1024 ** 3) found.push({ name: entry.name, at: info.mtimeMs, size: info.size });
  }
  return found.sort((a, b) => b.at - a.at).slice(0, limit);
}

async function poster(directory) {
  for (const folder of posterFolders) {
    const shots = await newestMedia(path.join(directory, folder), images, 12);
    const pick = shots.find(shot => shot.size < 3 * 1024 ** 2);
    if (pick) return folder === "." ? pick.name : `${folder}/${pick.name}`;
  }
  return null;
}

async function stageOf(directory, names, updatedAt, now) {
  const published = await small(path.join(directory, "reports", "publishing", "scheduled.json"), 256 * 1024);
  if (published) {
    if (/"(posted|published)"|postedAt|publishedAt/i.test(published)) return "posted";
    const dates = [...published.matchAll(/20\d\d-\d\d-\d\dT\d\d:\d\d[^"]*/g)].map(match => Date.parse(match[0])).filter(Number.isFinite);
    if (dates.length) return Math.max(...dates) < now ? "posted" : "scheduled";
    return now - updatedAt > 14 * 24 * 60 * 60 * 1000 ? "posted" : "scheduled";
  }
  const notes = names.has("edit.json") ? await small(path.join(directory, "edit.json"), 256 * 1024) : null;
  const status = notes && (/"status"\s*:\s*"([^"]{0,400})"/i.exec(notes)?.[1] ?? "");
  if (status && /posted|published|live on/i.test(status)) return "posted";
  if (status && /schedul/i.test(status)) return now - updatedAt > 14 * 24 * 60 * 60 * 1000 ? "posted" : "scheduled";
  const recent = now - updatedAt < STALE;
  if (deliveries.some(name => names.has(name))) return recent ? "review" : "archived";
  return recent ? "edit" : "archived";
}

// Newest finished videos: from the delivery folders in order, else loose in the folder itself.
async function finishedVideos(directory, names) {
  for (const folder of [...deliveries.filter(name => names.has(name)), "."]) {
    const found = await newestMedia(path.join(directory, folder), videos);
    if (found.length) return found.map(file => ({ ...file, name: folder === "." ? file.name : `${folder}/${file.name}` }));
  }
  return [];
}

// A folder counts when it has a manifest, a delivery folder or a preview. A dated run folder
// (2026-11-08-topic, 26-11-08-topic) with no reel above it also counts when it keeps a finished
// video or image loose inside; undated folders of loose files are references, voice or stills.
async function readFolder(directory, settings, now, { top = false } = {}) {
  const list = await entries(directory);
  const names = new Set(list.map(entry => entry.name));
  if (names.has("studio.json")) return null;
  const marked = ["edit.json", "hf", "previews", ...deliveries].some(name => names.has(name));
  const loose = top && dated.test(path.basename(directory))
    && list.some(entry => entry.isFile() && !entry.name.startsWith(".") && (videos.test(entry.name) || images.test(entry.name)));
  if (!marked && !loose) return null;
  const info = await fs.stat(directory);
  let updatedAt = info.mtimeMs;
  for (const folder of [...deliveries, "previews"]) {
    if (!names.has(folder)) continue;
    const child = await fs.stat(path.join(directory, folder)).catch(() => null);
    if (child) updatedAt = Math.max(updatedAt, child.mtimeMs);
  }
  const readme = names.has("README.md") ? await small(path.join(directory, "README.md"), 16 * 1024) : null;
  const heading = readme && /^#\s+(.{2,120})$/m.exec(readme)?.[1]?.trim();
  const slug = path.basename(directory);
  const exports = await finishedVideos(directory, names);
  const stage = await stageOf(directory, names, updatedAt, now);
  return {
    directory, slug, updatedAt,
    title: heading && /\s/.test(heading) && !/^\d{2}-\d{2}/.test(heading) ? heading.replace(/[*_`#]/g, "") : tidy(heading ?? slug),
    brand: matchBrand(`${slug} ${path.basename(path.dirname(directory))} ${heading ?? ""}`, settings.brands),
    stage, live: now - updatedAt < RECENT && !["posted", "scheduled", "archived"].includes(stage),
    poster: await poster(directory),
    versions: exports.map(file => ({ file: file.name, note: path.basename(file.name) })),
  };
}

async function walk(directory, depth, settings, now, found, parent = null, root = directory) {
  if (depth < 0) return;
  const top = !parent && directory !== root;
  const folder = await readFolder(directory, settings, now, { top }).catch(() => null);
  if (folder) {
    folder.parent = parent;
    found.push(folder);
  }
  for (const entry of await entries(directory)) {
    if (!entry.isDirectory() || skip.has(entry.name) || entry.name.startsWith(".")) continue;
    if (folder && internal.has(entry.name)) continue;
    await walk(path.join(directory, entry.name), depth - 1, settings, now, found, folder ?? parent, root);
  }
}

export async function library(workspace, settings, { now = Date.now() } = {}) {
  const reels = [];
  const projects = [];
  for (const source of settings.library ?? []) {
    const root = path.resolve(workspace, source.path);
    const found = [];
    await walk(root, source.depth ?? 3, settings, now, found);
    const parents = new Set(found.map(item => item.parent).filter(Boolean));
    for (const item of parents) {
      projects.push({ kind: "project", id: `view-${keyFor(item.directory)}`, key: keyFor(item.directory), title: item.title,
        brand: item.brand ?? source.brand, status: "view only", updatedAt: new Date(item.updatedAt).toISOString(), readOnly: true });
    }
    for (const item of found) {
      if (parents.has(item) && !item.versions.length) continue;
      const project = item.parent ?? (parents.has(item) ? item : null);
      reels.push({
        kind: "reel", readOnly: true, source: source.label ?? path.basename(root),
        id: item.slug, key: keyFor(item.directory), directory: item.directory, title: item.title,
        brand: item.brand ?? project?.brand ?? source.brand, project: project ? `view-${keyFor(project.directory)}` : undefined,
        stage: item.live ? "edit" : item.stage, progress: item.versions.length ? 1 : .4,
        note: item.live ? "Files changed in the last few minutes" : undefined,
        poster: item.poster, final: item.versions[0]?.file ?? null, versions: item.versions,
        favstash: { status: ["scheduled", "posted"].includes(item.stage) ? item.stage : "not-scheduled", postIds: [] },
        updatedAt: new Date(item.updatedAt).toISOString(), activity: [], files: [], usage: null,
      });
    }
  }
  return { reels, projects };
}
