// Builds the static bilingual dashboard into dist/ from data/scans and data/github-issues.json.
//
// Usage: npm run build

import fs from "node:fs";
import path from "node:path";
import {
  DIST_DIR,
  GITHUB_PATH,
  ROOT,
  listScanFiles,
  loadConfig,
  readJson,
} from "./lib/config.mjs";
import {
  buildTrend,
  highestScoring,
  issueMetrics,
  latestProductScans,
  mean,
  sharedViolations,
  statusFor,
  summarizeProduct,
  withCarriedAuthPages,
} from "./lib/metrics.mjs";
import { STRINGS, formatDate, formatMonthYear, formatNumber, formatPct, formatShortDate, quarterLabel } from "./lib/i18n.mjs";
import { loadPractices } from "./lib/practices.mjs";

const GCDS_VERSION = "0.47.0";
const GCDS_CDN = `https://cdn.design-system.alpha.canada.ca/@cdssnc/gcds-components@${GCDS_VERSION}/dist/gcds`;
const LANGS = ["en", "fr"];
const SERIES_STYLES = [
  { color: "#26374a", dash: "", marker: "circle" },
  { color: "#0b6e4f", dash: "6 4", marker: "square" },
  { color: "#a8410b", dash: "2 3", marker: "diamond" },
  { color: "#6c2ea8", dash: "10 3 2 3", marker: "triangle" },
];

// ---------- data ----------

const config = loadConfig();
const productIds = config.products.map((p) => p.id);
const scans = withCarriedAuthPages(listScanFiles().map((f) => readJson(f)), productIds);
const latest = latestProductScans(scans, productIds);
const github = readJson(GITHUB_PATH, null);
const now = new Date();

const data = Object.fromEntries(
  config.products.map((product) => {
    const scan = latest[product.id];
    const summary = summarizeProduct(scan);
    const issues = github?.products?.[product.id]?.issues ?? [];
    return [
      product.id,
      {
        product,
        scan,
        summary,
        status: statusFor(summary.axeScore, config.thresholds),
        issues,
        issueMetrics: github ? issueMetrics(issues, now) : null,
      },
    ];
  }),
);
const trend = buildTrend(scans, productIds);
const shared = sharedViolations(Object.fromEntries(productIds.map((id) => [id, data[id].summary])));
const lastScanAt = scans.at(-1)?.scannedAt;
const practices = loadPractices(productIds);

// ---------- html helpers ----------

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ESCAPES[c]);

class Raw {
  constructor(value) {
    this.value = value;
  }
}
const raw = (value) => new Raw(value);

// Interpolated values are escaped unless they are Raw (e.g. nested html`` templates).
function render(v) {
  if (v === null || v === undefined || v === false) return "";
  if (Array.isArray(v)) return v.map(render).join("");
  if (v instanceof Raw) return v.value;
  return esc(v);
}

function html(strings, ...values) {
  return raw(strings.reduce((out, str, i) => out + render(values[i - 1]) + str));
}

const pageFile = (pageId) => `${pageId}.html`;

function statusBadge(status, t) {
  return html`<span class="status status--${status}"><span class="status__icon" aria-hidden="true"></span>${t.status[status]}</span>`;
}

function scoreBar(score, status, label) {
  const width = Math.max(0, Math.min(100, score ?? 0));
  return html`<div class="score-bar" aria-hidden="true"><div class="score-bar__fill score-bar__fill--${status}" style="width: ${width}%"></div></div>${
    label ? html`<span class="visually-hidden">${label}</span>` : ""
  }`;
}

// ---------- chart ----------

function lineChart({ id, title, desc, xLabels, series, lang }) {
  const width = 720;
  const height = 300;
  const pad = { top: 20, right: 24, bottom: 48, left: 56 };
  const values = series.flatMap((s) => s.values).filter((v) => v !== null);
  const minV = Math.max(0, Math.floor((Math.min(...values, 100) - 5) / 10) * 10);
  const maxV = 100;
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const x = (i) => pad.left + (xLabels.length === 1 ? plotW / 2 : (i * plotW) / (xLabels.length - 1));
  const y = (v) => pad.top + plotH - ((v - minV) / (maxV - minV)) * plotH;

  const gridlines = [];
  for (let v = minV; v <= maxV; v += 10) {
    gridlines.push(
      `<line x1="${pad.left}" x2="${width - pad.right}" y1="${y(v)}" y2="${y(v)}" class="chart__grid"/>` +
        `<text x="${pad.left - 8}" y="${y(v) + 4}" class="chart__axis" text-anchor="end">${esc(formatPct(v, lang))}</text>`,
    );
  }
  const step = Math.ceil(xLabels.length / 8);
  const xTicks = xLabels
    .map((label, i) =>
      i % step === 0 || i === xLabels.length - 1
        ? `<text x="${x(i)}" y="${height - pad.bottom + 22}" class="chart__axis" text-anchor="middle">${esc(label)}</text>`
        : "",
    )
    .join("");

  const marker = (shape, cx, cy, color) => {
    switch (shape) {
      case "square":
        return `<rect x="${cx - 4.5}" y="${cy - 4.5}" width="9" height="9" fill="${color}"/>`;
      case "diamond":
        return `<polygon points="${cx},${cy - 6} ${cx + 6},${cy} ${cx},${cy + 6} ${cx - 6},${cy}" fill="${color}"/>`;
      case "triangle":
        return `<polygon points="${cx},${cy - 6} ${cx + 6},${cy + 5} ${cx - 6},${cy + 5}" fill="${color}"/>`;
      default:
        return `<circle cx="${cx}" cy="${cy}" r="5" fill="${color}"/>`;
    }
  };

  const lines = series
    .map((s, si) => {
      const style = SERIES_STYLES[si % SERIES_STYLES.length];
      const pts = s.values.map((v, i) => (v === null ? null : [x(i), y(v)])).filter(Boolean);
      const path = pts.length > 1 ? `<polyline points="${pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${style.color}" stroke-width="${si === 0 ? 3 : 2}" stroke-dasharray="${style.dash}"/>` : "";
      return path + pts.map(([cx, cy]) => marker(style.marker, cx, cy, style.color)).join("");
    })
    .join("");

  const legend = series
    .map((s, si) => {
      const style = SERIES_STYLES[si % SERIES_STYLES.length];
      return `<li><svg width="28" height="14" aria-hidden="true" focusable="false"><line x1="0" x2="28" y1="7" y2="7" stroke="${style.color}" stroke-width="2" stroke-dasharray="${style.dash}"/>${marker(style.marker, 14, 7, style.color)}</svg>${esc(s.label)}</li>`;
    })
    .join("");

  return raw(`<figure class="chart">
  <svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="${id}-title ${id}-desc" focusable="false">
    <title id="${id}-title">${esc(title)}</title>
    <desc id="${id}-desc">${esc(desc)}</desc>
    ${gridlines.join("")}
    ${xTicks}
    ${lines}
  </svg>
  <ul class="chart__legend">${legend}</ul>
</figure>`);
}

// ---------- layout ----------

function layout({ lang, pageId, title, body }) {
  const t = STRINGS[lang];
  const other = lang === "en" ? "fr" : "en";
  const navItems = [
    ["index", t.nav.overview],
    ...config.products.map((p) => [p.id, p.name[lang]]),
    ["issues", t.nav.issues],
    ["delivery-practices", t.nav.delivery],
    ["methodology", t.nav.methodology],
  ];
  const nav = navItems
    .map(([id, label]) => `<gcds-nav-link href="${pageFile(id)}"${id === pageId ? " current" : ""}>${esc(label)}</gcds-nav-link>`)
    .join("\n        ");
  const docTitle = pageId === "index" ? t.siteTitle : `${title} - ${t.siteTitle}`;
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(docTitle)}</title>
  <link rel="icon" href="../favicon.ico" type="image/x-icon">
  <link rel="stylesheet" href="${GCDS_CDN}/gcds.css">
  <script type="module" src="${GCDS_CDN}/gcds.esm.js"></script>
  <link rel="stylesheet" href="../styles.css">
</head>
<body>
  <gcds-header lang-href="../${other}/${pageFile(pageId)}" skip-to-href="#main-content">
    <gcds-top-nav slot="menu" label="${esc(t.nav.label)}" alignment="right" lang="${lang}">
      <gcds-nav-link href="${pageFile("index")}" slot="home">${esc(t.siteTitle)}</gcds-nav-link>
        ${nav}
    </gcds-top-nav>
  </gcds-header>
  <gcds-container id="main-content" main-container size="xl" centered tag="main">
${body}
    <gcds-date-modified>${esc((lastScanAt ?? now.toISOString()).slice(0, 10))}</gcds-date-modified>
  </gcds-container>
  <gcds-footer display="compact"></gcds-footer>
</body>
</html>
`;
}

// ---------- shared sections ----------

function productLink(product, lang) {
  return html`<a href="${pageFile(product.id)}">${product.name[lang]}</a>`;
}

function keyFindings(lang) {
  const t = STRINGS[lang];
  const items = [];
  const scored = productIds.filter((id) => data[id].summary.axeScore !== null);
  const highest = highestScoring(Object.fromEntries(scored.map((id) => [id, data[id].summary.axeScore])));
  if (highest.ids.length) {
    const names = new Intl.ListFormat(`${lang}-CA`, { type: "conjunction" }).format(highest.ids.map((id) => data[id].product.name[lang]));
    items.push(["success", t.findings.highest(names, highest.ids.length, formatPct(highest.score, lang))]);
  }
  if (github) {
    const most = productIds.reduce((a, b) => (data[a].issueMetrics.open >= data[b].issueMetrics.open ? a : b));
    items.push(["warning", t.findings.mostIssues(data[most].product.name[lang], data[most].issueMetrics.open)]);
  }
  if (scored.length > 1) {
    items.push(shared.length ? ["system", t.findings.shared(shared.length, shared[0].help)] : ["success", t.findings.noShared]);
  }
  const authMissing = productIds.reduce((n, id) => n + data[id].summary.pagesAuthRequired + data[id].summary.pagesSkipped, 0);
  if (authMissing) items.push(["info", t.findings.authMissing(authMissing)]);
  const points = trend.filter((p) => p.overall !== null);
  if (points.length > 1) {
    const from = points[0].overall;
    const to = points.at(-1).overall;
    const delta = Math.round((to - from) * 10) / 10;
    const deltaText = `${delta >= 0 ? "+" : "−"}${formatNumber(Math.abs(delta), lang)} pts`;
    items.push([delta >= 0 ? "success" : "warning", t.findings.trend(formatPct(from, lang), formatPct(to, lang), deltaText)]);
  }
  return html`<ul class="findings">${items.map(([kind, text]) => html`<li class="finding finding--${kind}">${text}</li>`)}</ul>`;
}

// ---------- pages ----------

function overviewPage(lang) {
  const t = STRINGS[lang];
  const overall = mean(productIds.map((id) => data[id].summary.axeScore));
  const totalOpen = github ? productIds.reduce((n, id) => n + data[id].issueMetrics.open, 0) : null;
  const totalPages = productIds.reduce((n, id) => n + data[id].summary.pagesScanned, 0);

  const cards = config.products.map((product) => {
    const d = data[product.id];
    const s = d.summary;
    return html`<article class="card">
      <div class="card__header">
        <h3 class="card__title">${productLink(product, lang)}</h3>
        ${statusBadge(d.status, t)}
      </div>
      <p class="card__desc">${product.description[lang]}</p>
      <div class="card__score">
        <span class="card__score-label">${t.automatedScore}</span>
        <span class="card__score-value">${formatPct(s.axeScore, lang)}</span>
      </div>
      ${scoreBar(s.axeScore, d.status)}
      <dl class="stats">
        <div><dt>${t.lighthouse}</dt><dd>${formatNumber(s.lighthouseScore, lang)}</dd></div>
        <div><dt>${t.pagesScanned}</dt><dd>${s.pagesScanned} / ${s.pagesTotal}</dd></div>
        <div><dt>${t.openIssues}</dt><dd>${d.issueMetrics?.open ?? "–"}</dd></div>
        <div><dt>${t.resolvedThisQuarter}</dt><dd>${d.issueMetrics?.resolvedThisQuarter ?? "–"}</dd></div>
      </dl>
    </article>`;
  });

  const rows = config.products.map((product) => {
    const d = data[product.id];
    const s = d.summary;
    return html`<tr>
      <th scope="row">${productLink(product, lang)}</th>
      <td>${statusBadge(d.status, t)}</td>
      <td class="num">${formatPct(s.axeScore, lang)}</td>
      <td class="num">${formatNumber(s.lighthouseScore, lang)}</td>
      <td class="num">${s.pagesScanned} / ${s.pagesTotal}</td>
      <td class="num">${s.violationsByImpact.critical} / ${s.violationsByImpact.serious}</td>
      <td class="num">${d.issueMetrics?.open ?? "–"}</td>
      <td class="num">${d.issueMetrics?.resolvedThisQuarter ?? "–"}</td>
    </tr>`;
  });

  const trendPoints = trend.filter((p) => p.overall !== null);
  const seriesNames = [t.overall, ...config.products.map((p) => p.name[lang])];
  const trendSection = trendPoints.length
    ? html`${trendPoints.length === 1 ? html`<p class="muted">${t.trendSingle}</p>` : ""}
      ${lineChart({
        id: "trend",
        title: t.trendTitle,
        desc: trendPoints
          .map((p) => `${formatShortDate(p.date, lang)}: ${t.overall} ${formatPct(p.overall, lang)}`)
          .join("; "),
        xLabels: trendPoints.map((p) => formatShortDate(p.date, lang)),
        series: [
          { label: t.overall, values: trendPoints.map((p) => p.overall) },
          ...config.products.map((product) => ({ label: product.name[lang], values: trendPoints.map((p) => p.scores[product.id]) })),
        ],
        lang,
      })}
      <gcds-details details-title="${t.trendTable}">
        <table>
          <caption>${t.trendTitle}</caption>
          <thead><tr><th scope="col">${t.scanDate}</th>${seriesNames.map((n) => html`<th scope="col" class="num">${n}</th>`)}</tr></thead>
          <tbody>${trendPoints.map(
            (p) => html`<tr><th scope="row">${formatDate(p.date, lang, true)}</th><td class="num">${formatPct(p.overall, lang)}</td>${config.products.map(
              (product) => html`<td class="num">${formatPct(p.scores[product.id], lang)}</td>`,
            )}</tr>`,
          )}</tbody>
        </table>
      </gcds-details>`
    : html`<p class="muted">${t.noScan}</p>`;

  const body = html`
    <gcds-heading tag="h1">${t.siteTitle}</gcds-heading>
    <gcds-text size="caption">${t.siteIntro}</gcds-text>
    <p class="muted">${lastScanAt ? t.lastScan(formatDate(lastScanAt, lang, true)) : t.noScan}${
      github ? html` · ${t.githubFetched(formatDate(github.fetchedAt, lang, true))}` : ""
    }</p>

    <section aria-labelledby="glance">
      <h2 id="glance" class="visually-hidden">${t.overallTitle}</h2>
      <dl class="headline">
        <div><dt>${t.overallScore}</dt><dd>${formatPct(overall, lang)}</dd></div>
        <div><dt>${t.totalOpen}</dt><dd>${totalOpen ?? "–"}</dd></div>
        <div><dt>${t.totalPages}</dt><dd>${totalPages}</dd></div>
      </dl>
    </section>

    <section aria-labelledby="products-heading">
      <h2 id="products-heading" class="visually-hidden">${t.comparisonTitle}</h2>
      <div class="cards">${cards}</div>
    </section>

    <div class="two-col">
      <section aria-labelledby="trend-heading">
        <gcds-heading tag="h2" id="trend-heading">${t.trendTitle}</gcds-heading>
        <gcds-text>${t.trendIntro}</gcds-text>
        ${trendSection}
      </section>
      <section aria-labelledby="findings-heading">
        <gcds-heading tag="h2" id="findings-heading">${t.findingsTitle}</gcds-heading>
        ${keyFindings(lang)}
        <p><a href="${pageFile("issues")}">${t.sharedTitle}</a></p>
      </section>
    </div>

    <section aria-labelledby="comparison-heading">
      <gcds-heading tag="h2" id="comparison-heading">${t.comparisonTitle}</gcds-heading>
      <div class="table-wrap" tabindex="0" role="region" aria-labelledby="comparison-caption">
        <table>
          <caption id="comparison-caption">${t.comparisonCaption}</caption>
          <thead><tr>
            <th scope="col">${t.product}</th>
            <th scope="col">${t.statusCol}</th>
            <th scope="col" class="num">${t.automatedScoreShort}</th>
            <th scope="col" class="num">${t.lighthouse}</th>
            <th scope="col" class="num">${t.pagesScannedCol}</th>
            <th scope="col" class="num">${t.criticalSerious}</th>
            <th scope="col" class="num">${t.openIssuesCol}</th>
            <th scope="col" class="num">${t.resolvedThisQuarterCol}</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>

    <gcds-notice type="info" notice-title-tag="h2" notice-title="${t.caveatTitle}">
      <gcds-text>${t.caveat} <a href="${pageFile("methodology")}">${t.methodologyTitle}</a></gcds-text>
    </gcds-notice>
  `;
  return layout({ lang, pageId: "index", title: t.siteTitle, body: body.value });
}

function pageResultCell(page, t, lang) {
  if (page.status === "ok") return html`${formatPct(page.axe.score, lang)}`;
  const detail = page.status === "error" ? page.error ?? "" : "";
  return html`<span class="muted">${t.pageStatus[page.status] ?? page.status}</span>${detail ? html`<br><small>${detail}</small>` : ""}`;
}

const PAGE_LIST_INLINE_MAX = 5;

// Signed-in page URLs keep {placeholders} instead of real IDs, so they can't be linked.
function scannedPageLink(p, lang) {
  const langAttr = p.lang && p.lang !== lang ? html` lang="${p.lang}"` : "";
  if (p.url.includes("{")) return html`<span${langAttr}>${p.name}</span>`;
  return html`<a href="${p.url}"${langAttr}>${p.name}</a>`;
}

function affectedPages(pages, t, lang) {
  const list = html`<ul class="page-list">${pages.map((p) => html`<li>${scannedPageLink(p, lang)}</li>`)}</ul>`;
  if (pages.length <= PAGE_LIST_INLINE_MAX) return list;
  return html`<gcds-details details-title="${t.showPages(pages.length)}">${list}</gcds-details>`;
}

function violationsTable(violations, caption, t, lang) {
  if (!violations.length) return html`<p>${t.noViolations}</p>`;
  return html`<div class="table-wrap" tabindex="0" role="region" aria-label="${caption}">
    <table>
      <caption>${caption}</caption>
      <thead><tr>
        <th scope="col">${t.rule}</th>
        <th scope="col">${t.impact}</th>
        <th scope="col">${t.wcag}</th>
        <th scope="col">${t.pagesAffected}</th>
        <th scope="col" class="num">${t.elements}</th>
      </tr></thead>
      <tbody>${violations.map(
        (v) => html`<tr>
          <th scope="row"><a href="${v.helpUrl}" lang="en">${v.help}</a> <code>${v.id}</code></th>
          <td><span class="impact impact--${v.impact}">${t.impactLevels[v.impact] ?? v.impact}</span></td>
          <td>${v.wcag.join(", ") || "–"}</td>
          <td>${affectedPages(v.pages, t, lang)}</td>
          <td class="num">${formatNumber(v.nodes, lang)}</td>
        </tr>`,
      )}</tbody>
    </table>
  </div>`;
}

function productPage(lang, productId) {
  const t = STRINGS[lang];
  const d = data[productId];
  const { product, summary: s } = d;
  const pages = d.scan?.pages ?? [];

  const pageRows = pages.map(
    (p) => html`<tr>
      <th scope="row">${scannedPageLink(p, lang)}</th>
      <td>${p.auth ? t.signedIn : t.public}${
        p.scannedAt ? html`<br><small class="muted">${t.scannedOn(formatDate(p.scannedAt, lang))}</small>` : ""
      }</td>
      <td>${p.lang.toUpperCase()}</td>
      <td class="num">${pageResultCell(p, t, lang)}</td>
      <td class="num">${p.status === "ok" ? formatNumber(p.lighthouse?.score, lang) : "–"}</td>
      <td class="num">${p.status === "ok" ? p.axe.violationCount : "–"}</td>
    </tr>`,
  );

  const body = html`
    <gcds-heading tag="h1">${product.name[lang]}</gcds-heading>
    <gcds-text>${product.description[lang]} <a href="${product.url[lang]}">${product.url[lang]}</a></gcds-text>
    <p>${statusBadge(d.status, t)} <span class="muted">${d.scan ? t.lastScan(formatDate(d.scan.scannedAt, lang, true)) : t.noScan}</span></p>

    <dl class="headline">
      <div><dt>${t.automatedScore}</dt><dd>${formatPct(s.axeScore, lang)}</dd></div>
      <div><dt>${t.lighthouse}</dt><dd>${formatNumber(s.lighthouseScore, lang)}</dd></div>
      <div><dt>${t.pagesScannedCol}</dt><dd>${s.pagesScanned} / ${s.pagesTotal}</dd></div>
      <div><dt>${t.openIssuesCol}</dt><dd>${d.issueMetrics?.open ?? "–"}</dd></div>
    </dl>

    <section aria-labelledby="violations-heading">
      <gcds-heading tag="h2" id="violations-heading">${t.topViolationsTitle}</gcds-heading>
      ${violationsTable(s.topViolations, t.topViolationsCaption(product.name[lang]), t, lang)}
    </section>

    <section aria-labelledby="pages-heading">
      <gcds-heading tag="h2" id="pages-heading">${t.pagesTitle}</gcds-heading>
      ${pages.length
        ? html`<div class="table-wrap" tabindex="0" role="region" aria-labelledby="pages-caption">
        <table>
          <caption id="pages-caption">${t.pagesCaption(product.name[lang])}</caption>
          <thead><tr>
            <th scope="col">${t.page}</th>
            <th scope="col">${t.type}</th>
            <th scope="col">${t.language}</th>
            <th scope="col" class="num">${t.automatedScoreShort}</th>
            <th scope="col" class="num">${t.lighthouse}</th>
            <th scope="col" class="num">${t.violations}</th>
          </tr></thead>
          <tbody>${pageRows}</tbody>
        </table>
      </div>`
        : html`<p>${t.noScan}</p>`}
    </section>

    <section aria-labelledby="issues-heading">
      <gcds-heading tag="h2" id="issues-heading">${t.issuesTitle}</gcds-heading>
      ${issuesForProduct(productId, lang, 3)}
    </section>
  `;
  return layout({ lang, pageId: productId, title: product.name[lang], body: body.value });
}

function issuesForProduct(productId, lang, headingLevel) {
  const t = STRINGS[lang];
  const d = data[productId];
  if (!github) return html`<p>${t.noGithub}</p>`;
  const m = d.issueMetrics;
  const open = d.issues.filter((i) => i.state === "open").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const h = `h${headingLevel}`;
  const sources = d.product.github.map(
    (s) => html`<a href="https://github.com/${s.repo}/issues?q=${encodeURIComponent(`is:issue label:"${s.label}"`)}" lang="en">${s.repo}</a> (<code>${s.label}</code>)`,
  );
  return html`
    <p class="muted">${t.sources}: ${sources.map((s, i) => (i ? html`, ${s}` : s))}</p>
    <div class="table-wrap" tabindex="0" role="region" aria-label="${t.issuesByQuarterCaption(d.product.name[lang])}">
      <table>
        <caption>${t.issuesByQuarterCaption(d.product.name[lang])}</caption>
        <thead><tr>
          <th scope="col">${t.quarter}</th>
          <th scope="col" class="num">${t.opened}</th>
          <th scope="col" class="num">${t.resolved}</th>
          <th scope="col" class="num">${t.openAtEnd}</th>
        </tr></thead>
        <tbody>${m.quarters.map(
          (q) => html`<tr><th scope="row">${quarterLabel(q, lang)}</th><td class="num">${q.opened}</td><td class="num">${q.resolved}</td><td class="num">${q.open}</td></tr>`,
        )}</tbody>
      </table>
    </div>
    ${raw(`<${h}>`)}${t.openIssuesList(open.length)}${raw(`</${h}>`)}
    ${open.length
      ? html`<gcds-details details-title="${t.showOpenIssues(open.length)}">
        <ul class="issue-list">${open.map(
          (i) => html`<li><a href="${i.url}">${i.title}</a> <span class="muted">${i.repo}#${i.number} · ${t.opened_on} ${formatDate(i.createdAt, lang)}</span></li>`,
        )}</ul>
      </gcds-details>`
      : html`<p>${t.noOpenIssues}</p>`}
  `;
}

function issuesPage(lang) {
  const t = STRINGS[lang];
  const sharedRows = shared.map(
    (v) => html`<tr>
      <th scope="row"><a href="${v.helpUrl}" lang="en">${v.help}</a> <code>${v.id}</code></th>
      <td><span class="impact impact--${v.impact}">${t.impactLevels[v.impact] ?? v.impact}</span></td>
      <td>${v.wcag.join(", ") || "–"}</td>
      <td>${v.products.map((id) => data[id].product.name[lang]).join(", ")}</td>
    </tr>`,
  );
  const body = html`
    <gcds-heading tag="h1">${t.issuesTitle}</gcds-heading>
    <gcds-text>${t.issuesIntro}</gcds-text>
    ${github ? html`<p class="muted">${t.githubFetched(formatDate(github.fetchedAt, lang, true))}</p>` : ""}

    ${config.products.map(
      (product) => html`<section aria-labelledby="issues-${product.id}">
        <gcds-heading tag="h2" id="issues-${product.id}">${product.name[lang]}</gcds-heading>
        ${issuesForProduct(product.id, lang, 3)}
      </section>`,
    )}

    <section aria-labelledby="shared-heading">
      <gcds-heading tag="h2" id="shared-heading">${t.sharedTitle}</gcds-heading>
      <gcds-text>${t.sharedIntro}</gcds-text>
      ${shared.length
        ? html`<div class="table-wrap" tabindex="0" role="region" aria-labelledby="shared-caption">
        <table>
          <caption id="shared-caption">${t.sharedCaption}</caption>
          <thead><tr><th scope="col">${t.rule}</th><th scope="col">${t.impact}</th><th scope="col">${t.wcag}</th><th scope="col">${t.products}</th></tr></thead>
          <tbody>${sharedRows}</tbody>
        </table>
      </div>`
        : html`<p>${t.findings.noShared}</p>`}
    </section>
  `;
  return layout({ lang, pageId: "issues", title: t.issuesTitle, body: body.value });
}

function methodologyPage(lang) {
  const t = STRINGS[lang];
  const th = config.thresholds;
  const tags = config.axeTags.join(", ");
  const sections =
    lang === "en"
      ? html`
    <gcds-heading tag="h2">What we measure</gcds-heading>
    <ul class="prose-list">
      <li><strong>Automated WCAG 2.2 AA score.</strong> Each page is tested with <a href="https://github.com/dequelabs/axe-core">axe-core</a>, using rules tagged <code>${tags}</code>. The page score is the percentage of applicable rules that pass: passing rules ÷ (passing + failing rules). A product's score is the average of its page scores. The platform score is the average of the three product scores. Rules axe cannot decide ("needs review") are not counted.</li>
      <li><strong>Lighthouse accessibility.</strong> Google Lighthouse's accessibility category (0–100) for the same pages. It is weighted differently from the axe score and shown as a second opinion.</li>
      <li><strong>GitHub issues.</strong> Issues with each product's accessibility label. Open counts at the end of a quarter come from each issue's opened and closed dates.</li>
    </ul>
    <gcds-heading tag="h2">Status</gcds-heading>
    <ul class="prose-list">
      <li>${statusBadge("on-track", t)}: automated score of ${formatPct(th.onTrack, lang)} or higher</li>
      <li>${statusBadge("needs-work", t)}: ${formatPct(th.needsWork, lang)} to below ${formatPct(th.onTrack, lang)}</li>
      <li>${statusBadge("at-risk", t)}: below ${formatPct(th.needsWork, lang)}</li>
    </ul>
    <gcds-heading tag="h2">Pages tested</gcds-heading>
    <gcds-text>Each product has a list of public pages, plus signed-in pages for GC Forms and GC Notify, in <code>config/products.json</code>. GC Design System pages are a fixed random sample of the current pages in its sitemap (archived versioned docs are excluded), split evenly between English and French. Signed-in pages are scanned in production using a session saved by a person who signs in themselves (<code>npm run login</code>). The scanner only loads pages. It never clicks, submits, sends or publishes.</gcds-text>
    <gcds-heading tag="h2">Limitations</gcds-heading>
    <ul class="prose-list">
      <li>Automated tools detect only some WCAG failures. A high score does not mean a product conforms to WCAG 2.2 AA.</li>
      <li>Scores depend on which pages are tested. Products with more complex signed-in flows may score lower simply because more of them is tested.</li>
      <li>Teams label GitHub issues differently and track work in different repositories, so issue counts are not directly comparable.</li>
      <li>Fiscal quarters follow the Government of Canada fiscal year (Q1 = April to June).</li>
    </ul>`
      : html`
    <gcds-heading tag="h2">Ce que nous mesurons</gcds-heading>
    <ul class="prose-list">
      <li><strong>Note automatisée WCAG 2.2 AA.</strong> Chaque page est testée avec <a href="https://github.com/dequelabs/axe-core" lang="en">axe-core</a>, à l'aide des règles étiquetées <code>${tags}</code>. La note d'une page est le pourcentage de règles applicables qui réussissent : règles réussies ÷ (réussies + en échec). La note d'un produit est la moyenne des notes de ses pages. La note de la plateforme est la moyenne des trois produits. Les règles qu'axe ne peut trancher (« à vérifier ») ne sont pas comptées.</li>
      <li><strong>Accessibilité Lighthouse.</strong> Catégorie accessibilité de Google Lighthouse (0 à 100) pour les mêmes pages. Elle est pondérée différemment de la note axe et sert de deuxième avis.</li>
      <li><strong>Enjeux GitHub.</strong> Enjeux portant l'étiquette d'accessibilité de chaque produit. Le nombre d'enjeux ouverts à la fin d'un trimestre est calculé à partir des dates d'ouverture et de fermeture.</li>
    </ul>
    <gcds-heading tag="h2">Statut</gcds-heading>
    <ul class="prose-list">
      <li>${statusBadge("on-track", t)} : note automatisée de ${formatPct(th.onTrack, lang)} ou plus</li>
      <li>${statusBadge("needs-work", t)} : de ${formatPct(th.needsWork, lang)} à moins de ${formatPct(th.onTrack, lang)}</li>
      <li>${statusBadge("at-risk", t)} : moins de ${formatPct(th.needsWork, lang)}</li>
    </ul>
    <gcds-heading tag="h2">Pages testées</gcds-heading>
    <gcds-text>Chaque produit a une liste de pages publiques, ainsi que des pages nécessitant une connexion pour Formulaires GC et Notification GC, dans <code>config/products.json</code>. Les pages du Système de design GC sont un échantillon aléatoire fixe des pages actuelles de son plan du site (les anciennes versions de la documentation sont exclues), réparti également entre l'anglais et le français. Les pages nécessitant une connexion sont analysées en production avec une session enregistrée par une personne qui se connecte elle-même (<code>npm run login</code>). L'outil ne fait que charger les pages : il ne clique pas, ne soumet rien, n'envoie rien et ne publie rien.</gcds-text>
    <gcds-heading tag="h2">Limites</gcds-heading>
    <ul class="prose-list">
      <li>Les outils automatisés ne détectent qu'une partie des non-conformités aux WCAG. Une note élevée ne signifie pas qu'un produit est conforme aux WCAG 2.2 AA.</li>
      <li>Les notes dépendent des pages testées. Un produit dont les parcours connectés sont plus complexes peut obtenir une note plus basse simplement parce qu'une plus grande partie est testée.</li>
      <li>Les équipes étiquettent les enjeux GitHub différemment et utilisent des dépôts différents; les nombres d'enjeux ne sont donc pas directement comparables.</li>
      <li>Les trimestres suivent l'exercice financier du gouvernement du Canada (T1 = avril à juin).</li>
    </ul>`;
  const tools = scans.at(-1)?.tools;
  const body = html`
    <gcds-heading tag="h1">${t.methodologyTitle}</gcds-heading>
    ${sections}
    ${tools ? html`<p class="muted">axe-core ${tools.axe ?? "–"} · Lighthouse ${tools.lighthouse ?? "–"} · GC Design System ${GCDS_VERSION}</p>` : ""}
  `;
  return layout({ lang, pageId: "methodology", title: t.methodologyTitle, body: body.value });
}

const PRACTICE_ICONS = {
  yes: '<circle cx="12" cy="12" r="11"/><path d="M6.5 12.5l3.5 3.5 7.5-8" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
  no: '<circle cx="12" cy="12" r="11"/><path d="M7 12h10" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>',
  unknown: '<circle cx="12" cy="12" r="10" fill="#fff" stroke="currentColor" stroke-width="2"/>',
};

function practiceIcon(kind) {
  return raw(`<svg class="practice-icon practice-icon--${kind}" viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" focusable="false">${PRACTICE_ICONS[kind]}</svg>`);
}

function practiceCell(status, lang) {
  const t = STRINGS[lang].delivery;
  if (status.kind === "date") {
    return html`<td class="practice-cell"><span class="visually-hidden">${t.mostRecent} </span><time datetime="${status.date}">${formatMonthYear(status.date, lang)}</time></td>`;
  }
  return html`<td class="practice-cell">${practiceIcon(status.kind)}<span class="visually-hidden">${t.status[status.kind]}</span></td>`;
}

function practiceRow(practice, lang, sub = false) {
  return html`<tr${sub ? raw(' class="practice-row--sub"') : ""}>
    <th scope="row"><span class="practice-name">${practice.name[lang]}</span>${
      practice.description ? html`<span class="practice-desc">${practice.description[lang]}</span>` : ""
    }</th>
    ${productIds.map((id) => practiceCell(practice.status[id], lang))}
  </tr>`;
}

function deliveryPage(lang) {
  const t = STRINGS[lang];
  const d = t.delivery;

  // Each group gets its own <tbody> so its rowgroup header only applies to its own practices.
  const bodies = [];
  let loose = [];
  const flush = () => {
    if (loose.length) bodies.push(html`<tbody>${loose}</tbody>`);
    loose = [];
  };
  for (const item of practices) {
    if (!item.practices) {
      loose.push(practiceRow(item, lang));
      continue;
    }
    flush();
    bodies.push(html`<tbody>
      <tr class="practice-group">
        <th scope="rowgroup" colspan="${productIds.length + 1}"><span class="practice-name">${item.name[lang]}</span>${
          item.description ? html`<span class="practice-desc">${item.description[lang]}</span>` : ""
        }</th>
      </tr>
      ${item.practices.map((p) => practiceRow(p, lang, true))}
    </tbody>`);
  }
  flush();

  const legendItems = ["yes", "no", "unknown"].map((kind) => html`<li>${practiceIcon(kind)}${d.status[kind]}</li>`);

  const body = html`
    <gcds-heading tag="h1">${d.title}</gcds-heading>
    <gcds-text>${d.intro}</gcds-text>

    <div class="delivery-panel">
      <h2 class="delivery-panel__title">${d.panelTitle}</h2>
      <p>${d.panelText}</p>
    </div>

    <section aria-labelledby="legend-heading" class="practice-legend">
      <h2 id="legend-heading" class="practice-legend__title">${d.legend}</h2>
      <ul>
        ${legendItems}
        <li><span class="practice-legend__date">${d.dateLegend}</span>${d.dateLegendText}</li>
      </ul>
    </section>

    <div class="table-wrap" tabindex="0" role="region" aria-labelledby="practices-caption">
      <table class="practices">
        <caption id="practices-caption">${d.caption}</caption>
        <thead><tr>
          <th scope="col">${d.practiceCol}</th>
          ${config.products.map((p) => html`<th scope="col" class="practice-cell">${productLink(p, lang)}</th>`)}
        </tr></thead>
        ${bodies}
      </table>
    </div>

    <p class="muted">${d.note}</p>
  `;
  return layout({ lang, pageId: "delivery-practices", title: d.title, body: body.value });
}

function languageSelectPage() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(STRINGS.en.siteTitle)} / ${esc(STRINGS.fr.siteTitle)}</title>
  <link rel="icon" href="favicon.ico" type="image/x-icon">
  <link rel="stylesheet" href="${GCDS_CDN}/gcds.css">
  <script type="module" src="${GCDS_CDN}/gcds.esm.js"></script>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main class="splash">
    <h1><span>${esc(STRINGS.en.siteTitle)}</span> <span lang="fr">${esc(STRINGS.fr.siteTitle)}</span></h1>
    <ul class="splash__links">
      <li><gcds-button type="link" href="en/index.html" lang="en">English</gcds-button></li>
      <li><gcds-button type="link" href="fr/index.html" lang="fr">Français</gcds-button></li>
    </ul>
  </main>
</body>
</html>
`;
}

// ---------- write ----------

function write(rel, content) {
  const file = path.join(DIST_DIR, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === "string" ? content : content.value);
}

fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, "src/styles.css"), path.join(DIST_DIR, "styles.css"));
fs.cpSync(path.join(ROOT, "src/favicon.ico"), path.join(DIST_DIR, "favicon.ico"));
write("index.html", languageSelectPage());
for (const lang of LANGS) {
  write(`${lang}/index.html`, overviewPage(lang));
  for (const id of productIds) write(`${lang}/${pageFile(id)}`, productPage(lang, id));
  write(`${lang}/issues.html`, issuesPage(lang));
  write(`${lang}/delivery-practices.html`, deliveryPage(lang));
  write(`${lang}/methodology.html`, methodologyPage(lang));
}

console.log(`Built dashboard from ${scans.length} scan(s) → ${path.relative(ROOT, DIST_DIR)}/`);
if (!scans.length) console.log("No scans yet: run `npm run scan` for real data.");
if (!github) console.log("No GitHub data yet: run `npm run github`.");
