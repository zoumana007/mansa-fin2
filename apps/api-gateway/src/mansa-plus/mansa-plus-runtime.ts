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

export type MansaPlusDestination = "ACTIVITY" | "CASH_NETWORK" | "SUPPORT" | "MANSAPLUS_HOME";

export interface MansaPlusRuntimeItem {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  destination?: MansaPlusDestination;
  pointsLabel?: string;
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

const destinations = new Set<MansaPlusDestination>([
  "ACTIVITY",
  "CASH_NETWORK",
  "SUPPORT",
  "MANSAPLUS_HOME",
]);
const componentTypes = new Set<string>(MANSA_PLUS_COMPONENT_TYPES);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isItem(value: unknown): value is MansaPlusRuntimeItem {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.title !== "string")
    return false;
  return (
    (value.subtitle === undefined || typeof value.subtitle === "string") &&
    (value.badge === undefined || typeof value.badge === "string") &&
    (value.pointsLabel === undefined || typeof value.pointsLabel === "string") &&
    (value.destination === undefined ||
      (typeof value.destination === "string" && destinations.has(value.destination)))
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
        section.items.every(isItem),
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
