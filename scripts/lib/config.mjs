import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const CONFIG_PATH = path.join(ROOT, "config/products.json");
export const AUTH_DIR = path.join(ROOT, ".auth");
export const AUTH_STATE_PATH = path.join(AUTH_DIR, "state.json");
export const TARGETS_PATH = path.join(AUTH_DIR, "targets.json");
export const SCANS_DIR = path.join(ROOT, "data/scans");
export const GITHUB_PATH = path.join(ROOT, "data/github-issues.json");
export const DIST_DIR = path.join(ROOT, "dist");

export function readJson(file, fallback = undefined) {
  if (!fs.existsSync(file)) {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing file: ${path.relative(ROOT, file)}`);
  }
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}

export function loadConfig() {
  return readJson(CONFIG_PATH);
}

const TARGET_ENV = {
  notifyServiceId: "NOTIFY_SERVICE_ID",
  notifyTemplateId: "NOTIFY_TEMPLATE_ID",
  formsFormId: "FORMS_FORM_ID",
};

// Placeholder IDs used in authenticated page URLs. Env vars override .auth/targets.json.
export function loadTargets() {
  const targets = readJson(TARGETS_PATH, {});
  for (const [key, envName] of Object.entries(TARGET_ENV)) {
    if (process.env[envName]) targets[key] = process.env[envName];
  }
  return targets;
}

export function resolvePageUrl(url, targets) {
  const missing = [];
  const resolved = url.replace(/\{(\w+)\}/g, (_, key) => {
    if (!targets[key]) {
      missing.push(key);
      return `{${key}}`;
    }
    return encodeURIComponent(targets[key]);
  });
  return { url: resolved, missing };
}

// Scan files are published, so swap the signed-in service/template/form IDs back to their
// {placeholders}. Short values such as the unsaved-form ID "0000" are left alone.
export function redactTargets(data, targets) {
  let json = JSON.stringify(data);
  for (const [key, value] of Object.entries(targets ?? {})) {
    if (typeof value !== "string" || value.length < 8) continue;
    for (const form of new Set([value, encodeURIComponent(value)])) json = json.split(form).join(`{${key}}`);
  }
  return JSON.parse(json);
}

export function listScanFiles() {
  if (!fs.existsSync(SCANS_DIR)) return [];
  return fs
    .readdirSync(SCANS_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => path.join(SCANS_DIR, f));
}
