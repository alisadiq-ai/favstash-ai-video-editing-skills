#!/usr/bin/env node
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "../lib/args.mjs";
import { brandsPath, listBrands } from "../lib/brands.mjs";
import { pathExists } from "../lib/files.mjs";
import { studioPath } from "../lib/paths.mjs";
import { commandStatus } from "../lib/process.mjs";

const args = parseArgs(process.argv.slice(2));
const workspace = path.resolve(typeof args.workspace === "string" ? args.workspace : process.cwd());
const runtime = path.join(studioPath(workspace), "runtime");
const hyperframesBinary = path.join(runtime, "node_modules", ".bin", "hyperframes");
const hyperframesInstalled = await pathExists(hyperframesBinary);
const hyperframesStatus = hyperframesInstalled ? commandStatus(hyperframesBinary, ["--version"], { timeout: 20_000 }) : null;
const gsapFile = path.join(runtime, "node_modules", "gsap", "dist", "gsap.min.js");
const favstash = commandStatus("favstash", ["--version"]);
const favstashVersion = favstash.version?.match(/\d+\.\d+\.\d+/)?.[0] ?? null;
const [favstashMajor = 0, favstashMinor = 0] = (favstashVersion ?? "").split(".").map(Number);

const nodeMajor = Number(process.versions.node.split(".")[0]);
// Optional: the paper-grid and breakout-card builders and the duplicate check run on Python.
const python = commandStatus("python3", ["--version"]);
const pythonModule = (module) => python.available && commandStatus("python3", ["-c", `import ${module}`]).available;
// The free local voice: `hyperframes tts` runs Kokoro on HYPERFRAMES_PYTHON, which voice.py points at the workspace
// venv (.favstash-studio/venv) when the current Python lacks the packages. Check that same interpreter.
const venvPython = path.join(studioPath(workspace), "venv", process.platform === "win32" ? path.join("Scripts", "python.exe") : path.join("bin", "python"));
const venvAvailable = await pathExists(venvPython);
const voicePython = process.env.HYPERFRAMES_PYTHON || (venvAvailable ? venvPython : python.available ? "python3" : null);
const voiceModules = (modules) => Boolean(voicePython) && commandStatus(voicePython, ["-c", `import ${modules}`]).available;
// voice.py times every word with `hyperframes transcribe`, which needs Parakeet or whisper.cpp's whisper-cli. HyperFrames
// tries to install whisper-cli on first use; when that fails, the reel stops halfway. Look where HyperFrames looks.
const whisperBuild = path.join(os.homedir(), ".cache", "hyperframes", "whisper", "whisper.cpp", "build");
const transcriber = [
  process.env.HYPERFRAMES_PARAKEET, path.join(os.homedir(), ".venvs", "parakeet", "bin", "parakeet-mlx"), "parakeet-mlx",
  process.env.HYPERFRAMES_WHISPER_PATH, "whisper-cli", "/opt/homebrew/bin/whisper-cli", "/usr/local/bin/whisper-cli",
  path.join(whisperBuild, "bin", "whisper-cli"), path.join(whisperBuild, "whisper-cli"),
].filter(Boolean).find((command) => commandStatus(command, ["--help"]).available) ?? null;
const checks = {
  node: {
    available: nodeMajor >= 22,
    version: process.versions.node,
    required: ">=22",
  },
  npm: commandStatus("npm", ["--version"]),
  ffmpeg: commandStatus("ffmpeg", ["-version"]),
  ffprobe: commandStatus("ffprobe", ["-version"]),
  ytDlp: commandStatus("yt-dlp", ["--version"]),
  hyperframes: {
    available: Boolean(hyperframesStatus?.available),
    version: hyperframesStatus?.version ?? null,
    expected: "0.8.32",
    location: hyperframesBinary,
    error: hyperframesStatus?.error ?? null,
  },
  gsap: {
    available: await pathExists(gsapFile),
    expected: "3.14.2",
    location: gsapFile,
  },
  python: { available: python.available, version: python.version, note: "Optional: paper-grid, breakout-card and the duplicate check" },
  pythonNumpy: { available: pythonModule("numpy") },
  pythonOpenCv: { available: pythonModule("cv2"), note: "breakout-card plates (pip install opencv-python)" },
  pythonPdq: { available: pythonModule("pdqhash") && pythonModule("scipy"), note: "duplicate check (pip install pdqhash scipy)" },
  pythonPlaywright: { available: pythonModule("playwright"), note: "paper-grid page captures and snapshots (pip install playwright)" },
  swiftc: { available: process.platform === "darwin" && commandStatus("swiftc", ["--version"]).available, note: "breakout-card built-in matte on macOS; elsewhere pass --matte" },
  freeVoice: {
    available: voiceModules("numpy, kokoro_onnx, soundfile"),
    python: voicePython,
    venv: venvAvailable ? venvPython : null,
    note: "Free local voice (Kokoro through hyperframes tts) for voice.py: numpy, kokoro-onnx, soundfile",
  },
  wordTiming: {
    available: Boolean(transcriber),
    location: transcriber,
    note: "Word times for voice.py (hyperframes transcribe): whisper-cli from whisper.cpp, or parakeet-mlx",
  },
  // Optional: the preferred FavStash route for local coding agents.
  favstashCli: {
    available: favstash.available && (favstashMajor > 0 || favstashMinor >= 4),
    version: favstashVersion,
    required: ">=0.4.0",
    note: "Installation only. Run favstash doctor for the authenticated connection check.",
  },
};

// The studio checkout: a clone of this pack used as the workspace, updated with git pull.
// Local edits to its tracked files would collide with updates, so they're reported.
const pack = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const gitIn = (cwd, ...rest) => spawnSync("git", rest, { cwd, encoding: "utf8" });
let studioCheckout = null;
if ((await fs.realpath(pack).catch(() => pack)) === (await fs.realpath(workspace).catch(() => workspace))
    && gitIn(workspace, "rev-parse", "--is-inside-work-tree").stdout.trim() === "true") {
  const edited = gitIn(workspace, "status", "--porcelain", "--untracked-files=no").stdout
    .split("\n").filter(Boolean).map(line => line.slice(3));
  const behind = Number(gitIn(workspace, "rev-list", "--count", "HEAD..@{u}").stdout.trim()) || 0;
  studioCheckout = {
    editedTrackedFiles: edited,
    behindUpstream: behind,
    brands: (await listBrands(workspace).catch(() => [])).length,
    brandsRepository: await pathExists(path.join(brandsPath(workspace), ".git")),
    leakGuard: gitIn(workspace, "config", "core.hooksPath").stdout.trim() === ".githooks",
    skillsLinked: await pathExists(path.join(workspace, ".claude", "skills", "edit-video")),
  };
}

const report = {
  schemaVersion: 1,
  workspace,
  studioInitialized: await pathExists(studioPath(workspace)),
  coreReady: checks.node.available && checks.npm.available && checks.ffmpeg.available && checks.ffprobe.available,
  referenceAnalysisReady: checks.ytDlp.available,
  renderReady: checks.node.available && checks.ffmpeg.available && checks.ffprobe.available && checks.hyperframes.available,
  glassReady: checks.node.available && checks.ffprobe.available && checks.hyperframes.available && checks.gsap.available,
  productMotionAdsReady: checks.node.available && checks.ffmpeg.available && checks.hyperframes.available && checks.gsap.available,
  paperGridReady: checks.hyperframes.available && checks.gsap.available && checks.python.available,
  breakoutCardReady: checks.hyperframes.available && checks.gsap.available && checks.pythonNumpy.available && checks.pythonOpenCv.available,
  duplicateCheckReady: checks.ffmpeg.available && checks.pythonNumpy.available && checks.pythonPdq.available,
  freeVoiceReady: checks.ffmpeg.available && checks.hyperframes.available && checks.freeVoice.available && checks.wordTiming.available,
  wordTimingReady: checks.ffmpeg.available && checks.hyperframes.available && checks.wordTiming.available,
  checks,
  studioCheckout,
  guidance: [
    studioCheckout?.editedTrackedFiles.length && `Studio files changed locally (${studioCheckout.editedTrackedFiles.slice(0, 5).join(", ")}): updates may collide with them. Move brand-specific changes into brands/, and offer generic fixes upstream as a pull request.`,
    studioCheckout?.behindUpstream && `The studio is ${studioCheckout.behindUpstream} commit(s) behind: run npm run update.`,
    studioCheckout && (!studioCheckout.brandsRepository || !studioCheckout.leakGuard) && "Run npm run brand -- init: it makes brands/ your own private repository and turns on the leak guard.",
    studioCheckout && !studioCheckout.skillsLinked && "Run npm run brand -- link so Claude Code and Codex find the studio's and your brands' skills.",
    !checks.node.available && "Install Node.js 22 or newer.",
    (!checks.ffmpeg.available || !checks.ffprobe.available) && "Install an FFmpeg build that includes ffprobe.",
    !checks.ytDlp.available && "Install yt-dlp before URL-based reference analysis (for example: brew install yt-dlp or follow the official installer).",
    (!checks.hyperframes.available || !checks.gsap.available) && "If this edit needs HyperFrames, the glass scaffold or a product ad, run: node <skill>/scripts/init-workspace.mjs --workspace <path> --install",
    !checks.python.available && "Optional: install Python 3 for the paper-grid and breakout-card styles and the duplicate check.",
    checks.python.available && !(checks.pythonNumpy.available && checks.pythonOpenCv.available) && "Optional: pip install numpy opencv-python for breakout-card plates.",
    checks.python.available && !checks.pythonPdq.available && "Optional: pip install pdqhash scipy numpy for the duplicate check.",
    checks.python.available && !checks.freeVoice.available && `Optional, for the free local voice: python3 -m venv "${path.join(studioPath(workspace), "venv")}", then install numpy kokoro-onnx soundfile with that venv's pip. voice.py finds the venv on its own.`,
    !checks.wordTiming.available && "Optional, for voiced reels (the free voice or your own recording): install whisper.cpp so whisper-cli is on PATH (macOS: brew install whisper.cpp; elsewhere: https://github.com/ggml-org/whisper.cpp#building), or set HYPERFRAMES_WHISPER_PATH to it.",
    !checks.favstashCli.available && "Optional: for FavStash in Codex or Claude Code, install the CLI with npm install -g @sketric/favstash-mcp@latest (see publish-and-analyze).",
  ].filter(Boolean),
};

if (args.json) {
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} else {
  const icon = (ready) => ready ? "✓" : "✗";
  console.log("FavStash creator-loop tools");
  console.log(`Workspace: ${workspace}`);
  console.log(`${icon(checks.node.available)} Node ${checks.node.version} (requires ${checks.node.required})`);
  console.log(`${icon(checks.npm.available)} npm${checks.npm.version ? ` ${checks.npm.version}` : ""}`);
  console.log(`${icon(checks.ffmpeg.available)} FFmpeg`);
  console.log(`${icon(checks.ffprobe.available)} FFprobe`);
  console.log(`${icon(checks.ytDlp.available)} yt-dlp — required for URL reference analysis`);
  console.log(`${icon(checks.hyperframes.available)} HyperFrames ${checks.hyperframes.version ?? checks.hyperframes.expected} workspace runtime`);
  console.log(`${icon(checks.gsap.available)} GSAP ${checks.gsap.expected} for coded compositions`);
  console.log(`${icon(checks.python.available)} Python 3 — optional, for paper-grid, breakout-card and the duplicate check`);
  console.log(`${icon(report.breakoutCardReady)} breakout-card plates (numpy, opencv-python)${checks.swiftc.available ? " with the built-in macOS matte" : ""}`);
  console.log(`${icon(report.duplicateCheckReady)} duplicate check (pdqhash, scipy)`);
  console.log(`${icon(report.freeVoiceReady)} free local voice (Kokoro: numpy, kokoro-onnx, soundfile)${checks.freeVoice.python ? ` on ${checks.freeVoice.python}` : ""}`);
  console.log(`${icon(report.wordTimingReady)} word timing for voiced reels (whisper-cli or parakeet-mlx)${transcriber ? `: ${transcriber}` : ""}`);
  if (studioCheckout) {
    console.log(`${icon(!studioCheckout.editedTrackedFiles.length)} Studio checkout${studioCheckout.editedTrackedFiles.length ? ` with ${studioCheckout.editedTrackedFiles.length} locally changed file(s)` : ", unmodified"}; ${studioCheckout.brands} brand(s); leak guard ${studioCheckout.leakGuard ? "on" : "off"}`);
  }
  console.log(`${icon(checks.favstashCli.available)} FavStash CLI${checks.favstashCli.version ? ` ${checks.favstashCli.version}` : ""} — optional, for planning and publishing`);
  if (report.guidance.length) {
    console.log("\nNext steps:");
    for (const item of report.guidance) console.log(`- ${item}`);
  }
}

if (args.strict && !report.renderReady) process.exitCode = 1;
