const content = document.querySelector("main");
const dialog = document.querySelector("dialog");
const toast = document.querySelector(".toast");
const stages = ["brief", "script", "storyboard", "edit", "render", "review", "ready", "scheduled", "posted", "archived"];
const human = { brief: "Brief", script: "Scripting", storyboard: "Storyboarding", edit: "Editing", render: "Rendering",
  review: "In review", ready: "Ready", scheduled: "Scheduled", posted: "Posted", archived: "Archived" };
const ladderStages = ["brief", "script", "storyboard", "edit", "render", "review", "ready", "scheduled", "posted"];
const palette = ["#a78bfa", "#6d8bff", "#f472b6", "#2dd4bf", "#a3e635", "#fb923c"];
const W = 840;
const H = 640;
const CX = 420;
const CY = 320;
const SETUP_PROMPT = "Set up FavStash Studio from this checkout following docs/studio/FIRST_EDIT.md. Open it in your in-app browser and help me make my first reel.";
const outline = {
  reel: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M5 8h14M9 6v2m6-2v2m-5 4 4 2-4 2z"/>',
  arrow: '<path d="M5 12h13m-5-5 5 5-5 5"/>',
  play: '<path d="m8 5 11 7-11 7z"/>',
  cross: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${outline[name]}</svg>`;
const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const clamp01 = value => Math.max(0, Math.min(1, Number(value) || 0));
const pct = value => `${Math.round(clamp01(value) * 100)}%`;
const number = value => new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(value ?? 0);
const bytes = value => value === undefined || value === null ? "—" : value >= 1e9 ? `${(value / 1e9).toFixed(1)} GB` : value >= 1e6 ? `${(value / 1e6).toFixed(1)} MB` : value >= 1e3 ? `${(value / 1e3).toFixed(0)} KB` : `${value} B`;
const time = ts => Number.isFinite(Date.parse(ts)) ? new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(ts)) : "—";
const brandOf = id => state?.brands.find(brand => brand.id === id);
const projectOf = id => state?.projects.find(project => project.id === id);
const color = (brand, index = 0) => /^#[\da-f]{6}$/i.test(brand?.color ?? "") ? brand.color : palette[index % palette.length];
const brandColor = id => {
  const index = state?.brands.findIndex(brand => brand.id === id) ?? 0;
  return color(brandOf(id), Math.max(index, 0));
};
const posterUrl = (reel, file) => `/media?${new URLSearchParams({ reel: reel.key, file })}`;
const reelLink = reel => `#/reel/${reel.key}`;
const brandLink = id => `#/brand/${encodeURIComponent(id)}`;
const current = () => location.hash.slice(2).split("/");
const index = name => stages.indexOf(name);
const isActive = reel => index(reel.stage) < index("ready");
const isWorking = reel => ["script", "storyboard", "edit", "render"].includes(reel.stage);
const isPosted = reel => reel.stage === "posted" || reel.favstash?.status === "posted";
const isScheduled = reel => !isPosted(reel) && (reel.stage === "scheduled" || reel.favstash?.status === "scheduled");
const agentName = reel => reel?.agent?.app === "codex" ? "codex" : reel?.agent?.app === "claude-code" ? "claude" : "agent";

let state;
let toastTimer;
let storage = null;
let loadingStorage = false;
let showingAll = false;
let pingKey = null;

function route() {
  const [page, id, extra] = current();
  try {
    return { page: page || "mission", id: id ? decodeURIComponent(id) : null, extra: extra ?? null };
  } catch {
    return { page: "missing", id: null, extra: null };
  }
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 4300);
}

/* ---------- Reel look ---------- */
function tone(reel) {
  if (isPosted(reel)) return { c: "#5b6385", g: "rgba(91, 99, 133, .25)" };
  if (isScheduled(reel)) return { c: "#9db4ff", g: "rgba(109, 139, 255, .35)" };
  if (reel.stage === "ready") return { c: "#eceef4", g: "rgba(236, 238, 244, .25)" };
  if (reel.stage === "review") return { c: "#c4b5fd", g: "rgba(167, 139, 250, .45)" };
  if (isWorking(reel)) return { c: "#a78bfa", g: "rgba(167, 139, 250, .6)" };
  return { c: "#8f98b3", g: "rgba(143, 152, 179, .2)" };
}
function chip(reel) {
  if (reel.stage === "edit" || reel.stage === "render") return `${reel.stage.toUpperCase()} ${pct(reel.progress)}`;
  if (isScheduled(reel) && reel.favstash?.scheduledFor) {
    const when = new Date(reel.favstash.scheduledFor);
    if (Number.isFinite(when.getTime())) return new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" }).format(when).toUpperCase();
  }
  if (isScheduled(reel)) return "SCHEDULED";
  if (isPosted(reel)) return "POSTED";
  return reel.stage.toUpperCase();
}
const score = reel => isPosted(reel) || isScheduled(reel) || index(reel.stage) >= index("ready") ? 1 : (index(reel.stage) + clamp01(reel.progress)) / index("ready");
const average = reels => reels.length ? reels.reduce((sum, reel) => sum + score(reel), 0) / reels.length : 0;
function poster(reel, cls = "") {
  return reel.poster
    ? `<img class="${cls}" src="${posterUrl(reel, reel.poster)}" alt="" loading="lazy">`
    : `<span class="poster-ph ${cls}">${icon("reel")}</span>`;
}

/* ---------- Shared chrome ---------- */
function levels(level, { brand, project, reel } = {}) {
  const sep = '<span class="sep" aria-hidden="true">›</span>';
  const mission = level === "mission" ? '<span class="level here" aria-current="page">MISSION CONTROL</span>' : '<a href="#/">MISSION CONTROL</a>';
  const brandItem = brand
    ? level === "brand" && !project ? `<span class="level here" aria-current="page">BRAND · ${escape(brand.name)}</span>` : `<a href="${brandLink(brand.id)}">BRAND · ${escape(brand.name)}</a>`
    : '<span class="level off">BRAND</span>';
  const projectItem = project
    ? level === "brand" ? `<span class="level here" aria-current="page">PROJECT · ${escape(project.title)}</span>` : `<a href="${brandLink(brand.id)}/${project.key}">PROJECT · ${escape(project.title)}</a>`
    : '<span class="level off">PROJECT</span>';
  const reelItem = reel ? `<span class="level here" aria-current="page">REEL</span>` : '<span class="level off">REEL</span>';
  const hint = level === "mission" ? `<span class="hint">${state.demo ? "DEMO WORKSPACE · " : ""}TAP A BRAND TO GO IN</span>` : "";
  return `<nav class="levels" aria-label="Level">${mission}${sep}${brandItem}${sep}${projectItem}${sep}${reelItem}${hint}</nav>`;
}

function renderChrome() {
  const { page } = route();
  document.querySelectorAll("[data-nav]").forEach(link => {
    if (link.dataset.nav === page || link.dataset.nav === "mission" && ["brand", "reel"].includes(page)) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  document.querySelector("#workspace-label").textContent = `LOCALHOST:${location.port || 80} · ${state.demo ? "DEMO WORKSPACE" : (state.name ?? "LOCAL WORKSPACE").toUpperCase()}`;
  const label = { demo: "Demo mode", "signed-in": "Connected", expired: "Sign in again", "signed-out": "Not signed in", unknown: "Checking", unavailable: "Not connected" };
  const detail = { demo: "Demo workspace", "signed-in": "Ready to schedule and check analytics", expired: "Your sign-in expired", "signed-out": "Connect to schedule posts", unknown: "Checking the FavStash CLI", unavailable: "Ask your agent to connect" };
  const connection = document.querySelector("#connection");
  connection.dataset.connected = String(state.connection === "signed-in" || state.connection === "demo");
  connection.querySelector("b").innerHTML = `FavStash <i>● ${escape(label[state.connection] ?? "Checking")}</i>`;
  connection.querySelector("small").textContent = detail[state.connection] ?? "Local connection";
  const disk = state.system?.disk;
  const low = disk && state.diskFloor && disk.available < state.diskFloor * 1e9;
  const agents = { claude: 0, codex: 0 };
  for (const reel of state.reels) if (isActive(reel)) agents[agentName(reel) === "codex" ? "codex" : "claude"] += reel.agent ? 1 : 0;
  document.querySelector("#top-right").innerHTML = `${disk ? `<a class="disk-pill ${low ? "low" : ""}" href="#/storage"><span class="dot ${low ? "live" : ""}"></span>DISK ${bytes(disk.available)}${low ? " · BELOW FLOOR" : " FREE"}</a>` : ""}
    <span class="agent-chip"><span class="dot live"></span>CLAUDE CODE${agents.claude ? ` ×${agents.claude}` : ""}</span>
    <span class="agent-chip codex"><span class="dot live" style="animation-duration:1.8s"></span>CODEX${agents.codex ? ` ×${agents.codex}` : ""}</span>`;
}

/* ---------- Mission control ---------- */
function totalsHtml() {
  const reels = state.reels;
  const cells = [
    ["Brands", state.brands.length, "#e8ebf5", "rgba(232, 235, 245, .2)"],
    ["Active projects", state.projects.filter(project => project.status === "active").length, "#e8ebf5", "rgba(232, 235, 245, .2)"],
    ["Reels in progress", reels.filter(isActive).length, "#e4dcff", "rgba(167, 139, 250, .6)"],
    ["Renders queued", state.queue?.waiting ?? reels.filter(reel => reel.stage === "render").length, "#fcd9a0", "rgba(245, 180, 84, .5)"],
    ["Ready to post", reels.filter(reel => reel.stage === "ready" && !isScheduled(reel) && !isPosted(reel)).length, "#e8ebf5", "rgba(232, 235, 245, .2)"],
    ["Posted via FavStash", reels.filter(isPosted).length, "#cfe0ff", "rgba(109, 139, 255, .45)"],
  ];
  return cells.map(([labelText, total, tint, glow]) => `<div class="total" style="--tint:${tint};--glow:${glow}"><strong>${total}</strong><span>${labelText}</span></div>`).join("");
}

function gauge(labelText, value, fraction, tint, caption, labelTint = tint) {
  const c = 2 * Math.PI * 30;
  return `<div class="gauge"><svg viewBox="0 0 76 76" role="img" aria-label="${escape(labelText)} ${escape(value)}">
    <circle class="track" cx="38" cy="38" r="30"/><circle class="arc" cx="38" cy="38" r="30" stroke="${tint}" stroke-dasharray="${(clamp01(fraction) * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 38 38)" style="filter:drop-shadow(0 0 5px ${tint})"/>
    <text x="38" y="43" text-anchor="middle">${escape(value)}</text></svg><b style="color:${labelTint}">${escape(labelText)}</b><small>${escape(caption)}</small></div>`;
}
function gaugesHtml() {
  const s = state.system;
  if (!s) return '<p class="panel-note">Reading this computer…</p>';
  const memory = s.memory ? 1 - s.memory.available / s.memory.total : 0;
  const disk = s.disk ? 1 - s.disk.available / s.disk.total : 0;
  const low = s.disk && state.diskFloor && s.disk.available < state.diskFloor * 1e9;
  return [
    gauge("CPU", `${s.cpu ?? 0}%`, (s.cpu ?? 0) / 100, "#a78bfa", `load ${s.load?.toFixed(1) ?? "—"}`, "#c4b5fd"),
    gauge("MEMORY", pct(memory), memory, "#60a5fa", s.memory ? `${bytes(s.memory.total - s.memory.available)} of ${bytes(s.memory.total)}` : "—", "#9dc4ff"),
    gauge("DISK", pct(disk), disk, low ? "#f5b454" : "#6d8bff", s.disk ? `${bytes(s.disk.available)} free` : "—", low ? "#f5b454" : "#9db4ff"),
    gauge("RENDER", `${s.workers ?? 0}`, 1, "#2dd4bf", "render workers", "#7ee8d8"),
  ].join("");
}
function ladderHtml() {
  const counts = ladderStages.map(name => [name, state.reels.filter(reel => name === "posted" ? isPosted(reel) : name === "scheduled" ? isScheduled(reel) : reel.stage === name && !isPosted(reel) && !isScheduled(reel)).length]);
  const max = Math.max(1, ...counts.map(([, total]) => total));
  const tint = name => ["edit", "render", "review"].includes(name) ? "#a78bfa" : name === "ready" ? "#eceef4" : name === "scheduled" ? "#9db4ff" : name === "posted" ? "#5b6385" : "#8f98b3";
  return counts.map(([name, total]) => `<div class="rung" style="--tint:${tint(name)}"><span>${name}</span><span class="bar"><i style="--w:${total ? Math.max(6, Math.sqrt(total / max) * 100) : 0}%"></i></span><b>${total}</b></div>`).join("");
}

function planetLayout() {
  const brands = state.brands.slice(0, 6);
  const n = brands.length;
  return brands.map((brand, i) => {
    const angle = (-90 + i * 360 / Math.max(n, 1)) * Math.PI / 180;
    const x = CX + 228 * Math.cos(angle);
    const y = CY + 228 * Math.sin(angle);
    const reels = state.reels.filter(reel => reel.brand === brand.id);
    return { brand, i, x, y, reels, live: reels.filter(isActive).length, done: average(reels.filter(reel => !isPosted(reel))), tint: color(brand, i) };
  });
}
function satelliteLayout() {
  const rank = reel => isWorking(reel) ? 0 : reel.stage === "review" ? 1 : reel.stage === "ready" ? 2 : isScheduled(reel) ? 3 : reel.stage === "brief" ? 4 : 5;
  const picks = [...state.reels].filter(reel => !isPosted(reel) && reel.stage !== "archived")
    .sort((a, b) => rank(a) - rank(b) || Date.parse(b.updatedAt ?? 0) - Date.parse(a.updatedAt ?? 0)).slice(0, 8);
  const m = picks.length;
  return picks.map((reel, j) => {
    const angle = (-90 + 360 / Math.max(m, 1) * (j + .5)) * Math.PI / 180;
    return { reel, x: CX + 150 * Math.cos(angle), y: CY + 150 * Math.sin(angle) };
  });
}
const toPct = (x, y) => ({ left: (x / W * 100).toFixed(2), top: (y / H * 100).toFixed(2) });
function planetPos(brandId) {
  const planet = planetLayout().find(item => item.brand.id === brandId);
  return planet ? { ...toPct(planet.x, planet.y), tint: planet.tint } : null;
}

function skyHtml(height = H, cy = CY) {
  const stars = [[62, 48, 1.2, .7], [140, 112, .8, .5], [96, 402, 1, .6], [38, 560, 1.3, .5], [214, 38, .9, .6], [310, 96, .7, .4], [598, 54, 1.1, .7], [760, 88, .8, .5],
    [808, 216, 1.2, .6], [776, 396, .9, .5], [812, 590, 1.1, .6], [690, 612, .8, .4], [452, 612, 1, .5], [170, 616, .9, .5], [22, 300, 1, .6], [702, 160, .7, .5]]
    .filter(([, y]) => y < height);
  return `<defs><pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1" fill="#1a2140"/></pattern>
    <radialGradient id="core-glow"><stop offset="0" stop-color="#a78bfa" stop-opacity=".55"/><stop offset=".55" stop-color="#7c5cfa" stop-opacity=".12"/><stop offset="1" stop-color="#05060d" stop-opacity="0"/></radialGradient>
    <radialGradient id="nebula"><stop offset="0" stop-color="#1b1640" stop-opacity=".9"/><stop offset="1" stop-color="#060813" stop-opacity="0"/></radialGradient></defs>
    <rect width="840" height="${height}" fill="url(#dots)"/><circle cx="420" cy="${cy}" r="330" fill="url(#nebula)"/>
    <g fill="#c9d2f0">${stars.map(([x, y, r, o]) => `<circle cx="${x}" cy="${y}" r="${r}" opacity="${o}"/>`).join("")}</g>`;
}
function coreHtml() {
  return `<circle cx="420" cy="320" r="300" fill="none" stroke="#1c2340"/>
    <g class="spin back" style="--dur:220s"><circle cx="420" cy="320" r="228" fill="none" stroke="#2a3360" stroke-dasharray="2 7"/></g>
    <g class="spin" style="--dur:140s"><circle cx="420" cy="320" r="150" fill="none" stroke="#3b3470" stroke-width="1.2" stroke-dasharray="10 8"/></g>
    <circle class="breathe" cx="420" cy="320" r="104" fill="url(#core-glow)"/>
    <g class="spin" style="--dur:12s"><circle cx="420" cy="320" r="84" fill="none" stroke="#4b3f8f" stroke-dasharray="1 5"/>
      <circle cx="504" cy="320" r="11" fill="#120f24" stroke="#a78bfa" stroke-width="1.5"/><circle cx="336" cy="320" r="11" fill="#11141f" stroke="#e1e5f2" stroke-width="1.5"/>
      <circle cx="420" cy="236" r="8" fill="#120f24" stroke="#a78bfa" stroke-width="1.2"/><circle cx="420" cy="404" r="8" fill="#120f24" stroke="#a78bfa" stroke-width="1.2"/></g>
    <circle cx="420" cy="320" r="58" fill="#0e0b1f" stroke="#a78bfa" stroke-width="2" style="filter:drop-shadow(0 0 14px rgba(167,139,250,.8))"/>
    <g class="spin" style="--dur:9s" stroke="#e4dcff" stroke-width="3" stroke-linecap="round"><path d="M420 296v48M396 320h48M403 303l34 34M437 303l-34 34"/></g>`;
}
function linksHtml() {
  const planets = planetLayout();
  const links = planets.map(({ x, y, tint, live, i }) => {
    const mx = (CX + x) / 2;
    const my = (CY + y) / 2;
    const dx = x - CX;
    const dy = y - CY;
    const bend = i % 2 ? .22 : -.22;
    const d = `M${CX} ${CY} Q${(mx - dy * bend).toFixed(1)} ${(my + dx * bend).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    return `<path d="${d}" fill="none" stroke="${tint}" stroke-opacity="${live ? .35 : .18}" stroke-width="${live ? 2 : 1.5}"/>${live
      ? `<path class="flow" d="${d}" fill="none" stroke="${tint}" stroke-width="2" stroke-dasharray="6 22" style="--dur:${(1.5 + i * .3).toFixed(1)}s;filter:drop-shadow(0 0 4px ${tint})"/>` : ""}`;
  }).join("");
  const beams = satelliteLayout().filter(({ reel }) => isWorking(reel)).map(({ x, y }, k) =>
    `<path class="flow" d="M${CX} ${CY} L${x.toFixed(1)} ${y.toFixed(1)}" stroke="#c4b5fd" stroke-width="1.6" stroke-dasharray="3 9" style="--dur:${(.9 + k * .1).toFixed(1)}s;filter:drop-shadow(0 0 5px #a78bfa)"/>`).join("");
  return links + beams;
}
function planetsHtml() {
  const planets = planetLayout();
  if (!planets.length) return '<text x="420" y="430" text-anchor="middle" fill="#8f98b3" style="font-family:var(--mono)" font-size="12">No brands yet. Your agent adds them to the workspace studio.json.</text>';
  return planets.map(({ brand, x, y, tint, live, reels, done }) => {
    const top = y < CY - 180;
    const labelX = top ? x + 52 : x;
    const labelY = top ? y - 6 : y + 62;
    const anchor = top ? "start" : "middle";
    const ring = reels.length ? `<circle cx="${x}" cy="${y}" r="40" fill="none" stroke="#1c2236" stroke-width="3"/><circle cx="${x}" cy="${y}" r="40" fill="none" stroke="${tint}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${(done * 251.3).toFixed(1)} 251.3" transform="rotate(-90 ${x} ${y})" style="filter:drop-shadow(0 0 6px ${tint});transition:stroke-dasharray .8s ease"/>` : "";
    const inner = live ? `${Math.round(done * 100)}%` : reels.length ? "DONE" : "IDLE";
    return `<circle cx="${x}" cy="${y}" r="34" fill="#0d0f1f" stroke="${tint}" stroke-opacity=".45" stroke-width="1.5"/>${ring}
      <text x="${x}" y="${y + 5}" text-anchor="middle" fill="${tint}" style="font-family:var(--mono)" font-size="${live ? 14 : 11}" font-weight="600">${inner}</text>
      <text x="${labelX}" y="${labelY}" text-anchor="${anchor}" fill="#e8ebf5" style="font-family:var(--display)" font-size="13" font-weight="600">${escape(brand.name)}</text>
      <text x="${labelX}" y="${labelY + 15}" text-anchor="${anchor}" fill="#a9b1cc" style="font-family:var(--mono)" font-size="10">${live} LIVE · ${reels.length} ${reels.length === 1 ? "REEL" : "REELS"}</text>`;
  }).join("");
}
function nodesHtml() {
  const planets = planetLayout().map(({ brand, x, y, tint }) => {
    const p = toPct(x, y);
    return `<a class="planet" href="${brandLink(brand.id)}" style="--x:${p.left}%;--y:${p.top}%;--c:${tint}" aria-label="Open ${escape(brand.name)}"></a>`;
  }).join("");
  const sats = satelliteLayout().map(({ reel, x, y }) => {
    const p = toPct(x, y);
    const { c, g } = tone(reel);
    return `<a class="reel-sat ${pingKey === reel.key ? "ping" : ""}" href="${reelLink(reel)}" style="--x:${p.left}%;--y:${p.top}%;--c:${c};--g:${g};--w:${pct(score(reel))}" aria-label="${escape(reel.title)}, ${human[reel.stage]}">
      <span class="frame">${poster(reel)}${isWorking(reel) ? '<span class="scan"></span>' : ""}</span><span class="mini"><i></i></span><span class="chip">${escape(chip(reel))}</span></a>`;
  }).join("");
  const more = state.brands.length > 6 ? `<span class="map-live" style="top:auto;bottom:14px">+${state.brands.length - 6} MORE BRANDS</span>` : "";
  return planets + sats + more;
}
function missionMap() {
  const live = state.reels.filter(isWorking).length;
  return `<section class="map" aria-label="Live map of brands and reels"><div class="map-stage">
    <svg class="sky" viewBox="0 0 840 640" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Agent core in the middle, reels in orbit and brands as planets">
      ${skyHtml()}<g id="map-links" data-live>${linksHtml()}</g>${coreHtml()}<g id="map-planets" data-live>${planetsHtml()}</g></svg>
    <div class="map-label"><strong>CONTENT MISSION CONTROL</strong><span id="map-sub" data-live>${state.brands.length} BRANDS IN ORBIT · ${live} ${live === 1 ? "REEL" : "REELS"} IN FLIGHT</span></div>
    <div class="map-live">● ${state.demo ? "DEMO WORKSPACE" : "READING YOUR FOLDER"}</div>
    <div class="map-legend"><span><i style="--c:#a78bfa"></i>AGENT WORKING</span><span><i style="--c:#c4b5fd"></i>IN REVIEW</span><span><i style="--c:#eceef4"></i>READY</span><span><i style="--c:#9db4ff"></i>SCHEDULED</span><span><i class="ring"></i>BRAND PROGRESS</span></div>
    <div id="map-nodes" data-live>${nodesHtml()}</div>
    <div class="fx" id="fx"></div></div></section>`;
}

function events(reels) {
  return reels.flatMap(reel => (reel.activity ?? []).map(item => ({ ...item, reel })))
    .sort((a, b) => Date.parse(b.t) - Date.parse(a.t));
}
function feedHtml(reels = state.reels, limit = 7) {
  const items = events(reels);
  if (!items.length) return '<p class="panel-note">Listening for your agents. Lines appear as they write progress.</p>';
  const [latest, ...rest] = items;
  return `<div class="typing"><span style="color:#6e7795">now</span><span><span style="color:#c4b5fd">${agentName(latest.reel)}</span> <span>${escape(latest.note ?? latest.event)}</span><span class="caret"></span></span></div>
    <ol class="feed">${rest.slice(0, limit - 1).map(({ t, event, note, reel }) => `<li><time>${time(t)}</time><span><a href="${reelLink(reel)}">${escape(reel.id ?? reel.title)}</a> · ${escape(note ?? event)}</span></li>`).join("")}</ol>`;
}
function readyHtml() {
  const ready = state.reels.filter(reel => reel.stage === "ready" && !isScheduled(reel) && !isPosted(reel));
  const next = state.reels.filter(isScheduled).sort((a, b) => Date.parse(a.favstash?.scheduledFor ?? 0) - Date.parse(b.favstash?.scheduledFor ?? 0))[0];
  const head = `<div class="panel-head"><h2>Ready to post</h2><span class="hud" style="color:#9db4ff">${ready.length ? `1 OF ${ready.length}` : "FAVSTASH"}</span></div>`;
  if (!ready.length) {
    return `${head}<p class="panel-note">Nothing waiting. Finished reels land here with a Schedule button.</p>${next ? `<p class="panel-note" style="margin-top:8px">Next on your calendar: <a href="${reelLink(next)}" style="color:#cfe0ff">${escape(next.title)}</a></p>` : ""}`;
  }
  const reel = ready[0];
  return `${head}<div class="ready-card">${poster(reel)}<div><strong>${escape(reel.title)}</strong>
    <div class="bubble">${agentName(reel) === "agent" ? "Your agent" : agentName(reel) === "codex" ? "Codex" : "Claude"}: schedule it on your FavStash calendar? After it posts, I'll check its analytics and suggest what to make next.</div></div></div>
    <div class="actions"><button class="btn fav" data-action="schedule" data-reel="${reel.key}">Schedule with FavStash</button><button class="btn" data-action="preview" data-reel="${reel.key}">Preview</button><button class="btn quiet" data-action="later">Later</button></div>`;
}
function usageHtml() {
  const head = '<div class="panel-head"><h2>Agent usage · 24 h</h2><span class="hud">LOCAL LOGS</span></div>';
  if (state.demo) return `${head}<p class="panel-note">In your own workspace this reads Claude Code and Codex session logs on this computer. Nothing is sent anywhere.</p>`;
  if (!state.usage) return `${head}<p class="panel-note">Reading local session logs…</p>`;
  const rows = Object.entries({ "claude-code": "CLAUDE CODE", codex: "CODEX" }).map(([id, name]) => [name, state.usage[id]]);
  const cached = rows.reduce((sum, [, row]) => sum + (row?.cached ?? 0), 0);
  const output = rows.reduce((sum, [, row]) => sum + (row?.output ?? 0), 0);
  const replies = rows.reduce((sum, [, row]) => sum + (row?.replies ?? 0), 0);
  return `${head}<div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px"><span class="big-number">${number(cached)}</span><span class="hud">CACHE READS</span></div>
    <div class="usage-grid"><div><b>${number(output)}</b><span>OUTPUT</span></div><div><b>${number(replies)}</b><span>REPLIES</span></div><div><b>${rows.filter(([, row]) => row).length}</b><span>AGENTS</span></div></div>
    <div style="margin-top:10px">${rows.map(([name, row]) => `<div class="agent-line"><span>${name}</span><span style="color:#a9b1cc">${row ? `${number(row.output)} out · ${number(row.replies)} replies` : "no sessions"}</span></div>`).join("")}</div>`;
}
function queueHtml() {
  const q = state.queue;
  const renders = state.reels.filter(reel => reel.stage === "render");
  const waiting = q?.waiting ?? 0;
  const head = `<div class="panel-head"><h2>Render queue · one heavy job at a time</h2><span class="hud" style="color:${waiting ? "#fcd9a0" : "#8f98b3"}">${waiting ? `${waiting} WAITING` : "CLEAR"}</span></div>`;
  const running = q?.running
    ? `<span class="run-chip"><span class="dot live" style="color:#a78bfa"></span>RENDERING ${escape(q.running)}</span>`
    : renders.map(reel => `<a class="run-chip" href="${reelLink(reel)}"><span class="dot live" style="color:#a78bfa"></span>RENDERING ${escape(reel.id ?? reel.title)} · ${pct(reel.progress)}</a>`).join("");
  const paused = q?.paused ? `<span class="pause-chip">${q.paused} PAUSED</span>` : "";
  const blocks = Array.from({ length: Math.min(waiting, 24) }, (_, i) => `<span class="wait-block" style="--a:${Math.max(.06, .35 - i * .018).toFixed(2)}"></span>`).join("");
  const body = running || paused || blocks ? `<div class="queue-line">${running}${paused}${blocks}${waiting > 24 ? `<span class="hud">+${waiting - 24}</span>` : ""}</div>` : '<p class="panel-note">No renders running.</p>';
  return head + body;
}
function brandChipsHtml() {
  if (!state.brands.length) return '<p class="panel-note">Ask your agent to set up Studio and add your brands.</p>';
  return state.brands.map((brand, i) => {
    const reels = state.reels.filter(reel => reel.brand === brand.id);
    return `<a class="brand-chip" href="${brandLink(brand.id)}" style="--c:${color(brand, i)}"><i></i>${escape(brand.name)} · ${reels.filter(isActive).length}/${reels.length}</a>`;
  }).join("");
}
function reelCardsHtml(reels) {
  if (!reels.length) return '<p class="empty">New reels appear here as soon as your agent writes their studio.json.</p>';
  return `<div class="reel-grid">${reels.map(reel => {
    const { c, g } = tone(reel);
    const brand = brandOf(reel.brand);
    return `<a class="reel-card" href="${reelLink(reel)}" style="--c:${c};--g:${g};--w:${pct(score(reel))}">
      <span class="frame">${poster(reel)}${isWorking(reel) ? '<span class="scan"></span>' : ""}<span class="chip">${escape(chip(reel))}</span></span>
      <span class="mini"><i></i></span><strong>${escape(reel.title)}</strong><small>${escape(brand?.name ?? "Unsorted")}</small></a>`;
  }).join("")}</div>`;
}
function bayHtml() {
  const sorted = [...state.reels].sort((a, b) => Date.parse(b.updatedAt ?? 0) - Date.parse(a.updatedAt ?? 0));
  const list = showingAll ? sorted : sorted.slice(0, 12);
  return `<div class="section-head"><h2>ALL REELS · ${state.reels.length}</h2>${state.reels.length > 12 ? `<button class="btn quiet" data-action="all">${showingAll ? "Show recent" : "Show all"} ${icon("arrow")}</button>` : ""}</div>${reelCardsHtml(list)}`;
}

function missionPage() {
  return `${levels("mission")}
    ${state.problems ? `<p class="notice">${state.problems} studio.json ${state.problems === 1 ? "file" : "files"} couldn't be read. Studio keeps the last valid version.</p>` : ""}
    <section class="totals" id="totals" data-live aria-label="Totals">${totalsHtml()}</section>
    <div class="deck">
      <div class="stack">
        <section class="panel" aria-label="System"><div class="panel-head"><h2>System</h2><span class="tag">● LIVE</span></div><div class="gauges" id="gauges" data-live>${gaugesHtml()}</div></section>
        <section class="panel" aria-label="Pipeline"><div class="panel-head"><h2>Pipeline</h2><span class="hud">${state.projects.length} PROJECTS</span></div><div class="ladder" id="ladder" data-live>${ladderHtml()}</div></section>
      </div>
      ${missionMap()}
      <div class="stack">
        <section class="panel" aria-label="Agent feed"><div class="panel-head"><h2>Agent feed</h2><span class="tag">● STREAMING</span></div><div id="feed" data-live>${feedHtml()}</div></section>
        <section class="panel fav-panel" aria-label="Ready to post" id="ready" data-live>${readyHtml()}</section>
        <section class="panel" aria-label="Agent usage" id="usage" data-live>${usageHtml()}</section>
      </div>
    </div>
    <div class="dock">
      <section class="panel" aria-label="Render queue" id="queue" data-live>${queueHtml()}</section>
      <section class="panel" aria-label="Brands"><div class="panel-head"><h2>Brands</h2><a class="hud" href="#/storage" style="color:#9db4ff">STORAGE →</a></div><div class="brand-chips" id="brand-chips" data-live>${brandChipsHtml()}</div></section>
    </div>
    <section id="bay" data-live aria-label="All reels">${bayHtml()}</section>`;
}

/* ---------- Brand ---------- */
const moonAngles = [80, 200, 320, 140, 20, 260];
function moonLayout(projects, selected) {
  return projects.slice(0, 6).map((project, i) => {
    const angle = moonAngles[i] * Math.PI / 180;
    const x = 420 + 320 * Math.cos(angle);
    const y = 225 + 150 * Math.sin(angle);
    const reels = state.reels.filter(reel => reel.project === project.id);
    return { project, x, y, reels, done: average(reels.filter(reel => !isPosted(reel))), live: reels.filter(isActive).length, on: selected?.key === project.key };
  });
}
function moonsHtml(brand, projects, selected, tint) {
  return moonLayout(projects, selected).map(({ project, x, y, reels, done, live, on }) => {
    const r = on ? 40 : 30;
    const arcR = r + 6;
    const c = 2 * Math.PI * arcR;
    const finished = reels.length && reels.every(reel => isPosted(reel) || isScheduled(reel));
    const arcTint = finished ? "#eceef4" : tint;
    return `${on ? `<path class="flow" d="M420 225 Q${((420 + x) / 2 + 30).toFixed(0)} ${((225 + y) / 2 + 40).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)}" fill="none" stroke="${tint}" stroke-width="2" stroke-dasharray="6 22" style="--dur:1.4s;filter:drop-shadow(0 0 5px ${tint})"/>`
      : `<path d="M420 225 L${x.toFixed(0)} ${y.toFixed(0)}" stroke="#5b6385" stroke-opacity=".45"/>`}
      ${on ? `<circle cx="${x}" cy="${y}" r="${r + 16}" fill="none" stroke="${tint}" stroke-opacity=".3" stroke-dasharray="3 5"/>` : ""}
      <circle cx="${x}" cy="${y}" r="${r}" fill="#100e22" stroke="${tint}" stroke-opacity=".45" stroke-width="1.5"/>
      <circle cx="${x}" cy="${y}" r="${arcR}" fill="none" stroke="#1c2236" stroke-width="${on ? 4 : 3}"/>
      <circle cx="${x}" cy="${y}" r="${arcR}" fill="none" stroke="${arcTint}" stroke-width="${on ? 4 : 3}" stroke-linecap="round" stroke-dasharray="${((finished ? 1 : done) * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${x} ${y})" style="filter:drop-shadow(0 0 6px ${arcTint})"/>
      <text x="${x}" y="${y + 5}" text-anchor="middle" fill="#e4dcff" style="font-family:var(--mono)" font-size="${on ? 16 : 12}" font-weight="600">${finished ? "DONE" : `${Math.round(done * 100)}%`}</text>
      <text x="${x}" y="${y + r + 26}" text-anchor="middle" fill="#e8ebf5" style="font-family:var(--display)" font-size="${on ? 15 : 13}" font-weight="600">${escape(project.title)}</text>
      <text x="${x}" y="${y + r + 41}" text-anchor="middle" fill="${on ? "#c4b5fd" : "#a9b1cc"}" style="font-family:var(--mono)" font-size="10">${reels.length} REELS · ${live ? `${live} LIVE` : escape(project.status ?? "").toUpperCase()}</text>`;
  }).join("");
}
function brandPage(id, projectKey) {
  const brand = brandOf(id);
  if (!brand) return missingPage();
  const i = state.brands.indexOf(brand);
  const tint = color(brand, i);
  const projects = state.projects.filter(project => project.brand === brand.id);
  const selected = projectKey ? projects.find(project => project.key === projectKey) : projects.find(project => state.reels.some(reel => reel.project === project.id && isActive(reel))) ?? projects[0];
  const reels = state.reels.filter(reel => reel.brand === brand.id);
  const shown = selected ? reels.filter(reel => reel.project === selected.id) : reels;
  const face = reels.find(reel => reel.poster);
  const channels = brand.favstash?.channels ?? [];
  const nodes = moonLayout(projects, selected).map(({ project, x, y, on }) => {
    const p = { left: (x / W * 100).toFixed(2), top: (y / 470 * 100).toFixed(2) };
    return `<a class="moon" href="${brandLink(brand.id)}/${project.key}" style="--x:${p.left}%;--y:${p.top}%;--s:${on ? 11 : 8}%" aria-label="Open project ${escape(project.title)}"></a>`;
  }).join("");
  return `${levels("brand", { brand, project: projectKey ? selected : null })}
    <section class="brand-head" style="--c:${tint}">${face ? `<img class="orb" src="${posterUrl(face, face.poster)}" alt="">` : '<span class="orb"></span>'}
      <div><h1>${escape(brand.name)}</h1><p>${channels.length ? `${channels.map(escape).join(" · ")} through FavStash` : "No FavStash channels listed yet"}</p></div>
      <div class="stats" id="brand-stats" data-live>${[["PROJECTS", projects.length], ["REELS", reels.length], ["LIVE NOW", reels.filter(isActive).length], ["READY", reels.filter(reel => reel.stage === "ready" && !isScheduled(reel)).length], ["POSTED", reels.filter(isPosted).length]]
        .map(([labelText, total]) => `<div><b ${labelText === "LIVE NOW" ? 'style="color:#e4dcff;text-shadow:0 0 18px rgba(167,139,250,.6)"' : ""}>${total}</b><span>${labelText}</span></div>`).join("")}</div></section>
    <div class="brand-deck">
      <div class="stack"><span class="hud">PROJECTS</span><div class="stack" id="project-list" data-live>${projects.length ? projects.map(project => {
        const own = state.reels.filter(reel => reel.project === project.id);
        const done = average(own.filter(reel => !isPosted(reel)));
        const finished = own.length && own.every(reel => isPosted(reel) || isScheduled(reel));
        const on = selected?.key === project.key;
        return `<a class="project ${on ? "on" : ""}" href="${brandLink(brand.id)}/${project.key}" style="--c:${finished ? "#eceef4" : tint}"><div><strong>${escape(project.title)}</strong><em>${finished ? "POSTED" : `${Math.round(done * 100)}%`}</em></div>
          <span class="bar"><i style="--w:${finished ? 100 : Math.round(done * 100)}%;--tint:${finished ? "#eceef4" : tint}"></i></span><small>${own.length} REELS · ${own.filter(isActive).length} LIVE · ${escape(project.status ?? "").toUpperCase()}</small></a>`;
      }).join("") : '<p class="panel-note">Your agent groups reels into projects as it works.</p>'}</div>
        <button class="btn" data-action="copy-project" data-brand="${escape(brand.id)}" style="border-style:dashed;color:#c4b5fd">+ Ask your agent for a new project</button></div>
      <section class="map" aria-label="${escape(brand.name)} projects"><div class="map-stage wide">
        <svg class="sky" viewBox="0 0 840 470" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${escape(brand.name)} in the middle with its projects in orbit">
          ${skyHtml(470, 225)}<ellipse cx="420" cy="225" rx="320" ry="150" fill="none" stroke="#2a3360" stroke-dasharray="2 7"/><ellipse cx="420" cy="225" rx="200" ry="92" fill="none" stroke="#1c2340"/>
          <circle class="breathe" cx="420" cy="225" r="110" fill="url(#core-glow)" style="--dur:2.8s"/>
          <g class="spin" style="--dur:30s;transform-origin:420px 225px"><circle cx="420" cy="225" r="72" fill="none" stroke="${tint}" stroke-width="1.5" stroke-dasharray="4 6"/></g>
          <g id="moons" data-live>${moonsHtml(brand, projects, selected, tint)}</g></svg>
        ${face ? `<img src="${posterUrl(face, face.poster)}" alt="" style="position:absolute;left:50%;top:47.9%;width:13.3%;aspect-ratio:1;translate:-50% -50%;border-radius:50%;object-fit:cover;object-position:50% 58%;border:2px solid ${tint};box-shadow:0 0 30px ${tint}">`
          : `<span style="position:absolute;left:50%;top:47.9%;width:13.3%;aspect-ratio:1;translate:-50% -50%;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff6,${tint} 45%,#0006);box-shadow:0 0 30px ${tint}"></span>`}
        <div class="map-label"><strong>${escape(brand.name.toUpperCase())} SYSTEM</strong><span>PROJECTS ORBIT THE BRAND · RING = PROGRESS</span></div>
        <div id="moon-nodes" data-live>${nodes}</div><div class="fx" id="fx"></div></div></section>
      <div class="stack">
        <section class="panel fav-panel"><div class="panel-head"><h2>On FavStash</h2><span class="hud" style="color:${state.connection === "signed-in" ? "#8fe0b5" : "#fcd9a0"}">${state.connection === "signed-in" ? "● CONNECTED" : state.demo ? "DEMO" : "● NOT CONNECTED"}</span></div>
          ${channels.length ? channels.map(channel => `<div class="agent-line"><span>${escape(channel)}</span><span style="color:#8fe0b5">linked</span></div>`).join("") : '<p class="panel-note">Add this brand\'s channels to the workspace studio.json so your agent schedules to the right accounts.</p>'}
          <div class="actions"><button class="btn fav" data-action="copy-analytics" data-brand="${escape(brand.id)}">Ask your agent to check analytics</button></div></section>
        <section class="panel"><div class="panel-head"><h2>Brand rules</h2><span class="hud">studio.json</span></div>
          <p class="panel-note">${brand.rules ? `Agents read <span class="mono" style="color:#c9d0e6">${escape(brand.rules)}</span> before each edit for this brand.` : "No rules file yet. Point the brand's rules at a Markdown file with its voice, look and posting habits."}</p></section>
      </div>
    </div>
    <section id="brand-bay" data-live aria-label="Reels"><div class="section-head"><h2>${selected ? escape(selected.title.toUpperCase()) : "ALL REELS"} · ${shown.length} ${shown.length === 1 ? "REEL" : "REELS"}</h2><span class="hud">OPEN A REEL FOR FILES AND VERSIONS</span></div>${reelCardsHtml(shown)}</section>`;
}

/* ---------- Reel ---------- */
function reelPage(id) {
  const reel = state.reels.find(item => item.key === id);
  if (!reel) return missingPage();
  const brand = brandOf(reel.brand);
  const project = projectOf(reel.project);
  const { c, g } = tone(reel);
  const file = reel.final ?? reel.versions?.at(-1)?.file;
  const publication = isPosted(reel) ? "posted" : isScheduled(reel) ? "scheduled" : "not-scheduled";
  const manifest = { ...reel };
  for (const key of ["activity", "key", "directory", "files", "usage"]) delete manifest[key];
  const at = index(reel.stage);
  const steps = ladderStages.map((name, i) => {
    const cls = i < at ? "done" : i === at ? "now" : "";
    const tag = i < at ? "DONE" : i === at ? (["edit", "render"].includes(name) ? `NOW · ${pct(reel.progress)}` : "NOW") : "NEXT";
    return `<li class="${cls}">${tag}<b>${human[name]}</b></li>`;
  }).join("");
  const keep = new Set(reel.storage?.keep ?? []);
  const clear = new Set(reel.storage?.clearable ?? []);
  return `${levels("reel", { brand, project, reel })}
    <div class="reel-title"><div><h1>${escape(reel.title)}</h1><p>${escape(brand?.name ?? "Unsorted")}${project ? ` · ${escape(project.title)}` : ""} · ${escape(reel.format ?? "reel")} · ${escape(reel.agent?.app ?? "no agent yet")}</p></div>
      <span class="run-chip" style="--c:${c};border-color:${c}">${escape(chip(reel))}</span></div>
    <ol class="stepper" id="stepper" data-live aria-label="Stages">${steps}</ol>
    <div class="reel-deck" style="--c:${c};--g:${g}">
      <div class="stack">
        <div class="hero-frame" id="hero" data-live>${poster(reel)}${isWorking(reel) ? '<span class="scan"></span>' : ""}
          ${file ? `<button class="play" data-action="preview" data-reel="${reel.key}" aria-label="Preview reel">${icon("play")}</button>` : ""}
          <div class="state">${escape(human[reel.stage])} · ${pct(reel.progress)}<span class="bar" style="margin-top:6px"><i style="--w:${pct(reel.progress)}"></i></span></div></div>
        <section class="panel"><div class="panel-head"><h2>Versions</h2><span class="hud">${(reel.versions ?? []).length}</span></div><div class="versions" id="versions" data-live>${(reel.versions ?? []).length
          ? [...reel.versions].reverse().map((version, k) => `<button class="version" data-action="preview" data-reel="${reel.key}" data-version="${reel.versions.length - 1 - k}"><b>v${String(reel.versions.length - k).padStart(2, "0")}</b><span>${escape(version.note ?? version.file)}</span>${icon("play")}</button>`).join("")
          : '<p class="panel-note">Exports appear here as your agent adds them.</p>'}</div></section>
      </div>
      <div class="stack center">
        <section class="panel" id="progress" data-live><div class="panel-head"><h2>${escape(human[reel.stage])}</h2><span class="hud">${escape(agentName(reel).toUpperCase())}</span></div>
          <div class="progress-big">${pct(reel.progress)}</div><span class="bar" style="margin:8px 0 10px"><i style="--w:${pct(reel.progress)}"></i></span>
          ${reel.note ? `<p class="panel-note mono">${escape(reel.note)}</p>` : ""}</section>
        <section class="panel"><div class="panel-head"><h2>Activity</h2><span class="hud">studio.log.ndjson</span></div><div id="reel-feed" data-live>${feedHtml([reel], 10)}</div></section>
        <section class="panel"><details class="manifest"><summary>STUDIO.JSON · THE ONLY FILE STUDIO NEEDS</summary><pre id="manifest" data-live>${escape(JSON.stringify(manifest, null, 2))}</pre></details></section>
      </div>
      <div class="stack">
        <section class="panel fav-panel" id="post" data-live><div class="panel-head"><h2>Post it</h2><span class="hud" style="color:#9db4ff">${{ "not-scheduled": "NOT SCHEDULED", scheduled: "SCHEDULED", posted: "POSTED" }[publication]}</span></div>
          ${reel.favstash?.scheduledFor ? `<p class="panel-note">On your calendar for ${escape(new Date(reel.favstash.scheduledFor).toLocaleString())}</p>` : ""}
          ${publication === "not-scheduled" ? `<p class="panel-note">${reel.stage === "ready" ? "Approved and ready. Your agent asks for a slot on your FavStash calendar and checks analytics after it posts." : "When you approve a final, your agent asks for a slot on your FavStash calendar and checks analytics after it posts."}</p>` : ""}
          ${(reel.favstash?.postIds ?? []).length ? `<ul class="files">${reel.favstash.postIds.map(postId => `<li>${escape(postId)}</li>`).join("")}</ul>` : ""}
          ${reel.stage === "ready" && publication === "not-scheduled" && file ? `<div class="actions"><button class="btn fav" data-action="schedule" data-reel="${reel.key}">Schedule with FavStash</button><button class="btn" data-action="preview" data-reel="${reel.key}">Preview</button><button class="btn quiet" data-action="later">Later</button></div>` : ""}</section>
        <section class="panel"><div class="panel-head"><h2>Declared files</h2><span class="hud">${reel.files.length}</span></div><ul class="files" id="files" data-live>${reel.files.length
          ? reel.files.map(path => `<li class="${keep.has(path) ? "keep" : clear.has(path) ? "clear" : ""}">${escape(path)}${keep.has(path) ? "<em>KEEP</em>" : clear.has(path) ? "<em>CLEARABLE</em>" : ""}</li>`).join("")
          : '<li class="clear">Nothing declared yet. Everything else here belongs to the agent.</li>'}</ul></section>
        <section class="panel" id="reel-usage" data-live><div class="panel-head"><h2>Agent usage</h2><span class="hud">24 H</span></div>${reel.usage
          ? `<div class="usage-grid"><div><b>${number(reel.usage.output)}</b><span>OUTPUT</span></div><div><b>${number(reel.usage.cached)}</b><span>CACHED</span></div><div><b>${number(reel.usage.replies)}</b><span>REPLIES</span></div></div>`
          : '<p class="panel-note">No matching local session in the last 24 hours.</p>'}</section>
      </div>
    </div>`;
}

/* ---------- Storage ---------- */
function storagePage() {
  if (storage === null && !loadingStorage) loadStorage();
  const rows = Array.isArray(storage) ? storage : [];
  const disk = state.system?.disk;
  const declaredTotal = rows.reduce((sum, row) => sum + row.bytes, 0);
  const eligible = rows.reduce((sum, row) => sum + row.eligible, 0);
  const totals = new Map();
  for (const row of rows) totals.set(row.brand ?? "unsorted", (totals.get(row.brand ?? "unsorted") ?? 0) + row.bytes);
  const max = Math.max(1, ...totals.values());
  const used = disk ? disk.total - disk.available : 0;
  const share = value => disk ? `${Math.max(.5, value / disk.total * 100).toFixed(2)}%` : "0%";
  const low = disk && state.diskFloor && disk.available < state.diskFloor * 1e9;
  return `${levels("storage")}
    <div class="reel-title"><div><h1>Storage</h1><p>What your agents have declared, and what could be cleared once posts are live.</p></div>
      <button class="btn violet" data-action="refresh-storage">Run dry scan</button></div>
    <section class="panel"><div class="panel-head"><h2>This disk</h2><span class="hud" style="color:${low ? "#fcd9a0" : "#a1f0c9"}">${disk ? `${bytes(disk.available)} FREE${low ? " · BELOW FLOOR" : ""}` : "—"}</span></div>
      <div class="disk-bar"><i style="width:${share(declaredTotal)};background:#a78bfa"></i><i style="width:${share(Math.max(0, used - declaredTotal))};background:#3a3f4f"></i><i style="width:${disk ? share(disk.available) : "0%"};background:${low ? "#f5b454" : "#2dd4bf"}"></i></div>
      <div class="legend"><span><i style="--c:#a78bfa"></i>Declared by studio.json · ${bytes(declaredTotal)}</span><span><i style="--c:#3a3f4f"></i>Everything else · ${bytes(Math.max(0, used - declaredTotal))}</span><span><i style="--c:${low ? "#f5b454" : "#2dd4bf"}"></i>Free · ${bytes(disk?.available)}</span></div></section>
    <div class="two">
      <section class="panel"><div class="panel-head"><h2>By brand</h2><span class="hud">FROM studio.json</span></div>${[...totals].map(([id, total]) =>
        `<div class="brand-bar"><div><span>${escape(brandOf(id)?.name ?? "Unsorted")}</span><b>${bytes(total)}</b></div><span class="bar"><i style="--w:${(total / max * 100).toFixed(1)}%;--tint:${brandColor(id)}"></i></span></div>`).join("") || '<p class="panel-note">No declared storage yet.</p>'}</section>
      <section class="panel fav-panel"><div class="panel-head"><h2>Safe to free</h2><span class="hud" style="color:#9db4ff">DRY RUN</span></div>
        <div class="big-number" style="color:#cfe0ff;text-shadow:0 0 20px rgba(109,139,255,.5)">${bytes(eligible)}</div>
        <p class="panel-note" style="margin-top:6px">Only paths a reel marks as clearable, and only once FavStash shows the post is live. Studio never deletes in this version; ask your agent to clear them.</p></section>
    </div>
    <section class="panel" style="margin-top:16px"><div class="panel-head"><h2>Declared folders and files</h2><span class="hud">${rows.length}</span></div>${storage === "error" ? '<p class="panel-note">Couldn\'t read storage.</p>' : storage === null ? '<p class="panel-note">Measuring declared files…</p>'
      : rows.map(row => `<div class="storage-row"><span><a href="#/reel/${row.reel}" style="color:#c4b5fd">${escape(row.title)}</a> <small>${escape(row.path)}</small></span><b>${bytes(row.bytes)}${row.eligible ? ` · ${bytes(row.eligible)} clearable` : ""}</b></div>`).join("") || '<p class="panel-note">No declared files yet.</p>'}</section>`;
}

/* ---------- Guide ---------- */
function guidePage() {
  const steps = [
    ["01", "Ask your agent", "Tell Claude Code or Codex what to make. It uses the editing skills and your brand's rules.", '"Make 3 reels from yesterday\'s stream"', "#a78bfa"],
    ["02", "Brand, project, reel", "Agents create whatever files they need. Each brand, project and reel adds one small studio.json that tells Studio what to show, keep and clear.", "studio.json · brand | project | reel", "#a78bfa"],
    ["03", "Watch it here", "Studio runs on this computer. Your agent can open it in its own browser to show progress and previews instead of building a new page each time.", `http://localhost:${location.port || 4800}`, "#a78bfa"],
    ["04", "Review and approve", "Compare versions and approve the final. Your notes go straight back to the agent.", "studio select exports/final.mp4", "#a78bfa"],
    ["05", "Schedule with FavStash", "When a reel is ready, your agent asks for a slot on your FavStash calendar and posts only after you say yes.", "publish-and-analyze skill", "#6d8bff"],
    ["06", "Learn and free space", "Your agent checks each post's analytics through FavStash, suggests what to make next and clears working files once it's live.", "storage.clearable in studio.json", "#a1f0c9"],
  ];
  return `${levels("guide")}
    <div class="guide-hero"><span class="hud" style="color:#a1f0c9">● 100% LOCAL</span><h1>Your agent edits. Studio shows it. FavStash posts it.</h1>
      <p>Everything runs on your computer with the Claude or ChatGPT plan you already pay for. Nothing leaves your machine until you schedule it.</p>
      <div class="actions"><button class="btn violet" data-action="copy-setup">Copy the setup prompt</button><a class="btn" href="#/">Back to mission control</a></div></div>
    <section class="loop" aria-label="The loop">
      <div class="zone local"><span class="hud" style="color:#c4b5fd">YOUR COMPUTER</span><div class="nodes">
        <div class="node"><strong>You</strong><small>"make 3 reels"</small></div><span class="link-line"></span>
        <div class="node hot"><strong>Claude Code or Codex</strong><small>your existing plan</small></div><span class="link-line"></span>
        <div class="node"><strong>Brand › project › reel</strong><small>your videos folder</small></div><span class="link-line"></span>
        <div class="node hot"><strong>FavStash Studio</strong><small>localhost</small></div></div></div>
      <div class="zone fav"><span class="hud" style="color:#9db4ff">FAVSTASH</span><div class="fav-grid"><div><strong>Calendar</strong><small>picks the slot</small></div><div><strong>Posting</strong><small>IG, TikTok, YouTube, LinkedIn</small></div><div><strong>Analytics</strong><small>back to your agent</small></div></div>
        <p class="panel-note" style="margin-top:10px">Only the finished video goes up, and only after you say yes.</p></div>
    </section>
    <section class="steps">${steps.map(([n, title, body, code, tint]) => `<div class="step" style="--c:${tint}66;--t:${tint}"><em>${n}</em><strong>${title}</strong><p>${body}</p><code>${escape(code)}</code></div>`).join("")}</section>`;
}

const missingPage = () => `${levels("missing")}<div class="reel-title"><div><h1>This view is unavailable</h1><p>The item may have moved or its studio.json has changed.</p></div><a class="btn" href="#/">Back to mission control</a></div>`;

/* ---------- Paint ---------- */
function paint(html) {
  const { page, id, extra } = route();
  const key = `${page}:${id ?? ""}:${extra ?? ""}`;
  if (content.dataset.page === key) {
    const template = document.createElement("template");
    template.innerHTML = html;
    for (const next of template.content.querySelectorAll("[data-live]")) {
      const now = document.getElementById(next.id);
      if (now && now.innerHTML !== next.innerHTML) now.innerHTML = next.innerHTML;
    }
    return;
  }
  content.dataset.page = key;
  content.innerHTML = html;
}
function render() {
  if (!state) return;
  renderChrome();
  const { page, id, extra } = route();
  paint(page === "mission" ? missionPage() : page === "brand" ? brandPage(id, extra) : page === "reel" ? reelPage(id)
    : page === "storage" ? storagePage() : page === "guide" ? guidePage() : missingPage());
}

/* ---------- Live changes ---------- */
function celebrate(event) {
  const layer = document.getElementById("fx");
  const words = event.kind === "project" ? ["NEW PROJECT", event.title] : event.kind === "reel" ? ["NEW REEL", event.title] : [human[event.reel.stage].toUpperCase(), event.title];
  const brand = brandOf(event.brand);
  if (!layer || route().page !== "mission") {
    showToast(`${words[0]} · ${words[1]}${brand ? ` · ${brand.name}` : ""}`);
    return;
  }
  const target = planetPos(event.brand) ?? { left: 50, top: 12, tint: "#6d8bff" };
  let origin = { left: 50, top: 50 };
  if (event.kind === "stage") {
    const sat = satelliteLayout().find(item => item.reel.key === event.reel.key);
    if (sat) origin = toPct(sat.x, sat.y);
  }
  const wrap = document.createElement("div");
  wrap.style.cssText = `--cx:${origin.left}%;--cy:${origin.top}%;--tx:${target.left}%;--ty:${target.top}%;--tc:${target.tint}`;
  wrap.innerHTML = `<span class="ripple"></span><span class="ripple late"></span><span class="flash"></span>${event.kind === "stage" ? "" : '<span class="comet"></span><span class="land"></span>'}
    <div class="bulletin"><b>● ${escape(words[0])}</b><span>${escape(words[1])}</span>${brand ? `<em>→ ${escape(brand.name)}</em>` : ""}</div>`;
  layer.append(wrap);
  setTimeout(() => wrap.remove(), 3500);
}

function accept(next) {
  const before = state;
  let event = null;
  if (before) {
    const oldReels = new Map(before.reels.map(reel => [reel.key, reel]));
    const oldProjects = new Set(before.projects.map(project => project.key));
    const newProject = next.projects.find(project => !oldProjects.has(project.key));
    const newReel = next.reels.find(reel => !oldReels.has(reel.key));
    const staged = next.reels.find(reel => oldReels.has(reel.key) && oldReels.get(reel.key).stage !== reel.stage);
    const moved = next.reels.find(reel => oldReels.has(reel.key) && oldReels.get(reel.key).progress !== reel.progress);
    if (newProject) event = { kind: "project", brand: newProject.brand, title: newProject.title };
    else if (newReel) event = { kind: "reel", brand: newReel.brand, title: newReel.title, reel: newReel };
    else if (staged) event = { kind: "stage", brand: staged.brand, title: staged.title, reel: staged };
    else if (moved) event = { kind: "progress", reel: moved };
  }
  pingKey = event?.reel?.key ?? null;
  state = next;
  render();
  if (event && event.kind !== "progress") celebrate(event);
}

async function loadStorage() {
  loadingStorage = true;
  try {
    const response = await fetch("/api/storage");
    if (!response.ok) throw new Error("Unable to scan");
    storage = await response.json();
  } catch {
    storage = "error";
  } finally {
    loadingStorage = false;
    if (route().page === "storage") {
      content.dataset.page = "";
      render();
    }
  }
}

function modal(title, body) {
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-heading">${escape(title)}</h2><button class="btn quiet" data-action="close" aria-label="Close">${icon("cross")}</button></div>${body}`;
  if (!dialog.open) dialog.showModal();
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast("Copied. Paste it into your Claude Code or Codex chat.");
  } catch {
    modal("Copy into your agent", `<textarea id="handoff" readonly>${escape(text)}</textarea>`);
    dialog.querySelector("textarea").select();
  }
}
function handoff(title, intro, prompt, label) {
  modal(title, `<p>${escape(intro)}</p><textarea id="handoff" readonly>${escape(prompt)}</textarea><div class="actions"><button class="btn fav" data-action="copy-handoff">${escape(label)}</button></div>`);
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  const reel = state?.reels.find(item => item.key === (button.dataset.reel ?? route().id));
  const brand = brandOf(button.dataset.brand);
  if (action === "all") {
    showingAll = !showingAll;
    render();
  }
  if (action === "refresh-storage" && !loadingStorage) {
    storage = null;
    content.dataset.page = "";
    render();
  }
  if (action === "copy-setup") copy(SETUP_PROMPT);
  if (action === "close") dialog.close();
  if (action === "later") showToast("It stays ready in mission control.");
  if (action === "preview" && reel) {
    const file = button.dataset.version !== undefined ? reel.versions?.[Number(button.dataset.version)]?.file : reel.final ?? reel.versions?.at(-1)?.file;
    if (file) modal(reel.title, `<video controls autoplay playsinline src="${posterUrl(reel, file)}"></video>`);
  }
  if (action === "schedule" && reel) {
    const prompt = state.demo
      ? "Show me how the publish-and-analyze skill would prepare a schedule for this demo reel. Use a dry run with no upload, draft or schedule."
      : `Use the publish-and-analyze skill to prepare a FavStash schedule for the reel "${reel.title}". Reel manifest: ${reel.directory}/studio.json. Show me the chosen export, proposed caption, account, platform, and date/time for confirmation before scheduling. After it posts, check its analytics through FavStash.`;
    handoff("Schedule with FavStash", "Send this in your Claude Code or Codex chat. Your agent shows you everything before it schedules.", prompt, "Copy scheduling prompt");
  }
  if (action === "copy-analytics" && brand) {
    handoff("Check analytics", "Send this in your Claude Code or Codex chat.", `Use FavStash to check how ${brand.name}'s recent posts performed. Compare hooks and watch time, then suggest the next three reels for this brand.`, "Copy analytics prompt");
  }
  if (action === "copy-project" && brand) {
    handoff("New project", "Send this in your Claude Code or Codex chat and describe what you want.", `Start a new FavStash Studio project for ${brand.name}: write its studio.json (kind: project, brand: ${brand.id}), then plan the reels with me.`, "Copy project prompt");
  }
  if (action === "copy-handoff") copy(dialog.querySelector("textarea").value);
});
dialog.addEventListener("close", () => { dialog.innerHTML = ""; });
window.addEventListener("hashchange", () => {
  if (dialog.open) dialog.close();
  if (location.hash === "#content") return;
  content.dataset.page = "";
  render();
  document.querySelector("h1")?.setAttribute("tabindex", "-1");
  window.scrollTo(0, 0);
});
const stream = new EventSource("/events");
const streamStatus = document.querySelector("#stream-status");
const streamLight = document.querySelector("#stream-light");
stream.addEventListener("studio", event => {
  accept(JSON.parse(event.data));
  streamStatus.textContent = "LIVE ON THIS DEVICE";
  streamLight.classList.add("up");
});
stream.onerror = () => {
  streamStatus.textContent = "RECONNECTING";
  streamLight.classList.remove("up");
  if (!state) content.innerHTML = '<p class="loading">WAITING FOR THE LOCAL STUDIO SERVER…</p>';
};
