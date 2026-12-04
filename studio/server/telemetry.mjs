import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { directories, readSmall } from "../lib/workspace.mjs";

const execute = promisify(execFile);
const stats = () => ({ output: 0, cached: 0, replies: 0 });

export function cpuSampler() {
  const sample = () => os.cpus().reduce((result, { times }) => ({
    idle: result.idle + times.idle, total: result.total + Object.values(times).reduce((a, b) => a + b, 0),
  }), { idle: 0, total: 0 });
  let previous = sample();
  return () => {
    const next = sample();
    const elapsed = next.total - previous.total;
    const used = elapsed ? 1 - (next.idle - previous.idle) / elapsed : 0;
    previous = next;
    return Math.round(used * 100);
  };
}

// os.freemem() on macOS counts only completely free pages, so memory always looks full.
// Inactive and speculative pages can be reclaimed at once, so count them as available, as psutil does.
async function availableMemory() {
  if (process.platform !== "darwin") return os.freemem();
  const { stdout } = await execute("vm_stat", [], { timeout: 2500 });
  const pageSize = Number(stdout.match(/page size of (\d+) bytes/)?.[1]);
  const pages = name => Number(stdout.match(new RegExp(`Pages ${name}:\\s+(\\d+)`))?.[1] ?? 0);
  const available = (pages("free") + pages("speculative") + pages("inactive")) * pageSize;
  return available > 0 ? available : os.freemem();
}

export async function system(workspace, cpu) {
  const [disk, processes, memory] = await Promise.allSettled([
    fs.statfs(workspace),
    process.platform === "win32" ? Promise.resolve(null) : execute("ps", ["-A", "-o", "comm="], { timeout: 2500 }),
    availableMemory(),
  ]);
  const volume = disk.value;
  return {
    cpu: cpu(), cores: os.cpus().length, load: os.loadavg()[0],
    memory: { total: os.totalmem(), available: memory.value ?? os.freemem() },
    disk: volume ? { total: volume.blocks * volume.bsize, available: volume.bavail * volume.bsize } : null,
    workers: processes.value ? processes.value.stdout.split("\n").filter(line => /(?:^|\/|\s)(ffmpeg|blender|hyperframes)\s*$/i.test(line)).length : null,
  };
}

export async function favstashStatus() {
  try {
    const { stdout } = await execute("favstash", ["auth", "status"], { timeout: 2500, maxBuffer: 16384 });
    const status = JSON.parse(stdout);
    if (status.authenticated && status.expired) return "expired";
    return status.authenticated ? "signed-in" : "signed-out";
  } catch (error) {
    return error.code === "ENOENT" ? "unavailable" : "unknown";
  }
}

export async function renderQueue(workspace, lockDir) {
  if (!lockDir) return null;
  const directory = path.resolve(workspace, lockDir);
  const stem = directory.endsWith(".lock") ? directory.slice(0, -5) : null;
  const [pid, label, waiting, paused] = await Promise.all([
    readSmall(path.join(directory, "pid"), 512).catch(() => ""),
    readSmall(path.join(directory, "label"), 4096).catch(() => ""),
    stem ? directories(`${stem}.q`) : [],
    stem ? directories(`${stem}.paused`) : [],
  ]);
  return { running: /^\d+$/.test(pid.trim()) ? label.trim().slice(0, 120) || "Render process" : null,
    waiting: waiting.length, paused: paused.length };
}

async function collectFiles(root, depth, after, files) {
  if (!depth) return;
  for (const entry of await directories(root)) {
    const file = path.join(root, entry.name);
    if (entry.isDirectory()) await collectFiles(file, depth - 1, after, files);
    if (entry.isFile() && entry.name.endsWith(".jsonl")) {
      const info = await fs.stat(file).catch(() => null);
      if (info?.mtimeMs >= after) files.push(file);
    }
  }
}

export async function usage({ home = os.homedir(), now = Date.now() } = {}) {
  const after = now - 24 * 60 * 60 * 1000;
  const claude = [];
  const codex = [];
  await Promise.all([
    collectFiles(path.join(home, ".claude", "projects"), 2, after, claude),
    ...[now, after].map(day => collectFiles(path.join(home, ".codex", "sessions", ...new Date(day).toISOString().slice(0, 10).split("-")), 1, after, codex)),
  ]);
  const byAgent = { "claude-code": stats(), codex: stats() };
  const sessions = {};
  const seen = new Set();
  for (const [agent, files] of [["claude-code", claude], ["codex", codex]]) {
    for (const file of new Set(files)) {
      const input = createReadStream(file);
      const lines = createInterface({ input, crlfDelay: Infinity });
      let session = agent === "claude-code" ? path.basename(file, ".jsonl") : null;
      let previousTotal;
      try {
        for await (const line of lines) {
          if (agent === "claude-code" && !line.includes('"output_tokens"')) continue;
          if (agent === "codex" && !line.includes('"token_count"') && !line.includes('"session_meta"')) continue;
          let record;
          try { record = JSON.parse(line); } catch { continue; }
          if (!record || typeof record !== "object") continue;
          if (record.type === "session_meta") session = record.payload?.id;
          const message = record.message;
          const tokenInfo = record.payload?.type === "token_count" ? record.payload.info : undefined;
          const tokens = agent === "claude-code" ? message?.usage : tokenInfo?.last_token_usage;
          const total = tokenInfo?.total_token_usage?.total_tokens;
          if (!session || !tokens || Date.parse(record.timestamp) < after || !Number.isFinite(Date.parse(record.timestamp))) continue;
          if (agent === "claude-code") {
            if (!message.id || seen.has(message.id)) continue;
            seen.add(message.id);
          } else if (total === previousTotal) continue;
          previousTotal = total;
          const bucket = sessions[`${agent}:${session}`] ??= stats();
          for (const row of [bucket, byAgent[agent]]) {
            row.output += Number(tokens.output_tokens) || 0;
            row.cached += Number(tokens.cache_read_input_tokens ?? tokens.cached_input_tokens) || 0;
            row.replies += 1;
          }
        }
      } catch {
        // A rotated or unreadable log does not interrupt the Studio.
      }
    }
  }
  return { byAgent, sessions };
}
