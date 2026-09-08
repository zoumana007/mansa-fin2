import type { AdminAccessContext } from "../auth/access-policy";
import type { ControlSession } from "../auth/control-session";
export interface ControlPayment {
  id: string;
  publicReference: string;
  status: string;
  type: string;
  amount: string;
  feeAmount: string;
  currencyCode: string;
  countryCode: string;
  environment: string;
  description: string;
  createdAt: string;
}
export const PAYMENT_READ = "payment.read";
export function canReadPayments(access: AdminAccessContext): boolean {
  return access.authenticated && access.mfaVerified && access.permissions.has(PAYMENT_READ);
}
export async function listControlPayments(
  session: ControlSession,
  fetcher: typeof fetch = fetch,
): Promise<ControlPayment[]> {
  if (!canReadPayments(session.access))
    throw new Error("Consultation des paiements non autorisée.");
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/payments`, {
    cache: "no-store",
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  if (!response.ok) throw new Error("Les paiements ne peuvent pas être chargés.");
  return (await response.json()) as ControlPayment[];
}
