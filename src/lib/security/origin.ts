import { getConfiguredSiteOrigin, isProduction } from "@/lib/security/env";

function normalizeOrigin(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function addOrigin(origins: Set<string>, raw: string | undefined) {
  const value = raw?.trim();
  if (!value) return;

  try {
    const url = new URL(value.startsWith("http") ? value : `https://${value}`);
    origins.add(url.origin);
  } catch {
    /* ignore invalid host values */
  }
}

function addWwwAndApex(origins: Set<string>, origin: string) {
  try {
    const url = new URL(origin);
    if (url.hostname.startsWith("www.")) {
      origins.add(`${url.protocol}//${url.hostname.slice(4)}`);
    } else {
      origins.add(`${url.protocol}//www.${url.hostname}`);
    }
  } catch {
    /* ignore */
  }
}

/** Origins allowed to call browser-facing POST APIs. */
export function allowedOrigins(): string[] {
  const origins = new Set<string>();
  const configured = getConfiguredSiteOrigin();
  if (configured) {
    origins.add(configured);
    addWwwAndApex(origins, configured);
  }

  if (!isProduction()) {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }

  // Preview and unique deploy URLs. Netlify sets these on production and previews.
  addOrigin(origins, process.env.URL);
  addOrigin(origins, process.env.DEPLOY_PRIME_URL);
  addOrigin(origins, process.env.DEPLOY_URL);

  // Vercel sets these on production and preview deployments.
  addOrigin(origins, process.env.VERCEL_URL);
  addOrigin(origins, process.env.VERCEL_BRANCH_URL);
  addOrigin(origins, process.env.VERCEL_PROJECT_PRODUCTION_URL);

  return [...origins];
}

/**
 * Returns true when the request appears to come from an allowed same-site origin.
 * Prefers Origin; falls back to Referer. Missing both → reject (except webhook path handled elsewhere).
 */
export function isAllowedBrowserOrigin(request: Request): boolean {
  const allowed = allowedOrigins();
  if (allowed.length === 0) return false;

  const originHeader = request.headers.get("origin");
  if (originHeader) {
    const origin = normalizeOrigin(originHeader);
    return Boolean(origin && allowed.includes(origin));
  }

  const referer = request.headers.get("referer");
  if (referer) {
    const origin = normalizeOrigin(referer);
    return Boolean(origin && allowed.includes(origin));
  }

  return false;
}
