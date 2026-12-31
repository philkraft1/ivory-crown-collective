export const LEAD_STATUSES = [
  "new",
  "bookmarked",
  "draft ready",
  "approved",
  "dismissed",
  "do not contact",
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const WEBSITE_STATES = [
  "none listed",
  "social-only",
  "directory-only",
  "live site",
] as const;

export type WebsiteState = (typeof WEBSITE_STATES)[number];

export const OFFER_TYPES = [
  "Web Design",
  "Monthly Care",
  "Software",
  "IT",
] as const;

export type OfferType = (typeof OFFER_TYPES)[number];

export type LeadSource = "places" | "fixture" | "manual";

export type WebsiteAudit = {
  url: string;
  finalUrl?: string;
  https: boolean;
  mobileViewport: boolean;
  hasTitle: boolean;
  hasDescription: boolean;
  hasContactPath: boolean;
  broken: boolean;
  parkedOrSocial: boolean;
  stale: boolean;
  notes: string[];
  quality: number;
  email?: string;
};

export type OutreachDraft = {
  callScript: string;
  emailSubject: string;
  emailBody: string;
  createdAt: string;
};

export const CALL_OUTCOMES = [
  "in progress",
  "interested",
  "callback requested",
  "not interested",
  "do not contact",
  "ended",
] as const;

export type CallOutcome = (typeof CALL_OUTCOMES)[number];

export type CallTurn = {
  speaker: "caller" | "lead";
  text: string;
  createdAt: string;
};

export type CallRecord = {
  id: string;
  mode: "practice";
  status: "active" | "completed";
  outcome: CallOutcome;
  turns: CallTurn[];
  startedAt: string;
  endedAt?: string;
};

export type Lead = {
  id: string;
  placeId?: string;
  name: string;
  type: string;
  town: string;
  address: string;
  phone: string;
  email: string;
  websiteUrl: string;
  websiteState: WebsiteState;
  reasons: string[];
  rating: number;
  suggestedOffer: OfferType;
  pitchAngle: string;
  status: LeadStatus;
  source: LeadSource;
  googleRating?: number;
  reviewCount?: number;
  audit?: WebsiteAudit;
  draft?: OutreachDraft;
  calls?: CallRecord[];
  createdAt: string;
  updatedAt: string;
};

export const CHAT_AUTHORS = ["you", "scout", "closer", "caller", "system"] as const;

export type ChatAuthor = (typeof CHAT_AUTHORS)[number];

export type ChatMessage = {
  id: string;
  author: ChatAuthor;
  text: string;
  createdAt: string;
  leadId?: string;
};

export type RunState = {
  status: "idle" | "running";
  cancel: boolean;
  label: string;
  startedAt?: string;
};

export type PlacesUsage = {
  day: string;
  dayCount: number;
  month: string;
  monthCount: number;
};

export type PlacesQuota = {
  dailyCap: number;
  monthlyCap: number;
  usedToday: number;
  usedThisMonth: number;
  remainingToday: number;
  remainingThisMonth: number;
  remaining: number;
};

export type ModelUsage = {
  day: string;
  dayCount: number;
  month: string;
  monthCount: number;
};

export type ModelQuota = {
  dailyCap: number;
  monthlyCap: number;
  usedToday: number;
  usedThisMonth: number;
  remainingToday: number;
  remainingThisMonth: number;
  remaining: number;
};

export type OpsState = {
  leads: Lead[];
  messages: ChatMessage[];
  dnc: string[];
  run: RunState;
  sweepIndex: number;
  placesUsage?: PlacesUsage;
  modelUsage?: ModelUsage;
};

export const KEEP_THRESHOLD = 6;
