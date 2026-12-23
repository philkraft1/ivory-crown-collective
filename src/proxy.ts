import { NextResponse, type NextRequest } from "next/server";
import { rejectDisallowedBrowserPost } from "@/lib/security/browser-post";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Stripe webhooks authenticate via signature — skip browser Origin checks.
  // CSP reports are browser-initiated and may omit Origin; handle in-route.
  if (pathname === "/api/stripe/webhook" || pathname === "/api/csp-report") {
    return NextResponse.next();
  }

  if (request.method !== "POST") {
    return NextResponse.next();
  }

  if (pathname !== "/api/contact" && pathname !== "/api/checkout") {
    return NextResponse.next();
  }

  const blocked = await rejectDisallowedBrowserPost(
    request,
    pathname === "/api/contact" ? "contact" : "checkout",
  );
  if (blocked) return blocked;

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
