import type { ClientSession } from "./client-session";

export interface ClientCapabilityDecision {
  allowed: boolean;
  backendEnabled: boolean;
  configVersion: number | null;
  mode: "DISABLED" | "ENABLED" | "MAINTENANCE" | "READ_ONLY" | "SERVICING_ONLY";
  newOperationsEnabled: boolean;
  reasonCode: string;
  servicingEnabled: boolean;
  visible: boolean;
}

export async function getClientCapability(
  session: ClientSession,
  capabilityKey: string,
  fetcher: typeof fetch = fetch,
): Promise<ClientCapabilityDecision> {
  const response = await fetcher(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/capabilities/${encodeURIComponent(capabilityKey)}`,
    { headers: { authorization: `Bearer ${session.accessToken}` } },
  );
  const payload: unknown = await response.json();
  if (!response.ok) throw new Error("La configuration de cette fonctionnalité est indisponible.");
  return payload as ClientCapabilityDecision;
}
