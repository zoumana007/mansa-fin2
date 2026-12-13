import type { MansaPlusDestination } from "../api/mansa-plus";

// Local product names; editorial titles and partner brands remain Control-owned.
export const mansaPlusLabels = {
  FLIGHTS: "Vols",
  TRAVEL: "Voyages et séjours",
  PARTNERS: "Boutiques partenaires",
  FAST_TRACK: "Accès rapide",
} as const satisfies Partial<Record<MansaPlusDestination, string>>;
