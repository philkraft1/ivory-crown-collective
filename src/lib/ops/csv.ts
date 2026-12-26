import type { Lead } from "@/lib/ops/types";

function cell(value: string | number | undefined): string {
  const text = String(value ?? "");
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function leadsToCsv(leads: Lead[]): string {
  const header = [
    "name",
    "type",
    "town",
    "address",
    "phone",
    "email",
    "website",
    "websiteState",
    "rating",
    "offer",
    "status",
    "reasons",
    "pitch",
    "lastCall",
  ];
  const rows = leads.map((lead) =>
    [
      lead.name,
      lead.type,
      lead.town,
      lead.address,
      lead.phone,
      lead.email,
      lead.websiteUrl,
      lead.websiteState,
      lead.rating,
      lead.suggestedOffer,
      lead.status,
      lead.reasons.join(" | "),
      lead.pitchAngle,
      lead.calls?.[0]?.outcome ?? "",
    ]
      .map(cell)
      .join(","),
  );
  return [header.join(","), ...rows].join("\n");
}
