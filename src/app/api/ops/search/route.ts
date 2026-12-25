import { NextResponse } from "next/server";
import { z } from "zod";
import { draftNewBookmarks } from "@/lib/ops/closer";
import { guardOpsRequest, readOpsJson } from "@/lib/ops/guard";
import { quotaFromUsage } from "@/lib/ops/places-quota";
import { runScoutSearch } from "@/lib/ops/scout";
import { readOpsState } from "@/lib/ops/store";

export const maxDuration = 60;

const bodySchema = z.object({
  category: z.string().trim().max(80).optional().default(""),
  town: z.string().trim().max(80).optional().default(""),
  sweep: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  const blocked = guardOpsRequest(request, { mutate: true });
  if (blocked) return blocked;

  const body = await readOpsJson(request);
  if (!body.ok) return body.response;

  const parsed = bodySchema.safeParse(body.json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid search." }, { status: 400 });
  }

  try {
    const result = await runScoutSearch(parsed.data);
    if (result.kept.length) await draftNewBookmarks();
    const state = await readOpsState();
    return NextResponse.json({
      kept: result.kept.length,
      skipped: result.skipped.length,
      mode: result.mode,
      skippedReasons: result.skipped,
      leads: state.leads,
      messages: state.messages,
      run: state.run,
      placesQuota: quotaFromUsage(state.placesUsage),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Search failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
