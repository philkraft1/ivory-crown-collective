type ChatTurn = { role: "system" | "user" | "assistant"; content: string };

function gatewayReady(): boolean {
  return Boolean(
    process.env.OPENAI_API_KEY?.trim() ||
      process.env.OPENAI_BASE_URL?.trim() ||
      process.env.NETLIFY_AI_GATEWAY_KEY?.trim(),
  );
}

export function modelConfigured(): boolean {
  return gatewayReady();
}

export async function completeChat(turns: ChatTurn[]): Promise<string | null> {
  if (!gatewayReady()) return null;

  const base =
    process.env.OPENAI_BASE_URL?.trim() ||
    process.env.NETLIFY_AI_GATEWAY_URL?.trim() ||
    "https://api.openai.com/v1";
  const key =
    process.env.OPENAI_API_KEY?.trim() ||
    process.env.NETLIFY_AI_GATEWAY_KEY?.trim() ||
    "gateway";

  try {
    const response = await fetch(`${base.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPS_MODEL?.trim() || "gpt-4.1-mini",
        temperature: 0.3,
        messages: turns,
      }),
    });
    if (!response.ok) return null;
    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return json.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}
