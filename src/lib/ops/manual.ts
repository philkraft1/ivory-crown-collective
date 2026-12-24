import { newId, nowIso } from "@/lib/ops/ids";
import { scoreLead } from "@/lib/ops/score";
import { classifyWebsiteUrl } from "@/lib/ops/audit";
import type { Lead } from "@/lib/ops/types";

export function buildManualLead(input: {
  name: string;
  type: string;
  town: string;
  address?: string;
  phone?: string;
  email?: string;
  websiteUrl?: string;
}): Lead {
  const websiteUrl = input.websiteUrl?.trim() || "";
  const websiteState = classifyWebsiteUrl(websiteUrl);
  const scored = scoreLead({
    name: input.name,
    type: input.type,
    phone: input.phone || "",
    websiteState,
  });
  const stamp = nowIso();
  return {
    id: newId("lead"),
    name: input.name.trim(),
    type: input.type.trim() || "local business",
    town: input.town.trim(),
    address: input.address?.trim() || "",
    phone: input.phone?.trim() || "",
    email: input.email?.trim() || "",
    websiteUrl,
    websiteState,
    reasons: scored.reasons,
    rating: scored.rating,
    suggestedOffer: scored.suggestedOffer,
    pitchAngle: scored.pitchAngle,
    status: "bookmarked",
    source: "manual",
    createdAt: stamp,
    updatedAt: stamp,
  };
}
