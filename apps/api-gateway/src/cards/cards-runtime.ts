import type { CapabilityDecision } from "../capability/capability-decision.js";

export const CARD_TYPES = ["PHYSICAL", "VIRTUAL", "TEMPORARY", "DISPOSABLE", "EMPLOYEE"] as const;
export type CardType = (typeof CARD_TYPES)[number];

export const CARD_LIFECYCLE_STATES = [
  "REQUESTED",
  "ELIGIBILITY_REVIEW",
  "PENDING_PAYMENT",
  "SUBMITTED_TO_ISSUER",
  "APPROVED",
  "PERSONALIZATION_PENDING",
  "IN_PRODUCTION",
  "SHIPPED",
  "DELIVERED",
  "PENDING_ACTIVATION",
  "ACTIVE",
  "FROZEN",
  "SUSPENDED",
  "BLOCKED",
  "LOST",
  "STOLEN",
  "COMPROMISED",
  "REPLACEMENT_PENDING",
  "EXPIRED",
  "CLOSED",
  "CANCELLED",
] as const;
export type CardLifecycleState = (typeof CARD_LIFECYCLE_STATES)[number];

export const CARD_CONTROLS = [
  "FREEZE",
  "UNFREEZE",
  "ECOMMERCE",
  "INTERNATIONAL",
  "CASH_WITHDRAWAL",
  "CONTACTLESS",
  "RECURRING",
  "MAGSTRIPE",
  "VIEW_SENSITIVE_DATA",
  "CHANGE_LIMITS",
  "REPORT_LOST",
  "REPORT_STOLEN",
  "REPORT_COMPROMISED",
  "REPLACE",
] as const;
export type CardControl = (typeof CARD_CONTROLS)[number];

export interface ClientCardProduct {
  productId: string;
  version: number;
  name: string;
  cardType: CardType;
  countryCode: string;
  currencyCode: string;
  issuerName: string;
  networkName: string;
  minimumKycLevel: string | null;
  issuanceFeeMinor: string | null;
  issuanceFeeCurrency: string | null;
  controls: CardControl[];
  status: "AVAILABLE" | "COMING_SOON" | "UNAVAILABLE";
}

export interface ClientCardSummary {
  cardId: string;
  productId: string;
  productVersion: number;
  displayName: string;
  cardType: CardType;
  last4: string;
  networkName: string;
  state: CardLifecycleState;
  expiryLabel: string | null;
  fundingWalletId: string;
  controls: CardControl[];
  sensitiveDataAvailable: boolean;
}

export interface CardsRuntimeResponse {
  schemaVersion: 1;
  state: "READY" | "EMPTY" | "UNAVAILABLE";
  capability: CapabilityDecision;
  issuerConnected: boolean;
  products: ClientCardProduct[];
  cards: ClientCardSummary[];
  message: string;
}
