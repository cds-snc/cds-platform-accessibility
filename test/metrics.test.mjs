import { test } from "node:test";
import assert from "node:assert/strict";
import {
  axeRuleScore,
  buildTrend,
  fiscalQuarter,
  highestScoring,
  issueMetrics,
  sharedViolations,
  statusFor,
  summarizeProduct,
  wcagCriteria,
  withCarriedAuthPages,
} from "../scripts/lib/metrics.mjs";
import { cleanTitle, isSitemapIndex, parseLocs, samplePages, sitemapPages } from "../scripts/lib/sitemap.mjs";
import { redactTargets, resolvePageUrl } from "../scripts/lib/config.mjs";
import { formatPct, quarterLabel } from "../scripts/lib/i18n.mjs";

const page = (name, score, violations = [], extra = {}) => ({
  name,
  status: "ok",
  auth: false,
  axe: { score, violations },
  lighthouse: { score: 90 },
  ...extra,
});
const violation = (id, impact, nodes = 1) => ({ id, impact, help: id, helpUrl: "#", wcag: ["1.4.3"], nodes });

test("axeRuleScore is the % of applicable rules passing", () => {
  assert.equal(axeRuleScore(30, 0), 100);
  assert.equal(axeRuleScore(27, 3), 90);
  assert.equal(axeRuleScore(2, 1), 66.7);
  assert.equal(axeRuleScore(0, 0), null);
});

test("wcagCriteria maps axe tags to success criteria", () => {
  assert.deepEqual(wcagCriteria(["wcag2aa", "wcag143", "wcag1410", "cat.color"]), ["1.4.3", "1.4.10"]);
});

test("statusFor uses thresholds", () => {
  const th = { onTrack: 95, needsWork: 85 };
  assert.equal(statusFor(95, th), "on-track");
  assert.equal(statusFor(90, th), "needs-work");
  assert.equal(statusFor(84.9, th), "at-risk");
  assert.equal(statusFor(null, th), "no-data");
});

test("summarizeProduct averages scanned pages and aggregates rules", () => {
  const s = summarizeProduct({
    pages: [
      page("A", 100),
      page("B", 90, [violation("color-contrast", "serious", 4)]),
      page("C", 80, [violation("color-contrast", "serious", 2), violation("label", "critical")]),
      { name: "D", status: "auth-required", auth: true },
      { name: "E", status: "skipped", auth: true },
    ],
  });
  assert.equal(s.axeScore, 90);
  assert.equal(s.pagesScanned, 3);
  assert.equal(s.pagesTotal, 5);
  assert.equal(s.pagesAuthRequired, 1);
  assert.equal(s.pagesSkipped, 1);
  assert.deepEqual(s.violationsByImpact, { critical: 1, serious: 1, moderate: 0, minor: 0 });
  assert.equal(s.topViolations[0].id, "label");
  assert.deepEqual(s.topViolations[1].pages.map((p) => p.name), ["B", "C"]);
  assert.equal(s.topViolations[1].nodes, 6);
});

test("summarizeProduct handles a product with no scan", () => {
  const s = summarizeProduct(undefined);
  assert.equal(s.axeScore, null);
  assert.equal(s.pagesTotal, 0);
});

test("fiscalQuarter follows the GC fiscal year (Q1 = Apr-Jun)", () => {
  assert.equal(fiscalQuarter("2026-11-26T00:00:00Z").key, "2026-Q3");
  assert.equal(fiscalQuarter("2026-04-01T00:00:00Z").key, "2026-Q1");
  assert.equal(fiscalQuarter("2027-03-31T12:00:00Z").key, "2026-Q4");
  assert.equal(fiscalQuarter("2026-03-31T12:00:00Z").key, "2025-Q4");
});

test("issueMetrics counts open, resolved this quarter and quarterly history", () => {
  const issues = [
    { state: "open", createdAt: "2026-01-10T00:00:00Z", closedAt: null },
    { state: "closed", createdAt: "2026-05-01T00:00:00Z", closedAt: "2026-10-15T00:00:00Z" },
    { state: "closed", createdAt: "2026-07-01T00:00:00Z", closedAt: "2026-08-01T00:00:00Z" },
    { state: "open", createdAt: "2026-11-01T00:00:00Z", closedAt: null },
  ];
  const m = issueMetrics(issues, new Date("2026-11-26T00:00:00Z"));
  assert.equal(m.open, 2);
  assert.equal(m.resolvedThisQuarter, 1);
  assert.equal(m.openedThisQuarter, 1);
  assert.deepEqual(
    m.quarters.map((q) => [q.key, q.opened, q.resolved, q.open]),
    [
      ["2025-Q4", 1, 0, 1],
      ["2026-Q1", 1, 0, 2],
      ["2026-Q2", 1, 1, 2],
      ["2026-Q3", 1, 1, 2],
    ],
  );
});

test("buildTrend carries forward products missing from a scan", () => {
  const scans = [
    { scannedAt: "2026-10-01", products: { a: { pages: [page("x", 80)] }, b: { pages: [page("y", 100)] } } },
    { scannedAt: "2026-11-01", products: { a: { pages: [page("x", 90)] } } },
  ];
  const t = buildTrend(scans, ["a", "b"]);
  assert.deepEqual(t[1].scores, { a: 90, b: 100 });
  assert.equal(t[1].overall, 95);
});

test("withCarriedAuthPages fills public-only scans with the last full scan's signed-in pages", () => {
  const authPage = page("signed-in", 70, [], { auth: true });
  const scans = withCarriedAuthPages(
    [
      { scannedAt: "2026-10-01", config: { publicOnly: false }, products: { a: { pages: [page("x", 80), authPage] } } },
      { scannedAt: "2026-11-01", config: { publicOnly: true }, products: { a: { pages: [page("x", 90)] }, b: { pages: [page("y", 100)] } } },
    ],
    ["a", "b"],
  );
  assert.equal(scans[0].products.a.pages[1].scannedAt, undefined);
  assert.deepEqual(scans[1].products.a.pages.map((p) => [p.name, p.scannedAt]), [["x", undefined], ["signed-in", "2026-10-01"]]);
  assert.deepEqual(scans[1].products.b.pages.map((p) => p.name), ["y"]);
  assert.equal(buildTrend(scans, ["a"])[1].scores.a, 80);
});

test("sharedViolations finds rules failing in more than one product", () => {
  const shared = sharedViolations({
    a: { topViolations: [violation("color-contrast", "serious"), violation("label", "critical")] },
    b: { topViolations: [violation("color-contrast", "serious")] },
  });
  assert.deepEqual(shared.map((s) => [s.id, s.products]), [["color-contrast", ["a", "b"]]]);
});

test("resolvePageUrl substitutes configured IDs and reports missing ones", () => {
  assert.deepEqual(resolvePageUrl("https://x/{a}/y/{b}", { a: "1" }), { url: "https://x/1/y/{b}", missing: ["b"] });
});

test("highestScoring returns every product tied for the top score", () => {
  assert.deepEqual(highestScoring({ a: 99.4, b: 100, c: 100 }), { ids: ["b", "c"], score: 100 });
  assert.deepEqual(highestScoring({ a: 90, b: null }), { ids: [], score: null });
});

test("sitemap parsing keeps /en/ and /fr/ pages, applies exclusions and per-language hosts", () => {
  const xml = `<urlset><url><loc>https://ds.ca/</loc></url><url><loc>https://ds.ca/en/</loc></url>
    <url><loc>https://ds.ca/en/components/button/code/</loc></url><url><loc>https://ds.ca/en/components/1.6.0/alert/</loc></url>
    <url><loc>https://ds.ca/fr/composants/bouton/</loc></url><url><loc>https://ds.ca/en/</loc></url></urlset>`;
  assert.equal(isSitemapIndex(xml), false);
  assert.equal(isSitemapIndex("<sitemapindex><sitemap><loc>x</loc></sitemap></sitemapindex>"), true);
  const pages = sitemapPages(parseLocs(xml), { exclude: ["/\\d+\\.\\d+\\.\\d+/"], hostByLang: { fr: "sd.ca" } });
  assert.deepEqual(
    pages.map((p) => [p.name, p.url, p.lang]),
    [
      ["home", "https://ds.ca/en/", "en"],
      ["components/button/code", "https://ds.ca/en/components/button/code/", "en"],
      ["composants/bouton", "https://sd.ca/fr/composants/bouton/", "fr"],
    ],
  );
});

test("samplePages is deterministic, balanced across languages and keeps sitemap order", () => {
  const pages = Array.from({ length: 40 }, (_, i) => ({ url: `u${i}`, lang: i % 2 ? "fr" : "en" }));
  const a = samplePages(pages, 6, "seed");
  assert.deepEqual(a, samplePages(pages, 6, "seed"));
  assert.equal(a.length, 6);
  assert.equal(a.filter((p) => p.lang === "en").length, 3);
  assert.deepEqual(a, [...a].sort((x, y) => pages.indexOf(x) - pages.indexOf(y)));
  assert.equal(samplePages(pages.slice(0, 3), 6, "seed").length, 3);
});

test("cleanTitle strips the site suffix", () => {
  assert.equal(cleanTitle("Button - Code | GC Design System", " | GC Design System"), "Button - Code");
  assert.equal(cleanTitle("", " | X"), null);
});

test("formatting is locale aware", () => {
  assert.equal(formatPct(92.5, "en"), "92.5%");
  assert.equal(formatPct(92.5, "fr"), "92,5\u00a0%");
  assert.equal(quarterLabel({ fy: 2026, q: 3 }, "en"), "Q3 2026–27 (Oct–Dec)");
  assert.equal(quarterLabel({ fy: 2026, q: 4 }, "fr"), "T4 2026-2027 (janv.–mars)");
});

test("redactTargets replaces signed-in IDs with placeholders", () => {
  const targets = { notifyServiceId: "11111111-2222-3333-4444-555555555555", formsFormId: "0000" };
  const data = { url: "https://example.ca/services/11111111-2222-3333-4444-555555555555/form-builder/0000" };
  assert.deepEqual(redactTargets(data, targets), {
    url: "https://example.ca/services/{notifyServiceId}/form-builder/0000",
  });
});
