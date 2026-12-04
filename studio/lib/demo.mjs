import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { atomicManifest, LOG, VERSION } from "./contract.mjs";
import { hub, manifestAt } from "./workspace.mjs";

// Placeholder names on purpose: the demo shows the shape of a busy studio (brands, their projects and the
// videos in each), not anybody's real channels.
// No greens: in Show mode a green ring means a video is done.
const BRAND_COLORS = ["#6b9bff", "#f0a3e3", "#fbbf24", "#fb923c", "#a78bfa", "#22d3ee", "#f87171", "#e879f9", "#d4a373", "#38bdf8"];
// Videos per project, brand by brand: Brand A has two projects with 3 and 2 videos, and so on.
const PLAN = [[3, 2], [2, 2, 1], [4], [2, 2], [3, 1], [2, 2], [3], [2, 1, 2], [3], [2, 2]];
const PROJECT_NAMES = ["Project 1", "Project 2", "Project X"];
const TILES = ["adaptive-glass", "paper-grid", "product-motion-ads", "cartoon-character", "breakout-card", "animated-explainer",
  "blender-director", "3d-character", "film-styles", "motion-effects", "text-over-footage"];
// One stage per video, cycled so every brand has something planned, something in the works and something done.
const CYCLE = [["edit", "Cutting, captions and sound"], ["brief", "New brief from a saved reference"], ["script", "Drafting the hook"],
  ["render", "Rendering the final frames"], ["review", "v01 is ready for your review"], ["storyboard", "Planning seven shots"],
  ["edit", "Building the product reveal"], ["posted", "Posted on Instagram and TikTok"], ["script", "Tightening the opening line"],
  ["ready", "Approved. Ready to schedule"], ["edit", "Finishing the motion pass"], ["scheduled", "On the content calendar"],
  ["brief", "Waiting for footage"], ["storyboard", "Choosing the B-roll"]];

export async function createDemo() {
  const workspace = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "favstash-demo-")));
  const brands = PLAN.map((_, b) => ({ id: `brand-${String.fromCharCode(97 + b)}`, name: `Brand ${String.fromCharCode(65 + b)}`, color: BRAND_COLORS[b] }));
  const projects = [];
  const reels = [];
  PLAN.forEach((sizes, b) => sizes.forEach((size, p) => {
    const project = `${brands[b].id}-project-${p === 2 ? "x" : p + 1}`;
    projects.push([brands[b].id, project, PROJECT_NAMES[p]]);
    for (let v = 0; v < size; v += 1) {
      const n = reels.length;
      const [stage, note] = CYCLE[n % CYCLE.length];
      const progress = ["ready", "scheduled", "posted"].includes(stage) ? 1 : stage === "review" ? .95 : Math.round((.18 + (n * 37 % 70) / 100) * 100) / 100;
      reels.push([brands[b].id, project, `Video ${n + 1}`, stage, progress, TILES[n % TILES.length], note, `video-${n + 1}`]);
    }
  }));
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
  for (const [index, [brand, project, title, stage, progress, image, note, id]] of reels.entries()) {
    const directory = path.join(workspace, project, id);
    await fs.mkdir(directory);
    await fs.copyFile(new URL(`../../assets/previews/tiles/${image}.jpg`, import.meta.url), path.join(directory, "poster.jpg"));
    const hasExport = ["ready", "review"].includes(stage);
    if (hasExport) {
      await fs.copyFile(new URL("../demo/preview.mp4", import.meta.url), path.join(directory, "preview.mp4"));
    }
    const updatedAt = new Date(Date.now() - index * 25_000).toISOString();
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
  ["brand-a", "brand-a-project-1", "text-over-footage"],
  ["brand-c", "brand-c-project-1", "3d-character"],
  ["brand-f", "brand-f-project-2", "film-styles"],
  ["brand-h", "brand-h-project-x", "motion-effects"],
];
// Spreads the work out: each reel moves on every third tick, so the demo stays busy for minutes, not seconds.
const turn = directory => [...directory].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 3;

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
  let made = 0;
  const waited = new Map();
  const spawned = [];
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    tick += 1;
    try {
      const found = await demoReels(workspace);
      made ||= found.length;
      for (const { directory, data } of found) {
        const now = new Date().toISOString();
        if (NEXT[data.stage]) {
          if ((tick + turn(directory)) % 3) continue;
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
        const [brand, project, image] = IDEAS[(tick / spawnEvery - 1) % IDEAS.length];
        made += 1;
        const id = `video-${made}`;
        const title = `Video ${made}`;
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
