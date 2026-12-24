import { NextResponse } from "next/server";
import { leadsToCsv } from "@/lib/ops/csv";
import { guardOpsRequest } from "@/lib/ops/guard";
import { readOpsState } from "@/lib/ops/store";

export async function GET(request: Request) {
  const blocked = guardOpsRequest(request);
  if (blocked) return blocked;
  const state = await readOpsState();
  return new NextResponse(leadsToCsv(state.leads), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="icc-leads.csv"',
    },
  });
}
