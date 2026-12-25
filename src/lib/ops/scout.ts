import { auditWebsite, classifyWebsiteUrl, verifyIndependentSite } from "@/lib/ops/audit";
import { leadDedupeKeys, newId, nowIso } from "@/lib/ops/ids";
import { discoverBusinesses, placesConfigured, type DiscoveredBusiness } from "@/lib/ops/places";
import {
  PlacesQuotaError,
  quotaMessage,
  readPlacesQuota,
} from "@/lib/ops/places-quota";
import { scoreLead } from "@/lib/ops/score";
import { appendMessage, readOpsState, updateOpsState } from "@/lib/ops/store";
import { nextSweepTarget } from "@/lib/ops/territory";
import { KEEP_THRESHOLD, type Lead } from "@/lib/ops/types";

const MAX_CANDIDATES = 12;

function existingKeys(leads: Lead[]): Set<string> {
  const keys = new Set<string>();
  for (const lead of leads) {
    for (const key of leadDedupeKeys(lead)) keys.add(key);
  }
  return keys;
}

function isDnc(stateDnc: string[], business: DiscoveredBusiness): boolean {
  const keys = leadDedupeKeys(business);
  return keys.some((key) => stateDnc.includes(key));
}

async function evaluateBusiness(business: DiscoveredBusiness): Promise<Lead> {
  const verified = await verifyIndependentSite(
    business.websiteUri,
    business.verifiedWebsite,
  );
  const websiteUrl = verified.url;
  const websiteState = business.fixtureState ?? verified.state ?? classifyWebsiteUrl(websiteUrl);

  let audit = business.fixtureAudit;
  if (!audit && websiteUrl && business.source === "places") {
    audit = await auditWebsite(websiteUrl);
  }

  const scored = scoreLead({
    name: business.name,
    type: business.type,
    phone: business.phone,
    websiteState,
    googleRating: business.googleRating,
    reviewCount: business.reviewCount,
    audit,
  });

  const stamp = nowIso();
  return {
    id: newId("lead"),
    placeId: business.placeId,
    name: business.name,
    type: business.type,
    town: business.town,
    address: business.address,
    phone: business.phone,
    email: business.email || audit?.email || "",
    websiteUrl,
    websiteState,
    reasons: scored.reasons,
    rating: scored.rating,
    suggestedOffer: scored.suggestedOffer,
    pitchAngle: scored.pitchAngle,
    status: scored.rating >= KEEP_THRESHOLD ? "bookmarked" : "new",
    source: business.source,
    googleRating: business.googleRating,
    reviewCount: business.reviewCount,
    audit,
    createdAt: stamp,
    updatedAt: stamp,
  };
}

export async function runScoutSearch(input: {
  category: string;
  town: string;
  sweep?: boolean;
}): Promise<{
  kept: Lead[];
  skipped: string[];
  mode: "places" | "fixture" | "unconfigured" | "quota";
}> {
  let category = input.category.trim() || "local business";
  let town = input.town.trim() || "Howell";

  if (placesConfigured()) {
    const quota = await readPlacesQuota();
    if (quota.remaining <= 0) {
      const skipped = [quotaMessage(quota)];
      await appendMessage({ author: "scout", text: skipped[0] });
      return { kept: [], skipped, mode: "quota" };
    }
  }

  if (input.sweep) {
    const state = await readOpsState();
    const next = nextSweepTarget(state.sweepIndex);
    category = next.category;
    town = next.town;
    await updateOpsState((current) => {
      current.sweepIndex = next.nextIndex;
      return current;
    });
  }

  await updateOpsState((state) => {
    state.run = {
      status: "running",
      cancel: false,
      label: `${category} in ${town}`,
      startedAt: nowIso(),
    };
    return state;
  });

  await appendMessage({
    author: "scout",
    text: `Searching ${category} in ${town}, NJ.`,
  });

  const kept: Lead[] = [];
  const skipped: string[] = [];

  try {
    const { businesses, mode } = await discoverBusinesses(category, town);
    if (mode === "fixture") {
      await appendMessage({
        author: "scout",
        text: "Live Places search is off until GOOGLE_PLACES_API_KEY is set. Using the New Jersey fixture set for this run.",
      });
    }
    if (mode === "unconfigured") {
      await appendMessage({
        author: "scout",
        text: "Live Places search is off until GOOGLE_PLACES_API_KEY is set. Production does not use sample listings.",
      });
      return { kept, skipped, mode };
    }

    const snapshot = await readOpsState();
    const seen = existingKeys(snapshot.leads);
    const candidates = businesses.slice(0, MAX_CANDIDATES);

    if (candidates.length === 0) {
      skipped.push(`No ${category} listings turned up in ${town}.`);
    }

    for (const business of candidates) {
      const latest = await readOpsState();
      if (latest.run.cancel) {
        skipped.push("Search stopped after your interrupt.");
        break;
      }

      if (business.businessStatus && business.businessStatus !== "OPERATIONAL") {
        skipped.push(`${business.name}: listing is not operational.`);
        continue;
      }
      if (isDnc(latest.dnc, business)) {
        skipped.push(`${business.name}: on the do-not-contact list.`);
        continue;
      }
      const keys = leadDedupeKeys(business);
      if (keys.some((key) => seen.has(key))) {
        skipped.push(`${business.name}: already in the ledger.`);
        continue;
      }

      const lead = await evaluateBusiness(business);
      for (const key of keys) seen.add(key);

      if (lead.rating < KEEP_THRESHOLD) {
        skipped.push(
          `${lead.name}: rated ${lead.rating}/10, ${lead.reasons[0] || "weak fit"}`,
        );
        continue;
      }

      await updateOpsState((state) => {
        state.leads.unshift(lead);
        return state;
      });
      kept.push(lead);
      await appendMessage({
        author: "scout",
        leadId: lead.id,
        text: `Bookmarked ${lead.name} (${lead.type}, ${lead.town}) at ${lead.rating}/10. ${lead.reasons[0]} Suggested offer: ${lead.suggestedOffer}.`,
      });
    }

    await appendMessage({
      author: "scout",
      text: `Search finished for ${category} in ${town}. Kept ${kept.length}. Skipped ${skipped.length}.${
        skipped.length ? ` ${skipped.slice(0, 4).join(" ")}` : ""
      }`,
    });

    return { kept, skipped, mode };
  } catch (error) {
    if (error instanceof PlacesQuotaError) {
      skipped.push(error.message);
      await appendMessage({
        author: "scout",
        text: error.message,
      });
      return { kept, skipped, mode: "quota" };
    }
    const message = error instanceof Error ? error.message : "Search failed.";
    await appendMessage({
      author: "scout",
      text: `Search failed: ${message}`,
    });
    throw error;
  } finally {
    await updateOpsState((state) => {
      state.run = { status: "idle", cancel: false, label: "" };
      return state;
    });
  }
}

export async function requestScoutCancel(): Promise<void> {
  await updateOpsState((state) => {
    if (state.run.status === "running") state.run.cancel = true;
    return state;
  });
}
