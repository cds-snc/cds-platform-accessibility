// Opens a real browser so you can sign in to GC Notify and GC Forms yourself (including 2FA).
// Saves the session cookies to .auth/state.json (git-ignored) and the IDs of the Notify
// service/template and Forms form to scan to .auth/targets.json.
//
// Usage: npm run login

import fs from "node:fs";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { chromium } from "playwright";
import { AUTH_STATE_PATH, TARGETS_PATH, ROOT, loadTargets, writeJson } from "./lib/config.mjs";
import path from "node:path";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const NOTIFY_TEMPLATE_RE = new RegExp(`/services/(${UUID})/templates/(${UUID})`, "i");
const NOTIFY_SERVICE_RE = new RegExp(`/services/(${UUID})`, "i");
const FORMS_FORM_RE = /\/form-builder\/([A-Za-z0-9_-]{10,}|0000)\//;

const rl = readline.createInterface({ input, output });
const browser = await chromium.launch({ headless: false });
// Reuse a saved session if there is one, so a re-run only needs you to open the template/form.
const context = await browser.newContext({ viewport: null, storageState: fs.existsSync(AUTH_STATE_PATH) ? AUTH_STATE_PATH : undefined });

// Remember IDs from every URL visited in any tab, so they're found even if you navigate away.
const found = {};
function recordIds(url) {
  const tpl = NOTIFY_TEMPLATE_RE.exec(url);
  const svc = NOTIFY_SERVICE_RE.exec(url);
  const form = FORMS_FORM_RE.exec(url);
  if (tpl) Object.assign(found, { notifyServiceId: tpl[1], notifyTemplateId: tpl[2] });
  else if (svc && svc[1] !== found.notifyServiceId) {
    found.notifyServiceId = svc[1];
    delete found.notifyTemplateId;
  }
  if (form) found.formsFormId = form[1];
}
const watch = (page) => page.on("framenavigated", (frame) => frame === page.mainFrame() && recordIds(frame.url()));
context.on("page", watch);

const notify = await context.newPage();
await notify.goto("https://notification.canada.ca/sign-in");
const forms = await context.newPage();
await forms.goto("https://forms-formulaires.alpha.canada.ca/en/auth/login");

console.log(`
A browser window has opened with two tabs.

  1. GC Notify: sign in, then open the TEMPLATE you want scanned
     (URL looks like /services/<service-id>/templates/<template-id>).
  2. GC Forms: sign in, then open the FORM you want scanned in the form builder
     (URL looks like /en/form-builder/<form-id>/edit).

Use a dedicated test service/template and a test form. Opening a form in the
builder takes an edit lock on it, so avoid forms other people are working on.
The scanner only loads pages. It never clicks, submits, sends or publishes.
`);
await rl.question("Press Enter when both tabs are on the template / form to scan... ");

const targets = loadTargets();
for (const page of context.pages()) recordIds(page.url());
Object.assign(targets, found);

await context.storageState({ path: AUTH_STATE_PATH });
writeJson(TARGETS_PATH, targets);
await browser.close();
rl.close();

console.log(`\nSaved session to ${path.relative(ROOT, AUTH_STATE_PATH)}`);
for (const key of ["notifyServiceId", "notifyTemplateId", "formsFormId"]) {
  console.log(`  ${key}: ${targets[key] ?? "NOT FOUND (pages using it will be skipped)"}`);
}
console.log("\nNext: npm run scan");
