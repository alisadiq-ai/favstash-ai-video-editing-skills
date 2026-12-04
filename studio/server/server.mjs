import http from "node:http";
import fs from "node:fs/promises";
import { createReadStream, watch } from "node:fs";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { declared, hub, safeFile, scan, storagePlan } from "../lib/workspace.mjs";
import { library } from "../lib/library.mjs";
import { cpuSampler, favstashStatus, renderQueue, system, usage } from "./telemetry.mjs";

const staticRoot = fileURLToPath(new URL("../ui/", import.meta.url));
const staticRoutes = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/logo.png", ["../../.claude-plugin/icon.png", "image/png"]],
  ["/style.css", ["style.css", "text/css; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
]);
const mediaTypes = new Map(Object.entries({
  ".mp4": "video/mp4", ".m4v": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
  ".gif": "image/gif", ".avif": "image/avif",
}));
const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'",
};

function reply(res, status, type, body, method) {
  res.writeHead(status, { ...headers, "Content-Type": type });
  res.end(method === "HEAD" ? undefined : body);
}

function byteRange(range, size) {
  if (!range) return null;
  const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!parts || (!parts[1] && !parts[2]) || !size) return false;
  const start = parts[1] ? Number(parts[1]) : Math.max(0, size - Number(parts[2]));
  const end = parts[1] && parts[2] ? Math.min(size - 1, Number(parts[2])) : size - 1;
  return start <= end && end < size ? { start, end } : false;
}

async function media(req, res, studio, url, extra = []) {
  const reel = [...studio.reels, ...extra].find(item => item.key === url.searchParams.get("reel"));
  const file = url.searchParams.get("file");
  const previews = reel && [reel.poster, reel.final, ...(reel.versions ?? []).map(version => version.file)];
  const type = file && mediaTypes.get(path.extname(file).toLowerCase());
  const asset = type && previews?.includes(file) && await safeFile(reel.directory, file);
  if (!asset?.info?.isFile()) return reply(res, 404, "text/plain", "Preview unavailable", req.method);
  const { size } = asset.info;
  const range = byteRange(req.headers.range, size);
  if (range === false) {
    res.writeHead(416, { ...headers, "Content-Range": `bytes */${size}` });
    return res.end();
  }
  const response = { ...headers, "Content-Type": type, "Accept-Ranges": "bytes", "Content-Length": size };
  if (range) {
    response["Content-Length"] = range.end - range.start + 1;
    response["Content-Range"] = `bytes ${range.start}-${range.end}/${size}`;
  }
  res.writeHead(range ? 206 : 200, response);
  if (req.method === "HEAD" || !size) return res.end();
  await pipeline(createReadStream(asset.file, range ?? {}), res);
}

const run = promisify(execFile);
let frameQueue = Promise.resolve();

// One still per reel that has a video but no poster, written only to Studio's own cache.
async function thumbnail(req, res, workspace, reels, url) {
  const reel = reels.find(item => item.key === url.searchParams.get("reel"));
  const video = reel?.final && await safeFile(reel.directory, reel.final);
  if (!video?.info?.isFile()) return reply(res, 404, "text/plain", "No video", req.method);
  const folder = path.join(hub(workspace), "cache", "frames");
  const file = path.join(folder, `${reel.key}.jpg`);
  const fresh = await fs.stat(file).then(info => info.mtimeMs >= video.info.mtimeMs).catch(() => false);
  if (!fresh) {
    const job = frameQueue.then(async () => {
      await fs.mkdir(folder, { recursive: true });
      await run("ffmpeg", ["-v", "error", "-ss", "0.8", "-i", video.file, "-frames:v", "1", "-vf", "scale=360:-2", "-y", file], { timeout: 15000 });
    });
    frameQueue = job.catch(() => {});
    try { await job; } catch { return reply(res, 404, "text/plain", "No frame", req.method); }
  }
  res.writeHead(200, { ...headers, "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600" });
  if (req.method === "HEAD") return res.end();
  await pipeline(createReadStream(file), res);
}

export async function openStudio({ workspace, port = 4800, demo = false }) {
  const cache = new Map();
  const clients = new Set();
  const cpu = cpuSampler();
  let connection = demo ? "demo" : "unknown";
  let measured = null;
  let agentUsage = null;
  let queue = null;
  let studio = await scan(workspace, { cache, withActivity: true });
  let viewOnly = { reels: [], projects: [] };
  let viewOnlyAt = 0;
  let body;
  let busy = false;
  let stopped = false;
  let telemetryAt = 0;
  let workingUsage = false;
  const watchers = [];
  const json = value => JSON.stringify(value);
  function publish() {
    const { workspace: config, brands, projects, reels, faults } = studio;
    const enriched = reels.map(reel => ({
      ...reel, files: declared(reel), usage: reel.agent ? agentUsage?.sessions[`${reel.agent.app}:${reel.agent.session}`] : null,
    }));
    const next = json({ name: config.name, demo, brands, projects: [...projects, ...viewOnly.projects], reels: [...enriched, ...viewOnly.reels],
      library: (config.library ?? []).map(source => source.label ?? path.basename(source.path)), problems: faults.length,
      connection, system: measured, usage: agentUsage?.byAgent ?? null, queue, diskFloor: config.disk?.minFreeGB });
    if (body === next) return;
    body = next;
    for (const client of clients) {
      if (client.writableLength > 1024 * 1024) client.destroy();
      else client.write(`event: studio\ndata: ${body}\n\n`);
    }
  }
  function startUsage() {
    if (demo || workingUsage || stopped) return;
    workingUsage = true;
    usage().then(result => {
      agentUsage = result;
      if (!stopped) publish();
    }).catch(() => {}).finally(() => { workingUsage = false; });
  }
  async function refresh() {
    if (busy || stopped) return;
    busy = true;
    try {
      studio = await scan(workspace, { cache, withActivity: true });
      if ((studio.workspace.library ?? []).length && Date.now() - viewOnlyAt > 30000) {
        viewOnlyAt = Date.now();
        viewOnly = await library(workspace, studio.workspace).catch(() => viewOnly);
      }
      if (Date.now() - telemetryAt > 5000) {
        telemetryAt = Date.now();
        [measured, queue] = await Promise.all([system(workspace, cpu), renderQueue(workspace, studio.workspace.queue?.lockDir)]);
      }
      publish();
    } catch {
      // Keep the last complete snapshot while a root or workspace is being changed.
    } finally {
      busy = false;
    }
  }
  measured = await system(workspace, cpu);
  telemetryAt = Date.now();
  publish();

  const server = http.createServer(async (req, res) => {
    try {
      if (!["GET", "HEAD"].includes(req.method)) return reply(res, 405, "text/plain", "Read-only", req.method);
      const boundPort = server.address().port;
      const host = req.headers.host;
      if (![`localhost:${boundPort}`, `127.0.0.1:${boundPort}`].includes(host)
        || (req.headers.origin && req.headers.origin !== `http://${host}`)
        || req.headers["sec-fetch-site"] === "cross-site") {
        return reply(res, 403, "text/plain", "Local Studio only", req.method);
      }
      const url = new URL(req.url, `http://${host}`);
      if (url.pathname === "/events" && req.method === "GET") {
        res.writeHead(200, { ...headers, "Content-Type": "text/event-stream", Connection: "keep-alive" });
        res.write(`event: studio\ndata: ${body}\n\n`);
        clients.add(res);
        res.once("close", () => clients.delete(res));
        return;
      }
      if (url.pathname === "/api/studio") return reply(res, 200, "application/json", body, req.method);
      if (url.pathname === "/api/storage") {
        const rows = await storagePlan(studio.reels);
        return reply(res, 200, "application/json", json(rows), req.method);
      }
      if (url.pathname === "/media") return await media(req, res, studio, url, viewOnly.reels);
      if (url.pathname === "/thumb") return await thumbnail(req, res, workspace, [...studio.reels, ...viewOnly.reels], url);
      if (staticRoutes.has(url.pathname)) {
        const [name, type] = staticRoutes.get(url.pathname);
        return reply(res, 200, type, await fs.readFile(path.join(staticRoot, name)), req.method);
      }
      reply(res, 404, "text/plain", "Page unavailable", req.method);
    } catch {
      if (!res.headersSent) reply(res, 500, "text/plain", "Studio could not read this request", req.method);
      else res.destroy();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });

  const settings = studio.workspace;
  for (const root of new Set([hub(workspace), ...settings.roots.map(root => path.resolve(workspace, root))])) {
    try {
      const watcher = watch(root, { recursive: true }, refresh);
      watcher.on("error", () => watcher.close());
      watchers.push(watcher);
    } catch {
      // Polling also handles absent roots and platforms without recursive watches.
    }
  }
  const polling = setInterval(refresh, 850);
  const keepAlive = setInterval(() => {
    for (const client of clients) client.write(": heartbeat\n\n");
  }, 15000);
  const refreshAuth = () => {
    if (demo) return;
    favstashStatus().then(value => {
      connection = value;
      if (!stopped) publish();
    });
  };
  refreshAuth();
  startUsage();
  const authTimer = setInterval(refreshAuth, 30000);
  const usageTimer = setInterval(startUsage, 60000);
  return {
    url: `http://localhost:${server.address().port}`,
    async close() {
      stopped = true;
      for (const timer of [polling, keepAlive, authTimer, usageTimer]) clearInterval(timer);
      for (const watcher of watchers) watcher.close();
      for (const client of clients) client.end();
      await new Promise(resolve => {
        server.close(resolve);
        server.closeAllConnections();
      });
    },
  };
}
