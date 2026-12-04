import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { atomicManifest, LOG, VERSION } from "./contract.mjs";
import { hub, manifestAt } from "./workspace.mjs";

export async function createDemo() {
  const workspace = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "favstash-demo-")));
  const brands = [
    { id: "signal", name: "Signal Lab", color: "#6b9bff" },
    { id: "field", name: "Field Notes", color: "#34d399" },
    { id: "foundry", name: "Motion Foundry", color: "#fbbf24" },
    { id: "after-hours", name: "After Hours", color: "#f0a3e3" },
  ];
  const projects = [
    ["signal", "desk-series", "The desk series"],
    ["field", "out-in-the-field", "Out in the field"],
    ["foundry", "motion-studies", "Motion studies"],
    ["after-hours", "night-shift", "Night shift"],
    ["signal", "launch-week", "Launch week"],
    ["after-hours", "late-takes", "Late takes"],
  ];
  const reels = [
    ["signal", "desk-series", "The edit that saved the hook", "render", .72, "adaptive-glass", "Finishing the motion pass"],
    ["field", "out-in-the-field", "Three shots, one story", "review", .95, "paper-grid", "First cut ready for a watch"],
    ["foundry", "motion-studies", "Make it move", "edit", .54, "product-motion-ads", "Building the product reveal"],
    ["after-hours", "night-shift", "The 30-second story", "script", .32, "cartoon-character", "Tightening the opening line"],
    ["signal", "desk-series", "Start with the outcome", "ready", 1, "breakout-card", "Final approved for scheduling"],
    ["foundry", "motion-studies", "From doodle to motion", "scheduled", 1, "animated-explainer", "On the content calendar"],
    ["signal", "launch-week", "Behind the build", "edit", .35, "blender-director", "Cutting the b-roll"],
    ["after-hours", "late-takes", "One more thing", "posted", 1, "paper-grid", "Posted on Instagram and TikTok"],
  ];
  await fs.mkdir(hub(workspace));
  await atomicManifest(manifestAt(hub(workspace)), {
    schema: VERSION, kind: "workspace", name: "Demo workspace", roots: ["."], brands, port: 4800,
  });
  const now = new Date().toISOString();
  for (const [brand, id, title] of projects) {
    const directory = path.join(workspace, id);
    await fs.mkdir(directory);
    await atomicManifest(manifestAt(directory), { schema: VERSION, kind: "project", id, title, brand,
      status: "active", updatedAt: now });
  }
  for (const [index, [brand, project, title, stage, progress, image, note]] of reels.entries()) {
    const id = image;
    const directory = path.join(workspace, project, id);
    await fs.mkdir(directory);
    await fs.copyFile(new URL(`../../assets/previews/tiles/${image}.jpg`, import.meta.url), path.join(directory, "poster.jpg"));
    const hasExport = ["ready", "review"].includes(stage);
    if (hasExport) {
      await fs.copyFile(new URL("../demo/preview.mp4", import.meta.url), path.join(directory, "preview.mp4"));
    }
    const updatedAt = new Date(Date.now() - index * 45_000).toISOString();
    await atomicManifest(manifestAt(directory), {
      schema: VERSION, kind: "reel", id, title, brand, project, stage, progress, note,
      agent: { app: index % 3 === 1 ? "codex" : "claude-code", session: `demo-${index}` },
      format: "9:16", poster: "poster.jpg", final: hasExport ? "preview.mp4" : null,
      versions: hasExport ? [{ file: "preview.mp4", note: "Synthetic demo export" }] : [],
      favstash: { status: stage === "scheduled" || stage === "posted" ? stage : "not-scheduled", postIds: [], channels: [] },
      storage: { keep: ["poster.jpg"], clearable: [] }, updatedAt,
    });
    await fs.writeFile(path.join(directory, LOG), JSON.stringify({ t: updatedAt, event: "stage", note }) + "\n");
  }
  return workspace;
}

const NEXT = { brief: "script", script: "storyboard", storyboard: "edit", edit: "render", render: "review" };
const NOTES = {
  script: "Drafting the hook and the comment keyword",
  storyboard: "Planning seven shots",
  edit: "Cutting, captions and sound",
  render: "Rendering the final frames",
  review: "v01 is ready for your review",
  ready: "Approved. Ready to schedule",
  scheduled: "On the FavStash calendar",
};
const IDEAS = [
  ["signal", "desk-series", "The two-minute rule", "text-over-footage"],
  ["after-hours", "night-shift", "Last call", "3d-character"],
  ["field", "out-in-the-field", "Walk and talk", "film-styles"],
  ["foundry", "motion-studies", "Spin the logo", "motion-effects"],
];

async function demoReels(workspace) {
  const found = [];
  for (const project of await fs.readdir(workspace, { withFileTypes: true })) {
    if (!project.isDirectory() || project.name.startsWith(".")) continue;
    for (const reel of await fs.readdir(path.join(workspace, project.name), { withFileTypes: true })) {
      if (!reel.isDirectory()) continue;
      const directory = path.join(workspace, project.name, reel.name);
      try {
        found.push({ directory, data: JSON.parse(await fs.readFile(manifestAt(directory), "utf8")) });
      } catch {
        // A reel being written right now is picked up on the next tick.
      }
    }
  }
  return found;
}

async function record(directory, data, event) {
  await atomicManifest(manifestAt(directory), data);
  await fs.appendFile(path.join(directory, LOG), JSON.stringify({ t: data.updatedAt, agent: data.agent?.app, event, stage: data.stage, progress: data.progress, note: data.note }) + "\n");
}

// Moves the synthetic demo workspace along so the live view has something to show:
// active reels advance, approved reels get scheduled and a new reel starts every few ticks.
export function driveDemo(workspace, { every = 2500, spawnEvery = 8, keep = 3 } = {}) {
  let tick = 0;
  let busy = false;
  const waited = new Map();
  const spawned = [];
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    tick += 1;
    try {
      for (const { directory, data } of await demoReels(workspace)) {
        const now = new Date().toISOString();
        if (NEXT[data.stage]) {
          const progress = Math.min(1, Math.round((data.progress + (data.stage === "render" ? .08 : .05)) * 100) / 100);
          const advance = progress >= 1;
          const stage = advance ? NEXT[data.stage] : data.stage;
          const cut = stage === "review" && !data.final;
          if (cut) await fs.copyFile(new URL("../demo/preview.mp4", import.meta.url), path.join(directory, "preview.mp4"));
          await record(directory, { ...data, stage, progress: advance ? (stage === "review" ? .9 : .05) : progress,
            note: advance ? NOTES[stage] : data.note, updatedAt: now,
            ...(cut ? { final: "preview.mp4", versions: [{ file: "preview.mp4", note: "v01 · first full cut" }],
              storage: { keep: ["poster.jpg", "preview.mp4"], clearable: [] } } : {}) }, advance ? "stage" : "progress");
          continue;
        }
        const age = (waited.get(directory) ?? 0) + 1;
        waited.set(directory, age);
        if (data.stage === "review" && age > 10) {
          waited.delete(directory);
          await record(directory, { ...data, stage: "ready", progress: 1, note: NOTES.ready, updatedAt: now }, "approved");
        } else if (data.stage === "ready" && age > 14) {
          waited.delete(directory);
          const scheduledFor = new Date(Date.now() + 86_400_000).toISOString();
          await record(directory, { ...data, stage: "scheduled", note: NOTES.scheduled, updatedAt: now,
            favstash: { ...data.favstash, status: "scheduled", scheduledFor } }, "scheduled");
        }
      }
      if (tick % spawnEvery === 0) {
        const [brand, project, title, image] = IDEAS[(tick / spawnEvery - 1) % IDEAS.length];
        const id = `${image}-${tick}`;
        const directory = path.join(workspace, project, id);
        await fs.mkdir(directory);
        await fs.copyFile(new URL(`../../assets/previews/tiles/${image}.jpg`, import.meta.url), path.join(directory, "poster.jpg"));
        await record(directory, { schema: VERSION, kind: "reel", id, title, brand, project, stage: "brief", progress: .1,
          note: "New brief from a saved reference", agent: { app: tick % 16 ? "claude-code" : "codex", session: `demo-${id}` },
          format: "9:16", poster: "poster.jpg", final: null, versions: [],
          favstash: { status: "not-scheduled", postIds: [], channels: [] },
          storage: { keep: ["poster.jpg"], clearable: [] }, updatedAt: new Date().toISOString() }, "created");
        spawned.push(directory);
        if (spawned.length > keep) await fs.rm(spawned.shift(), { recursive: true, force: true });
      }
    } catch {
      // The demo is best effort; the next tick tries again.
    } finally {
      busy = false;
    }
  }, every);
  return () => clearInterval(timer);
}
