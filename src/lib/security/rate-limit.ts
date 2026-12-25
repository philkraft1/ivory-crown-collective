import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { hasUpstashConfig, isProduction } from "@/lib/security/env";

type LimitKind = "contact" | "checkout" | "ops-login";

const LIMITS: Record<
  LimitKind,
  { tokens: number; window: `${number} m`; prefix: string }
> = {
  contact: { tokens: 3, window: "10 m", prefix: "icc:rl:contact" },
  checkout: { tokens: 5, window: "10 m", prefix: "icc:rl:checkout" },
  "ops-login": { tokens: 5, window: "15 m", prefix: "icc:rl:ops-login" },
};

let redis: Redis | null = null;
const limiters = new Map<LimitKind, Ratelimit>();

function getRedis(): Redis | null {
  if (!hasUpstashConfig()) return null;
  if (!redis) {
    redis = Redis.fromEnv();
  }
  return redis;
}

function getLimiter(kind: LimitKind): Ratelimit | null {
  const client = getRedis();
  if (!client) return null;

  const existing = limiters.get(kind);
  if (existing) return existing;

  const config = LIMITS[kind];
  const limiter = new Ratelimit({
    redis: client,
    limiter: Ratelimit.slidingWindow(config.tokens, config.window),
    prefix: config.prefix,
    analytics: false,
  });

  limiters.set(kind, limiter);
  return limiter;
}

export function clientIp(request: Request): string {
  // Prefer platform-set client IP headers. The first X-Forwarded-For hop is
  // visitor-controlled unless a trusted proxy overwrites it.
  const vercelForwarded = request.headers.get("x-vercel-forwarded-for")?.trim();
  const vercelIp = vercelForwarded
    ?.split(",")
    .map((hop) => hop.trim())
    .find(Boolean);
  const platformIp =
    request.headers.get("x-nf-client-connection-ip")?.trim() ||
    vercelIp ||
    request.headers.get("cf-connecting-ip")?.trim() ||
    request.headers.get("x-real-ip")?.trim();
  if (platformIp) return platformIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((hop) => hop.trim())
      .filter(Boolean);
    const last = hops[hops.length - 1];
    if (last) return last;
  }

  return "unknown";
}

export type RateLimitResult =
  | { ok: true; remaining?: number }
  | { ok: false; status: 429 | 503; error: string; retryAfter?: number };

function missingLimiterResult(): RateLimitResult {
  if (isProduction()) {
    return {
      ok: false,
      status: 503,
      error: "Service temporarily unavailable.",
    };
  }
  // Dev without Upstash: allow through.
  return { ok: true };
}

function retryAfterSeconds(reset: number): number {
  return Math.max(1, Math.ceil((reset - Date.now()) / 1000));
}

function limitExceeded(reset: number): RateLimitResult {
  return {
    ok: false,
    status: 429,
    error: "Too many requests. Please try again shortly.",
    retryAfter: retryAfterSeconds(reset),
  };
}

function limiterFailure(error: unknown): RateLimitResult {
  console.error("Rate limit check failed:", error);
  if (isProduction()) {
    return {
      ok: false,
      status: 503,
      error: "Service temporarily unavailable.",
    };
  }
  return { ok: true };
}

function limitIdentifier(kind: LimitKind, request: Request): string {
  return `${kind}:${clientIp(request)}`;
}

/**
 * Read remaining tokens without consuming one. Used when only some outcomes
 * (failed ops logins) should count against the window.
 */
export async function checkRateLimit(
  kind: LimitKind,
  request: Request,
): Promise<RateLimitResult> {
  const limiter = getLimiter(kind);
  if (!limiter) return missingLimiterResult();

  try {
    const result = await limiter.getRemaining(limitIdentifier(kind, request));
    if (result.remaining <= 0) {
      return limitExceeded(result.reset);
    }
    return { ok: true, remaining: result.remaining };
  } catch (error) {
    return limiterFailure(error);
  }
}

export async function enforceRateLimit(
  kind: LimitKind,
  request: Request,
): Promise<RateLimitResult> {
  const limiter = getLimiter(kind);

  if (!limiter) {
    return missingLimiterResult();
  }

  try {
    const result = await limiter.limit(limitIdentifier(kind, request));

    if (!result.success) {
      return limitExceeded(result.reset);
    }

    return { ok: true, remaining: result.remaining };
  } catch (error) {
    return limiterFailure(error);
  }
}
