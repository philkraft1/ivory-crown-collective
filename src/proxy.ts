import { NextResponse, type NextRequest } from "next/server";
import { getConfiguredSiteOrigin, isProduction } from "@/lib/security/env";
import { isAllowedBrowserOrigin } from "@/lib/security/origin";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Stripe webhooks authenticate via signature — skip browser Origin checks.
  // CSP reports are browser-initiated and may omit Origin; handle in-route.
  if (pathname === "/api/stripe/webhook" || pathname === "/api/csp-report") {
    return NextResponse.next();
  }

  if (pathname.startsWith("/ops") || pathname.startsWith("/api/ops")) {
    const response = NextResponse.next();
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    if (request.method !== "POST") return response;
    if (pathname === "/api/ops/login" || pathname.startsWith("/api/ops")) {
      if (isProduction() && !getConfiguredSiteOrigin()) {
        return NextResponse.json(
          { error: "Service temporarily unavailable." },
          { status: 503 },
        );
      }
      if (!isAllowedBrowserOrigin(request) && isProduction()) {
        return NextResponse.json({ error: "Forbidden." }, { status: 403 });
      }
    }
    return response;
  }

  if (request.method !== "POST") {
    return NextResponse.next();
  }

  if (
    pathname !== "/api/contact" &&
    pathname !== "/api/checkout" &&
    !pathname.startsWith("/api/ops")
  ) {
    return NextResponse.next();
  }

  if (isProduction() && !getConfiguredSiteOrigin()) {
    return NextResponse.json(
      { error: "Service temporarily unavailable." },
      { status: 503 },
    );
  }

  // Fast reject at the edge. Handlers repeat origin checks and own rate limits
  // so a Proxy bypass cannot skip authorization or consume the limit twice.
  if (!isAllowedBrowserOrigin(request)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*", "/ops", "/ops/:path*"],
};
