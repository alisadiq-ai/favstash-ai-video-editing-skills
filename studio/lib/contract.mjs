import fs from "node:fs/promises";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";

export const VERSION = "favstash-studio/0.1";
export const MANIFEST = "studio.json";
export const LOG = "studio.log.ndjson";
const kinds = ["workspace", "brand", "project", "reel"];
const schemas = new Map(kinds.map(kind => [
  kind, JSON.parse(readFileSync(new URL(`../schema/${kind}.schema.json`, import.meta.url), "utf8")),
]));
export const stages = schemas.get("reel").properties.stage.enum;
export const events = ["created", "stage", "progress", "version", "approved", "scheduled", "posted", "note"];

function issues(rule, value, label) {
  if (rule.anyOf) return rule.anyOf.some(option => !issues(option, value, label).length) ? [] : [label];
  const checks = {
    object: () => value !== null && typeof value === "object" && !Array.isArray(value),
    array: () => Array.isArray(value),
    string: () => typeof value === "string",
    number: () => Number.isFinite(value),
    integer: () => Number.isInteger(value),
    null: () => value === null,
  };
  if (rule.type && !checks[rule.type]()) return [label];
  if (("const" in rule && value !== rule.const) || (rule.enum && !rule.enum.includes(value))) return [label];
  if ((rule.type === "number" || rule.type === "integer") && (value < rule.minimum || value > rule.maximum)) return [label];
  if (rule.type === "string" && (value.length < rule.minLength || (rule.pattern && !new RegExp(rule.pattern).test(value)))) return [label];
  if (rule.format === "date-time" && (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/i.test(value) || !Number.isFinite(Date.parse(value)))) return [label];
  if (rule.type === "array") return value.length < rule.minItems ? [label] : value.flatMap((item, index) => issues(rule.items, item, `${label}[${index}]`));
  if (rule.type !== "object") return [];
  const missing = rule.required.filter(key => !Object.hasOwn(value, key)).map(key => `${label}.${key}`);
  return missing.concat(Object.entries(rule.properties).flatMap(([key, child]) =>
    Object.hasOwn(value, key) ? issues(child, value[key], `${label}.${key}`) : []));
}

export function validate(value) {
  const schema = schemas.get(value?.kind);
  return schema ? issues(schema, value, "$") : ["$.kind"];
}

export function manifest(value) {
  const errors = validate(value);
  if (errors.length) throw new Error(`Invalid studio.json fields: ${errors.join(", ")}`);
  return value;
}

export function isWithin(parent, file) {
  const relative = path.relative(parent, file);
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

export async function atomicManifest(file, value, { create = false } = {}) {
  const data = JSON.stringify(manifest(value), null, 2) + "\n";
  const temporary = path.join(path.dirname(file), `.${MANIFEST}.${randomUUID()}.tmp`);
  try {
    await fs.writeFile(temporary, data, { flag: "wx", mode: 0o600 });
    if (create) await fs.link(temporary, file);
    else await fs.rename(temporary, file);
  } finally {
    await fs.rm(temporary, { force: true });
  }
}
