import { updateOpsState, readOpsState } from "@/lib/ops/store";
import type { ModelQuota, ModelUsage, OpsState } from "@/lib/ops/types";

export type { ModelQuota };

/** Keep desk conversation inside a bounded daily allowance. */
export const MODEL_DAILY_CAP = 80;

/** Monthly cap so a runaway room cannot burn a paid key. */
export const MODEL_MONTHLY_CAP = 1200;

export class ModelQuotaError extends Error {
  quota: ModelQuota;

  constructor(quota: ModelQuota) {
    super(quotaMessage(quota));
    this.name = "ModelQuotaError";
    this.quota = quota;
  }
}

function utcParts(now = new Date()): { day: string; month: string } {
  const day = now.toISOString().slice(0, 10);
  return { day, month: day.slice(0, 7) };
}

export function emptyModelUsage(now = new Date()): ModelUsage {
  const { day, month } = utcParts(now);
  return { day, dayCount: 0, month, monthCount: 0 };
}

export function normalizeModelUsage(
  usage: ModelUsage | undefined,
  now = new Date(),
): ModelUsage {
  const { day, month } = utcParts(now);
  const current = usage ?? emptyModelUsage(now);
  return {
    day,
    dayCount: current.day === day ? current.dayCount : 0,
    month,
    monthCount: current.month === month ? current.monthCount : 0,
  };
}

export function quotaFromModelUsage(
  usage: ModelUsage | undefined,
  now = new Date(),
): ModelQuota {
  const current = normalizeModelUsage(usage, now);
  const remainingToday = Math.max(0, MODEL_DAILY_CAP - current.dayCount);
  const remainingThisMonth = Math.max(0, MODEL_MONTHLY_CAP - current.monthCount);
  return {
    dailyCap: MODEL_DAILY_CAP,
    monthlyCap: MODEL_MONTHLY_CAP,
    usedToday: current.dayCount,
    usedThisMonth: current.monthCount,
    remainingToday,
    remainingThisMonth,
    remaining: Math.min(remainingToday, remainingThisMonth),
  };
}

export function quotaMessage(quota: ModelQuota): string {
  if (quota.remainingThisMonth <= 0) {
    return "This month's conversation-model cap is used up. The desk will answer with the model again next month so usage stays bounded.";
  }
  return `Today's conversation-model cap is used up (${quota.dailyCap} replies per day). The desk will answer with the model again tomorrow so usage stays bounded.`;
}

export async function readModelQuota(): Promise<ModelQuota> {
  const state = await readOpsState();
  return quotaFromModelUsage(state.modelUsage);
}

export async function reserveModelCall(): Promise<ModelQuota> {
  let reserved: ModelQuota | null = null;
  await updateOpsState((state: OpsState) => {
    const usage = normalizeModelUsage(state.modelUsage);
    const quota = quotaFromModelUsage(usage);
    if (quota.remaining <= 0) {
      throw new ModelQuotaError(quota);
    }
    state.modelUsage = {
      ...usage,
      dayCount: usage.dayCount + 1,
      monthCount: usage.monthCount + 1,
    };
    reserved = quotaFromModelUsage(state.modelUsage);
    return state;
  });
  if (!reserved) {
    throw new Error("Could not reserve a model call.");
  }
  return reserved;
}
