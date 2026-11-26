// Scans configured pages with axe-core (via Playwright) and Lighthouse, writing data/scans/<timestamp>.json.
//
// Usage: npm run scan -- [--product=notify] [--public-only] [--no-lighthouse] [--concurrency=4]
//
// Products with a `sitemap` in config/products.json also scan every page found in their sitemap.
// Public pages are scanned in parallel (--concurrency browsers). Signed-in pages are always
// scanned one at a time so production services see light traffic from a single session.
//
// Safety: the scanner only navigates with page.goto(). It never clicks, types or submits, so it
// cannot send messages, publish forms or change settings in production.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import lighthouse from "lighthouse";
import desktopConfig from "lighthouse/core/config/desktop-config.js";
import {
  AUTH_STATE_PATH,
  ROOT,
  SCANS_DIR,
  loadConfig,
  loadTargets,
  readJson,
  redactTargets,
  resolvePageUrl,
  writeJson,
} from "./lib/config.mjs";
import { summarizeAxeResults, summarizeProduct } from "./lib/metrics.mjs";
import { cleanTitle, resolveProductPages } from "./lib/sitemap.mjs";

const args = new Set(process.argv.slice(2));
const argValue = (name) => [...args].find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const productFilter = argValue("product");
const publicOnly = args.has("--public-only");
const runLighthouse = !args.has("--no-lighthouse");
const concurrency = Math.max(1, Number.parseInt(argValue("concurrency") ?? "4", 10) || 1);

const NAV_TIMEOUT_MS = 45_000;
const SETTLE_TIMEOUT_MS = 8_000;
const ACCEPT_LANGUAGE = { en: "en-CA,en;q=0.9", fr: "fr-CA,fr;q=0.9" };

const config = loadConfig();
const targets = loadTargets();
const products = config.products.filter((p) => !productFilter || p.id === productFilter);
if (products.length === 0) {
  console.error(`No product matches "${productFilter}". Options: ${config.products.map((p) => p.id).join(", ")}`);
  process.exit(1);
}

const pagesByProductId = {};
for (const product of products) {
  try {
    pagesByProductId[product.id] = await resolveProductPages(product);
    if (product.sitemap) {
      console.log(`${product.name.en}: ${pagesByProductId[product.id].length} pages (sitemap ${product.sitemap.url})`);
    }
  } catch (err) {
    console.warn(`⚠ ${product.name.en}: could not read sitemap (${err.message}). Scanning configured pages only.`);
    pagesByProductId[product.id] = product.pages;
  }
}

const authState = readJson(AUTH_STATE_PATH, null);
if (!publicOnly && !authState && products.some((p) => p.pages.some((pg) => pg.auth))) {
  console.warn("⚠ No saved login (.auth/state.json). Authenticated pages will be marked 'auth-required'. Run `npm run login` first.");
}

async function launch(port, cookies) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "a11y-observatory-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: true,
    viewport: { width: 1350, height: 940 },
    args: [`--remote-debugging-port=${port}`],
  });
  if (cookies?.length) await context.addCookies(cookies);
  return {
    context,
    port,
    async close() {
      await context.close();
      fs.rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}

function isLoginRedirect(product, finalUrl) {
  return Boolean(product.loginPathPattern) && new URL(finalUrl).pathname.includes(product.loginPathPattern);
}

async function runAxe(browser, product, page, url) {
  const tab = await browser.context.newPage();
  try {
    await tab.setExtraHTTPHeaders({ "Accept-Language": ACCEPT_LANGUAGE[page.lang] ?? ACCEPT_LANGUAGE.en });
    const response = await tab.goto(url, { waitUntil: "load", timeout: NAV_TIMEOUT_MS });
    // Some pages hold connections open (e.g. event streams), so networkidle is best effort only.
    await tab.waitForLoadState("networkidle", { timeout: SETTLE_TIMEOUT_MS }).catch(() => {});
    const finalUrl = tab.url();
    const httpStatus = response?.status() ?? null;

    if (page.auth && isLoginRedirect(product, finalUrl)) {
      return { status: "auth-required", finalUrl, httpStatus };
    }
    if (httpStatus && httpStatus >= 400) {
      return { status: "error", finalUrl, httpStatus, error: `HTTP ${httpStatus}` };
    }
    const results = await new AxeBuilder({ page: tab }).withTags(config.axeTags).analyze();
    return { status: "ok", finalUrl, httpStatus, title: await tab.title(), axe: summarizeAxeResults(results) };
  } finally {
    await tab.close();
  }
}

// Lighthouse uses process-wide performance marks, so only one run can be in flight at a time.
let lighthouseQueue = Promise.resolve();
function runLighthouseFor(browser, page, url) {
  const run = lighthouseQueue.then(() => runLighthouseOnce(browser, page, url));
  lighthouseQueue = run.catch(() => {});
  return run;
}

async function runLighthouseOnce(browser, page, url) {
  const result = await lighthouse(
    url,
    {
      port: browser.port,
      output: "json",
      logLevel: "error",
      onlyCategories: ["accessibility"],
      disableStorageReset: true,
      extraHeaders: { "Accept-Language": ACCEPT_LANGUAGE[page.lang] ?? ACCEPT_LANGUAGE.en },
    },
    desktopConfig,
  );
  const lhr = result.lhr;
  if (lhr.runtimeError) throw new Error(lhr.runtimeError.message);
  const category = lhr.categories.accessibility;
  const failing = category.auditRefs
    .filter((ref) => ref.weight > 0 && lhr.audits[ref.id]?.score === 0)
    .map((ref) => ({ id: ref.id, title: lhr.audits[ref.id].title }));
  return { version: lhr.lighthouseVersion, score: Math.round(category.score * 100), failing };
}

async function scanPage(browser, product, page) {
  const { url, missing } = resolvePageUrl(page.url, targets);
  const base = { name: page.name, url, lang: page.lang, auth: Boolean(page.auth) };
  if (missing.length) {
    return { ...base, status: "skipped", reason: `Not configured: ${missing.join(", ")}. Run \`npm run login\`.` };
  }
  // "0000" is the GC Forms builder's ID for a new, unsaved form.
  if (page.requiresSavedForm && targets.formsFormId === "0000") {
    return { ...base, status: "skipped", reason: "Needs a saved form (formsFormId is 0000). Run `npm run login`." };
  }
  try {
    const axeResult = await runAxe(browser, product, page, url);
    const entry = { ...base, ...axeResult };
    if (page.fromSitemap) entry.name = cleanTitle(entry.title, product.sitemap?.titleSuffix) ?? page.name;
    // Signed-in page titles include test service and template names, which shouldn't be published.
    if (page.auth) delete entry.title;
    if (entry.status === "ok" && runLighthouse) {
      try {
        entry.lighthouse = await runLighthouseFor(browser, page, url);
      } catch (err) {
        entry.lighthouse = { error: err.message };
      }
    }
    return entry;
  } catch (err) {
    return { ...base, status: "error", error: err.message.split("\n")[0] };
  }
}

function describe(entry) {
  if (entry.status !== "ok") return `${entry.status}${entry.reason || entry.error ? ` (${entry.reason ?? entry.error})` : ""}`;
  const lh = entry.lighthouse?.score ?? (entry.lighthouse?.error ? "err" : "-");
  return `axe ${entry.axe.score}% (${entry.axe.violationCount} rules failing), lighthouse ${lh}`;
}

async function scanGroup(label, pagesByProduct, cookies, basePort, workers) {
  const queue = pagesByProduct.flatMap(({ product, pages }) => pages.map((page) => ({ product, page })));
  if (queue.length === 0) return;
  const total = queue.length;
  workers = Math.min(workers, total);
  console.log(`\n▶ ${label} (${total} pages, ${workers} browser${workers > 1 ? "s" : ""})`);
  let done = 0;
  const worker = async (i) => {
    const browser = await launch(basePort + i, cookies);
    try {
      for (let job = queue.shift(); job; job = queue.shift()) {
        const entry = await scanPage(browser, job.product, job.page);
        output.products[job.product.id].pages.push(entry);
        console.log(`  ${++done}/${total} [${job.product.id}] ${entry.name}: ${describe(entry)}`);
      }
    } finally {
      await browser.close();
    }
  };
  await Promise.all(Array.from({ length: workers }, (_, i) => worker(i)));
}

const startedAt = new Date();
const output = {
  scannedAt: startedAt.toISOString(),
  tools: {},
  config: { axeTags: config.axeTags, lighthouse: runLighthouse, publicOnly },
  products: Object.fromEntries(products.map((p) => [p.id, { pages: [] }])),
};

await scanGroup(
  "Public pages (signed out)",
  products.map((product) => ({ product, pages: pagesByProductId[product.id].filter((p) => !p.auth) })),
  [],
  9333,
  concurrency,
);

if (!publicOnly) {
  await scanGroup(
    "Authenticated pages (saved session)",
    products.map((product) => ({ product, pages: pagesByProductId[product.id].filter((p) => p.auth) })),
    authState?.cookies ?? [],
    9433,
    1,
  );
}

// Keep page order identical to the config/sitemap regardless of scan grouping and parallelism.
for (const product of products) {
  const order = pagesByProductId[product.id].map((p) => resolvePageUrl(p.url, targets).url);
  output.products[product.id].pages.sort((a, b) => order.indexOf(a.url) - order.indexOf(b.url));
}

const anyPage = Object.values(output.products).flatMap((p) => p.pages);
output.tools.axe = anyPage.find((p) => p.axe)?.axe.engineVersion ?? null;
output.tools.lighthouse = anyPage.find((p) => p.lighthouse?.version)?.lighthouse.version ?? null;

const file = path.join(SCANS_DIR, `${startedAt.toISOString().replace(/[:.]/g, "-")}.json`);
writeJson(file, redactTargets(output, targets));

console.log("\nSummary");
for (const product of products) {
  const s = summarizeProduct(output.products[product.id]);
  console.log(
    `  ${product.name.en}: axe ${s.axeScore ?? "n/a"}% · lighthouse ${s.lighthouseScore ?? "n/a"} · ` +
      `${s.pagesScanned}/${s.pagesTotal} pages scanned` +
      (s.pagesAuthRequired ? ` · ${s.pagesAuthRequired} need login` : "") +
      (s.pagesSkipped ? ` · ${s.pagesSkipped} skipped` : "") +
      (s.pagesError ? ` · ${s.pagesError} errors` : ""),
  );
}
console.log(`\nSaved ${path.relative(ROOT, file)}. Run \`npm run build\` to update the dashboard.`);
