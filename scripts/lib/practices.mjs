// Delivery practices matrix (config/delivery-practices.json): parsing and validation.
//
// Each practice has a status per product:
//   "yes"      practiced and evidenced
//   "no"       not practiced or not applicable
//   "unknown"  not yet assessed (also used when a product is missing)
//   "YYYY-MM" or "YYYY-MM-DD"  date of the most recent occurrence (e.g. Fable testing, audits)

import path from "node:path";
import { ROOT, readJson } from "./config.mjs";

export const PRACTICES_PATH = path.join(ROOT, "config/delivery-practices.json");

const DATE_RE = /^(\d{4})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/;

export function parsePracticeStatus(value) {
  if (value === undefined || value === null || value === "unknown") return { kind: "unknown" };
  if (value === "yes" || value === "no") return { kind: value };
  if (typeof value === "string" && DATE_RE.test(value)) return { kind: "date", date: value };
  throw new Error(`Invalid delivery practice status: ${JSON.stringify(value)}`);
}

// Returns the practices with every status parsed. Throws on unknown statuses or product ids
// so typos in the config fail the build instead of showing the wrong thing.
export function normalizePractices(practices, productIds) {
  const known = new Set(productIds);
  const statusesFor = (item) => {
    for (const id of Object.keys(item.status ?? {})) {
      if (!known.has(id)) throw new Error(`Unknown product "${id}" in delivery practice "${item.id}"`);
    }
    return Object.fromEntries(productIds.map((id) => [id, parsePracticeStatus(item.status?.[id])]));
  };
  return practices.map((item) => {
    if (item.practices) {
      if (item.status) throw new Error(`Delivery practice group "${item.id}" can't have its own status`);
      return { ...item, practices: item.practices.map((p) => ({ ...p, status: statusesFor(p) })) };
    }
    return { ...item, status: statusesFor(item) };
  });
}

export function loadPractices(productIds) {
  return normalizePractices(readJson(PRACTICES_PATH, { practices: [] }).practices, productIds);
}
