import type { OfferType, WebsiteAudit, WebsiteState } from "@/lib/ops/types";

export type ScoreInput = {
  name: string;
  type: string;
  phone: string;
  websiteState: WebsiteState;
  googleRating?: number;
  reviewCount?: number;
  audit?: WebsiteAudit;
};

export type ScoreResult = {
  rating: number;
  reasons: string[];
  suggestedOffer: OfferType;
  pitchAngle: string;
};

function clamp(value: number): number {
  return Math.max(1, Math.min(10, Math.round(value)));
}

export function scoreLead(input: ScoreInput): ScoreResult {
  const reasons: string[] = [];
  let rating = 3;

  if (input.websiteState === "none listed") {
    rating += 5;
    reasons.push(`${input.name} has no website on the listing.`);
  } else if (input.websiteState === "social-only") {
    rating += 4;
    reasons.push("The only web presence is a social page, not a business site.");
  } else if (input.websiteState === "directory-only") {
    rating += 4;
    reasons.push("People land on a directory page instead of a site the business controls.");
  } else if (input.audit) {
    if (input.audit.quality <= 4) {
      rating += 4;
      reasons.push(...input.audit.notes.slice(0, 3));
    } else if (input.audit.quality <= 6) {
      rating += 2;
      reasons.push("The live site is usable, but it still misses basics a customer looks for.");
      reasons.push(...input.audit.notes.slice(0, 2));
    } else {
      rating -= 2;
      reasons.push("The live site already covers the basics, so a rebuild is a weaker fit.");
    }
  }

  if (input.phone) {
    rating += 1;
    reasons.push("A public phone number is listed, so outreach is possible.");
  }
  if ((input.reviewCount ?? 0) >= 15) {
    rating += 1;
    reasons.push(`${input.reviewCount} reviews suggest the business is active.`);
  }
  if ((input.googleRating ?? 0) >= 4.3) {
    rating += 1;
    reasons.push(`A ${input.googleRating} Google rating is a sign they already have demand.`);
  }

  const suggestedOffer: OfferType =
    input.websiteState === "live site" && (input.audit?.quality ?? 0) >= 5
      ? "Monthly Care"
      : "Web Design";

  const pitchAngle =
    input.websiteState === "none listed"
      ? `Customers can find ${input.name} on Google, then hit a dead end with no site to call from or book on.`
      : input.websiteState === "social-only" || input.websiteState === "directory-only"
        ? `${input.name} is sending people to a rented page instead of a site that looks like the business.`
        : `${input.name} has a site, but the current pages make the next step harder than it should be.`;

  return {
    rating: clamp(rating),
    reasons: [...new Set(reasons)].slice(0, 6),
    suggestedOffer,
    pitchAngle,
  };
}
