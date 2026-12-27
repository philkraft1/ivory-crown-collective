import { NextResponse } from "next/server";
import { z } from "zod";
import { guardOpsRequest, readOpsJson } from "@/lib/ops/guard";
import { speechConfigured, synthesizeSpeech } from "@/lib/ops/model";

export const maxDuration = 30;

const bodySchema = z.object({
  text: z.string().trim().min(1).max(200),
});

export async function POST(request: Request) {
  const blocked = guardOpsRequest(request, { mutate: true });
  if (blocked) return blocked;

  if (!speechConfigured()) {
    return NextResponse.json({ error: "Natural speech is not configured." }, { status: 503 });
  }

  const body = await readOpsJson(request);
  if (!body.ok) return body.response;
  const parsed = bodySchema.safeParse(body.json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a spoken line." }, { status: 400 });
  }

  const audio = await synthesizeSpeech(parsed.data.text);
  if (!audio) {
    return NextResponse.json({ error: "Could not speak that line." }, { status: 502 });
  }

  return new NextResponse(audio, {
    status: 200,
    headers: {
      "Content-Type": "audio/wav",
      "Cache-Control": "no-store",
    },
  });
}
