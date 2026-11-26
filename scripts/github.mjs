// Fetches accessibility-labelled GitHub issues for each product and saves data/github-issues.json.
// Auth: GITHUB_TOKEN env var, or falls back to `gh auth token`.
//
// Usage: npm run github

import { execFileSync } from "node:child_process";
import { GITHUB_PATH, ROOT, loadConfig, writeJson } from "./lib/config.mjs";
import { issueMetrics } from "./lib/metrics.mjs";
import path from "node:path";

function getToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  try {
    return execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
  } catch {
    console.error("No GitHub token. Set GITHUB_TOKEN or run `gh auth login`.");
    process.exit(1);
  }
}

const token = getToken();

async function fetchIssues(repo, label) {
  const issues = [];
  let url = `https://api.github.com/repos/${repo}/issues?labels=${encodeURIComponent(label)}&state=all&per_page=100`;
  while (url) {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    });
    if (!res.ok) throw new Error(`${repo}: HTTP ${res.status} ${await res.text()}`);
    for (const i of await res.json()) {
      if (i.pull_request) continue;
      issues.push({
        repo,
        number: i.number,
        title: i.title,
        url: i.html_url,
        state: i.state,
        createdAt: i.created_at,
        closedAt: i.closed_at,
        labels: i.labels.map((l) => l.name),
      });
    }
    url = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get("link") ?? "")?.[1];
  }
  return issues;
}

const config = loadConfig();
const output = { fetchedAt: new Date().toISOString(), products: {} };

for (const product of config.products) {
  const issues = [];
  const errors = [];
  for (const { repo, label } of product.github) {
    try {
      issues.push(...(await fetchIssues(repo, label)));
    } catch (err) {
      errors.push(err.message);
      console.warn(`  ⚠ ${err.message}`);
    }
  }
  output.products[product.id] = { sources: product.github, issues, errors };
  const m = issueMetrics(issues);
  console.log(`${product.name.en}: ${m.open} open, ${m.resolvedThisQuarter} resolved this quarter (${issues.length} total)`);
}

writeJson(GITHUB_PATH, output);
console.log(`\nSaved ${path.relative(ROOT, GITHUB_PATH)}`);
