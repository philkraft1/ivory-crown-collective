import { NextResponse } from "next/server";
import { getConfiguredSiteOrigin, isProduction } from "@/lib/security/env";
import { isAllowedBrowserOrigin } from "@/lib/security/origin";
import { enforceRateLimit } from "@/lib/security/rate-limit";

type GuardKind = "contact" | "checkout";

const MAX_JSON_BYTES = 16_384;

/**
 * Shared browser POST guard for contact and checkout.
 * Proxy still runs first; handlers must enforce the same checks because
 * Proxy is not an authorization boundary.
 */
export async function guardBrowserPost(
  request: Request,
  kind: GuardKind,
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

export function rejectOversizedBody(request: Request): NextResponse | null {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_JSON_BYTES) {
    return NextResponse.json({ error: "Invalid request." }, { status: 413 });
  }
  return null;
}

export async function readJsonBody(
  request: Request,
): Promise<{ ok: true; json: unknown } | { ok: false; response: NextResponse }> {
  const oversized = rejectOversizedBody(request);
  if (oversized) return { ok: false, response: oversized };

  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Invalid request." }, { status: 415 }),
    };
  }

  try {
    const raw = await request.text();
    if (raw.length > MAX_JSON_BYTES) {
      return {
        ok: false,
        response: NextResponse.json({ error: "Invalid request." }, { status: 413 }),
      };
    }
    return { ok: true, json: JSON.parse(raw) as unknown };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Invalid request." }, { status: 400 }),
    };
  }
}
