export const SEARCH_DOOR = {
  id: "seo-ago-geo",
  href: "/services/seo-ago-geo",
  title: "SEO, AGO & GEO",
  line: "A site, search work, and a month of care.",
  lede: "Packages that put a site live, keep it findable in Google and in AI answers, and cover the month after launch.",
  interest: "SEO, AGO and GEO",
} as const;

export type SearchTierId = "pro" | "ultra" | "ultimate";

export type SearchTier = {
  id: SearchTierId;
  name: "Pro" | "Ultra" | "Ultimate";
  audience: string;
  summary: string;
  featured: boolean;
  siteOfferingId: "site-pro" | "site-ultra" | "site-ultimate";
  searchOfferingId: "search-pro-month" | "search-ultra-month" | "search-ultimate-month";
  careOfferingId: "monthly-site-care" | "monthly-site-app-care" | "monthly-full-support";
  bundleOfferingId: "bundle-pro-first" | "bundle-ultra-first" | "bundle-ultimate-first";
  ongoingOfferingId:
    | "search-care-pro-month"
    | "search-care-ultra-month"
    | "search-care-ultimate-month";
  siteIncluded: readonly string[];
  searchIncluded: readonly string[];
  careIncluded: readonly string[];
};

export const SEARCH_TIERS: readonly SearchTier[] = [
  {
    id: "pro",
    name: "Pro",
    audience: "One location, a clear first site",
    summary:
      "A focused site, monthly search work for one location, and a light month of care after launch.",
    featured: false,
    siteOfferingId: "site-pro",
    searchOfferingId: "search-pro-month",
    careOfferingId: "monthly-site-care",
    bundleOfferingId: "bundle-pro-first",
    ongoingOfferingId: "search-care-pro-month",
    siteIncluded: [
      "Up to 6 pages",
      "A layout that holds on a phone",
      "Titles and meta on each page",
      "A clear contact path",
    ],
    searchIncluded: [
      "One location or service area",
      "About 10 keywords tracked",
      "Google Business Profile setup and posts",
      "FAQ and schema on key pages",
      "Two pages improved each month",
      "10 AI prompts tracked, with a monthly report",
    ],
    careIncluded: [
      "Updates on up to 3 pages",
      "1 plugin, installed and checked",
      "One check-in on the finished work",
    ],
  },
  {
    id: "ultra",
    name: "Ultra",
    audience: "A few towns, a fuller site",
    summary:
      "A larger site, search work across a few locations, and care that also covers a small web app.",
    featured: true,
    siteOfferingId: "site-ultra",
    searchOfferingId: "search-ultra-month",
    careOfferingId: "monthly-site-app-care",
    bundleOfferingId: "bundle-ultra-first",
    ongoingOfferingId: "search-care-ultra-month",
    siteIncluded: [
      "Up to 12 pages",
      "On-page SEO on the main pages",
      "LocalBusiness schema",
      "Stronger service pages",
    ],
    searchIncluded: [
      "Up to 3 locations or service areas",
      "About 25 keywords tracked",
      "Weekly Google Business Profile posts",
      "Four pages improved each month",
      "Citation cleanup",
      "25 AI prompts tracked, with a report and a call",
    ],
    careIncluded: [
      "Updates on up to 8 pages",
      "3 plugins, installed and checked",
      "One opt-in form on a page you already have",
      "Small fixes to an existing web app",
    ],
  },
  {
    id: "ultimate",
    name: "Ultimate",
    audience: "The full set",
    summary:
      "The widest site, the full search month, and the full month of care, with a faster reply.",
    featured: false,
    siteOfferingId: "site-ultimate",
    searchOfferingId: "search-ultimate-month",
    careOfferingId: "monthly-full-support",
    bundleOfferingId: "bundle-ultimate-first",
    ongoingOfferingId: "search-care-ultimate-month",
    siteIncluded: [
      "Up to 20 pages",
      "Service and area pages",
      "Fuller schema across the site",
      "Copy polish on the pages in the build",
    ],
    searchIncluded: [
      "A wider service area",
      "About 50 keywords tracked",
      "Eight pages improved each month",
      "More citations, plus a competitor gap pass",
      "50 AI prompts tracked",
      "A report and a call every two weeks",
    ],
    careIncluded: [
      "Updates on up to 15 pages",
      "5 plugins, installed and checked",
      "One opt-in form and one email-tool connection",
      "App fixes, plus IT or integration support",
      "A faster reply during the order",
    ],
  },
] as const;

export const SEARCH_COMPARE_ROWS = [
  {
    label: "Website",
    values: ["Up to 6 pages", "Up to 12 pages", "Up to 20 pages"],
  },
  {
    label: "Search month",
    values: [
      "1 location, about 10 keywords, 2 pages",
      "Up to 3 locations, about 25 keywords, 4 pages",
      "Wider area, about 50 keywords, 8 pages",
    ],
  },
  {
    label: "AI answers",
    values: ["10 prompts tracked", "25 prompts tracked", "50 prompts, plus a gap pass"],
  },
  {
    label: "Monthly care",
    values: ["Site care", "Site and app care", "Full monthly support"],
  },
  {
    label: "Reporting",
    values: ["Monthly report", "Report and a call", "Report and a call every two weeks"],
  },
] as const;

export const SITE_BUILD_OPTIONS = [
  { id: "none", label: "I already have a site", offeringId: null },
  { id: "pro", label: "Pro site", offeringId: "site-pro" },
  { id: "ultra", label: "Ultra site", offeringId: "site-ultra" },
  { id: "ultimate", label: "Ultimate site", offeringId: "site-ultimate" },
] as const;

export const SEARCH_MONTH_OPTIONS = [
  { id: "none", label: "No search month", offeringId: null },
  { id: "pro", label: "Pro search", offeringId: "search-pro-month" },
  { id: "ultra", label: "Ultra search", offeringId: "search-ultra-month" },
  { id: "ultimate", label: "Ultimate search", offeringId: "search-ultimate-month" },
] as const;

export const CARE_MONTH_OPTIONS = [
  { id: "none", label: "No care month", offeringId: null },
  { id: "site", label: "Site care", offeringId: "monthly-site-care" },
  { id: "site-app", label: "Site and app care", offeringId: "monthly-site-app-care" },
  { id: "full", label: "Full monthly support", offeringId: "monthly-full-support" },
] as const;

export const BUILDER_SITE_IDS = ["site-pro", "site-ultra", "site-ultimate"] as const;
export const BUILDER_SEARCH_IDS = [
  "search-pro-month",
  "search-ultra-month",
  "search-ultimate-month",
] as const;
export const BUILDER_CARE_IDS = [
  "monthly-site-care",
  "monthly-site-app-care",
  "monthly-full-support",
] as const;

export const BUILDER_OFFERING_IDS = [
  ...BUILDER_SITE_IDS,
  ...BUILDER_SEARCH_IDS,
  ...BUILDER_CARE_IDS,
] as const;

export type BuilderOfferingId = (typeof BUILDER_OFFERING_IDS)[number];

export function isBuilderOfferingId(id: string): id is BuilderOfferingId {
  return (BUILDER_OFFERING_IDS as readonly string[]).includes(id);
}

export function builderSelectionError(ids: readonly string[]): string | null {
  if (ids.length === 0) return "Choose at least one service.";
  if (ids.length > 3) return "Choose one site, one search month, and one care month.";
  if (new Set(ids).size !== ids.length) return "Each service can be chosen once.";
  if (ids.some((id) => !isBuilderOfferingId(id))) {
    return "That combination cannot be paid here.";
  }

  const siteCount = ids.filter((id) =>
    (BUILDER_SITE_IDS as readonly string[]).includes(id),
  ).length;
  const searchCount = ids.filter((id) =>
    (BUILDER_SEARCH_IDS as readonly string[]).includes(id),
  ).length;
  const careCount = ids.filter((id) =>
    (BUILDER_CARE_IDS as readonly string[]).includes(id),
  ).length;

  if (siteCount > 1 || searchCount > 1 || careCount > 1) {
    return "Choose one site, one search month, and one care month.";
  }

  return null;
}

export function packageMailto(subject: string, body: string, email: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
