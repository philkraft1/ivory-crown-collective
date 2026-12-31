import { endActivePracticeCalls, endPracticeCall, startPracticeCall } from "@/lib/ops/caller";
import { leadDedupeKeys, nowIso } from "@/lib/ops/ids";
import { approveLead, draftForLead, draftNewBookmarks } from "@/lib/ops/closer";
import { completeChat, modelConfigured } from "@/lib/ops/model";
import { quotaFromModelUsage, quotaMessage } from "@/lib/ops/model-quota";
import { appendMessage, readOpsState, updateOpsState } from "@/lib/ops/store";
import { requestScoutCancel, runScoutSearch } from "@/lib/ops/scout";
import type { ChatAuthor, ChatMessage, Lead, OpsState } from "@/lib/ops/types";

const NO_MODEL_REPLY =
  "No conversation model is configured on this desk. Add GROQ_API_KEY, GEMINI_API_KEY, or OPENAI_API_KEY so Scout, Closer, and Caller can interpret requests. I will not invent a reply. Desk commands still work: search plumber in Howell, sweep 732, what do we have, draft, approve, or call a named lead.";

const MODEL_FAILED_REPLY =
  "The conversation model did not return a reply. I will not invent one. Try again in a moment.";

type DeskAction =
  | { type: "search"; category: string; town: string }
  | { type: "sweep" }
  | { type: "stop" }
  | { type: "ledger" }
  | { type: "draft"; leadName?: string }
  | { type: "approve"; leadName: string }
  | { type: "practice_call"; leadName: string }
  | { type: "dismiss"; leadName: string }
  | { type: "dnc"; leadName: string };

type ModelPlan = {
  speaker: ChatAuthor;
  reply: string;
  action: DeskAction | null;
};

function findLeadByName(leads: Lead[], text: string): Lead | undefined {
  const lower = text.toLowerCase();
  return leads.find((lead) => lower.includes(lead.name.toLowerCase()));
}

function findLeadByExactName(leads: Lead[], name: string | undefined): Lead | undefined {
  const needle = name?.trim().toLowerCase();
  if (!needle) return undefined;
  return (
    leads.find((lead) => lead.name.toLowerCase() === needle) ||
    leads.find((lead) => lead.name.toLowerCase().includes(needle))
  );
}

function parseSearchCommand(text: string): { category: string; town: string } | null {
  const match = text.match(/^search\s+(.+?)\s+in\s+([A-Za-z .'-]+)$/i);
  if (!match) return null;
  return {
    category: match[1].replace(/\b(nj|new jersey)\b/gi, "").trim(),
    town: match[2].replace(/\b(nj|new jersey)\b/gi, "").trim(),
  };
}

async function markLead(
  lead: Lead,
  status: Lead["status"],
  addDnc = false,
): Promise<void> {
  await updateOpsState((state) => {
    state.leads = state.leads.map((item) =>
      item.id === lead.id ? { ...item, status, updatedAt: nowIso() } : item,
    );
    if (addDnc) {
      for (const key of leadDedupeKeys(lead)) {
        if (!state.dnc.includes(key)) state.dnc.push(key);
      }
    }
    return state;
  });
}

function deskSnapshot(state: OpsState): string {
  const leads = state.leads.slice(0, 24).map((lead) => ({
    name: lead.name,
    type: lead.type,
    town: lead.town,
    status: lead.status,
    rating: lead.rating,
    websiteState: lead.websiteState,
    offer: lead.suggestedOffer,
    hasEmail: Boolean(lead.email),
    hasDraft: Boolean(lead.draft),
  }));
  return JSON.stringify({
    leadCount: state.leads.length,
    leads,
    run: state.run,
  });
}

function historyTurns(messages: ChatMessage[]): Array<{
  role: "user" | "assistant";
  content: string;
}> {
  return messages.slice(-16).map((message) => ({
    role: message.author === "you" ? ("user" as const) : ("assistant" as const),
    content: `${message.author}: ${message.text}`,
  }));
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
      return JSON.parse(trimmed.slice(start, end + 1)) as unknown;
    } catch {
      return null;
    }
  }
}

function asSpeaker(value: unknown): ChatAuthor {
  if (value === "scout" || value === "closer" || value === "caller") return value;
  return "caller";
}

function asAction(value: unknown): DeskAction | null {
  if (!value || typeof value !== "object") return null;
  const action = value as Record<string, unknown>;
  const type = action.type;
  if (type === "sweep" || type === "stop" || type === "ledger") return { type };
  if (type === "search") {
    const category = typeof action.category === "string" ? action.category.trim() : "";
    const town = typeof action.town === "string" ? action.town.trim() : "";
    if (!category || !town) return null;
    return { type, category, town };
  }
  if (type === "draft") {
    const leadName = typeof action.leadName === "string" ? action.leadName.trim() : "";
    return leadName ? { type, leadName } : { type };
  }
  if (
    type === "approve" ||
    type === "practice_call" ||
    type === "dismiss" ||
    type === "dnc"
  ) {
    const leadName = typeof action.leadName === "string" ? action.leadName.trim() : "";
    if (!leadName) return null;
    return { type, leadName };
  }
  return null;
}

function parsePlan(raw: string): ModelPlan | null {
  const parsed = extractJsonObject(raw);
  if (!parsed || typeof parsed !== "object") {
    const reply = raw.trim();
    return reply ? { speaker: "caller", reply: reply.slice(0, 2000), action: null } : null;
  }
  const record = parsed as Record<string, unknown>;
  const reply = typeof record.reply === "string" ? record.reply.trim() : "";
  if (!reply) return null;
  return {
    speaker: asSpeaker(record.speaker),
    reply: reply.slice(0, 2000),
    action: asAction(record.action),
  };
}

function operatorAllows(text: string, action: DeskAction): boolean {
  const lower = text.toLowerCase();
  if (action.type === "stop" || action.type === "ledger") return true;
  if (action.type === "search") return /\b(search|find|look for|look up)\b/.test(lower);
  if (action.type === "sweep") return /\b(sweep|732)\b/.test(lower);
  if (action.type === "draft") return /\b(draft|script|write|prepare)\b/.test(lower);
  if (action.type === "approve") {
    if (/\b(do not|don't|dont|never|not)\b[\s\S]{0,24}\bapprove\b/.test(lower)) return false;
    return /\bapprove\b/.test(lower);
  }
  if (action.type === "practice_call") return /\b(call|practice)\b/.test(lower);
  if (action.type === "dismiss") return /\b(skip|dismiss)\b/.test(lower);
  return /\b(do not contact|don't contact|dnc)\b/.test(lower);
}

async function runStop(): Promise<void> {
  await requestScoutCancel();
  const ended = await endActivePracticeCalls();
  await appendMessage({
    author: "scout",
    text: "Stopping the current search.",
  });
  await appendMessage({
    author: "closer",
    text: "Holding drafts until you say otherwise.",
  });
  if (ended) {
    await appendMessage({
      author: "caller",
      text: "Ended the open practice call.",
    });
  }
}

async function runLedger(state: OpsState): Promise<void> {
  const bookmarked = state.leads.filter((lead) =>
    ["bookmarked", "draft ready", "approved"].includes(lead.status),
  );
  await appendMessage({
    author: "scout",
    text: `Ledger has ${state.leads.length} records, ${bookmarked.length} still in play.`,
  });
  await appendMessage({
    author: "closer",
    text:
      bookmarked
        .slice(0, 5)
        .map((lead) => `${lead.name} · ${lead.rating}/10 · ${lead.status}`)
        .join("\n") || "No active leads yet.",
  });
}

async function executeAction(action: DeskAction, state: OpsState): Promise<void> {
  if (action.type === "stop") {
    await runStop();
    return;
  }
  if (action.type === "sweep") {
    const result = await runScoutSearch({ category: "", town: "", sweep: true });
    if (result.kept.length) await draftNewBookmarks();
    return;
  }
  if (action.type === "search") {
    const result = await runScoutSearch({
      category: action.category,
      town: action.town,
    });
    if (result.kept.length) {
      await appendMessage({
        author: "closer",
        text: "I see new bookmarks. Drafting the strongest ones now.",
      });
      await draftNewBookmarks();
    }
    return;
  }
  if (action.type === "ledger") {
    await runLedger(state);
    return;
  }

  const named =
    "leadName" in action ? findLeadByExactName(state.leads, action.leadName) : undefined;

  if (action.type === "draft") {
    if (named) {
      await draftForLead(named.id);
      return;
    }
    await draftNewBookmarks();
    return;
  }

  if (!named) {
    await appendMessage({
      author: "system",
      text: `I could not find ${"leadName" in action ? action.leadName : "that lead"} in the ledger.`,
    });
    return;
  }

  if (action.type === "approve") {
    await approveLead(named.id);
    return;
  }
  if (action.type === "practice_call") {
    await startPracticeCall(named.id);
    return;
  }
  if (action.type === "dismiss") {
    await markLead(named, "dismissed");
    await endPracticeCall(named.id, "ended");
    await appendMessage({
      author: "scout",
      text: `Dismissed ${named.name}. I will leave it out of later sweeps unless you restore it.`,
    });
    return;
  }
  await markLead(named, "do not contact", true);
  await endPracticeCall(named.id, "do not contact");
  await appendMessage({
    author: "closer",
    text: `${named.name} is on the do-not-contact list. I will not draft or send.`,
  });
}

async function handleModelChat(text: string, state: OpsState): Promise<void> {
  const quota = quotaFromModelUsage(state.modelUsage);
  if (quota.remaining <= 0) {
    await appendMessage({ author: "system", text: quotaMessage(quota) });
    return;
  }

  const history = historyTurns(state.messages.slice(0, -1));
  const raw = await completeChat(
    [
      {
        role: "system",
        content: [
          "You are the Ivory Crown Collective ops room. Scout, Closer, and Caller share one conversation.",
          "Read the operator request and the recent room history. Answer what they actually asked.",
          "Keep replies short and specific. Do not invent businesses, emails, or outcomes.",
          "Use only the ledger snapshot for facts about leads.",
          "Never claim a live customer email or phone call went out unless the desk already recorded it.",
          "Approving email still waits for the operator to say approve. Practice calls stay on the desk. Live phone dialing is off.",
          "Retail stays on eBay. Do not mention Shopify.",
          "Return JSON only with keys speaker, reply, and action.",
          "speaker is scout, closer, or caller.",
          "action is null, or one of:",
          '{"type":"search","category":"...","town":"..."}',
          '{"type":"sweep"} {"type":"stop"} {"type":"ledger"}',
          '{"type":"draft","leadName":"..."} {"type":"approve","leadName":"..."}',
          '{"type":"practice_call","leadName":"..."} {"type":"dismiss","leadName":"..."} {"type":"dnc","leadName":"..."}',
          "Only set an action when the operator asked for that desk work.",
          `Ledger snapshot: ${deskSnapshot(state)}`,
        ].join(" "),
      },
      ...history,
      { role: "user", content: text },
    ],
    { json: true, maxTokens: 500, temperature: 0.3 },
  );

  if (!raw) {
    const latest = await readOpsState();
    const latestQuota = quotaFromModelUsage(latest.modelUsage);
    await appendMessage({
      author: "system",
      text: latestQuota.remaining <= 0 ? quotaMessage(latestQuota) : MODEL_FAILED_REPLY,
    });
    return;
  }

  const plan = parsePlan(raw);
  if (!plan) {
    await appendMessage({ author: "system", text: MODEL_FAILED_REPLY });
    return;
  }

  await appendMessage({ author: plan.speaker, text: plan.reply });

  if (plan.action && operatorAllows(text, plan.action)) {
    const latest = await readOpsState();
    await executeAction(plan.action, latest);
  }
}

async function handleCommandFallback(text: string, state: OpsState): Promise<boolean> {
  const lower = text.toLowerCase();

  if (/^(stop|cancel|halt)\b/.test(lower)) {
    await runStop();
    return true;
  }

  if (/^(sweep(\s+732)?|run a 732 sweep)\b/.test(lower)) {
    const result = await runScoutSearch({ category: "", town: "", sweep: true });
    if (result.kept.length) await draftNewBookmarks();
    return true;
  }

  const search = parseSearchCommand(text);
  if (search) {
    const result = await runScoutSearch(search);
    if (result.kept.length) {
      await appendMessage({
        author: "closer",
        text: "I see new bookmarks. Drafting the strongest ones now.",
      });
      await draftNewBookmarks();
    }
    return true;
  }

  if (/^(what do we have|ledger|status)\??$/.test(lower)) {
    await runLedger(state);
    return true;
  }

  const named = findLeadByName(state.leads, text);

  if (/^(do not contact|don't contact|dnc)\b/.test(lower) && named) {
    await executeAction({ type: "dnc", leadName: named.name }, state);
    return true;
  }

  if (/^(skip|dismiss)\b/.test(lower) && named) {
    await executeAction({ type: "dismiss", leadName: named.name }, state);
    return true;
  }

  if (/^draft\b/.test(lower)) {
    await executeAction({ type: "draft", leadName: named?.name }, state);
    return true;
  }

  if (/^approve\b/.test(lower) && named) {
    await approveLead(named.id);
    return true;
  }

  if (/^(practice call|call)\b/.test(lower) && named) {
    await startPracticeCall(named.id);
    return true;
  }

  return false;
}

export async function handleUserChat(text: string): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return;

  await appendMessage({ author: "you", text: trimmed });
  const state = await readOpsState();

  if (modelConfigured()) {
    await handleModelChat(trimmed, state);
    return;
  }

  const handled = await handleCommandFallback(trimmed, state);
  if (handled) return;

  await appendMessage({
    author: "system",
    text: NO_MODEL_REPLY,
  });
}
