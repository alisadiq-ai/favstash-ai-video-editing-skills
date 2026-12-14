#!/usr/bin/env node
// Builds the GitHub Pages showcase into _site/ (or the folder given): a home page that walks the
// creator loop, a page per skill and per film look, llms.txt, a sitemap and a 404 page. It reads the
// skills' SKILL.md files, site/showcase.json (the words and order of the page) and film-styles'
// STYLE.md files, so a new skill or look shows up on the next build. No dependencies.
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const REPO = "https://github.com/alisadiq-ai/favstash-ai-video-editing-skills";
const BLOB = `${REPO}/blob/main/`;
export const SITE = "https://alisadiq-ai.github.io/favstash-ai-video-editing-skills/";
const FAVSTASH = "https://www.favstash.app/?utm_source=github&utm_medium=referral&utm_campaign=creator-skills-global-q4&utm_content=pages-site";
const INSTALL = [
  "claude plugin marketplace add alisadiq-ai/favstash-ai-video-editing-skills",
  "claude plugin install favstash-video-editing-skills@favstash",
];
const SETUP = "/favstash-video-editing-skills:setup";
const LOOKS = path.join(root, "skills", "3-styles-animated", "film-styles", "styles");
// Shared with the style index: the group folders and their order.
const GROUPS = ["01-edit-documentary", "02-painting", "03-sketch-board", "04-traditional-crafts", "05-print",
  "06-graphic-type", "07-line-diagrams", "08-cartoons", "09-games", "10-film-tape", "11-screens",
  "12-light-lines", "13-3d-miniature", "14-instruments", "15-data-maps"];

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// The little Markdown the guides use in one line: bold, italics and code.
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*([^*\s][^*]*?)\*/g, "<i>$1</i>").replace(/`([^`]+)`/g, "<code>$1</code>");
const plain = (s) => s.replace(/\*\*|`/g, "").replace(/\*([^*\s][^*]*?)\*/g, "$1");
const firstSentence = (s) => (s.match(/^(.+?[.!?])(\s|$)/)?.[1] ?? s).trim();
// "{your topic}" is a blank: shown as a gap on the page, copied as [your topic].
const blanks = (s) => inline(s).replace(/\{([^}]+)\}/g, '<span class="blank">$1</span>');
const fillable = (s) => s.replace(/\{([^}]+)\}/g, "[$1]");
const read = async (file) => (await fs.readFile(file, "utf8")).replace(/\r\n/g, "\n");
const exists = (file) => fs.access(file).then(() => true, () => false);

async function readSkills() {
  const skills = {};
  for (const stage of (await fs.readdir(path.join(root, "skills"))).sort()) {
    const dir = path.join(root, "skills", stage);
    if (!(await fs.stat(dir)).isDirectory()) continue;
    for (const name of (await fs.readdir(dir)).sort()) {
      const file = path.join(dir, name, "SKILL.md");
      if (!(await exists(file))) continue;
      const front = (await read(file)).match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
      let description = front.match(/^description:\s*(.+)$/m)?.[1].trim() ?? "";
      if (description.startsWith('"')) description = JSON.parse(description);
      skills[name] = { name, description, file: `skills/${stage}/${name}/SKILL.md` };
    }
  }
  return skills;
}

async function readLooks(groupInfo) {
  const looks = [];
  for (const group of GROUPS) {
    let folders = [];
    try { folders = (await fs.readdir(path.join(LOOKS, group), { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name); } catch { continue; }
    const rows = [];
    for (const folder of folders) {
      const file = path.join(LOOKS, group, folder, "STYLE.md");
      if (!(await exists(file))) continue;
      const text = await read(file);
      const quote = [...text.matchAll(/^> (.+)$/gm)].map((m) => m[1]);
      rows.push({
        folder, group,
        groupName: groupInfo[group]?.[0] ?? group,
        title: text.match(/^# (.+)$/m)?.[1].trim() ?? folder,
        look: quote[0] ?? "",
        references: quote.find((q) => /^References\b/.test(q)) ?? "",
        good: text.match(/^### Good for\s*\n+([\s\S]+?)(?:\n\n|\n#)/m)?.[1].replace(/\s+/g, " ").trim() ?? "",
        sections: [...text.matchAll(/^## (?!Formats)(.+)$/gm)].map((m) => m[1].replace(/^\d+\.\s*/, "").trim()),
        formats: [...text.matchAll(/^### ((?:Reel|YouTube)[^\n]*)$/gm)].map((m) => m[1].trim()),
        preview: await exists(path.join(LOOKS, group, folder, "preview.webp")),
        file: `skills/3-styles-animated/film-styles/styles/${group}/${folder}/STYLE.md`,
      });
    }
    rows.sort((a, b) => a.title.localeCompare(b.title));
    looks.push(...rows);
  }
  return looks;
}

// The showcase must name every skill once, and only skills that exist.
function checkShowcase(show, skills) {
  const listed = show.stages.flatMap((s) => s.shelves.flatMap((sh) => sh.skills));
  const problems = [];
  for (const name of Object.keys(skills)) {
    const n = listed.filter((x) => x === name).length;
    if (n !== 1) problems.push(`site/showcase.json: ${name} is listed ${n} times in stages (want once)`);
    if (!show.skills[name]) problems.push(`site/showcase.json: no "skills" entry for ${name}`);
  }
  for (const name of new Set([...listed, ...Object.keys(show.skills), ...show.hero])) {
    if (!skills[name]) problems.push(`site/showcase.json: ${name} is not a skill in skills/`);
  }
  if (problems.length) throw new Error(problems.join("\n"));
}

const CSS_VERSION = "1";

function layout({ rel, title, description, canonical, body }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${canonical}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${canonical}">
<meta property="og:image" content="${SITE}img/social.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${rel}img/icon.png">
<link rel="stylesheet" href="${rel}site.css?v=${CSS_VERSION}">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <a class="brand" href="${rel || "./"}"><img src="${rel}img/icon.png" alt="" width="28" height="28"><span>FavStash Video Editing Skills</span></a>
  <nav aria-label="Site">
    <a href="${rel}#loop">Skills</a>
    <a href="${rel}#looks">Film looks</a>
    <a href="${rel}#studio">Studio</a>
    <a href="${rel}#install">Install</a>
    <a href="${REPO}">GitHub</a>
  </nav>
</header>
<main id="main">
${body}
</main>
<footer class="foot">
  <p><b>FavStash Video Editing Skills</b> are free and open source under <a href="${BLOB}LICENSE">Apache-2.0</a>. Many film-look guides are adapted from <a href="https://github.com/lemomo-ai/lemo-opuscar">Lemo-Opuscar</a> by LemoLab: see the <a href="${BLOB}skills/3-styles-animated/film-styles/NOTICE.md">notice</a>.</p>
  <p>Made by <a href="${FAVSTASH}">FavStash</a>. <a href="${REPO}">Source on GitHub</a> · <a href="${rel}llms.txt">llms.txt</a></p>
</footer>
<script src="${rel}site.js?v=${CSS_VERSION}" defer></script>
</body>
</html>
`;
}

function installBox(heading = "Install in Claude Code") {
  return `<div class="install">
  <p class="install-title">${esc(heading)}</p>
  ${INSTALL.map((c) => `<div class="cmd"><code>${esc(c)}</code><button type="button" data-copy="${esc(c)}">Copy</button></div>`).join("\n  ")}
  <p class="install-then">Restart Claude Code in a folder for your videos and type <code>${SETUP}</code>. It installs the media tools, renders a test video and connects FavStash.</p>
  <p class="install-alt">Codex, Cursor or another agent? Use the <a href="${REPO}#install">one-prompt install</a>.</p>
</div>`;
}

function phone(rel, show, name, { big = false } = {}) {
  const s = show.skills[name];
  const cls = `phone${big ? " phone-big" : ""}`;
  if (s.reel) return `<figure class="${cls}"><video src="${rel}${esc(s.reel)}" ${s.tile ? `poster="${rel}img/skills/${s.tile}.jpg" ` : ""}muted loop playsinline autoplay aria-label="${esc(s.title)}: a sample reel"></video></figure>`;
  if (s.tile) return `<figure class="${cls}"><img src="${rel}img/skills/${s.tile}.jpg" width="360" height="640" loading="lazy" alt="${esc(s.title)}: one frame of a reel made with this skill"></figure>`;
  return `<figure class="${cls} phone-card" aria-label="${esc(s.title)}"><div class="mock">
  <p class="mock-kicker">${esc(name)}</p>
  <p class="mock-title"><mark>${esc(s.card.title)}</mark></p>
  <ul>${s.card.rows.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
</div></figure>`;
}

function skillCard(rel, show, name) {
  const s = show.skills[name];
  return `<article class="card">
  <a href="${rel}skills/${name}/" aria-label="${esc(s.title)}">${phone(rel, show, name)}</a>
  <h4><a href="${rel}skills/${name}/">${esc(s.title)}</a></h4>
  <p>${esc(s.line)}</p>
</article>`;
}

// A shelf with one skill gets the whole row: the phone, and beside it what to ask and what it needs.
function soloCard(rel, show, name) {
  const s = show.skills[name];
  return `<article class="solo">
  <a class="solo-media" href="${rel}skills/${name}/" aria-label="${esc(s.title)}">${phone(rel, show, name)}</a>
  <div class="solo-copy">
    <h4><a href="${rel}skills/${name}/">${esc(s.title)}</a></h4>
    <p class="solo-line">${esc(s.line)}</p>
    <p class="label">Ask your agent</p>
    ${askBox(s.ask)}
    <p class="solo-needs"><b>Needs:</b> ${s.needs.map(esc).join(" · ")}</p>
    <a class="more" href="${rel}skills/${name}/">More about ${esc(s.title.toLowerCase())} →</a>
  </div>
</article>`;
}

function lookCard(rel, l) {
  const q = `${l.title} ${l.folder} ${l.groupName} ${plain(l.look)} ${l.good}`.toLowerCase();
  return `<a class="look" href="${rel}looks/${l.folder}/" data-q="${esc(q)}">
  <figure class="phone phone-small">${l.preview ? `<img src="${rel}img/looks/${l.folder}.webp" width="252" height="448" loading="lazy" alt="${esc(l.title)}: one frame drawn in this style">` : `<span class="no-still">${esc(l.title)}</span>`}</figure>
  <span class="look-name">${esc(l.title)}</span>
</a>`;
}

function askBox(sentence) {
  return `<div class="ask"><p>${blanks(sentence)}</p><button type="button" data-copy="${esc(fillable(sentence))}">Copy</button></div>`;
}

function home(show, skills, looks) {
  const rel = "";
  const stages = show.stages.map((stage, i) => `<section class="stage" id="${stage.id}" aria-labelledby="${stage.id}-h">
  <header class="stage-head"><p class="step">${String(i + 1).padStart(2, "0")}</p><div><h2 id="${stage.id}-h">${esc(stage.name)}</h2><p>${esc(stage.line)}</p></div></header>
  ${stage.shelves.map((shelf) => `${shelf.name ? `<h3 class="shelf">${esc(shelf.name)}</h3>` : ""}
  ${shelf.skills.length === 1 ? soloCard(rel, show, shelf.skills[0]) : `<div class="feed">${shelf.skills.map((n) => skillCard(rel, show, n)).join("\n")}</div>`}`).join("\n")}
</section>`).join("\n");
  const groups = GROUPS.filter((g) => looks.some((l) => l.group === g)).map((g) => `<section class="look-group" aria-labelledby="g-${g}">
  <h3 id="g-${g}">${esc(show.lookGroups[g]?.[0] ?? g)}</h3><p>${esc(show.lookGroups[g]?.[1] ?? "")}</p>
  <div class="looks">${looks.filter((l) => l.group === g).map((l) => lookCard(rel, l)).join("\n")}</div>
</section>`).join("\n");
  const body = `<section class="hero">
  <div class="hero-copy">
    <p class="kicker">A Claude Code plugin · ${Object.keys(skills).length} skills · ${looks.length} film looks</p>
    <h1>${esc(show.headline).replace(/\*(.+?)\*/g, "<mark>$1</mark>")}</h1>
    <p class="lead">${esc(show.lead)}</p>
    ${installBox()}
  </div>
  <div class="hero-phones" aria-hidden="true">${show.hero.map((n, i) => phone(rel, show, n, { big: i === 1 })).join("")}</div>
</section>
<nav class="loop" id="loop" aria-label="The creator loop">
  ${show.stages.map((s, i) => `<a href="#${s.id}"><span>${String(i + 1).padStart(2, "0")}</span>${esc(s.name)}</a>`).join('<span class="arrow" aria-hidden="true">→</span>')}
</nav>
${stages}
<section class="looks-section" id="looks" aria-labelledby="looks-h">
  <header class="stage-head"><p class="step">${looks.length}</p><div><h2 id="looks-h">Film looks</h2><p>Name a look and bring a story. Each one makes a 9:16 reel or a 16:9 YouTube explainer, drawn in code. Each picture is one frame an agent drew from the look's guide: a sample, not a finished video.</p></div></header>
  <div class="search"><label for="look-search">Find a look</label><input id="look-search" type="search" placeholder="Try “chalk”, “maps” or “history”" autocomplete="off"><span id="look-count" aria-live="polite">${looks.length}</span><kbd>/</kbd></div>
  ${groups}
</section>
<section class="studio" id="studio" aria-labelledby="studio-h">
  <header class="stage-head"><p class="step">UI</p><div><h2 id="studio-h">Watch it in FavStash Studio</h2><p>A dashboard on your own computer that follows the work live from your folders, from brief and script to edit, render and review. Type <code>/favstash-video-editing-skills:studio</code> to open it.</p></div></header>
  <div class="shots">
    <figure><img src="img/studio/favstash-studio-now.webp" width="1120" height="900" loading="lazy" alt="FavStash Studio Now view: the latest reels in progress with their brand, project, stage, agent and progress"><figcaption><b>Now</b>: every reel in the works, what the agent is doing and what needs you.</figcaption></figure>
    <figure><img src="img/studio/favstash-studio-reel-review.webp" width="1120" height="900" loading="lazy" alt="Reviewing a reel in FavStash Studio: the first cut, its stage, its versions and buttons to approve it or ask for changes"><figcaption><b>Review</b>: watch the cut, then approve it or ask for changes.</figcaption></figure>
  </div>
  <p class="note">Private: it runs on localhost, only reads your folders and never deletes anything itself.</p>
</section>
<section class="end" id="install" aria-labelledby="install-h">
  <h2 id="install-h">Two commands, then ask for a video</h2>
  ${installBox("In your terminal")}
  <p>Then try one sentence:</p>
  ${askBox("Make a 30-second reel in the Whiteboard style about {your topic}.")}
  <details><summary>Update or uninstall</summary>
    <div class="cmd"><code>claude plugin marketplace update favstash &amp;&amp; claude plugin update favstash-video-editing-skills@favstash</code><button type="button" data-copy="claude plugin marketplace update favstash &amp;&amp; claude plugin update favstash-video-editing-skills@favstash">Copy</button></div>
    <p>To update by itself: type <code>/plugin</code> in Claude Code, open <b>Marketplaces</b>, pick <b>favstash</b> and turn on auto-update.</p>
    <div class="cmd"><code>claude plugin uninstall favstash-video-editing-skills@favstash</code><button type="button" data-copy="claude plugin uninstall favstash-video-editing-skills@favstash">Copy</button></div>
  </details>
</section>`;
  return layout({ rel, title: `${show.title}: ${plain(show.headline)}`, description: show.lead, canonical: "", body });
}

function skillPage(show, skills, order, name) {
  const rel = "../../";
  const s = show.skills[name];
  const stage = show.stages.find((st) => st.shelves.some((sh) => sh.skills.includes(name)));
  const shelf = stage.shelves.find((sh) => sh.skills.includes(name));
  const i = order.indexOf(name);
  const prev = order[i - 1];
  const next = order[i + 1];
  const body = `<p class="crumbs"><a href="${rel}#${stage.id}">${esc(stage.name)}</a>${shelf.name ? ` / ${esc(shelf.name)}` : ""}</p>
<div class="detail">
  <div class="detail-media">${phone(rel, show, name, { big: true })}</div>
  <div class="detail-copy">
    <p class="kicker">Skill · <code>${esc(name)}</code></p>
    <h1>${esc(s.title)}</h1>
    <p class="lead">${esc(s.line)}</p>
    <h2>Ask your agent</h2>
    ${askBox(s.ask)}
    <h2>What it does</h2>
    <p>${inline(skills[name].description)}</p>
    <h2>What it needs</h2>
    <ul class="needs">${s.needs.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>
    <p class="note"><code>${SETUP}</code> installs what's missing.</p>
    ${name === "film-styles" ? `<p><a class="button" href="${rel}#looks">Browse the film looks</a></p>` : ""}
    <p><a href="${BLOB}${skills[name].file}">Read the skill on GitHub</a></p>
    ${installBox()}
  </div>
</div>
<nav class="pager" aria-label="More skills">
  ${prev ? `<a href="${rel}skills/${prev}/">← ${esc(show.skills[prev].title)}</a>` : "<span></span>"}
  ${next ? `<a href="${rel}skills/${next}/">${esc(show.skills[next].title)} →</a>` : "<span></span>"}
</nav>`;
  return layout({ rel, title: `${s.title} · ${show.title}`, description: s.line, canonical: `skills/${name}/`, body });
}

function lookPage(show, looks, l) {
  const rel = "../../";
  const same = looks.filter((x) => x.group === l.group);
  const i = same.indexOf(l);
  const prev = same[i - 1];
  const next = same[i + 1];
  const body = `<p class="crumbs"><a href="${rel}#looks">Film looks</a> / <a href="${rel}#g-${l.group}">${esc(l.groupName)}</a></p>
<div class="detail">
  <div class="detail-media">
    <figure class="phone phone-big">${l.preview ? `<img src="${rel}img/looks/${l.folder}.webp" width="252" height="448" alt="${esc(l.title)}: one frame drawn in this style">` : `<span class="no-still">${esc(l.title)}</span>`}</figure>
    <p class="caption">One frame an agent drew in code from this guide: a sample, not a finished video.</p>
  </div>
  <div class="detail-copy">
    <p class="kicker">Film look · <code>${esc(l.folder)}</code></p>
    <h1>${esc(l.title)}</h1>
    <p class="lead">${inline(l.look)}</p>
    ${l.good ? `<h2>Good for</h2><p>${inline(l.good)}</p>` : ""}
    <h2>Ask your agent</h2>
    ${askBox(`Make a 30-second reel in the ${l.title} style about {your topic}.`)}
    ${askBox(`Make a 3-minute YouTube explainer in the ${l.title} style about {your topic}.`)}
    ${l.formats.length ? `<p class="note">Formats: ${l.formats.map(esc).join(" · ")}</p>` : ""}
    <h2>What the guide covers</h2>
    <ol class="sections">${l.sections.map((s) => `<li>${inline(s)}</li>`).join("")}</ol>
    <p><a href="${BLOB}${l.file}">Read the full guide on GitHub</a></p>
    ${installBox()}
  </div>
</div>
<nav class="pager" aria-label="More looks in ${esc(l.groupName)}">
  ${prev ? `<a href="${rel}looks/${prev.folder}/">← ${esc(prev.title)}</a>` : "<span></span>"}
  ${next ? `<a href="${rel}looks/${next.folder}/">${esc(next.title)} →</a>` : "<span></span>"}
</nav>`;
  return layout({ rel, title: `${l.title} · Film looks · ${show.title}`, description: plain(firstSentence(l.look)), canonical: `looks/${l.folder}/`, body });
}

function notFound(show) {
  // Served for any missing path, at any depth, so every link is absolute.
  const html = layout({ rel: SITE, title: `Not found · ${show.title}`, description: show.lead, canonical: "404.html",
    body: `<section class="end"><h1>That page isn't here.</h1><p>Try the <a href="${SITE}#loop">skills</a>, the <a href="${SITE}#looks">film looks</a> or the <a href="${SITE}#install">install</a>.</p></section>` });
  return html.replace(`<link rel="canonical" href="${SITE}404.html">\n`, "");
}

function llms(show, skills, order, looks) {
  return [`# ${show.title}`, "", `> ${show.lead}`, "",
    "## Install", "", "In Claude Code:", "", "```bash", ...INSTALL, "```", "",
    `Then type \`${SETUP}\`. Codex and other agents: follow ${REPO}/blob/main/INSTALL_FOR_AGENTS.md`, "",
    "## Skills", "", ...order.map((n) => `- [${show.skills[n].title}](${SITE}skills/${n}/): ${show.skills[n].line}`), "",
    "## Film looks", "", ...looks.map((l) => `- [${l.title}](${SITE}looks/${l.folder}/): ${plain(firstSentence(l.look))}`), "",
    "## Source", "", `- Repository: ${REPO}`, `- Agent install guide: ${REPO}/blob/main/INSTALL_FOR_AGENTS.md`, ""].join("\n");
}

export async function build(out = path.join(root, "_site")) {
  out = path.resolve(out);
  if (out === root || root.startsWith(out + path.sep)) throw new Error(`Refusing to build into ${out}: it holds the repository`);
  const show = JSON.parse(await read(path.join(root, "site", "showcase.json")));
  const skills = await readSkills();
  checkShowcase(show, skills);
  const order = show.stages.flatMap((s) => s.shelves.flatMap((sh) => sh.skills));
  const looks = await readLooks(show.lookGroups);
  const seen = new Set();
  for (const l of looks) {
    if (seen.has(l.folder)) throw new Error(`Two film looks share the folder name ${l.folder}`);
    seen.add(l.folder);
  }

  await fs.rm(out, { recursive: true, force: true });
  const pages = [];
  const write = async (rel, text) => {
    await fs.mkdir(path.dirname(path.join(out, rel)), { recursive: true });
    await fs.writeFile(path.join(out, rel), text);
    if (rel.endsWith(".html")) pages.push(rel);
  };
  const copy = async (from, to) => {
    await fs.mkdir(path.dirname(path.join(out, to)), { recursive: true });
    await fs.copyFile(path.join(root, from), path.join(out, to));
  };

  await write("index.html", home(show, skills, looks));
  for (const name of order) await write(`skills/${name}/index.html`, skillPage(show, skills, order, name));
  for (const l of looks) await write(`looks/${l.folder}/index.html`, lookPage(show, looks, l));
  await write("404.html", notFound(show));
  await write("llms.txt", llms(show, skills, order, looks));
  const urls = ["", ...order.map((n) => `skills/${n}/`), ...looks.map((l) => `looks/${l.folder}/`)];
  await write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join("\n")}\n</urlset>\n`);
  await write("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);

  await copy("site/site.css", "site.css");
  await copy("site/site.js", "site.js");
  await copy(".claude-plugin/icon.png", "img/icon.png");
  await copy("assets/favstash-social-preview-2026.png", "img/social.png");
  for (const f of ["favstash-studio-now.webp", "favstash-studio-reel-review.webp"]) await copy(`assets/studio/${f}`, `img/studio/${f}`);
  for (const tile of new Set(Object.values(show.skills).map((s) => s.tile).filter(Boolean))) await copy(`assets/previews/tiles/${tile}.jpg`, `img/skills/${tile}.jpg`);
  for (const s of Object.values(show.skills)) if (s.reel) await copy(s.reel, s.reel);
  for (const l of looks) if (l.preview) await copy(path.relative(root, path.join(LOOKS, l.group, l.folder, "preview.webp")), `img/looks/${l.folder}.webp`);

  return { out, pages, skills: order.length, looks: looks.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await build(process.argv[2]);
  console.log(`Built ${result.pages.length} pages (${result.skills} skills, ${result.looks} film looks) in ${path.relative(process.cwd(), result.out) || "."}`);
}
