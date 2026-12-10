#!/usr/bin/env node
// The creator's brands: rules, saved styles and channels per account, in `brands/`.
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "../lib/args.mjs";
import { copyIfMissing, pathExists, writeJson } from "../lib/files.mjs";
import { resolveWorkspace } from "../lib/paths.mjs";
import { brandContext, brandsPath, checkBrandId, HOUSE, listBrands, readBrand } from "../lib/brands.mjs";

const usage = `Usage: node <edit-video>/scripts/brand.mjs <command> [--workspace <path>]
  init                         make brands/ (your own private Git repository) with _house/
  new <id> --name <name> [--extends <id>] [--account <favstash login>] [--team <team id>]
           [--channels "instagram:@handle,tiktok:@handle"] [--style <saved style>] [--color #RRGGBB]
  list [--json]
  context <id> [--json]        files to read (most specific first), style folders, FavStash target
  link                         make the studio's, _house's and each brand's skills discoverable
                               in .claude/skills (Claude Code) and .agents/skills (Codex)`;

const skill = fileURLToPath(new URL("..", import.meta.url));
const template = name => path.join(skill, "assets", "brand-template", name);
const args = parseArgs(process.argv.slice(2));
const [command, operand] = args._;
const workspace = resolveWorkspace(typeof args.workspace === "string" ? args.workspace : process.cwd());
const relative = file => path.relative(workspace, file) || ".";
const git = (cwd, ...rest) => spawnSync("git", rest, { cwd, encoding: "utf8" });

// The studio checkout itself: the workspace is the clone of this pack.
async function isStudioCheckout() {
  const pack = path.resolve(skill, "..", "..", "..");
  return (await fs.realpath(pack).catch(() => pack)) === (await fs.realpath(workspace).catch(() => workspace));
}

async function init({ quiet = false } = {}) {
  const root = brandsPath(workspace);
  const house = path.join(root, HOUSE);
  await fs.mkdir(house, { recursive: true });
  await copyIfMissing(template("gitignore"), path.join(root, ".gitignore"));
  await copyIfMissing(template("README.md"), path.join(root, "README.md"));
  await copyIfMissing(template("house-rules.md"), path.join(house, "rules.md"));
  await copyIfMissing(template("private-patterns.txt"), path.join(house, "private-patterns.txt"));
  const notes = [];
  if (!(await pathExists(path.join(root, ".git"))) && git(root, "init", "-q").status === 0) {
    notes.push("brands/ is now its own Git repository. Give it a private remote, for example:",
      "  gh repo create <your-github-name>-studio-brands --private --source brands --push");
  }
  if (git(workspace, "rev-parse", "--is-inside-work-tree").stdout.trim() === "true"
      && git(workspace, "check-ignore", "-q", "brands/").status !== 0) {
    notes.push(`Warning: ${workspace}'s own Git tracks brands/. Add brands/ to its .gitignore.`);
  }
  if (await isStudioCheckout() && await pathExists(path.join(workspace, ".githooks"))
      && git(workspace, "config", "core.hooksPath").stdout.trim() !== ".githooks") {
    git(workspace, "config", "core.hooksPath", ".githooks");
    notes.push("Leak guard on: commits and pushes to the studio are checked for brand names.");
  }
  if (!quiet) console.log([`Brands: ${root}`, ...notes].join("\n"));
}

async function create() {
  const id = checkBrandId(operand);
  if (typeof args.name !== "string") throw new Error("Give the brand a display name: --name \"My channel\"");
  if (typeof args.extends === "string") await readBrand(workspace, args.extends);
  if (typeof args.color === "string" && !/^#[a-fA-F0-9]{6}$/.test(args.color)) throw new Error("--color is #RRGGBB");
  await init({ quiet: true });
  const folder = path.join(brandsPath(workspace), id);
  if (await pathExists(folder)) throw new Error(`Brand "${id}" already exists: ${folder}`);
  const channels = typeof args.channels === "string"
    ? args.channels.split(",").map(item => item.trim()).filter(Boolean) : [];
  for (const channel of channels) {
    if (!/^[a-z]+:\S+$/.test(channel)) throw new Error(`Write channels as platform:@handle, not "${channel}"`);
  }
  const favstash = Object.fromEntries(Object.entries({
    account: args.account, teamId: args.team, channels,
  }).filter(([, value]) => typeof value === "string" || Array.isArray(value)));
  const manifest = Object.fromEntries(Object.entries({
    schema: "favstash-studio/0.1", kind: "brand", id, name: args.name,
    extends: args.extends, color: args.color, rules: "brand.md", defaultStyle: args.style,
    favstash, updatedAt: new Date().toISOString(),
  }).filter(([, value]) => typeof value === "string" || (value && typeof value === "object")));
  await fs.mkdir(folder);
  await writeJson(path.join(folder, "studio.json"), manifest, { exclusive: true });
  const body = (await fs.readFile(template("brand.md"), "utf8")).replace("{{name}}", args.name);
  await fs.writeFile(path.join(folder, "brand.md"), body, { flag: "wx" });
  console.log(`Brand ${id}: ${relative(folder)}\nFill in brand.md; commit it in brands/, not in the studio.`);
}

async function list() {
  const brands = await listBrands(workspace);
  if (args.json) return console.log(JSON.stringify(brands, null, 2));
  if (!brands.length) return console.log("No brands yet. Add one: brand new <id> --name <name>");
  for (const brand of brands) {
    const parts = [brand.id.padEnd(18), brand.name];
    if (brand.extends) parts.push(`(extends ${brand.extends})`);
    if (brand.favstash?.channels?.length) parts.push(`· ${brand.favstash.channels.join(", ")}`);
    console.log(parts.join(" "));
  }
}

async function context() {
  const result = await brandContext(workspace, operand);
  if (args.json) return console.log(JSON.stringify(result, null, 2));
  const lines = [result.brand ? `${result.name} (${result.chain.join(" → ")} → ${HOUSE})` : "No brand given"];
  lines.push("Read, most specific first:", ...result.read.map(file => `  ${relative(file)}`));
  if (result.styles.length) lines.push("Saved styles, first match wins:", ...result.styles.map(dir => `  ${relative(dir)}`));
  if (result.defaultStyle) lines.push(`Default style: ${result.defaultStyle}`);
  const { account, teamId, channels = [] } = result.favstash;
  if (account || teamId || channels.length) {
    lines.push(`FavStash: ${[account && `login ${account}`, teamId && `team ${teamId}`, channels.length && channels.join(", ")].filter(Boolean).join(" · ")}`);
  }
  console.log(lines.join("\n"));
}

// Discovery links: Claude Code reads .claude/skills, Codex reads .agents/skills. Links point
// into this checkout, so `git pull` in the studio and in brands/ updates them in place.
async function link() {
  const wanted = new Map();
  const add = (name, target) => { if (!wanted.has(name)) wanted.set(name, target); };
  // A skill may keep sub-skills in its own skills/ folder (a router and its styles); each is
  // linked by its own name. Symlinked folders are not followed.
  const skillDirs = async (root, nested = true) => {
    const found = [];
    for (const entry of await fs.readdir(root, { withFileTypes: true }).catch(() => [])) {
      if (!entry.isDirectory() || !(await pathExists(path.join(root, entry.name, "SKILL.md")))) continue;
      found.push(path.join(root, entry.name));
      if (nested) found.push(...await skillDirs(path.join(root, entry.name, "skills"), false));
    }
    return found;
  };
  if (await isStudioCheckout()) {
    for (const shelf of await fs.readdir(path.join(workspace, "skills"), { withFileTypes: true })) {
      if (!shelf.isDirectory()) continue;
      for (const dir of await skillDirs(path.join(workspace, "skills", shelf.name), false)) add(path.basename(dir), dir);
    }
  }
  const brands = brandsPath(workspace);
  for (const dir of await skillDirs(path.join(brands, HOUSE, "skills"))) {
    const name = path.basename(dir);
    add(wanted.has(name) ? `house-${name}` : name, dir);
  }
  for (const brand of await listBrands(workspace)) {
    for (const dir of await skillDirs(path.join(brands, brand.id, "skills"))) {
      const name = path.basename(dir);
      add(name.startsWith(`${brand.id}-`) ? name : `${brand.id}-${name}`, dir);
    }
  }
  const ours = target => [path.join(workspace, "skills"), brands].some(root => {
    const relative = path.relative(root, target);
    return !path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`);
  });
  const windows = process.platform === "win32";
  const report = { linked: 0, kept: [] };
  for (const home of [path.join(workspace, ".claude", "skills"), path.join(workspace, ".agents", "skills")]) {
    await fs.mkdir(home, { recursive: true });
    for (const entry of await fs.readdir(home, { withFileTypes: true })) {
      const file = path.join(home, entry.name);
      if (!entry.isSymbolicLink()) continue;
      const target = path.resolve(home, await fs.readlink(file));
      if (ours(target) && wanted.get(entry.name) !== target) await fs.unlink(file);
    }
    for (const [name, target] of wanted) {
      const file = path.join(home, name);
      const current = await fs.lstat(file).catch(() => null);
      if (current?.isSymbolicLink() && path.resolve(home, await fs.readlink(file)) === target) continue;
      if (current) { report.kept.push(relative(file)); continue; }
      try {
        // Windows directory junctions work without symlink privileges on NTFS.
        await fs.symlink(windows ? target : path.relative(home, target), file, windows ? "junction" : "dir");
        report.linked += 1;
      } catch (error) {
        throw new Error(`Could not link ${relative(file)} (${error.code}). See the project install route in INSTALL_FOR_AGENTS.md.`);
      }
    }
  }
  console.log(`${wanted.size} skills discoverable (${report.linked} new links) in .claude/skills and .agents/skills.`);
  if (report.kept.length) console.log(`Left alone, not ours: ${report.kept.join(", ")}`);
}

const commands = { init, new: create, list, context, link };
if (args.help || !commands[command]) {
  console.log(usage);
  process.exit(args.help ? 0 : 1);
}
try {
  await commands[command]();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
