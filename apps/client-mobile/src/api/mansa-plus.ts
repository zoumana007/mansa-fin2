import { isPublicEventSummary, type PublicEventSummary } from "./public-event-summary";
import type { ClientCapabilityDecision } from "./capabilities";
import type { ClientSession } from "./client-session";

export const MANSA_PLUS_COMPONENT_TYPES = [
  "LOYALTY_HERO",
  "PRIMARY_ACTION_ROW",
  "SMART_BANNER_CAROUSEL",
  "MINI_PRODUCT_GRID",
  "DISCOVERY_CHIP_ROW",
  "FILTER_CHIP_ROW",
  "PARTNER_GRID",
  "PARTNER_HORIZONTAL_RAIL",
  "EDITORIAL_HERO_CARD",
  "EDITORIAL_CARD_GRID",
  "NEARBY_MAP_SECTION",
  "REWARD_OFFER_CARD",
  "CAMPAIGN_PROGRESS_CARD",
  "STICKY_CONTEXT_TABS",
  "STICKY_CTA",
  "FAQ_SECTION",
  "EMPTY_STATE",
  "LEGAL_NOTICE",
] as const;

export type MansaPlusComponentType = (typeof MANSA_PLUS_COMPONENT_TYPES)[number];
export const MANSA_PLUS_DESTINATIONS = [
  "ACTIVITY",
  "CASH_NETWORK",
  "SUPPORT",
  "MANSAPLUS_HOME",
  "POINTS",
  "TRAVEL",
  "FLIGHTS",
  "ESIM",
  "GIFT_CARDS",
  "LOUNGES",
  "FAST_TRACK",
  "EVENTS",
  "TRAVEL_INSURANCE",
  "EXPERIENCES",
  "PARTNERS",
  "DONATIONS",
  "POINTS_POCKET",
] as const;
export type MansaPlusDestination = (typeof MANSA_PLUS_DESTINATIONS)[number];

export const MANSA_PLUS_ICON_KEYS = [
  "POINTS",
  "TRAVEL",
  "TICKET",
  "ESIM",
  "GIFT_CARD",
  "LOUNGE",
  "INSURANCE",
  "PARTNER",
  "OTHER",
] as const;
export type MansaPlusIconKey = (typeof MANSA_PLUS_ICON_KEYS)[number];

export const MANSA_PLUS_AVAILABILITY = [
  "AVAILABLE",
  "AVAILABLE_WITH_PROVIDER",
  "COMING_SOON",
  "WAITLIST",
  "TEMPORARILY_UNAVAILABLE",
  "UNAVAILABLE_COUNTRY",
  "UNAVAILABLE_PLAN",
  "UNSUPPORTED_CLIENT",
] as const;
export type MansaPlusAvailability = (typeof MANSA_PLUS_AVAILABILITY)[number];

export interface MansaPlusItem {
  id: string;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  badge?: string;
  destination?: MansaPlusDestination;
  pointsLabel?: string;
  priceLabel?: string;
  iconKey?: MansaPlusIconKey;
  availability?: MansaPlusAvailability;
  bannerKind?: "PROMOTION" | "NOTICE";
  publicEvent?: PublicEventSummary;
}

export interface MansaPlusSection {
  sectionId: string;
  componentType: MansaPlusComponentType;
  placementKey: string;
  position: number;
  contentVersion: number;
  emptyBehavior: "COLLAPSE" | "SHOW_EMPTY_STATE";
  trackingKey: string;
  items: MansaPlusItem[];
}

export interface MansaPlusSnapshot {
  id: string;
  version: number;
  countryCode: string;
  appSurface: "CLIENT_MOBILE";
  locale: string;
  validFrom: string;
  validUntil: string | null;
  publishedAt: string;
  schemaVersion: number;
  contentHash: string;
  assetsManifestVersion: string;
  eligibilityPolicyVersion: string;
  status: "PUBLISHED";
  sections: MansaPlusSection[];
}

export interface MansaPlusRuntime {
  schemaVersion: 1;
  state: "READY" | "EMPTY" | "UNAVAILABLE";
  capability: ClientCapabilityDecision;
  snapshot: MansaPlusSnapshot | null;
  message: string;
}

const componentTypes = new Set<string>(MANSA_PLUS_COMPONENT_TYPES);
const destinations = new Set<string>(MANSA_PLUS_DESTINATIONS);
const iconKeys = new Set<string>(MANSA_PLUS_ICON_KEYS);
const availabilityValues = new Set<string>(MANSA_PLUS_AVAILABILITY);

// New event records have a closed public contract; legacy non-event items remain compatible.
const publicEventItemFields = new Set([
  "id",
  "title",
  "subtitle",
  "imageUrl",
  "badge",
  "destination",
  "pointsLabel",
  "priceLabel",
  "iconKey",
  "availability",
  "bannerKind",
  "publicEvent",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validItem(value: unknown, allowBannerKind: boolean): boolean {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.title !== "string")
    return false;
  if (
    value.destination !== undefined &&
    (typeof value.destination !== "string" || !destinations.has(value.destination))
  )
    return false;
  return (
    (value.subtitle === undefined || typeof value.subtitle === "string") &&
    (value.publicEvent === undefined ||
      (value.destination === "EVENTS" &&
        Object.keys(value).every((key) => publicEventItemFields.has(key)) &&
        isPublicEventSummary(value.publicEvent))) &&
    (value.imageUrl === undefined ||
      (typeof value.imageUrl === "string" &&
        value.imageUrl.length <= 512 &&
        /^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,63}\/[a-z0-9/._~-]+\.(?:png|jpe?g|webp)$/i.test(
          value.imageUrl,
        ))) &&
    (value.badge === undefined || typeof value.badge === "string") &&
    (value.bannerKind === undefined ||
      (allowBannerKind && (value.bannerKind === "PROMOTION" || value.bannerKind === "NOTICE"))) &&
    (value.pointsLabel === undefined || typeof value.pointsLabel === "string") &&
    (value.priceLabel === undefined ||
      (typeof value.priceLabel === "string" &&
        value.priceLabel.trim().length > 0 &&
        value.priceLabel.length <= 64)) &&
    (value.iconKey === undefined ||
      (typeof value.iconKey === "string" && iconKeys.has(value.iconKey))) &&
    (value.availability === undefined ||
      (typeof value.availability === "string" && availabilityValues.has(value.availability)))
  );
}

function validSection(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    typeof value.sectionId === "string" &&
    typeof value.componentType === "string" &&
    componentTypes.has(value.componentType) &&
    typeof value.placementKey === "string" &&
    typeof value.position === "number" &&
    typeof value.contentVersion === "number" &&
    (value.emptyBehavior === "COLLAPSE" || value.emptyBehavior === "SHOW_EMPTY_STATE") &&
    typeof value.trackingKey === "string" &&
    Array.isArray(value.items) &&
    value.items.every((item) => validItem(item, value.componentType === "SMART_BANNER_CAROUSEL"))
  );
}

export function parseMansaPlusRuntime(payload: unknown): MansaPlusRuntime {
  if (!isRecord(payload) || payload.schemaVersion !== 1)
    throw new Error("Version Mansa+ non supportée.");
  if (payload.state !== "READY" && payload.state !== "EMPTY" && payload.state !== "UNAVAILABLE") {
    throw new Error("État Mansa+ non supporté.");
  }
  if (typeof payload.message !== "string" || !isRecord(payload.capability)) {
    throw new Error("Contrat Mansa+ invalide.");
  }

  if (payload.state === "READY") {
    const snapshot = payload.snapshot;
    if (
      !isRecord(snapshot) ||
      snapshot.status !== "PUBLISHED" ||
      snapshot.appSurface !== "CLIENT_MOBILE" ||
      typeof snapshot.version !== "number" ||
      !Array.isArray(snapshot.sections) ||
      !snapshot.sections.every(validSection)
    ) {
      throw new Error("Snapshot Mansa+ non supporté.");
    }
  } else if (payload.snapshot !== null) {
    throw new Error("Snapshot Mansa+ incohérent.");
  }

  return payload as unknown as MansaPlusRuntime;
}

export async function getMansaPlusRuntime(
  session: ClientSession,
  fetcher: typeof fetch = fetch,
): Promise<MansaPlusRuntime> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/mansa-plus/runtime`, {
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  const payload: unknown = await response.json();
  if (!response.ok) throw new Error("L’expérience Mansa+ est momentanément indisponible.");
  return parseMansaPlusRuntime(payload);
}
