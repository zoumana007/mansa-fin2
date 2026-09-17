import type { CapabilityDecision } from "../capability/capability-decision.js";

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

export type ServiceIdentificationMethod = (typeof SERVICE_IDENTIFICATION_METHODS)[number];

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

export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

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

export interface ServicesRuntimeResponse {
  schemaVersion: 1;
  state: "READY" | "EMPTY" | "UNAVAILABLE";
  capability: CapabilityDecision;
  snapshot: ServicesCatalogSnapshot | null;
  message: string;
}
