import type { ClientSession } from "./client-session";
import { walletStatementApiBaseUrl, walletStatementPdfFileName } from "./wallet-statement-pdf";

export function walletStatementCsvFileName(reference: string): string {
  return walletStatementPdfFileName(reference).replace(/\.pdf$/, ".csv");
}
export function walletStatementCsvUrl(session: ClientSession, reference: string): string {
  walletStatementCsvFileName(reference);
  return `${walletStatementApiBaseUrl(session)}/v1/financial-documents/me/wallet-statements/${reference}/csv`;
}
