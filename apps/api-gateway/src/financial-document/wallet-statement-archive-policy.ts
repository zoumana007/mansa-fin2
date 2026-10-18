import { ConflictException } from "@nestjs/common";
import { WALLET_ARCHIVE_PDF_TEMPLATE } from "./wallet-statement-pdf.js";

export const PRIVATE_WALLET_ARCHIVE_REASON = "PRIVATE_WALLET_PDF_ARCHIVE_V1";
export function walletArchiveKey(documentId: string, hash: string) {
  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(documentId) ||
    !/^[a-f0-9]{64}$/.test(hash)
  )
    throw new ConflictException("Invalid private archive identity");
  return `wallet-statements/${documentId}/${WALLET_ARCHIVE_PDF_TEMPLATE}/${hash}.pdf`;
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
) {
  if (
    version.documentId !== documentId ||
    version.versionNumber !== 1 ||
    version.templateVersion !== WALLET_ARCHIVE_PDF_TEMPLATE ||
    version.locale !== "fr-FR" ||
    version.reason !== PRIVATE_WALLET_ARCHIVE_REASON ||
    version.artifactContentType !== "application/pdf" ||
    version.artifactByteSize <= 5n ||
    version.artifactByteSize > 33554432n ||
    version.generatedAt.toISOString() !== capturedAt ||
    version.artifactStorageKey !== walletArchiveKey(documentId, version.contentHash)
  ) {
    throw new ConflictException("Private Wallet archive metadata differs");
  }
  return {
    contentHash: version.contentHash,
    contentType: version.artifactContentType,
    byteSize: Number(version.artifactByteSize),
  };
}
