import { NextResponse } from "next/server";
import { isProduction } from "@/lib/security/env";
import { isAllowedBrowserOrigin } from "@/lib/security/origin";
import { opsAuthConfigured, requestHasOpsSession } from "@/lib/ops/auth";

const MAX_JSON_BYTES = 24_576;

export function guardOpsRequest(
  request: Request,
  options: { mutate?: boolean } = {},
): NextResponse | null {
  if (!opsAuthConfigured()) {
    return NextResponse.json(
      { error: "Ops console is not configured." },
      { status: 503 },
    );
  }

  if (!requestHasOpsSession(request)) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  if (options.mutate) {
    if (isProduction() && !isAllowedBrowserOrigin(request)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    if (!isProduction() && request.headers.get("origin") && !isAllowedBrowserOrigin(request)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
  }

  return null;
}

export async function readOpsJson(
  request: Request,
): Promise<{ ok: true; json: unknown } | { ok: false; response: NextResponse }> {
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
