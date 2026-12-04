import type { ClientSession } from "./client-session";

export function walletStatementPdfFileName(reference: string): string {
  if (!/^fnd_[a-f0-9]{40}$/.test(reference)) throw new Error("Référence de relevé invalide.");
  return `mansa-wallet-${reference}.pdf`;
}
export function walletStatementPdfUrl(session: ClientSession, reference: string): string {
  walletStatementPdfFileName(reference);
  return `${walletStatementApiBaseUrl(session)}/v1/financial-documents/me/wallet-statements/${reference}/pdf`;
}
export function walletStatementApiBaseUrl(session: Pick<ClientSession, "apiBaseUrl">): string {
  const base = new URL(session.apiBaseUrl);
  if (
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    (base.protocol !== "https:" &&
      !(base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)))
  )
    throw new Error("Destination du relevé invalide.");
  return session.apiBaseUrl.replace(/\/$/, "");
}
