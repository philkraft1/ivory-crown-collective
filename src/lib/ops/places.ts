import { searchFixtures, type FixtureBusiness } from "@/lib/ops/fixtures";
import { isProduction } from "@/lib/security/env";
import type { WebsiteState } from "@/lib/ops/types";

export type DiscoveredBusiness = {
  placeId: string;
  name: string;
  type: string;
  town: string;
  address: string;
  phone: string;
  email: string;
  websiteUri: string;
  verifiedWebsite?: string;
  googleRating?: number;
  reviewCount?: number;
  businessStatus: string;
  source: "places" | "fixture";
  fixtureState?: WebsiteState;
  fixtureAudit?: FixtureBusiness["audit"];
};

type PlacesSearchResponse = {
  places?: Array<{
    id?: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    nationalPhoneNumber?: string;
    websiteUri?: string;
    rating?: number;
    userRatingCount?: number;
    businessStatus?: string;
    types?: string[];
    primaryType?: string;
  }>;
  nextPageToken?: string;
};

export function placesConfigured(): boolean {
  return Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim());
}

function townFromAddress(address: string, fallback: string): string {
  const match = address.match(/,\s*([^,]+),\s*NJ\b/i);
  return match?.[1]?.trim() || fallback;
}

export async function discoverBusinesses(
  category: string,
  town: string,
): Promise<{
  businesses: DiscoveredBusiness[];
  mode: "places" | "fixture" | "unconfigured";
}> {
  if (!placesConfigured()) {
    if (isProduction()) {
      return { mode: "unconfigured", businesses: [] };
    }
    return {
      mode: "fixture",
      businesses: searchFixtures(category, town).map((business) => ({
        placeId: business.placeId,
        name: business.name,
        type: business.type,
        town: business.town,
        address: business.address,
        phone: business.phone,
        email: business.email,
        websiteUri: business.websiteUri,
        verifiedWebsite: business.verifiedWebsite,
        googleRating: business.googleRating,
        reviewCount: business.reviewCount,
        businessStatus: business.businessStatus,
        source: "fixture",
        fixtureState: business.websiteState,
        fixtureAudit: business.audit,
      })),
    };
  }

  const key = process.env.GOOGLE_PLACES_API_KEY!.trim();
  const query = `${category} in ${town}, NJ`;
  const businesses: DiscoveredBusiness[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < 3; page += 1) {
    const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask":
          "places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.websiteUri,places.rating,places.userRatingCount,places.businessStatus,places.types,places.primaryType,nextPageToken",
      },
      body: JSON.stringify({
        textQuery: query,
        pageSize: 20,
        pageToken,
        regionCode: "US",
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Places search failed (${response.status}): ${detail.slice(0, 180)}`);
    }

    const json = (await response.json()) as PlacesSearchResponse;
    for (const place of json.places ?? []) {
      const address = place.formattedAddress || "";
      businesses.push({
        placeId: place.id || `${place.displayName?.text}-${address}`,
        name: place.displayName?.text || "Unknown business",
        type: place.primaryType || place.types?.[0] || category,
        town: townFromAddress(address, town),
        address,
        phone: place.nationalPhoneNumber || "",
        email: "",
        websiteUri: place.websiteUri || "",
        googleRating: place.rating,
        reviewCount: place.userRatingCount,
        businessStatus: place.businessStatus || "OPERATIONAL",
        source: "places",
      });
    }

    pageToken = json.nextPageToken;
    if (!pageToken) break;
  }

  return { businesses, mode: "places" };
}
