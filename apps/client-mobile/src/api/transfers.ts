import type { ClientSession } from "./client-session";

export interface ClientTransfer {
  id: string;
  publicReference: string;
  status: string;
  recipientHandle: string;
  amount: string;
  currencyCode: string;
  message: string | null;
  completedAt: string | null;
  createdAt: string;
}

type Fetcher = typeof fetch;

export async function getClientTransfers(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientTransfer[]> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/transfers/me`, {
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "L’historique des transferts est indisponible.";
    throw new Error(message);
  }
  return payload as ClientTransfer[];
}

export function transferStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    CANCELLED: "Annulé",
    COMPLETED: "Terminé",
    FAILED: "Échoué",
    PENDING: "En attente",
    PROCESSING: "En cours",
    REVERSED: "Reversé",
  };
  return labels[status] ?? status;
}
