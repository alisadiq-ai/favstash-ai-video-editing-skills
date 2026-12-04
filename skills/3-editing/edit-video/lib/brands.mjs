// Brands: the creator's own rules, styles and channels, kept in `brands/` next to the work.
// `brands/` is the creator's own (usually a private Git repository); the pack never writes
// its rules. Precedence, most specific first: the brand, the brands it extends, `_house`
// (rules shared by every brand), then the pack's skills.
import fs from "node:fs/promises";
import path from "node:path";
import { pathExists, readJson } from "./files.mjs";
import { STUDIO_DIRECTORY } from "./paths.mjs";

export const BRANDS_DIRECTORY = "brands";
export const HOUSE = "_house";
const ID = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const MAX_CHAIN = 6;

export function brandsPath(workspace) {
  return path.join(path.resolve(workspace), BRANDS_DIRECTORY);
}

export function checkBrandId(id) {
  if (typeof id !== "string" || !ID.test(id) || id === HOUSE) {
    throw new Error("A brand id is lowercase letters, digits, dots, dashes or underscores, for example my-channel");
  }
  return id;
}

async function readManifest(file) {
  const value = await readJson(file);
  if (value?.kind !== "brand" || typeof value.id !== "string") throw new Error(`${file} is not a brand manifest`);
  return value;
}

export async function listBrands(workspace) {
  const root = brandsPath(workspace);
  let entries = [];
  try {
    entries = await fs.readdir(root, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const brands = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".") || entry.name === HOUSE) continue;
    const file = path.join(root, entry.name, "studio.json");
    if (!(await pathExists(file))) continue;
    const manifest = await readManifest(file);
    if (manifest.id !== entry.name) throw new Error(`${file}: id "${manifest.id}" must match its folder "${entry.name}"`);
    brands.push(manifest);
  }
  return brands.sort((a, b) => a.id.localeCompare(b.id));
}

export async function readBrand(workspace, id) {
  checkBrandId(id);
  const file = path.join(brandsPath(workspace), id, "studio.json");
  if (!(await pathExists(file))) throw new Error(`No brand "${id}" in ${brandsPath(workspace)}`);
  return readManifest(file);
}

// The brand and the brands it extends, most specific first.
export async function brandChain(workspace, id) {
  const chain = [];
  for (let current = id; current; ) {
    if (chain.some(brand => brand.id === current)) throw new Error(`Brand "${id}" extends itself through "${current}"`);
    if (chain.length >= MAX_CHAIN) throw new Error(`Brand "${id}" extends more than ${MAX_CHAIN} levels`);
    const brand = await readBrand(workspace, current);
    chain.push(brand);
    current = brand.extends;
  }
  return chain;
}

async function existing(paths) {
  const found = [];
  for (const candidate of paths) if (await pathExists(candidate)) found.push(candidate);
  return found;
}

// What an agent reads before working for a brand: files in order (most specific first),
// where saved styles live, and which FavStash login and channels post for it.
export async function brandContext(workspace, id) {
  const root = brandsPath(workspace);
  const house = path.join(root, HOUSE);
  if (!id) {
    const fallback = path.join(path.resolve(workspace), STUDIO_DIRECTORY, "preferences.md");
    return {
      brand: null,
      chain: [],
      read: await existing([path.join(house, "rules.md"), fallback]),
      styles: await existing([path.join(house, "styles"), path.join(path.resolve(workspace), "styles")]),
      favstash: {},
    };
  }
  const chain = await brandChain(workspace, id);
  const folders = chain.map(brand => path.join(root, brand.id));
  const read = await existing([
    ...folders.flatMap(folder => [path.join(folder, "brand.md"), path.join(folder, "lessons.md")]),
    path.join(house, "rules.md"),
    path.join(house, "lessons.md"),
  ]);
  const styles = await existing([
    ...folders.map(folder => path.join(folder, "styles")),
    path.join(house, "styles"),
    path.join(path.resolve(workspace), "styles"),
  ]);
  // The nearest brand that sets a value wins; channels belong to the brand itself only.
  const pick = key => chain.find(brand => brand[key] !== undefined)?.[key];
  const favstash = {};
  for (const brand of [...chain].reverse()) Object.assign(favstash, brand.favstash ?? {});
  favstash.channels = chain[0].favstash?.channels ?? [];
  return {
    brand: id,
    name: chain[0].name,
    chain: chain.map(brand => brand.id),
    read,
    styles,
    defaultStyle: pick("defaultStyle") ?? null,
    references: chain[0].references ?? {},
    favstash,
  };
}

// A saved style by name: the brand's own first, then the brands it extends, `_house`, the workspace.
export async function findStyle(workspace, name, id) {
  const { styles } = await brandContext(workspace, id);
  for (const folder of styles) {
    const candidate = path.join(folder, name);
    if (await pathExists(path.join(candidate, "STYLE.md"))) return candidate;
  }
  return null;
}
