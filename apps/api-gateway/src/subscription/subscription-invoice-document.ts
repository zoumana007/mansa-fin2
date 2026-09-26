import { createHash } from "node:crypto";

export type SubscriptionInvoiceDocumentSnapshot = {
  legalNumber: string;
  invoiceReference: string;
  issuer: { type: string; reference: string; countryCode: string };
  subscriberUserId: string;
  currencyCode: string;
  periodStart: string;
  periodEnd: string;
  subtotalAmount: string;
  discountAmount: string;
  taxAmount: string;
  totalAmount: string;
  issuedAt: string;
};

export function hashSubscriptionInvoiceDocument(snapshot: SubscriptionInvoiceDocumentSnapshot) {
  return createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
}
