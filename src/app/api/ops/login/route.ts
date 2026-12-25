import { NextResponse } from "next/server";
import { isAllowedBrowserOrigin } from "@/lib/security/origin";
import { isProduction } from "@/lib/security/env";
import {
  checkRateLimit,
  enforceRateLimit,
  type RateLimitResult,
} from "@/lib/security/rate-limit";
import {
  createSessionValue,
  OPS_COOKIE,
  opsAuthConfigured,
  passwordMatches,
  sessionCookieOptions,
} from "@/lib/ops/auth";

const LOGIN_LOCK_ERROR = "Too many login attempts. Please try again later.";

function loginLimitResponse(limited: Extract<RateLimitResult, { ok: false }>) {
  const headers = new Headers();
  if (limited.retryAfter) {
    headers.set("Retry-After", String(limited.retryAfter));
  }
  return NextResponse.json(
    { error: limited.status === 429 ? LOGIN_LOCK_ERROR : limited.error },
    { status: limited.status, headers },
  );
}

export async function POST(request: Request) {
  if (!opsAuthConfigured()) {
    return NextResponse.json(
      { error: "Ops console is not configured." },
      { status: 503 },
    );
  }

  if (isProduction() && !isAllowedBrowserOrigin(request)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  let password = "";
  try {
    const body = (await request.json()) as { password?: string };
    password = body.password?.trim() || "";
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const locked = await checkRateLimit("ops-login", request);
  if (!locked.ok) {
    return loginLimitResponse(locked);
  }

  if (!passwordMatches(password)) {
    const recorded = await enforceRateLimit("ops-login", request);
    if (!recorded.ok) {
      return loginLimitResponse(recorded);
    }
    return NextResponse.json({ error: "Wrong password." }, { status: 401 });
  }

  const value = createSessionValue();
  if (!value) {
    return NextResponse.json(
      { error: "Ops console is not configured." },
      { status: 503 },
    );
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(OPS_COOKIE, value, sessionCookieOptions());
  return response;
}
