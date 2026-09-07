import type { AdminAccessContext } from "./access-policy";

export interface ControlSession {
  accessToken: string;
  refreshToken?: string;
  apiBaseUrl: string;
  access: AdminAccessContext;
}
