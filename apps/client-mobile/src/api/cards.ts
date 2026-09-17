import type { ClientCapabilityDecision } from "./capabilities";
import type { ClientSession } from "./client-session";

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

export interface CardsRuntime {
  schemaVersion: 1;
  state: "READY" | "EMPTY" | "UNAVAILABLE";
  capability: ClientCapabilityDecision;
  issuerConnected: boolean;
  products: ClientCardProduct[];
  cards: ClientCardSummary[];
  message: string;
}

const cardTypes = new Set<string>(CARD_TYPES);
const lifecycleStates = new Set<string>(CARD_LIFECYCLE_STATES);
const controls = new Set<string>(CARD_CONTROLS);
const forbiddenSensitiveCardFields = [
  "pan",
  "fullPan",
  "cardNumber",
  "cvv",
  "cvc",
  "pin",
  "pinBlock",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validNullableString(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function validControls(value: unknown): value is CardControl[] {
  return (
    Array.isArray(value) &&
    value.every((control) => typeof control === "string" && controls.has(control))
  );
}

function validProduct(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    typeof value.productId === "string" &&
    typeof value.version === "number" &&
    typeof value.name === "string" &&
    typeof value.cardType === "string" &&
    cardTypes.has(value.cardType) &&
    typeof value.countryCode === "string" &&
    typeof value.currencyCode === "string" &&
    typeof value.issuerName === "string" &&
    typeof value.networkName === "string" &&
    validNullableString(value.minimumKycLevel) &&
    validNullableString(value.issuanceFeeMinor) &&
    validNullableString(value.issuanceFeeCurrency) &&
    validControls(value.controls) &&
    (value.status === "AVAILABLE" ||
      value.status === "COMING_SOON" ||
      value.status === "UNAVAILABLE")
  );
}

function validCard(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (forbiddenSensitiveCardFields.some((field) => field in value)) return false;
  return (
    typeof value.cardId === "string" &&
    typeof value.productId === "string" &&
    typeof value.productVersion === "number" &&
    typeof value.displayName === "string" &&
    typeof value.cardType === "string" &&
    cardTypes.has(value.cardType) &&
    typeof value.last4 === "string" &&
    /^\d{4}$/.test(value.last4) &&
    typeof value.networkName === "string" &&
    typeof value.state === "string" &&
    lifecycleStates.has(value.state) &&
    validNullableString(value.expiryLabel) &&
    typeof value.fundingWalletId === "string" &&
    validControls(value.controls) &&
    typeof value.sensitiveDataAvailable === "boolean"
  );
}

export function parseCardsRuntime(payload: unknown): CardsRuntime {
  if (!isRecord(payload) || payload.schemaVersion !== 1)
    throw new Error("Version Cartes non supportée.");
  if (payload.state !== "READY" && payload.state !== "EMPTY" && payload.state !== "UNAVAILABLE")
    throw new Error("État Cartes non supporté.");
  if (
    typeof payload.message !== "string" ||
    typeof payload.issuerConnected !== "boolean" ||
    !isRecord(payload.capability) ||
    !Array.isArray(payload.products) ||
    !Array.isArray(payload.cards)
  )
    throw new Error("Contrat Cartes invalide.");
  if (!payload.products.every(validProduct) || !payload.cards.every(validCard))
    throw new Error("Données Cartes non supportées.");
  if (
    !payload.issuerConnected &&
    (payload.state === "READY" || payload.products.length > 0 || payload.cards.length > 0)
  )
    throw new Error("Cartes incohérentes sans émetteur connecté.");
  if (payload.state !== "READY" && (payload.products.length > 0 || payload.cards.length > 0))
    throw new Error("Cartes incohérentes pour cet état.");
  return payload as unknown as CardsRuntime;
}

export async function getCardsRuntime(
  session: ClientSession,
  fetcher: typeof fetch = fetch,
): Promise<CardsRuntime> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/cards/runtime`, {
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  const payload: unknown = await response.json();
  if (!response.ok) throw new Error("Le portefeuille Cartes est momentanément indisponible.");
  return parseCardsRuntime(payload);
}
