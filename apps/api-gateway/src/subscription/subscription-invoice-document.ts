import { createHash } from "node:crypto";

export type SubscriptionInvoiceDocumentSnapshot = {
  legalNumber: string;
  invoiceReference: string;
  issuer: {
    type: string;
    reference: string;
    countryCode: string;
    legalName: string;
    taxIdentifier: string | null;
    address: Record<string, unknown>;
    legalMentions: string | null;
  };
  subscriberUserId: string;
  customer: {
    legalName: string;
    taxIdentifier: string | null;
    address: Record<string, unknown>;
  } | null;
  /** Present on invoices issued after line-item support was introduced. */
  lines?: Array<{
    description: string;
    quantity: string;
    unitAmount: string;
    discountAmount: string;
    taxAmount: string;
    totalAmount: string;
  }>;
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
