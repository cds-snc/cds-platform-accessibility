# CDS Platform Accessibility (MVP)

Live dashboard: https://cds-snc.github.io/cds-platform-accessibility/

A bilingual (EN/FR) static dashboard comparing accessibility across CDS platform products:
**GC Design System**, **GC Forms** and **GC Notify**. See [docs/mockup.png](docs/mockup.png) for the original concept.

It combines three data sources, plus a self-reported **Delivery practices** page (`config/delivery-practices.json`):

| Source | What it gives | How it's collected |
| --- | --- | --- |
| axe-core (via Playwright) | Headline **automated WCAG 2.2 AA score**: % of applicable A/AA rules passing, averaged per product | `npm run scan` |
| Lighthouse | Lighthouse accessibility score (0–100), shown as a second opinion | `npm run scan` |
| GitHub issues | Open accessibility issues, resolved this fiscal quarter, quarterly history | `npm run github` |

> Automated tools detect only some accessibility barriers. Scores show which automated checks pass. They do not certify WCAG conformance.

## Quick start

```sh
npm install
npm run setup          # downloads Playwright's Chromium (once)
npm run login          # optional: sign in to Notify + Forms for signed-in pages (see below)
npm run refresh        # scan + github + build
npm run serve          # http://localhost:8080/en/
```

## Commands

| Command | Description |
| --- | --- |
| `npm run scan` | Scans every page in `config/products.json` (plus sitemap pages, see below), writing `data/scans/<timestamp>.json`. Flags: `--product=notify`, `--public-only`, `--no-lighthouse`, `--concurrency=N` (parallel browsers for public pages, default 4; Lighthouse runs one page at a time; signed-in pages always run one at a time). A full scan takes about 5–10 minutes. |
| `npm run github` | Fetches accessibility-labelled issues to `data/github-issues.json`. Uses `GITHUB_TOKEN` or `gh auth token`. |
| `npm run build` | Builds the static site into `dist/` from the latest data. |
| `npm run serve` | Serves `dist/` at http://localhost:8080. |
| `npm test` | Unit tests for scoring and metrics. |
| `npm run test:a11y` | Builds the dashboard and runs axe against its own pages (dogfooding). |

## Signed-in pages (production)

GC Notify and GC Forms both use 2FA, so the scanner never stores passwords. Instead:

1. Run `npm run login`. A browser opens with Notify and Forms sign-in tabs.
2. Sign in yourself. Then open the **Notify template** and the **Forms form (in the builder)** you want scanned.
3. Press Enter in the terminal. The session is saved to `.auth/state.json`, and the service, template and form IDs to `.auth/targets.json`. Both are git-ignored.

You can also set or override the IDs with `NOTIFY_SERVICE_ID`, `NOTIFY_TEMPLATE_ID` and `FORMS_FORM_ID`.

If you only open the Forms new-form builder (`/form-builder/0000/edit`), `formsFormId` is `0000`. The edit, translate, logic and preview pages are scanned, and pages marked `"requiresSavedForm": true` (settings, publish, responses) are skipped. Open a saved test form during `npm run login` to scan them. `npm run login` reuses the saved session, so you only need to sign in again when it has expired.

**Use a dedicated test service, template and form.** The scanner only loads pages with `page.goto()`. It never clicks, types, submits, sends or publishes. But opening a GC Forms builder page takes an **edit lock** on that form, so don't point it at a form other people are editing.

When the session expires, those pages show as "Not scanned: sign-in required". Run `npm run login` again to refresh it.

## Configuration

`config/products.json` holds:

- `thresholds`: automated score needed for **On track** (default ≥ 95%) and **Needs work** (≥ 85%). Anything lower is **At risk**.
- `axeTags`: which axe rule sets count (WCAG 2.0/2.1/2.2 A and AA).
- Per product: name/description (EN/FR), the GitHub `repo` + `label` pairs, and the `pages` to scan. Set `"auth": true` on signed-in pages. Use `{notifyServiceId}`, `{notifyTemplateId}` and `{formsFormId}` placeholders in their URLs.
- Optional per-product `sitemap`: pages are discovered from the sitemap at scan time and added to `pages`. Options: `url` (sitemap or sitemap index), `exclude` (regexes on the path; GC Design System excludes archived versioned docs such as `/components/1.6.0/`), `hostByLang` (EN/FR domains), `titleSuffix` (stripped from page titles, which become page names) and `sample` (`size` + `seed`). With `sample`, a seeded random sample split evenly between EN and FR is scanned, so the same pages are scanned each run and trends stay comparable. Change the seed to rotate the sample.

`config/delivery-practices.json` holds the **Delivery practices** page: a list of practices (or groups with nested `practices`), each with an EN/FR `name`, an optional `description` and a `status` per product id. A status is one of:

- `"yes"`: practiced and evidenced
- `"no"`: not practiced or not applicable
- `"unknown"`: not yet assessed (the default for any product left out)
- `"YYYY-MM"` or `"YYYY-MM-DD"`: date of the most recent occurrence, shown as month and year (used for Fable testing and third-party audits)

Teams report these statuses themselves. The build fails if a status or product id isn't valid.

## Data

- `data/scans/*.json`: one file per scan run. Keep these files: the trend chart is built from them.
- `data/github-issues.json`: latest GitHub snapshot. Quarterly history is worked out from issue open and close dates.

Notify's issues come from `cds-snc/notification-planning`, which is an **internal** repository. Their titles are shown on the public dashboard, so review them when you refresh `data/github-issues.json`.

Scan files are published, so `npm run scan` replaces the Notify service and template IDs and the Forms form ID with their `{placeholders}`, and doesn't save the titles of signed-in pages. The dashboard shows signed-in pages as plain text rather than links.

## Hosting

Every push to `main` runs [`.github/workflows/pages.yml`](.github/workflows/pages.yml), which runs the unit tests, builds the site from the committed `data/` and deploys `dist/` to GitHub Pages.

[`.github/workflows/scan.yml`](.github/workflows/scan.yml) runs `npm run scan -- --public-only` every Monday at 10:00 UTC, and can also be started by hand from the Actions tab. It commits the new `data/scans/` file to `main` and then starts the Pages deploy. It doesn't commit anything if any product ends up with no successfully scanned pages (for example, if a site blocks the runner). Signed-in pages aren't scanned in CI. Instead, the dashboard fills them in from the most recent full scan and shows the date each one was scanned.

To refresh signed-in pages or `data/github-issues.json`, run `npm run login` and `npm run refresh` locally, then commit the changes in `data/`.

## Project layout

```
config/products.json      products, pages, GitHub labels, thresholds
config/delivery-practices.json  delivery practices matrix (self-reported per product)
scripts/scan.mjs          axe + Lighthouse scanner
scripts/login.mjs         interactive login to save a session
scripts/github.mjs        GitHub issue collector
scripts/build.mjs         static site generator (GC Design System components via CDN)
scripts/lib/              config, metrics (pure, unit-tested), i18n strings
src/styles.css            dashboard styles
test/                     unit tests
.github/workflows/        GitHub Pages deployment and scheduled public scan
```

## Known limitations / next steps

- French UI strings need a translator's review.
- Signed-in pages are scanned in English only.
- Scores depend on which pages are tested. Add more flows to `config/products.json` for better coverage.
- Public pages are scanned weekly by GitHub Actions. Signed-in scans and the GitHub snapshot are still run locally: signed-in scans need a non-interactive auth approach, and Notify's internal issue titles need a review before they're published.
