import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePractices, parsePracticeStatus } from "../scripts/lib/practices.mjs";
import { formatMonthYear } from "../scripts/lib/i18n.mjs";

test("parsePracticeStatus handles yes/no/unknown/dates", () => {
  assert.deepEqual(parsePracticeStatus("yes"), { kind: "yes" });
  assert.deepEqual(parsePracticeStatus("no"), { kind: "no" });
  assert.deepEqual(parsePracticeStatus("unknown"), { kind: "unknown" });
  assert.deepEqual(parsePracticeStatus(undefined), { kind: "unknown" });
  assert.deepEqual(parsePracticeStatus("2026-08"), { kind: "date", date: "2026-08" });
  assert.deepEqual(parsePracticeStatus("2026-08-15"), { kind: "date", date: "2026-08-15" });
  for (const bad of ["Yes", "2026-13", "2026-8", "Aug 2026", true]) {
    assert.throws(() => parsePracticeStatus(bad), /Invalid delivery practice status/);
  }
});

test("normalizePractices fills missing products and validates ids", () => {
  const out = normalizePractices(
    [
      { id: "a", status: { forms: "yes" } },
      { id: "g", practices: [{ id: "b", status: { notify: "2026-04" } }] },
    ],
    ["forms", "notify"],
  );
  assert.deepEqual(out[0].status, { forms: { kind: "yes" }, notify: { kind: "unknown" } });
  assert.deepEqual(out[1].practices[0].status.notify, { kind: "date", date: "2026-04" });
  assert.throws(() => normalizePractices([{ id: "a", status: { nope: "yes" } }], ["forms"]), /Unknown product "nope"/);
  assert.throws(() => normalizePractices([{ id: "g", status: {}, practices: [] }], ["forms"]), /can't have its own status/);
});

test("formatMonthYear is timezone-safe and bilingual", () => {
  assert.equal(formatMonthYear("2026-08", "en"), "August 2026");
  assert.equal(formatMonthYear("2026-04-01", "fr"), "avril 2026");
  assert.equal(formatMonthYear("2026-01", "en"), "January 2026");
});
