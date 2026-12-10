#!/usr/bin/env node
import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import process from "node:process";
import { parseArgs } from "../lib/args.mjs";
import { writeJson } from "../lib/files.mjs";
import { createRunId, resolveWorkspace, studioPath } from "../lib/paths.mjs";

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log("Usage: node <skill>/scripts/new-edit.mjs [--workspace <path>] --slug <name> [--brand <id>] [--project <id>] [--agent <claude-code|codex> --session <id>]");
  process.exit(0);
}
const workspace = resolveWorkspace(typeof args.workspace === "string" ? args.workspace : process.cwd());
const slug = typeof args.slug === "string" ? args.slug : "untitled-edit";
const { brand, project, agent, session } = args;
for (const [label, value] of Object.entries({ brand, project })) {
  if (value !== undefined && (typeof value !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(value))) {
    throw new Error(`Invalid ${label} id`);
  }
}
if ((agent !== undefined || session !== undefined) && (!["claude-code", "codex"].includes(agent) || typeof session !== "string" || !session.trim())) {
  throw new Error("Use --agent claude-code or codex with the exact --session id");
}
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

// A reel for a brand that has its own folder lives with that brand, by month, so it stays
// beside the brand's rules and moves with the creator's private brands repository.
async function editsRoot() {
  if (brand !== undefined) {
    const folder = path.join(workspace, "brands", brand);
    const isBrand = await fs.lstat(path.join(folder, "studio.json")).then(info => info.isFile(), error => {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return false;
      throw error;
    });
    if (isBrand) {
      const now = new Date();
      const month = `${String(now.getFullYear()).slice(2)}-${String(now.getMonth() + 1).padStart(2, "0")}-${MONTHS[now.getMonth()]}`;
      return path.join(folder, "edits", month);
    }
  }
  return path.join(studioPath(workspace), "edits");
}

const edits = await editsRoot();
await fs.mkdir(edits, { recursive: true });

let edit;
let runId;
for (let attempt = 0; attempt < 5; attempt += 1) {
  runId = createRunId(slug);
  const candidate = path.join(edits, runId);
  try {
    await fs.mkdir(candidate);
    edit = candidate;
    break;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
}
if (!edit) throw new Error("Could not allocate a unique edit run ID");
for (const directory of ["input", "references", "analysis", "assets", "work", "previews", "exports", "reports"]) {
  await fs.mkdir(path.join(edit, directory));
}
await writeJson(path.join(edit, "edit.json"), {
  schemaVersion: 1,
  runId,
  createdAt: new Date().toISOString(),
  status: "editing",
  selectedExport: null,
}, { exclusive: true });
await writeJson(path.join(edit, "asset-ledger.json"), {
  schemaVersion: 1,
  runId,
  assets: [],
}, { exclusive: true });
const updatedAt = new Date().toISOString();
const sidecar = path.join(edit, "studio.json");
const temporary = path.join(edit, `.studio.json.${randomUUID()}.tmp`);
try {
  await writeJson(temporary, {
    schema: "favstash-studio/0.1",
    kind: "reel",
    id: runId,
    title: slug.trim() || "Untitled edit",
    brand,
    project,
    format: "9:16",
    stage: "brief",
    progress: 0,
    agent: agent ? { app: agent, session } : undefined,
    storage: { keep: ["input/", "exports/"], clearable: ["work/", "previews/"] },
    favstash: { status: "not-scheduled", postIds: [], scheduledFor: null, channels: [] },
    updatedAt,
  }, { exclusive: true });
  await fs.rename(temporary, sidecar);
} finally {
  await fs.rm(temporary, { force: true });
}
await fs.writeFile(path.join(edit, "studio.log.ndjson"), JSON.stringify({ t: updatedAt, event: "created", stage: "brief", agent, session }) + "\n", { flag: "wx" });
console.log(edit);
