import { NextResponse } from "next/server";
import { z } from "zod";
import { endPracticeCall, replyToPracticeCall, startPracticeCall } from "@/lib/ops/caller";
import { leadDedupeKeys, nowIso } from "@/lib/ops/ids";
import { approveLead, draftForLead } from "@/lib/ops/closer";
import { guardOpsRequest, readOpsJson } from "@/lib/ops/guard";
import { readOpsState, updateOpsState } from "@/lib/ops/store";
import { CALL_OUTCOMES, LEAD_STATUSES } from "@/lib/ops/types";

export const maxDuration = 60;

const patchSchema = z.object({
  rating: z.number().int().min(1).max(10).optional(),
  email: z.string().trim().max(120).optional(),
  status: z.enum(LEAD_STATUSES).optional(),
  action: z
    .enum(["draft", "approve", "dismiss", "dnc", "approve-call", "call-reply", "call-end"])
    .optional(),
  text: z.string().trim().max(1000).optional(),
  outcome: z.enum(CALL_OUTCOMES).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const blocked = guardOpsRequest(request, { mutate: true });
  if (blocked) return blocked;

  const { id } = await context.params;
  const body = await readOpsJson(request);
  if (!body.ok) return body.response;
  const parsed = patchSchema.safeParse(body.json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update." }, { status: 400 });
  }
  if (
    parsed.data.email !== undefined &&
    parsed.data.email !== "" &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parsed.data.email)
  ) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const state = await readOpsState();
  const lead = state.leads.find((item) => item.id === id);
  if (!lead) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }

  if (parsed.data.action === "draft") {
    const updated = await draftForLead(id);
    const next = await readOpsState();
    return NextResponse.json({ lead: updated, leads: next.leads, messages: next.messages });
  }

  if (parsed.data.action === "approve") {
    const result = await approveLead(id);
    const next = await readOpsState();
    return NextResponse.json({
      lead: result.lead,
      sent: result.sent,
      note: result.note,
      leads: next.leads,
      messages: next.messages,
    });
  }

  if (parsed.data.action === "approve-call") {
    const result = await startPracticeCall(id);
    const next = await readOpsState();
    return NextResponse.json({
      lead: result.lead,
      note: result.note,
      leads: next.leads,
      messages: next.messages,
    });
  }

  if (parsed.data.action === "call-reply") {
    const result = await replyToPracticeCall(id, parsed.data.text ?? "");
    const next = await readOpsState();
    if (!result.lead) {
      return NextResponse.json({ error: result.note }, { status: 400 });
    }
    return NextResponse.json({
      lead: result.lead,
      note: result.note,
      leads: next.leads,
      messages: next.messages,
    });
  }

  if (parsed.data.action === "call-end") {
    const result = await endPracticeCall(id, parsed.data.outcome ?? "ended");
    const next = await readOpsState();
    return NextResponse.json({
      lead: result.lead,
      note: result.note,
      leads: next.leads,
      messages: next.messages,
    });
  }

  const status =
    parsed.data.action === "dismiss"
      ? "dismissed"
      : parsed.data.action === "dnc"
        ? "do not contact"
        : parsed.data.status;

  await updateOpsState((current) => {
    current.leads = current.leads.map((item) =>
      item.id === id
        ? {
            ...item,
            rating: parsed.data.rating ?? item.rating,
            email:
              parsed.data.email === undefined
                ? item.email
                : parsed.data.email.trim(),
            status: status ?? item.status,
            updatedAt: nowIso(),
          }
        : item,
    );
    if (parsed.data.action === "dnc") {
      for (const key of leadDedupeKeys(lead)) {
        if (!current.dnc.includes(key)) current.dnc.push(key);
      }
    }
    return current;
  });

  if (parsed.data.action === "dnc" || parsed.data.action === "dismiss") {
    await endPracticeCall(
      id,
      parsed.data.action === "dnc" ? "do not contact" : "ended",
    );
  }

  const next = await readOpsState();
  return NextResponse.json({
    lead: next.leads.find((item) => item.id === id),
    leads: next.leads,
  });
}
