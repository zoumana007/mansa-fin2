import type { ClientSession } from "../api/client-session";
import { getPaymentReceipt } from "../api/payments";
import { getClientTransferReceipt } from "../api/transfers";
import { withDocumentRequestDeadline } from "../api/document-request-deadline";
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
  expected: OperationReceiptIdentity,
  fetcher: typeof fetch = fetch,
): Promise<ActivityReceipt> {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(expected.id))
    throw new Error("Identifiant de reçu invalide.");
  return withDocumentRequestDeadline(async (signal) => {
    const fetchPrivate: typeof fetch = (input, init) =>
      fetcher(input, { ...init, signal, redirect: "error", cache: "no-store" });
    const receipt: ActivityReceipt =
      expected.kind === "PAYMENT"
        ? { kind: "PAYMENT", value: await getPaymentReceipt(session, expected.id, fetchPrivate) }
        : {
            kind: "TRANSFER",
            value: await getClientTransferReceipt(session, expected.id, fetchPrivate),
          };
    const operation =
      receipt.kind === "PAYMENT" ? receipt.value.paymentReference : receipt.value.transferReference;
    const value = receipt.value;
    if (
      value.id !== expected.id ||
      value.reference !== expected.reference ||
      operation !== expected.operationReference ||
      value.status !== "ISSUED" ||
      value.amount !== expected.amount ||
      value.currencyCode !== expected.currencyCode
    ) {
      throw new Error("Le reçu ne correspond pas à cette opération.");
    }
    return receipt;
  });
}
