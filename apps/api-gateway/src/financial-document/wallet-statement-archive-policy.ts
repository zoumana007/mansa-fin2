import { ConflictException } from "@nestjs/common";
import {
  WALLET_ARCHIVE_PDF_TEMPLATE,
  WALLET_CALENDAR_PDF_TEMPLATE,
} from "./wallet-statement-pdf.js";
import type { WalletStatementSnapshot } from "./wallet-statement-policy.js";
import { WALLET_PORTRAIT_PDF_TEMPLATE } from "./wallet-statement-portrait-pdf.js";
import { WALLET_REFINED_PDF_TEMPLATE } from "./wallet-statement-refined-pdf.js";

export const PRIVATE_WALLET_ARCHIVE_REASON = "PRIVATE_WALLET_PDF_ARCHIVE_V1";
export const PRIVATE_WALLET_CALENDAR_ARCHIVE_REASON = "PRIVATE_WALLET_PDF_ARCHIVE_V2";
export const PRIVATE_WALLET_PORTRAIT_ARCHIVE_REASON = "PRIVATE_WALLET_PDF_ARCHIVE_V3";
export const PRIVATE_WALLET_REFINED_ARCHIVE_REASON = "PRIVATE_WALLET_PDF_ARCHIVE_V4";
export const PRIVATE_WALLET_ARCHIVE_REASONS = [
  PRIVATE_WALLET_ARCHIVE_REASON,
  PRIVATE_WALLET_CALENDAR_ARCHIVE_REASON,
  PRIVATE_WALLET_PORTRAIT_ARCHIVE_REASON,
  PRIVATE_WALLET_REFINED_ARCHIVE_REASON,
];
export function walletArchivePresentation(
  snapshot: Pick<WalletStatementSnapshot, "templateVersion" | "pdfPresentation">,
) {
  if (snapshot.pdfPresentation === WALLET_REFINED_PDF_TEMPLATE)
    return {
      templateVersion: WALLET_REFINED_PDF_TEMPLATE,
      reason: PRIVATE_WALLET_REFINED_ARCHIVE_REASON,
    };
  if (snapshot.pdfPresentation === WALLET_PORTRAIT_PDF_TEMPLATE)
    return {
      templateVersion: WALLET_PORTRAIT_PDF_TEMPLATE,
      reason: PRIVATE_WALLET_PORTRAIT_ARCHIVE_REASON,
    };
  return snapshot.templateVersion === "wallet-csv-v2"
    ? {
        templateVersion: WALLET_CALENDAR_PDF_TEMPLATE,
        reason: PRIVATE_WALLET_CALENDAR_ARCHIVE_REASON,
      }
    : { templateVersion: WALLET_ARCHIVE_PDF_TEMPLATE, reason: PRIVATE_WALLET_ARCHIVE_REASON };
}
export function walletArchiveKey(
  documentId: string,
  hash: string,
  template = WALLET_ARCHIVE_PDF_TEMPLATE,
) {
  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(documentId) ||
    !/^[a-f0-9]{64}$/.test(hash) ||
    ![
      WALLET_ARCHIVE_PDF_TEMPLATE,
      WALLET_CALENDAR_PDF_TEMPLATE,
      WALLET_PORTRAIT_PDF_TEMPLATE,
      WALLET_REFINED_PDF_TEMPLATE,
    ].includes(template)
  )
    throw new ConflictException("Invalid private archive identity");
  return `wallet-statements/${documentId}/${template}/${hash}.pdf`;
}
export interface PrivateWalletArchiveVersion {
  documentId: string;
  versionNumber: number;
  templateVersion: string;
  locale: string;
  contentHash: string;
  artifactStorageKey: string;
  artifactContentType: string;
  artifactByteSize: bigint;
  generatedAt: Date;
  reason: string | null;
}
export function validateWalletArchiveVersion(
  version: PrivateWalletArchiveVersion,
  documentId: string,
  capturedAt: string,
  template = WALLET_ARCHIVE_PDF_TEMPLATE,
) {
  if (
    version.documentId !== documentId ||
    version.versionNumber !== 1 ||
    version.templateVersion !== template ||
    version.locale !== "fr-FR" ||
    version.reason !==
      (template === WALLET_REFINED_PDF_TEMPLATE
        ? PRIVATE_WALLET_REFINED_ARCHIVE_REASON
        : template === WALLET_PORTRAIT_PDF_TEMPLATE
          ? PRIVATE_WALLET_PORTRAIT_ARCHIVE_REASON
          : template === WALLET_CALENDAR_PDF_TEMPLATE
            ? PRIVATE_WALLET_CALENDAR_ARCHIVE_REASON
            : PRIVATE_WALLET_ARCHIVE_REASON) ||
    version.artifactContentType !== "application/pdf" ||
    version.artifactByteSize <= 5n ||
    version.artifactByteSize > 33554432n ||
    version.generatedAt.toISOString() !== capturedAt ||
    version.artifactStorageKey !== walletArchiveKey(documentId, version.contentHash, template)
  ) {
    throw new ConflictException("Private Wallet archive metadata differs");
  }
  return {
    contentHash: version.contentHash,
    contentType: version.artifactContentType,
    byteSize: Number(version.artifactByteSize),
  };
}
