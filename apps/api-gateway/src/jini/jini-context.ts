export const JINI_CLIENT_ROUTES = [
  "HOME",
  "PAYMENTS",
  "FINANCES",
  "MANSA_PLUS",
  "SERVICES",
  "ACTIVITY",
] as const;

export type JiniClientRoute = (typeof JINI_CLIENT_ROUTES)[number];

export interface JiniContextInput {
  route: JiniClientRoute;
  language: string;
  appVersion: string;
  productKey?: string;
}

/**
 * This is deliberately metadata-only. Financial and identity data stay behind
 * purpose-scoped Jini tools and their existing authoritative services.
 */
export interface SupportContextEnvelope {
  schemaVersion: 1;
  surface: "CLIENT_MOBILE";
  route: JiniClientRoute;
  language: string;
  countryCode: string;
  appVersion: string;
  productKey?: string;
  resolvedAt: string;
}
