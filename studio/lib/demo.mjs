import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { atomicManifest, LOG, VERSION } from "./contract.mjs";
import { hub, manifestAt } from "./workspace.mjs";

export async function createDemo() {
  const workspace = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "favstash-demo-")));
  const brands = [
    { id: "signal", name: "Signal Lab", color: "#b69bff" },
    { id: "field", name: "Field Notes", color: "#63e6e2" },
    { id: "foundry", name: "Motion Foundry", color: "#ffb67a" },
    { id: "after-hours", name: "After Hours", color: "#fd83ba" },
  ];
  const projects = [
    ["signal", "desk-series", "The desk series"],
    ["field", "out-in-the-field", "Out in the field"],
    ["foundry", "motion-studies", "Motion studies"],
    ["after-hours", "night-shift", "Night shift"],
  ];
  const reels = [
    ["signal", "desk-series", "The edit that saved the hook", "render", .72, "adaptive-glass", "Finishing the motion pass"],
    ["field", "out-in-the-field", "Three shots, one story", "review", .95, "paper-grid", "First cut ready for a watch"],
    ["foundry", "motion-studies", "Make it move", "edit", .54, "product-motion-ads", "Building the product reveal"],
    ["after-hours", "night-shift", "The 30-second story", "script", .32, "cartoon-character", "Tightening the opening line"],
    ["signal", "desk-series", "Start with the outcome", "ready", 1, "breakout-card", "Final approved for scheduling"],
    ["foundry", "motion-studies", "From doodle to motion", "scheduled", 1, "animated-explainer", "On the content calendar"],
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
      format: "9:16", poster: "poster.jpg", final: hasExport ? "preview.mp4" : null,
      versions: hasExport ? [{ file: "preview.mp4", note: "Synthetic demo export" }] : [],
      favstash: { status: stage === "scheduled" ? "scheduled" : "not-scheduled", postIds: [], channels: [] },
      storage: { keep: ["poster.jpg"], clearable: [] }, updatedAt,
    });
    await fs.writeFile(path.join(directory, LOG), JSON.stringify({ t: updatedAt, event: "stage", note }) + "\n");
  }
  return workspace;
}
