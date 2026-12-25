import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { WebsiteAudit, WebsiteState } from "@/lib/ops/types";

const SOCIAL_HOSTS = [
  "facebook.com",
  "fb.com",
  "instagram.com",
  "linktr.ee",
  "tiktok.com",
];

const DIRECTORY_HOSTS = [
  "yelp.com",
  "yellowpages.com",
  "bbb.org",
  "angi.com",
  "homeadvisor.com",
  "mapquest.com",
  "tripadvisor.com",
  "nextdoor.com",
];

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

const EMAIL_BLOCKLIST =
  /noreply|no-reply|donotreply|do-not-reply|privacy|abuse|webmaster|sentry|wixpress|schema\.org|example\.|godaddy|squarespace|cloudflare|wordpress|github\.com|w3\.org/i;

export function extractPublicEmail(html: string, websiteUrl: string): string {
  const found = new Set<string>();
  const mailto = html.matchAll(/mailto:([^"'?\s>]+)/gi);
  for (const match of mailto) {
    const value = decodeURIComponent(match[1] || "")
      .trim()
      .replace(/^\/+/, "")
      .toLowerCase();
    if (value.includes("@")) found.add(value);
  }
  const plain = html.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi);
  for (const match of plain) {
    found.add(match[0].trim().toLowerCase());
  }

  const siteHost = hostOf(websiteUrl);
  const ranked = [...found].filter((email) => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
    if (EMAIL_BLOCKLIST.test(email)) return false;
    if (/\.(png|jpe?g|gif|webp|svg|css|js)$/i.test(email)) return false;
    return true;
  });

  const sameDomain = ranked.find((email) => {
    const domain = email.split("@")[1] || "";
    return siteHost && (domain === siteHost || siteHost.endsWith(`.${domain}`) || domain.endsWith(`.${siteHost}`));
  });
  return sameDomain || ranked[0] || "";
}

export function classifyWebsiteUrl(url: string): WebsiteState {
  if (!url.trim()) return "none listed";
  const host = hostOf(url);
  if (SOCIAL_HOSTS.some((item) => host === item || host.endsWith(`.${item}`))) {
    return "social-only";
  }
  if (DIRECTORY_HOSTS.some((item) => host === item || host.endsWith(`.${item}`))) {
    return "directory-only";
  }
  return "live site";
}

function isPrivateIp(ip: string): boolean {
  if (ip === "127.0.0.1" || ip === "::1" || ip === "0.0.0.0") return true;
  if (ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("169.254.")) {
    return true;
  }
  const parts = ip.split(".").map(Number);
  if (parts.length === 4 && parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) {
    return true;
  }
  return false;
}

async function assertPublicHttpUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only http(s) URLs can be audited.");
  }
  const host = url.hostname;
  if (host === "localhost" || host.endsWith(".local")) {
    throw new Error("Local hosts cannot be audited.");
  }
  if (isIP(host) && isPrivateIp(host)) {
    throw new Error("Private addresses cannot be audited.");
  }
  const resolved = await lookup(host, { all: true });
  if (resolved.some((entry) => isPrivateIp(entry.address))) {
    throw new Error("Private addresses cannot be audited.");
  }
  return url;
}

function scoreQuality(audit: Omit<WebsiteAudit, "quality">): number {
  if (audit.broken) return 1;
  if (audit.parkedOrSocial) return 2;
  let score = 10;
  if (!audit.https) score -= 2;
  if (!audit.mobileViewport) score -= 2;
  if (!audit.hasTitle) score -= 1;
  if (!audit.hasDescription) score -= 1;
  if (!audit.hasContactPath) score -= 2;
  if (audit.stale) score -= 2;
  return Math.max(1, Math.min(10, score));
}

export async function auditWebsite(url: string): Promise<WebsiteAudit> {
  const notes: string[] = [];
  const classified = classifyWebsiteUrl(url);

  try {
    const safe = await assertPublicHttpUrl(url);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(safe, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": "IvoryCrownOps/1.0 (+https://ivorycrowncollective.com)" },
    });
    clearTimeout(timer);

    const finalUrl = response.url || url;
    const html = (await response.text()).slice(0, 200_000);
    const lower = html.toLowerCase();
    const https = finalUrl.startsWith("https://");
    const mobileViewport = /<meta[^>]+name=["']viewport["']/i.test(html);
    const hasTitle = /<title>[^<]{3,}<\/title>/i.test(html);
    const hasDescription = /<meta[^>]+name=["']description["'][^>]*>/i.test(html);
    const hasContactPath =
      /tel:|mailto:|contact|book now|schedule/i.test(html);
    const broken = !response.ok;
    const parkedOrSocial =
      classified !== "live site" ||
      /domain is for sale|buy this domain|parked free|godaddy/i.test(lower);
    const yearMatch = html.match(/copyright\s*(?:©|&copy;)?\s*(20\d{2})/i);
    const stale = Boolean(yearMatch && Number(yearMatch[1]) <= new Date().getFullYear() - 4);

    if (!https) notes.push("The site is HTTP only.");
    if (!mobileViewport) notes.push("No mobile viewport tag.");
    if (!hasTitle) notes.push("Missing a useful page title.");
    if (!hasDescription) notes.push("Missing a meta description.");
    if (!hasContactPath) notes.push("No clear contact path.");
    if (broken) notes.push(`The site returned HTTP ${response.status}.`);
    if (parkedOrSocial) notes.push("The URL looks parked, social, or directory-only.");
    if (stale) notes.push("Copyright year looks stale.");
    if (notes.length === 0) notes.push("The live site already covers the basics.");

    const draft = {
      url,
      finalUrl,
      https,
      mobileViewport,
      hasTitle,
      hasDescription,
      hasContactPath,
      broken,
      parkedOrSocial,
      stale,
      notes,
      email: extractPublicEmail(html, finalUrl || url),
    };
    return { ...draft, quality: scoreQuality(draft) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Audit failed.";
    const draft = {
      url,
      https: url.startsWith("https://"),
      mobileViewport: false,
      hasTitle: false,
      hasDescription: false,
      hasContactPath: false,
      broken: true,
      parkedOrSocial: classified !== "live site",
      stale: false,
      notes: [`Could not load the site: ${message}`],
    };
    return { ...draft, quality: scoreQuality(draft) };
  }
}

export async function verifyIndependentSite(
  listedUrl: string,
  verifiedHint?: string,
): Promise<{ url: string; state: WebsiteState }> {
  const candidate = (verifiedHint || listedUrl || "").trim();
  if (!candidate) return { url: "", state: "none listed" };
  return { url: candidate, state: classifyWebsiteUrl(candidate) };
}
