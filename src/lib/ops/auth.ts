import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { isProduction } from "@/lib/security/env";

export const OPS_COOKIE = "icc_ops_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;
const DEV_PASSWORD = "icc-ops-dev";

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(sha256(a), sha256(b));
}

export function getOpsPassword(): string | null {
  const configured = process.env.OPS_PASSWORD?.trim();
  if (configured) return configured;
  if (!isProduction()) return DEV_PASSWORD;
  return null;
}

export function opsAuthConfigured(): boolean {
  return Boolean(getOpsPassword());
}

export function usingDevOpsPassword(): boolean {
  return !process.env.OPS_PASSWORD?.trim() && !isProduction();
}

function sessionSecret(): string | null {
  return (
    process.env.OPS_SESSION_SECRET?.trim() ||
    getOpsPassword()
  );
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function passwordMatches(candidate: string): boolean {
  const expected = getOpsPassword();
  if (!expected) return false;
  return safeEqual(candidate, expected);
}

export function createSessionValue(): string | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = `${expiresAt}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function sessionValueIsValid(value: string | undefined): boolean {
  const secret = sessionSecret();
  if (!secret || !value) return false;
  const [payload, signature] = value.split(".");
  if (!payload || !signature) return false;
  const expected = sign(payload, secret);
  if (signature.length !== expected.length) return false;
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return false;
  }
  const expiresAt = Number(payload);
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isProduction(),
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  };
}

export async function readOpsSession(): Promise<boolean> {
  const store = await cookies();
  return sessionValueIsValid(store.get(OPS_COOKIE)?.value);
}

export function requestHasOpsSession(request: Request): boolean {
  const cookie = request.headers.get("cookie") || "";
  const match = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${OPS_COOKIE}=`));
  if (!match) return false;
  return sessionValueIsValid(decodeURIComponent(match.slice(OPS_COOKIE.length + 1)));
}
