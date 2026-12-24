import { NextResponse } from "next/server";
import { OPS_COOKIE, sessionCookieOptions } from "@/lib/ops/auth";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(OPS_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  return response;
}
