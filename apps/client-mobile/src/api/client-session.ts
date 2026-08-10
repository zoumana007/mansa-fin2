import type { ConnectionState } from "../utils/connectivity";

export interface ClientSession {
  accessToken: string;
  apiBaseUrl: string;
  payerWalletId: string;
}

export interface PersistedClientSession extends ClientSession {
  refreshToken: string;
  accessTokenExpiresAt: string;
}

export interface ClientRuntime {
  connectionState: ConnectionState;
  session: ClientSession | null;
}
