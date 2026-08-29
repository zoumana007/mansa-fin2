import type { ConnectionState } from "@mansa/mobile-ui/connectivity";

export interface AgentSession {
  accessToken: string;
  agentId?: string;
  merchant?: MerchantSpace;
  apiBaseUrl: string;
}

export interface MerchantSpace {
  id: string;
  publicReference: string;
  tradeName: string;
  status: string;
  kybStatus: string;
  currencyCode: string;
}

export interface PersistedAgentSession extends AgentSession {
  refreshToken: string;
  accessTokenExpiresAt: string;
}

export interface AgentRuntime {
  connectionState: ConnectionState;
  session: AgentSession;
}

export function availableProSpaces(session: AgentSession): ("MERCHANT" | "AGENT")[] {
  return [
    session.merchant === undefined ? null : "MERCHANT",
    session.agentId === undefined ? null : "AGENT",
  ].filter((space): space is "MERCHANT" | "AGENT" => space !== null);
}
