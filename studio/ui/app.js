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
const PALETTE = ["#6b9bff", "#f0a3e3", "#34d399", "#fbbf24", "#a3c1ff", "#fb923c"];
const LIVE_WINDOW = 2 * 60 * 60 * 1000;
const SETUP = "Set up FavStash Studio from this checkout following docs/studio/FIRST_EDIT.md. Open it in your in-app browser and help me make my first reel.";
const STARTER = "Make a reel from my latest recording with the FavStash editing skills and track it in FavStash Studio.";

const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const clamp = value => Math.max(0, Math.min(1, Number(value) || 0));
const pct = value => `${Math.round(clamp(value) * 100)}%`;
const number = value => new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(value ?? 0);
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
  const live = reels.filter(isLive).sort((a, b) => stamp(b.updatedAt) - stamp(a.updatedAt)).slice(0, 6);
  const needs = reels.filter(needsYou).sort((a, b) => stamp(b.updatedAt) - stamp(a.updatedAt));
  const fav = [...reels.filter(isScheduled).sort((a, b) => stamp(a.favstash?.scheduledFor) - stamp(b.favstash?.scheduledFor)),
    ...reels.filter(reel => isPosted(reel) && Date.now() - stamp(reel.updatedAt) < 7 * 86400000)].slice(0, 6);
  const fresh = reels.filter(isFresh).sort((a, b) => stamp(b.updatedAt) - stamp(a.updatedAt));
  const recent = reels.filter(reel => !isLive(reel) && !isFresh(reel)).sort((a, b) => stamp(b.updatedAt) - stamp(a.updatedAt)).slice(0, 12);
  const many = new Set(live.map(agentName)).size > 1;
  setHTML("now-title", live.length
    ? `<span class="livedot"></span>${many ? "Your agents are" : "Your agent is"} making <em>${live.length} ${live.length === 1 ? "reel" : "reels"}</em>`
    : `<span class="livedot off"></span>${reels.length ? "Nothing in the works right now" : "Welcome to your studio"}`);
  setHTML("now-sub", live.length ? "Live from your folders. Open a card to watch the cut."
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
const W = 840;
const H = 640;
const CX = 420;
const CY = 320;
const toPct = (x, y) => ({ left: (x / W * 100).toFixed(2), top: (y / H * 100).toFixed(2) });
function planets() {
  const brands = state.brands.filter(brand => state.reels.some(reel => reel.brand === brand.id)).slice(0, 6);
  return brands.map((brand, i) => {
    const angle = (-90 + i * 360 / Math.max(brands.length, 1)) * Math.PI / 180;
    const reels = state.reels.filter(reel => reel.brand === brand.id);
    const open = reels.filter(reel => !isPosted(reel) && reel.stage !== "archived");
    const done = open.length ? open.reduce((sum, reel) => sum + (isScheduled(reel) || index(reel.stage) >= index("ready") ? 1 : (index(reel.stage) + clamp(reel.progress)) / index("ready")), 0) / open.length : 1;
    return { brand, x: CX + 228 * Math.cos(angle), y: CY + 228 * Math.sin(angle), reels, live: reels.filter(isLive).length, done, c: colorOf(brand.id) };
  });
}
function satellites() {
  const rank = reel => isLive(reel) ? 0 : needsYou(reel) ? 1 : isScheduled(reel) ? 2 : 3;
  const picks = state.reels.filter(reel => !isPosted(reel) && reel.stage !== "archived")
    .sort((a, b) => rank(a) - rank(b) || stamp(b.updatedAt) - stamp(a.updatedAt)).slice(0, 8);
  return picks.map((reel, j) => {
    const angle = (-90 + 360 / Math.max(picks.length, 1) * (j + .5)) * Math.PI / 180;
    return { reel, x: CX + 150 * Math.cos(angle), y: CY + 150 * Math.sin(angle) };
  });
}
function showView() {
  return `<section class="show" aria-label="Show mode">
    <div class="hud tl"><b><img src="/logo.png" alt="">FavStash Studio</b><span class="live-line"><i class="pulse"></i><span id="show-sub"></span></span></div>
    <div class="hud tr"><span id="show-fav"></span><a class="exit" href="#/now">Exit <kbd>Esc</kbd></a></div>
    <div class="show-stage"><svg class="sky" viewBox="0 0 840 640" role="img" aria-label="Your agents at the centre, reels in orbit and brands around them">
      <defs>
        <radialGradient id="core-halo"><stop offset="0" stop-color="#6b9bff" stop-opacity=".3"/><stop offset=".55" stop-color="#6b9bff" stop-opacity=".06"/><stop offset="1" stop-color="#6b9bff" stop-opacity="0"/></radialGradient>
        <radialGradient id="core-fill" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="#1c2335"/><stop offset="1" stop-color="#0b0d13"/></radialGradient>
        <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0"><stop offset=".45" stop-color="#a3c1ff" stop-opacity="0"/><stop offset="1" stop-color="#a3c1ff" stop-opacity=".7"/></linearGradient>
        <clipPath id="core-logo"><rect x="407" y="284" width="26" height="26" rx="7"/></clipPath>
      </defs>
      <circle class="orbit" cx="420" cy="320" r="228"/>
      <circle class="orbit" cx="420" cy="320" r="150"/>
      <g class="spin" style="--dur:40s"><circle cx="420" cy="320" r="150" fill="none" stroke="url(#sweep)" stroke-width="1.4"/></g>
      <g id="show-links"></g>
      <circle class="breathe" cx="420" cy="320" r="118" fill="url(#core-halo)"/>
      <circle cx="420" cy="320" r="64" fill="none" stroke="#fff" stroke-opacity=".05"/>
      <circle cx="420" cy="320" r="54" fill="url(#core-fill)" stroke="#a3c1ff" stroke-opacity=".35"/>
      <image href="/logo.png" x="407" y="284" width="26" height="26" clip-path="url(#core-logo)"/>
      <g id="show-core"></g>
      <g id="show-planets"></g></svg>
      <div id="show-nodes"></div><div class="fx" id="fx"></div></div>
    <div class="hud bl glass" id="show-gauges"></div>
    <div class="hud br glass"><div class="head"><span>AGENT FEED</span><span id="show-usage"></span></div><ul class="ticker" id="show-ticker"></ul></div>
  </section>`;
}
function stat(name, value, fraction, c) {
  return `<div class="stat"><span>${name}</span><b>${value}</b><i><em style="width:${(clamp(fraction) * 100).toFixed(1)}%;background:${c}"></em></i></div>`;
}
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function updateShow() {
  const ps = planets();
  const sats = satellites();
  const working = new Set(state.reels.filter(reel => isLive(reel) && isWorking(reel)).map(agentName));
  setHTML("show-sub", `${state.reels.filter(isLive).length} LIVE · ${count(ps.length, "BRAND", "BRANDS")} · ${count(state.reels.length, "REEL", "REELS")}`);
  setHTML("show-core", working.size
    ? `<text x="420" y="332" text-anchor="middle" class="core-n">${working.size} ${working.size === 1 ? "AGENT" : "AGENTS"}</text><text x="420" y="345" text-anchor="middle" class="core-l">WORKING</text>`
    : `<text x="420" y="338" text-anchor="middle" class="core-l">STANDING BY</text>`);
  const status = state.connection === "signed-in" ? "Connected" : state.demo ? "Demo" : "Not connected";
  setHTML("show-fav", `<span class="chip glass"><img src="/logo.png" alt=""><span><b>FavStash</b><small><i class="${state.connection === "signed-in" || state.demo ? "on" : ""}"></i>${status} · ${state.reels.filter(isScheduled).length} scheduled</small></span></span>`);
  setHTML("show-links", ps.map(({ x, y, c, live }, i) => {
    const bend = i % 2 ? .12 : -.12;
    const d = `M420 320 Q${((420 + x) / 2 - (y - 320) * bend).toFixed(1)} ${((320 + y) / 2 + (x - 420) * bend).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    const dur = `${(3.4 + i * .5).toFixed(1)}s`;
    const packet = live && !calm() ? `<circle r="2.4" fill="${c}" opacity="0"><animateMotion dur="${dur}" repeatCount="indefinite" path="${d}"></animateMotion><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.8;1" dur="${dur}" repeatCount="indefinite"></animate></circle>` : "";
    return `<path d="${d}" fill="none" stroke="${c}" stroke-opacity="${live ? .3 : .1}"></path>${packet}`;
  }).join(""));
  setHTML("show-planets", ps.map(({ brand, x, y, c, live, reels, done }) => {
    const top = y < CY - 180;
    const lx = top ? x + 50 : x;
    const ly = top ? y - 4 : y + 58;
    const anchor = top ? "start" : "middle";
    return `<circle cx="${x}" cy="${y}" r="30" fill="#0e0f14" stroke="#fff" stroke-opacity=".07"></circle>
      <circle cx="${x}" cy="${y}" r="36" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="2"></circle>
      <circle cx="${x}" cy="${y}" r="36" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-dasharray="${(done * 226.2).toFixed(1)} 226.2" transform="rotate(-90 ${x} ${y})"${live ? ` style="filter:drop-shadow(0 0 4px ${c}80)"` : ` stroke-opacity=".3"`}></circle>
      <text x="${x}" y="${y + 4.5}" text-anchor="middle" class="${live ? "pct" : "idle"}">${live ? `${Math.round(done * 100)}%` : "IDLE"}</text>
      <text x="${lx}" y="${ly}" text-anchor="${anchor}" class="bn">${escape(brand.name)}</text>
      <text x="${lx}" y="${ly + 15}" text-anchor="${anchor}" class="bm">${live} LIVE · ${count(reels.length, "REEL", "REELS")}</text>`;
  }).join(""));
  setHTML("show-nodes", ps.map(({ brand, x, y }) => {
    const p = toPct(x, y);
    return `<a class="planet-link" href="#/library" data-act="brand-go" data-id="${escape(brand.id)}" style="--x:${p.left}%;--y:${p.top}%" aria-label="${escape(brand.name)} in the library"></a>`;
  }).join("") + sats.map(({ reel, x, y }) => {
    const p = toPct(x, y);
    return `<a class="sat" href="#/reel/${reel.key}" style="--x:${p.left}%;--y:${p.top}%;--c:${tint(reel)}" aria-label="${escape(reel.title)}">${frame(reel, { tag: false, scan: isLive(reel) && isWorking(reel) })}<span class="chip2">${escape(label(reel))}</span></a>`;
  }).join(""));
  const s = state.system;
  const lowDisk = state.diskFloor && s?.disk && s.disk.available < state.diskFloor * 1e9;
  setHTML("show-gauges", s?.memory && s?.disk ? `<div class="head"><span>THIS COMPUTER</span></div>${[
    stat("CPU", `${s.cpu ?? 0}%`, (s.cpu ?? 0) / 100, "#6b9bff"),
    stat("MEMORY", pct(1 - s.memory.available / s.memory.total), 1 - s.memory.available / s.memory.total, "#f0a3e3"),
    stat("DISK FREE", bytes(s.disk.available), s.disk.available / s.disk.total, lowDisk ? "#fbbf24" : "#34d399")].join("")}` : "");
  const usage = state.usage ? Object.values(state.usage).reduce((sum, row) => ({ output: sum.output + (row?.output ?? 0), cached: sum.cached + (row?.cached ?? 0) }), { output: 0, cached: 0 }) : null;
  setHTML("show-usage", usage ? `24H · ${number(usage.output)} OUT · ${number(usage.cached)} CACHED` : "");
  const seen = new Set();
  const feed = state.reels.flatMap(reel => (reel.activity ?? []).map(item => ({ ...item, reel }))).sort((a, b) => stamp(b.t) - stamp(a.t))
    .filter(({ reel, note, event }) => !seen.has(`${reel.key}|${note ?? event}`) && seen.add(`${reel.key}|${note ?? event}`)).slice(0, 4);
  setHTML("show-ticker", feed.map(({ reel, note, event }) => `<li><i style="background:${tint(reel)}"></i><b>${escape(agentName(reel))}</b><span>${escape(reel.title)} · ${escape(note ?? event)}</span></li>`).join(""));
}
function fx(kind, reel, title) {
  const layer = document.getElementById("fx");
  if (!layer || calm()) return;
  const p = planets().find(item => item.brand.id === reel?.brand);
  const sat = satellites().find(item => item.reel.key === reel?.key);
  const at = kind === "stage" && sat ? toPct(sat.x, sat.y) : p ? toPct(p.x, p.y) : { left: 50, top: 50 };
  const color = p?.c ?? "#6b9bff";
  const wrap = document.createElement("div");
  wrap.className = kind;
  wrap.style.cssText = `--cx:50%;--cy:50%;--tx:${at.left}%;--ty:${at.top}%;--tc:${color}`;
  wrap.innerHTML = `${kind === "stage" ? "" : '<span class="spark"></span>'}<span class="ring"></span>
    <div class="bulletin"><i style="background:${color}"></i><b>${escape(title)}</b><span>${escape(reel?.title ?? "")}</span>${p ? `<em>${escape(p.brand.name)}</em>` : ""}</div>`;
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
  if (act === "dcopy") { copy(dialog.querySelector("textarea").value); dialog.close(); }
  if (act === "dclose") dialog.close();
});
document.addEventListener("input", event => {
  if (event.target.id === "q") { query = event.target.value; updateLibrary(); }
});
scrim.addEventListener("click", () => { location.hash = `#/${base}`; });
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || dialog.open) return;
  if (!drawer.hidden) location.hash = `#/${base}`;
  else if (base === "show") location.hash = "#/now";
});
window.addEventListener("hashchange", () => {
  if (dialog.open) dialog.close();
  render();
});

const stream = new EventSource("/events");
stream.addEventListener("studio", event => accept(JSON.parse(event.data)));
stream.onerror = () => {
  if (!state) content.innerHTML = '<p class="loading">Waiting for the studio server on this computer…</p>';
};
