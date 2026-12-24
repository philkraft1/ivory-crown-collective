import type { WebsiteAudit, WebsiteState } from "@/lib/ops/types";

export type FixtureBusiness = {
  placeId: string;
  name: string;
  type: string;
  town: string;
  address: string;
  phone: string;
  email: string;
  websiteUri: string;
  verifiedWebsite: string;
  googleRating: number;
  reviewCount: number;
  businessStatus: "OPERATIONAL" | "CLOSED_PERMANENTLY";
  websiteState: WebsiteState;
  audit?: WebsiteAudit;
};

function audit(
  partial: Partial<WebsiteAudit> & { url: string; quality: number; notes: string[] },
): WebsiteAudit {
  return {
    https: false,
    mobileViewport: false,
    hasTitle: false,
    hasDescription: false,
    hasContactPath: false,
    broken: false,
    parkedOrSocial: false,
    stale: false,
    ...partial,
  };
}

export const FIXTURE_BUSINESSES: FixtureBusiness[] = [
  {
    placeId: "fixture-howell-plumbing",
    name: "Howell Family Plumbing",
    type: "plumber",
    town: "Howell",
    address: "418 Route 9, Howell, NJ",
    phone: "(732) 555-0142",
    email: "office@howellfamilyplumbing.example",
    websiteUri: "",
    verifiedWebsite: "",
    googleRating: 4.7,
    reviewCount: 38,
    businessStatus: "OPERATIONAL",
    websiteState: "none listed",
  },
  {
    placeId: "fixture-lakewood-salon",
    name: "Lakewood Corner Salon",
    type: "hair salon",
    town: "Lakewood",
    address: "92 Clifton Ave, Lakewood, NJ",
    phone: "(732) 555-0198",
    email: "hello@lakewoodcornersalon.example",
    websiteUri: "https://www.facebook.com/lakewoodcornersalon",
    verifiedWebsite: "https://www.facebook.com/lakewoodcornersalon",
    googleRating: 4.5,
    reviewCount: 61,
    businessStatus: "OPERATIONAL",
    websiteState: "social-only",
    audit: audit({
      url: "https://www.facebook.com/lakewoodcornersalon",
      parkedOrSocial: true,
      quality: 2,
      notes: ["The only web presence is a Facebook page."],
    }),
  },
  {
    placeId: "fixture-freehold-glass",
    name: "Freehold Auto Glass",
    type: "auto repair",
    town: "Freehold",
    address: "15 South St, Freehold, NJ",
    phone: "(732) 555-0114",
    email: "",
    websiteUri: "http://freeholdautoglass.example",
    verifiedWebsite: "http://freeholdautoglass.example",
    googleRating: 4.2,
    reviewCount: 22,
    businessStatus: "OPERATIONAL",
    websiteState: "live site",
    audit: audit({
      url: "http://freeholdautoglass.example",
      stale: true,
      quality: 3,
      notes: [
        "The site is HTTP only.",
        "No mobile viewport tag.",
        "No clear contact path.",
        "Copyright year looks stale.",
      ],
    }),
  },
  {
    placeId: "fixture-toms-river-bakery",
    name: "Toms River Bakery",
    type: "bakery",
    town: "Toms River",
    address: "201 Main St, Toms River, NJ",
    phone: "(732) 555-0177",
    email: "orders@tomsriverbakery.example",
    websiteUri: "https://tomsriverbakery.example",
    verifiedWebsite: "https://tomsriverbakery.example",
    googleRating: 4.8,
    reviewCount: 140,
    businessStatus: "OPERATIONAL",
    websiteState: "live site",
    audit: audit({
      url: "https://tomsriverbakery.example",
      https: true,
      mobileViewport: true,
      hasTitle: true,
      hasDescription: true,
      hasContactPath: true,
      quality: 9,
      notes: ["The live site already covers the basics."],
    }),
  },
  {
    placeId: "fixture-brick-hvac",
    name: "Brick HVAC Pros",
    type: "HVAC",
    town: "Brick",
    address: "77 Chambers Bridge Rd, Brick, NJ",
    phone: "(732) 555-0133",
    email: "service@brickhvacpros.example",
    websiteUri: "",
    verifiedWebsite: "",
    googleRating: 4.6,
    reviewCount: 47,
    businessStatus: "OPERATIONAL",
    websiteState: "none listed",
  },
  {
    placeId: "fixture-jackson-landscape",
    name: "Jackson Landscaping Co",
    type: "landscaper",
    town: "Jackson",
    address: "640 W Commodore Blvd, Jackson, NJ",
    phone: "(732) 555-0160",
    email: "",
    websiteUri: "https://www.yelp.com/biz/jackson-landscaping-co",
    verifiedWebsite: "https://www.yelp.com/biz/jackson-landscaping-co",
    googleRating: 4.4,
    reviewCount: 19,
    businessStatus: "OPERATIONAL",
    websiteState: "directory-only",
    audit: audit({
      url: "https://www.yelp.com/biz/jackson-landscaping-co",
      parkedOrSocial: true,
      quality: 3,
      notes: ["The listing points at a directory page, not a business site."],
    }),
  },
  {
    placeId: "fixture-wall-pizza",
    name: "Wall Street Pizza",
    type: "bakery",
    town: "Wall",
    address: "1900 Highway 35, Wall, NJ",
    phone: "(732) 555-0181",
    email: "wallstreetpizza@example.com",
    websiteUri: "http://wallstreetpizza.example",
    verifiedWebsite: "http://wallstreetpizza.example",
    googleRating: 4.1,
    reviewCount: 88,
    businessStatus: "OPERATIONAL",
    websiteState: "live site",
    audit: audit({
      url: "http://wallstreetpizza.example",
      hasTitle: true,
      stale: true,
      quality: 4,
      notes: [
        "The site is HTTP only.",
        "No mobile viewport tag.",
        "Menu and hours are hard to find.",
      ],
    }),
  },
  {
    placeId: "fixture-manalapan-dental",
    name: "Manalapan Dental Studio",
    type: "dentist",
    town: "Manalapan",
    address: "55 Gordons Corner Rd, Manalapan, NJ",
    phone: "(732) 555-0129",
    email: "front@manalapandental.example",
    websiteUri: "https://manalapandental.example",
    verifiedWebsite: "https://manalapandental.example",
    googleRating: 4.9,
    reviewCount: 210,
    businessStatus: "OPERATIONAL",
    websiteState: "live site",
    audit: audit({
      url: "https://manalapandental.example",
      https: true,
      mobileViewport: true,
      hasTitle: true,
      hasDescription: true,
      hasContactPath: true,
      quality: 9,
      notes: ["The live site already covers the basics."],
    }),
  },
  {
    placeId: "fixture-marlboro-electric",
    name: "Marlboro Electric",
    type: "electrician",
    town: "Marlboro",
    address: "12 Tenant Rd, Marlboro, NJ",
    phone: "(732) 555-0155",
    email: "jobs@marlboroelectric.example",
    websiteUri: "",
    verifiedWebsite: "https://www.facebook.com/marlboroelectric",
    googleRating: 4.3,
    reviewCount: 16,
    businessStatus: "OPERATIONAL",
    websiteState: "social-only",
    audit: audit({
      url: "https://www.facebook.com/marlboroelectric",
      parkedOrSocial: true,
      quality: 2,
      notes: [
        "Google lists no website.",
        "Verification found only a Facebook page.",
      ],
    }),
  },
  {
    placeId: "fixture-old-bridge-tailor",
    name: "Old Bridge Tailor",
    type: "hair salon",
    town: "Old Bridge",
    address: "8 Main St, Old Bridge, NJ",
    phone: "(732) 555-0104",
    email: "",
    websiteUri: "https://www.facebook.com/oldbridgetailor",
    verifiedWebsite: "https://www.facebook.com/oldbridgetailor",
    googleRating: 4.0,
    reviewCount: 11,
    businessStatus: "OPERATIONAL",
    websiteState: "social-only",
    audit: audit({
      url: "https://www.facebook.com/oldbridgetailor",
      parkedOrSocial: true,
      quality: 2,
      notes: ["The only web presence is a Facebook page."],
    }),
  },
  {
    placeId: "fixture-howell-groomer",
    name: "Howell Pet Grooming",
    type: "pet groomer",
    town: "Howell",
    address: "300 US-9, Howell, NJ",
    phone: "(732) 555-0188",
    email: "book@howellpetgrooming.example",
    websiteUri: "http://howellpetgrooming.example",
    verifiedWebsite: "http://howellpetgrooming.example",
    googleRating: 4.6,
    reviewCount: 29,
    businessStatus: "OPERATIONAL",
    websiteState: "live site",
    audit: audit({
      url: "http://howellpetgrooming.example",
      hasTitle: true,
      quality: 4,
      notes: [
        "The site is HTTP only.",
        "No mobile viewport tag.",
        "Booking still depends on a phone call.",
      ],
    }),
  },
  {
    placeId: "fixture-lakewood-tax",
    name: "Lakewood Tax Prep",
    type: "tax preparer",
    town: "Lakewood",
    address: "1200 River Ave, Lakewood, NJ",
    phone: "(732) 555-0191",
    email: "help@lakewoodtaxprep.example",
    websiteUri: "",
    verifiedWebsite: "",
    googleRating: 4.4,
    reviewCount: 25,
    businessStatus: "OPERATIONAL",
    websiteState: "none listed",
  },
  {
    placeId: "fixture-closed-plumber",
    name: "Closed Howell Drain",
    type: "plumber",
    town: "Howell",
    address: "1 Closed Rd, Howell, NJ",
    phone: "(732) 555-0000",
    email: "",
    websiteUri: "",
    verifiedWebsite: "",
    googleRating: 3.1,
    reviewCount: 4,
    businessStatus: "CLOSED_PERMANENTLY",
    websiteState: "none listed",
  },
];

export function searchFixtures(category: string, town: string): FixtureBusiness[] {
  const cat = category.trim().toLowerCase();
  const place = town.trim().toLowerCase();
  return FIXTURE_BUSINESSES.filter((business) => {
    const typeMatch =
      !cat ||
      business.type.toLowerCase().includes(cat) ||
      cat.includes(business.type.toLowerCase()) ||
      business.name.toLowerCase().includes(cat);
    const townMatch = !place || business.town.toLowerCase().includes(place);
    return typeMatch && townMatch;
  });
}
