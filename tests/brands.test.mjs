import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { brandContext, findStyle } from "../skills/3-editing/edit-video/lib/brands.mjs";
import { scan } from "../studio/lib/workspace.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const brandScript = path.join(root, "skills", "3-editing", "edit-video", "scripts", "brand.mjs");
const studioCli = path.join(root, "studio", "bin", "studio.mjs");

test("brands resolve most specific first and stay out of the studio", async (context) => {
  const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "favstash-brands-"));
  context.after(async () => fs.rm(workspace, { recursive: true, force: true }));
  const brand = (...args) => execFileSync(process.execPath, [brandScript, ...args, "--workspace", workspace], { encoding: "utf8" });

  brand("init");
  brand("new", "main-show", "--name", "Main Show", "--account", "personal", "--channels", "instagram:@mainshow,tiktok:@mainshow", "--style", "punchy");
  brand("new", "backup-show", "--name", "Backup Show", "--extends", "main-show", "--channels", "instagram:@backupshow");
  await fs.mkdir(path.join(workspace, "brands", "_house", "styles", "punchy"), { recursive: true });
  await fs.writeFile(path.join(workspace, "brands", "_house", "styles", "punchy", "STYLE.md"), "# shared\n");

  const resolved = await brandContext(workspace, "backup-show");
  assert.deepEqual(resolved.chain, ["backup-show", "main-show"]);
  assert.deepEqual(resolved.read.map(file => path.relative(workspace, file)),
    ["brands/backup-show/brand.md", "brands/main-show/brand.md", "brands/_house/rules.md"]);
  assert.equal(resolved.defaultStyle, "punchy");
  assert.equal(resolved.favstash.account, "personal", "the login is inherited");
  assert.deepEqual(resolved.favstash.channels, ["instagram:@backupshow"], "channels are the brand's own");

  // A brand's own saved style wins over the shared one.
  assert.equal(path.relative(workspace, await findStyle(workspace, "punchy", "backup-show")), "brands/_house/styles/punchy");
  await fs.mkdir(path.join(workspace, "brands", "main-show", "styles", "punchy"), { recursive: true });
  await fs.writeFile(path.join(workspace, "brands", "main-show", "styles", "punchy", "STYLE.md"), "# own\n");
  assert.equal(path.relative(workspace, await findStyle(workspace, "punchy", "backup-show")), "brands/main-show/styles/punchy");

  // Brand skills become discoverable under a brand-prefixed name; links are relative.
  // A house skill's own sub-skills are linked by their own names.
  const router = path.join(workspace, "brands", "_house", "skills", "editing");
  await fs.mkdir(path.join(router, "skills", "talking-head"), { recursive: true });
  await fs.writeFile(path.join(router, "SKILL.md"), "---\nname: editing\ndescription: test\n---\n");
  await fs.writeFile(path.join(router, "skills", "talking-head", "SKILL.md"), "---\nname: talking-head\ndescription: test\n---\n");
  const own = path.join(workspace, "brands", "main-show", "skills", "yap");
  await fs.mkdir(own, { recursive: true });
  await fs.writeFile(path.join(own, "SKILL.md"), "---\nname: yap\ndescription: test\n---\n");
  brand("link");
  for (const home of [".claude/skills", ".agents/skills"]) {
    const link = path.join(workspace, home, "main-show-yap");
    assert.equal(await fs.readlink(link), path.join("..", "..", "brands", "main-show", "skills", "yap"));
    assert.equal(await fs.readlink(path.join(workspace, home, "talking-head")), path.join("..", "..", "brands", "_house", "skills", "editing", "skills", "talking-head"));
    await fs.access(path.join(workspace, home, "editing", "SKILL.md"));
  }
  await fs.rm(own, { recursive: true });
  brand("link");
  await assert.rejects(fs.lstat(path.join(workspace, ".claude", "skills", "main-show-yap")), "stale links are removed");

  assert.throws(() => brand("new", "Bad ID", "--name", "x"));
  assert.throws(() => brand("new", "loop", "--name", "Loop", "--extends", "missing"));
  assert.match((await fs.readFile(path.join(workspace, "brands", "README.md"), "utf8")), /private Git/);
});

test("a brand's new reels live in the brand's own edits folder, by month", async (context) => {
  const workspace = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "favstash-brand-edits-")));
  context.after(async () => fs.rm(workspace, { recursive: true, force: true }));
  const brand = (...args) => execFileSync(process.execPath, [brandScript, ...args, "--workspace", workspace], { encoding: "utf8" });
  const studio = (...args) => execFileSync(process.execPath, [studioCli, ...args, "--workspace", workspace], { encoding: "utf8", stdio: "pipe" }).trim();
  brand("init");
  brand("new", "main-show", "--name", "Main Show");
  studio("init");

  const now = new Date();
  const month = `${String(now.getFullYear()).slice(2)}-${String(now.getMonth() + 1).padStart(2, "0")}-${now.toLocaleString("en-US", { month: "long" }).toLowerCase()}`;
  const reel = studio("new", "First hook", "--brand", "main-show");
  assert.equal(path.dirname(reel), path.join(workspace, "brands", "main-show", "edits", month));
  studio("stage", "edit", "--edit", reel);
  assert.equal(JSON.parse(await fs.readFile(path.join(reel, "studio.json"), "utf8")).stage, "edit");

  const brands = path.join(workspace, "brands");
  const media = ["input/source.mov", "previews/cut.mp4", "exports/final.mp4"];
  for (const file of media) await fs.writeFile(path.join(reel, file), "test fixture");
  const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard", "-z"], {
    cwd: brands, encoding: "utf8",
  }).split("\0");
  for (const file of media) {
    const relative = path.relative(brands, path.join(reel, file)).split(path.sep).join("/");
    assert.ok(!untracked.includes(relative), relative);
  }
  const manifest = path.relative(brands, path.join(reel, "studio.json")).split(path.sep).join("/");
  assert.ok(untracked.includes(manifest), "the reel manifest is still trackable");

  const ignore = path.join(brands, ".gitignore");
  const customIgnore = "# Creator's own rules\n/custom/\n";
  await fs.writeFile(ignore, customIgnore);
  brand("init");
  assert.equal(await fs.readFile(ignore, "utf8"), customIgnore);

  // A brand without a folder keeps the workspace's own edits directory.
  const loose = studio("new", "Loose", "--brand", "elsewhere");
  assert.equal(path.dirname(loose), path.join(workspace, ".favstash-studio", "edits"));

  // A folder moved in from before Studio has no reel manifest, so the CLI never writes to it.
  const old = path.join(workspace, "brands", "main-show", "edits", "26-01-january", "old-run");
  await fs.mkdir(old, { recursive: true });
  await fs.writeFile(path.join(old, "edit.json"), "{}");
  assert.throws(() => studio("stage", "ready", "--edit", old));
  assert.deepEqual(await fs.readdir(old), ["edit.json"]);

  const found = await scan(workspace);
  assert.deepEqual(found.faults, []);
  assert.deepEqual(found.reels.map(item => item.brand).sort(), ["elsewhere", "main-show"]);
  assert.ok(found.brands.some(item => item.id === "main-show" && item.name === "Main Show"));
});

test("the leak guard blocks a brand's names from public commits", async (context) => {
  const repo = await fs.mkdtemp(path.join(os.tmpdir(), "favstash-guard-"));
  context.after(async () => fs.rm(repo, { recursive: true, force: true }));
  const git = (...args) => spawnSync("git", args, { cwd: repo, encoding: "utf8" });
  git("init", "-q");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  await fs.mkdir(path.join(repo, "brands", "main-show"), { recursive: true });
  await fs.mkdir(path.join(repo, "brands", "_house"), { recursive: true });
  await fs.writeFile(path.join(repo, ".gitignore"), "brands/\n");
  await fs.writeFile(path.join(repo, "brands", "main-show", "studio.json"), JSON.stringify({
    kind: "brand", id: "main-show", name: "Main Show", favstash: { channels: ["instagram:@mainshow"] },
  }));
  await fs.writeFile(path.join(repo, "brands", "_house", "private-patterns.txt"), "# private\nsecret client\n/\\b555-\\d{4}\\b/\n");
  const guard = () => spawnSync(process.execPath, [path.join(root, "scripts", "leak-guard.mjs"), "--staged"], { cwd: repo, encoding: "utf8" });

  for (const [text, blocked] of [
    ["Follow @mainshow for more", true],
    ["We maintain the main branch", false],
    ["The Main Show is back", true],
    ["Thanks to our Secret Client", true],
    ["Call 555-1234", true],
    ["A generic lesson about hooks", false],
  ]) {
    await fs.writeFile(path.join(repo, "notes.md"), `${text}\n`);
    git("add", "notes.md");
    assert.equal(guard().status, blocked ? 1 : 0, text);
  }
  // An automatic term can be exempted.
  await fs.appendFile(path.join(repo, "brands", "_house", "private-patterns.txt"), "!mainshow\n");
  await fs.writeFile(path.join(repo, "notes.md"), "Follow @mainshow for more\n");
  git("add", "notes.md");
  assert.equal(guard().status, 0);
});
