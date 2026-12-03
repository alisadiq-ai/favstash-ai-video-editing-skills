import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const skill = path.join(root, "skills", "3-editing", "capture-style");
const python = spawnSync("python3", ["--version"]).status === 0;
const media = python && spawnSync("ffmpeg", ["-version"]).status === 0
  && spawnSync("python3", ["-c", "import cv2, numpy"]).status === 0;

// The skill installs as one folder, so the script has to run from a copy of it alone.
async function installAlone(context) {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "favstash-capture-style-"));
  context.after(async () => fs.rm(temporary, { recursive: true, force: true }));
  const installed = path.join(temporary, "capture-style");
  await fs.cp(skill, installed, { recursive: true });
  return { temporary, script: path.join(installed, "scripts", "measure_style.py") };
}

const run = (script, args) => spawnSync("python3", ["-B", script, ...args], { encoding: "utf8" });

function measured(file, { cuts, jump, lufs }) {
  return {
    format_version: 1, source: { file, length_s: 30 }, technical: { aspect: "9:16" },
    pace: { cuts_per_min: cuts, median_shot_s: 60 / cuts, transitions: { cut: 3, jump: 9 } },
    editing: { jump_share: jump }, framing: { shot_size: "close-up", face_h: 0.25 },
    grade: { sat: 0.25, words: { look: "natural (close to the camera's colours)" } }, audio: { lufs },
  };
}

test("capture-style combines references into targets and compares an edit", { skip: !python && "python3 not available" }, async (context) => {
  const { temporary, script } = await installAlone(context);
  const files = [];
  for (const [name, values] of [["a", { cuts: 30, jump: 0.8, lufs: -14 }], ["b", { cuts: 40, jump: 0.6, lufs: -15 }]]) {
    const file = path.join(temporary, `${name}.json`);
    await fs.writeFile(file, JSON.stringify(measured(`${name}.mp4`, values)));
    files.push(file);
  }
  const style = path.join(temporary, "style.json");
  const combined = run(script, ["combine", ...files, "--name", "test-style", "--out", style]);
  assert.equal(combined.status, 0, combined.stderr);
  const targets = JSON.parse(await fs.readFile(style, "utf8")).targets;
  assert.equal(targets["pace.cuts_per_min"].target, 35);
  assert.equal(targets["pace.cuts_per_min"].min, 30);
  assert.equal(targets["editing.jump_share"].target, 0.7);

  const edit = path.join(temporary, "edit.json");
  await fs.writeFile(edit, JSON.stringify(measured("edit.mp4", { cuts: 80, jump: 0.7, lufs: -14.5 })));
  const report = path.join(temporary, "report.json");
  const compared = run(script, ["compare", "--style", style, "--measure", edit, "--json", report]);
  assert.equal(compared.status, 0, compared.stderr);
  const rows = JSON.parse(await fs.readFile(report, "utf8")).rows;
  assert.match(rows.find((row) => row.label === "cuts per minute").verdict, /off \(too high\)/);
  assert.equal(rows.find((row) => row.label === "loudness (LUFS)").verdict, "ok");
});

test("capture-style check catches reference words and missing sections", { skip: !python && "python3 not available" }, async (context) => {
  const { temporary, script } = await installAlone(context);
  const words = path.join(temporary, "words.json");
  await fs.writeFile(words, JSON.stringify([..."this is the line nobody should ever copy".split(" ")]
    .map((w, i) => ({ w, s: i * 0.3, e: i * 0.3 + 0.25 }))));
  const sections = "## Formats\nx\n## Must keep\nx\n## Safe to change\nx\n## Checks\nx\n## Evidence\n| ref-1 | https://example.com/reel | 30 | analysis only |\n";
  const clean = path.join(temporary, "clean.md");
  await fs.writeFile(clean, `# Clean\n${sections}`);
  const ok = run(script, ["check", clean, "--words", words, "--forbid", "@someone"]);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);

  const leaky = path.join(temporary, "leaky.md");
  await fs.writeFile(leaky, `# Leaky\nHook: "The line nobody should ever copy", said by @someone.\n${sections.replace("## Checks\nx\n", "")}`);
  const bad = run(script, ["check", leaky, "--words", words, "--forbid", "@someone"]);
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /spoken words .*"the line nobody should ever copy"/);
  assert.match(bad.stdout, /forbidden text: "@someone"/);
  assert.match(bad.stdout, /missing section: ## Checks/);
});

test("capture-style measures the cuts in a generated video", { skip: !media && "ffmpeg, numpy or opencv-python not available" }, async (context) => {
  const { temporary, script } = await installAlone(context);
  const video = path.join(temporary, "three-shots.mp4");
  // Three shots of 1.5 s: a moving test pattern, a blue card, colour bars; the two joins are hard cuts.
  const made = spawnSync("ffmpeg", ["-v", "error", "-y",
    "-f", "lavfi", "-i", "testsrc2=size=270x480:rate=30:duration=1.5",
    "-f", "lavfi", "-i", "color=c=0x2040c0:size=270x480:rate=30:duration=1.5",
    "-f", "lavfi", "-i", "smptebars=size=270x480:rate=30:duration=1.5",
    "-filter_complex", "[0:v][1:v][2:v]concat=n=3:v=1:a=0,format=yuv420p",
    "-c:v", "libx264", "-preset", "ultrafast", video]);
  assert.equal(made.status, 0, made.stderr?.toString());
  const out = path.join(temporary, "measured");
  const result = run(script, ["measure", video, "--out", out]);
  assert.equal(result.status, 0, result.stderr);
  const measure = JSON.parse(await fs.readFile(path.join(out, "measure.json"), "utf8"));
  assert.equal(measure.pace.shots, 3);
  assert.deepEqual(measure.shots.slice(1).map((shot) => Math.round(shot.start * 10) / 10), [1.5, 3]);
  assert.equal(measure.technical.aspect, "9:16");
  assert.equal(measure.editing.speaker_shots, 0);
  await fs.access(path.join(out, "shots-01.jpg"));
  await fs.access(path.join(out, "cuts-01.jpg"));
});
