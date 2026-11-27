const content = document.querySelector("main");
const dialog = document.querySelector("dialog");
const toast = document.querySelector(".toast");
const stages = ["brief", "script", "storyboard", "edit", "render", "review", "ready", "scheduled", "posted", "archived"];
const human = { brief: "Brief", script: "Scripting", storyboard: "Storyboarding", edit: "Editing", render: "Rendering",
  review: "In review", ready: "Ready", scheduled: "Scheduled", posted: "Posted", archived: "Archived" };
const palette = ["#b69bff", "#63e6e2", "#ffb67a", "#fd83ba", "#87abff", "#99e8a5"];
const points = [[24, 32], [75, 27], [76, 72], [27, 75], [50, 15], [48, 83]];
const reelPositions = [
  [16, 48], [84, 48], [64, 80], [36, 64], [39, 22], [62, 22],
];
const outline = {
  orbit: '<circle cx="12" cy="12" r="7"/><ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(-38 12 12)"/>',
  reel: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M5 8h14M9 6v2m6-2v2m-5 4 4 2-4 2z"/>',
  project: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="m4 10 4-6h5l3 2"/>',
  arrow: '<path d="M5 12h13m-5-5 5 5-5 5"/>',
  pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M10 10h4v4h-4zM9 3v3m6-3v3M9 18v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3"/>',
  memory: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 11v2m5-2v2m5-2v2M7 17v3m5-3v3m5-3v3"/>',
  disk: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 15h16m-12 2h.01"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
  terminal: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m6 9 3 3-3 3m5 0h5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  play: '<path d="m8 5 11 7-11 7z"/>',
  cross: '<path d="m6 6 12 12M18 6 6 18"/>',
  bookmark: '<path d="M6 4.5h12v15l-6-4-6 4z"/>',
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${outline[name]}</svg>`;
const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const pct = value => `${Math.round((value ?? 0) * 100)}%`;
const number = value => new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(value);
const bytes = value => value === undefined ? "—" : value >= 1e9 ? `${(value / 1e9).toFixed(1)} GB` : value >= 1e6 ? `${(value / 1e6).toFixed(1)} MB` : `${number(value)} B`;
const brandOf = id => state?.brands.find(brand => brand.id === id);
const projectOf = id => state?.projects.find(project => project.id === id);
const color = (brand, index = 0) => /^#[\da-f]{6}$/i.test(brand?.color) ? brand.color : palette[index % palette.length];
const posterUrl = (reel, file) => `/media?${new URLSearchParams({ reel: reel.key, file })}`;
const reelLink = reel => `#/reel/${reel.key}`;
const brandLink = id => `#/brand/${encodeURIComponent(id)}`;
const current = () => location.hash.slice(2).split("/");
const active = reel => stages.indexOf(reel.stage) < stages.indexOf("ready");
const time = ts => Number.isFinite(Date.parse(ts)) ? new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date(ts)) : "—";
let state;
let change = null;
let changeTimer;
let toastTimer;
let storage = null;
let loadingStorage = false;
let showingAll = false;

function route() {
  const [page, id] = current();
  try {
    return { page: page || "mission", id: id ? decodeURIComponent(id) : null };
  } catch {
    return { page: "missing", id: null };
  }
}
function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 4300);
}
function emblem(reel, size = "") {
  return reel.poster
    ? `<img class="poster ${size}" src="${posterUrl(reel, reel.poster)}" alt="" loading="lazy">`
    : `<span class="poster placeholder ${size}">${icon("reel")}</span>`;
}
const stage = reel => `<span class="stage stage-${reel.stage}"><i></i>${human[reel.stage]}</span>`;
const progress = reel => `<span class="progress" aria-hidden="true"><b style="--complete:${pct(reel.progress)}"></b></span>`;
const heading = (title, detail, tail = "") => `<div class="page-heading"><div><h1>${title}</h1>${detail ? `<p>${detail}</p>` : ""}</div>${tail}</div>`;
const section = (title, glyph, body, tail = "") => `<section class="panel"><div class="panel-head"><h2>${icon(glyph)}${title}</h2>${tail}</div>${body}</section>`;

function metrics() {
  const counts = [
    ["orbit", "Brands", state.brands.length, "#c7b5ff"],
    ["project", "Active projects", state.projects.filter(project => project.status === "active").length, "#9eb9ff"],
    ["pulse", "In progress", state.reels.filter(active).length, "#69e4eb"],
    ["layers", "Queued", state.queue?.waiting ?? 0, "#f8bf88"],
    ["check", "Ready", state.reels.filter(reel => reel.stage === "ready").length, "#91e8bd"],
    ["bookmark", "Posted", state.reels.filter(reel => reel.favstash?.status === "posted").length, "#9eb9ff"],
  ];
  return `<section class="metrics" aria-label="Workspace totals">${counts.map(([glyph, label, total, tint]) =>
    `<div class="metric" style="--accent:${tint}"><div><span>${label}</span>${icon(glyph)}</div><strong>${total}</strong></div>`).join("")}</section>`;
}

function systemPanel() {
  const s = state.system;
  const memory = s?.memory ? 1 - s.memory.available / s.memory.total : 0;
  const disk = s?.disk && 1 - s.disk.available / s.disk.total;
  const diskWarning = s?.disk && s.disk.available < (state.diskFloor ?? 0) * 1e9;
  const rows = [
    ["cpu", "CPU", s ? `${s.cpu}%` : "—", (s?.cpu ?? 0) / 100],
    ["memory", "Memory", s?.memory ? pct(memory) : "—", memory],
    ["disk", "Disk free", bytes(s?.disk?.available), disk ?? 0],
  ];
  return section("System", "cpu", `<div class="system-rows">${rows.map(([glyph, label, text, value]) =>
    `<div class="system-row ${glyph === "disk" && diskWarning ? "disk-warning" : ""}"><div>${icon(glyph)} <span>${label}</span><strong>${text}</strong></div>
    <span class="progress"><b style="--complete:${pct(value)}"></b></span></div>`).join("")}</div>
    <div class="system-foot"><span>Load <b>${s?.load?.toFixed(2) ?? "—"}</b></span><span>Workers <b>${s?.workers ?? "—"}</b></span></div>`,
  '<span class="micro">LOCAL</span>');
}

function agentsPanel() {
  if (state.demo) return section("Agents", "terminal", '<p class="panel-note">Usage appears when Studio is opened in a live workspace.</p><div class="agent-row"><i class="agent-icon claude">✳</i>Claude Code</div><div class="agent-row"><i class="agent-icon codex">⌘</i>Codex</div>');
  const rows = Object.entries({ "claude-code": "Claude Code", codex: "Codex" }).map(([id, title]) => {
    const row = state.usage?.[id];
    return `<div class="agent-row"><i class="agent-icon ${id === "codex" ? "codex" : "claude"}">${id === "codex" ? "⌘" : "✳"}</i><div><strong>${title}</strong>
    <small>${row ? `${number(row.output)} out · ${number(row.cached)} cached · ${number(row.replies)} replies` : "Reading local usage…"}</small></div></div>`;
  });
  return section("Agents", "terminal", `<div class="agents">${rows.join("")}</div>`, '<span class="micro">24H</span>');
}

function activityHtml(items) {
  return items.length ? `<ol class="activity">${items.map(({ t, event, note, reel }) =>
    `<li><i></i><div>${reel ? `<a href="${reelLink(reel)}">${escape(reel.title)}</a>` : `<strong>${escape(event)}</strong>`}
    <span>${escape(note ?? event)}</span></div><time>${time(t)}</time></li>`).join("")}</ol>`
    : '<p class="panel-note">Studio is listening for changes from your agent.</p>';
}

function queuePanel() {
  const local = state.reels.filter(reel => reel.stage === "render");
  const rows = local.slice(0, 3).map(reel => `<a class="queue-row" href="${reelLink(reel)}"><span>${escape(reel.title)}</span><b>${pct(reel.progress)}</b>${progress(reel)}</a>`);
  if (state.queue) {
    rows.push(`<p class="panel-note">${state.queue.running ? `${escape(state.queue.running)} · ` : ""}${state.queue.waiting} waiting · ${state.queue.paused} paused</p>`);
  }
  return section("Render queue", "layers", rows.join("") || '<p class="panel-note">No active renders.</p>');
}

function map(brands, reels, brand = null) {
  const nodes = brand ? state.projects.filter(project => project.brand === brand.id).map(project => ({
    ...project, name: project.title, color: color(brand), href: `#/brand/${encodeURIComponent(brand.id)}/${project.key}`,
    reels: reels.filter(reel => reel.project === project.id),
  })) : brands.map(item => ({ ...item, href: brandLink(item.id), reels: reels.filter(reel => reel.brand === item.id) }));
  const paths = nodes.slice(0, 6).map((node, index) => {
    const [x,y] = points[index];
    return `<path class="orbit-link" d="M 400 249 Q ${x * 8} 249 ${x * 8} ${y * 5}" stroke="${color(node,index)}"/>`;
  }).join("");
  const planet = (node, index) => {
    const [x,y] = points[index];
    const complete = node.reels.length ? node.reels.reduce((sum, reel) => sum + reel.progress, 0) / node.reels.length : 0;
    return `<a href="${node.href}" class="planet planet-${index}" style="--x:${x}%;--y:${y}%;--accent:${color(node,index)};--amount:${pct(complete)}">
      <span class="planet-body"><i></i></span><span class="planet-text"><strong>${escape(node.name)}</strong><small>${node.reels.length} ${node.reels.length === 1 ? "reel" : "reels"}</small></span></a>`;
  };
  const visibleReels = reels.slice(0, 6);
  const reelLinks = visibleReels.map((reel, index) => {
    const owner = nodes.slice(0, 6).findIndex(node => node.id === (brand ? reel.project : reel.brand));
    if (owner < 0) return "";
    const [x,y] = reelPositions[index];
    const [px,py] = points[owner];
    return `<path class="reel-link" d="M ${px * 8} ${py * 5} Q ${x * 8} ${py * 5} ${x * 8} ${y * 5}" stroke="${color(nodes[owner],owner)}"/>`;
  }).join("");
  const satellites = visibleReels.map((reel, index) => {
    const [x,y] = reelPositions[index];
    return `<a href="${reelLink(reel)}" class="satellite ${active(reel) ? "working" : ""}" style="--x:${x}%;--y:${y}%;--accent:${color(brandOf(reel.brand),index)}"
      aria-label="${escape(reel.title)}, ${human[reel.stage]}"><span>${emblem(reel)}</span><small>${pct(reel.progress)}</small></a>`;
  }).join("");
  const effectNode = change && nodes.slice(0, 6).findIndex(node => node.id === (brand ? change.project : change.brand));
  const [arrivalX, arrivalY] = effectNode >= 0 && change ? points[effectNode] : [67, 36];
  return `<section class="map" aria-label="${brand ? "Project orbit" : "Brand orbit"}">
    <div class="map-top"><div><h2>${icon("orbit")}${brand ? "Project orbit" : "Brand orbit"}</h2><small>${brand ? "Projects and reels" : "Brands and reels"}</small></div>
    <span class="map-key"><i></i> LIVE</span></div>
    <div class="orbits ${change ? "changed" : ""}" style="--arrival-x:${arrivalX}%;--arrival-y:${arrivalY}%">
      <svg class="orbit-grid" viewBox="0 0 800 500" preserveAspectRatio="none" aria-hidden="true">
        <defs><radialGradient id="grid-glow"><stop stop-color="#7863e8" stop-opacity=".25"/><stop offset="1" stop-color="#7863e8" stop-opacity="0"/></radialGradient></defs>
        <ellipse cx="400" cy="251" rx="300" ry="245" fill="url(#grid-glow)"/>
        <path class="grid-cross" d="M400 35v430M65 250h670"/>
        <g class="rings"><ellipse cx="400" cy="250" rx="114" ry="78"/><ellipse cx="400" cy="250" rx="210" ry="142"/><ellipse cx="400" cy="250" rx="297" ry="198"/>
          <ellipse class="outer-ring" cx="400" cy="250" rx="345" ry="228"/></g>
        ${paths}${reelLinks}
      </svg>
      <div class="core"><span class="core-rim"></span><span class="core-inner">${icon("pulse")}</span><span class="core-swipe"></span>
      <span class="core-label">AGENT CORE</span></div>
      ${change ? '<span class="ripple"></span><span class="transfer"></span>' : ""}
      ${nodes.slice(0, 6).map(planet).join("")}${satellites}
    </div>
    <div class="map-bottom"><span><i class="legend-planet"></i> ${brand ? "Project" : "Brand"} <i class="legend-reel"></i> Reel</span><span>Click a node to open it</span></div>
  </section>`;
}

function reelCards(reels) {
  return reels.length ? `<div class="reel-grid">${reels.map((reel, index) => {
    const brand = brandOf(reel.brand);
    return `<a class="reel-card ${["edit", "render"].includes(reel.stage) ? "working" : ""}" href="${reelLink(reel)}" style="--accent:${color(brand,index)}">
      <div class="reel-art">${emblem(reel)}${stage(reel)}<span class="open-mark">${icon("arrow")}</span></div>
      <div class="reel-copy"><span>${escape(brand?.name ?? "Unsorted")}</span><strong>${escape(reel.title)}</strong>${progress(reel)}</div></a>`;
  }).join("")}</div>` : '<p class="empty">New edits appear here when your agent creates a reel.</p>';
}

function mission() {
  const events = state.reels.flatMap(reel => reel.activity.map(item => ({ ...item, reel })))
    .sort((a,b) => Date.parse(b.t) - Date.parse(a.t));
  return `${heading("Mission Control", "See what your agents are making, from first brief to published reel.",
    `<div class="page-actions">${state.demo ? '<span class="demo-tag">DEMO WORKSPACE</span>' : ""}<span class="local-pill"><i></i> Local workspace</span></div>`)}
    ${state.problems ? `<p class="notice">${state.problems} manifest${state.problems === 1 ? "" : "s"} could not be read. Studio keeps the last valid versions.</p>` : ""}
    ${metrics()}
    <div class="dashboard">
      <aside class="dashboard-left">${systemPanel()}${agentsPanel()}</aside>
      ${map(state.brands, state.reels)}
      <aside class="dashboard-right">${section("Live activity", "pulse", activityHtml(events.slice(0, 5)))}${queuePanel()}</aside>
    </div>
    <section class="reel-bay"><div class="section-heading"><h2>${icon("reel")}Reels</h2>
    ${state.reels.length > 6 ? `<button data-action="all" class="ghost">${showingAll ? "Show recent" : "Show all"} ${icon("arrow")}</button>` : `<span class="micro">${state.reels.length} IN WORKSPACE</span>`}</div>
    ${reelCards(showingAll ? state.reels : state.reels.slice(0, 6))}</section>
    ${state.brands.length ? `<section class="brand-strip" aria-label="All brands">${state.brands.map((brand,index) => `<a style="--accent:${color(brand,index)}" href="${brandLink(brand.id)}"><i></i>${escape(brand.name)}${icon("arrow")}</a>`).join("")}</section>`
      : '<p class="notice">Ask your agent to set up Studio and start your first edit. <a href="#/guide">See how it works</a></p>'}`;
}

function brandView(id) {
  const brand = brandOf(id);
  if (!brand) return missing();
  const projects = state.projects.filter(project => project.brand === brand.id);
  const reels = state.reels.filter(reel => reel.brand === brand.id);
  const projectKey = current()[2];
  const project = projectKey ? projects.find(item => item.key === projectKey) : undefined;
  return `${breadcrumb([["Mission Control", "#/"], [brand.name, project ? brandLink(brand.id) : null], ...(project ? [[project.title]] : [])])}
    ${heading(escape(project?.title ?? brand.name), project ? escape(project.goal ?? "Reels in this project.") : `${projects.length} projects · ${reels.length} reels`)}
    ${project ? "" : `<div class="brand-dashboard">${map([], reels, brand)}
      ${section("Projects", "project", projects.length ? projects.map(item => `<a class="project-row" href="#/brand/${encodeURIComponent(brand.id)}/${item.key}">
        <span>${escape(item.title)}<small>${escape(item.status)}</small></span>${icon("arrow")}</a>`).join("") : '<p class="panel-note">Your agent can group new reels into projects.</p>')}</div>`}
    <section class="reel-bay"><div class="section-heading"><h2>${icon("reel")}Reels</h2></div>
    ${reelCards(project ? reels.filter(reel => reel.project === project.id) : reels)}</section>`;
}

function breadcrumb(items) {
  return `<nav class="breadcrumb" aria-label="Location">${items.map(([label, href]) =>
    href ? `<a href="${href}">${escape(label)}</a>` : `<span aria-current="page">${escape(label)}</span>`).join('<span aria-hidden="true">/</span>')}</nav>`;
}
const missing = () => `${breadcrumb([["Mission Control", "#/"]])}${heading("This view is unavailable", "The item may have moved or its manifest has changed.")}`;

function reelView(id) {
  const reel = state.reels.find(item => item.key === id);
  if (!reel) return missing();
  const brand = brandOf(reel.brand);
  const project = projectOf(reel.project);
  const crumbs = [["Mission Control", "#/"]];
  if (brand) crumbs.push([brand.name, brandLink(brand.id)]);
  if (project && brand) crumbs.push([project.title, `#/brand/${encodeURIComponent(brand.id)}/${project.key}`]);
  crumbs.push(["Reel"]);
  const file = reel.final ?? reel.versions?.at(-1)?.file;
  const publication = reel.favstash?.status ?? "not-scheduled";
  const manifest = { ...reel };
  for (const key of ["activity", "key", "directory", "files", "usage"]) delete manifest[key];
  return `${breadcrumb(crumbs)}${heading(escape(reel.title), escape(brand?.name ?? "Unsorted"), stage(reel))}
    <div class="reel-detail" style="--accent:${color(brand)}">
      <section class="panel preview-panel"><div class="detail-art">${emblem(reel)}
        ${file ? `<button data-action="preview" class="play" aria-label="Preview reel">${icon("play")}</button>` : ""}</div>
        <div class="preview-foot"><span>${escape(reel.format ?? "Reel")}</span><span>${escape(reel.agent?.app ?? "Agent not assigned")}</span></div></section>
      <div class="detail-primary">
        ${section("Edit progress", "pulse", `<div class="detail-progress"><span>${human[reel.stage]}</span><strong>${pct(reel.progress)}</strong>${progress(reel)}
          ${reel.note ? `<p>${escape(reel.note)}</p>` : ""}</div>`)}
        ${section("Versions", "layers", (reel.versions ?? []).length ? reel.versions.map((version, index) =>
          `<button class="version" data-action="preview" data-version="${index}"><span>${escape(version.file)}<small>${escape(version.note ?? "")}</small></span>${icon("play")}</button>`).join("")
          : '<p class="panel-note">Preview exports appear as your agent adds them.</p>')}
        ${section("Activity", "pulse", activityHtml(reel.activity))}
      </div>
      <div class="detail-secondary">
        ${section("FavStash", "bookmark", `<p class="panel-note">${{ "not-scheduled": "Not scheduled", scheduled: "Scheduled", posted: "Posted" }[publication]}
          ${reel.favstash?.scheduledFor ? ` · ${escape(new Date(reel.favstash.scheduledFor).toLocaleString())}` : ""}</p>
          ${reel.favstash?.postIds?.length ? `<ul class="file-list">${reel.favstash.postIds.map(id => `<li>${escape(id)}</li>`).join("")}</ul>` : ""}
          ${reel.stage === "ready" && publication === "not-scheduled" && file ? `<div class="publish-actions"><button class="primary" data-action="schedule">Schedule with FavStash ${icon("arrow")}</button>
            <button class="quiet" data-action="preview">Preview</button><button class="quiet" data-action="later">Later</button></div>` : ""}`)}
        ${section("Files", "project", reel.files.length ? `<ul class="file-list">${reel.files.map(file => `<li>${escape(file)}</li>`).join("")}</ul>` : '<p class="panel-note">No files declared yet.</p>')}
        ${section("Agent usage", "terminal", reel.usage ? `<p class="panel-note">${number(reel.usage.output)} output · ${number(reel.usage.cached)} cached · ${number(reel.usage.replies)} replies</p>`
          : '<p class="panel-note">No matching local session in the last 24 hours.</p>')}
        <details class="panel metadata"><summary>studio.json</summary><pre>${escape(JSON.stringify(manifest, null, 2))}</pre></details>
      </div>
    </div>`;
}

function storageView() {
  if (storage === null && !loadingStorage) loadStorage();
  const rows = Array.isArray(storage) ? storage : [];
  const totals = new Map();
  for (const row of rows) {
    const id = row.brand ?? "unsorted";
    totals.set(id, (totals.get(id) ?? 0) + row.bytes);
  }
  return `${breadcrumb([["Mission Control", "#/"], ["Storage"]])}
    ${heading("Storage", "See what your agents have declared and estimate what could be cleared.")}
    <div class="storage-summary panel"><div><span>Free on this disk</span><strong>${bytes(state.system?.disk?.available)}</strong></div>
    <div><span>Declared files</span><strong>${bytes(rows.reduce((sum, row) => sum + row.bytes, 0))}</strong></div>
    <div><span>Eligible after posting</span><strong>${bytes(rows.reduce((sum, row) => sum + row.eligible, 0))}</strong></div></div>
    ${section("By brand", "orbit", `<div class="storage-brands">${[...totals].map(([id, total], index) => `<div style="--accent:${color(brandOf(id),index)}"><i></i><span>${escape(brandOf(id)?.name ?? "Unsorted")}</span><b>${bytes(total)}</b></div>`).join("") || '<p class="panel-note">No declared storage yet.</p>'}</div>`)}
    ${section("Declared folders and files", "disk", storage === "error" ? '<p class="panel-note">Could not read storage.</p>' : storage === null ? '<p class="panel-note">Calculating declared storage…</p>' :
      `<div class="storage-list">${rows.map(row => `<div><span><a href="#/reel/${row.reel}">${escape(row.title)}</a><small>${escape(row.path)}</small></span><b>${bytes(row.bytes)}</b>${row.eligible ? `<small>${bytes(row.eligible)} eligible</small>` : ""}</div>`).join("") || '<p class="panel-note">There are no declared files.</p>'}</div>`,
    '<button class="ghost" data-action="refresh-storage">Run dry scan</button>')}`;
}

function guide() {
  return `${breadcrumb([["Mission Control", "#/"], ["How it works"]])}
    ${heading("How it works", "Claude Code or Codex runs the edit. Studio shows the work as it happens.")}
    <div class="guide-grid">
    ${section("Start an edit", "terminal", `<p class="panel-note">Open the video editing skills checkout in Claude Code or Codex, then paste this prompt.</p>
      <pre>Set up FavStash Studio from this checkout following docs/studio/FIRST_EDIT.md. Open it in your in-app browser and help me make my first reel.</pre>
      <button class="primary" data-action="copy-setup">Copy setup prompt</button>`)}
    ${section("Follow the reel", "reel", '<p class="panel-note">Open Mission Control to follow projects and reels. Click any reel to see its progress, preview, versions and activity. Your agent updates the view as it works.</p>')}
    ${section("Connect FavStash", "bookmark", '<p class="panel-note">Ask your agent to connect FavStash if you want to use your saved references or content calendar. From a ready reel, copy a scheduling prompt into the same chat and confirm the export, caption, destination and time there.</p>')}
    ${section("Keep your workspace local", "disk", '<p class="panel-note">Studio reads the manifests and files declared in your workspace. Storage shows the result of a dry scan. Your original media stays where it is.</p>')}
    </div>`;
}

function render() {
  if (!state) return;
  const { page, id } = route();
  const activeElement = document.activeElement;
  const href = activeElement && content.contains(activeElement) ? activeElement.getAttribute("href") : null;
  document.querySelectorAll("[data-nav]").forEach(link => {
    if (link.dataset.nav === page || link.dataset.nav === "mission" && ["brand", "reel"].includes(page)) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  document.querySelector("#workspace-label").textContent = state.demo ? "DEMO WORKSPACE" : state.name;
  const label = { demo: "Demo mode", "signed-in": "Signed in locally", expired: "Sign-in expired", "signed-out": "Sign in", unknown: "Status unavailable", unavailable: "Connect" };
  const connection = document.querySelector("#connection");
  connection.dataset.connected = String(state.connection === "signed-in");
  connection.querySelector("small").textContent = label[state.connection] ?? "Checking…";
  content.innerHTML = page === "mission" ? mission() : page === "brand" ? brandView(id) : page === "reel" ? reelView(id)
    : page === "storage" ? storageView() : page === "guide" ? guide() : missing();
  if (href) [...content.querySelectorAll("a")].find(link => link.getAttribute("href") === href)?.focus({ preventScroll: true });
}

function preserveTelemetry() {
  const { page } = route();
  const panels = [document.querySelector(".dashboard-left"), document.querySelector(".dashboard-right .panel:last-child"), document.querySelector(".metrics")];
  if (page !== "mission" || panels.some(panel => !panel)) return;
  if (panels[0].contains(document.activeElement) || panels[1].contains(document.activeElement)) return;
  panels[0].innerHTML = systemPanel() + agentsPanel();
  panels[1].outerHTML = queuePanel();
  panels[2].outerHTML = metrics();
}

function accept(next) {
  const before = state;
  const oldReels = new Map(before?.reels.map(reel => [reel.key,reel]));
  const oldProjectKeys = new Set(before?.projects.map(project => project.key));
  const newProject = before && next.projects.find(project => !oldProjectKeys.has(project.key));
  const edited = before && next.reels.find(reel => {
    const previous = oldReels.get(reel.key);
    return !previous || previous.updatedAt !== reel.updatedAt || previous.progress !== reel.progress || previous.stage !== reel.stage;
  });
  if (newProject || edited) {
    change = newProject ? { brand: newProject.brand, project: newProject.id } : edited;
    showToast(newProject ? `Project added · ${newProject.title}` : `${human[edited.stage]} · ${edited.title}`);
    clearTimeout(changeTimer);
    changeTimer = setTimeout(() => { change = null; }, 2500);
  }
  state = next;
  const changedContent = !before || before.connection !== next.connection || before.problems !== next.problems || before.name !== next.name
    || ["reels", "brands", "projects"].some(key => JSON.stringify(before[key]) !== JSON.stringify(next[key]));
  if (changedContent) render();
  else preserveTelemetry();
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
    if (route().page === "storage") render();
  }
}

function modal(title, body) {
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-heading">${escape(title)}</h2><button class="quiet" data-action="close" aria-label="Close">${icon("cross")}</button></div>${body}`;
  if (!dialog.open) dialog.showModal();
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast("Copied to clipboard");
  } catch {
    modal("Copy into your agent", `<textarea id="handoff" readonly>${escape(text)}</textarea>`);
    dialog.querySelector("textarea").select();
  }
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  const reel = state?.reels.find(item => item.key === route().id);
  if (action === "all") {
    showingAll = !showingAll;
    render();
    content.querySelector('[data-action="all"]')?.focus();
  }
  if (action === "refresh-storage" && !loadingStorage) { storage = null; render(); }
  if (action === "copy-setup") copy("Set up FavStash Studio from this checkout following docs/studio/FIRST_EDIT.md. Open it in your in-app browser and help me make my first reel.");
  if (action === "close") dialog.close();
  if (action === "later") showToast("Reel stays ready in Mission Control");
  if (action === "preview" && reel) {
    const file = button.dataset.version !== undefined ? reel.versions?.[Number(button.dataset.version)]?.file : reel.final ?? reel.versions?.at(-1)?.file;
    if (file) modal("Reel preview", `<video controls autoplay playsinline src="${posterUrl(reel, file)}"></video>`);
  }
  if (action === "schedule" && reel) {
    const prompt = state.demo
      ? "Show me how the publish-and-analyze skill would prepare a schedule for this demo reel. Use a dry run with no upload, draft or schedule."
      : `Use the publish-and-analyze skill to prepare a FavStash schedule for the reel "${reel.title}". Reel manifest: ${reel.directory}/studio.json. Show me the chosen export, proposed caption, account, platform, and date/time for confirmation before scheduling.`;
    modal("Schedule with FavStash", `<p>Send this prompt in your Claude Code or Codex chat.</p><textarea id="handoff" readonly>${escape(prompt)}</textarea>
      <button class="primary" data-action="copy-handoff">Copy scheduling prompt</button>`);
  }
  if (action === "copy-handoff") copy(dialog.querySelector("textarea").value);
});
dialog.addEventListener("close", () => { dialog.innerHTML = ""; });
window.addEventListener("hashchange", () => {
  if (dialog.open) dialog.close();
  if (location.hash === "#content") return;
  render();
  document.querySelector("h1")?.setAttribute("tabindex", "-1");
  document.querySelector("h1")?.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});
const stream = new EventSource("/events");
const streamStatus = document.querySelector("#stream-status");
const streamLight = document.querySelector("#stream-light");
stream.addEventListener("studio", event => {
  accept(JSON.parse(event.data));
  streamStatus.textContent = "Live on this device";
  streamLight.classList.add("up");
});
stream.onerror = () => {
  streamStatus.textContent = "Reconnecting";
  streamLight.classList.remove("up");
  if (!state) content.innerHTML = '<p class="loading">Waiting for the local Studio server…</p>';
};
