const content = document.querySelector("main");
const drawer = document.querySelector("#drawer");
const scrim = document.querySelector("#scrim");
const dialog = document.querySelector("dialog");
const toasts = document.querySelector("#toasts");

const STAGES = ["brief", "script", "storyboard", "edit", "render", "review", "ready", "scheduled", "posted", "archived"];
const TRACK = ["brief", "script", "storyboard", "edit", "render", "review", "ready"];
const SHORT = { brief: "Brief", script: "Script", storyboard: "Board", edit: "Edit", render: "Render", review: "Review", ready: "Ready" };
const DOING = { brief: "Reading the brief", script: "Writing the script", storyboard: "Planning the shots", edit: "Editing", render: "Rendering",
  review: "Waiting for your review", ready: "Ready to post", scheduled: "Scheduled", posted: "Posted", archived: "Finished" };
// Green is kept out of brand colours: in Show mode a green ring means a video is done.
const PALETTE = ["#6b9bff", "#f0a3e3", "#fbbf24", "#a78bfa", "#fb923c", "#22d3ee"];
const LIVE_WINDOW = 2 * 60 * 60 * 1000;
const SETUP = "Set up FavStash Studio from this checkout following docs/studio/FIRST_EDIT.md. Open it in your in-app browser and help me make my first reel.";
const STARTER = "Make a reel from my latest recording with the FavStash editing skills and track it in FavStash Studio.";

const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const clamp = value => Math.max(0, Math.min(1, Number(value) || 0));
const pct = value => `${Math.round(clamp(value) * 100)}%`;
const bytes = value => value == null ? "—" : value >= 1e9 ? `${(value / 1e9).toFixed(1)} GB` : value >= 1e6 ? `${(value / 1e6).toFixed(0)} MB` : `${Math.max(1, Math.round(value / 1e3))} KB`;
const stamp = value => Date.parse(value ?? 0) || 0;
function ago(value) {
  const seconds = Math.max(0, (Date.now() - stamp(value)) / 1000);
  if (seconds < 50) return "just now";
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)} h ago`;
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" }).format(new Date(stamp(value)));
}
const when = value => new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(stamp(value)));
const icon = path => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
const ICONS = {
  close: '<path d="m6 6 12 12M18 6 6 18"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  play: '<path d="m8 5 11 7-11 7z"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  reel: '<rect x="6" y="3" width="12" height="18" rx="3"/><path d="m10.5 9.5 4 2.5-4 2.5z"/>',
};

let state = null;
let base = "now";
let mounted = null;
let drawerKey = null;
let brandFilter = "all";
let statusFilter = "all";
let query = "";
let storage = null;

/* ---------- Reel helpers ---------- */
const index = stage => STAGES.indexOf(stage);
const isPosted = reel => reel.stage === "posted" || reel.favstash?.status === "posted";
const isScheduled = reel => !isPosted(reel) && (reel.stage === "scheduled" || reel.favstash?.status === "scheduled");
const isActive = reel => index(reel.stage) < index("review") && !isScheduled(reel) && !isPosted(reel);
const isLive = reel => isActive(reel) && Date.now() - stamp(reel.updatedAt) < LIVE_WINDOW;
const needsYou = reel => !reel.readOnly && !isScheduled(reel) && !isPosted(reel) && (reel.stage === "review" || reel.stage === "ready");
const isFresh = reel => reel.readOnly && reel.stage === "review";
const isWorking = reel => ["script", "storyboard", "edit", "render"].includes(reel.stage);
const brandOf = id => state?.brands.find(brand => brand.id === id);
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const projectOf = id => state?.projects.find(project => project.id === id);
function colorOf(id) {
  const brand = brandOf(id);
  if (/^#[\da-f]{6}$/i.test(brand?.color ?? "")) return brand.color;
  const at = state?.brands.findIndex(item => item.id === id) ?? -1;
  return at < 0 ? "#8e8e97" : PALETTE[at % PALETTE.length];
}
const agentName = reel => reel.readOnly ? "Folder" : reel.agent?.app === "codex" ? "Codex" : reel.agent?.app === "claude-code" ? "Claude Code" : "Agent";
const media = (reel, file) => `/media?${new URLSearchParams({ reel: reel.key, file })}`;
const still = reel => reel.poster ? media(reel, reel.poster) : reel.final ? `/thumb?reel=${reel.key}` : null;
function label(reel) {
  if (isPosted(reel)) return "POSTED";
  if (isScheduled(reel)) return reel.favstash?.scheduledFor ? when(reel.favstash.scheduledFor).toUpperCase() : "SCHEDULED";
  if (reel.stage === "edit" || reel.stage === "render") return `${reel.stage.toUpperCase()} ${pct(reel.progress)}`;
  if (reel.stage === "archived") return "DONE";
  return (SHORT[reel.stage] ?? reel.stage).toUpperCase();
}
function tint(reel) {
  if (isPosted(reel)) return "#8e8e97";
  if (isScheduled(reel)) return "#a3c1ff";
  if (reel.stage === "ready") return "#f4f4f5";
  if (reel.stage === "review") return "#f0a3e3";
  if (isWorking(reel)) return "#6b9bff";
  return "#9f9fa8";
}
function frame(reel, { tag = true, scan = false } = {}) {
  const src = still(reel);
  return `<span class="frame" style="--c:${tint(reel)}">${src ? `<img src="${src}" alt="" loading="lazy">` : `<span class="ph">${icon(ICONS.reel)}</span>`}${scan ? '<span class="scan"></span>' : ""}${tag ? `<span class="tag">${escape(label(reel))}</span>` : ""}${reel.readOnly && tag ? '<span class="view">VIEW</span>' : ""}</span>`;
}
function track(reel) {
  const at = TRACK.indexOf(reel.stage);
  return `<ol class="track" aria-label="Stage: ${escape(DOING[reel.stage])}">${TRACK.map((stage, i) =>
    `<li class="${i < at ? "done" : i === at ? "now" : ""}"><span></span>${SHORT[stage]}</li>`).join("")}</ol>`;
}
const where = reel => [brandOf(reel.brand)?.name, projectOf(reel.project)?.title].filter(Boolean).map(escape).join(" · ") || (reel.readOnly ? escape(reel.source) : "Unsorted");

/* ---------- Chrome ---------- */
function chrome() {
  const { page } = route();
  document.body.classList.toggle("showing", base === "show" && !["reel", "storage", "favstash", "help"].includes(page));
  document.querySelectorAll("[data-nav]").forEach(link => link.toggleAttribute("aria-current", link.dataset.nav === base));
  const total = state.reels.length;
  document.querySelector("#where").textContent = state.demo ? "Demo workspace · nothing real is touched" : `${state.name} · ${total} ${total === 1 ? "reel" : "reels"} on this computer`;
  const disk = state.system?.disk;
  const pill = document.querySelector("#disk");
  if (disk) {
    const low = state.diskFloor && disk.available < state.diskFloor * 1e9;
    pill.hidden = false;
    pill.classList.toggle("low", Boolean(low));
    pill.textContent = `${bytes(disk.available)} free${low ? " · low" : ""}`;
  }
  const words = { demo: ["Demo", "Schedule and analytics"], "signed-in": ["Connected", "Ready to schedule"], expired: ["Sign in again", "Your sign-in expired"],
    "signed-out": ["Connect", "Schedule from Studio"], unknown: ["Checking", "Schedule and analytics"], unavailable: ["Connect", "Schedule from Studio"] };
  const [status, line] = words[state.connection] ?? words.unknown;
  const fav = document.querySelector("#connection");
  fav.dataset.connected = String(state.connection === "signed-in" || state.connection === "demo");
  fav.querySelector("b").innerHTML = `FavStash <i>${escape(status)}</i>`;
  fav.querySelector("small").textContent = line;
}

/* ---------- Now ---------- */
function liveCard(reel) {
  return `<article class="live-card" data-key="${reel.key}" style="--c:${colorOf(reel.brand)}">
    <a href="#/reel/${reel.key}" aria-label="Open ${escape(reel.title)}">${frame(reel, { scan: isWorking(reel) })}</a>
    <div class="live-body">
      <div class="who"><span class="dot"></span><span>${where(reel)}</span><span class="agent ${reel.agent?.app === "codex" ? "codex" : ""}">${escape(agentName(reel))}</span></div>
      <h3><a href="#/reel/${reel.key}">${escape(reel.title)}</a></h3>
      ${track(reel)}
      <p class="status"><span class="txt">${escape(reel.note || DOING[reel.stage])}</span><i class="caret"></i></p>
      <div class="meter"><span class="bar"><i style="--w:${pct(reel.progress)}"></i></span><b>${pct(reel.progress)}</b><small>${ago(reel.updatedAt)}</small></div>
    </div></article>`;
}
function miniCard(reel) {
  const ready = reel.stage === "ready";
  const actions = reel.readOnly
    ? `<a class="btn small" href="#/reel/${reel.key}">Watch</a>`
    : ready ? `<button class="btn fav small" data-act="schedule" data-key="${reel.key}">Schedule with FavStash</button><a class="btn small" href="#/reel/${reel.key}">Watch</a>`
      : `<a class="btn primary small" href="#/reel/${reel.key}">Review</a><button class="btn small" data-act="changes" data-key="${reel.key}">Ask for changes</button>`;
  const line = ready ? "Approved and ready to post" : reel.readOnly ? `New export · ${ago(reel.updatedAt)}` : `${reel.versions?.length ? `v${String(reel.versions.length).padStart(2, "0")}` : "A cut"} is waiting for you`;
  return `<div class="mini"><a href="#/reel/${reel.key}">${frame(reel, { tag: false })}</a><div><h3>${escape(reel.title)}</h3><p>${line}</p><div class="acts">${actions}</div></div></div>`;
}
function favCard(reel) {
  const posted = isPosted(reel);
  const line = posted ? `Posted · ${ago(reel.updatedAt)}` : reel.favstash?.scheduledFor ? `Goes out ${escape(when(reel.favstash.scheduledFor))}` : "On your FavStash calendar";
  const action = posted ? `<button class="btn small" data-act="analytics" data-key="${reel.key}">How did it do?</button>` : `<a class="btn small" href="#/reel/${reel.key}">Details</a>`;
  return `<div class="mini"><a href="#/reel/${reel.key}">${frame(reel, { tag: false })}</a><div><h3>${escape(reel.title)}</h3><p>${line}</p><div class="acts">${action}</div></div></div>`;
}
function tile(reel) {
  return `<a class="tile" href="#/reel/${reel.key}">${frame(reel, { scan: isLive(reel) && isWorking(reel) })}<h3>${escape(reel.title)}</h3>
    <p style="--c:${colorOf(reel.brand)}"><i></i><span>${escape(brandOf(reel.brand)?.name ?? (reel.readOnly ? reel.source : "Unsorted"))} · ${ago(reel.updatedAt)}</span></p></a>`;
}
function nowView() {
  return `<section class="hero"><div><h1 id="now-title"></h1><p id="now-sub"></p></div>
      <div class="acts"><a class="btn" href="#/show">Show mode</a><a class="btn ghost" href="#/help">How it works</a></div></section>
    <div id="live" class="live"></div><div id="idle"></div>
    <section class="section" id="needs-wrap"><div class="section-head"><h2>Needs you <small id="needs-count"></small></h2></div><div class="row" id="needs"></div></section>
    <section class="section" id="fresh-wrap"><div class="section-head"><h2>New in your folders <small>read-only</small></h2><a href="#/library">See all →</a></div><div class="row" id="fresh"></div></section>
    <section class="section" id="fav-wrap"><div class="section-head"><h2>On FavStash</h2><a href="#/favstash">How scheduling works</a></div><div class="row" id="favrow"></div></section>
    <section class="section" id="recent-wrap"><div class="section-head"><h2>Recently made</h2><a href="#/library">Open library →</a></div><div class="grid" id="recent"></div></section>`;
}
// Compares with what was last set: the browser re-serialises SVG (<circle/> becomes <circle></circle>),
// so comparing innerHTML would replace unchanged markup and restart its animations.
const lastSet = new WeakMap();
function setHTML(id, html) {
  const el = document.getElementById(id);
  if (!el || lastSet.get(el) === html) return;
  lastSet.set(el, html);
  el.innerHTML = html;
}
// Keeps each live card's element so a new card animates in and updates don't restart its motion.
function reconcile(container, items, view) {
  const existing = new Map([...container.children].map(el => [el.dataset.key, el]));
  items.forEach((item, i) => {
    const html = view(item);
    let el = existing.get(item.key);
    if (!el) {
      const t = document.createElement("template");
      t.innerHTML = html.trim();
      el = t.content.firstElementChild;
      el.classList.add("enter");
      el.addEventListener("animationend", () => el.classList.remove("enter"), { once: true });
    } else {
      existing.delete(item.key);
      if (el.dataset.sig !== html) {
        const t = document.createElement("template");
        t.innerHTML = html.trim();
        if (el.dataset.stage && el.dataset.stage !== item.stage) {
          el.classList.remove("bump");
          void el.offsetWidth;
          el.classList.add("bump");
        }
        el.replaceChildren(...t.content.firstElementChild.childNodes);
      }
    }
    el.dataset.sig = html;
    el.dataset.stage = item.stage;
    if (container.children[i] !== el) container.insertBefore(el, container.children[i] ?? null);
  });
  for (const el of existing.values()) el.remove();
}
function onboarding() {
  return `<div class="steps">
    <div class="step"><em>01</em><h3>Ask your agent</h3><p>Paste this into Claude Code or Codex. It sets up the editing skills and makes your first reel here.</p><code>${escape(SETUP)}</code><button class="btn primary" data-act="copy" data-text="${escape(SETUP)}">${icon(ICONS.copy)}Copy prompt</button></div>
    <div class="step"><em>02</em><h3>See the edits you already have</h3><p>Point the studio at a folder of past edits. It only reads: nothing is moved, renamed or changed.</p><code>npm run studio -- library ~/Videos/edits</code><button class="btn" data-act="copy" data-text="npm run studio -- library ~/Videos/edits">${icon(ICONS.copy)}Copy command</button></div>
    <div class="step"><em>03</em><h3>Watch a demo first</h3><p>A sample workspace where reels move through script, edit, render and review on their own.</p><code>npm run studio -- demo</code><button class="btn" data-act="copy" data-text="npm run studio -- demo">${icon(ICONS.copy)}Copy command</button></div>
  </div>`;
}
function updateNow() {
  const reels = state.reels;
  const allLive = reels.filter(isLive).sort((a, b) => stamp(b.updatedAt) - stamp(a.updatedAt));
  const live = allLive.slice(0, 6);
  const needs = reels.filter(needsYou).sort((a, b) => stamp(b.updatedAt) - stamp(a.updatedAt));
  const fav = [...reels.filter(isScheduled).sort((a, b) => stamp(a.favstash?.scheduledFor) - stamp(b.favstash?.scheduledFor)),
    ...reels.filter(reel => isPosted(reel) && Date.now() - stamp(reel.updatedAt) < 7 * 86400000)].slice(0, 6);
  const fresh = reels.filter(isFresh).sort((a, b) => stamp(b.updatedAt) - stamp(a.updatedAt));
  const recent = reels.filter(reel => !isLive(reel) && !isFresh(reel)).sort((a, b) => stamp(b.updatedAt) - stamp(a.updatedAt)).slice(0, 12);
  const many = new Set(allLive.map(agentName)).size > 1;
  setHTML("now-title", live.length
    ? `<span class="livedot"></span>${many ? "Your agents are" : "Your agent is"} making <em>${allLive.length} ${allLive.length === 1 ? "reel" : "reels"}</em>`
    : `<span class="livedot off"></span>${reels.length ? "Nothing in the works right now" : "Welcome to your studio"}`);
  setHTML("now-sub", allLive.length > live.length ? `Live from your folders: the ${live.length} most recent are below. Show mode maps all of them.`
    : live.length ? "Live from your folders. Open a card to watch the cut."
    : reels.length ? `${needs.length ? `${needs.length} ${needs.length === 1 ? "reel needs" : "reels need"} you. ` : ""}Ask Claude Code or Codex for the next one and it shows up here.`
      : "Everything stays on this computer. Your agent does the editing; this is where you watch, approve and post.");
  reconcile(document.getElementById("live"), live, liveCard);
  setHTML("idle", !reels.length ? onboarding() : live.length ? ""
    : `<div class="idle-card"><p>Start one from Claude Code or Codex, for example <span class="mono">"Make a reel from my latest recording"</span>. It appears here as soon as your agent starts.</p><button class="btn primary" data-act="copy" data-text="${escape(STARTER)}">${icon(ICONS.copy)}Copy a starter prompt</button></div>`);
  document.getElementById("needs-wrap").hidden = !needs.length;
  setHTML("needs-count", needs.length ? String(needs.length) : "");
  setHTML("needs", needs.slice(0, 6).map(miniCard).join(""));
  document.getElementById("fresh-wrap").hidden = !fresh.length;
  setHTML("fresh", fresh.slice(0, 8).map(miniCard).join(""));
  document.getElementById("fav-wrap").hidden = !fav.length;
  setHTML("favrow", fav.map(favCard).join(""));
  document.getElementById("recent-wrap").hidden = !recent.length;
  setHTML("recent", recent.map(tile).join(""));
}

/* ---------- Library ---------- */
const FILTERS = [["all", "All"], ["working", "In progress"], ["needs", "To review"], ["scheduled", "Scheduled"], ["posted", "Posted"], ["done", "Finished"]];
const PASSES = { all: () => true, working: isActive, needs: reel => needsYou(reel) || isFresh(reel), scheduled: isScheduled, posted: isPosted, done: reel => reel.stage === "archived" };
function libraryView() {
  return `<section class="hero"><div><h1>Library</h1><p id="lib-sub"></p></div></section>
    <div class="tools"><label class="search">${icon(ICONS.search)}<input id="q" type="search" placeholder="Search titles, brands and projects" value="${escape(query)}" autocomplete="off" aria-label="Search the library"></label>
      <div class="seg" id="status" role="group" aria-label="Filter by status"></div></div>
    <div class="chips" id="brands" role="group" aria-label="Filter by brand"></div>
    <div class="grid" id="lib"></div><p class="empty-note" id="lib-empty" hidden>Nothing matches. Clear the search or pick another filter.</p>`;
}
function updateLibrary() {
  const sources = state.library?.length ? ` · read-only folders: ${state.library.map(escape).join(", ")}` : "";
  setHTML("lib-sub", `${count(state.reels.length, "reel")}${sources}`);
  setHTML("status", FILTERS.map(([id, name]) => `<button data-act="status" data-id="${id}" aria-pressed="${statusFilter === id}">${name} <small>${state.reels.filter(PASSES[id]).length}</small></button>`).join(""));
  const counts = new Map();
  for (const reel of state.reels) counts.set(reel.brand ?? "unsorted", (counts.get(reel.brand ?? "unsorted") ?? 0) + 1);
  const chips = [["all", "All brands", state.reels.length, "#6b9bff"],
    ...state.brands.filter(brand => counts.get(brand.id)).map(brand => [brand.id, brand.name, counts.get(brand.id), colorOf(brand.id)])];
  if (counts.get("unsorted")) chips.push(["unsorted", "Unsorted", counts.get("unsorted"), "#8e8e97"]);
  setHTML("brands", chips.map(([id, name, total, c]) => `<button class="chip" data-act="brand" data-id="${escape(id)}" aria-pressed="${brandFilter === id}" style="--c:${c}"><i></i>${escape(name)} <small>${total}</small></button>`).join(""));
  const needle = query.trim().toLowerCase();
  const list = state.reels.filter(PASSES[statusFilter])
    .filter(reel => brandFilter === "all" || (brandFilter === "unsorted" ? !reel.brand : reel.brand === brandFilter))
    .filter(reel => !needle || `${reel.title} ${brandOf(reel.brand)?.name ?? ""} ${projectOf(reel.project)?.title ?? ""} ${reel.id}`.toLowerCase().includes(needle))
    .sort((a, b) => stamp(b.updatedAt) - stamp(a.updatedAt));
  setHTML("lib", list.slice(0, 240).map(tile).join(""));
  document.getElementById("lib-empty").hidden = list.length > 0;
}

/* ---------- Show mode ---------- */
// A map of the studio for a second screen: the studio in the middle, its brands around it, each brand's projects
// next and every video on the outer ring. Drawn in a 1600 × 1000 SVG; hover or click a node to follow its branch.
const W = 1600;
const H = 1000;
const CX = W / 2;
const CY = 488;
const RX = 620;
const RY = 345;
const RING = { brand: .44, project: .75, video: 1 };
const GAP = .9;
// A folded brand keeps this many video slots of the outer ring; a folded project keeps one.
const FOLDED_BRAND = 2;
const MAX_BRANDS = 12;
const MAX_PROJECTS = 8;
const MAX_VIDEOS = 64;
const DONE = "#34d399";
const PHASES = [["Planned", "#9f9fa8"], ["In the works", "#6b9bff"], ["Needs review", "#f0a3e3"], ["Ready", DONE], ["Scheduled", DONE], ["Posted", DONE]];
// The legend groups the three finished phases under one green ring.
const RINGS = [["Planned", "#9f9fa8", "plan"], ["In the works", "#6b9bff", ""], ["Needs review", "#f0a3e3", ""], ["Done", DONE, ""]];
const phase = reel => isPosted(reel) ? 5 : isScheduled(reel) ? 4 : reel.stage === "ready" ? 3 : reel.stage === "review" ? 2 : isWorking(reel) ? 1 : 0;
const making = reel => isLive(reel) && isWorking(reel);
const natural = (a, b) => String(a ?? "").localeCompare(String(b ?? ""), undefined, { numeric: true });
const enc = value => encodeURIComponent(value ?? "");
const stageText = reel => reel.stage === "brief" ? "PLANNED" : isScheduled(reel) ? "SCHEDULED" : label(reel);
// Videos are spaced by distance along the ellipse, not by angle, so the sides are as roomy as the top.
const ARC = (() => {
  const steps = 1440;
  const table = [0];
  for (let i = 1; i <= steps; i += 1) {
    const a = -Math.PI / 2 + (i - 1) / steps * 2 * Math.PI;
    const b = -Math.PI / 2 + i / steps * 2 * Math.PI;
    table.push(table[i - 1] + Math.hypot(RX * (Math.cos(b) - Math.cos(a)), RY * (Math.sin(b) - Math.sin(a))));
  }
  return { steps, table, total: table[steps] };
})();
function angleAt(share) {
  const goal = (((share % 1) + 1) % 1) * ARC.total;
  let lo = 0;
  let hi = ARC.steps;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ARC.table[mid] < goal) lo = mid; else hi = mid;
  }
  const f = (goal - ARC.table[lo]) / ((ARC.table[hi] - ARC.table[lo]) || 1);
  return -Math.PI / 2 + (lo + f) / ARC.steps * 2 * Math.PI;
}
const meanAngle = angles => Math.atan2(angles.reduce((s, a) => s + Math.sin(a), 0), angles.reduce((s, a) => s + Math.cos(a), 0));
const spot = (angle, ring) => [CX + RX * ring * Math.cos(angle), CY + RY * ring * Math.sin(angle)];
const xy = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
const curve = (a0, r0, a1, r1) => ` C${xy(spot(a0, (r0 + r1) / 2))} ${xy(spot(a1, (r0 + r1) / 2))} ${xy(spot(a1, r1))}`;
const place = (angle, ring) => `transform:translate(${spot(angle, ring).map(v => `${v.toFixed(1)}px`).join(",")})`;
// Nudges neighbours apart along their ring until their boxes stop overlapping.
function spread(items, ring, gapX = 8, gapY = 6) {
  if (items.length < 2) return;
  for (let pass = 0; pass < 90; pass += 1) {
    let moved = false;
    items.forEach((a, i) => {
      const b = items[(i + 1) % items.length];
      if (i === items.length - 1 && items.length < 3) return;
      const [ax, ay] = spot(a.angle, ring);
      const [bx, by] = spot(b.angle, ring);
      if (Math.abs(ax - bx) < (a.w + b.w) / 2 + gapX && Math.abs(ay - by) < (a.h + b.h) / 2 + gapY) {
        a.angle -= .004;
        b.angle += .004;
        moved = true;
      }
    });
    if (!moved) return;
  }
}
// What the viewer folded on this screen stays folded the next time Show mode opens.
const saved = {
  get(name, fallback) { try { return JSON.parse(localStorage.getItem(`favstash-studio:${name}`)) ?? fallback; } catch { return fallback; } },
  set(name, value) { try { localStorage.setItem(`favstash-studio:${name}`, JSON.stringify(value)); } catch { /* private mode */ } },
};
const folded = new Set(saved.get("show-folded", []));
let legendFolded = saved.get("legend-folded", false);
function setFold(key, fold) {
  if (fold === folded.has(key)) return;
  if (fold) folded.add(key); else folded.delete(key);
  saved.set("show-folded", [...folded]);
  if (state && base === "show") updateShow();
}
// Where a node's branch leaves it: the point on its outline facing away from the studio.
function rim(angle, w, h, out) {
  const ux = RX * Math.cos(angle);
  const uy = RY * Math.sin(angle);
  const len = Math.hypot(ux, uy) || 1;
  const t = Math.min(w / 2 / (Math.abs(ux / len) || 1e-9), h / 2 / (Math.abs(uy / len) || 1e-9)) + out;
  return [ux / len * t, uy / len * t];
}
// The − / + on a brand or project, set where its branch grows from: it folds the branch away and back.
const foldMark = (key, isFolded, [x, y], r) => `<g class="g-fold" data-act="fold" data-fold="${key}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
  <circle r="${r}"></circle><path d="M-3.5 0H3.5${isFolded ? "M0 -3.5V3.5" : ""}"></path></g>`;
const foldHint = (key, isFolded, kids) => isFolded ? `Its ${kids} are folded away. Click + to show them.`
  : `${pinned === key ? "Click again to let go" : "Click to keep it in focus"}. Click − to fold its ${kids} away.`;
function breakdown(reels) {
  const counts = PHASES.map(() => 0);
  for (const reel of reels) counts[phase(reel)] += 1;
  return `<ul class="tip-phases">${PHASES.map(([name, c], i) => counts[i] ? `<li><i style="background:${c}"></i>${name}<b>${counts[i]}</b></li>` : "").join("")}</ul>`;
}

// Builds the tree (brands → projects → videos), lays it out and returns the markup for every node and edge.
function studioMap() {
  const reels = state.reels.filter(reel => reel.stage !== "archived");
  const known = state.brands.map(brand => brand.id);
  const rank = id => known.includes(id) ? known.indexOf(id) : known.length + (id ? 0 : 1);
  const urgency = reel => making(reel) ? 0 : needsYou(reel) || isFresh(reel) ? 1 : isLive(reel) ? 2 : isScheduled(reel) ? 3 : 4;
  const recent = list => Math.max(0, ...list.map(reel => stamp(reel.updatedAt)));
  const ids = [...new Set(reels.map(reel => reel.brand || ""))].sort((a, b) => rank(a) - rank(b) || natural(a, b));
  const brands = ids.slice(0, MAX_BRANDS).map(id => {
    const mine = reels.filter(reel => (reel.brand || "") === id);
    const groups = new Map();
    for (const reel of mine) {
      const pid = projectOf(reel.project) ? reel.project : "";
      if (!groups.has(pid)) groups.set(pid, []);
      groups.get(pid).push(reel);
    }
    const projects = [...groups].map(([pid, list]) => ({ pid, key: `${id}/${pid}`, f: `p:${enc(`${id}/${pid}`)}`, folded: folded.has(`p:${enc(`${id}/${pid}`)}`),
      title: projectOf(pid)?.title ?? "Loose videos", reels: list,
      sorted: [...list].sort((a, b) => urgency(a) - urgency(b) || stamp(b.updatedAt) - stamp(a.updatedAt)) }))
      .sort((a, b) => Math.min(...a.reels.map(urgency)) - Math.min(...b.reels.map(urgency)) || recent(b.reels) - recent(a.reels))
      .slice(0, MAX_PROJECTS)
      .sort((a, b) => (a.pid ? 0 : 1) - (b.pid ? 0 : 1) || natural(a.title, b.title));
    return { id, f: `b:${enc(id)}`, folded: folded.has(`b:${enc(id)}`), name: brandOf(id)?.name ?? (id || "Unsorted"), color: id ? colorOf(id) : "#8e8e97", reels: mine, projects };
  });
  // Fewer videos per project when a big library would crowd the ring; the rest fold into a "+N" node.
  // Folded branches give their room back, so the open ones can show more.
  let per = 6;
  const leafCount = () => brands.reduce((sum, b) => sum + (b.folded ? FOLDED_BRAND
    : b.projects.reduce((n, p) => n + (p.folded ? 1 : Math.min(p.reels.length, per) + (p.reels.length > per ? 1 : 0)), 0)), 0);
  while (per > 1 && leafCount() > MAX_VIDEOS) per -= 1;
  for (const b of brands) for (const p of b.projects) {
    p.shown = p.sorted.slice(0, per).sort((x, y) => natural(x.id ?? x.key, y.id ?? y.key));
    p.more = p.reels.length - p.shown.length;
  }
  const slots = leafCount() + brands.length * GAP;
  const span = Math.max(slots, 18);
  let cursor = slots >= 18 ? 0 : -slots / 2;
  const nodes = [];
  const edges = [];
  const packets = [];
  const info = new Map();
  const pos = new Map();
  const take = () => {
    const angle = angleAt((cursor + .5) / span);
    cursor += 1;
    return angle;
  };
  for (const b of brands) {
    cursor += GAP / 2;
    const brandAngles = [];
    if (b.folded) for (let i = 0; i < FOLDED_BRAND; i += 1) brandAngles.push(take());
    else for (const p of b.projects) {
      p.leaves = p.folded ? [] : [...p.shown.map(reel => ({ reel })), ...(p.more ? [{ more: p.more }] : [])];
      for (const leaf of p.leaves) leaf.angle = take();
      p.angle = p.folded ? take() : meanAngle(p.leaves.map(leaf => leaf.angle));
      p.label = p.title.length > 18 ? `${p.title.slice(0, 17)}…` : p.title;
      p.w = Math.round(p.label.length * 6.4 + 52);
      p.h = 24;
      brandAngles.push(...(p.folded ? [p.angle] : p.leaves.map(leaf => leaf.angle)));
    }
    cursor += GAP / 2;
    b.angle = meanAngle(brandAngles);
    b.hot = b.reels.filter(making).length;
    b.meta = `${count(b.reels.length, "VIDEO", "VIDEOS")}${b.hot ? ` · ${b.hot} LIVE` : ""}`;
    b.w = Math.round(Math.max(b.name.length * 8.4, b.meta.length * 5.9) + 66);
    b.h = 44;
  }
  spread(brands, RING.brand);
  spread(brands.flatMap(b => b.folded ? [] : b.projects), RING.project);
  for (const b of brands) {
    const bf = b.f;
    const { hot, w } = b;
    const initial = escape(([...b.name.replace(/^brand\s+/i, "")][0] ?? "?").toUpperCase());
    nodes.push({ key: bf, html: `<g class="g-node g-brand${hot ? " live" : ""}${b.folded ? " folded" : ""}" data-key="${bf}" data-f="${bf}" data-l="${bf}" data-act="pin" tabindex="0" role="button" aria-expanded="${!b.folded}" aria-label="${escape(b.name)}: ${count(b.reels.length, "video")}" style="${place(b.angle, RING.brand)};--c:${b.color}">
      <rect class="b-chip anchor" x="${-w / 2}" y="-22" width="${w}" height="44" rx="22"></rect><circle class="b-halo" cx="${-w / 2 + 22}" r="22"></circle>
      <circle class="b-disc" cx="${-w / 2 + 22}" r="15"></circle><text class="b-i" x="${-w / 2 + 22}" y="5.5">${initial}</text>
      <text class="b-n" x="${-w / 2 + 45}" y="-2">${escape(b.name)}</text><text class="b-m" x="${-w / 2 + 45}" y="12">${b.meta}</text>
      ${foldMark(bf, b.folded, rim(b.angle, w, 44, 3), 9)}</g>` });
    edges.push({ key: `e:${bf}`, html: `<path class="g-edge l1${hot ? " hot" : ""}" data-key="e:${bf}" data-f="${bf}" data-l="${bf}" style="--c:${b.color};d:path('M${xy([CX, CY])}${curve(b.angle, 0, b.angle, RING.brand)}')" d="M${xy([CX, CY])}${curve(b.angle, 0, b.angle, RING.brand)}"></path>` });
    pos.set(bf, spot(b.angle, RING.brand));
    info.set(bf, () => `<div class="tip-h"><i style="background:${b.color}"></i><b>${escape(b.name)}</b></div>
      <p class="tip-s">${count(b.projects.length, "project")} · ${count(b.reels.length, "video")}</p>${breakdown(b.reels)}
      <em class="tip-hint">${foldHint(bf, b.folded, "projects")}</em>`);
    for (const p of b.folded ? [] : b.projects) {
      const pf = p.f;
      const line = `${bf} ${pf}`;
      const live = p.reels.filter(making).length;
      const { label: title, w } = p;
      nodes.push({ key: pf, html: `<g class="g-node g-proj${live ? " live" : ""}${p.folded ? " folded" : ""}" data-key="${pf}" data-f="${pf}" data-l="${line}" data-act="pin" tabindex="0" role="button" aria-expanded="${!p.folded}" aria-label="${escape(p.title)} in ${escape(b.name)}: ${count(p.reels.length, "video")}" style="${place(p.angle, RING.project)};--c:${b.color}">
        <rect class="anchor" x="${-w / 2}" y="-12" width="${w}" height="24" rx="12"></rect><circle cx="${-w / 2 + 13}" r="3.5"></circle>
        <text class="p-n" x="${-w / 2 + 22}" y="4">${escape(title)}</text><text class="p-c" x="${w / 2 - 11}" y="4">${p.reels.length}</text>
        ${foldMark(pf, p.folded, rim(p.angle, w, 24, 3), 7.5)}</g>` });
      const pd = `M${xy(spot(b.angle, RING.brand))}${curve(b.angle, RING.brand, p.angle, RING.project)}`;
      edges.push({ key: `e:${pf}`, html: `<path class="g-edge l2${live ? " hot" : ""}" data-key="e:${pf}" data-f="${pf}" data-l="${line}" style="--c:${b.color};d:path('${pd}')" d="${pd}"></path>` });
      pos.set(pf, spot(p.angle, RING.project));
      info.set(pf, () => `<div class="tip-h"><i style="background:${b.color}"></i><b>${escape(p.title)}</b></div>
        <p class="tip-s">${escape(b.name)} · ${count(p.reels.length, "video")}</p>${breakdown(p.reels)}
        <em class="tip-hint">${foldHint(pf, p.folded, "videos")}</em>`);
      for (const leaf of p.leaves) {
        // Labels sit on the outer side of the ring, where nothing else is drawn.
        const dx = Math.cos(leaf.angle);
        const dy = Math.sin(leaf.angle);
        const anchor = dx > .35 ? "start" : dx < -.35 ? "end" : "middle";
        const tx = anchor === "middle" ? 0 : dx * 30;
        const [ty1, ty2] = [dy * 37 - 2, dy * 37 + 11];
        const ed = `M${xy(spot(p.angle, RING.project))}${curve(p.angle, RING.project, leaf.angle, RING.video)}`;
        if (leaf.more) {
          const mf = `m:${enc(p.key)}`;
          const ml = `${line} ${mf}`;
          nodes.push({ key: mf, html: `<a class="g-node g-more" href="#/library" data-key="${mf}" data-f="${mf}" data-l="${ml}" data-act="brand-go" data-id="${escape(b.id)}" aria-label="${leaf.more} more in the library" style="${place(leaf.angle, RING.video)}">
            <circle class="anchor" r="17"></circle><text y="4">+${leaf.more}</text></a>` });
          edges.push({ key: `e:${mf}`, html: `<path class="g-edge l3" data-key="e:${mf}" data-f="${mf}" data-l="${ml}" style="--c:${b.color};d:path('${ed}')" d="${ed}"></path>` });
          pos.set(mf, spot(leaf.angle, RING.video));
          info.set(mf, () => `<div class="tip-h"><b>${count(leaf.more, "more video")}</b></div><p class="tip-s">${escape(b.name)} › ${escape(p.title)}</p><em class="tip-hint">Click to see them in the library</em>`);
          continue;
        }
        const { reel } = leaf;
        const vf = `v:${enc(reel.key)}`;
        const vl = `${line} ${vf}`;
        const ph = phase(reel);
        const c = PHASES[ph][1];
        const hot = making(reel);
        const src = still(reel);
        const fill = ph >= 2 ? 1 : ph === 1 ? clamp(reel.progress) : 0;
        const ring = 2 * Math.PI * 20.5;
        nodes.push({ key: vf, html: `<a class="g-node g-vid${hot ? " live" : ""}${ph === 0 ? " plan" : ""}${ph === 5 ? " done" : ""}" href="#/reel/${reel.key}" data-key="${vf}" data-f="${vf}" data-l="${vl}" aria-label="${escape(reel.title)}, ${escape(stageText(reel))}" style="${place(leaf.angle, RING.video)};--t:${c}">
          ${hot ? '<circle class="v-pulse" r="20.5"></circle>' : ""}<circle class="v-track anchor" r="20.5"></circle>
          ${src ? `<image href="${src}" x="-17" y="-17" width="34" height="34" preserveAspectRatio="xMidYMid slice" clip-path="url(#g-disc)"></image>` : '<path class="v-ph" d="M-4 -6 L7 0 L-4 6 Z"></path>'}
          ${fill ? `<circle class="v-prog" r="20.5" stroke-dasharray="${(fill * ring).toFixed(1)} ${ring.toFixed(1)}" transform="rotate(-90)"></circle>` : ""}
          <text class="v-n" x="${tx.toFixed(1)}" y="${ty1.toFixed(1)}" text-anchor="${anchor}">${escape(reel.title.length > 16 ? `${reel.title.slice(0, 15)}…` : reel.title)}</text>
          <text class="v-s" x="${tx.toFixed(1)}" y="${ty2.toFixed(1)}" text-anchor="${anchor}">${escape(stageText(reel))}</text></a>` });
        edges.push({ key: `e:${vf}`, html: `<path class="g-edge l3${hot ? " hot" : ""}" data-key="e:${vf}" data-f="${vf}" data-l="${vl}" style="--c:${b.color};d:path('${ed}')" d="${ed}"></path>` });
        pos.set(vf, spot(leaf.angle, RING.video));
        info.set(vf, () => `<div class="tip-v">${src ? `<img src="${src}" alt="">` : ""}<div>
          <p class="tip-s">${escape(b.name)} › ${escape(p.title)}</p><b>${escape(reel.title)}</b>
          <span class="tip-stage" style="--c:${c}">${escape(stageText(reel))}</span>${ph === 1 ? `<i class="tip-bar"><em style="width:${pct(reel.progress)};background:${c}"></em></i>` : ""}
          <p class="tip-note">${escape(reel.note || DOING[reel.stage] || "")}${isScheduled(reel) && reel.favstash?.scheduledFor ? ` · ${escape(when(reel.favstash.scheduledFor))}` : ""}</p><p class="tip-s">${escape(agentName(reel))} · ${ago(reel.updatedAt)}</p></div></div>
          <em class="tip-hint">Click to open it</em>`);
        if (hot && packets.length < 14) {
          const path = `M${xy([CX, CY])}${curve(b.angle, 0, b.angle, RING.brand)}${curve(b.angle, RING.brand, p.angle, RING.project)}${curve(p.angle, RING.project, leaf.angle, RING.video)}`;
          const dur = 4.2 + (packets.length % 4) * .45;
          packets.push(`<circle class="g-packet" r="2.8" fill="${b.color}" opacity="0" style="--c:${b.color}"><animateMotion dur="${dur}s" begin="${(packets.length * .61 % dur).toFixed(2)}s" repeatCount="indefinite" path="${path}"></animateMotion><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.08;.86;1" dur="${dur}s" begin="${(packets.length * .61 % dur).toFixed(2)}s" repeatCount="indefinite"></animate></circle>`);
        }
      }
    }
  }
  return { brands, nodes, edges, packets: packets.join(""), info, pos, reels,
    projects: brands.reduce((sum, b) => sum + b.projects.length, 0) };
}
let graph = null;
let focus = null;
let pinned = null;
// Keeps each node and edge's element across updates, so positions glide and pulses don't restart.
function keyed(container, items) {
  const existing = new Map([...container.children].map(el => [el.dataset.key, el]));
  for (const { key, html } of items) {
    let el = existing.get(key);
    existing.delete(key);
    if (el && el.dataset.sig === html) continue;
    const t = document.createElement("template");
    t.innerHTML = `<svg>${html.trim()}</svg>`;
    const next = t.content.firstElementChild.firstElementChild;
    if (!el) {
      el = next;
      container.append(el);
    } else {
      for (const { name } of [...el.attributes]) if (!next.hasAttribute(name)) el.removeAttribute(name);
      for (const { name, value } of [...next.attributes]) if (el.getAttribute(name) !== value) el.setAttribute(name, value);
      if (el.dataset.inner !== next.innerHTML) el.replaceChildren(...next.childNodes);
    }
    el.dataset.sig = html;
    el.dataset.inner = el.innerHTML;
  }
  for (const el of existing.values()) el.remove();
}
function showView() {
  focus = null;
  pinned = null;
  const rings = ["brand", "project"].map(ring => `<ellipse class="g-ring" cx="${CX}" cy="${CY}" rx="${RX * RING[ring]}" ry="${RY * RING[ring]}"></ellipse>`).join("");
  return `<section class="show" aria-label="Show mode: a map of your studio">
    <div class="hud tl"><b><img src="/logo.png" alt="">FavStash Studio<span class="crumb">Studio map</span></b><span class="live-line"><i class="pulse"></i><span id="show-sub"></span></span></div>
    <div class="hud tr"><span id="show-fav"></span><a class="exit" href="#/now">Exit <kbd>Esc</kbd></a></div>
    <svg class="g-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Your studio in the middle, its brands around it, each brand's projects next, and every video on the outer ring">
      <defs>
        <radialGradient id="core-halo"><stop offset="0" stop-color="#6b9bff" stop-opacity=".32"/><stop offset=".55" stop-color="#6b9bff" stop-opacity=".07"/><stop offset="1" stop-color="#6b9bff" stop-opacity="0"/></radialGradient>
        <radialGradient id="core-fill" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="#1c2335"/><stop offset="1" stop-color="#0b0d13"/></radialGradient>
        <clipPath id="g-disc" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath>
        <clipPath id="core-logo"><rect x="${CX - 15}" y="${CY - 38}" width="30" height="30" rx="8"/></clipPath>
      </defs>
      ${rings}<g id="g-edges"></g><g id="g-packets"></g>
      <g class="g-core"><circle class="breathe" cx="${CX}" cy="${CY}" r="104" fill="url(#core-halo)"/><circle cx="${CX}" cy="${CY}" r="60" fill="url(#core-fill)" stroke="#a3c1ff" stroke-opacity=".4"/>
        <image href="/logo.png" x="${CX - 15}" y="${CY - 38}" width="30" height="30" clip-path="url(#core-logo)"/>
        <text class="core-t" x="${CX}" y="${CY + 10}">Your studio</text><text class="core-s" id="g-core-s" x="${CX}" y="${CY + 26}"></text></g>
      <g id="g-nodes"></g><g id="g-fx"></g>
    </svg>
    <div class="g-tip glass" id="g-tip" hidden></div>
    <div class="hud bl glass legend${legendFolded ? " folded" : ""}">
      <button class="head" data-act="legend" aria-expanded="${!legendFolded}" aria-controls="legend-body"><span>HOW TO READ IT</span><svg class="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="m3 4.5 3 3 3-3"/></svg></button>
      <div id="legend-body"${legendFolded ? " hidden" : ""}>
      <ul class="keys"><li><i class="k k-core"></i>Your studio</li><li><i class="k k-brand">A</i>Brand</li><li><i class="k k-proj"></i>Project</li><li><i class="k k-vid"></i>Video</li></ul>
      <ul class="phases">${RINGS.map(([name, c, kind]) => `<li><i class="${kind}" style="--t:${c}"></i>${name}</li>`).join("")}</ul>
      <p>Green ring: done (ready, scheduled or posted). Glowing ring: an agent is on it now. Hover to follow a branch; the − on a brand or project folds it away.</p></div></div>
    <div class="hud br glass"><div class="head"><span>LIVE NOW</span><span id="show-agents"></span></div><ul class="ticker live-list" id="show-live"></ul></div>
    <div class="fx" id="fx"></div>
  </section>`;
}
function updateShow() {
  const map = studioMap();
  graph = map;
  const live = state.reels.filter(making).sort((a, b) => stamp(b.updatedAt) - stamp(a.updatedAt));
  setHTML("show-sub", `${live.length} IN THE WORKS · ${count(map.brands.length, "BRAND", "BRANDS")} · ${count(map.projects, "PROJECT", "PROJECTS")} · ${count(map.reels.length, "VIDEO", "VIDEOS")}`);
  setHTML("g-core-s", live.length ? `${live.length} LIVE ${live.length === 1 ? "EDIT" : "EDITS"}` : "ALL QUIET");
  keyed(document.getElementById("g-edges"), map.edges);
  keyed(document.getElementById("g-nodes"), map.nodes);
  setHTML("g-packets", calm() ? "" : map.packets);
  const status = state.connection === "signed-in" ? "Connected" : state.demo ? "Demo" : "Not connected";
  setHTML("show-fav", `<span class="chip glass"><img src="/logo.png" alt=""><span><b>FavStash</b><small><i class="${state.connection === "signed-in" || state.demo ? "on" : ""}"></i>${status} · ${state.reels.filter(isScheduled).length} scheduled</small></span></span>`);
  const agents = [...new Set(live.map(agentName))];
  setHTML("show-agents", agents.length ? agents.join(" · ").toUpperCase() : "");
  setHTML("show-live", live.slice(0, 3).map(reel => {
    const f = `v:${enc(reel.key)}`;
    const path = [brandOf(reel.brand)?.name ?? "Unsorted", projectOf(reel.project)?.title].filter(Boolean).map(escape).join(" › ");
    return `<li><a href="#/reel/${reel.key}" data-f="${f}" data-l="${f}"><i style="background:${reel.brand ? colorOf(reel.brand) : "#8e8e97"}"></i><span><b>${escape(reel.title)}</b><small>${path}</small></span><em style="color:${PHASES[phase(reel)][1]}">${escape(stageText(reel))}</em></a></li>`;
  }).join("") || '<li class="quiet">Nothing in the works. Ask Claude Code or Codex for the next video.</li>');
  applyFocus();
}
// Highlights the hovered (or clicked) node's whole branch: what it belongs to and everything under it.
function applyFocus() {
  const show = document.querySelector(".show");
  if (!show) return;
  const target = focus ?? pinned;
  const source = target ? show.querySelector(`.g-node[data-f="${CSS.escape(target)}"]`) : null;
  const line = source ? source.dataset.l.split(" ") : [];
  show.classList.toggle("focusing", Boolean(source));
  for (const el of show.querySelectorAll(".g-node, .g-edge")) {
    el.classList.toggle("on", Boolean(source) && (el.dataset.l.split(" ").includes(target) || line.includes(el.dataset.f)));
  }
  const tip = document.getElementById("g-tip");
  const text = source && graph?.info.get(target);
  if (!text) {
    tip.hidden = true;
    return;
  }
  setHTML("g-tip", text());
  tip.hidden = false;
  const box = show.getBoundingClientRect();
  const r = (source.querySelector(".anchor") ?? source).getBoundingClientRect();
  const right = r.left + r.width / 2 - box.left < box.width / 2;
  const left = right ? r.right - box.left + 16 : r.left - box.left - tip.offsetWidth - 16;
  const top = r.top - box.top + r.height / 2 - tip.offsetHeight / 2;
  tip.style.left = `${Math.max(12, Math.min(box.width - tip.offsetWidth - 12, left))}px`;
  tip.style.top = `${Math.max(12, Math.min(box.height - tip.offsetHeight - 12, top))}px`;
}
function hovered(event) {
  if (base !== "show") return;
  const next = event.target.closest?.(".show [data-f]")?.dataset.f ?? null;
  if (next === focus) return;
  focus = next;
  applyFocus();
}
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function fx(kind, reel, title) {
  const layer = document.getElementById("fx");
  if (!layer || calm()) return;
  const color = reel?.brand ? colorOf(reel.brand) : "#6b9bff";
  const at = graph?.pos.get(`v:${enc(reel?.key)}`) ?? graph?.pos.get(`b:${enc(reel?.brand)}`);
  if (at) {
    const ring = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    ring.setAttribute("class", "fx-ring");
    ring.setAttribute("cx", at[0].toFixed(1));
    ring.setAttribute("cy", at[1].toFixed(1));
    ring.setAttribute("r", "26");
    ring.style.stroke = color;
    document.getElementById("g-fx")?.append(ring);
    setTimeout(() => ring.remove(), 2000);
  }
  const path = [brandOf(reel?.brand)?.name, projectOf(reel?.project)?.title].filter(Boolean).map(escape).join(" › ");
  const wrap = document.createElement("div");
  wrap.className = kind;
  wrap.innerHTML = `<div class="bulletin"><i style="background:${color}"></i><b>${escape(title)}</b><span>${escape(reel?.title ?? "")}</span>${path ? `<em>${path}</em>` : ""}</div>`;
  layer.append(wrap);
  setTimeout(() => wrap.remove(), 3500);
}
/* ---------- Drawer ---------- */
function prompts(reel) {
  const file = reel.directory ? `${reel.directory}/studio.json` : reel.title;
  return {
    schedule: state.demo ? "Show me how the publish-and-analyze skill would schedule this demo reel. Dry run only: no upload, draft or schedule."
      : `Use the publish-and-analyze skill to schedule "${reel.title}" on FavStash (${file}). Show me the export, caption, account, platform and time before scheduling, and check its analytics through FavStash after it posts.`,
    approve: `I approve the latest cut of "${reel.title}" (${file}). Mark it ready, then ask me when to schedule it on FavStash.`,
    changes: `Changes for "${reel.title}" (${file}):\n- `,
    analytics: `Use FavStash to check how "${reel.title}" performed: views, watch time and comments. Then suggest what to make next.`,
    adopt: `Bring this folder into FavStash Studio without moving, renaming or deleting anything: ${reel.directory}. Write a studio.json (kind: reel${reel.brand ? `, brand: ${reel.brand}` : ""}) that points at its poster and final export, and list what can be cleared after it posts.`,
  };
}
function playerHTML(reel, file) {
  const poster = still(reel);
  if (file) return `<video controls playsinline preload="metadata" ${poster ? `poster="${poster}"` : ""} src="${media(reel, file)}"></video>`;
  return poster ? `<img src="${poster}" alt="">` : `<div class="frame" style="width:200px"><span class="ph">${icon(ICONS.reel)}</span></div>`;
}
const closeButton = `<button class="close" data-act="close" aria-label="Close">${icon(ICONS.close)}</button>`;
function reelDrawer(reel) {
  const ready = reel.stage === "ready" && !isScheduled(reel) && !isPosted(reel);
  const acts = reel.readOnly
    ? `<button class="btn primary" data-act="adopt" data-key="${reel.key}">Bring into Studio</button><button class="btn" data-act="path" data-key="${reel.key}">${icon(ICONS.copy)}Copy folder path</button>`
    : ready ? `<button class="btn fav" data-act="schedule" data-key="${reel.key}">Schedule with FavStash</button><button class="btn" data-act="changes" data-key="${reel.key}">Ask for changes</button>`
      : reel.stage === "review" ? `<button class="btn primary" data-act="approve" data-key="${reel.key}">Looks good</button><button class="btn" data-act="changes" data-key="${reel.key}">Ask for changes</button>`
        : isScheduled(reel) || isPosted(reel) ? `<button class="btn fav" data-act="analytics" data-key="${reel.key}">How did it do?</button>`
          : `<button class="btn" data-act="changes" data-key="${reel.key}">Add a note for the agent</button>`;
  const versions = reel.versions ?? [];
  const manifest = Object.fromEntries(Object.entries(reel).filter(([key]) => !["activity", "key", "directory", "files", "usage"].includes(key)));
  return `<div class="drawer-head"><div><h2 id="drawer-title">${escape(reel.title)}</h2><p>${where(reel)} · ${escape(agentName(reel))} · ${ago(reel.updatedAt)}</p></div>${closeButton}</div>
    <div class="player" id="player">${playerHTML(reel, reel.final)}</div>
    ${reel.readOnly ? `<p class="view-banner">An existing folder from <b>${escape(reel.source)}</b>. Studio only reads it: nothing here is moved or changed.</p>` : ""}
    <div class="panel"><h3>${escape(DOING[reel.stage])}</h3>${TRACK.includes(reel.stage) ? track(reel) : ""}
      ${reel.note ? `<p class="status" style="margin-top:10px"><span class="txt">${escape(reel.note)}</span>${isLive(reel) ? '<i class="caret"></i>' : ""}</p>` : ""}
      <div class="acts" style="margin-top:12px">${acts}</div></div>
    ${versions.length ? `<div class="panel versions"><h3>Versions</h3>${[...versions].reverse().map((version, k) => `<button data-act="play" data-key="${reel.key}" data-file="${escape(version.file)}"><b>v${String(versions.length - k).padStart(2, "0")}</b><span>${escape(version.note ?? version.file)}</span>${icon(ICONS.play)}</button>`).join("")}</div>` : ""}
    ${reel.activity?.length ? `<div class="panel"><h3>What the agent did</h3><ul class="feed">${[...reel.activity].reverse().slice(0, 12).map(item => `<li><time>${new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date(stamp(item.t)))}</time><span>${escape(item.note ?? item.event)}</span></li>`).join("")}</ul></div>` : ""}
    ${reel.readOnly ? "" : `<div class="panel"><h3>Files Studio knows about</h3>${reel.files?.length ? `<ul class="files">${reel.files.map(file => `<li><span>${escape(file)}</span><em>${(reel.storage?.keep ?? []).includes(file) ? "KEEP" : (reel.storage?.clearable ?? []).includes(file) ? "CLEARABLE" : ""}</em></li>`).join("")}</ul>` : '<p class="note">None declared yet. Everything else in the folder belongs to the agent.</p>'}
      <details style="margin-top:10px"><summary>studio.json</summary><pre class="json">${escape(JSON.stringify(manifest, null, 2))}</pre></details></div>`}`;
}
function storageDrawer() {
  if (storage === null) {
    storage = "loading";
    fetch("/api/storage").then(r => r.json()).then(rows => { storage = rows; renderDrawer(true); }).catch(() => { storage = "error"; renderDrawer(true); });
  }
  const rows = Array.isArray(storage) ? storage : [];
  const disk = state.system?.disk;
  const declared = rows.reduce((sum, row) => sum + row.bytes, 0);
  const clear = rows.reduce((sum, row) => sum + row.eligible, 0);
  const byBrand = new Map();
  for (const row of rows) byBrand.set(row.brand ?? "unsorted", (byBrand.get(row.brand ?? "unsorted") ?? 0) + row.bytes);
  const max = Math.max(1, ...byBrand.values());
  const cleanup = "Free space in my FavStash Studio workspace: list the clearable paths of posted reels with their sizes, then move them to the Trash after I confirm.";
  return `<div class="drawer-head"><div><h2 id="drawer-title">Storage</h2><p>What your agents have declared, and what could be cleared once posts are live.</p></div>${closeButton}</div>
    <div class="panel"><h3>This computer</h3><div class="big">${bytes(disk?.available)} free</div><p class="note">${disk ? `of ${bytes(disk.total)}` : ""}${state.diskFloor ? ` · renders want at least ${state.diskFloor} GB free` : ""}</p></div>
    <div class="panel"><h3>Safe to clear after posting</h3><div class="big" style="color:var(--fav-hi)">${storage === "loading" ? "…" : bytes(clear)}</div>
      <p class="note">Only paths a reel marks as clearable, and only once FavStash shows the post is live. Studio never deletes anything itself; your agent does it after you confirm.</p>
      <div class="acts" style="margin-top:10px"><button class="btn" data-act="copy" data-text="${escape(cleanup)}">${icon(ICONS.copy)}Copy cleanup prompt</button></div></div>
    <div class="panel bars"><h3>Declared by brand · ${bytes(declared)}</h3>${[...byBrand].map(([id, total]) => `<div class="b" style="--c:${colorOf(id)}"><span>${escape(brandOf(id)?.name ?? "Unsorted")}</span><b class="mono">${bytes(total)}</b><span class="track2"><i style="--w:${(total / max * 100).toFixed(1)}%"></i></span></div>`).join("") || '<p class="note">Nothing declared yet.</p>'}</div>
    ${state.library?.length ? '<p class="note">Read-only library folders are never counted or cleared.</p>' : ""}`;
}
function favDrawer() {
  const connected = state.connection === "signed-in";
  const connect = "Connect FavStash for FavStash Studio: follow skills/4-publish-and-learn/publish-and-analyze/references/favstash-connection.md, sign me in, and confirm with one read-only call.";
  const ready = state.reels.filter(reel => reel.stage === "ready" && !isScheduled(reel) && !isPosted(reel)).length;
  return `<div class="drawer-head"><div><h2 id="drawer-title">FavStash</h2><p>${connected ? "Connected on this computer." : state.demo ? "Demo mode: nothing is scheduled for real." : "Not connected yet."}</p></div>${closeButton}</div>
    <div class="panel"><h3>What it adds</h3><p class="note" style="margin:0">Your agent makes the video here. FavStash puts it on your calendar, posts it to Instagram, TikTok, YouTube and LinkedIn, and brings the analytics back so your agent knows what to make next. Nothing is posted without your yes.</p></div>
    <div class="panel"><h3>Right now</h3><p class="note" style="margin:0">${state.reels.filter(isScheduled).length} scheduled · ${state.reels.filter(isPosted).length} posted · ${ready} ready to schedule</p></div>
    ${connected ? "" : `<div class="panel"><h3>Connect</h3><p class="note" style="margin:0 0 10px">Paste this into Claude Code or Codex. You finish the sign-in in your browser.</p><div class="acts"><button class="btn fav" data-act="copy" data-text="${escape(connect)}">${icon(ICONS.copy)}Copy connect prompt</button></div></div>`}`;
}
function helpDrawer() {
  return `<div class="drawer-head"><div><h2 id="drawer-title">How it works</h2><p>Everything runs on this computer.</p></div>${closeButton}</div>
    <div class="panel"><h3>1 · Your agent edits</h3><p class="note" style="margin:0">Claude Code or Codex uses the editing skills on the plan you already pay for. Each reel gets one small studio.json; the agent can make any other files it likes.</p></div>
    <div class="panel"><h3>2 · Studio shows it</h3><p class="note" style="margin:0">This page reads those files live: what's being made, what needs you and what's done. Your agent can open it in its own browser to show you a cut.</p></div>
    <div class="panel"><h3>3 · FavStash posts it</h3><p class="note" style="margin:0">When you approve a reel, your agent asks for a slot on your FavStash calendar and later checks how it did.</p></div>
    <div class="panel"><h3>Commands</h3><pre class="json">npm run studio -- open
npm run studio -- library ~/Videos/edits --brand mybrand
npm run studio -- brand mybrand --name "My brand" --match "keyword"
npm run studio -- demo</pre></div>`;
}
function renderDrawer(force = false) {
  const { page, id } = route();
  const open = ["reel", "storage", "favstash", "help"].includes(page);
  drawer.hidden = !open;
  scrim.hidden = !open;
  if (!open) {
    drawerKey = null;
    return;
  }
  const key = `${page}:${id ?? ""}`;
  const reel = page === "reel" ? state.reels.find(item => item.key === id) : null;
  const html = page === "reel" ? (reel ? reelDrawer(reel) : `<div class="drawer-head"><div><h2 id="drawer-title">Loading…</h2></div>${closeButton}</div>`)
    : page === "storage" ? storageDrawer() : page === "favstash" ? favDrawer() : helpDrawer();
  if (key !== drawerKey || force || (reel && !drawer.querySelector("#player"))) {
    drawerKey = key;
    drawer.innerHTML = html;
    drawer.scrollTop = 0;
    drawer.querySelector(".close")?.focus({ preventScroll: true });
    return;
  }
  // Same drawer: refresh the panels but never restart a playing video.
  const t = document.createElement("template");
  t.innerHTML = html;
  [...t.content.children].forEach((node, i) => {
    const current = drawer.children[i];
    if (!current || node.id === "player" || current.id === "player") return;
    if (current.outerHTML !== node.outerHTML) current.replaceWith(node.cloneNode(true));
  });
}

/* ---------- Routing ---------- */
function route() {
  const [page, id] = location.hash.replace(/^#\/?/, "").split("/");
  return { page: page || "now", id: id ? decodeURIComponent(id) : null };
}
function render() {
  if (!state) return;
  const { page } = route();
  if (["now", "library", "show"].includes(page)) base = page;
  if (mounted !== base) {
    content.innerHTML = base === "library" ? libraryView() : base === "show" ? showView() : nowView();
    mounted = base;
  }
  if (base === "now") updateNow();
  if (base === "library") updateLibrary();
  if (base === "show") updateShow();
  chrome();
  renderDrawer();
}

/* ---------- Live events ---------- */
function toast(reel, title, line) {
  const el = document.createElement(reel ? "a" : "div");
  el.className = `toast${reel ? "" : " plain"}`;
  if (reel) el.href = `#/reel/${reel.key}`;
  el.innerHTML = `${reel ? frame(reel, { tag: false }) : ""}<span><b>${escape(title)}</b><small>${escape(line)}</small></span>`;
  toasts.prepend(el);
  while (toasts.children.length > 3) toasts.lastElementChild.remove();
  setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 400); }, 4800);
}
function accept(next) {
  const before = state;
  state = next;
  render();
  if (!before) return;
  const old = new Map(before.reels.map(reel => [reel.key, reel]));
  const fresh = next.reels.filter(reel => !old.has(reel.key));
  if (fresh.length > 3) {
    toast(null, `${fresh.length} reels added to your library`, "Read from your folders. Nothing in them was changed.");
    return;
  }
  for (const reel of fresh) {
    toast(reel, `${agentName(reel)} started a reel`, reel.title);
    if (base === "show") fx("new", reel, "NEW REEL");
  }
  for (const reel of next.reels) {
    const was = old.get(reel.key);
    if (!was || was.stage === reel.stage) continue;
    toast(reel, reel.stage === "ready" ? "Ready to post" : reel.stage === "review" ? "A cut is ready for you" : DOING[reel.stage], reel.title);
    if (base === "show") fx("stage", reel, (SHORT[reel.stage] ?? reel.stage).toUpperCase());
  }
}

/* ---------- Actions ---------- */
async function copy(text, message = "Paste it into Claude Code or Codex.") {
  try {
    await navigator.clipboard.writeText(text);
    toast(null, "Copied", message);
  } catch {
    ask("Copy this into your agent", "", text);
  }
}
function ask(title, intro, text, button = "Copy") {
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-heading">${escape(title)}</h2><button class="close" data-act="dclose" aria-label="Close">${icon(ICONS.close)}</button></div>
    ${intro ? `<p>${escape(intro)}</p>` : ""}<textarea id="prompt" aria-label="Prompt">${escape(text)}</textarea><div class="acts" style="margin-top:12px"><button class="btn primary" data-act="dcopy">${icon(ICONS.copy)}${escape(button)}</button></div>`;
  if (!dialog.open) dialog.showModal();
  const area = dialog.querySelector("textarea");
  area.focus();
  area.setSelectionRange(area.value.length, area.value.length);
}
document.addEventListener("click", event => {
  if (base === "show" && pinned && event.target.closest(".show") && !event.target.closest("[data-f]")) {
    pinned = null;
    applyFocus();
  }
  const el = event.target.closest("[data-act]");
  if (!el) return;
  const act = el.dataset.act;
  const reel = state?.reels.find(item => item.key === el.dataset.key);
  const text = reel ? prompts(reel) : {};
  if (act === "close") location.hash = `#/${base}`;
  if (act === "copy") copy(el.dataset.text);
  if (act === "schedule" && reel) ask("Schedule with FavStash", "Send this in your Claude Code or Codex chat. Your agent shows you everything before it schedules.", text.schedule, "Copy scheduling prompt");
  if (act === "approve" && reel) copy(text.approve, "Paste it into your agent chat to mark the cut ready.");
  if (act === "changes" && reel) ask("Ask for changes", "Write what to change, then paste it into your agent chat.", text.changes, "Copy notes");
  if (act === "analytics" && reel) copy(text.analytics);
  if (act === "adopt" && reel) ask("Bring this folder into Studio", "Your agent writes a studio.json next to the files. Nothing is moved or renamed.", text.adopt, "Copy prompt");
  if (act === "path" && reel) copy(reel.directory, "Folder path copied.");
  if (act === "play" && reel) {
    const player = document.getElementById("player");
    player.innerHTML = playerHTML(reel, el.dataset.file);
    player.querySelector("video")?.play().catch(() => {});
    drawer.querySelectorAll('[data-act="play"]').forEach(button => button.setAttribute("aria-pressed", String(button === el)));
  }
  if (act === "status") { statusFilter = el.dataset.id; updateLibrary(); }
  if (act === "brand") { brandFilter = el.dataset.id; updateLibrary(); }
  if (act === "brand-go") { brandFilter = el.dataset.id; statusFilter = "all"; }
  if (act === "pin") { pinned = pinned === el.dataset.f ? null : el.dataset.f; applyFocus(); }
  if (act === "fold") setFold(el.dataset.fold, !folded.has(el.dataset.fold));
  if (act === "legend") {
    legendFolded = !legendFolded;
    saved.set("legend-folded", legendFolded);
    el.setAttribute("aria-expanded", String(!legendFolded));
    el.closest(".legend").classList.toggle("folded", legendFolded);
    document.getElementById("legend-body").hidden = legendFolded;
  }
  if (act === "dcopy") { copy(dialog.querySelector("textarea").value); dialog.close(); }
  if (act === "dclose") dialog.close();
});
document.addEventListener("input", event => {
  if (event.target.id === "q") { query = event.target.value; updateLibrary(); }
});
scrim.addEventListener("click", () => { location.hash = `#/${base}`; });
document.addEventListener("keydown", event => {
  if (base === "show" && event.key === "Enter" && event.target.dataset?.act === "pin") event.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  // − and + fold and unfold the focused brand or project from the keyboard.
  if (base === "show" && event.target.dataset?.act === "pin" && ["-", "+", "="].includes(event.key)) setFold(event.target.dataset.f, event.key === "-");
  if (event.key !== "Escape" || dialog.open) return;
  if (!drawer.hidden) location.hash = `#/${base}`;
  else if (base === "show" && pinned) { pinned = null; applyFocus(); }
  else if (base === "show") location.hash = "#/now";
});
document.addEventListener("pointerover", hovered);
document.addEventListener("focusin", hovered);
window.addEventListener("hashchange", () => {
  if (dialog.open) dialog.close();
  render();
});

const stream = new EventSource("/events");
stream.addEventListener("studio", event => accept(JSON.parse(event.data)));
stream.onerror = () => {
  if (!state) content.innerHTML = '<p class="loading">Waiting for the studio server on this computer…</p>';
};
