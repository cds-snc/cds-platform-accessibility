// Dogfooding: runs axe-core (WCAG 2.2 AA) against every page of the built dashboard.
// Exits non-zero if any violations are found. Usage: npm run test:a11y

import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import { DIST_DIR, loadConfig } from "./lib/config.mjs";
import { startServer } from "./serve.mjs";

const PORT = 8765;
const config = loadConfig();
const pages = fs
  .readdirSync(DIST_DIR, { recursive: true })
  .filter((f) => f.endsWith(".html"))
  .map((f) => "/" + f.split(path.sep).join("/"));

const server = await startServer(PORT);
const browser = await chromium.launch();
const context = await browser.newContext();
let failures = 0;
try {
  for (const p of pages) {
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${PORT}${p}`, { waitUntil: "networkidle" });
    // Wait for GC Design System web components to hydrate before testing.
    await page.waitForFunction(() => !document.querySelector("gcds-header:not(.hydrated)"), null, { timeout: 15000 }).catch(() => {});
    const results = await new AxeBuilder({ page }).withTags(config.axeTags).analyze();
    if (results.violations.length) {
      failures += results.violations.length;
      console.log(`✗ ${p}`);
      for (const v of results.violations) {
        console.log(`    ${v.impact} ${v.id}: ${v.help}`);
        for (const n of v.nodes.slice(0, 3)) console.log(`      ${n.target.join(" ")}`);
      }
    } else {
      console.log(`✓ ${p} (${results.passes.length} rules pass)`);
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
if (failures) {
  console.error(`\n${failures} accessibility violation(s) in the dashboard.`);
  process.exit(1);
}
console.log("\nNo axe violations in the dashboard.");
