import { SITE } from "@/lib/site";
import { nowIso } from "@/lib/ops/ids";
import { appendMessage, readOpsState, updateOpsState } from "@/lib/ops/store";
import { isProduction } from "@/lib/security/env";
import type { Lead, OutreachDraft } from "@/lib/ops/types";

/** Approved closer outreach is sent from the business inbox. */
export const CLOSER_FROM_EMAIL = `${SITE.name} <${SITE.email}>`;

function blocked(lead: Lead): boolean {
  return lead.status === "dismissed" || lead.status === "do not contact";
}

function reservedRecipient(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@")[1] || "";
  return (
    domain === "example.com" ||
    domain === "example.net" ||
    domain === "example.org" ||
    domain.endsWith(".example") ||
    domain.endsWith(".invalid") ||
    domain.endsWith(".test") ||
    domain.endsWith(".localhost")
  );
}

function practiceSend(lead: Lead): boolean {
  if (isProduction()) return false;
  return lead.source === "fixture" || reservedRecipient(lead.email);
}

function productionSendBlocked(lead: Lead): string | null {
  if (!isProduction()) return null;
  if (lead.source === "fixture" || reservedRecipient(lead.email)) {
    return "Approved. Sample leads are not emailed in production. Search live listings, confirm a real outreach email, then approve.";
  }
  return null;
}

async function resendFailure(response: Response): Promise<{
  errorClass: string;
  message: string;
}> {
  try {
    const payload = (await response.json()) as {
      name?: unknown;
      message?: unknown;
    };
    const errorClass =
      typeof payload.name === "string" && payload.name.trim()
        ? payload.name.trim()
        : `http_${response.status}`;
    const message =
      typeof payload.message === "string" ? payload.message.trim().slice(0, 180) : "";
    return { errorClass, message };
  } catch {
    return { errorClass: `http_${response.status}`, message: "" };
  }
}

export function buildDraft(lead: Lead): OutreachDraft {
  const reason = lead.reasons[0] || lead.pitchAngle;
  const callScript = [
    `Hi, this is ${SITE.founder.name} with ${SITE.name}.`,
    `I was looking at ${lead.name} in ${lead.town} and noticed this: ${reason}`,
    `We build ${lead.suggestedOffer === "Monthly Care" ? "monthly website care" : "clear, local websites"} for businesses like yours.`,
    `If a short call would help, I can walk through what a simple next step looks like. You can also reach me at ${SITE.phoneDisplay} or ${SITE.email}.`,
  ].join(" ");

  const emailSubject = `${lead.name}: a clearer next step online`;
  const emailBody = [
    `Hi ${lead.name},`,
    "",
    `I'm ${SITE.founder.name}, ${SITE.founder.title} of ${SITE.name}. ${lead.pitchAngle}`,
    "",
    `What I noticed:`,
    ...lead.reasons.map((item) => `- ${item}`),
    "",
    `If useful, I can put together a ${lead.suggestedOffer.toLowerCase()} plan sized to the work in front of you.`,
    "",
    `${SITE.founder.name}`,
    `${SITE.name}`,
    SITE.phoneDisplay,
    SITE.email,
    SITE.url,
  ].join("\n");

  return {
    callScript,
    emailSubject,
    emailBody,
    createdAt: nowIso(),
  };
}

export async function draftForLead(leadId: string): Promise<Lead | null> {
  const state = await readOpsState();
  const lead = state.leads.find((item) => item.id === leadId);
  if (!lead || blocked(lead)) return null;

  const draft = buildDraft(lead);
  const updated: Lead = {
    ...lead,
    draft,
    status: "draft ready",
    updatedAt: nowIso(),
  };

  await updateOpsState((current) => {
    current.leads = current.leads.map((item) => (item.id === leadId ? updated : item));
    return current;
  });

  await appendMessage({
    author: "closer",
    leadId,
    text: [
      `Draft ready for ${lead.name}.`,
      `Call: ${draft.callScript}`,
      `Email subject: ${draft.emailSubject}`,
      "I will not call or send until you approve.",
    ].join("\n"),
  });

  return updated;
}

export async function draftNewBookmarks(limit = 3): Promise<Lead[]> {
  const state = await readOpsState();
  const targets = state.leads
    .filter((lead) => lead.status === "bookmarked" && lead.rating >= 7)
    .slice(0, limit);

  const drafted: Lead[] = [];
  for (const lead of targets) {
    const updated = await draftForLead(lead.id);
    if (updated) drafted.push(updated);
  }

  if (drafted.length === 0) {
    await appendMessage({
      author: "closer",
      text: "No new high-rated bookmarks need a draft right now.",
    });
  } else {
    await appendMessage({
      author: "closer",
      text: `I drafted outreach for ${drafted.map((lead) => lead.name).join(", ")}. Approve a draft in the ledger when you want the email sent.`,
    });
  }

  return drafted;
}

export async function approveLead(leadId: string): Promise<{
  lead: Lead | null;
  sent: boolean;
  note: string;
}> {
  const state = await readOpsState();
  const lead = state.leads.find((item) => item.id === leadId);
  if (!lead) return { lead: null, sent: false, note: "Lead not found." };
  if (blocked(lead) || state.dnc.some((key) => lead.placeId && key.includes(lead.placeId))) {
    return { lead, sent: false, note: "This lead is blocked from outreach." };
  }
  if (!lead.draft) {
    return { lead, sent: false, note: "No draft is ready to approve." };
  }

  let sent = false;
  let note = "Marked approved. Phone outreach stays a script you dial.";

  const productionBlock = productionSendBlocked(lead);
  if (!lead.email) {
    note = "Approved. No email is on file, so only the call script is ready.";
  } else if (productionBlock) {
    note = productionBlock;
  } else {
    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (!resendKey) {
      note = "Approved, but Resend is not configured, so the email was not sent.";
    } else {
      const practice = practiceSend(lead);
      const to = practice ? SITE.email : lead.email;
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: CLOSER_FROM_EMAIL,
          to: [to],
          reply_to: SITE.email,
          subject: practice
            ? `[Practice] ${lead.draft.emailSubject}`
            : lead.draft.emailSubject,
          text: practice
            ? [
                `Practice copy for ${lead.name}.`,
                `Draft recipient: ${lead.email}`,
                "",
                lead.draft.emailBody,
              ].join("\n")
            : lead.draft.emailBody,
        }),
      });
      if (!response.ok) {
        const failure = await resendFailure(response);
        console.error("Closer Resend send failed", {
          status: response.status,
          errorClass: failure.errorClass,
        });
        note = failure.message
          ? `Approved, but Resend rejected the send (${failure.errorClass}: ${failure.message}).`
          : `Approved, but Resend rejected the send (${failure.errorClass}).`;
      } else {
        sent = true;
        note = practice
          ? `Approved and emailed a practice copy from ${SITE.email} to ${SITE.email} for ${lead.name}.`
          : `Approved and emailed ${lead.email} from ${SITE.email}.`;
      }
    }
  }

  const updated: Lead = {
    ...lead,
    status: "approved",
    updatedAt: nowIso(),
  };
  await updateOpsState((current) => {
    current.leads = current.leads.map((item) => (item.id === leadId ? updated : item));
    return current;
  });
  await appendMessage({
    author: "closer",
    leadId,
    text: note,
  });
  return { lead: updated, sent, note };
}
