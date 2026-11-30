import type { ControlSession } from "../auth/control-session";

export interface SubscriptionCreditNote {
  id: string;
  publicReference: string;
  status: "DRAFT" | "ISSUED" | "VOIDED";
  reason: string;
  currencyCode: string;
  subtotalAmount: string;
  taxAmount: string;
  totalAmount: string;
  resolution: "NONE" | "NEXT_INVOICE_CREDIT" | "REFUND_PENDING";
  resolutionReference: string | null;
  createdAt: string;
  invoice: { publicReference: string };
}

function can(session: ControlSession, permission: string) {
  return session.access.mfaVerified && session.access.permissions.has(permission);
}

export function canReadSubscriptionCreditNotes(session: ControlSession) {
  return can(session, "subscription.credit_note.read");
}
export function canCreateSubscriptionCreditNotes(session: ControlSession) {
  return can(session, "subscription.credit_note.create");
}

async function request<T>(session: ControlSession, init: RequestInit = {}): Promise<T> {
  const response = await fetch(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/admin/subscriptions/credit-notes`,
    {
      ...init,
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        "content-type": "application/json",
      },
    },
  );
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Les avoirs sont indisponibles.";
    throw new Error(message);
  }
  return payload as T;
}

export function listSubscriptionCreditNotes(session: ControlSession) {
  return request<SubscriptionCreditNote[]>(session);
}
export function createSubscriptionCreditNote(
  session: ControlSession,
  input: {
    invoicePublicReference: string;
    reason: string;
    correctedLines: unknown[];
    subtotalAmount: string;
    taxAmount: string;
    totalAmount: string;
    resolution: "NONE" | "NEXT_INVOICE_CREDIT" | "REFUND_PENDING";
    resolutionReference?: string;
  },
) {
  return request<SubscriptionCreditNote>(session, { method: "POST", body: JSON.stringify(input) });
}
