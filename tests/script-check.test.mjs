import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const skill = path.join(root, "skills", "2-scripting", "write-script");
const python = spawnSync("python3", ["--version"]).status === 0;

// The skill installs as one folder, so the script has to run from a copy of it alone.
async function installAlone(context) {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "favstash-write-script-"));
  context.after(async () => fs.rm(temporary, { recursive: true, force: true }));
  const installed = path.join(temporary, "write-script");
  await fs.cp(skill, installed, { recursive: true });
  return { temporary, script: path.join(installed, "scripts", "script_check.py") };
}

const run = (script, args, input) =>
  spawnSync("python3", ["-B", script, ...args], { encoding: "utf8", input });

test("script_check names hook formulas and flags weak openings", { skip: !python && "python3 not available" }, async (context) => {
  const { script } = await installAlone(context);
  const hooks = [
    "A: $18,000 is what one bad edit cost me.",
    "B) Hey guys, in this video I'm going to show you how to edit faster.",
    "- 33% of creators never post a second reel.",
    "Carousels vs reels: I ran both and it wasn't close.",
    "Here's how to grow on Instagram.",
  ].join("\n");
  const result = run(script, ["hooks", "-", "--json"], hooks);
  assert.equal(result.status, 0, result.stderr);
  const [cost, greeting, statistic, versus, closed] = JSON.parse(result.stdout);

  assert.equal(cost.hook, "$18,000 is what one bad edit cost me.");
  assert.equal(cost.formula.name, "Cost Confession");
  assert.deepEqual(cost.flags, []);

  assert.equal(greeting.formula, null);
  for (const flag of ["long", "greeting", "preamble", "vague"]) assert.ok(greeting.flags.includes(flag), flag);

  assert.equal(statistic.formula.name, "The Statistic");
  assert.equal(versus.formula.name, "Head To Head");
  assert.ok(closed.flags.includes("closed"));
});

test("script_check times beats against the pace and the target", { skip: !python && "python3 not available" }, async (context) => {
  const { script } = await installAlone(context);
  const beats = [
    "Your captions get cut off on half of all phones.",
    "Here is why.",
    "It is not your fault and it happens to almost everyone who posts without checking the frame first.",
    "So think about it.",
    "Move the text above 1248.",
  ].join("\n");
  const result = run(script, ["beats", "-", "--target", "30", "--json"], beats);
  assert.equal(result.status, 0, result.stderr);
  const { beats: sheet, summary } = JSON.parse(result.stdout);

  assert.equal(sheet.length, 5);
  assert.equal(sheet[0].start, 0);
  assert.equal(sheet[1].start, sheet[0].end);
  assert.ok(sheet[2].flags.some((flag) => flag.startsWith("over 4 s")));
  assert.ok(sheet[1].flags.some((flag) => flag.includes("nothing concrete")));
  assert.match(summary.flags[0], /against a 30 s target/);

  const slow = JSON.parse(run(script, ["beats", "-", "--pace", "2.5", "--json"], beats).stdout);
  assert.ok(slow.summary.total > summary.total);
});

test("every formula the checker names is documented", { skip: !python && "python3 not available" }, async () => {
  const listed = spawnSync("python3", ["-B", "-c",
    "import json, sys; sys.path.insert(0, sys.argv[1]); import script_check; print(json.dumps([[n, name] for n, name, _ in script_check.FORMULAS]))",
    path.join(skill, "scripts")], { encoding: "utf8" });
  assert.equal(listed.status, 0, listed.stderr);
  const formulas = JSON.parse(listed.stdout);
  assert.equal(formulas.length, 26);
  assert.equal(new Set(formulas.map(([number]) => number)).size, 26);

  const table = await fs.readFile(path.join(skill, "references", "hook-formulas.md"), "utf8");
  for (const [number, name] of formulas) {
    assert.ok(table.includes(`| ${number} | ${name} |`), `${number} ${name} missing from hook-formulas.md`);
  }
});
