import type { ClientSession } from "./client-session";
import { requestPrivateAccount } from "./private-account-request";

const shareReferencePattern = /^exp_[a-f0-9]{32}$/;
const requestReferencePattern = /^cpr_[a-f0-9]{32}$/;
const labels = {
  PENDING: "En attente de réponse",
  PAID: "Acceptée et réglée",
  DECLINED: "Refusée",
  CANCELLED: "Annulée",
  EXPIRED: "Expirée",
  UNSENT: "Demande non envoyée",
  GUEST: "Invité externe · hors paiement Mansa",
} as const;
type ExpenseActivityStatus = keyof typeof labels;

export interface ExpenseActivityRow {
  id: string;
  shareReference: string;
  perspective: "SENT" | "RECEIVED";
  amount: string;
  currencyCode: string;
  status: ExpenseActivityStatus;
  updatedAt: string;
  expiresAt: string | null;
  requestReference?: string;
  ledgerTransactionId?: string;
}

export function expenseActivityStatusLabel(status: ExpenseActivityStatus) {
  return labels[status];
}

export function expenseNotificationReference(notification: {
  type: string;
  businessReference?: string | null;
}) {
  return /^client\.expense_share\.(received|reminder|paid|declined|cancelled)$/.test(
    notification.type,
  ) &&
    typeof notification.businessReference === "string" &&
    shareReferencePattern.test(notification.businessReference)
    ? notification.businessReference
    : null;
}

export async function listExpenseActivity(
  session: ClientSession,
  reference: string | null,
  fetcher: typeof fetch = fetch,
): Promise<ExpenseActivityRow[]> {
  if (reference !== null && !shareReferencePattern.test(reference))
    throw new Error("Cette référence de partage n’est pas valide.");
  const query = reference === null ? "" : `?reference=${reference}`;
  const raw = await requestPrivateAccount<unknown>(
    session,
    `/v1/transfers/expense-shares/me/activity${query}`,
    { method: "GET", error: "Le suivi des dépenses partagées est indisponible." },
    fetcher,
  );
  if (!Array.isArray(raw)) throw new Error("L’activité des partages est invalide.");
  const rows: unknown[] = raw;
  return rows.map((row) => {
    if (typeof row !== "object" || row === null) throw new Error("Part de dépense invalide.");
    const {
      id,
      shareReference,
      perspective,
      amount,
      currencyCode,
      status,
      updatedAt,
      expiresAt,
      requestReference,
      ledgerTransactionId,
    } = row as Record<string, unknown>;
    if (
      typeof id !== "string" ||
      !/^[a-f0-9-]{36}$/i.test(id) ||
      typeof shareReference !== "string" ||
      !shareReferencePattern.test(shareReference) ||
      (reference !== null && shareReference !== reference) ||
      (perspective !== "SENT" && perspective !== "RECEIVED") ||
      typeof amount !== "string" ||
      !/^[1-9]\d{0,38}$/.test(amount) ||
      typeof currencyCode !== "string" ||
      !/^[A-Z]{3}$/.test(currencyCode) ||
      typeof status !== "string" ||
      !Object.hasOwn(labels, status) ||
      typeof updatedAt !== "string" ||
      !Number.isFinite(Date.parse(updatedAt)) ||
      (expiresAt !== null &&
        (typeof expiresAt !== "string" || !Number.isFinite(Date.parse(expiresAt))))
    )
      throw new Error("Part de dépense invalide.");
    return {
      id,
      shareReference,
      perspective,
      amount,
      currencyCode,
      status: status as ExpenseActivityStatus,
      updatedAt,
      expiresAt,
      ...(status === "PAID" &&
      typeof ledgerTransactionId === "string" &&
      /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(ledgerTransactionId)
        ? { ledgerTransactionId }
        : {}),
      ...(perspective === "RECEIVED" &&
      status === "PENDING" &&
      expiresAt !== null &&
      Date.parse(expiresAt) > Date.now() &&
      typeof requestReference === "string" &&
      requestReferencePattern.test(requestReference)
        ? { requestReference }
        : {}),
    };
  });
}
