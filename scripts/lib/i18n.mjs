// UI strings for the dashboard. French translations should be reviewed by a translator before publishing.

export const STRINGS = {
  en: {
    siteTitle: "CDS Platform Accessibility",
    siteIntro: "A transparent view of accessibility across CDS platform products, based on automated WCAG 2.2 AA testing and tracked issues.",
    nav: { label: "Main menu", overview: "Overview", issues: "Issues", delivery: "Delivery practices", methodology: "Methodology" },
    status: { "on-track": "On track", "needs-work": "Needs work", "at-risk": "At risk", "no-data": "No data" },
    statusCol: "Status",
    automatedScore: "Automated WCAG 2.2 AA score",
    automatedScoreShort: "Automated score",
    lighthouse: "Lighthouse accessibility",
    pagesScanned: "pages scanned",
    pagesScannedCol: "Pages scanned",
    openIssues: "open GitHub issues",
    openIssuesCol: "Open GitHub issues",
    resolvedThisQuarter: "resolved this quarter",
    resolvedThisQuarterCol: "Resolved this quarter",
    criticalSerious: "Critical / serious rules failing",
    viewDetails: (name) => `View ${name} details`,
    lastScan: (d) => `Last automated scan: ${d}`,
    noScan: "No automated scan yet. Run npm run scan.",
    overallTitle: "Platform at a glance",
    overallScore: "Average automated score across products",
    totalOpen: "Open accessibility issues on GitHub",
    totalPages: "Pages scanned",
    comparisonTitle: "Product comparison",
    comparisonCaption: "Accessibility metrics by product",
    product: "Product",
    trendTitle: "Accessibility trend",
    trendIntro: "Automated score per scan. History builds up each time the scanner runs.",
    trendSingle: "Only one scan so far. Run the scanner again later to see a trend.",
    trendTable: "Show trend data as a table",
    scanDate: "Scan date",
    overall: "Overall",
    findingsTitle: "Key findings",
    findings: {
      highest: (names, count, s) => `${names} ${count > 1 ? "share" : "has"} the highest automated score (${s}).`,
      mostIssues: (p, n) => `${p} has the most open accessibility issues on GitHub (${n}).`,
      shared: (n, rule) => `${n} automated rule(s) fail in more than one product, for example "${rule}". Fixing these in shared components could help every product.`,
      noShared: "No automated rule fails in more than one product.",
      authMissing: (n) => `${n} signed-in page(s) were not scanned. Run npm run login, then npm run scan.`,
      trend: (from, to, delta) => `Overall automated score moved from ${from} to ${to} (${delta}) since the first scan.`,
    },
    caveatTitle: "Automated testing has limits",
    caveat: "Automated tools find only part of the accessibility barriers people face. Scores here show which automated WCAG checks pass. They do not certify WCAG conformance. Manual audits and feedback from people with disabilities are still needed.",
    pagesTitle: "Pages tested",
    pagesCaption: (n) => `Automated results for ${n}`,
    page: "Page",
    type: "Type",
    public: "Public",
    signedIn: "Signed in",
    scannedOn: (d) => `Scanned ${d}`,
    language: "Language",
    result: "Result",
    violations: "Rules failing",
    pageStatus: {
      "auth-required": "Not scanned: sign-in required",
      skipped: "Not scanned: not configured",
      error: "Not scanned: error",
    },
    topViolationsTitle: "Most common automated failures",
    topViolationsCaption: (n) => `Failing axe-core rules for ${n}, most severe first`,
    rule: "Rule",
    impact: "Impact",
    impactLevels: { critical: "Critical", serious: "Serious", moderate: "Moderate", minor: "Minor" },
    wcag: "WCAG criteria",
    pagesAffected: "Pages affected",
    showPages: (n) => `Show ${n} pages`,
    elements: "Elements",
    noViolations: "No automated failures found on scanned pages.",
    issuesTitle: "Issues",
    issuesIntro: "Issues labelled for accessibility in each product's GitHub repositories. Teams label issues differently, so compare counts with care.",
    sources: "Sources",
    issuesByQuarter: "Accessibility issues by fiscal quarter",
    issuesByQuarterCaption: (n) => `Accessibility issues for ${n} by fiscal quarter`,
    quarter: "Fiscal quarter",
    openAtEnd: "Open at end of quarter",
    opened: "Opened",
    resolved: "Resolved",
    openIssuesList: (n) => `Open issues (${n})`,
    showOpenIssues: (n) => `Show ${n} open issues`,
    noOpenIssues: "No open accessibility issues.",
    opened_on: "Opened",
    sharedTitle: "Automated failures shared across products",
    sharedIntro: "These rules fail in more than one product. They are good candidates for fixes in the GC Design System.",
    sharedCaption: "Automated rules failing in more than one product",
    products: "Products",
    githubFetched: (d) => `GitHub data fetched: ${d}`,
    noGithub: "No GitHub data yet. Run npm run github.",
    methodologyTitle: "Methodology",
    languageSelect: "Choose a language",
    delivery: {
      title: "Delivery practices",
      intro: "How accessibility is embedded across the product delivery lifecycle for each CDS product.",
      panelTitle: "Accessibility in delivery",
      panelText: "A comparison of key accessibility practices across the product delivery process, from planning to testing and iteration.",
      legend: "Legend",
      status: {
        yes: "Practiced and evidenced",
        no: "Not practiced or not applicable",
        unknown: "Not yet assessed",
      },
      dateLegend: "August 2026",
      dateLegendText: "Month of the most recent session or audit",
      practiceCol: "Delivery process and practices",
      caption: "Accessibility practices by product",
      mostRecent: "Most recent:",
      note: "Teams report their own practices. Dates show the most recent Fable testing session or third-party audit.",
    },
  },
  fr: {
    siteTitle: "Accessibilité de la plateforme du SNC",
    siteIntro: "Un portrait transparent de l'accessibilité des produits de plateforme du SNC, fondé sur des tests automatisés WCAG 2.2 AA et les enjeux suivis.",
    nav: { label: "Menu principal", overview: "Aperçu", issues: "Enjeux", delivery: "Pratiques de livraison", methodology: "Méthodologie" },
    status: { "on-track": "En bonne voie", "needs-work": "À améliorer", "at-risk": "À risque", "no-data": "Aucune donnée" },
    statusCol: "Statut",
    automatedScore: "Note automatisée WCAG 2.2 AA",
    automatedScoreShort: "Note automatisée",
    lighthouse: "Accessibilité Lighthouse",
    pagesScanned: "pages analysées",
    pagesScannedCol: "Pages analysées",
    openIssues: "enjeux GitHub ouverts",
    openIssuesCol: "Enjeux GitHub ouverts",
    resolvedThisQuarter: "résolus ce trimestre",
    resolvedThisQuarterCol: "Résolus ce trimestre",
    criticalSerious: "Règles critiques / graves en échec",
    viewDetails: (name) => `Voir les détails : ${name}`,
    lastScan: (d) => `Dernière analyse automatisée : ${d}`,
    noScan: "Aucune analyse automatisée pour l'instant. Exécutez npm run scan.",
    overallTitle: "La plateforme en un coup d'œil",
    overallScore: "Note automatisée moyenne des produits",
    totalOpen: "Enjeux d'accessibilité ouverts sur GitHub",
    totalPages: "Pages analysées",
    comparisonTitle: "Comparaison des produits",
    comparisonCaption: "Indicateurs d'accessibilité par produit",
    product: "Produit",
    trendTitle: "Tendance de l'accessibilité",
    trendIntro: "Note automatisée par analyse. L'historique s'enrichit à chaque exécution de l'outil d'analyse.",
    trendSingle: "Une seule analyse pour l'instant. Relancez l'analyse plus tard pour voir une tendance.",
    trendTable: "Afficher les données de tendance sous forme de tableau",
    scanDate: "Date de l'analyse",
    overall: "Global",
    findingsTitle: "Constats clés",
    findings: {
      highest: (names, count, s) => `${names} ${count > 1 ? "partagent" : "obtient"} la note automatisée la plus élevée (${s}).`,
      mostIssues: (p, n) => `${p} compte le plus d'enjeux d'accessibilité ouverts sur GitHub (${n}).`,
      shared: (n, rule) => `${n} règle(s) automatisée(s) échouent dans plus d'un produit, par exemple « ${rule} ». Les corriger dans des composants communs pourrait profiter à tous les produits.`,
      noShared: "Aucune règle automatisée n'échoue dans plus d'un produit.",
      authMissing: (n) => `${n} page(s) nécessitant une connexion n'ont pas été analysées. Exécutez npm run login, puis npm run scan.`,
      trend: (from, to, delta) => `La note automatisée globale est passée de ${from} à ${to} (${delta}) depuis la première analyse.`,
    },
    caveatTitle: "Les tests automatisés ont des limites",
    caveat: "Les outils automatisés ne détectent qu'une partie des obstacles à l'accessibilité. Les notes indiquent quelles vérifications WCAG automatisées réussissent. Elles ne certifient pas la conformité aux WCAG. Des audits manuels et la rétroaction de personnes en situation de handicap restent nécessaires.",
    pagesTitle: "Pages testées",
    pagesCaption: (n) => `Résultats automatisés pour ${n}`,
    page: "Page",
    type: "Type",
    public: "Publique",
    signedIn: "Connecté",
    scannedOn: (d) => `Analysée le ${d}`,
    language: "Langue",
    result: "Résultat",
    violations: "Règles en échec",
    pageStatus: {
      "auth-required": "Non analysée : connexion requise",
      skipped: "Non analysée : non configurée",
      error: "Non analysée : erreur",
    },
    topViolationsTitle: "Échecs automatisés les plus fréquents",
    topViolationsCaption: (n) => `Règles axe-core en échec pour ${n}, les plus graves en premier`,
    rule: "Règle",
    impact: "Incidence",
    impactLevels: { critical: "Critique", serious: "Grave", moderate: "Modérée", minor: "Mineure" },
    wcag: "Critères WCAG",
    pagesAffected: "Pages touchées",
    showPages: (n) => `Afficher les ${n} pages`,
    elements: "Éléments",
    noViolations: "Aucun échec automatisé sur les pages analysées.",
    issuesTitle: "Enjeux",
    issuesIntro: "Enjeux étiquetés « accessibilité » dans les dépôts GitHub de chaque produit. Les équipes étiquettent différemment; comparez les chiffres avec prudence.",
    sources: "Sources",
    issuesByQuarter: "Enjeux d'accessibilité par trimestre financier",
    issuesByQuarterCaption: (n) => `Enjeux d'accessibilité pour ${n} par trimestre financier`,
    quarter: "Trimestre financier",
    openAtEnd: "Ouverts à la fin du trimestre",
    opened: "Ouverts",
    resolved: "Résolus",
    openIssuesList: (n) => `Enjeux ouverts (${n})`,
    showOpenIssues: (n) => `Afficher les ${n} enjeux ouverts`,
    noOpenIssues: "Aucun enjeu d'accessibilité ouvert.",
    opened_on: "Ouvert le",
    sharedTitle: "Échecs automatisés communs à plusieurs produits",
    sharedIntro: "Ces règles échouent dans plus d'un produit. Elles sont de bonnes candidates à une correction dans le Système de design GC.",
    sharedCaption: "Règles automatisées en échec dans plus d'un produit",
    products: "Produits",
    githubFetched: (d) => `Données GitHub récupérées : ${d}`,
    noGithub: "Aucune donnée GitHub pour l'instant. Exécutez npm run github.",
    methodologyTitle: "Méthodologie",
    languageSelect: "Choisir une langue",
    delivery: {
      title: "Pratiques de livraison",
      intro: "Comment l'accessibilité est intégrée à chaque étape du cycle de livraison de chaque produit du SNC.",
      panelTitle: "L'accessibilité dans la livraison",
      panelText: "Une comparaison des principales pratiques d'accessibilité tout au long du processus de livraison des produits, de la planification aux tests et à l'itération.",
      legend: "Légende",
      status: {
        yes: "Pratique en place et démontrée",
        no: "Pratique absente ou sans objet",
        unknown: "Pas encore évaluée",
      },
      dateLegend: "août 2026",
      dateLegendText: "Mois de la séance ou de l'audit le plus récent",
      practiceCol: "Processus de livraison et pratiques",
      caption: "Pratiques d'accessibilité par produit",
      mostRecent: "Plus récent :",
      note: "Les équipes déclarent elles-mêmes leurs pratiques. Les dates indiquent la séance de tests Fable ou l'audit par un tiers le plus récent.",
    },
  },
};

const MONTHS = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  fr: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juill.", "août", "sept.", "oct.", "nov.", "déc."],
};

export function formatPct(n, lang) {
  if (n === null || n === undefined) return lang === "fr" ? "s.o." : "n/a";
  const num = new Intl.NumberFormat(`${lang}-CA`, { maximumFractionDigits: 1 }).format(n);
  return lang === "fr" ? `${num}\u00a0%` : `${num}%`;
}

export function formatNumber(n, lang) {
  if (n === null || n === undefined) return lang === "fr" ? "s.o." : "n/a";
  return new Intl.NumberFormat(`${lang}-CA`, { maximumFractionDigits: 1 }).format(n);
}

export function formatDate(iso, lang, withTime = false) {
  if (!iso) return "";
  const opts = withTime
    ? { dateStyle: "long", timeStyle: "short", timeZone: "America/Toronto" }
    : { dateStyle: "long", timeZone: "America/Toronto" };
  return new Intl.DateTimeFormat(`${lang}-CA`, opts).format(new Date(iso));
}

// "YYYY-MM" or "YYYY-MM-DD" → "August 2026" / "août 2026". Parsed as UTC so the month never shifts.
export function formatMonthYear(value, lang) {
  const [year, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(`${lang}-CA`, { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  );
}

export function formatShortDate(iso, lang) {
  return new Intl.DateTimeFormat(`${lang}-CA`, { month: "short", day: "numeric", timeZone: "America/Toronto" }).format(new Date(iso));
}

export function quarterLabel(q, lang) {
  const startMonth = 3 + (q.q - 1) * 3;
  const months = [startMonth % 12, (startMonth + 2) % 12].map((m) => MONTHS[lang][m]);
  const fy = lang === "fr" ? `${q.fy}-${q.fy + 1}` : `${q.fy}–${String(q.fy + 1).slice(2)}`;
  return `${lang === "fr" ? "T" : "Q"}${q.q} ${fy} (${months[0]}–${months[1]})`;
}
