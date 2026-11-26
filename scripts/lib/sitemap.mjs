// Discovers pages to scan from a product's sitemap (config: product.sitemap).

const LOC_RE = /<loc>\s*([^<\s]+)\s*<\/loc>/g;

export function parseLocs(xml) {
  return [...xml.matchAll(LOC_RE)].map((m) => m[1].replace(/&amp;/g, "&"));
}

export function isSitemapIndex(xml) {
  return /<sitemapindex[\s>]/.test(xml);
}

// "/en/components/button/code/" -> "components/button/code"
function nameFromPath(pathname) {
  return pathname.split("/").filter(Boolean).slice(1).join("/") || "home";
}

// Turns sitemap URLs into scan pages. Only /en/ and /fr/ paths are kept. Each language's
// host can be set with `hostByLang`, which avoids client-side redirects between the EN and FR domains.
export function sitemapPages(urls, { exclude = [], hostByLang = {} } = {}) {
  const excludeRes = exclude.map((p) => new RegExp(p));
  const seen = new Set();
  const pages = [];
  for (const loc of urls) {
    const url = new URL(loc);
    const lang = /^\/(en|fr)(\/|$)/.exec(url.pathname)?.[1];
    if (!lang || excludeRes.some((re) => re.test(url.pathname))) continue;
    if (hostByLang[lang]) url.host = hostByLang[lang];
    url.hash = "";
    const href = url.toString();
    if (seen.has(href)) continue;
    seen.add(href);
    pages.push({ name: nameFromPath(url.pathname), url: href, lang, fromSitemap: true });
  }
  return pages;
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { Accept: "application/xml,text/xml" } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

// Follows sitemap indexes (one level of nesting is enough for most sites).
export async function fetchSitemapUrls(url, depth = 0) {
  const xml = await fetchText(url);
  const locs = parseLocs(xml);
  if (!isSitemapIndex(xml)) return locs;
  if (depth > 2) return [];
  const nested = await Promise.all(locs.map((loc) => fetchSitemapUrls(loc, depth + 1)));
  return nested.flat();
}

// Config pages first, then sitemap pages that aren't already listed (matched by URL), optionally sampled.
export async function resolveProductPages(product) {
  if (!product.sitemap) return product.pages;
  const discovered = sitemapPages(await fetchSitemapUrls(product.sitemap.url), product.sitemap);
  const listed = new Set(product.pages.map((p) => p.url));
  const candidates = discovered.filter((p) => !listed.has(p.url));
  const { size, seed } = product.sitemap.sample ?? {};
  return [...product.pages, ...(size ? samplePages(candidates, size, seed) : candidates)];
}

// Small deterministic PRNG (mulberry32) seeded from a string, so the same seed picks the same pages.
function seededRandom(seed = "") {
  let a = [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 1779033703);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Picks `size` pages split evenly across languages, using a seeded shuffle. Keeps sitemap order.
export function samplePages(pages, size, seed) {
  if (pages.length <= size) return pages;
  const random = seededRandom(seed);
  const langs = [...new Set(pages.map((p) => p.lang))];
  const picked = new Set();
  langs.forEach((lang, i) => {
    const quota = Math.floor(size / langs.length) + (i < size % langs.length ? 1 : 0);
    const pool = pages.filter((p) => p.lang === lang);
    for (let j = pool.length - 1; j > 0; j--) {
      const k = Math.floor(random() * (j + 1));
      [pool[j], pool[k]] = [pool[k], pool[j]];
    }
    pool.slice(0, quota).forEach((p) => picked.add(p));
  });
  return pages.filter((p) => picked.has(p));
}

export function cleanTitle(title, suffix) {
  const t = (title ?? "").trim();
  if (!t) return null;
  return suffix && t.endsWith(suffix) ? t.slice(0, -suffix.length).trim() : t;
}
