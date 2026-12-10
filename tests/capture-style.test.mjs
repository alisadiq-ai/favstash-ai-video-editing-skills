import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const skill = path.join(root, "skills", "3-editing", "capture-style");
const pythonCommand = process.platform === "win32" ? "python" : "python3";
const python = spawnSync(pythonCommand, ["--version"]).status === 0;
const media = python && spawnSync("ffmpeg", ["-version"]).status === 0
  && spawnSync(pythonCommand, ["-c", "import cv2, numpy"]).status === 0;

// The skill installs as one folder, so the script has to run from a copy of it alone.
async function installAlone(context) {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "favstash-capture-style-"));
  context.after(async () => fs.rm(temporary, { recursive: true, force: true }));
  const installed = path.join(temporary, "capture-style");
  await fs.cp(skill, installed, { recursive: true });
  return { temporary, script: path.join(installed, "scripts", "measure_style.py") };
}

const run = (script, args) => spawnSync(pythonCommand, ["-B", script, ...args], { encoding: "utf8" });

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
  await fs.access(path.join(out, "beats.md"));
  assert.ok(measure.camera && measure.text, "camera and text measures are written");
  assert.equal(measure.kind_guessed, true, "without --kind the picture kind is marked as a guess");

  // An edit's own cut list replaces the picture's cuts; a hidden cut is reported but not counted.
  const cutList = path.join(temporary, "cuts.json");
  await fs.writeFile(cutList, JSON.stringify({ cuts: [{ start: 0 }, { start: 1.5 }, { start: 2.2, hidden: true }, { start: 3.0 }] }));
  const listed = run(script, ["measure", video, "--out", path.join(temporary, "listed.json"), "--cuts", cutList]);
  assert.equal(listed.status, 0, listed.stderr);
  const fromList = JSON.parse(await fs.readFile(path.join(temporary, "listed", "measure.json"), "utf8"));
  assert.equal(fromList.pace.cut_source, "cut list");
  assert.equal(fromList.pace.shots, 3);
  assert.equal(fromList.pace.cut_check.hidden, 1);
  assert.equal(fromList.pace.cut_check.picture_found_share, 1);

  const animated = path.join(temporary, "animated");
  const drawn = run(script, ["measure", video, "--out", animated, "--kind", "animated"]);
  assert.equal(drawn.status, 0, drawn.stderr);
  const kindMeasure = JSON.parse(await fs.readFile(path.join(animated, "measure.json"), "utf8"));
  assert.equal(kindMeasure.kind, "animated");
  assert.equal(kindMeasure.face_reliable, false);
  assert.equal(kindMeasure.kind_guessed, false);

  const stills = path.join(temporary, "stills");
  const grabbed = run(script, ["grab", video, "--at", "0.5,2.0", "--out", stills]);
  assert.equal(grabbed.status, 0, grabbed.stderr);
  assert.equal((await fs.readdir(stills)).filter((f) => f.endsWith(".png")).length, 2);
  const sheet = path.join(temporary, "side.jpg");
  const paired = run(script, ["sidebyside", "--ref", video, "--test", video, "--at", "0.5,2.0", "--test-at", "2.0,3.5", "--out", sheet]);
  assert.equal(paired.status, 0, paired.stderr);
  await fs.access(sheet);
});

test("capture-style warns when references are two styles and drops face rows for animation", { skip: !python && "python3 not available" }, async (context) => {
  const { temporary, script } = await installAlone(context);
  const ref = (file, wpm, cuts, kind = "camera") => ({
    format_version: 1, kind, face_reliable: kind === "camera", source: { file, length_s: 45 }, technical: { aspect: "9:16" },
    pace: { cuts_per_min: cuts, median_shot_s: 60 / cuts, transitions: { cut: 10 } },
    editing: { speaker_share: 0.2, jump_share: 0.5 }, framing: { face_h: 0.2 }, grade: { mean_l: 50, sat: 0.3 },
    audio: { lufs: -14, words_per_min: wpm, lines_per_min: 35 }, text: { y: 0.2 },
  });
  const write = async (name, data) => {
    const file = path.join(temporary, `${name}.json`);
    await fs.writeFile(file, JSON.stringify(data));
    return file;
  };
  const files = [await write("a", ref("a.mp4", 110, 24, "animated")), await write("b", ref("b.mp4", 114, 26, "animated")),
    await write("c", ref("c.mp4", 112, 22, "animated")), await write("d", ref("d.mp4", 158, 12, "animated")),
    await write("e", ref("e.mp4", 160, 13, "animated"))];
  const style = path.join(temporary, "style.json");
  const mixed = run(script, ["combine", ...files, "--name", "mixed", "--out", style]);
  assert.equal(mixed.status, 0, mixed.stderr);
  assert.match(mixed.stdout, /two styles/);
  const saved = JSON.parse(await fs.readFile(style, "utf8"));
  assert.deepEqual(saved.mixed.groups.map((g) => g.length).sort(), [2, 3]);
  assert.equal(saved.targets["framing.face_h"], undefined, "face rows are left out for animation");
  assert.equal(saved.targets["editing.speaker_share"], undefined);

  const one = run(script, ["combine", ...files.slice(0, 3), "--name", "one", "--out", style]);
  assert.doesNotMatch(one.stdout, /two styles/);
});

test("capture-style judges light per shot against the references' range and reads a measure folder", { skip: !python && "python3 not available" }, async (context) => {
  const { temporary, script } = await installAlone(context);
  const shots = (values) => values.map((mean_l, i) => ({ index: i + 1, start: i * 2, duration: 2, grade: { mean_l, sat: 0.3 } }));
  const ref = (file, values) => ({
    format_version: 1, kind: "animated", face_reliable: false, source: { file, length_s: 20 }, technical: { aspect: "9:16" },
    pace: { cuts_per_min: 24, transitions: { cut: 9 } }, editing: {}, framing: {}, text: {},
    grade: { mean_l: values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)], sat: 0.3 },
    audio: { lufs: -14, hit_db: -6 }, shots: shots(values),
  });
  const files = [];
  for (const [name, values] of [["a", [30, 35, 60, 62, 65]], ["b", [32, 58, 61, 63, 66]]]) {
    const file = path.join(temporary, `${name}.json`);
    await fs.writeFile(file, JSON.stringify(ref(`${name}.mp4`, values)));
    files.push(file);
  }
  const style = path.join(temporary, "style.json");
  assert.equal(run(script, ["combine", ...files, "--name", "scenes", "--out", style]).status, 0);
  const saved = JSON.parse(await fs.readFile(style, "utf8"));
  assert.ok(saved.scene_range["grade.mean_l"], "per-shot range is kept");
  assert.equal(saved.targets["audio.hit_db"].target, -6);

  // Mostly night scenes, each inside the references' range: the whole-video number is off, the scenes are fine.
  const night = path.join(temporary, "night");
  await fs.mkdir(night);
  await fs.writeFile(path.join(night, "measure.json"), JSON.stringify(ref("night.mp4", [31, 33, 34, 35, 60])));
  const report = path.join(temporary, "night-report.json");
  const compared = run(script, ["compare", "--style", style, "--measure", night, "--json", report]);
  assert.equal(compared.status, 0, compared.stderr);
  const rows = JSON.parse(await fs.readFile(report, "utf8")).rows;
  assert.match(rows.find((row) => row.label.startsWith("brightness")).verdict, /ok \(each scene in range\)/);

  // Too dark for most of its length: flagged, with the shots named.
  const dark = path.join(temporary, "dark");
  await fs.mkdir(dark);
  await fs.writeFile(path.join(dark, "measure.json"), JSON.stringify(ref("dark.mp4", [12, 14, 15, 60, 62])));
  const darkReport = path.join(temporary, "dark-report.json");
  const flagged = run(script, ["compare", "--style", style, "--measure", path.join(dark, "measure.json"), "--json", darkReport]);
  assert.match(flagged.stdout, /brightness: 60% of the time below the references' range 30\.\.65 \(shots at 0\.0, 2\.0, 4\.0 s\)/);
  assert.equal(JSON.parse(await fs.readFile(darkReport, "utf8")).scenes["grade.mean_l"].outside[0].side, "below");
});

test("capture-style reads word times nested in lines or as triples", { skip: !python && "python3 not available" }, async (context) => {
  const { temporary, script } = await installAlone(context);
  const sections = "## Formats\nx\n## Must keep\nx\n## Safe to change\nx\n## Checks\nx\n## Evidence\nx\n";
  const leaky = path.join(temporary, "leaky.md");
  await fs.writeFile(leaky, `# Leaky\nHook: the line nobody should ever copy.\n${sections}`);
  const text = "the line nobody should ever copy".split(" ");
  const timeline = { lines: [{ who: "sam", start: 0, end: 2, words: text.map((word, i) => ({ text: word, start: i * 0.3, end: i * 0.3 + 0.25 })) }] };
  const triples = text.map((word, i) => [i * 0.3, i * 0.3 + 0.25, word]);
  for (const [name, data] of [["timeline", timeline], ["triples", triples]]) {
    const words = path.join(temporary, `${name}.json`);
    await fs.writeFile(words, JSON.stringify(data));
    const result = run(script, ["check", leaky, "--words", words]);
    assert.equal(result.status, 1, `${name}: ${result.stdout}`);
    assert.match(result.stdout, /spoken words/);
  }
});
