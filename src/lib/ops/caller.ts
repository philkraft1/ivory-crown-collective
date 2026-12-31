import { SITE } from "@/lib/site";
import { buildDraft } from "@/lib/ops/closer";
import { leadDedupeKeys, newId, nowIso } from "@/lib/ops/ids";
import { completeChat } from "@/lib/ops/model";
import { appendMessage, readOpsState, updateOpsState } from "@/lib/ops/store";
import type { CallOutcome, CallRecord, CallTurn, Lead } from "@/lib/ops/types";

function blocked(lead: Lead): boolean {
  return lead.status === "dismissed" || lead.status === "do not contact";
}

function onDncList(lead: Lead, dnc: string[]): boolean {
  return leadDedupeKeys(lead).some((key) => dnc.includes(key));
}

function activeCall(lead: Lead): CallRecord | undefined {
  return lead.calls?.find((call) => call.status === "active");
}

function turn(speaker: CallTurn["speaker"], text: string): CallTurn {
  return { speaker, text, createdAt: nowIso() };
}

export function buildCallBrief(lead: Lead): string {
  const draft = lead.draft ?? buildDraft(lead);
  const reason = lead.reasons[0] || lead.pitchAngle;
  return [
    `Practice call for ${lead.name} in ${lead.town}.`,
    `Observation: ${reason}`,
    `Offer: ${lead.suggestedOffer}.`,
    draft.callScript,
  ].join(" ");
}

function openingLine(lead: Lead): string {
  return [
    `Hi, this is the ${SITE.name} assistant, calling for ${SITE.founder.name}.`,
    "This is a practice call on the lead desk, not a live phone line.",
    `Do you have a minute to talk about ${lead.name}?`,
  ].join(" ");
}

function classifyReply(text: string): CallOutcome | "continue" | "pitch" | "who" | "price" {
  const lower = text.toLowerCase();
  if (/\b(do not call|don't call|stop calling|do not contact|remove me)\b/.test(lower)) {
    return "do not contact";
  }
  if (/\b(not interested|no thanks|no thank you|we're good|we are good)\b/.test(lower)) {
    return "not interested";
  }
  if (/\b(call back|callback|later|another time|busy)\b/.test(lower)) {
    return "callback requested";
  }
  if (/\b(who is this|who's this|what company|who are you)\b/.test(lower)) {
    return "who";
  }
  if (/\b(how much|price|cost|quote)\b/.test(lower)) {
    return "price";
  }
  if (/\b(yes|yeah|sure|ok|okay|minute|go ahead|interested|tell me more)\b/.test(lower)) {
    return "pitch";
  }
  if (/\b(email|send me|follow up|philip|call me)\b/.test(lower)) {
    return "interested";
  }
  if (/\b(no|nope)\b/.test(lower)) {
    return "not interested";
  }
  return "continue";
}

function spokenText(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[*_`#]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 420);
}

function outcomeFromReply(heard: string): { outcome: CallOutcome; done: boolean } {
  const intent = classifyReply(heard);
  if (intent === "do not contact") return { outcome: "do not contact", done: true };
  if (intent === "not interested") return { outcome: "not interested", done: true };
  if (intent === "callback requested") return { outcome: "callback requested", done: false };
  if (intent === "interested") return { outcome: "interested", done: false };
  return { outcome: "in progress", done: false };
}

function callerReply(lead: Lead, heard: string, stage: number): {
  text: string;
  outcome: CallOutcome;
  done: boolean;
} {
  const intent = classifyReply(heard);
  const reason = lead.reasons[0] || lead.pitchAngle;

  if (intent === "do not contact") {
    return {
      text: `Understood. I will mark ${lead.name} do not contact and end this practice call.`,
      outcome: "do not contact",
      done: true,
    };
  }
  if (intent === "not interested") {
    return {
      text: "Thanks for saying so. I will not keep you. Have a good day.",
      outcome: "not interested",
      done: true,
    };
  }
  if (intent === "callback requested") {
    return {
      text: `No problem. I can have ${SITE.founder.name} follow up later at ${SITE.phoneDisplay} or ${SITE.email}. What time is better?`,
      outcome: "callback requested",
      done: false,
    };
  }
  if (intent === "who") {
    return {
      text: `I'm the ${SITE.name} assistant, calling for ${SITE.founder.name}. We help local businesses with ${lead.suggestedOffer.toLowerCase()}. Do you have a minute?`,
      outcome: "in progress",
      done: false,
    };
  }
  if (intent === "price") {
    return {
      text: `I will not quote a price on this call. ${SITE.founder.name} can walk through a ${lead.suggestedOffer.toLowerCase()} plan that fits ${lead.name}. Would a short follow-up help?`,
      outcome: "in progress",
      done: false,
    };
  }
  if (intent === "interested") {
    return {
      text: `Good. ${SITE.founder.name} can follow up from ${SITE.email} or ${SITE.phoneDisplay}. I'll note that ${lead.name} asked for a next step.`,
      outcome: "interested",
      done: true,
    };
  }
  if (intent === "pitch" || stage <= 1) {
    return {
      text: [
        `Thanks. I was looking at ${lead.name} in ${lead.town} and noticed this: ${reason}`,
        `We build ${lead.suggestedOffer === "Monthly Care" ? "monthly website care" : "clear, local websites"} for businesses like yours.`,
        `Would a short follow-up with ${SITE.founder.name} be useful?`,
      ].join(" "),
      outcome: "in progress",
      done: false,
    };
  }
  return {
    text: `I can pass that to ${SITE.founder.name}. Would you like a follow-up, a callback, or should I close this out?`,
    outcome: "in progress",
    done: false,
  };
}

async function spokenReply(
  lead: Lead,
  call: CallRecord,
  heard: string,
): Promise<{ text: string; outcome: CallOutcome; done: boolean }> {
  const leadTurns = call.turns.filter((item) => item.speaker === "lead").length;
  const scripted = callerReply(lead, heard, leadTurns);
  if (scripted.outcome === "do not contact") return scripted;

  const history = call.turns.map((item) => ({
    role: item.speaker === "caller" ? ("assistant" as const) : ("user" as const),
    content: item.text,
  }));
  const reply = await completeChat([
    {
      role: "system",
      content: [
        `You are the ${SITE.name} assistant on a practice call for ${SITE.founder.name}.`,
        "Speak like a calm person on the phone. Use contractions. Answer what they actually said.",
        "Identify yourself as an AI assistant if asked. Never claim to be a person.",
        "This is a desk practice call, not a live phone line.",
        "Keep each reply to one to three short spoken sentences. No lists, markdown, or stage directions.",
        "Do not invent prices, discounts, or guarantees. Do not promise a live visit.",
        `Lead: ${lead.name} in ${lead.town}. Offer: ${lead.suggestedOffer}.`,
        `Observation: ${lead.reasons[0] || lead.pitchAngle}`,
        `If they want a next step, offer ${SITE.email} or ${SITE.phoneDisplay}.`,
        "If they ask to stop or not be contacted, agree and end politely.",
      ].join(" "),
    },
    ...history,
    { role: "user", content: heard },
  ]);
  const text = spokenText(reply ?? "");
  if (text) {
    return { text, ...outcomeFromReply(heard) };
  }
  return scripted;
}

async function saveLead(lead: Lead): Promise<void> {
  await updateOpsState((state) => {
    state.leads = state.leads.map((item) => (item.id === lead.id ? lead : item));
    return state;
  });
}

export async function startPracticeCall(leadId: string): Promise<{
  lead: Lead | null;
  note: string;
}> {
  const state = await readOpsState();
  const lead = state.leads.find((item) => item.id === leadId);
  if (!lead) return { lead: null, note: "Lead not found." };
  if (blocked(lead) || onDncList(lead, state.dnc)) {
    return { lead, note: "This lead is blocked from outreach." };
  }
  if (activeCall(lead)) {
    return { lead, note: "A practice call is already open for this lead." };
  }

  const opening = openingLine(lead);
  const call: CallRecord = {
    id: newId("call"),
    mode: "practice",
    status: "active",
    outcome: "in progress",
    turns: [turn("caller", opening)],
    startedAt: nowIso(),
  };
  const updated: Lead = {
    ...lead,
    draft: lead.draft ?? buildDraft(lead),
    calls: [call, ...(lead.calls ?? [])],
    updatedAt: nowIso(),
  };
  await saveLead(updated);
  await appendMessage({
    author: "caller",
    leadId,
    text: [
      `Practice call started for ${lead.name}.`,
      "Live phone dialing is off because no free phone carrier is configured.",
      "Reply on the lead as the business. I will talk from the brief and file the outcome.",
      opening,
    ].join("\n"),
  });
  return { lead: updated, note: `Practice call started for ${lead.name}.` };
}

export async function replyToPracticeCall(
  leadId: string,
  text: string,
): Promise<{ lead: Lead | null; note: string }> {
  const heard = text.trim();
  if (!heard) return { lead: null, note: "Say something as the lead first." };

  const state = await readOpsState();
  const lead = state.leads.find((item) => item.id === leadId);
  if (!lead) return { lead: null, note: "Lead not found." };
  const call = activeCall(lead);
  if (!call) return { lead, note: "No practice call is open for this lead." };

  const reply = await spokenReply(lead, call, heard);
  const nextCall: CallRecord = {
    ...call,
    turns: [...call.turns, turn("lead", heard), turn("caller", reply.text)],
    outcome: reply.outcome,
    status: reply.done ? "completed" : "active",
    endedAt: reply.done ? nowIso() : undefined,
  };
  const updated: Lead = {
    ...lead,
    calls: (lead.calls ?? []).map((item) => (item.id === call.id ? nextCall : item)),
    status: reply.outcome === "do not contact" ? "do not contact" : lead.status,
    updatedAt: nowIso(),
  };

  await updateOpsState((current) => {
    current.leads = current.leads.map((item) => (item.id === leadId ? updated : item));
    if (reply.outcome === "do not contact") {
      for (const key of leadDedupeKeys(lead)) {
        if (!current.dnc.includes(key)) current.dnc.push(key);
      }
    }
    return current;
  });

  await appendMessage({
    author: "caller",
    leadId,
    text: reply.done
      ? `Practice call finished for ${lead.name}: ${reply.outcome}. ${reply.text}`
      : reply.text,
  });
  return { lead: updated, note: reply.text };
}

export async function endPracticeCall(
  leadId: string,
  outcome: CallOutcome = "ended",
): Promise<{ lead: Lead | null; note: string }> {
  const state = await readOpsState();
  const lead = state.leads.find((item) => item.id === leadId);
  if (!lead) return { lead: null, note: "Lead not found." };
  const call = activeCall(lead);
  if (!call) return { lead, note: "No practice call is open for this lead." };

  const closing =
    outcome === "do not contact"
      ? `Marked ${lead.name} do not contact and ended the practice call.`
      : `Ended the practice call for ${lead.name}.`;
  const nextCall: CallRecord = {
    ...call,
    turns: [...call.turns, turn("caller", closing)],
    outcome,
    status: "completed",
    endedAt: nowIso(),
  };
  const updated: Lead = {
    ...lead,
    calls: (lead.calls ?? []).map((item) => (item.id === call.id ? nextCall : item)),
    status: outcome === "do not contact" ? "do not contact" : lead.status,
    updatedAt: nowIso(),
  };

  await updateOpsState((current) => {
    current.leads = current.leads.map((item) => (item.id === leadId ? updated : item));
    if (outcome === "do not contact") {
      for (const key of leadDedupeKeys(lead)) {
        if (!current.dnc.includes(key)) current.dnc.push(key);
      }
    }
    return current;
  });
  await appendMessage({ author: "caller", leadId, text: closing });
  return { lead: updated, note: closing };
}

export async function endActivePracticeCalls(): Promise<number> {
  const state = await readOpsState();
  const open = state.leads.filter((lead) => activeCall(lead));
  for (const lead of open) {
    await endPracticeCall(lead.id, "ended");
  }
  return open.length;
}
