import { updateOpsState, readOpsState } from "@/lib/ops/store";
import type { OpsState, PlacesQuota, PlacesUsage } from "@/lib/ops/types";

export type { PlacesQuota };

/** Google Text Search Enterprise free cap is 1,000 requests per month. */
export const PLACES_MONTHLY_FREE_CAP = 1000;

/** 1,000 / 31, rounded down, so a full month stays inside the free cap. */
export const PLACES_DAILY_FREE_CAP = 32;

export class PlacesQuotaError extends Error {
  quota: PlacesQuota;

  constructor(quota: PlacesQuota) {
    super(quotaMessage(quota));
    this.name = "PlacesQuotaError";
    this.quota = quota;
  }
}

function pacificParts(now = new Date()): { day: string; month: string } {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return { day, month: day.slice(0, 7) };
}

export function emptyPlacesUsage(now = new Date()): PlacesUsage {
  const { day, month } = pacificParts(now);
  return { day, dayCount: 0, month, monthCount: 0 };
}

export function normalizePlacesUsage(
  usage: PlacesUsage | undefined,
  now = new Date(),
): PlacesUsage {
  const { day, month } = pacificParts(now);
  const current = usage ?? emptyPlacesUsage(now);
  return {
    day,
    dayCount: current.day === day ? current.dayCount : 0,
    month,
    monthCount: current.month === month ? current.monthCount : 0,
  };
}

export function quotaFromUsage(usage: PlacesUsage | undefined, now = new Date()): PlacesQuota {
  const current = normalizePlacesUsage(usage, now);
  const remainingToday = Math.max(0, PLACES_DAILY_FREE_CAP - current.dayCount);
  const remainingThisMonth = Math.max(0, PLACES_MONTHLY_FREE_CAP - current.monthCount);
  return {
    dailyCap: PLACES_DAILY_FREE_CAP,
    monthlyCap: PLACES_MONTHLY_FREE_CAP,
    usedToday: current.dayCount,
    usedThisMonth: current.monthCount,
    remainingToday,
    remainingThisMonth,
    remaining: Math.min(remainingToday, remainingThisMonth),
  };
}

export function quotaMessage(quota: PlacesQuota): string {
  if (quota.remainingThisMonth <= 0) {
    return "This month's free Google Places searches are used up. Scout will search again next month so the desk stays at $0.";
  }
  return `Today's free Google Places searches are used up (${quota.dailyCap} per day). Scout will search again tomorrow so the desk stays at $0.`;
}

export async function readPlacesQuota(): Promise<PlacesQuota> {
  const state = await readOpsState();
  return quotaFromUsage(state.placesUsage);
}

export async function reservePlacesSearch(): Promise<PlacesQuota> {
  let reserved: PlacesQuota | null = null;
  await updateOpsState((state: OpsState) => {
    const usage = normalizePlacesUsage(state.placesUsage);
    const quota = quotaFromUsage(usage);
    if (quota.remaining <= 0) {
      throw new PlacesQuotaError(quota);
    }
    state.placesUsage = {
      ...usage,
      dayCount: usage.dayCount + 1,
      monthCount: usage.monthCount + 1,
    };
    reserved = quotaFromUsage(state.placesUsage);
    return state;
  });
  if (!reserved) {
    throw new Error("Could not reserve a Places search.");
  }
  return reserved;
}
