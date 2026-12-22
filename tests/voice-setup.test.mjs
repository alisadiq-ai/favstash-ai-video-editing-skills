import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { pathExists } from "../skills/3-editing/edit-video/lib/files.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

test("the doctor reports a missing transcriber and finds one where HyperFrames does", { skip: process.platform === "win32" }, async (context) => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "favstash-doctor-test-"));
  context.after(async () => fs.rm(home, { recursive: true, force: true }));
  const doctor = (env = {}) => JSON.parse(spawnSync(process.execPath, [
    path.join(root, "skills/3-editing/edit-video/scripts/doctor.mjs"), "--workspace", home, "--json",
  ], { encoding: "utf8", env: { HOME: home, PATH: "/usr/bin:/bin", ...env } }).stdout);

  // The fixed Homebrew paths can't be hidden, so the missing case needs a machine without them.
  const installed = await Promise.all(["/opt/homebrew/bin/whisper-cli", "/usr/local/bin/whisper-cli", "/usr/bin/whisper-cli"].map(pathExists));
  if (!installed.some(Boolean)) {
    const missing = doctor();
    assert.equal(missing.checks.wordTiming.available, false);
    assert.equal(missing.freeVoiceReady, false);
    assert.ok(missing.guidance.some((line) => line.includes("whisper-cli")));
  }
  const whisper = path.join(home, "whisper-cli");
  await fs.writeFile(whisper, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  const found = doctor({ HYPERFRAMES_WHISPER_PATH: whisper });
  assert.equal(found.checks.wordTiming.location, whisper);
  assert.ok(!found.guidance.some((line) => line.includes("whisper-cli")));
});

test("documented HyperFrames renders use a quality the CLI accepts", async () => {
  for (const file of await fs.readdir(path.join(root, "skills"), { recursive: true })) {
    if (!file.endsWith(".md")) continue;
    const text = await fs.readFile(path.join(root, "skills", file), "utf8");
    for (const [, quality] of text.matchAll(/hyperframes render[^`]*?--quality (\w+)/g)) {
      assert.match(quality, /^(draft|standard|high)$/, `${file}: --quality ${quality}`);
    }
  }
});
