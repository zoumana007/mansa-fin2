import { isPublicEventSummary, type PublicEventSummary } from "./public-event-summary.js";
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

export type MansaPlusRuntimeState = "READY" | "EMPTY" | "UNAVAILABLE";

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

export interface MansaPlusRuntimeItem {
  id: string;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  badge?: string;
  destination?: MansaPlusDestination;
  pointsLabel?: string;
  /** Display only, never a quote or a payment authorization. */
  priceLabel?: string;
  iconKey?: MansaPlusIconKey;
  availability?: MansaPlusAvailability;
  bannerKind?: "PROMOTION" | "NOTICE";
  publicEvent?: PublicEventSummary;
}

export interface MansaPlusRuntimeSection {
  sectionId: string;
  componentType: MansaPlusComponentType;
  placementKey: string;
  position: number;
  contentVersion: number;
  emptyBehavior: "COLLAPSE" | "SHOW_EMPTY_STATE";
  trackingKey: string;
  items: MansaPlusRuntimeItem[];
}

const destinations = new Set<MansaPlusDestination>(MANSA_PLUS_DESTINATIONS);
const iconKeys = new Set<string>(MANSA_PLUS_ICON_KEYS);
const availabilityValues = new Set<string>(MANSA_PLUS_AVAILABILITY);
const componentTypes = new Set<string>(MANSA_PLUS_COMPONENT_TYPES);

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

function isItem(value: unknown): value is MansaPlusRuntimeItem {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.title !== "string")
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
      value.bannerKind === "PROMOTION" ||
      value.bannerKind === "NOTICE") &&
    (value.pointsLabel === undefined || typeof value.pointsLabel === "string") &&
    (value.priceLabel === undefined ||
      (typeof value.priceLabel === "string" &&
        value.priceLabel.trim().length > 0 &&
        value.priceLabel.length <= 64)) &&
    (value.iconKey === undefined ||
      (typeof value.iconKey === "string" && iconKeys.has(value.iconKey))) &&
    (value.availability === undefined ||
      (typeof value.availability === "string" && availabilityValues.has(value.availability))) &&
    (value.destination === undefined ||
      (typeof value.destination === "string" &&
        destinations.has(value.destination as MansaPlusDestination)))
  );
}

/**
 * A published snapshot remains data-only: unknown components, destinations and
 * malformed items are rejected before any content is exposed to the client.
 */
export function isMansaPlusRuntimeSectionCollection(
  value: unknown,
): value is MansaPlusRuntimeSection[] {
  return (
    Array.isArray(value) &&
    value.every(
      (section) =>
        isRecord(section) &&
        typeof section.sectionId === "string" &&
        typeof section.componentType === "string" &&
        componentTypes.has(section.componentType) &&
        typeof section.placementKey === "string" &&
        typeof section.position === "number" &&
        typeof section.contentVersion === "number" &&
        (section.emptyBehavior === "COLLAPSE" || section.emptyBehavior === "SHOW_EMPTY_STATE") &&
        typeof section.trackingKey === "string" &&
        Array.isArray(section.items) &&
        section.items.every(
          (item) =>
            isItem(item) &&
            (item.bannerKind === undefined || section.componentType === "SMART_BANNER_CAROUSEL"),
        ),
    )
  );
}

export interface MansaPlusExperienceSnapshot {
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
  sections: MansaPlusRuntimeSection[];
}
