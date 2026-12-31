type ChatTurn = { role: "system" | "user" | "assistant"; content: string };

type ModelTarget = {
  base: string;
  key: string;
  model: string;
};

function trimEnv(name: string): string {
  return process.env[name]?.trim() || "";
}

function resolveModel(): ModelTarget | null {
  const openaiKey = trimEnv("OPENAI_API_KEY");
  const openaiBase = trimEnv("OPENAI_BASE_URL");
  const gatewayKey = trimEnv("NETLIFY_AI_GATEWAY_KEY");
  const groqKey = trimEnv("GROQ_API_KEY");
  const geminiKey = trimEnv("GEMINI_API_KEY") || trimEnv("GOOGLE_GENERATIVE_AI_API_KEY");
  const override = trimEnv("OPS_MODEL");

  if (openaiKey || openaiBase || gatewayKey) {
    return {
      base: openaiBase || trimEnv("NETLIFY_AI_GATEWAY_URL") || "https://api.openai.com/v1",
      key: openaiKey || gatewayKey || "gateway",
      model: override || "gpt-4.1-mini",
    };
  }
  if (groqKey) {
    return {
      base: "https://api.groq.com/openai/v1",
      key: groqKey,
      model: override || "openai/gpt-oss-20b",
    };
  }
  if (geminiKey) {
    return {
      base: "https://generativelanguage.googleapis.com/v1beta/openai",
      key: geminiKey,
      model: override || "gemini-3.8-flash",
    };
  }
  return null;
}

export function modelConfigured(): boolean {
  return resolveModel() !== null;
}

export function speechConfigured(): boolean {
  return Boolean(trimEnv("GROQ_API_KEY"));
}

export async function completeChat(turns: ChatTurn[]): Promise<string | null> {
  const target = resolveModel();
  if (!target) return null;

  try {
    const response = await fetch(`${target.base.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${target.key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: target.model,
        temperature: 0.6,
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

export async function synthesizeSpeech(text: string): Promise<ArrayBuffer | null> {
  const key = trimEnv("GROQ_API_KEY");
  const input = text.replace(/\s+/g, " ").trim();
  if (!key || !input) return null;

  try {
    const response = await fetch("https://api.groq.com/openai/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "canopylabs/orpheus-v1-english",
        voice: trimEnv("OPS_TTS_VOICE") || "hannah",
        input: input.slice(0, 200),
        response_format: "wav",
      }),
    });
    if (!response.ok) return null;
    return await response.arrayBuffer();
  } catch {
    return null;
  }
}
