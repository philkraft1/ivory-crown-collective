import { NextResponse } from "next/server";
import { getConfiguredSiteOrigin, isProduction } from "@/lib/security/env";
import { isAllowedBrowserOrigin } from "@/lib/security/origin";
import { enforceRateLimit } from "@/lib/security/rate-limit";

/**
 * Origin allowlist + Upstash rate limits for browser POST APIs.
 * Used by `src/proxy.ts` as a first filter and again inside the contact and
 * checkout handlers so a proxy bypass is not an authorization gap.
 */
export async function rejectDisallowedBrowserPost(
  request: Request,
  kind: "contact" | "checkout",
): Promise<NextResponse | null> {
  if (isProduction() && !getConfiguredSiteOrigin()) {
    return NextResponse.json(
      { error: "Service temporarily unavailable." },
      { status: 503 },
    );
  }

  if (!isAllowedBrowserOrigin(request)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const limited = await enforceRateLimit(kind, request);
  if (!limited.ok) {
    const headers = new Headers();
    if (limited.retryAfter) {
      headers.set("Retry-After", String(limited.retryAfter));
    }
    return NextResponse.json(
      { error: limited.error },
      { status: limited.status, headers },
    );
  }

  return null;
}
