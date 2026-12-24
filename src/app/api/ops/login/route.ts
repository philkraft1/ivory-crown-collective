import { NextResponse } from "next/server";
import { isAllowedBrowserOrigin } from "@/lib/security/origin";
import { isProduction } from "@/lib/security/env";
import {
  createSessionValue,
  OPS_COOKIE,
  opsAuthConfigured,
  passwordMatches,
  sessionCookieOptions,
} from "@/lib/ops/auth";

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

  if (!passwordMatches(password)) {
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
