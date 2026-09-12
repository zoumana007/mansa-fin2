import type { AdminAccessContext } from "../auth/access-policy";
import type { ControlSession } from "../auth/control-session";

export const TRANSFER_READ = "transfer.read";
export const TRANSFER_AUDIT_READ = "transfer.audit.read";

export interface ControlTransferTrace {
  id: string;
  publicReference: string;
  status: string;
  recipientHandle: string;
  amount: string;
  currencyCode: string;
  failureCode: string | null;
  createdAt: string;
  senderWallet: { publicReference: string };
  recipientUser: {
    profile: { mansaIdentifier: string; username: string; firstName: string } | null;
  };
  payment: {
    publicReference: string;
    status: string;
    amount: string;
    feeAmount: string;
    currencyCode: string;
    ledgerTransaction: {
      id: string;
      status: string;
      entries: {
        direction: string;
        amount: string;
        currencyCode: string;
        sequence: number;
        status: string;
        label: string;
        reference: string | null;
      }[];
    } | null;
  } | null;
  receipt: {
    publicReference: string;
    status: string;
    totalAmount: string;
    currencyCode: string;
    issuedAt: string;
  } | null;
  reviewedTransfer: {
    publicReference: string;
    status: string;
    createdAt: string;
  } | null;
  reviewReplacement: {
    publicReference: string;
    status: string;
    createdAt: string;
  } | null;
  notifications: {
    type: string;
    status: string;
    createdAt: string;
    recipientUserId: string;
  }[];
  auditEntries: { action: string; createdAt: string; actorUserId: string | null }[];
}

export function canReadTransferTrace(access: AdminAccessContext): boolean {
  return (
    access.authenticated &&
    access.mfaVerified &&
    access.permissions.has(TRANSFER_READ) &&
    access.permissions.has(TRANSFER_AUDIT_READ)
  );
}

export async function getControlTransferTrace(
  session: ControlSession,
  transferId: string,
  fetcher: typeof fetch = fetch,
): Promise<ControlTransferTrace> {
  if (!canReadTransferTrace(session.access))
    throw new Error("Consultation des transferts non autorisée.");
  const response = await fetcher(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/transfers/${encodeURIComponent(transferId)}/admin`,
    { cache: "no-store", headers: { authorization: `Bearer ${session.accessToken}` } },
  );
  if (!response.ok) throw new Error("Le transfert ne peut pas être consulté.");
  return (await response.json()) as ControlTransferTrace;
}
