import type { ConnectionState } from "@mansa/mobile-ui/connectivity";

export interface AgentSession {
  accessToken: string;
  agentId: string;
  apiBaseUrl: string;
}

export interface PersistedAgentSession extends AgentSession {
  refreshToken: string;
  accessTokenExpiresAt: string;
}

export interface AgentRuntime {
  connectionState: ConnectionState;
  session: AgentSession;
}
