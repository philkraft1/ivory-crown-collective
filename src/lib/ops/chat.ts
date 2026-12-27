import { endActivePracticeCalls, endPracticeCall, startPracticeCall } from "@/lib/ops/caller";
import { leadDedupeKeys, nowIso } from "@/lib/ops/ids";
import { approveLead, draftForLead, draftNewBookmarks } from "@/lib/ops/closer";
import { completeChat } from "@/lib/ops/model";
import { appendMessage, readOpsState, updateOpsState } from "@/lib/ops/store";
import { requestScoutCancel, runScoutSearch } from "@/lib/ops/scout";
import type { Lead } from "@/lib/ops/types";

function findLeadByName(leads: Lead[], text: string): Lead | undefined {
  const lower = text.toLowerCase();
  return leads.find((lead) => lower.includes(lead.name.toLowerCase()));
}

function parseSearch(text: string): { category: string; town: string } | null {
  const match = text.match(
    /(?:search|find|look for)\s+(.+?)\s+in\s+([A-Za-z .'-]+)/i,
  );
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

export async function handleUserChat(text: string): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return;

  await appendMessage({ author: "you", text: trimmed });
  const state = await readOpsState();
  const lower = trimmed.toLowerCase();

  if (/\b(stop|cancel|halt)\b/.test(lower)) {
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
    return;
  }

  if (/\b(sweep|732)\b/.test(lower) && /\b(search|run|start|sweep)\b/.test(lower)) {
    const result = await runScoutSearch({ category: "", town: "", sweep: true });
    if (result.kept.length) await draftNewBookmarks();
    return;
  }

  const search = parseSearch(trimmed);
  if (search) {
    const result = await runScoutSearch(search);
    if (result.kept.length) {
      await appendMessage({
        author: "closer",
        text: "I see new bookmarks. Drafting the strongest ones now.",
      });
      await draftNewBookmarks();
    }
    return;
  }

  const named = findLeadByName(state.leads, trimmed);

  if (/\b(do not contact|don't contact|dnc)\b/.test(lower) && named) {
    await markLead(named, "do not contact", true);
    await endPracticeCall(named.id, "do not contact");
    await appendMessage({
      author: "closer",
      text: `${named.name} is on the do-not-contact list. I will not draft or send.`,
    });
    return;
  }

  if (/\b(skip|dismiss)\b/.test(lower) && named) {
    await markLead(named, "dismissed");
    await endPracticeCall(named.id, "ended");
    await appendMessage({
      author: "scout",
      text: `Dismissed ${named.name}. I will leave it out of later sweeps unless you restore it.`,
    });
    return;
  }

  if (/\b(draft|script|email)\b/.test(lower)) {
    if (named) {
      await draftForLead(named.id);
      return;
    }
    await draftNewBookmarks();
    return;
  }

  if (/\bapprove\b/.test(lower) && named) {
    await approveLead(named.id);
    return;
  }

  if (
    named &&
    /\b(practice call|call)\b/.test(lower) &&
    !/\b(draft|script|email|approve)\b/.test(lower)
  ) {
    await startPracticeCall(named.id);
    return;
  }

  if (/\b(ledger|status|what do we have)\b/.test(lower)) {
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
    return;
  }

  const history = state.messages.slice(0, -1).slice(-12).map((message) => ({
    role: message.author === "you" ? ("user" as const) : ("assistant" as const),
    content: `${message.author}: ${message.text}`,
  }));
  const polished = await completeChat([
    {
      role: "system",
      content:
        "You are the Ivory Crown Collective ops room. Talk naturally with the operator. Keep replies short. Do not invent businesses. If the user wants a search, tell them to say search <category> in <town>. Caller only runs practice calls after approval. Never claim a live customer call or email went out unless the desk already recorded it.",
    },
    ...history,
    { role: "user", content: trimmed },
  ]);

  if (polished) {
    await appendMessage({ author: "caller", text: polished });
    return;
  }

  await appendMessage({
    author: "scout",
    text: "I can search a category and town, run a 732 sweep, or summarize the ledger. Try: search plumber in Howell.",
  });
  await appendMessage({
    author: "closer",
    text: "I can draft a call script, skip a named lead, or wait for you to approve an email. I will not contact anyone on my own.",
  });
  await appendMessage({
    author: "caller",
    text: "I can run a practice call after you approve it. Say call and the business name. Live phone dialing stays off until a carrier is configured.",
  });
}
