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

export interface MansaPlusRuntimeSection {
  sectionId: string;
  componentType: MansaPlusComponentType;
  placementKey: string;
  position: number;
  contentVersion: number;
  emptyBehavior: "COLLAPSE" | "SHOW_EMPTY_STATE";
  trackingKey: string;
  items: unknown[];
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
