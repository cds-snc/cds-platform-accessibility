// Pure functions used by the scanner and the dashboard build. Covered by test/metrics.test.mjs.

const IMPACT_ORDER = ["critical", "serious", "moderate", "minor"];

export function round1(n) {
  return Math.round(n * 10) / 10;
}

export function mean(values) {
  const nums = values.filter((v) => typeof v === "number" && !Number.isNaN(v));
  if (nums.length === 0) return null;
  return round1(nums.reduce((a, b) => a + b, 0) / nums.length);
}

// "wcag143" -> "1.4.3", "wcag1410" -> "1.4.10". Level tags such as "wcag2aa" are ignored.
export function wcagCriteria(tags = []) {
  return tags
    .map((t) => /^wcag(\d)(\d)(\d+)$/.exec(t))
    .filter(Boolean)
    .map((m) => `${m[1]}.${m[2]}.${m[3]}`);
}

// Headline score: % of applicable WCAG A/AA axe rules that pass on the page.
export function axeRuleScore(passCount, violationCount) {
  const applicable = passCount + violationCount;
  if (applicable === 0) return null;
  return round1((passCount / applicable) * 100);
}

export function summarizeAxeResults(results) {
  const violations = results.violations.map((v) => ({
    id: v.id,
    impact: v.impact ?? "minor",
    help: v.help,
    helpUrl: v.helpUrl,
    wcag: wcagCriteria(v.tags),
    nodes: v.nodes.length,
    targets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
  }));
  return {
    engineVersion: results.testEngine?.version,
    passes: results.passes.length,
    incomplete: results.incomplete.length,
    violationCount: violations.length,
    score: axeRuleScore(results.passes.length, violations.length),
    violations,
  };
}

export function statusFor(score, thresholds) {
  if (score === null || score === undefined) return "no-data";
  if (score >= thresholds.onTrack) return "on-track";
  if (score >= thresholds.needsWork) return "needs-work";
  return "at-risk";
}

export function impactCounts(violations) {
  const counts = Object.fromEntries(IMPACT_ORDER.map((i) => [i, 0]));
  for (const v of violations) counts[v.impact] = (counts[v.impact] ?? 0) + 1;
  return counts;
}

export function summarizeProduct(productScan) {
  const pages = productScan?.pages ?? [];
  const ok = pages.filter((p) => p.status === "ok");
  const byStatus = (s) => pages.filter((p) => p.status === s).length;

  const rules = new Map();
  for (const page of ok) {
    for (const v of page.axe?.violations ?? []) {
      const entry = rules.get(v.id) ?? { ...v, pages: [], nodes: 0 };
      entry.pages.push({ name: page.name, url: page.url });
      entry.nodes += v.nodes;
      rules.set(v.id, entry);
    }
  }
  const topViolations = [...rules.values()].sort(
    (a, b) =>
      IMPACT_ORDER.indexOf(a.impact) - IMPACT_ORDER.indexOf(b.impact) ||
      b.pages.length - a.pages.length ||
      b.nodes - a.nodes,
  );

  return {
    axeScore: mean(ok.map((p) => p.axe?.score)),
    lighthouseScore: mean(ok.map((p) => p.lighthouse?.score)),
    pagesTotal: pages.length,
    pagesScanned: ok.length,
    publicScanned: ok.filter((p) => !p.auth).length,
    authScanned: ok.filter((p) => p.auth).length,
    pagesAuthRequired: byStatus("auth-required"),
    pagesSkipped: byStatus("skipped"),
    pagesError: byStatus("error"),
    violationsByImpact: impactCounts(topViolations),
    topViolations,
  };
}

// Products tied for the highest automated score (empty if fewer than two products have a score).
export function highestScoring(scores) {
  const scored = Object.entries(scores).filter(([, s]) => typeof s === "number");
  if (scored.length < 2) return { ids: [], score: null };
  const score = Math.max(...scored.map(([, s]) => s));
  return { ids: scored.filter(([, s]) => s === score).map(([id]) => id), score };
}

// Government of Canada fiscal year starts April 1. Q1 = Apr-Jun ... Q4 = Jan-Mar.
export function fiscalQuarter(date) {
  const d = new Date(date);
  const month = d.getUTCMonth();
  const year = d.getUTCFullYear();
  const fyStart = month >= 3 ? year : year - 1;
  const q = Math.floor(((month - 3 + 12) % 12) / 3) + 1;
  const startMonth = 3 + (q - 1) * 3;
  const start = new Date(Date.UTC(fyStart, startMonth, 1));
  const end = new Date(Date.UTC(fyStart, startMonth + 3, 1));
  return { fy: fyStart, q, start, end, key: `${fyStart}-Q${q}` };
}

export function recentQuarters(now, count) {
  const quarters = [];
  let cursor = fiscalQuarter(now);
  for (let i = 0; i < count; i++) {
    quarters.unshift(cursor);
    cursor = fiscalQuarter(new Date(cursor.start.getTime() - 1));
  }
  return quarters;
}

function openAt(issue, instant) {
  const created = new Date(issue.createdAt);
  const closed = issue.closedAt ? new Date(issue.closedAt) : null;
  return created < instant && (!closed || closed >= instant);
}

export function issueMetrics(issues, now = new Date(), quarterCount = 4) {
  const current = fiscalQuarter(now);
  const inCurrent = (iso) => iso && new Date(iso) >= current.start && new Date(iso) < current.end;
  const quarters = recentQuarters(now, quarterCount).map((q) => {
    const instant = q.key === current.key ? new Date(now) : q.end;
    return {
      key: q.key,
      fy: q.fy,
      q: q.q,
      open: issues.filter((i) => openAt(i, instant)).length,
      opened: issues.filter((i) => new Date(i.createdAt) >= q.start && new Date(i.createdAt) < q.end).length,
      resolved: issues.filter(
        (i) => i.closedAt && new Date(i.closedAt) >= q.start && new Date(i.closedAt) < q.end,
      ).length,
    };
  });
  return {
    open: issues.filter((i) => i.state === "open").length,
    openedThisQuarter: issues.filter((i) => inCurrent(i.createdAt)).length,
    resolvedThisQuarter: issues.filter((i) => i.state === "closed" && inCurrent(i.closedAt)).length,
    quarters,
  };
}

// Public-only scans (e.g. the scheduled GitHub Action) skip signed-in pages. Fill them in from the
// most recent full scan of each product, keeping the date each carried page was actually scanned.
export function withCarriedAuthPages(scans, productIds) {
  const lastAuthPages = {};
  return scans.map((scan) => {
    if (!scan.config?.publicOnly) {
      for (const id of productIds) {
        const pages = scan.products?.[id]?.pages;
        if (pages) lastAuthPages[id] = pages.filter((p) => p.auth).map((p) => ({ ...p, scannedAt: scan.scannedAt }));
      }
      return scan;
    }
    const products = Object.fromEntries(
      Object.entries(scan.products ?? {}).map(([id, product]) => [
        id,
        { ...product, pages: [...product.pages, ...(lastAuthPages[id] ?? [])] },
      ]),
    );
    return { ...scan, products };
  });
}

// Score history per product. Products missing from a scan carry forward their last known score.
export function buildTrend(scans, productIds) {
  const last = {};
  return scans.map((scan) => {
    for (const id of productIds) {
      if (scan.products?.[id]) {
        const score = summarizeProduct(scan.products[id]).axeScore;
        if (score !== null) last[id] = score;
      }
    }
    const scores = Object.fromEntries(productIds.map((id) => [id, last[id] ?? null]));
    return { date: scan.scannedAt, scores, overall: mean(Object.values(scores)) };
  });
}

// For each product, the most recent scan that included it.
export function latestProductScans(scans, productIds) {
  const latest = {};
  for (const scan of scans) {
    for (const id of productIds) {
      if (scan.products?.[id]) latest[id] = { ...scan.products[id], scannedAt: scan.scannedAt };
    }
  }
  return latest;
}

// Rules violated in more than one product: candidates for fixes at the design-system level.
export function sharedViolations(summaries) {
  const map = new Map();
  for (const [productId, summary] of Object.entries(summaries)) {
    for (const v of summary.topViolations) {
      const entry = map.get(v.id) ?? { id: v.id, help: v.help, helpUrl: v.helpUrl, impact: v.impact, wcag: v.wcag, products: [] };
      entry.products.push(productId);
      map.set(v.id, entry);
    }
  }
  return [...map.values()]
    .filter((e) => e.products.length > 1)
    .sort((a, b) => b.products.length - a.products.length || IMPACT_ORDER.indexOf(a.impact) - IMPACT_ORDER.indexOf(b.impact));
}
