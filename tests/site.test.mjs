import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { SITE, build } from "../site/build.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

async function countFiles(dir, name) {
  let n = 0;
  for (const entry of await fs.readdir(dir, { withFileTypes: true, recursive: true })) if (entry.isFile() && entry.name === name) n += 1;
  return n;
}

test("the Pages site has a page for every skill and film look, and every link on it resolves", async (context) => {
  const out = await fs.mkdtemp(path.join(os.tmpdir(), "favstash-site-"));
  context.after(() => fs.rm(out, { recursive: true, force: true }));
  const result = await build(out);

  assert.equal(result.skills, await countFiles(path.join(root, "skills"), "SKILL.md"));
  assert.equal(result.looks, await countFiles(path.join(root, "skills", "3-styles-animated", "film-styles", "styles"), "STYLE.md"));
  assert.equal(result.pages.length, 1 + result.skills + result.looks + 1);

  const missing = [];
  for (const page of result.pages) {
    const html = await fs.readFile(path.join(out, page), "utf8");
    assert.doesNotMatch(html, /favstash-creator-skills/, `${page} uses the old plugin name`);
    for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      // The 404 page links absolutely, to the site itself.
      const local = link.startsWith(SITE) ? link.slice(SITE.length) : link;
      if (/^[a-z]+:/i.test(local) || local.startsWith("#") || local.startsWith("//")) continue;
      const target = local.split(/[?#]/)[0];
      const base = link.startsWith(SITE) ? out : path.dirname(path.join(out, page));
      let file = path.join(base, target);
      if (target === "" || target.endsWith("/")) file = path.join(file, "index.html");
      try { await fs.access(file); } catch { missing.push(`${page}: ${link}`); }
    }
  }
  assert.deepEqual(missing, []);

  const llms = await fs.readFile(path.join(out, "llms.txt"), "utf8");
  assert.match(llms, /claude plugin install favstash-video-editing-skills@favstash/);
  const sitemap = await fs.readFile(path.join(out, "sitemap.xml"), "utf8");
  assert.equal(sitemap.match(/<loc>/g).length, 1 + result.skills + result.looks);
});

test("the Pages build refuses to write over the repository", async () => {
  await assert.rejects(build(root), /Refusing to build/);
  await assert.rejects(build(path.dirname(path.resolve(root))), /Refusing to build/);
});
