import type { ClientSession } from "../api/client-session";
import { getClientTransferReceipts, getClientTransfers } from "../api/transfers";

export async function readTransferHistory(session: ClientSession, fetcher: typeof fetch = fetch) {
  const [transfers, receipts] = await Promise.allSettled([
    getClientTransfers(session, fetcher),
    getClientTransferReceipts(session, fetcher),
  ]);
  return {
    transfers:
      transfers.status === "fulfilled" && Array.isArray(transfers.value) ? transfers.value : null,
    receipts:
      receipts.status === "fulfilled" && Array.isArray(receipts.value) ? receipts.value : null,
  };
}
