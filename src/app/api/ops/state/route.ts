import { NextResponse } from "next/server";
import { placesConfigured } from "@/lib/ops/places";
import { quotaFromUsage } from "@/lib/ops/places-quota";
import { quotaFromModelUsage } from "@/lib/ops/model-quota";
import { modelConfigured, speechConfigured } from "@/lib/ops/model";
import { usingDevOpsPassword } from "@/lib/ops/auth";
import { guardOpsRequest } from "@/lib/ops/guard";
import { readOpsState } from "@/lib/ops/store";

export async function GET(request: Request) {
  const blocked = guardOpsRequest(request);
  if (blocked) return blocked;

  try {
    const state = await readOpsState();
    return NextResponse.json({
      leads: state.leads,
      messages: state.messages,
      run: state.run,
      placesLive: placesConfigured(),
      placesQuota: quotaFromUsage(state.placesUsage),
      modelQuota: quotaFromModelUsage(state.modelUsage),
      modelLive: modelConfigured(),
      speechLive: speechConfigured(),
      devPassword: usingDevOpsPassword(),
    });
  } catch {
    return NextResponse.json(
      { error: "Ops store is not configured." },
      { status: 503 },
    );
  }
}
