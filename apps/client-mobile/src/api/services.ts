import type { ClientCapabilityDecision } from "./capabilities";
import type { ClientSession } from "./client-session";

export const SERVICE_IDENTIFICATION_METHODS = [
  "SAVED_REFERENCE",
  "SAVED_OBJECT",
  "MANUAL_REFERENCE",
  "CUSTOMER_NUMBER",
  "CONTRACT_NUMBER",
  "METER_NUMBER",
  "PHONE_NUMBER",
  "PLATE_NUMBER",
  "VIN",
  "REGISTRATION_DOCUMENT_NUMBER",
  "STUDENT_ID",
  "TAXPAYER_ID",
  "NOTICE_REFERENCE",
  "CASE_REFERENCE",
  "QR_SCAN",
  "BARCODE_SCAN",
  "NFC_READ",
  "RFID_READ",
  "DOCUMENT_SCAN",
  "CAMERA_PLATE_SCAN",
  "PROFILE_MANSA",
  "CONTACT_PICKER",
  "PROVIDER_SEARCH",
] as const;

export const SERVICE_CATEGORIES = [
  "PUBLIC_SERVICES",
  "BILLS",
  "EDUCATION",
  "VEHICLE",
  "MOBILITY",
  "TELECOM",
  "INSURANCE",
  "OTHER",
] as const;

export type ServiceIdentificationMethod = (typeof SERVICE_IDENTIFICATION_METHODS)[number];
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];
export type ServicesDestination = "ACTIVITY" | "CASH_NETWORK" | "SUPPORT" | "SERVICES_HOME";

export interface ClientServiceDefinition {
  serviceId: string;
  version: number;
  name: string;
  organizationName: string;
  countryCode: string;
  category: ServiceCategory;
  availability: "ACTIVE" | "DEGRADED" | "MAINTENANCE";
  description: string;
  identificationMethods: ServiceIdentificationMethod[];
  supportsSavedReferences: boolean;
  supportsDraftResume: boolean;
  supportsAppointments: boolean;
  supportsDocuments: boolean;
  supportsPayment: boolean;
  paymentAndCaseStatusesSeparated: true;
  capabilityRequirements: string[];
}

export interface ServicesCatalogSnapshot {
  id: string;
  version: number;
  countryCode: string;
  locale: string;
  publishedAt: string;
  validFrom: string;
  validUntil: string | null;
  schemaVersion: 1;
  contentHash: string;
  status: "PUBLISHED";
  services: ClientServiceDefinition[];
}

export interface ServicesRuntime {
  schemaVersion: 1;
  state: "READY" | "EMPTY" | "UNAVAILABLE";
  capability: ClientCapabilityDecision;
  snapshot: ServicesCatalogSnapshot | null;
  message: string;
}

const categories = new Set<string>(SERVICE_CATEGORIES);
const methods = new Set<string>(SERVICE_IDENTIFICATION_METHODS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validService(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    typeof value.serviceId === "string" &&
    typeof value.version === "number" &&
    typeof value.name === "string" &&
    typeof value.organizationName === "string" &&
    typeof value.countryCode === "string" &&
    typeof value.category === "string" &&
    categories.has(value.category) &&
    (value.availability === "ACTIVE" ||
      value.availability === "DEGRADED" ||
      value.availability === "MAINTENANCE") &&
    typeof value.description === "string" &&
    Array.isArray(value.identificationMethods) &&
    value.identificationMethods.every(
      (method) => typeof method === "string" && methods.has(method),
    ) &&
    typeof value.supportsSavedReferences === "boolean" &&
    typeof value.supportsDraftResume === "boolean" &&
    typeof value.supportsAppointments === "boolean" &&
    typeof value.supportsDocuments === "boolean" &&
    typeof value.supportsPayment === "boolean" &&
    value.paymentAndCaseStatusesSeparated === true &&
    Array.isArray(value.capabilityRequirements) &&
    value.capabilityRequirements.every((key) => typeof key === "string")
  );
}

export function parseServicesRuntime(payload: unknown): ServicesRuntime {
  if (!isRecord(payload) || payload.schemaVersion !== 1)
    throw new Error("Version Services non supportée.");
  if (payload.state !== "READY" && payload.state !== "EMPTY" && payload.state !== "UNAVAILABLE") {
    throw new Error("État Services non supporté.");
  }
  if (typeof payload.message !== "string" || !isRecord(payload.capability))
    throw new Error("Contrat Services invalide.");

  if (payload.state === "READY") {
    const snapshot = payload.snapshot;
    if (
      !isRecord(snapshot) ||
      snapshot.status !== "PUBLISHED" ||
      snapshot.schemaVersion !== 1 ||
      typeof snapshot.version !== "number" ||
      typeof snapshot.countryCode !== "string" ||
      typeof snapshot.locale !== "string" ||
      !Array.isArray(snapshot.services) ||
      !snapshot.services.every(validService)
    ) {
      throw new Error("Catalogue Services non supporté.");
    }
  } else if (payload.snapshot !== null) {
    throw new Error("Catalogue Services incohérent.");
  }

  return payload as unknown as ServicesRuntime;
}

export async function getServicesRuntime(
  session: ClientSession,
  fetcher: typeof fetch = fetch,
): Promise<ServicesRuntime> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/services/runtime`, {
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  const payload: unknown = await response.json();
  if (!response.ok) throw new Error("L’espace Services est momentanément indisponible.");
  return parseServicesRuntime(payload);
}
