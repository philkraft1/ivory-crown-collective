import { NextResponse } from "next/server";
import { z } from "zod";
import { handleUserChat } from "@/lib/ops/chat";
import { guardOpsRequest, readOpsJson } from "@/lib/ops/guard";
import { readOpsState } from "@/lib/ops/store";

export const maxDuration = 60;

const bodySchema = z.object({
  text: z.string().trim().min(1).max(2000),
});

export async function POST(request: Request) {
  const blocked = guardOpsRequest(request, { mutate: true });
  if (blocked) return blocked;

  const body = await readOpsJson(request);
  if (!body.ok) return body.response;

  const parsed = bodySchema.safeParse(body.json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a message." }, { status: 400 });
  }

  try {
    await handleUserChat(parsed.data.text);
    const state = await readOpsState();
    return NextResponse.json({
      leads: state.leads,
      messages: state.messages,
      run: state.run,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Chat failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
