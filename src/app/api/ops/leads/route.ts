import { NextResponse } from "next/server";
import { z } from "zod";
import { guardOpsRequest, readOpsJson } from "@/lib/ops/guard";
import { buildManualLead } from "@/lib/ops/manual";
import { readOpsState, updateOpsState } from "@/lib/ops/store";

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.string().trim().min(1).max(80),
  town: z.string().trim().min(1).max(80),
  address: z.string().trim().max(200).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  email: z.string().trim().max(120).optional().default(""),
  websiteUrl: z.string().trim().max(300).optional().default(""),
});

export async function GET(request: Request) {
  const blocked = guardOpsRequest(request);
  if (blocked) return blocked;
  const state = await readOpsState();
  return NextResponse.json({ leads: state.leads });
}

export async function POST(request: Request) {
  const blocked = guardOpsRequest(request, { mutate: true });
  if (blocked) return blocked;

  const body = await readOpsJson(request);
  if (!body.ok) return body.response;
  const parsed = createSchema.safeParse(body.json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Name, type, and town are required." }, { status: 400 });
  }

  const lead = buildManualLead(parsed.data);
  await updateOpsState((state) => {
    state.leads.unshift(lead);
    return state;
  });
  const state = await readOpsState();
  return NextResponse.json({ lead, leads: state.leads });
}
