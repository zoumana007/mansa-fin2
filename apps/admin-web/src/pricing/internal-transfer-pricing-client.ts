import type { ControlSession } from "../auth/control-session";

export function canManageInternalTransferPricing(session: ControlSession) {
  return session.access.mfaVerified && session.access.permissions.has("transfer.pricing.manage");
}

export async function bindInternalTransferPricingLedger(
  session: ControlSession,
  input: {
    operatingContextId: string;
    feeRevenueLedgerAccountId: string;
    taxLedgerAccountId?: string;
    commissionLedgerAccountId?: string;
  },
) {
  if (!canManageInternalTransferPricing(session)) throw new Error("Configuration non autorisée.");
  const response = await fetch(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/transfers/pricing/internal-transfer/ledger-binding`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(input),
      cache: "no-store",
    },
  );
  if (!response.ok) throw new Error("La liaison Ledger P2P ne peut pas être enregistrée.");
  return (await response.json()) as { id: string };
}
