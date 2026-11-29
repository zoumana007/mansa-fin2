import type { ClientSession } from "../api/client-session";
import { getPaymentReceipt } from "../api/payments";
import { getClientTransferReceipt } from "../api/transfers";
import { withDocumentRequestDeadline } from "../api/document-request-deadline";
import { walletStatementApiBaseUrl } from "../api/wallet-statement-pdf";
import type { ActivityReceipt } from "../utils/activity-receipt";

export interface OperationReceiptIdentity {
  kind: ActivityReceipt["kind"];
  id: string;
  reference: string;
  operationReference: string;
  amount: string;
  currencyCode: string;
}

export async function readOperationReceiptPreview(
  session: ClientSession,
  expected: Omit<OperationReceiptIdentity, "amount"> & { amount?: string },
  fetcher: typeof fetch = fetch,
): Promise<ActivityReceipt> {
  const identity = { ...expected };
  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(identity.id)
  )
    throw new Error("Identifiant de reçu invalide.");
  const authorizedSession = { ...session, apiBaseUrl: walletStatementApiBaseUrl(session) };
  return withDocumentRequestDeadline(async (signal) => {
    const fetchPrivate: typeof fetch = (input, init) =>
      fetcher(input, { ...init, signal, redirect: "error", cache: "no-store" });
    const receipt: ActivityReceipt =
      identity.kind === "PAYMENT"
        ? {
            kind: "PAYMENT",
            value: await getPaymentReceipt(authorizedSession, identity.id, fetchPrivate),
          }
        : {
            kind: "TRANSFER",
            value: await getClientTransferReceipt(authorizedSession, identity.id, fetchPrivate),
          };
    const operation =
      receipt.kind === "PAYMENT" ? receipt.value.paymentReference : receipt.value.transferReference;
    const value = receipt.value;
    if (
      value.id !== identity.id ||
      value.reference !== identity.reference ||
      operation !== identity.operationReference ||
      value.status !== "ISSUED" ||
      (identity.amount !== undefined && value.amount !== identity.amount) ||
      value.currencyCode !== identity.currencyCode
    ) {
      throw new Error("Le reçu ne correspond pas à cette opération.");
    }
    return receipt;
  });
}
